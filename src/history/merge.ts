// Merging two histories of the same account (for instance an old paimon.moe export and a recent UIGF file) without
// counting a pull twice. Pulls have no unique id in every format, so two pulls are "the same" when they share the
// second they were made and what they gave; if one source holds more of such pulls in a second, the larger count wins.
import { emptyBanners, type BannerPulls, type Pull } from './types'

/**
 * What a pull gave, in a form that two files agree on. A known item is its game id (its rarity follows from it, so the
 * rarity is not compared: one file may not state it). An item the table does not know is kept by its name, and the two
 * apps spell the same name differently ("brand_new_hero" in paimon.moe, "Brand New Hero" in UIGF): case, spaces and
 * punctuation are ignored. A 3★ has no item and is told apart by its rarity only.
 */
function keyOf(pull: Pull): string {
  if (pull.item === '') return `r${pull.rarity}`
  if (!pull.item.startsWith('~')) return pull.item
  return `~${pull.item.slice(1).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')}`
}

function groupByTime(pulls: readonly Pull[]): Map<string, Pull[]> {
  const groups = new Map<string, Pull[]>()
  for (const pull of pulls) {
    const group = groups.get(pull.time)
    if (group) group.push(pull)
    else groups.set(pull.time, [pull])
  }
  return groups
}

export interface MergeResult {
  readonly pulls: Pull[]
  /** Pulls of `incoming` that were not already in `existing`. */
  readonly added: number
}

export function mergePulls(existing: readonly Pull[], incoming: readonly Pull[]): MergeResult {
  if (incoming.length === 0) return { pulls: existing.slice(), added: 0 }
  const a = groupByTime(existing)
  const b = groupByTime(incoming)
  const times = [...new Set([...a.keys(), ...b.keys()])].sort()

  const pulls: Pull[] = []
  let added = 0
  for (const time of times) {
    const kept = (a.get(time) ?? []).slice()
    const extra = b.get(time) ?? []
    if (extra.length > 0) {
      // Pulls of this second we already have, by what they gave: where they sit in `kept`, not yet matched with a new one.
      const free = new Map<string, number[]>()
      kept.forEach((pull, i) => {
        const slots = free.get(keyOf(pull))
        if (slots) slots.push(i)
        else free.set(keyOf(pull), [i])
      })
      const base = kept.length
      for (const pull of extra) {
        const i = free.get(keyOf(pull))?.shift()
        if (i !== undefined && i < base) {
          // Already known. If we only knew it as "rarity unknown", the other file tells us more: keep that.
          if (kept[i].rarity === 0 && pull.rarity !== 0) kept[i] = pull
        } else {
          kept.push(pull)
          added += 1
        }
      }
    }
    pulls.push(...kept)
  }
  return { pulls, added }
}

export interface BannersMerge {
  readonly banners: BannerPulls
  readonly added: number
  /** Pulls of the file that were already known. */
  readonly known: number
}

export function mergeBanners(existing: BannerPulls, incoming: BannerPulls): BannersMerge {
  const banners = emptyBanners()
  let added = 0
  let total = 0
  for (const key of Object.keys(banners) as (keyof BannerPulls)[]) {
    const result = mergePulls(existing[key], incoming[key])
    banners[key] = result.pulls
    added += result.added
    total += incoming[key].length
  }
  return { banners, added, known: total - added }
}
