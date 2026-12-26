// Wish rates. Single source of truth for the engine; every undocumented assumption lives here, named.

/** Primogems (or genesis crystals) that buy one wish; an intertwined fate buys one wish by itself. */
export const PRIMOGEMS_PER_PULL = 160

/** CHARACTER_5STAR[i] = chance of a 5★ on pull i + 1 since the last 5★ (index 0..89). Hard pity at pull 90. */
export const CHARACTER_5STAR: readonly number[] = [
  ...Array<number>(73).fill(0.006),
  ...Array.from({ length: 16 }, (_, k) => Math.round((0.006 + 0.06 * (k + 1)) * 1000) / 1000),
  1,
]

// ---- Weapon banner -------------------------------------------------------------------------------------------------
export const WEAPON_BASE_RATE = 0.007
/** Soft pity: the first pull (1-based) whose 5★ chance is raised. Measured by the community, not published. */
export const WEAPON_SOFT_PITY = 63
export const WEAPON_HARD_PITY = 80

/**
 * ASSUMPTION: the exact shape of the weapon soft-pity ramp is not documented. We use a linear ramp whose slope is
 * calibrated so the long-run 5★ rate matches the only official figure, 1.850 % (slope 0.043 gives 1.8499 %).
 * An earlier prototype used 0.055 (1.865 %), which gives almost the same overall rate. Community sources quote "+7 %/pull", which cannot match 1.85 %.
 */
export const WEAPON_RAMP_PER_PULL = 0.043

/** WEAPON_5STAR[i] = chance of a 5★ on pull i + 1 since the last 5★ (index 0..79). Hard pity at pull 80. */
export function weaponTable(ramp: number = WEAPON_RAMP_PER_PULL): readonly number[] {
  const rates = Array<number>(WEAPON_SOFT_PITY - 1).fill(WEAPON_BASE_RATE)
  for (let k = 1; k < WEAPON_HARD_PITY - WEAPON_SOFT_PITY + 1; k++) {
    rates.push(Math.min(1, Math.round((WEAPON_BASE_RATE + ramp * k) * 10000) / 10000))
  }
  rates.push(1)
  return rates
}
export const WEAPON_5STAR: readonly number[] = weaponTable()

/** Chance that a 5★ weapon is one of the two featured weapons, and that it is the one we chose (Epitomized Path). */
export const WEAPON_FEATURED_SHARE = 0.75
export const WEAPON_CHOSEN_SHARE = 0.375
/** Fate points needed to guarantee the chosen weapon (1 since version 5.0). */
export const FATE_POINTS_NEEDED = 1

// ---- Character banner: chance to win the 50/50 depending on consecutive lost 50/50 (Capturing Radiance) ----------
/**
 * ASSUMPTION: CHARACTER_WIN_5050[k] = chance to win the 50/50 after k lost 50/50 in a row. The game does not publish
 * Capturing Radiance (version 5.0 and later); these values (50 %, 50 %, 75 %, 100 %) are the community's reading of it, which
 * gives about 55 % of featured 5★ in the long run. If the real mechanism differs, every character result moves with it.
 * The wording "modèle de la communauté" in the pages' footers must follow any change here.
 */
export const CHARACTER_WIN_5050: readonly number[] = [0.5, 0.5, 0.75, 1]

/** Pull number (1-based) from which the character 5★ chance is raised, and the guaranteed pull. */
export const CHARACTER_SOFT_PITY = 74
export const CHARACTER_HARD_PITY = 90

/** Mean number of pulls between two 5★ (the expected value of the waiting time). */
export function meanPullsPer5Star(table: readonly number[]): number {
  let survive = 1
  let mean = 0
  for (const p of table) {
    mean += survive // P(waiting time >= this pull)
    survive *= 1 - p
  }
  return mean
}

/** Long-run 5★ rate per pull ("consolidated rate"). */
export function consolidated5StarRate(table: readonly number[]): number {
  return 1 / meanPullsPer5Star(table)
}
