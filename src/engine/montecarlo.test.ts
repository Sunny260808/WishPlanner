import { describe, expect, it } from 'vitest'
import { analyzePlan, readAt } from '../lib/analysis'
import type { CharacterStart, WeaponStart } from './banner'
import { halfWidth95, simulateTimeline, type TimelineInput, type TimelineObjective } from './montecarlo'
import type { ObjectiveKind } from './plan'
import { PRIMOGEMS_PER_PULL } from './rates'

const COST = PRIMOGEMS_PER_PULL
const fresh: { character: CharacterStart; weapon: WeaponStart } = {
  character: { pity: 0, guaranteed: false, lost: 0 },
  weapon: { pity: 0, fatePoints: 0, guaranteed: false },
}

let counter = 0
const goal = (kind: ObjectiveKind, copies = 1): TimelineObjective => ({ id: `o${++counter}`, kind, copies })

/** A single phase holding `pulls` wishes and the given objectives: the case the exact solver can answer. */
function onePhase(pulls: number, objectives: TimelineObjective[], start = fresh): TimelineInput {
  return { wallet: 0, slots: [{ income: pulls * COST, objectives }], ...start }
}

function exactChance(objectives: TimelineObjective[], pulls: number, start = fresh): number {
  const plan = analyzePlan({ objectives, character: start.character, weapon: start.weapon })
  if (!plan) throw new Error('empty plan')
  return readAt(plan, pulls).total
}

const RUNS = 30_000

describe('Monte-Carlo agrees with the exact solver (one phase, one budget)', () => {
  const cases: { name: string; pulls: number; objectives: () => TimelineObjective[]; start?: typeof fresh }[] = [
    { name: 'character C0, 60 wishes', pulls: 60, objectives: () => [goal('character')] },
    { name: 'character C0, 90 wishes', pulls: 90, objectives: () => [goal('character')] },
    { name: 'character C0, 140 wishes', pulls: 140, objectives: () => [goal('character')] },
    { name: 'character C2, 300 wishes', pulls: 300, objectives: () => [goal('character', 3)] },
    { name: 'weapon R1, 100 wishes', pulls: 100, objectives: () => [goal('weapon')] },
    { name: 'weapon R2, 220 wishes', pulls: 220, objectives: () => [goal('weapon', 2)] },
    { name: 'character then weapon, 240 wishes', pulls: 240, objectives: () => [goal('character'), goal('weapon')] },
    {
      name: 'character from a late pity with a guarantee, 30 wishes',
      pulls: 30,
      objectives: () => [goal('character')],
      start: { ...fresh, character: { pity: 72, guaranteed: true, lost: 2 } },
    },
    {
      name: 'weapon with a fate point, 60 wishes',
      pulls: 60,
      objectives: () => [goal('weapon')],
      start: { ...fresh, weapon: { pity: 40, fatePoints: 1, guaranteed: false } },
    },
  ]
  for (const c of cases) {
    it(c.name, () => {
      const objectives = c.objectives()
      const exact = exactChance(objectives, c.pulls, c.start)
      const simulated = simulateTimeline(onePhase(c.pulls, objectives, c.start), { runs: RUNS })
      const sigma = Math.sqrt((exact * (1 - exact)) / RUNS)
      expect(Math.abs(simulated.all - exact)).toBeLessThanOrEqual(5 * sigma + 1e-9)
    })
  }
})

