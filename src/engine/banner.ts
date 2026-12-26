// A "banner" describes how 5★ pulls behave, independently of what we want to obtain.
//
// Between two 5★ the waiting time only depends on the pity counter (`rates`). When a 5★ drops, the banner state decides
// whether it is the item we want (`hit`) and which state follows. Keeping this tiny interface generic is what would let
// another gacha game reuse the solver: only the banners change.
import {
  CHARACTER_5STAR,
  CHARACTER_WIN_5050,
  FATE_POINTS_NEEDED,
  WEAPON_CHOSEN_SHARE,
  WEAPON_FEATURED_SHARE,
  weaponTable,
} from './rates'

/** What a 5★ can be: with probability `prob` it is the wanted item (`hit`) and the banner moves to state `next`. */
export interface Outcome {
  readonly prob: number
  readonly hit: boolean
  readonly next: number
}

export interface Banner {
  readonly name: string
  /** rates[i] = chance of a 5★ on the (i + 1)-th pull since the last 5★; the last entry must be 1 (hard pity). */
  readonly rates: readonly number[]
  readonly stateCount: number
  /** Upper bound of 5★ events needed before a hit, whatever the state (used to size the time horizon). */
  readonly maxEventsPerHit: number
  /** Possible results of the next 5★ when the banner is in `state`. Probabilities sum to 1. */
  outcomes(state: number): readonly Outcome[]
}

/** Where a banner stands: `state` and the current pity counter (pulls since the last 5★). */
export interface BannerStart {
  readonly state: number
  readonly pity: number
}

// ---- Character banner ------------------------------------------------------------------------------------------------
// State = guaranteed * 4 + lost, where `lost` (0..3) counts lost 50/50 in a row (it is not reset by a guaranteed win).

export interface CharacterStart {
  /** Pulls since the last 5★, 0..89. */
  readonly pity: number
  /** The next 5★ is guaranteed to be the featured character. */
  readonly guaranteed: boolean
  /** Lost 50/50 in a row, 0..3. */
  readonly lost: number
}

export const characterBanner: Banner = {
  name: 'character',
  rates: CHARACTER_5STAR,
  stateCount: 8,
  maxEventsPerHit: 2,
  outcomes(state) {
    const guaranteed = state >= 4
    const lost = state % 4
    if (guaranteed) return [{ prob: 1, hit: true, next: lost }]
    const win = CHARACTER_WIN_5050[lost]
    const result: Outcome[] = [{ prob: win, hit: true, next: 0 }]
    if (win < 1) result.push({ prob: 1 - win, hit: false, next: 4 + lost + 1 })
    return result
  },
}

export function characterStart(start: CharacterStart): BannerStart {
  if (!Number.isInteger(start.pity) || start.pity < 0 || start.pity >= CHARACTER_5STAR.length) {
    throw new RangeError(`Character pity must be an integer in 0..${CHARACTER_5STAR.length - 1}.`)
  }
  if (!Number.isInteger(start.lost) || start.lost < 0 || start.lost >= CHARACTER_WIN_5050.length) {
    throw new RangeError(`Lost 50/50 must be an integer in 0..${CHARACTER_WIN_5050.length - 1}.`)
  }
  return { pity: start.pity, state: (start.guaranteed ? 4 : 0) + start.lost }
}

// ---- Weapon banner ---------------------------------------------------------------------------------------------------
// State = fatePoints * 2 + guaranteed, where `guaranteed` means "the next 5★ is a featured weapon" (after a standard one).

export interface WeaponStart {
  /** Pulls since the last 5★, 0..79. */
  readonly pity: number
  /** Fate points on the current banner, 0..FATE_POINTS_NEEDED. */
  readonly fatePoints: number
  /** The next 5★ is guaranteed to be one of the two featured weapons. */
  readonly guaranteed: boolean
}

/** Weapon banner for a given soft-pity ramp (the default calibrated ramp is used unless a test overrides it). */
export function createWeaponBanner(rates: readonly number[] = weaponTable()): Banner {
  if (FATE_POINTS_NEEDED !== 1) throw new Error('The weapon state model assumes exactly one fate point.')
  return {
    name: 'weapon',
    rates,
    stateCount: 4,
    maxEventsPerHit: 2,
    outcomes(state) {
      const fatePoints = state >> 1
      const guaranteed = (state & 1) === 1
      if (fatePoints >= FATE_POINTS_NEEDED) return [{ prob: 1, hit: true, next: 0 }]
      if (guaranteed) {
        return [
          { prob: 0.5, hit: true, next: 0 },
          { prob: 0.5, hit: false, next: 2 }, // the other featured weapon: one fate point
        ]
      }
      return [
        { prob: WEAPON_CHOSEN_SHARE, hit: true, next: 0 },
        { prob: WEAPON_FEATURED_SHARE - WEAPON_CHOSEN_SHARE, hit: false, next: 2 },
        { prob: 1 - WEAPON_FEATURED_SHARE, hit: false, next: 3 }, // standard 5★: fate point + guarantee
      ]
    },
  }
}

export const weaponBanner: Banner = createWeaponBanner()

export function weaponStart(start: WeaponStart, banner: Banner = weaponBanner): BannerStart {
  if (!Number.isInteger(start.pity) || start.pity < 0 || start.pity >= banner.rates.length) {
    throw new RangeError(`Weapon pity must be an integer in 0..${banner.rates.length - 1}.`)
  }
  if (!Number.isInteger(start.fatePoints) || start.fatePoints < 0 || start.fatePoints > FATE_POINTS_NEEDED) {
    throw new RangeError(`Fate points must be an integer in 0..${FATE_POINTS_NEEDED}.`)
  }
  return { pity: start.pity, state: start.fatePoints * 2 + (start.guaranteed ? 1 : 0) }
}
