// A compact form of a banner's pulls for localStorage (about 5 MB per site): the first time once, then for each pull
// the seconds since the previous one, its rarity, and its item only when it is a 4★ or 5★ (3★ items are not kept).
//   { t: 1600000000, p: [ [0, 3], [0, 4, "10000002"], [12, 5, "15502"] ] }
import { findItem } from '../data/items'
import type { Pull } from './types'

export interface EncodedBanner {
  readonly t: number
  readonly p: (readonly [number, number] | readonly [number, number, string])[]
}

const TIME_RE = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/

/** Seconds of a "YYYY-MM-DD HH:mm:ss" text read as if it were UTC (only differences matter, so the zone does not). */
function toSeconds(time: string): number {
  const m = TIME_RE.exec(time)
  if (!m) return 0
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000
}

function fromSeconds(seconds: number): string {
  return new Date(seconds * 1000).toISOString().slice(0, 19).replace('T', ' ')
}

/** A moment Date can print: any damaged number outside this range would make `toISOString` throw. 1970 to 2100. */
const isReadableMoment = (seconds: number) => Number.isFinite(seconds) && seconds >= 0 && seconds <= 4_102_444_800

export function encodeBanner(pulls: readonly Pull[]): EncodedBanner {
  if (pulls.length === 0) return { t: 0, p: [] }
  const t = toSeconds(pulls[0].time)
  let previous = t
  const p: EncodedBanner['p'][number][] = []
  for (const pull of pulls) {
    const at = toSeconds(pull.time)
    p.push(pull.item === '' ? [at - previous, pull.rarity] : [at - previous, pull.rarity, pull.item])
    previous = at
  }
  return { t, p }
}

const isRarity = (n: unknown): n is 0 | 3 | 4 | 5 => n === 0 || n === 3 || n === 4 || n === 5

/** Reads back what was stored; anything malformed is dropped rather than trusted. */
export function decodeBanner(raw: unknown): Pull[] {
  if (typeof raw !== 'object' || raw === null) return []
  const { t, p } = raw as { t?: unknown; p?: unknown }
  if (typeof t !== 'number' || !isReadableMoment(t) || !Array.isArray(p)) return []
  const pulls: Pull[] = []
  let at = t
  for (const entry of p) {
    if (!Array.isArray(entry)) continue
    const [delta, rarity, item] = entry as unknown[]
    if (typeof delta !== 'number' || !isRarity(rarity)) continue
    // A damaged time drops only that pull (it must never make the whole save unreadable).
    if (!isReadableMoment(at + delta)) continue
    at += delta
    let stored = typeof item === 'string' ? item : ''
    let level = rarity
    // An item we did not know when it was imported may be known now (the item table grows with each release).
    if (stored.startsWith('~')) {
      const found = findItem({ name: stored.slice(1) })
      if (found) {
        stored = String(found.id)
        if (level === 0 && (found.rarity === 4 || found.rarity === 5)) level = found.rarity
      }
    }
    pulls.push({ time: fromSeconds(at), rarity: level, item: level === 3 ? '' : stored })
  }
  return pulls
}
