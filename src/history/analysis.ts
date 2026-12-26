// Turns a pull history into what the Historique page shows: where each banner stands now, the list of 5★ with their
// pity and 50/50 result, and the state to hand over to the Simulation. Pure functions, no Svelte, no DOM.
import {
  BANNER_PHASES,
  CAPTURING_RADIANCE_START,
  STANDARD_5STAR_CHARACTERS,
  phasesAt,
  pullTimeToEpoch,
  type BannerPhase,
} from '../data/calendar'
import { findItem, itemFromStored, itemLabel } from '../data/items'
import { CHARACTER_WIN_5050 } from '../engine/rates'
import type { BannerId, BannerPulls, Pull } from './types'

export type FiveStarStatus =
  | 'won' // character: the 50/50 was won
  | 'lost' // character: the 50/50 was lost (a permanent character came)
  | 'guaranteed' // character: the guaranteed featured one after a loss
  | 'featured' // weapon: one of the featured weapons
  | 'standard' // weapon or standard banner: a permanent item

export interface FiveStar {
  /** 1-based rank among the 5★ of this banner. */
  readonly n: number
  readonly time: string
  /** Stored item ("10000002", or "~name" if unrecognised). */
  readonly item: string
  readonly name: string
  /** Pulls since the previous 5★ on this banner (this one included). */
  readonly pity: number
  readonly status: FiveStarStatus
  /** Chance this 5★ had to be the featured one, when it was a 50/50 (character banner only). */
  readonly winChance?: number
  /** True when the item is not in our table and was assumed to be a new featured one. */
  readonly guessed: boolean
}

export interface BannerAnalysis {
  readonly banner: BannerId
  readonly pulls: number
  readonly fourStars: number
  readonly fiveStars: readonly FiveStar[]
  /** Pulls since the last 5★. */
  readonly currentPity: number
  /** False when the history holds no 5★ at all: the real pity is then at least `currentPity`. */
  readonly pityIsExact: boolean
  /** Some pulls could not be identified (new item, unreadable id): pity may be off by their count. */
  readonly unrecognised: number
  /** How many of them came after the last 5★ we could see. One of those may itself have been a 5★: the pity is then unreliable. */
  readonly unrecognisedSinceFive: number
  readonly firstTime: string | null
  readonly lastTime: string | null
}

export interface CharacterState {
  /** The next 5★ is the featured character for sure. Always exact once a 5★ is in the history. */
  readonly guaranteed: boolean
  /** Lost 50/50 in a row, as counted by Capturing Radiance (a hidden counter: this is a replay, not a reading). */
  readonly lost: number
}

export interface WeaponState {
  /** Fate points on the banner running now (they reset when the banner changes). */
  readonly fatePoints: 0 | 1
  /** False when the history cannot tell whether the last featured weapon was the chosen one. */
  readonly fateIsCertain: boolean
  /**
   * The next 5★ weapon is a featured one for sure: the last 5★ weapon, on whatever banner, was a permanent one. Unlike the
   * fate point, this does not reset when the banner changes.
   */
  readonly guaranteed: boolean
  /** False when there is no 5★ weapon to read it from, or the last one is an item we do not know (so not known to be permanent). */
  readonly guaranteeIsCertain: boolean
  /** The banner the fate points refer to is no longer running (history older than the current banner). */
  readonly fateIsStale: boolean
}

export interface CharacterAnalysis extends BannerAnalysis {
  readonly state: CharacterState
}
export interface WeaponAnalysis extends BannerAnalysis {
  readonly state: WeaponState
}

export interface HistoryAnalysis {
  readonly character: CharacterAnalysis
  readonly weapon: WeaponAnalysis
  readonly standard: BannerAnalysis
  readonly beginnerPulls: number
  readonly chronicledPulls: number
  readonly totalPulls: number
}

// ---- Basic reading of one banner ---------------------------------------------------------------------------------

interface Basics {
  readonly analysis: Omit<BannerAnalysis, 'fiveStars'>
  /** The 5★ as raw positions, to be classified by the banner-specific code. */
  readonly fives: { pull: Pull; pity: number }[]
}

