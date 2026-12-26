// Reads the characters and weapons of a GOOD file, the export format of Genshin Optimizer.
// Only the two lists we need are looked at: artifacts are never read, and the file holds no account identifier anyway.
// Everything happens in the browser; nothing is sent anywhere.
import { findItemExact, normalizeName } from '../data/items'
import { MAX_COPIES } from '../engine/plan'
import { isRecord } from '../history/common'
import { isPaimonMoe } from '../history/paimonmoe'
import { ImportError } from '../history/types'
import { isUigf } from '../history/uigf'

export const MAX_GOOD_BYTES = 60 * 1024 * 1024
const MAX_ENTRIES = 5000
const MAX_UNKNOWN_SHOWN = 12

/** What a GOOD file says about the roster, as copies owned (a character at C2 = 3 copies, a weapon at R3 = 3). */
export interface GoodRoster {
  readonly characters: Readonly<Record<number, number>>
  readonly weapons: Readonly<Record<number, number>>
  /** Keys of characters we could not match (too recent for the embedded names), at most a dozen. */
  readonly unknownCharacters: readonly string[]
  /** Weapons we could not match: very recent ones, or 1★–2★ weapons that are not in the embedded table. */
  readonly unknownWeapons: number
}

const HELP = 'Il faut le fichier d’export de la base de données de Genshin Optimizer (format GOOD, .json).'

/** A number from a loose value, clamped to a whole number between `min` and `max`. */
function whole(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback
  return Math.max(min, Math.min(max, n))
}

function entries(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.slice(0, MAX_ENTRIES).filter(isRecord) : []
}

export function isGood(root: Record<string, unknown>): boolean {
  return root.format === 'GOOD'
}

export function parseGoodText(text: string): GoodRoster {
  let root: unknown
  try {
    root = JSON.parse(text.replace(/^﻿/, ''))
  } catch {
    throw new ImportError(`Ce fichier n’est pas un JSON lisible. ${HELP}`)
  }
  if (!isRecord(root)) throw new ImportError(`Le fichier n’a pas la forme attendue. ${HELP}`)
  if (!isGood(root)) {
    if (isUigf(root) || isPaimonMoe(root)) {
      throw new ImportError('Ce fichier est un historique de vœux, pas une collection : importe-le plus haut, dans « Importer mon historique ».')
    }
    // Only key names are reported, never values.
    const keys = Object.keys(root)
      .slice(0, 12)
      .map((key) => key.slice(0, 40))
    throw new ImportError(`Format non reconnu. ${HELP}`, keys.length > 0 ? `Clés trouvées : ${keys.join(', ')}` : undefined)
  }
  return readRoster(root)
}

export function readRoster(root: Record<string, unknown>): GoodRoster {
  const characters: Record<number, number> = {}
  const weapons: Record<number, number> = {}
  const unknownCharacters: string[] = []
  let unknownWeapons = 0
  const seenUnknown = new Set<string>()

  for (const entry of entries(root.characters)) {
    if (typeof entry.key !== 'string') continue
    const alias = normalizeName(entry.key)
    // The Traveler is never a wish result: Genshin Optimizer lists one per element, none of them matters here.
    if (alias.startsWith('traveler')) continue
    // GOOD spells an item as its English name without spaces ("KamisatoAyaka"), which is how exact names are compared.
    const item = findItemExact('character', entry.key)
    if (!item) {
      const key = entry.key.slice(0, 40)
      if (!seenUnknown.has(key) && unknownCharacters.length < MAX_UNKNOWN_SHOWN) unknownCharacters.push(key)
      seenUnknown.add(key)
      continue
    }
    const copies = whole(entry.constellation, 0, MAX_COPIES.character - 1, 0) + 1
    characters[item.id] = Math.max(characters[item.id] ?? 0, copies)
  }

  for (const entry of entries(root.weapons)) {
    if (typeof entry.key !== 'string') continue
    const item = findItemExact('weapon', entry.key)
    if (!item) {
      unknownWeapons++
      continue
    }
    // Every copy of a weapon is its own entry: merging them in the game adds up their refinements.
    const refinement = whole(entry.refinement, 1, MAX_COPIES.weapon, 1)
    weapons[item.id] = Math.min(MAX_COPIES.weapon, (weapons[item.id] ?? 0) + refinement)
  }

  if (entries(root.characters).length === 0 && entries(root.weapons).length === 0) {
    throw new ImportError(`Ce fichier GOOD ne contient ni personnages ni armes. ${HELP}`)
  }
  return { characters, weapons, unknownCharacters, unknownWeapons }
}
