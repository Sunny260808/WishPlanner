// Profiles (one per game account) and how they are remembered in the browser (localStorage, key `wishplanner.history`).
// Everything read back is untrusted: a damaged or hand-edited value must never break the page.
import { deserializeCollection, emptyCollection, serializeCollection, type Collection } from '../collection/ownership'
import { newId } from '../lib/persistence'
import { decodeBanner, encodeBanner } from './codec'
import { emptyBanners, type BannerPulls } from './types'

export const HISTORY_KEY = 'wishplanner.history'
export const MAX_PROFILES = 12
export const MAX_NAME_LENGTH = 30

export interface Profile {
  readonly id: string
  readonly name: string
  readonly createdAt: number
  readonly updatedAt: number
  readonly banners: BannerPulls
  /** What the player owns: the Genshin Optimizer file read for this account and the player's own corrections. */
  readonly collection: Collection
}

export interface HistoryData {
  readonly profiles: readonly Profile[]
  readonly activeId: string | null
}

export function emptyHistory(): HistoryData {
  return { profiles: [], activeId: null }
}

export function createProfile(name: string, now: number = Date.now()): Profile {
  return { id: newId(), name: cleanName(name), createdAt: now, updatedAt: now, banners: emptyBanners(), collection: emptyCollection() }
}

export function cleanName(name: string): string {
  const trimmed = name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH)
  return trimmed === '' ? 'Mon compte' : trimmed
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

export function serialize(data: HistoryData): string {
  return JSON.stringify({
    version: 1,
    activeId: data.activeId,
    profiles: data.profiles.map((profile) => ({
      id: profile.id,
      name: profile.name,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
      banners: Object.fromEntries(Object.entries(profile.banners).map(([key, pulls]) => [key, encodeBanner(pulls)])),
      collection: serializeCollection(profile.collection),
    })),
  })
}

export function deserialize(text: string | null | undefined): HistoryData {
  if (!text) return emptyHistory()
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return emptyHistory()
  }
  if (!isRecord(raw) || !Array.isArray(raw.profiles)) return emptyHistory()

  const profiles: Profile[] = []
  const seen = new Set<string>()
  for (const item of raw.profiles) {
    if (profiles.length >= MAX_PROFILES || !isRecord(item)) continue
    const id = typeof item.id === 'string' && item.id !== '' && !seen.has(item.id) ? item.id : newId()
    seen.add(id)
    const banners = emptyBanners()
    if (isRecord(item.banners)) {
      for (const key of Object.keys(banners) as (keyof BannerPulls)[]) banners[key] = decodeBanner(item.banners[key])
    }
    const createdAt = typeof item.createdAt === 'number' ? item.createdAt : 0
    profiles.push({
      id,
      name: typeof item.name === 'string' ? cleanName(item.name) : 'Mon compte',
      createdAt,
      updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : createdAt,
      banners,
      // Profiles saved before the collection existed simply have none.
      collection: deserializeCollection(item.collection),
    })
  }
  const activeId = typeof raw.activeId === 'string' && profiles.some((p) => p.id === raw.activeId) ? raw.activeId : (profiles[0]?.id ?? null)
  return { profiles, activeId }
}

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function loadHistory(storage: ReadableStorage | null = browserStorage()): HistoryData {
  try {
    return deserialize(storage?.getItem(HISTORY_KEY))
  } catch {
    return emptyHistory()
  }
}

/** Returns false when the browser refused (storage full or blocked), so the page can say so. */
export function saveHistory(data: HistoryData, storage: WritableStorage | null = browserStorage()): boolean {
  if (!storage) return false
  try {
    storage.setItem(HISTORY_KEY, serialize(data))
    return true
  } catch {
    return false
  }
}
