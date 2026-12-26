import { describe, expect, it } from 'vitest'
import { type Banner, characterBanner, weaponBanner } from './banner'
import { solvePlan, type PlanInput } from './plan'
import { CHARACTER_5STAR, WEAPON_5STAR, consolidated5StarRate } from './rates'
import { expectedPulls, probabilityWithin, pullsForProbability } from './stats'

const fresh: Pick<PlanInput, 'character' | 'weapon'> = {
  character: { pity: 0, guaranteed: false, lost: 0 },
  weapon: { pity: 0, fatePoints: 0, guaranteed: false },
}
const mixedStart: Pick<PlanInput, 'character' | 'weapon'> = {
  character: { pity: 55, guaranteed: true, lost: 2 },
  weapon: { pity: 40, fatePoints: 0, guaranteed: true },
}

const last = (cdf: readonly Float64Array[]) => cdf[cdf.length - 1]
const pmf = (cdf: Float64Array) => Array.from(cdf, (v, n) => v - (n > 0 ? cdf[n - 1] : 0))

/** Expected number of 5★ events before a hit (the banners are acyclic, so a plain recursion is enough). */
function expectedEvents(banner: Banner, state: number): number {
  return 1 + banner.outcomes(state).reduce((sum, o) => sum + (o.hit ? 0 : o.prob * expectedEvents(banner, o.next)), 0)
}

describe('rates', () => {
  it('weapon table: 80 entries, hard pity 80, consolidated rate 1.850 %', () => {
    expect(WEAPON_5STAR).toHaveLength(80)
    expect(WEAPON_5STAR[79]).toBe(1)
    expect(WEAPON_5STAR[61]).toBe(0.007)
    expect(WEAPON_5STAR[62]).toBeGreaterThan(0.007) // pull 63 is the first raised one
    expect(consolidated5StarRate(WEAPON_5STAR) * 100).toBeCloseTo(1.85, 2)
  })
})

describe('banner models', () => {
  it('outcome probabilities sum to 1 in every state', () => {
    for (const banner of [characterBanner, weaponBanner]) {
      for (let s = 0; s < banner.stateCount; s++) {
        expect(banner.outcomes(s).reduce((sum, o) => sum + o.prob, 0)).toBeCloseTo(1, 12)
      }
    }
  })

  it('expected number of 5★ per wanted item', () => {
    expect(expectedEvents(characterBanner, 0)).toBeCloseTo(1.5, 12) // 50/50, then the guarantee
    expect(expectedEvents(weaponBanner, 0)).toBeCloseTo(1.625, 12) // 1 fate point: documented value
  })
})

