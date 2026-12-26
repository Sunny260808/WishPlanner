// What the player owns, from two sources that are each incomplete, plus the player's own corrections.
//
//   History (wish pulls)      sees every copy that came out of a wish, but not the ones that came from elsewhere (events, gifts)
//                             and nothing before the history starts.
//   Genshin Optimizer (GOOD)  sees what its database holds, which the player may keep partial (only the characters that
//                             carry artifacts) or out of date.
//
// Copies never disappear (for the 5★ that matter here), so each source is a *lower bound* of the truth: the best estimate is the
// higher of the two, and the player settles the rest by hand. "Copies" = constellation + 1 for a character, refinement for a weapon.
import { ITEMS, findItem, type ItemInfo, type ItemKind } from '../data/items'
import { MAX_COPIES } from '../engine/plan'
import { isRecord } from '../history/common'
import type { BannerPulls } from '../history/types'
import type { GoodRoster } from './good'

/** A GOOD file as kept in a profile. */
export interface StoredGood extends GoodRoster {
  /** When the file was read (milliseconds since 1970). */
  readonly importedAt: number
}

export interface Collection {
  readonly good: StoredGood | null
  /** The player's own corrections: item id -> copies owned (0 = not owned). They win over both sources. */
  readonly overrides: Readonly<Record<number, number>>
  /**
   * The differences the player has settled: item id -> what the two sources said then ([history copies, GOOD copies]). A difference
   * stays settled only while both sources still say the same; a new history or file that changes one of them brings it back.
   */
  readonly reviewed: Readonly<Record<number, readonly [number, number]>>
}

export function emptyCollection(): Collection {
  return { good: null, overrides: {}, reviewed: {} }
}

export type OwnershipSource = 'history' | 'good' | 'both' | 'manual' | 'none'

export interface OwnedItem {
  readonly item: ItemInfo
  /** Copies seen in the wish history. */
  readonly history: number
  /** Copies in the GOOD file; null when the file does not list the item (or there is no file). */
  readonly good: number | null
  /** The player's correction, when there is one. */
  readonly manual: number | null
  /** What the two sources suggest together (their higher value). */
  readonly suggested: number
  /** What the app uses: the correction, else the suggestion. */
  readonly copies: number
  readonly source: OwnershipSource
  /** True when a GOOD file exists and disagrees with the history about this item: the player may want to choose. */
  readonly differs: boolean
  /** True when it differs but the player already settled it (and neither source has changed since). */
  readonly settled: boolean
}

/** The 5★ items that can come out of a wish. The Traveler is left out: it is never a wish result. */
const WISHABLE_FIVE_STARS: readonly ItemInfo[] = ITEMS.filter((item) => item.rarity === 5 && item.id !== 10000005 && item.id !== 10000007)

const FIVE_STAR_IDS: ReadonlySet<number> = new Set(WISHABLE_FIVE_STARS.map((item) => item.id))

/** The names of the 5★ items of a kind that can come out of a wish (French, alphabetical): suggestions for a name typed by hand. */
export function wishableNames(kind: ItemKind): string[] {
  return WISHABLE_FIVE_STARS.filter((item) => item.kind === kind)
    .map((item) => item.nameFr)
    .sort((a, b) => a.localeCompare(b, 'fr'))
}

const MAX_OVERRIDES = 400

