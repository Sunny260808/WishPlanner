// paimon.moe "export data" file (paimon-moe-local-data.json). Sources: paimon.moe's own code (its settings export dumps
// every stored key into one flat object, with no wrapper and no version number). What we read:
//   [<account>-]wish-counter-beginners | standard | character-event | weapon-event | chronicled
//   each = { total, legendary (pulls since the last 5★), rare, pulls: [ { type, code, id, time, pity } ],
//            guaranteed?: { legendary, rare } }
// A pull does not store its rarity: it is looked up from the item (`id`), which we do with our own item table.
// The keys `wish-uid` / `<account>-wish-uid` hold the account identifier: they are never read.
import { emptyBanners, ImportError, type BannerId, type BannerPulls, type ParsedAccount, type ParsedFile, type UnknownItems } from './types'
import { isRecord, normalizeTime, orderPulls, resolvePull, type RawPull } from './common'
import type { ItemKind } from '../data/items'

const COUNTER_KEY = /^(.*)wish-counter-(beginners|standard|character-event|weapon-event|chronicled)$/

const BANNER_OF_KEY: Record<string, BannerId> = {
  beginners: 'beginner',
  standard: 'standard',
  'character-event': 'character',
  'weapon-event': 'weapon',
  chronicled: 'chronicled',
}

export function isPaimonMoe(root: Record<string, unknown>): boolean {
  return Object.keys(root).some((key) => COUNTER_KEY.test(key))
}

/** The stored value is normally an object, but tolerate one that was kept as JSON text. */
function asRecord(value: unknown): Record<string, unknown> | null {
  if (isRecord(value)) return value
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value)
      return isRecord(parsed) ? parsed : null
    } catch {
      return null
    }
  }
  return null
}

const FALLBACK_TIME = '2020-09-28 00:00:00'

export function parsePaimonMoe(root: Record<string, unknown>): ParsedFile {
  // Group the counters by account prefix: "" for the default account, "<name>-" for a named one.
  const groups = new Map<string, Map<BannerId, Record<string, unknown>>>()
  for (const [key, value] of Object.entries(root)) {
    const match = COUNTER_KEY.exec(key)
    if (!match) continue
    const counter = asRecord(value)
    if (!counter) continue
    const prefix = match[1]
    const banners = groups.get(prefix) ?? new Map<BannerId, Record<string, unknown>>()
    banners.set(BANNER_OF_KEY[match[2]], counter)
    groups.set(prefix, banners)
  }

  const warnings: string[] = []
  const accounts: ParsedAccount[] = []
  let badTime = 0
  let noPulls = 0

  for (const [prefix, counters] of groups) {
    const banners: BannerPulls = emptyBanners()
    const unknown: UnknownItems = {}
    const reportedPity: Partial<Record<BannerId, number>> = {}
    let reportedGuaranteed: boolean | undefined

    for (const [banner, counter] of counters) {
      if (!Array.isArray(counter.pulls)) {
        noPulls += 1
        continue
      }
      const legendary = counter.legendary
      if (typeof legendary === 'number' && Number.isInteger(legendary) && legendary >= 0) reportedPity[banner] = legendary
      if (banner === 'character' && isRecord(counter.guaranteed) && typeof counter.guaranteed.legendary === 'boolean') {
        reportedGuaranteed = counter.guaranteed.legendary
      }

      const entries = counter.pulls.filter(isRecord)
      // A pull without a readable date (hand-typed ones, maybe) takes its neighbour's, so the order is kept.
      const times = entries.map((entry) => normalizeTime(entry.time))
      let carry: string | null = times.find((t) => t !== null) ?? null
      const filled = times.map((t) => {
        if (t !== null) {
          carry = t
          return t
        }
        badTime += 1
        return carry ?? FALLBACK_TIME
      })

      const raws: RawPull[] = []
      entries.forEach((entry, i) => {
        const kind: ItemKind | undefined = entry.type === 'weapon' ? 'weapon' : entry.type === 'character' ? 'character' : undefined
        const { rarity, item } = resolvePull(undefined, entry.id, undefined, kind, unknown)
        raws.push({ time: filled[i], rarity, item })
      })
      banners[banner] = orderPulls(raws)
    }

    if (Object.values(banners).every((pulls) => pulls.length === 0)) continue
    accounts.push({
      label: prefix === '' ? 'Compte principal' : prefix.replace(/-+$/, ''),
      banners,
      unknown,
      reportedPity,
      reportedGuaranteed,
    })
  }

  if (accounts.length === 0) {
    throw new ImportError('Ce fichier paimon.moe ne contient aucun vœu.')
  }
  if (noPulls > 0) warnings.push('Une bannière du fichier n’a pas de liste de vœux lisible : elle est ignorée.')
  if (badTime > 0) warnings.push(`${badTime} vœux sans date lisible ont pris la date du vœu précédent.`)
  return { format: 'paimon-moe', accounts, warnings }
}