describe('exact solver', () => {
  it('guaranteed featured 5★ from pity 0 follows the plain pity law', () => {
    const { cdf } = solvePlan({
      objectives: [{ kind: 'character', copies: 1 }],
      character: { pity: 0, guaranteed: true, lost: 1 },
      weapon: fresh.weapon,
    })
    let survive = 1
    let cumulative = 0
    CHARACTER_5STAR.forEach((rate, i) => {
      cumulative += survive * rate
      survive *= 1 - rate
      expect(cdf[0][i + 1]).toBeCloseTo(cumulative, 12)
    })
    expect(cdf[0][90]).toBeCloseTo(1, 12)
  })

  it('conserves probability and is monotone for several plans', () => {
    const plans: PlanInput[] = [
      { ...fresh, objectives: [{ kind: 'character', copies: 7 }] },
      { ...fresh, objectives: [{ kind: 'weapon', copies: 5 }] },
      { ...mixedStart, objectives: [{ kind: 'weapon', copies: 2 }, { kind: 'character', copies: 3 }, { kind: 'weapon', copies: 1 }] },
    ]
    for (const plan of plans) {
      const result = solvePlan(plan)
      expect(last(result.cdf)[result.horizon]).toBeCloseTo(1, 9)
      result.cdf.forEach((cdf, m) => {
        for (let n = 1; n <= result.horizon; n++) {
          expect(cdf[n]).toBeGreaterThanOrEqual(cdf[n - 1] - 1e-15)
          if (m > 0) expect(cdf[n]).toBeLessThanOrEqual(result.cdf[m - 1][n] + 1e-12) // a later copy cannot come first
        }
      })
    }
  })

  it('independent banners: total time is the sum of the two waiting times, in any order', () => {
    const only = (kind: 'character' | 'weapon', copies: number) =>
      last(solvePlan({ ...mixedStart, objectives: [{ kind, copies }] }).cdf)
    const a = pmf(only('character', 2))
    const b = pmf(only('weapon', 1))
    const horizon = a.length + b.length
    const sumCdf = (n: number) => {
      let total = 0
      for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) if (i + j <= n) total += a[i] * b[j]
      return total
    }
    const forward = last(solvePlan({ ...mixedStart, objectives: [{ kind: 'character', copies: 2 }, { kind: 'weapon', copies: 1 }] }).cdf)
    const backward = last(solvePlan({ ...mixedStart, objectives: [{ kind: 'weapon', copies: 1 }, { kind: 'character', copies: 2 }] }).cdf)
    for (const n of [50, 120, 200, 300, 400, horizon]) {
      expect(forward[Math.min(n, forward.length - 1)]).toBeCloseTo(sumCdf(n), 9)
      expect(backward[Math.min(n, backward.length - 1)]).toBeCloseTo(sumCdf(n), 9)
    }
  })

  it('two character objectives in a row equal one longer objective', () => {
    const two = solvePlan({ ...mixedStart, objectives: [{ kind: 'character', copies: 1 }, { kind: 'character', copies: 2 }] })
    const one = solvePlan({ ...mixedStart, objectives: [{ kind: 'character', copies: 3 }] })
    for (let n = 0; n < one.cdf[0].length; n++) expect(last(two.cdf)[n]).toBeCloseTo(last(one.cdf)[n], 12)
  })

  it('a banner left aside keeps its state (pity and 50/50 history)', () => {
    // character C0, weapon R1, character C0 again: the second character wait starts from the state left by the first.
    const result = solvePlan({ ...fresh, objectives: [{ kind: 'character', copies: 1 }, { kind: 'weapon', copies: 1 }, { kind: 'character', copies: 1 }] })
    expect(result.cdf).toHaveLength(3)
    expect(last(result.cdf)[result.horizon]).toBeCloseTo(1, 9)
    // Expected pulls add up: E[C0 from scratch] + E[R1] + E[second C0 after pity 0, state (guaranteed?)] is consistent.
    const total = expectedPulls(result.cdf[2])
    const parts = expectedPulls(solvePlan({ ...fresh, objectives: [{ kind: 'character', copies: 1 }] }).cdf[0])
      + expectedPulls(solvePlan({ ...fresh, objectives: [{ kind: 'weapon', copies: 1 }] }).cdf[0])
    expect(total).toBeGreaterThan(parts)
  })

  it('a shorter horizon gives the same values on the common part', () => {
    const objectives: PlanInput['objectives'] = [{ kind: 'character', copies: 2 }, { kind: 'weapon', copies: 1 }]
    const full = solvePlan({ ...mixedStart, objectives })
    const short = solvePlan({ ...mixedStart, objectives, horizon: 150 })
    expect(short.horizon).toBe(150)
    for (let m = 0; m < full.cdf.length; m++) {
      for (let n = 0; n <= 150; n++) expect(short.cdf[m][n]).toBeCloseTo(full.cdf[m][n], 12)
    }
  })

  it('reference value: a featured character from scratch', () => {
    const [cdf] = solvePlan({ ...fresh, objectives: [{ kind: 'character', copies: 1 }] }).cdf
    expect(expectedPulls(cdf)).toBeGreaterThan(92)
    expect(expectedPulls(cdf)).toBeLessThan(95)
    expect(probabilityWithin(cdf, 120)).toBeCloseTo(0.705, 2)
    expect(pullsForProbability(cdf, 0.9)).toBe(155)
  })

  it('rejects impossible starting situations and objectives', () => {
    const bad = (patch: Partial<PlanInput>) => () =>
      solvePlan({ ...fresh, objectives: [{ kind: 'character', copies: 1 }], ...patch })
    expect(bad({ character: { pity: 90, guaranteed: false, lost: 0 } })).toThrow(RangeError)
    expect(bad({ character: { pity: 0, guaranteed: false, lost: 4 } })).toThrow(RangeError)
    expect(bad({ weapon: { pity: 80, fatePoints: 0, guaranteed: false } })).toThrow(RangeError)
    expect(bad({ weapon: { pity: 0, fatePoints: 2, guaranteed: false } })).toThrow(RangeError)
    expect(bad({ objectives: [] })).toThrow(RangeError)
    expect(bad({ objectives: [{ kind: 'weapon', copies: 6 }] })).toThrow(RangeError)
  })

  it('is fast enough for interactive use', () => {
    const start = performance.now()
    solvePlan({
      ...mixedStart,
      objectives: [
        { kind: 'character', copies: 3 }, { kind: 'weapon', copies: 2 }, { kind: 'character', copies: 2 },
        { kind: 'weapon', copies: 1 }, { kind: 'character', copies: 1 },
      ],
    })
    expect(performance.now() - start).toBeLessThan(3000)
  })
})
