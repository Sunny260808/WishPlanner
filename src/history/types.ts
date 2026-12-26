// Shared shapes of the Historique feature. The account identifier (`uid`) is deliberately absent everywhere:
// parsers never copy it, so it can never be stored or shown.

/** The banners the app keeps. Characters 301 and 400 share one pity counter, so they are one banner here. */
export type BannerId = 'beginner' | 'standard' | 'character' | 'weapon' | 'chronicled'

export const BANNER_IDS: readonly BannerId[] = ['character', 'weapon', 'standard', 'beginner', 'chronicled']

export const BANNER_NAMES: Record<BannerId, string> = {
  character: 'Personnage',
  weapon: 'Arme',
  standard: 'Permanente',
  beginner: 'Débutant',
  chronicled: 'Chroniques',
}

/** One wish. Pulls of a banner are always kept oldest first. */
export interface Pull {
  /** "YYYY-MM-DD HH:mm:ss", local time of the player's game server. */
  readonly time: string
  /** 3, 4 or 5; 0 when the item was not recognised (it may be re-resolved later, see codec.ts). */
  readonly rarity: 0 | 3 | 4 | 5
  /** Numeric game id as a string ("10000002"), "~name" when unrecognised, or "" for 3★ (not kept). */
  readonly item: string
}

export type BannerPulls = Record<BannerId, Pull[]>

export function emptyBanners(): BannerPulls {
  return { character: [], weapon: [], standard: [], beginner: [], chronicled: [] }
}

/** Unrecognised items found in a file: raw id or name -> number of pulls. */
export type UnknownItems = Record<string, number>

export interface ParsedAccount {
  /** A neutral label ("Compte 1") or the account name chosen by the user in paimon.moe. Never a uid. */
  readonly label: string
  readonly banners: BannerPulls
  readonly unknown: UnknownItems
  /** The 5★ pity counter reported by the source app (paimon.moe), used to double-check our own count at import time. */
  readonly reportedPity: Partial<Record<BannerId, number>>
  /** Whether the source app (paimon.moe) says the next 5★ character is guaranteed; same purpose. */
  readonly reportedGuaranteed?: boolean
}

export type SourceFormat = 'uigf' | 'paimon-moe'

export interface ParsedFile {
  readonly format: SourceFormat
  readonly accounts: ParsedAccount[]
  /** Things the user should know (ignored entries, unknown banner types...). */
  readonly warnings: string[]
}

export class ImportError extends Error {
  /** Technical hint (names of keys found, never values). */
  readonly details?: string
  constructor(message: string, details?: string) {
    super(message)
    this.name = 'ImportError'
    this.details = details
  }
}
