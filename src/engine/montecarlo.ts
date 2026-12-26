// Monte-Carlo simulation of a whole timeline: several banner phases, each with its own income and its own objectives.
//
// Why simulate instead of solving exactly (as the Simulation page does)? With one fixed budget the state is small. Here
// the chance of the second objective depends on how many wishes the first one cost, on the pity and guarantee it left
// behind, and on what has been earned since: far too many combinations to enumerate. So we replay the timeline many times.
//
// Rules of one replay ("pull until you get it"):
//  - Income of a phase arrives during the phase and can be spent at its end (a player can always wait for the last day).
//  - In each phase, objectives are chased in priority order, one wish at a time, until obtained or until the wallet
//    cannot pay another wish. A failed objective drains the wallet; the next ones then start from what is left.
//  - Pity and guarantees carry over between phases. When a new weapon banner starts, the fate point is lost but the
//    "next 5★ is a featured weapon" guarantee (earned by a permanent 5★) is kept: it does not belong to one banner.
//  - Objectives on the same item share their copies: what an earlier objective got counts for the later one, and what it
//    missed is still to get (C0 now, then C1 later = two copies in total, not "one more after a success").
//
// Two passes with the same random numbers per replay:
//  - "real": the wallet is a hard limit. Gives the chance of each objective, of everything, and the wallet over time.
//  - "debt": the wallet may go negative, so every objective succeeds; the deepest hole of a replay is exactly the number of
//    extra wishes it needed. Since both passes draw the same numbers until the first failure, "everything succeeds" means
//    the same thing in both, which makes "chance with N more wishes" exact (no new simulation needed).
import {
  type Banner,
  type CharacterStart,
  type WeaponStart,
  characterBanner,
  characterStart,
  weaponBanner,
  weaponStart,
} from './banner'
import { MAX_COPIES, type ObjectiveKind } from './plan'
import { PRIMOGEMS_PER_PULL } from './rates'

export interface TimelineObjective {
  readonly id: string
  readonly kind: ObjectiveKind
  /**
   * Wanted copies: 1 = C0 / R1. Counted from the situation at the start of the plan. With `item`, it is the total to hold
   * on that item, so copies obtained by an earlier objective on the same item already count.
   */
  readonly copies: number
  /** Which item the objective is about, when known. Objectives with the same kind and `item` share their copies. */
  readonly item?: string
}

export interface TimelineSlot {
  /** Primogems that arrive during this phase (an intertwined fate counts as 160). Whole number. */
  readonly income: number
  /** Objectives of this phase, in priority order. */
  readonly objectives: readonly TimelineObjective[]
}

export interface TimelineInput {
  /** Primogems available now (an intertwined fate counts as 160). Whole number. */
  readonly wallet: number
  readonly slots: readonly TimelineSlot[]
  readonly character: CharacterStart
  readonly weapon: WeaponStart
}

export interface SimulationOptions {
  readonly runs: number
  readonly seed?: number
}

export const DEFAULT_SEED = 0x57495348
export const EXTRA_TARGETS = [0.5, 0.75, 0.9, 0.99] as const

export interface ObjectiveChance {
  readonly id: string
  /** Index of the phase in the input. */
  readonly slot: number
  /** Chance to obtain this objective, whatever happened to the others. */
  readonly chance: number
  /** Chance to obtain this objective and all the ones before it (priority order). */
  readonly cumulative: number
}

export interface ExtraNeeded {
  readonly probability: number
  /** Extra wishes, available right now, that would be enough to reach `probability` for the whole plan. 0 = already there. */
  readonly pulls: number
}

/** Spread of the wallet (in wishes) over the replays: 10 % of them end below p10, 90 % below p90. */
export interface WalletBand {
  readonly p10: number
  readonly p50: number
  readonly p90: number
}

export interface SlotWallet {
  /** At the end of the phase, income included, before spending. */
  readonly before: WalletBand
  /** After the phase's objectives have been chased. */
  readonly after: WalletBand
}

export interface TimelineResult {
  readonly runs: number
  readonly elapsedMs: number
  /** Chance that every objective is obtained. */
  readonly all: number
  readonly objectives: readonly ObjectiveChance[]
  readonly extra: readonly ExtraNeeded[]
  readonly wallet: { readonly start: number; readonly slots: readonly SlotWallet[] }
}

