// Merging two histories of the same account (for instance an old paimon.moe export and a recent UIGF file) without
// counting a pull twice. Pulls have no unique id in every format, so two pulls are "the same" when they share the
// second they were made and what they gave; if one source holds more of such pulls in a second, the larger count wins.
import { emptyBanners, type BannerPulls, type Pull } from './types'

const keyOf = (pull: Pull) => `${pull.rarity}|${pull.item}`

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
    const base = a.get(time) ?? []
    const extra = b.get(time) ?? []
    pulls.push(...base)
    if (extra.length === 0) continue
    // Pulls of this second we already have, counted by what they gave.
    const have = new Map<string, number>()
    for (const pull of base) have.set(keyOf(pull), (have.get(keyOf(pull)) ?? 0) + 1)
    for (const pull of extra) {
      const left = have.get(keyOf(pull)) ?? 0
      if (left > 0) {
        have.set(keyOf(pull), left - 1)
      } else {
        pulls.push(pull)
        added += 1
      }
    }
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
