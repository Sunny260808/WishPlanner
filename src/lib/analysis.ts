// Turns the raw solver output into what the page needs. Split in two on purpose:
//  - analyzePlan: heavy part, depends on the plan and the starting situation only;
//  - readAt: cheap part, depends on the number of pulls (it changes on every drag of the chart marker).
import type { CharacterStart, WeaponStart } from '../engine/banner'
import { type Objective, type ObjectiveKind, solvePlan } from '../engine/plan'
import { expectedPulls, probabilityWithin, pullsForProbability } from '../engine/stats'
import { objectiveLabel } from './labels'

export interface PlanObjective extends Objective {
  readonly id: string
}

export interface PlanInput {
  readonly objectives: readonly PlanObjective[]
  readonly character: CharacterStart
  readonly weapon: WeaponStart
}

export const THRESHOLD_PROBABILITIES = [0.5, 0.75, 0.9, 0.99] as const

export interface Threshold {
  readonly probability: number
  readonly pulls: number
}

export interface ObjectiveCurve {
  readonly id: string
  readonly kind: ObjectiveKind
  readonly copies: number
  readonly label: string
  /** cdf[n] = chance that this objective AND all the previous ones are done within n pulls. */
  readonly cdf: Float64Array
  readonly median: number
  readonly p90: number
}

export interface TotalCurve {
  readonly cdf: Float64Array
  readonly mean: number
  /** Fewest pulls with a non-zero chance of finishing. */
  readonly best: number
  /** Pulls after which success is practically certain (chance ≥ 1 − 1e-12, i.e. the unluckiest possible runs). */
  readonly worst: number
  readonly p10: number
  readonly p50: number
  readonly p90: number
  readonly p99: number
  readonly p999: number
  readonly thresholds: readonly Threshold[]
}

export interface PlanAnalysis {
  readonly elapsedMs: number
  readonly horizon: number
  readonly objectives: readonly ObjectiveCurve[]
  readonly total: TotalCurve
}

export function analyzePlan(input: PlanInput): PlanAnalysis | null {
  if (input.objectives.length === 0) return null
  const started = performance.now()
  const result = solvePlan({
    objectives: input.objectives.map(({ kind, copies }) => ({ kind, copies })),
    character: input.character,
    weapon: input.weapon,
  })
  const at = (cdf: Float64Array, p: number) => pullsForProbability(cdf, p) ?? result.horizon

  let milestone = -1
  const objectives = input.objectives.map((objective): ObjectiveCurve => {
    milestone += objective.copies
    const cdf = result.cdf[milestone]
    return {
      id: objective.id,
      kind: objective.kind,
      copies: objective.copies,
      label: objectiveLabel(objective.kind, objective.copies),
      cdf,
      median: at(cdf, 0.5),
      p90: at(cdf, 0.9),
    }
  })

  const cdf = result.cdf[result.cdf.length - 1]
  let best = 0
  while (best < cdf.length - 1 && cdf[best] <= 1e-12) best++
  const total: TotalCurve = {
    cdf,
    mean: expectedPulls(cdf),
    best,
    worst: at(cdf, 1),
    p10: at(cdf, 0.1),
    p50: at(cdf, 0.5),
    p90: at(cdf, 0.9),
    p99: at(cdf, 0.99),
    p999: at(cdf, 0.999),
    thresholds: THRESHOLD_PROBABILITIES.map((probability) => ({ probability, pulls: at(cdf, probability) })),
  }
  return { elapsedMs: performance.now() - started, horizon: result.horizon, objectives, total }
}

export interface Reading {
  /** Chance of completing the whole plan with the given pulls. */
  readonly total: number
  /** Chance of completing each objective (and the ones before it), same order as the plan. */
  readonly objectives: readonly number[]
  /** Extra pulls needed for a noticeable improvement; null when the plan is already practically certain. */
  readonly boost: Boost | null
}

/** A "noticeable" improvement, in chance (10 percentage points). */
export const SIGNIFICANT_GAIN = 0.1
/** Beyond this chance the plan is considered settled: no further boost is suggested. */
const SETTLED = 0.999

export interface Boost {
  /** Extra pulls on top of the current ones. */
  readonly extra: number
  /** Chance reached with those extra pulls (the current chance + 10 points, capped at 99,9 %). */
  readonly target: number
}

/** Fewest extra pulls that raise the chance by SIGNIFICANT_GAIN (or to 99,9 % if that comes first). */
export function boostFor(plan: PlanAnalysis, pulls: number, total: number): Boost | null {
  if (total >= SETTLED) return null
  const target = Math.min(total + SIGNIFICANT_GAIN, SETTLED)
  const needed = pullsForProbability(plan.total.cdf, target)
  if (needed === null) return null
  return { extra: Math.max(1, needed - pulls), target }
}

export function readAt(plan: PlanAnalysis, pulls: number): Reading {
  const total = probabilityWithin(plan.total.cdf, pulls)
  return {
    total,
    objectives: plan.objectives.map((o) => probabilityWithin(o.cdf, pulls)),
    boost: boostFor(plan, pulls, total),
  }
}