/** Half-width of the 95 % confidence interval of a simulated probability (the "± x pts" shown to the user). */
export function halfWidth95(probability: number, runs: number): number {
  return 1.96 * Math.sqrt((probability * (1 - probability)) / runs)
}

// ---- random numbers --------------------------------------------------------------------------------------------------
// xoshiro128**: small, fast, long period. Each replay gets its own stream, derived from (seed, replay number), so a replay
// never depends on the others and the two passes can reproduce the same draws.

function mix(x: number): number {
  let z = x ^ (x >>> 16)
  z = Math.imul(z, 0x21f0aaad)
  z ^= z >>> 15
  z = Math.imul(z, 0x735a2d97)
  z ^= z >>> 15
  return z | 0
}

class Rng {
  private s0 = 0
  private s1 = 0
  private s2 = 0
  private s3 = 0

  seed(seed: number, stream: number): void {
    let x = (seed ^ Math.imul(stream + 1, 0x85ebca6b)) | 0
    x = (x + 0x9e3779b9) | 0
    this.s0 = mix(x)
    x = (x + 0x9e3779b9) | 0
    this.s1 = mix(x)
    x = (x + 0x9e3779b9) | 0
    this.s2 = mix(x)
    x = (x + 0x9e3779b9) | 0
    this.s3 = mix(x)
  }

  /** Uniform in [0, 1). */
  next(): number {
    const s1 = this.s1
    let r = Math.imul(s1, 5)
    r = (r << 7) | (r >>> 25)
    r = Math.imul(r, 9)
    const t = s1 << 9
    this.s2 ^= this.s0
    this.s3 ^= s1
    this.s1 = s1 ^ this.s2
    this.s0 ^= this.s3
    this.s2 ^= t
    this.s3 = (this.s3 << 11) | (this.s3 >>> 21)
    return (r >>> 0) / 4294967296
  }
}

// ---- banners, flattened for speed -------------------------------------------------------------------------------------

interface CompiledBanner {
  readonly rates: Float64Array
  /** Per state: cumulative probability of each possible 5★ outcome. */
  readonly cumulative: readonly Float64Array[]
  readonly hit: readonly Uint8Array[]
  readonly next: readonly Uint8Array[]
}

function compile(banner: Banner): CompiledBanner {
  const cumulative: Float64Array[] = []
  const hit: Uint8Array[] = []
  const next: Uint8Array[] = []
  for (let state = 0; state < banner.stateCount; state++) {
    const outcomes = banner.outcomes(state)
    const cum = new Float64Array(outcomes.length)
    let sum = 0
    outcomes.forEach((outcome, i) => {
      sum += outcome.prob
      cum[i] = sum
    })
    cum[cum.length - 1] = 1 // absorb rounding so a draw always lands on an outcome
    cumulative.push(cum)
    hit.push(Uint8Array.from(outcomes, (o) => (o.hit ? 1 : 0)))
    next.push(Uint8Array.from(outcomes, (o) => o.next))
  }
  return { rates: Float64Array.from(banner.rates), cumulative, hit, next }
}

const CHARACTER = compile(characterBanner)
const WEAPON = compile(weaponBanner)

/** The moving part of one banner during a replay. */
interface Track {
  pity: number
  state: number
  readonly banner: CompiledBanner
}

/** One wish: -1 = no 5★, 0 = a 5★ that is not the wanted item, 1 = the wanted item. */
function pullOnce(track: Track, rng: Rng): number {
  const banner = track.banner
  if (rng.next() >= banner.rates[track.pity]) {
    track.pity++
    return -1
  }
  track.pity = 0
  const state = track.state
  const cum = banner.cumulative[state]
  const u = rng.next()
  let i = 0
  while (i < cum.length - 1 && u >= cum[i]) i++
  track.state = banner.next[state][i]
  return banner.hit[state][i]
}

// ---- the plan, flattened ----------------------------------------------------------------------------------------------

