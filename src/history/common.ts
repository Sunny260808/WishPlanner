// Helpers shared by the file parsers. Nothing here ever sees an account identifier.
import { findItem, type ItemInfo, type ItemKind } from '../data/items'
import type { BannerId, Pull, UnknownItems } from './types'

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** A pull as read from a file, before ordering. `id` is the game's own pull id when the file has one (UIGF does). */
export interface RawPull {
  time: string
  rarity: 0 | 3 | 4 | 5
  item: string
  id?: string
}

const TIME_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/

/** The calendar clock: UTC+8. Used only to turn a Unix timestamp into the "local time" text the rest of the app uses. */
const CALENDAR_OFFSET_MS = 8 * 3_600_000

/** Accepts "YYYY-MM-DD HH:mm:ss" (or with a "T"), or a Unix timestamp in seconds or milliseconds. Null if unusable. */
export function normalizeTime(value: unknown): string | null {
  if (typeof value === 'string') {
    const match = TIME_RE.exec(value.trim())
    return match ? `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}:${match[6]}` : null
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const ms = value > 1e11 ? value : value * 1000
    const date = new Date(ms + CALENDAR_OFFSET_MS)
    if (Number.isNaN(date.getTime())) return null
    return date.toISOString().slice(0, 19).replace('T', ' ')
  }
  return null
}

/** The game's rarity from a loose value ("5", 5, "★5"); undefined when it is not 3, 4 or 5. */
export function readRarity(value: unknown): 3 | 4 | 5 | undefined {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.replace(/\D/g, '')) : Number.NaN
  return n === 3 || n === 4 || n === 5 ? n : undefined
}

function compareNumericStrings(a: string, b: string): number {
  const x = a.replace(/^0+/, '')
  const y = b.replace(/^0+/, '')
  if (x.length !== y.length) return x.length < y.length ? -1 : 1
  return x < y ? -1 : x > y ? 1 : 0
}

/**
 * Puts pulls oldest first. The game's own pull ids grow with time and settle the order inside a 10-pull; without them
 * we rely on the timestamps, flipping the list first if it was written newest first (the stable sort then keeps the
 * order inside one second).
 */
export function orderPulls(raws: readonly RawPull[]): Pull[] {
  if (raws.length === 0) return []
  const copy = raws.slice()
  if (copy.every((r) => r.id !== undefined && /^\d+$/.test(r.id))) {
    copy.sort((a, b) => compareNumericStrings(a.id as string, b.id as string))
  } else {
    if (copy[0].time > copy[copy.length - 1].time) copy.reverse()
    copy.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0))
  }
  return copy.map(({ time, rarity, item }) => ({ time, rarity, item }))
}

/** What to store for an item: the game id when we know the item, otherwise "~" + the raw label so it can be resolved later. */
export function storedItem(found: ItemInfo | undefined, rawId: unknown, rawName: unknown): string {
  if (found) return String(found.id)
  if (typeof rawName === 'string' && rawName.trim() !== '') return `~${cleanLabel(rawName)}`
  if (typeof rawId === 'string' || typeof rawId === 'number') return `~${cleanLabel(String(rawId))}`
  return '~?'
}

function cleanLabel(label: string): string {
  return label.trim().slice(0, 60)
}

/**
 * Turns the identifying parts of one entry into a pull's rarity and stored item. `rarity` is what the file says, if it
 * says anything; otherwise it comes from our own item table (0 = could not tell).
 */
export function resolvePull(
  fileRarity: 3 | 4 | 5 | undefined,
  id: unknown,
  name: unknown,
  kind: ItemKind | undefined,
  unknown: UnknownItems,
): { rarity: 0 | 3 | 4 | 5; item: string } {
  if (fileRarity === 3) return { rarity: 3, item: '' }
  const found = findItem({
    id: typeof id === 'string' || typeof id === 'number' ? id : null,
    name: typeof name === 'string' ? name : null,
    kind,
  })
  const rarity = fileRarity ?? (found && (found.rarity === 3 || found.rarity === 4 || found.rarity === 5) ? found.rarity : 0)
  if (rarity === 3) return { rarity: 3, item: '' }
  const item = storedItem(found, id, name)
  if (!found) unknown[item.slice(1)] = (unknown[item.slice(1)] ?? 0) + 1
  return { rarity, item }
}

/** The banner a game "gacha type" belongs to. 301 and 400 (the two character banners) share one pity counter. */
export function bannerOfGachaType(type: unknown): BannerId | null {
  switch (String(type).trim()) {
    case '100':
      return 'beginner'
    case '200':
      return 'standard'
    case '301':
    case '400':
      return 'character'
    case '302':
      return 'weapon'
    case '500':
      return 'chronicled'
    default:
      return null
  }
}
