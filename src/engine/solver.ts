// Exact solver: probability of reaching each "milestone" (one wanted copy) within n pulls. No random numbers.
//
// Idea. We do not follow pull after pull but 5★ after 5★. Between two 5★ the waiting time has a known law (the
// "kernel"). A 5★ is the wanted item with some probability and moves the banner to a new state. Chaining these laws by
// convolution gives, for each milestone, the exact distribution of the pull at which it is reached.
//
// Several banners can be involved (e.g. "character C2, then weapon R1, then character C0"): pulls are spent on one
// objective after the other, the banner that is not being pulled keeps its state. We therefore carry the positions of all
// banners together (the "joint position") next to the time distribution.
import type { Banner, BannerStart } from './banner'

export interface BannerSetup {
  readonly banner: Banner
  readonly start: BannerStart
}

export interface SolverObjective {
  /** Key into `SolverInput.banners`. */
  readonly banner: string
  /** Number of wanted copies to obtain (each copy is a milestone). */
  readonly copies: number
}

export interface SolverInput {
  readonly banners: Readonly<Record<string, BannerSetup>>
  readonly objectives: readonly SolverObjective[]
  /** Stop computing after this many pulls (results beyond are not needed). Default: the exact worst case. */
  readonly horizon?: number
}

export interface Milestone {
  readonly objective: number
  /** 1-based copy number inside the objective. */
  readonly copy: number
  readonly banner: string
}

export interface SolverResult {
  readonly milestones: readonly Milestone[]
  /** cdf[m][n] = probability that milestone m is reached within n pulls (n = 0..horizon). */
  readonly cdf: readonly Float64Array[]
  readonly horizon: number
}

/** Banner position: a state at pity 0 (>= 0), or INITIAL = the user's starting state with their starting pity. */
const INITIAL = -1
const MAX_MILESTONES = 60
const MAX_WAIT_ROUNDS = 64

/** kernel[t] = probability that the next 5★ falls on the t-th pull, starting from a given pity (t >= 1). */
function kernelFor(rates: readonly number[], pity: number): Float64Array {
  const kernel = new Float64Array(rates.length - pity + 1)
  let survive = 1
  for (let i = pity; i < rates.length; i++) {
    kernel[i - pity + 1] = survive * rates[i]
    survive *= 1 - rates[i]
  }
  return kernel
}

/** dst[n + t] += src[n] * kernel[t] * scale, skipping the zero part of src (arrays are mostly empty). */
function convolveAdd(dst: Float64Array, src: Float64Array, kernel: Float64Array, scale: number): void {
  const horizon = dst.length - 1
  let lo = 0
  let hi = src.length - 1
  while (lo <= hi && src[lo] === 0) lo++
  while (hi >= lo && src[hi] === 0) hi--
  for (let n = lo; n <= hi; n++) {
    const v = src[n] * scale
    if (v === 0) continue
    const tMax = Math.min(kernel.length - 1, horizon - n)
    for (let t = 1; t <= tMax; t++) dst[n + t] += v * kernel[t]
  }
}

function addScaled(dst: Float64Array, src: Float64Array, scale: number): void {
  for (let i = 0; i < src.length; i++) dst[i] += src[i] * scale
}

interface JointEntry {
  readonly positions: number[]
  readonly time: Float64Array
}

export function solve(input: SolverInput): SolverResult {
  const names = Object.keys(input.banners)
  const index = new Map(names.map((name, i) => [name, i]))
  if (input.objectives.length === 0) throw new RangeError('At least one objective is required.')

  const milestones: Milestone[] = []
  input.objectives.forEach((objective, o) => {
    if (!index.has(objective.banner)) throw new RangeError(`Unknown banner "${objective.banner}".`)
    if (!Number.isInteger(objective.copies) || objective.copies < 1) {
      throw new RangeError('Each objective needs a positive whole number of copies.')
    }
    for (let copy = 1; copy <= objective.copies; copy++) milestones.push({ objective: o, copy, banner: objective.banner })
  })
  if (milestones.length > MAX_MILESTONES) throw new RangeError(`At most ${MAX_MILESTONES} copies in total.`)

  // Worst case: every copy needs the longest possible wait.
  const worstCase = milestones.reduce((sum, m) => {
    const banner = input.banners[m.banner].banner
    return sum + banner.maxEventsPerHit * banner.rates.length
  }, 0)
  const horizon = Math.min(input.horizon ?? worstCase, worstCase)

  const kernels = new Map<string, Float64Array>()
  const kernel = (bannerIndex: number, pity: number): Float64Array => {
    const key = `${bannerIndex}:${pity}`
    let cached = kernels.get(key)
    if (!cached) {
      cached = kernelFor(input.banners[names[bannerIndex]].banner.rates, pity)
      kernels.set(key, cached)
    }
    return cached
  }

  let layer = new Map<string, JointEntry>()
  const origin = new Float64Array(horizon + 1)
  origin[0] = 1
  const startPositions = names.map(() => INITIAL)
  layer.set(startPositions.join(','), { positions: startPositions, time: origin })

  const cdf: Float64Array[] = []
  for (const milestone of milestones) {
    const b = index.get(milestone.banner)!
    const setup = input.banners[milestone.banner]
    const stateOf = (position: number) => (position === INITIAL ? setup.start.state : position)
    const pityOf = (position: number) => (position === INITIAL ? setup.start.pity : 0)
    const next = new Map<string, JointEntry>()

    for (const entry of layer.values()) {
      // Wait for the next hit on banner b: chain 5★ events until one is the wanted item.
      const hits = new Map<number, Float64Array>()
      let pending = new Map<number, Float64Array>([[entry.positions[b], entry.time]])
      for (let round = 0; pending.size > 0; round++) {
        if (round >= MAX_WAIT_ROUNDS) throw new Error('Banner model never reaches a hit.')
        const following = new Map<number, Float64Array>()
        for (const [position, time] of pending) {
          const waited = new Float64Array(horizon + 1)
          convolveAdd(waited, time, kernel(b, pityOf(position)), 1)
          for (const outcome of setup.banner.outcomes(stateOf(position))) {
            const target = outcome.hit ? hits : following
            let array = target.get(outcome.next)
            if (!array) target.set(outcome.next, (array = new Float64Array(horizon + 1)))
            addScaled(array, waited, outcome.prob)
          }
        }
        pending = following
      }
      for (const [position, time] of hits) {
        const positions = entry.positions.slice()
        positions[b] = position
        const key = positions.join(',')
        const existing = next.get(key)
        if (existing) addScaled(existing.time, time, 1)
        else next.set(key, { positions, time })
      }
    }

    layer = next
    const cumulative = new Float64Array(horizon + 1)
    for (const entry of layer.values()) addScaled(cumulative, entry.time, 1)
    for (let n = 1; n <= horizon; n++) cumulative[n] += cumulative[n - 1]
    cdf.push(cumulative)
  }
  return { milestones, cdf, horizon }
}
