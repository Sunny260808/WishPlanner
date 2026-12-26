import type { ObjectiveKind } from '../engine/plan'

export const KIND_NAME: Record<ObjectiveKind, string> = { character: 'Personnage', weapon: 'Arme' }

/** C0 = 1 copy of a character, R1 = 1 copy of a weapon. */
export function levelLabel(kind: ObjectiveKind, copies: number): string {
  return kind === 'character' ? `C${copies - 1}` : `R${copies}`
}

export function objectiveLabel(kind: ObjectiveKind, copies: number): string {
  return `${KIND_NAME[kind]} ${levelLabel(kind, copies)}`
}

/**
 * Colour of an objective's curve and dots. The last objective is the whole plan, so it takes the gold
 * of the main curve; the others get the secondary palette in order.
 */
export function objectiveColor(index: number, count: number): string {
  return count > 1 && index === count - 1 ? 'var(--gold)' : `var(--curve-${(index % 8) + 1})`
}

export function describePlan(objectives: readonly { kind: ObjectiveKind; copies: number }[]): string {
  return objectives.map((o) => objectiveLabel(o.kind, o.copies)).join(' puis ')
}
