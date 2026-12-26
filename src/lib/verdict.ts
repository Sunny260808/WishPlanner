// Four readable levels on top of the exact percentage. They never replace it: they only help to decide quickly.
export type VerdictLevel = 'safe' | 'likely' | 'risky' | 'unlikely'

export interface Verdict {
  readonly level: VerdictLevel
  readonly label: string
  /** CSS custom property holding the colour of this level (defined in app.css). */
  readonly color: string
  readonly summary: string
}

/** Minimum probability for each level, best first. */
export const VERDICT_THRESHOLDS: readonly (readonly [VerdictLevel, number])[] = [
  ['safe', 0.9],
  ['likely', 0.6],
  ['risky', 0.3],
  ['unlikely', 0],
]

const VERDICTS: Record<VerdictLevel, Verdict> = {
  safe: { level: 'safe', label: 'Sûr', color: 'var(--safe)', summary: 'Tu peux y aller sereinement.' },
  likely: { level: 'likely', label: 'Probable', color: 'var(--likely)', summary: 'Plutôt bien parti, mais une mauvaise série reste possible.' },
  risky: { level: 'risky', label: 'Risqué', color: 'var(--risky)', summary: 'C’est un pari : prévois de la marge ou revois ton plan.' },
  unlikely: { level: 'unlikely', label: 'Improbable', color: 'var(--unlikely)', summary: 'Il faudrait beaucoup de chance.' },
}

export function verdictFor(probability: number): Verdict {
  for (const [level, threshold] of VERDICT_THRESHOLDS) {
    if (probability >= threshold - 1e-12) return VERDICTS[level]
  }
  return VERDICTS.unlikely
}
