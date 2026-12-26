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

/** What reading a save gave: the data, and how many parts of it (profiles, or the whole text) could not be read. */
export interface HistoryReading {
  readonly data: HistoryData
  /** 0 = everything was read. Otherwise saving `data` over the text would lose what could not be read. */
  readonly unreadable: number
}

function readProfile(item: Record<string, unknown>, seen: Set<string>): Profile {
  const id = typeof item.id === 'string' && item.id !== '' && !seen.has(item.id) ? item.id : newId()
  seen.add(id)
  const banners = emptyBanners()
  if (isRecord(item.banners)) {
    for (const key of Object.keys(banners) as (keyof BannerPulls)[]) banners[key] = decodeBanner(item.banners[key])
  }
  const createdAt = typeof item.createdAt === 'number' ? item.createdAt : 0
  return {
    id,
    name: typeof item.name === 'string' ? cleanName(item.name) : 'Mon compte',
    createdAt,
    updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : createdAt,
    banners,
    // Profiles saved before the collection existed simply have none.
    collection: deserializeCollection(item.collection),
  }
}

/** Reads a save profile by profile: one damaged profile is left out and counted, the others are kept. */
export function readHistory(text: string | null | undefined): HistoryReading {
  if (!text) return { data: emptyHistory(), unreadable: 0 }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { data: emptyHistory(), unreadable: 1 }
  }
  if (!isRecord(raw) || !Array.isArray(raw.profiles)) return { data: emptyHistory(), unreadable: 1 }

  const profiles: Profile[] = []
  const seen = new Set<string>()
  let unreadable = 0
  for (const item of raw.profiles) {
    if (profiles.length >= MAX_PROFILES) {
      unreadable += 1
      continue
    }
    if (!isRecord(item)) {
      unreadable += 1
      continue
    }
    try {
      profiles.push(readProfile(item, seen))
    } catch {
      unreadable += 1
    }
  }
  const activeId = typeof raw.activeId === 'string' && profiles.some((p) => p.id === raw.activeId) ? raw.activeId : (profiles[0]?.id ?? null)
  return { data: { profiles, activeId }, unreadable }
}

export function deserialize(text: string | null | undefined): HistoryData {
  return readHistory(text).data
}

/** Where the text of a save is put aside when part of it could not be read, so that saving never destroys it. */
export const HISTORY_BACKUP_KEY = `${HISTORY_KEY}.unreadable`

type ReadableStorage = Pick<Storage, 'getItem'> & Partial<Pick<Storage, 'setItem'>>
type WritableStorage = Pick<Storage, 'setItem'>

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/**
 * Reads what the browser remembers. If some of it cannot be read, the next save would replace the whole text by what was
 * understood, so the original text is first copied under HISTORY_BACKUP_KEY (the last such copy is kept).
 */
export function loadHistory(storage: ReadableStorage | null = browserStorage()): HistoryData {
  try {
    const text = storage?.getItem(HISTORY_KEY)
    const { data, unreadable } = readHistory(text)
    if (unreadable > 0 && text) {
      try {
        storage?.setItem?.(HISTORY_BACKUP_KEY, text)
      } catch {
        // Storage is full or blocked: nothing more can be done, and saving will fail the same way.
      }
    }
    return data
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