/** Copies of each 5★ item seen in the wish history, over all banners (the chronicled and permanent ones too). */
export function historyCopies(banners: BannerPulls): Map<number, number> {
  const counts = new Map<number, number>()
  for (const pulls of Object.values(banners)) {
    for (const pull of pulls) {
      if (pull.rarity !== 5 || !/^\d+$/.test(pull.item)) continue
      const id = Number(pull.item)
      if (FIVE_STAR_IDS.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  }
  return counts
}

export function maxCopies(kind: ItemKind): number {
  return MAX_COPIES[kind]
}

/** One row per wishable 5★ item, with what each source says and what the app will use. */
export function reconcile(banners: BannerPulls, collection: Collection): OwnedItem[] {
  const seen = historyCopies(banners)
  return WISHABLE_FIVE_STARS.map((item) => {
    const cap = maxCopies(item.kind)
    const history = Math.min(cap, seen.get(item.id) ?? 0)
    const roster = item.kind === 'character' ? collection.good?.characters : collection.good?.weapons
    const good = collection.good ? Math.min(cap, roster?.[item.id] ?? 0) || null : null
    const manual = collection.overrides[item.id] ?? null
    const suggested = Math.max(history, good ?? 0)
    let source: OwnershipSource = suggested === 0 ? 'none' : good === null || history > good ? 'history' : history === good ? 'both' : 'good'
    if (manual !== null) source = 'manual'
    // A GOOD file that lists the item with a different number of copies than the history is a difference worth showing.
    const differs = good !== null && good !== history
    const seenBefore = collection.reviewed[item.id]
    const settled = differs && seenBefore !== undefined && seenBefore[0] === history && seenBefore[1] === good
    return { item, history, good, manual, suggested, copies: manual ?? suggested, source, differs, settled }
  })
}

// ---- storage (inside a profile of `wishplanner.history`) -------------------------------------------------------------

type Pair = [number, number]

export function serializeCollection(collection: Collection): unknown {
  const pairs = (record: Readonly<Record<number, number>>): Pair[] => Object.entries(record).map(([id, copies]) => [Number(id), copies])
  return {
    good: collection.good && {
      at: collection.good.importedAt,
      c: pairs(collection.good.characters),
      w: pairs(collection.good.weapons),
      uc: collection.good.unknownCharacters,
      uw: collection.good.unknownWeapons,
    },
    o: pairs(collection.overrides),
    r: Object.entries(collection.reviewed).map(([id, [history, good]]) => [Number(id), history, good]),
  }
}

/** Reads the settled differences: [id, history copies, GOOD copies] triples of wishable items; anything else is dropped. */
function readReviewed(raw: unknown): Record<number, readonly [number, number]> {
  const out: Record<number, readonly [number, number]> = {}
  if (!Array.isArray(raw)) return out
  for (const triple of raw.slice(0, MAX_OVERRIDES)) {
    if (!Array.isArray(triple)) continue
    const [id, history, good] = triple as unknown[]
    if (typeof id !== 'number' || typeof history !== 'number' || typeof good !== 'number') continue
    if (!Number.isInteger(id) || !Number.isInteger(history) || !Number.isInteger(good) || !FIVE_STAR_IDS.has(id)) continue
    const cap = MAX_COPIES[findItem({ id })?.kind ?? 'character']
    if (history < 0 || good < 0 || history > cap || good > cap) continue
    out[id] = [history, good]
  }
  return out
}

function readPairs(raw: unknown, kind: ItemKind | null, min: number): Record<number, number> {
  const out: Record<number, number> = {}
  if (!Array.isArray(raw)) return out
  for (const pair of raw.slice(0, MAX_OVERRIDES)) {
    if (!Array.isArray(pair)) continue
    const [id, copies] = pair as unknown[]
    if (typeof id !== 'number' || typeof copies !== 'number' || !Number.isInteger(id) || !Number.isFinite(copies)) continue
    const item = findItem({ id })
    if (!item || (kind !== null && item.kind !== kind)) continue
    out[id] = Math.max(min, Math.min(MAX_COPIES[item.kind], Math.round(copies)))
  }
  return out
}

/** Reads back a stored collection; anything malformed is dropped rather than trusted. */
export function deserializeCollection(raw: unknown): Collection {
  if (!isRecord(raw)) return emptyCollection()
  let good: StoredGood | null = null
  if (isRecord(raw.good)) {
    const unknownCharacters = Array.isArray(raw.good.uc)
      ? raw.good.uc.filter((key): key is string => typeof key === 'string').slice(0, 12).map((key) => key.slice(0, 40))
      : []
    good = {
      importedAt: typeof raw.good.at === 'number' && Number.isFinite(raw.good.at) ? raw.good.at : 0,
      characters: readPairs(raw.good.c, 'character', 1),
      weapons: readPairs(raw.good.w, 'weapon', 1),
      unknownCharacters,
      unknownWeapons: typeof raw.good.uw === 'number' && Number.isFinite(raw.good.uw) ? Math.max(0, Math.min(9999, Math.round(raw.good.uw))) : 0,
    }
  }
  const overrides = readPairs(raw.o, null, 0)
  for (const id of Object.keys(overrides)) if (!FIVE_STAR_IDS.has(Number(id))) delete overrides[Number(id)]
  return { good, overrides, reviewed: readReviewed(raw.r) }
}