function readBasics(banner: BannerId, pulls: readonly Pull[]): Basics {
  const fives: Basics['fives'] = []
  let counter = 0
  let fourStars = 0
  let unrecognised = 0
  let unrecognisedSinceFive = 0
  for (const pull of pulls) {
    counter += 1
    if (pull.rarity === 4) fourStars += 1
    if (pull.rarity === 0) {
      unrecognised += 1
      unrecognisedSinceFive += 1
    }
    if (pull.rarity === 5) {
      fives.push({ pull, pity: counter })
      counter = 0
      unrecognisedSinceFive = 0
    }
  }
  return {
    analysis: {
      banner,
      pulls: pulls.length,
      fourStars,
      currentPity: counter,
      pityIsExact: fives.length > 0 && unrecognisedSinceFive === 0,
      unrecognised,
      unrecognisedSinceFive,
      firstTime: pulls.length > 0 ? pulls[0].time : null,
      lastTime: pulls.length > 0 ? pulls[pulls.length - 1].time : null,
    },
    fives,
  }
}

// ---- Featured or permanent? --------------------------------------------------------------------------------------

/** Permanent 5★ weapons, resolved by name so this does not depend on numeric ids. */
const STANDARD_5STAR_WEAPON_NAMES = [
  "Amos' Bow",
  'Aquila Favonia',
  'Lost Prayer to the Sacred Winds',
  'Primordial Jade Winged-Spear',
  'Skyward Atlas',
  'Skyward Blade',
  'Skyward Harp',
  'Skyward Pride',
  'Skyward Spine',
  'Summit Shaper',
  'Vortex Vanquisher',
  "Wolf's Gravestone",
]
const STANDARD_WEAPON_IDS: ReadonlySet<number> = new Set(
  STANDARD_5STAR_WEAPON_NAMES.map((name) => findItem({ name, kind: 'weapon' })?.id).filter((id): id is number => id !== undefined),
)
const STANDARD_CHARACTER_IDS: ReadonlySet<number> = new Set(STANDARD_5STAR_CHARACTERS)

interface Kind {
  readonly featured: boolean
  /** The calendar did not settle it (no banner at that time, or an item we do not know). */
  readonly guessed: boolean
}

/**
 * A 5★ from a limited banner is "featured" when the item was among the featured ones of a banner running at that time.
 * Outside the calendar we fall back on the short list of permanent items; an item that is unknown to us is assumed to
 * be a new featured one (permanent pools almost never grow).
 */
function classify(pull: Pull, types: readonly BannerPhase['type'][], permanent: ReadonlySet<number>): Kind {
  const item = itemFromStored(pull.item)
  if (!item) return { featured: true, guessed: true }
  const phases = phasesAt(pull.time, types)
  if (phases.length > 0) return { featured: phases.some((phase) => phase.up5.includes(item.id)), guessed: false }
  return { featured: !permanent.has(item.id), guessed: true }
}

// ---- Character banner ----------------------------------------------------------------------------------------------

export function analyzeCharacter(pulls: readonly Pull[]): CharacterAnalysis {
  const { analysis, fives } = readBasics('character', pulls)
  let guaranteed = false
  let lost = 0
  const fiveStars: FiveStar[] = fives.map(({ pull, pity }, index) => {
    const kind = classify(pull, [301, 400], STANDARD_CHARACTER_IDS)
    const helped = pullTimeToEpoch(pull.time) >= CAPTURING_RADIANCE_START
    let status: FiveStarStatus
    let winChance: number | undefined
    if (kind.featured && guaranteed) {
      status = 'guaranteed'
      guaranteed = false
    } else {
      winChance = helped ? CHARACTER_WIN_5050[lost] : 0.5
      if (kind.featured) {
        status = 'won'
        lost = 0
      } else {
        status = 'lost'
        guaranteed = true
        if (helped) lost = Math.min(CHARACTER_WIN_5050.length - 1, lost + 1)
      }
    }
    return { n: index + 1, time: pull.time, item: pull.item, name: itemLabel(pull.item), pity, status, winChance, guessed: kind.guessed }
  })
  // A guarantee always comes with at least one lost 50/50 on record (same rule as the Simulation's inputs).
  const state: CharacterState = { guaranteed, lost: guaranteed ? Math.max(lost, 1) : lost }
  return { ...analysis, fiveStars, state }
}

