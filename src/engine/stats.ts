// Reading a cumulative distribution `cdf[n]` = P(success within n pulls).

/** Probability of success with `pulls` pulls (beyond the computed horizon the last known value is returned). */
export function probabilityWithin(cdf: Float64Array, pulls: number): number {
  if (pulls < 0) return 0
  return cdf[Math.min(Math.floor(pulls), cdf.length - 1)]
}

/** Smallest number of pulls giving at least `probability` of success, or null if the horizon is too short. */
export function pullsForProbability(cdf: Float64Array, probability: number): number | null {
  for (let n = 0; n < cdf.length; n++) if (cdf[n] >= probability - 1e-12) return n
  return null
}

/** Expected number of pulls (sum of P(not done within n)); only meaningful when the cdf reaches ~1 within the horizon. */
export function expectedPulls(cdf: Float64Array): number {
  let sum = 0
  for (let n = 0; n < cdf.length; n++) sum += 1 - cdf[n]
  return sum
}
