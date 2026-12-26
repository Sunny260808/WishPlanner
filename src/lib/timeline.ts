// The banner phases the Planner lays objectives on: the ones the calendar knows, then estimated ones.
//
// A "phase" is half a game version (about 3 weeks). Each phase has two character banners that share one pity, and one
// weapon banner. The embedded calendar only reaches the last announced phase, so beyond it the phases are estimated
// from the pattern every recent version has followed to the minute: 42 days per version, the first phase ending
// 20 days 11 h 59 min after the version starts, the second one starting a minute later and ending 41 days 8 h 59 min in.
import { BANNER_PHASES, type BannerPhase } from '../data/calendar'

const MINUTE = 60_000
const HOUR = 3_600_000
export const DAY = 24 * HOUR

const VERSION_LENGTH = 42 * DAY
const PHASE1_END = 20 * DAY + 11 * HOUR + 59 * MINUTE
const PHASE2_START = 20 * DAY + 12 * HOUR
const PHASE2_END = 41 * DAY + 8 * HOUR + 59 * MINUTE

/** The calendar is written in UTC+8 (the Asia server clock). */
const CALENDAR_OFFSET = 8 * HOUR

export interface PhaseSlot {
  /** "7.3-1": version, then phase. The same id is kept when an estimated phase later becomes known. */
  readonly id: string
  readonly version: string
  readonly phase: number
  /** Epoch milliseconds. */
  readonly start: number
  readonly end: number
  /** Where the next phase begins (the income of this phase is counted up to there); equals `end` for the last one. */
  readonly periodEnd: number
  /** True when the phase is extrapolated, not read from the calendar: its featured items are unknown. */
  readonly estimated: boolean
  /** Featured 5★ item ids of the phase's banners; empty for an estimated phase. */
  readonly characters: readonly number[]
  readonly weapons: readonly number[]
}

export const slotId = (version: string, phase: number): string => `${version}-${phase}`

/** "7.3" → "7.4"; a version line has 9 releases in most cases (x.0 to x.8), so "7.8" → "8.0". Only used for estimates. */
export function nextVersion(version: string): string {
  const [major, minor] = version.split('.').map(Number)
  return minor >= 8 ? `${major + 1}.0` : `${major}.${minor + 1}`
}

type Draft = Omit<PhaseSlot, 'periodEnd'>

function fromCalendar(): Draft[] {
  const groups = new Map<string, BannerPhase[]>()
  for (const banner of BANNER_PHASES) {
    if (banner.type === 500) continue // the Chronicled Wish is not planned here
    const id = slotId(banner.version, banner.phase)
    groups.set(id, [...(groups.get(id) ?? []), banner])
  }
  const drafts: Draft[] = []
  for (const [id, banners] of groups) {
    const unique = (types: readonly number[]) => [...new Set(banners.filter((b) => types.includes(b.type)).flatMap((b) => b.up5))]
    drafts.push({
      id,
      version: banners[0].version,
      phase: banners[0].phase,
      start: Math.min(...banners.map((b) => b.start)),
      end: Math.max(...banners.map((b) => b.end)),
      estimated: false,
      characters: unique([301, 400]),
      weapons: unique([302]),
    })
  }
  return drafts.sort((a, b) => a.start - b.start)
}

/** The two phases of a version that starts at `versionStart`, following the usual pattern. */
export function versionPhases(version: string, versionStart: number): Draft[] {
  return [
    { start: versionStart, end: versionStart + PHASE1_END, phase: 1 },
    { start: versionStart + PHASE2_START, end: versionStart + PHASE2_END, phase: 2 },
  ].map((p) => ({ ...p, id: slotId(version, p.phase), version, estimated: true, characters: [], weapons: [] }))
}

const KNOWN: readonly Draft[] = fromCalendar()
/** How many estimated phases to generate after the calendar's last one (about 2 years: more than anyone plans). */
const ESTIMATE_CAP = 40

/** Every phase from the calendar, then estimated ones, in time order, each with the end of its income period. */
const ALL: readonly PhaseSlot[] = (() => {
  const drafts: Draft[] = [...KNOWN]
  const last = KNOWN[KNOWN.length - 1]
  if (last) {
    const lastVersionStart = last.phase === 1 ? last.start : last.start - PHASE2_START
    let version = last.version
    let versionStart = lastVersionStart
    if (last.phase === 1) drafts.push(versionPhases(version, versionStart)[1])
    while (drafts.length < KNOWN.length + ESTIMATE_CAP) {
      version = nextVersion(version)
      versionStart += VERSION_LENGTH
      drafts.push(...versionPhases(version, versionStart))
    }
  }
  return drafts.map((d, i) => ({ ...d, periodEnd: drafts[i + 1]?.start ?? d.end }))
})()

/** The phases that have not ended yet, current one first. */
export function upcomingSlots(now: number): PhaseSlot[] {
  return ALL.filter((slot) => slot.end > now)
}

/** Days of income between the later of (start, now) and the end of the phase's period. */
export function slotDays(slot: PhaseSlot, now: number): number {
  return Math.max(0, slot.periodEnd - Math.max(slot.start, now)) / DAY
}

/** Whole length of the phase's period, in days (what a full phase of income covers). */
export function slotLength(slot: PhaseSlot): number {
  return Math.max(0, slot.periodEnd - slot.start) / DAY
}

export function isCurrent(slot: PhaseSlot, now: number): boolean {
  return slot.start <= now && now < slot.end
}

/** "16 déc." read on the calendar's own clock, so the date matches what the game announces whatever the viewer's time zone. */
export function formatCalendarDate(epoch: number): string {
  return new Date(epoch + CALENDAR_OFFSET).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/** The calendar's last covered moment, for the "calendrier jusqu'au…" notes. */
export const LAST_KNOWN_END: number = KNOWN.length > 0 ? KNOWN[KNOWN.length - 1].end : 0
