// UIGF: the open exchange format used by Snap Hutao, Starward and other tools.
//   v4.x : { info, hk4e: [ { uid, timezone, list: [ pull... ] } ] }   (one entry per account)
//   v2/v3: { info: { uid, ... }, list: [ pull... ] }                   (one account)
// A pull has: uigf_gacha_type / gacha_type, item_id, time, id, and often name, item_type, rank_type.
// The `uid` fields are never read: accounts are labelled "Compte 1", "Compte 2"...
import { emptyBanners, ImportError, type BannerPulls, type ParsedAccount, type ParsedFile, type UnknownItems } from './types'
import { bannerOfGachaType, isRecord, normalizeTime, orderPulls, readRarity, resolvePull, type RawPull } from './common'
import type { ItemKind } from '../data/items'

export function isUigf(root: Record<string, unknown>): boolean {
  return Array.isArray(root.hk4e) || (Array.isArray(root.list) && isRecord(root.info))
}

interface Skipped {
  banner: number
  time: number
}

function readList(list: unknown[], skipped: Skipped): { banners: BannerPulls; unknown: UnknownItems } {
  const raws: Record<keyof BannerPulls, RawPull[]> = { character: [], weapon: [], standard: [], beginner: [], chronicled: [] }
  const unknown: UnknownItems = {}
  for (const entry of list) {
    if (!isRecord(entry)) continue
    const banner = bannerOfGachaType(entry.uigf_gacha_type ?? entry.gacha_type)
    if (banner === null) {
      skipped.banner += 1
      continue
    }
    const time = normalizeTime(entry.time)
    if (time === null) {
      skipped.time += 1
      continue
    }
    // item_id is the game's numeric id; item_type is a localised word, so only the id tells characters from weapons.
    const id = entry.item_id
    const kind: ItemKind | undefined =
      typeof id === 'string' && /^\d+$/.test(id) ? (Number(id) >= 10_000_000 ? 'character' : 'weapon') : undefined
    const { rarity, item } = resolvePull(readRarity(entry.rank_type), id, entry.name, kind, unknown)
    const pullId = typeof entry.id === 'string' ? entry.id : typeof entry.id === 'number' ? String(entry.id) : undefined
    raws[banner].push({ time, rarity, item, id: pullId })
  }
  const banners = emptyBanners()
  for (const key of Object.keys(banners) as (keyof BannerPulls)[]) banners[key] = orderPulls(raws[key])
  return { banners, unknown }
}

const total = (banners: BannerPulls) => Object.values(banners).reduce((sum, pulls) => sum + pulls.length, 0)

export function parseUigf(root: Record<string, unknown>): ParsedFile {
  const lists: unknown[][] = Array.isArray(root.hk4e)
    ? root.hk4e.filter(isRecord).map((account) => (Array.isArray(account.list) ? account.list : []))
    : [root.list as unknown[]]

  const skipped: Skipped = { banner: 0, time: 0 }
  const accounts: ParsedAccount[] = []
  for (const list of lists) {
    const { banners, unknown } = readList(list, skipped)
    if (total(banners) === 0) continue
    accounts.push({ label: '', banners, unknown, reportedPity: {} })
  }
  if (accounts.length === 0) {
    throw new ImportError('Ce fichier UIGF ne contient aucun vœu de Genshin Impact.')
  }
  const labelled = accounts.map((account, i) => ({ ...account, label: accounts.length > 1 ? `Compte ${i + 1}` : 'Compte' }))

  const warnings: string[] = []
  if (skipped.banner > 0) warnings.push(`${skipped.banner} vœux d’un type de bannière inconnu ont été ignorés.`)
  if (skipped.time > 0) warnings.push(`${skipped.time} vœux sans date lisible ont été ignorés.`)
  return { format: 'uigf', accounts: labelled, warnings }
}
