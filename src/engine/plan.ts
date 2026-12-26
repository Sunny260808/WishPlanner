// Domain entry point: "character / weapon objectives from my current situation" on top of the generic solver.
import {
  type CharacterStart,
  type WeaponStart,
  characterBanner,
  characterStart,
  createWeaponBanner,
  weaponBanner,
  weaponStart,
} from './banner'
import { type SolverResult, solve } from './solver'

export type ObjectiveKind = 'character' | 'weapon'

/** `copies` wanted copies: 1 = C0 / R1, 7 = C6, 5 = R5. */
export interface Objective {
  readonly kind: ObjectiveKind
  readonly copies: number
}

export const MAX_COPIES: Record<ObjectiveKind, number> = { character: 7, weapon: 5 }
export const MAX_OBJECTIVES = 8

export interface PlanInput {
  readonly objectives: readonly Objective[]
  readonly character: CharacterStart
  readonly weapon: WeaponStart
  /** Stop computing after this many pulls (faster). Default: exact worst case. */
  readonly horizon?: number
  /** Override the weapon 5★ table (used by tests to reproduce the ramp of the reference simulation). Default: calibrated table. */
  readonly weaponRates?: readonly number[]
}

export function solvePlan(plan: PlanInput): SolverResult {
  const weapon = plan.weaponRates ? createWeaponBanner(plan.weaponRates) : weaponBanner
  if (plan.objectives.length > MAX_OBJECTIVES) throw new RangeError(`At most ${MAX_OBJECTIVES} objectives.`)
  for (const objective of plan.objectives) {
    if (objective.copies > MAX_COPIES[objective.kind]) {
      throw new RangeError(`${objective.kind}: at most ${MAX_COPIES[objective.kind]} copies.`)
    }
  }
  return solve({
    banners: {
      character: { banner: characterBanner, start: characterStart(plan.character) },
      weapon: { banner: weapon, start: weaponStart(plan.weapon, weapon) },
    },
    objectives: plan.objectives.map((o) => ({ banner: o.kind, copies: o.copies })),
    horizon: plan.horizon,
  })
}