describe('timeline rules', () => {
  const plan = (): TimelineInput => ({
    wallet: 30 * COST,
    slots: [
      { income: 60 * COST, objectives: [goal('character')] },
      { income: 40 * COST, objectives: [goal('weapon'), goal('character')] },
      { income: 40 * COST, objectives: [goal('character', 2)] },
    ],
    ...fresh,
  })

  it('is deterministic for a given seed and changes with another', () => {
    const a = simulateTimeline(plan(), { runs: 5000, seed: 1 })
    const b = simulateTimeline(plan(), { runs: 5000, seed: 1 })
    const c = simulateTimeline(plan(), { runs: 5000, seed: 2 })
    expect(b.all).toBe(a.all)
    expect(b.wallet.slots[1].after).toEqual(a.wallet.slots[1].after)
    expect(c.all).not.toBe(a.all)
  })

  it('"extra wishes needed" is exact: those wishes reach the target, one fewer does not', () => {
    const base = plan()
    const result = simulateTimeline(base, { runs: 20_000 })
    for (const { probability, pulls } of result.extra) {
      const more = simulateTimeline({ ...base, wallet: base.wallet + pulls * COST }, { runs: 20_000 })
      expect(more.all).toBeGreaterThanOrEqual(probability)
      if (pulls > 0) {
        const fewer = simulateTimeline({ ...base, wallet: base.wallet + (pulls - 1) * COST }, { runs: 20_000 })
        expect(fewer.all).toBeLessThan(probability)
      }
    }
    // The targets are increasing, so the extra wishes needed can only grow.
    const needs = result.extra.map((e) => e.pulls)
    expect(needs).toEqual([...needs].sort((x, y) => x - y))
    // Many full simulations: about 5 s on a busy machine, above the default time limit.
  }, 30_000)

  it('more wallet or more income never lowers the chance', () => {
    const base = plan()
    const poorer = simulateTimeline({ ...base, wallet: 0 }, { runs: 10_000 }).all
    const normal = simulateTimeline(base, { runs: 10_000 }).all
    // The plan needs about 480 wishes on average (two character 5★ chases, a weapon, and a second copy): 1,500 is plenty.
    const richer = simulateTimeline({ ...base, wallet: 1500 * COST }, { runs: 10_000 }).all
    expect(poorer).toBeLessThanOrEqual(normal)
    expect(normal).toBeLessThanOrEqual(richer)
    expect(richer).toBeGreaterThan(0.99)
  })

  it('per-objective chances are consistent', () => {
    const result = simulateTimeline(plan(), { runs: 10_000 })
    expect(result.objectives).toHaveLength(4)
    let previous = 1
    for (const o of result.objectives) {
      expect(o.cumulative).toBeLessThanOrEqual(o.chance + 1e-12)
      expect(o.cumulative).toBeLessThanOrEqual(previous + 1e-12)
      previous = o.cumulative
    }
    expect(result.objectives[3].cumulative).toBe(result.all)
    expect(result.objectives.map((o) => o.slot)).toEqual([0, 1, 1, 2])
  })

  it('an objective that cannot be afforded fails, and an unaffordable one does not block a later one', () => {
    // Slot 0: nothing to spend (no income, empty wallet). Slot 1: plenty.
    const input: TimelineInput = {
      wallet: 0,
      slots: [
        { income: 0, objectives: [goal('character')] },
        { income: 400 * COST, objectives: [goal('weapon')] },
      ],
      ...fresh,
    }
    const result = simulateTimeline(input, { runs: 5000 })
    expect(result.objectives[0].chance).toBe(0)
    expect(result.objectives[1].chance).toBeGreaterThan(0.99)
    expect(result.objectives[1].cumulative).toBe(0)
    expect(result.all).toBe(0)
  })

  it('weapon fate points are lost when the next weapon banner starts, pity is kept', () => {
    const withFate = { ...fresh, weapon: { pity: 30, fatePoints: 1, guaranteed: false } }
    const withoutFate = { ...fresh, weapon: { pity: 30, fatePoints: 0, guaranteed: false } }
    const later = (start: typeof fresh): TimelineInput => ({
      wallet: 0,
      slots: [
        { income: 0, objectives: [] },
        { income: 90 * COST, objectives: [goal('weapon')] },
      ],
      ...start,
    })
    // The objective is in the second phase: the fate point is gone, so both starts play out identically.
    expect(simulateTimeline(later(withFate), { runs: 8000 }).all).toBe(simulateTimeline(later(withoutFate), { runs: 8000 }).all)

    // In the first phase the fate point still counts and helps.
    const now = (start: typeof fresh): TimelineInput => ({
      wallet: 0,
      slots: [{ income: 90 * COST, objectives: [goal('weapon')] }],
      ...start,
    })
    expect(simulateTimeline(now(withFate), { runs: 8000 }).all).toBeGreaterThan(simulateTimeline(now(withoutFate), { runs: 8000 }).all)
  })

  it('the featured-weapon guarantee carries over to the next weapon banner, the fate point does not', () => {
    const start = (fatePoints: number, guaranteed: boolean) => ({ ...fresh, weapon: { pity: 30, fatePoints, guaranteed } })
    const later = (s: typeof fresh): TimelineInput => ({
      wallet: 0,
      slots: [
        { income: 0, objectives: [] },
        { income: 90 * COST, objectives: [goal('weapon')] },
      ],
      ...s,
    })
    // On the second banner, "guaranteed" plays exactly like the exact solver says it does from that situation.
    const exact = exactChance([goal('weapon')], 90, start(0, true))
    const guaranteed = simulateTimeline(later(start(0, true)), { runs: RUNS }).all
    expect(Math.abs(guaranteed - exact)).toBeLessThanOrEqual(5 * Math.sqrt((exact * (1 - exact)) / RUNS) + 1e-9)
    // ... and it clearly helps compared with no guarantee.
    expect(guaranteed).toBeGreaterThan(simulateTimeline(later(start(0, false)), { runs: RUNS }).all + 0.03)
    // A fate point on top of the guarantee is lost at the change: nothing more than the guarantee is left.
    expect(simulateTimeline(later(start(1, true)), { runs: 8000 }).all).toBe(simulateTimeline(later(start(0, true)), { runs: 8000 }).all)
  })

  it('objectives on the same item share their copies: a copy missed earlier is still to get', () => {
    // 60 wishes now, 60 more arriving in the second phase. C0 now (1 copy), then C1 on the same character (2 copies in all).
    const hero = (id: string, copies: number, shared: boolean): TimelineObjective =>
      shared ? { id, kind: 'character', copies, item: 'hero' } : { id, kind: 'character', copies }
    const plan = (shared: boolean): TimelineInput => ({
      wallet: 60 * COST,
      slots: [
        { income: 0, objectives: [hero('first', 1, shared)] },
        { income: 60 * COST, objectives: [hero('second', shared ? 2 : 1, shared)] },
      ],
      ...fresh,
    })
    const shared = simulateTimeline(plan(true), { runs: RUNS })
    // True answer: two copies out of 120 wishes in a row (the same wishes, only split in two phases).
    const exactTwo = exactChance([goal('character', 2)], 120)
    const exactOne = exactChance([goal('character', 1)], 60)
    const near = (value: number, exact: number) => Math.abs(value - exact) <= 5 * Math.sqrt((exact * (1 - exact)) / RUNS) + 1e-9
    expect(near(shared.objectives[0].chance, exactOne)).toBe(true)
    expect(near(shared.objectives[1].chance, exactTwo)).toBe(true)
    // "Everything" also needs the first objective inside its own phase, so it cannot beat either of them.
    expect(shared.all).toBeLessThanOrEqual(Math.min(shared.objectives[0].chance, shared.objectives[1].chance))
    expect(shared.all).toBe(shared.objectives[1].cumulative)

    // Without the shared item, the second objective "C0 again" was happy with ANY copy, even when the first one failed:
    // that is how it used to overstate the chance of the later objective.
    const alone = simulateTimeline(plan(false), { runs: RUNS })
    expect(alone.objectives[1].chance).toBeGreaterThan(shared.objectives[1].chance + 0.1)
    // The overall chance does not depend on it: with the same draws it is the very same event.
    expect(alone.all).toBe(shared.all)
    expect(alone.objectives[1].cumulative).toBe(shared.objectives[1].cumulative)
  })

  it('shared copies work across kinds only within a kind, and also in the "extra wishes" pass', () => {
    // A character and a weapon with the same item key must not share anything.
    const input: TimelineInput = {
      wallet: 400 * COST,
      slots: [
        { income: 0, objectives: [{ id: 'c', kind: 'character', copies: 1, item: '7' }] },
        { income: 0, objectives: [{ id: 'w', kind: 'weapon', copies: 1, item: '7' }] },
      ],
      ...fresh,
    }
    const result = simulateTimeline(input, { runs: 5000 })
    expect(result.all).toBeGreaterThan(0.99)
    // With a wallet far too small the debt pass still needs to count the two copies of a shared item.
    const sharedTwice: TimelineInput = {
      wallet: 0,
      slots: [
        { income: 0, objectives: [{ id: 'a', kind: 'character', copies: 1, item: 'x' }] },
        { income: 0, objectives: [{ id: 'b', kind: 'character', copies: 2, item: 'x' }] },
      ],
      ...fresh,
    }
    const needed = simulateTimeline(sharedTwice, { runs: 20_000 })
    expect(needed.all).toBe(0)
    const enough = needed.extra.find((e) => e.probability === 0.9)
    expect(enough?.pulls).toBeGreaterThan(0)
    // Giving exactly those wishes must reach the target (the same check as for a plain plan).
    const funded = simulateTimeline({ ...sharedTwice, wallet: (enough?.pulls ?? 0) * COST }, { runs: 20_000 })
    expect(funded.all).toBeGreaterThanOrEqual(0.9)
  })

  it('pity and guarantee carry over from one phase to the next', () => {
    // Same total wishes, but split in two phases with the first objective in phase 1: the character pity must continue.
    const split: TimelineInput = {
      wallet: 0,
      slots: [
        { income: 50 * COST, objectives: [] },
        { income: 100 * COST, objectives: [goal('character')] },
      ],
      ...fresh,
    }
    const together = onePhase(150, [goal('character')])
    // Both give the objective 150 wishes in a single sitting.
    expect(simulateTimeline(split, { runs: 8000 }).all).toBe(simulateTimeline(together, { runs: 8000 }).all)
  })

  it('reports the wallet over time', () => {
    const result = simulateTimeline(plan(), { runs: 10_000 })
    expect(result.wallet.start).toBe(30)
    expect(result.wallet.slots).toHaveLength(3)
    for (const slot of result.wallet.slots) {
      expect(slot.before.p10).toBeLessThanOrEqual(slot.before.p50)
      expect(slot.before.p50).toBeLessThanOrEqual(slot.before.p90)
      expect(slot.after.p10).toBeLessThanOrEqual(slot.after.p50)
      expect(slot.after.p50).toBeLessThanOrEqual(slot.after.p90)
      expect(slot.after.p50).toBeLessThanOrEqual(slot.before.p50)
    }
    // Phase 1 income is certain: 30 + 60 wishes are in the wallet before spending.
    expect(result.wallet.slots[0].before).toEqual({ p10: 90, p50: 90, p90: 90 })
  })

  it('leaves out phases after the last objective, and accepts an empty plan', () => {
    const input: TimelineInput = {
      wallet: 10 * COST,
      slots: [
        { income: 5 * COST, objectives: [goal('character')] },
        { income: 5 * COST, objectives: [] },
        { income: 5 * COST, objectives: [] },
      ],
      ...fresh,
    }
    expect(simulateTimeline(input, { runs: 100 }).wallet.slots).toHaveLength(1)
    const empty = simulateTimeline({ ...input, slots: [{ income: 0, objectives: [] }] }, { runs: 100 })
    expect(empty.all).toBe(1)
    expect(empty.objectives).toEqual([])
  })

  it('rejects impossible input', () => {
    expect(() => simulateTimeline({ ...onePhase(10, [goal('character')]), wallet: -1 }, { runs: 10 })).toThrow(RangeError)
    expect(() => simulateTimeline(onePhase(10, [goal('character', 8)]), { runs: 10 })).toThrow(RangeError)
    expect(() => simulateTimeline(onePhase(10, [goal('weapon', 6)]), { runs: 10 })).toThrow(RangeError)
    expect(() =>
      simulateTimeline(onePhase(10, [goal('character')], { ...fresh, character: { pity: 90, guaranteed: false, lost: 0 } }), { runs: 10 }),
    ).toThrow(RangeError)
  })
})

describe('precision', () => {
  it('the 95 % half-width shrinks with the number of runs', () => {
    expect(halfWidth95(0.5, 20_000)).toBeCloseTo(0.00693, 4)
    expect(halfWidth95(0.5, 100_000)).toBeLessThan(halfWidth95(0.5, 20_000))
    expect(halfWidth95(0, 1000)).toBe(0)
    expect(halfWidth95(1, 1000)).toBe(0)
  })

  it('stays inside its own interval most of the time (coverage of the exact value)', () => {
    const objectives = [goal('character')]
    const exact = exactChance(objectives, 100)
    let inside = 0
    const trials = 30
    for (let seed = 1; seed <= trials; seed++) {
      const r = simulateTimeline(onePhase(100, objectives), { runs: 4000, seed })
      if (Math.abs(r.all - exact) <= halfWidth95(exact, 4000)) inside++
    }
    // 95 % expected; allow for chance (at least 24 of 30 is a one-in-a-million miss if the interval is honest).
    expect(inside).toBeGreaterThanOrEqual(24)
  })
})