interface CompiledPlan {
  readonly wallet: number
  readonly slotCount: number
  readonly income: Float64Array
  /** objectiveStart[s]..objectiveStart[s + 1] are the objectives of slot s. */
  readonly objectiveStart: Int32Array
  readonly objectiveCount: number
  readonly kind: Uint8Array
  readonly copies: Uint8Array
  readonly slotOf: Int32Array
  /** Objectives that share an item share a group number; -1 = an item of its own. */
  readonly group: Int32Array
  readonly groupCount: number
  readonly ids: readonly string[]
  readonly characterPity: number
  readonly characterState: number
  readonly weaponPity: number
  readonly weaponState: number
}

const wholeNumber = (value: number, what: string) => {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${what} must be a number of primogems, 0 or more.`)
  return Math.round(value)
}

function compilePlan(input: TimelineInput): CompiledPlan {
  // Phases after the last objective cannot change any result: leave them out.
  let last = -1
  input.slots.forEach((slot, s) => {
    if (slot.objectives.length > 0) last = s
  })
  const slots = input.slots.slice(0, last + 1)
  const objectiveCount = slots.reduce((n, slot) => n + slot.objectives.length, 0)

  const income = new Float64Array(slots.length)
  const objectiveStart = new Int32Array(slots.length + 1)
  const kind = new Uint8Array(objectiveCount)
  const copies = new Uint8Array(objectiveCount)
  const slotOf = new Int32Array(objectiveCount)
  const group = new Int32Array(objectiveCount).fill(-1)
  const groupOf = new Map<string, number>()
  const ids: string[] = []
  let o = 0
  slots.forEach((slot, s) => {
    income[s] = wholeNumber(slot.income, 'Income')
    objectiveStart[s] = o
    for (const objective of slot.objectives) {
      if (!Number.isInteger(objective.copies) || objective.copies < 1 || objective.copies > MAX_COPIES[objective.kind]) {
        throw new RangeError(`${objective.kind}: copies must be 1..${MAX_COPIES[objective.kind]}.`)
      }
      kind[o] = objective.kind === 'character' ? 0 : 1
      copies[o] = objective.copies
      slotOf[o] = s
      if (objective.item !== undefined) {
        const key = `${objective.kind}:${objective.item}`
        let g = groupOf.get(key)
        if (g === undefined) {
          g = groupOf.size
          groupOf.set(key, g)
        }
        group[o] = g
      }
      ids.push(objective.id)
      o++
    }
  })
  objectiveStart[slots.length] = o

  const c = characterStart(input.character)
  const w = weaponStart(input.weapon)
  return {
    wallet: wholeNumber(input.wallet, 'Wallet'),
    slotCount: slots.length,
    income,
    objectiveStart,
    objectiveCount,
    kind,
    copies,
    slotOf,
    group,
    groupCount: groupOf.size,
    ids,
    characterPity: c.pity,
    characterState: c.state,
    weaponPity: w.pity,
    weaponState: w.state,
  }
}

// ---- one replay ------------------------------------------------------------------------------------------------------

interface Recorder {
  readonly runs: number
  readonly ok: Uint8Array
  readonly before: Float32Array
  readonly after: Float32Array
}

/** Hard stop for a single objective; unreachable thanks to hard pity, it only guards against an endless loop. */
const MAX_PULLS_PER_OBJECTIVE = 20_000

/**
 * Plays the timeline once. Returns the lowest wallet seen right after a wish (+Infinity when no wish was made).
 * With `debt`, wishes are never refused, so the return value measures how deep the wallet would have had to dig.
 */
function playRun(
  plan: CompiledPlan,
  character: Track,
  weapon: Track,
  rng: Rng,
  debt: boolean,
  record: Recorder | null,
  run: number,
  copiesOf: Int32Array,
): number {
  character.pity = plan.characterPity
  character.state = plan.characterState
  weapon.pity = plan.weaponPity
  weapon.state = plan.weaponState
  copiesOf.fill(0)

  let wallet = plan.wallet
  let low = Infinity
  let o = 0
  for (let s = 0; s < plan.slotCount; s++) {
    wallet += plan.income[s]
    // A new weapon banner starts: the fate point is lost; the pity counter and the "featured weapon guaranteed" flag
    // (state bit 0) are kept. The flag follows the last 5★ weapon, whatever the banner it came from.
    if (s > 0) weapon.state &= 1
    if (record) record.before[s * record.runs + run] = wallet

    const end = plan.objectiveStart[s + 1]
    for (; o < end; o++) {
      const track = plan.kind[o] === 0 ? character : weapon
      const wanted = plan.copies[o]
      const g = plan.group[o]
      // Copies of the same item already got by an earlier objective count here; a missed copy is still to get.
      let got = g >= 0 ? copiesOf[g] : 0
      let spent = 0
      while (got < wanted && spent < MAX_PULLS_PER_OBJECTIVE) {
        if (!debt && wallet < PRIMOGEMS_PER_PULL) break
        wallet -= PRIMOGEMS_PER_PULL
        spent++
        if (wallet < low) low = wallet
        if (pullOnce(track, rng) === 1) got++
      }
      if (g >= 0) copiesOf[g] = got
      if (record) record.ok[o] = got >= wanted ? 1 : 0
    }
    if (record) record.after[s * record.runs + run] = wallet
  }
  return low
}

// ---- results ---------------------------------------------------------------------------------------------------------

function band(values: Float32Array): WalletBand {
  const sorted = values.slice().sort()
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] / PRIMOGEMS_PER_PULL
  return { p10: at(0.1), p50: at(0.5), p90: at(0.9) }
}

/** Replays the timeline `runs` times and summarises. Deterministic for a given input, `runs` and `seed`. */
export function simulateTimeline(input: TimelineInput, options: SimulationOptions): TimelineResult {
  const started = performance.now()
  const plan = compilePlan(input)
  const runs = Math.max(1, Math.floor(options.runs))
  const seed = options.seed ?? DEFAULT_SEED
  const startWallet = plan.wallet / PRIMOGEMS_PER_PULL

  if (plan.objectiveCount === 0) {
    return { runs, elapsedMs: performance.now() - started, all: 1, objectives: [], extra: [], wallet: { start: startWallet, slots: [] } }
  }

  const rng = new Rng()
  const character: Track = { pity: 0, state: 0, banner: CHARACTER }
  const weapon: Track = { pity: 0, state: 0, banner: WEAPON }
  const copiesOf = new Int32Array(plan.groupCount)

  // Pass 1: the wallet is a hard limit.
  const recorder: Recorder = {
    runs,
    ok: new Uint8Array(plan.objectiveCount),
    before: new Float32Array(plan.slotCount * runs),
    after: new Float32Array(plan.slotCount * runs),
  }
  const done = new Int32Array(plan.objectiveCount)
  const cumulative = new Int32Array(plan.objectiveCount)
  let all = 0
  for (let run = 0; run < runs; run++) {
    rng.seed(seed, run)
    playRun(plan, character, weapon, rng, false, recorder, run, copiesOf)
    let sofar = true
    for (let o = 0; o < plan.objectiveCount; o++) {
      if (recorder.ok[o] === 1) done[o]++
      else sofar = false
      if (sofar) cumulative[o]++
    }
    if (sofar) all++
  }

  // Pass 2: the wallet may go negative; how deep it goes is the number of extra wishes that run needed.
  const need = new Int32Array(runs)
  for (let run = 0; run < runs; run++) {
    rng.seed(seed, run)
    const low = playRun(plan, character, weapon, rng, true, null, run, copiesOf)
    need[run] = low < 0 ? Math.ceil(-low / PRIMOGEMS_PER_PULL) : 0
  }
  need.sort()
  const extra = EXTRA_TARGETS.map((probability): ExtraNeeded => {
    const index = Math.min(runs - 1, Math.max(0, Math.ceil(probability * runs) - 1))
    return { probability, pulls: need[index] }
  })

  const slots: SlotWallet[] = []
  for (let s = 0; s < plan.slotCount; s++) {
    slots.push({
      before: band(recorder.before.subarray(s * runs, (s + 1) * runs)),
      after: band(recorder.after.subarray(s * runs, (s + 1) * runs)),
    })
  }

  return {
    runs,
    elapsedMs: performance.now() - started,
    all: all / runs,
    objectives: plan.ids.map((id, o) => ({ id, slot: plan.slotOf[o], chance: done[o] / runs, cumulative: cumulative[o] / runs })),
    extra,
    wallet: { start: startWallet, slots },
  }
}
