const STEPS = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000]

export interface ChartDomain {
  readonly xMax: number
  readonly step: number
}

/**
 * Horizontal range of the probability chart. It follows the curve (up to 99.9 %), and only stretches to the user's
 * pull count when that stays within 1.5x of the curve, so a huge budget does not flatten the interesting part.
 */
export function chartDomain(p999: number, pulls: number): ChartDomain {
  const wanted = Math.max(20, p999, Math.min(pulls, p999 * 1.5))
  const step = STEPS.find((s) => wanted / s <= 8) ?? STEPS[STEPS.length - 1]
  return { xMax: Math.ceil(wanted / step) * step, step }
}
