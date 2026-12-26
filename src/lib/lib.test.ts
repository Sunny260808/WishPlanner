import { describe, expect, it } from 'vitest'
import { solvePlan } from '../engine/plan'
import { SIGNIFICANT_GAIN, THRESHOLD_PROBABILITIES, analyzePlan, readAt, type PlanInput } from './analysis'
import { chartDomain } from './chart'
import { asEstimate, formatInteger, formatPercent, formatPoints, formatPrimogems, formatPulls } from './format'
import { describePlan, levelLabel } from './labels'
import { STORAGE_KEY, defaultData, loadData, normalizeCharacter, sanitize, saveData } from './persistence'
import { pityHint } from './pity'
import { moveItem } from './reorder'
import { pullsFromResources } from './resources'
import { verdictFor } from './verdict'

const plain = (s: string) => s.replace(/[\s  ]+/g, ' ')

describe('format', () => {
  it('formats percentages without lying at the edges', () => {
    expect(plain(formatPercent(0.8242))).toBe('82,4 %')
    expect(plain(formatPercent(0))).toBe('0 %')
    expect(plain(formatPercent(1))).toBe('100 %')
    expect(plain(formatPercent(1 - 1e-12))).toBe('100 %')
    expect(plain(formatPercent(0.0001))).toBe('< 0,1 %')
    expect(plain(formatPercent(0.9999))).toBe('> 99,9 %')
    expect(plain(formatPercent(0.5))).toBe('50,0 %')
  })
  it('never shows a simulated probability as a promise of 0 % or 100 %', () => {
    // A simulation that saw nothing (or everything) has not proved "never" (or "always"): the edge is moved just inside.
    expect(asEstimate(0)).toBeGreaterThan(0)
    expect(asEstimate(1)).toBeLessThan(1)
    expect(plain(formatPercent(asEstimate(0)))).toBe('< 0,1 %')
    expect(plain(formatPercent(asEstimate(1)))).toBe('> 99,9 %')
    // Anything in between is untouched, and so are values already at a believable edge.
    expect(asEstimate(0.4242)).toBe(0.4242)
    expect(asEstimate(0.0003)).toBe(0.0003)
    expect(asEstimate(-0.1)).toBe(asEstimate(0))
    expect(asEstimate(1.2)).toBe(asEstimate(1))
  })
  it('formats gains, pulls and primogems', () => {
    expect(plain(formatPoints(0.0267))).toBe('+2,7 pts')
    expect(plain(formatPoints(-0.1))).toBe('−10,0 pts')
    expect(plain(formatPoints(0.0001))).toBe('0 pt')
    expect(plain(formatPulls(1))).toBe('1 vœu')
    expect(plain(formatPulls(156))).toBe('156 vœux')
    expect(plain(formatInteger(32000))).toBe('32 000')
    expect(plain(formatPrimogems(200))).toBe('32 000 primogemmes')
  })
})

describe('verdict', () => {
  it('has four levels with the documented limits', () => {
    expect(verdictFor(1).level).toBe('safe')
    expect(verdictFor(0.9).level).toBe('safe')
    expect(verdictFor(0.8999).level).toBe('likely')
    expect(verdictFor(0.6).level).toBe('likely')
    expect(verdictFor(0.5999).level).toBe('risky')
    expect(verdictFor(0.3).level).toBe('risky')
    expect(verdictFor(0.2999).level).toBe('unlikely')
    expect(verdictFor(0).level).toBe('unlikely')
  })
})

describe('resources, labels, pity hints, reorder, chart domain', () => {
  it('converts resources into pulls (160 primogems per pull, genesis 1:1)', () => {
    expect(pullsFromResources({ primogems: 1600, genesis: 0, fates: 0 })).toBe(10)
    expect(pullsFromResources({ primogems: 100, genesis: 60, fates: 3 })).toBe(4)
    expect(pullsFromResources({ primogems: 159, genesis: 0, fates: 0 })).toBe(0)
  })
  it('labels objectives', () => {
    expect(levelLabel('character', 1)).toBe('C0')
    expect(levelLabel('character', 7)).toBe('C6')
    expect(levelLabel('weapon', 2)).toBe('R2')
    expect(describePlan([{ kind: 'character', copies: 1 }, { kind: 'weapon', copies: 1 }])).toBe('Personnage C0 puis Arme R1')
  })
  it('describes a pity counter', () => {
    expect(pityHint('character', 40)).toBe('Soft pity dans 34 vœux · 5★ garanti dans 50 vœux au plus')
    expect(pityHint('character', 73)).toBe('Soft pity en cours · 5★ garanti dans 17 vœux au plus')
    expect(pityHint('weapon', 62)).toBe('Soft pity en cours · 5★ garanti dans 18 vœux au plus')
    expect(pityHint('character', 89)).toBe('Soft pity en cours · 5★ garanti dans 1 vœu au plus')
  })
  it('moves items without mutating the list', () => {
    const list = ['a', 'b', 'c']
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(list, 2, 0)).toEqual(['c', 'a', 'b'])
    expect(moveItem(list, 1, 9)).toEqual(['a', 'c', 'b'])
    expect(moveItem(list, 5, 0)).toEqual(list)
    expect(list).toEqual(['a', 'b', 'c'])
  })
  it('chooses a readable chart range', () => {
    expect(chartDomain(169, 120)).toEqual({ xMax: 175, step: 25 })
    expect(chartDomain(169, 5000).xMax).toBeLessThanOrEqual(300) // a huge budget does not flatten the curve
    expect(chartDomain(0, 0).xMax).toBe(20)
  })
})

