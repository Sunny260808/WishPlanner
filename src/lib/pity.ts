import { CHARACTER_HARD_PITY, CHARACTER_SOFT_PITY, WEAPON_HARD_PITY, WEAPON_SOFT_PITY } from '../engine/rates'
import type { ObjectiveKind } from '../engine/plan'

export interface PityScale {
  readonly soft: number
  readonly hard: number
}

export const PITY_SCALE: Record<ObjectiveKind, PityScale> = {
  character: { soft: CHARACTER_SOFT_PITY, hard: CHARACTER_HARD_PITY },
  weapon: { soft: WEAPON_SOFT_PITY, hard: WEAPON_HARD_PITY },
}

const pulls = (n: number) => `${n} vœu${n > 1 ? 'x' : ''}`

/**
 * Plain-language reading of a pity counter ("pulls since the last 5★").
 * The next pull is number pity + 1; the guaranteed pull is number `hard`.
 */
export function pityHint(kind: ObjectiveKind, pity: number): string {
  const { soft, hard } = PITY_SCALE[kind]
  const untilHard = hard - pity
  if (pity + 1 >= soft) return `Soft pity en cours · 5★ garanti dans ${pulls(untilHard)} au plus`
  return `Soft pity dans ${pulls(soft - pity)} · 5★ garanti dans ${pulls(untilHard)} au plus`
}
