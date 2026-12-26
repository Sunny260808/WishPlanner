// What the page remembers between visits (browser localStorage). Everything read back is untrusted and sanitized:
// an old, partial or hand-edited file must never break the page, so every field has a default.
import type { CharacterStart, WeaponStart } from '../engine/banner'
import { MAX_COPIES, MAX_OBJECTIVES, type ObjectiveKind } from '../engine/plan'
import { CHARACTER_HARD_PITY, WEAPON_HARD_PITY } from '../engine/rates'
import type { PlanObjective } from './analysis'
import type { Resources } from './resources'

export const STORAGE_KEY = 'wishplanner.simulation'
export const MAX_PULLS = 5000
export const MAX_RESOURCE = 10_000_000

export interface SimulationData {
  readonly version: 1
  objectives: PlanObjective[]
  character: CharacterStart
  weapon: WeaponStart
  /** "pulls": the user types a number of pulls; "resources": it is computed from primogems and fates. */
  pullsMode: 'pulls' | 'resources'
  pulls: number
  resources: Resources
}

let counter = 0
export function newId(): string {
  counter += 1
  return `${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function defaultData(): SimulationData {
  return {
    version: 1,
    objectives: [{ id: newId(), kind: 'character', copies: 1 }],
    character: { pity: 0, guaranteed: false, lost: 0 },
    weapon: { pity: 0, fatePoints: 0, guaranteed: false },
    pullsMode: 'pulls',
    pulls: 90,
    resources: { primogems: 0, genesis: 0, fates: 0 },
  }
}

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

export function whole(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number.NaN
  if (!Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, Math.round(n)))
}

/**
 * A guaranteed 5★ always follows a lost 50/50, so "guaranteed" implies at least one lost; and no lost 50/50 means no guarantee.
 * Weapon: the flag "next 5★ is a featured weapon" (after a permanent 5★) is independent of the fate point and is kept as it is:
 * it matters when no fate point is held, and it carries over to the next weapon banner while the fate point does not.
 */
export function normalizeCharacter(c: CharacterStart): CharacterStart {
  const lost = c.guaranteed ? Math.max(c.lost, 1) : c.lost
  return { pity: c.pity, guaranteed: c.guaranteed && lost > 0, lost }
}

export function normalizeWeapon(w: WeaponStart): WeaponStart {
  return { pity: w.pity, fatePoints: w.fatePoints, guaranteed: w.guaranteed }
}

export function sanitize(raw: unknown): SimulationData {
  const base = defaultData()
  if (!isRecord(raw)) return base

  const objectives: PlanObjective[] = []
  if (Array.isArray(raw.objectives)) {
    for (const item of raw.objectives) {
      if (objectives.length >= MAX_OBJECTIVES || !isRecord(item)) continue
      if (item.kind !== 'character' && item.kind !== 'weapon') continue
      const kind: ObjectiveKind = item.kind
      objectives.push({
        id: typeof item.id === 'string' && item.id ? item.id : newId(),
        kind,
        copies: whole(item.copies, 1, MAX_COPIES[kind], 1),
      })
    }
  }
  // An explicitly empty list is a valid state (the user removed everything); a missing one falls back to the default.
  const keepList = Array.isArray(raw.objectives)

  const c = isRecord(raw.character) ? raw.character : {}
  const w = isRecord(raw.weapon) ? raw.weapon : {}
  const r = isRecord(raw.resources) ? raw.resources : {}
  return {
    version: 1,
    objectives: keepList ? objectives : base.objectives,
    character: normalizeCharacter({
      pity: whole(c.pity, 0, CHARACTER_HARD_PITY - 1, 0),
      guaranteed: c.guaranteed === true,
      lost: whole(c.lost, 0, 3, 0),
    }),
    weapon: normalizeWeapon({
      pity: whole(w.pity, 0, WEAPON_HARD_PITY - 1, 0),
      fatePoints: whole(w.fatePoints, 0, 1, 0),
      guaranteed: w.guaranteed === true,
    }),
    pullsMode: raw.pullsMode === 'resources' ? 'resources' : 'pulls',
    pulls: whole(raw.pulls, 0, MAX_PULLS, base.pulls),
    resources: {
      primogems: whole(r.primogems, 0, MAX_RESOURCE, 0),
      genesis: whole(r.genesis, 0, MAX_RESOURCE, 0),
      fates: whole(r.fates, 0, MAX_PULLS, 0),
    },
  }
}

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null // storage can be blocked (private mode, strict settings)
  }
}

export function loadData(storage: ReadableStorage | null = browserStorage()): SimulationData {
  try {
    const text = storage?.getItem(STORAGE_KEY)
    return text ? sanitize(JSON.parse(text)) : defaultData()
  } catch {
    return defaultData()
  }
}

export function saveData(data: SimulationData, storage: WritableStorage | null = browserStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Quota or blocked storage: the page still works, it just will not remember.
  }
}