describe('analysis', () => {
  const input: PlanInput = {
    objectives: [{ id: 'a', kind: 'character', copies: 1 }, { id: 'b', kind: 'weapon', copies: 1 }],
    character: { pity: 40, guaranteed: false, lost: 0 },
    weapon: { pity: 0, fatePoints: 0, guaranteed: false },
  }

  it('matches the solver and exposes ordered thresholds', () => {
    const plan = analyzePlan(input)!
    const solver = solvePlan({ objectives: input.objectives, character: input.character, weapon: input.weapon })
    expect(plan.total.cdf).toEqual(solver.cdf[1])
    expect(plan.objectives[0].cdf).toEqual(solver.cdf[0])
    expect(plan.total.thresholds.map((t) => t.probability)).toEqual([...THRESHOLD_PROBABILITIES])
    const pulls = plan.total.thresholds.map((t) => t.pulls)
    expect([...pulls].sort((a, b) => a - b)).toEqual(pulls)
    expect(plan.total.p10).toBeLessThan(plan.total.p50)
    expect(plan.total.p50).toBeLessThan(plan.total.p90)
    expect(plan.total.best).toBeGreaterThan(0)
    expect(plan.total.worst).toBeGreaterThan(plan.total.p99)
    expect(plan.total.cdf[plan.total.worst]).toBeCloseTo(1, 9)
    expect(plan.total.cdf[plan.total.worst - 1]).toBeLessThan(1)
    expect(plan.total.mean).toBeGreaterThan(plan.total.best)
  })

  it('reads probabilities at a number of pulls', () => {
    const plan = analyzePlan(input)!
    const reading = readAt(plan, 200)
    expect(reading.total).toBeCloseTo(0.8242, 3)
    expect(reading.objectives[0]).toBeCloseTo(1, 9) // the character is done long before
    expect(readAt(plan, 0).total).toBe(0)

    // The boost is the fewest extra pulls that gain 10 points, and it really does.
    const boost = reading.boost!
    expect(boost.extra).toBeGreaterThan(0)
    expect(boost.target).toBeCloseTo(reading.total + SIGNIFICANT_GAIN, 9)
    expect(readAt(plan, 200 + boost.extra).total).toBeGreaterThanOrEqual(boost.target - 1e-9)
    expect(readAt(plan, 200 + boost.extra - 1).total).toBeLessThan(boost.target)

    // Nothing to suggest once the plan is practically certain; the target never passes 99,9 %.
    expect(readAt(plan, plan.total.worst + 50).boost).toBeNull()
    const nearly = readAt(plan, plan.total.p99)
    expect(nearly.boost?.target).toBeLessThanOrEqual(0.999)
  })

  it('returns null without objectives', () => {
    expect(analyzePlan({ ...input, objectives: [] })).toBeNull()
  })
})

describe('persistence', () => {
  it('returns defaults for garbage', () => {
    expect(sanitize(null)).toEqual({ ...defaultData(), objectives: expect.any(Array) })
    expect(sanitize('x').objectives).toHaveLength(1)
    expect(sanitize(42).pulls).toBe(90)
  })

  it('clamps and repairs every field', () => {
    const data = sanitize({
      objectives: [{ kind: 'weapon', copies: 99 }, { kind: 'nope', copies: 1 }, { kind: 'character', copies: 0, id: 'x' }, 7],
      character: { pity: 500, guaranteed: true, lost: 0 },
      weapon: { pity: -4, fatePoints: 9, guaranteed: true },
      pullsMode: 'resources',
      pulls: 1e9,
      resources: { primogems: 'many', genesis: 5.7, fates: -3 },
    })
    expect(data.objectives.map((o) => [o.kind, o.copies])).toEqual([['weapon', 5], ['character', 1]])
    expect(data.objectives[1].id).toBe('x')
    expect(data.character).toEqual({ pity: 89, guaranteed: true, lost: 1 })
    // The "featured weapon guaranteed" flag is kept as saved (it is independent of the fate point).
    expect(data.weapon).toEqual({ pity: 0, fatePoints: 1, guaranteed: true })
    expect(sanitize({ weapon: { guaranteed: 'yes' } }).weapon.guaranteed).toBe(false)
    expect(sanitize({ weapon: {} }).weapon).toEqual({ pity: 0, fatePoints: 0, guaranteed: false })
    expect(data.pullsMode).toBe('resources')
    expect(data.pulls).toBe(5000)
    expect(data.resources).toEqual({ primogems: 0, genesis: 6, fates: 0 })
  })

  it('keeps an explicitly empty plan, but defaults a missing one', () => {
    expect(sanitize({ objectives: [] }).objectives).toHaveLength(0)
    expect(sanitize({}).objectives).toHaveLength(1)
  })

  it('couples the guarantee and the lost 50/50 counter', () => {
    expect(normalizeCharacter({ pity: 0, guaranteed: true, lost: 0 })).toEqual({ pity: 0, guaranteed: true, lost: 1 })
    expect(normalizeCharacter({ pity: 0, guaranteed: false, lost: 2 })).toEqual({ pity: 0, guaranteed: false, lost: 2 })
  })

  it('round-trips through a storage and survives broken storage', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    const data = defaultData()
    data.pulls = 123
    saveData(data, storage)
    expect(loadData(storage).pulls).toBe(123)
    store.set(STORAGE_KEY, '{broken')
    expect(loadData(storage)).toEqual({ ...defaultData(), objectives: expect.any(Array) })
    expect(loadData(null).pulls).toBe(90)
    expect(() => saveData(data, { setItem: () => { throw new Error('quota') } })).not.toThrow()
  })
})