// ---- Weapon banner -------------------------------------------------------------------------------------------------

/** Index of the weapon banner running at `time`: the one whose dates contain it, else the closest start. */
function weaponPhaseIndex(phases: readonly BannerPhase[], time: number): number {
  let best = -1
  let bestDistance = Infinity
  phases.forEach((phase, i) => {
    const distance = time < phase.start ? phase.start - time : time > phase.end ? time - phase.end : 0
    if (distance < bestDistance) {
      best = i
      bestDistance = distance
    }
  })
  return best
}

export function analyzeWeapon(pulls: readonly Pull[], now: number = Date.now()): WeaponAnalysis {
  const { analysis, fives } = readBasics('weapon', pulls)
  const phases = BANNER_PHASES.filter((phase) => phase.type === 302)
  const classified = fives.map(({ pull, pity }, index) => {
    const kind = classify(pull, [302], STANDARD_WEAPON_IDS)
    return { pull, pity, index, kind, phase: weaponPhaseIndex(phases, pullTimeToEpoch(pull.time)) }
  })
  const fiveStars: FiveStar[] = classified.map(({ pull, pity, index, kind }) => ({
    n: index + 1,
    time: pull.time,
    item: pull.item,
    name: itemLabel(pull.item),
    pity,
    status: kind.featured ? 'featured' : 'standard',
    guessed: kind.guessed,
  }))

  // Fate points belong to the banner running now and start at 0 on it. Replay only the 5★ made on that banner.
  // If the calendar does not reach today (an old copy of the app), fall back on the banner of the last pull.
  const runningNow = phases.findIndex((phase) => now >= phase.start && now <= phase.end)
  const lastPull = pulls.length > 0 ? pullTimeToEpoch(pulls[pulls.length - 1].time) : now
  const target = runningNow >= 0 ? runningNow : weaponPhaseIndex(phases, lastPull)
  const stale = runningNow < 0
  // `possible` = the fate-point counts that fit what we saw; {0} is certain at the start of a banner.
  let possible = new Set<number>([0])
  for (const five of classified) {
    if (five.phase !== target) continue
    const next = new Set<number>()
    for (const fate of possible) {
      if (!five.kind.featured) next.add(1) // a permanent weapon always gives a fate point
      else if (fate >= 1) next.add(0) // a point guarantees the chosen weapon, which clears it
      else {
        next.add(0) // it was the chosen weapon...
        next.add(1) // ...or the other featured one
      }
    }
    possible = next
  }
  const certain = possible.size === 1
  const fatePoints = (possible.has(0) ? 0 : 1) as 0 | 1

  // The "featured weapon guaranteed" flag follows the very last 5★ weapon, whatever its banner (it carries over).
  const last = classified[classified.length - 1]
  const guaranteed = last !== undefined && !last.kind.featured
  const guaranteeIsCertain = last !== undefined && itemFromStored(last.pull.item) !== undefined && analysis.unrecognisedSinceFive === 0
  return {
    ...analysis,
    fiveStars,
    state: { fatePoints, fateIsCertain: certain, fateIsStale: stale, guaranteed, guaranteeIsCertain },
  }
}

// ---- Standard banner ----------------------------------------------------------------------------------------------

export function analyzeStandard(pulls: readonly Pull[]): BannerAnalysis {
  const { analysis, fives } = readBasics('standard', pulls)
  const fiveStars: FiveStar[] = fives.map(({ pull, pity }, index) => ({
    n: index + 1,
    time: pull.time,
    item: pull.item,
    name: itemLabel(pull.item),
    pity,
    status: 'standard',
    guessed: false,
  }))
  return { ...analysis, fiveStars }
}

// ---- Whole profile ------------------------------------------------------------------------------------------------

export function analyzeHistory(banners: BannerPulls, now: number = Date.now()): HistoryAnalysis {
  const totalPulls = Object.values(banners).reduce((sum, pulls) => sum + pulls.length, 0)
  return {
    character: analyzeCharacter(banners.character),
    weapon: analyzeWeapon(banners.weapon, now),
    standard: analyzeStandard(banners.standard),
    beginnerPulls: banners.beginner.length,
    chronicledPulls: banners.chronicled.length,
    totalPulls,
  }
}
