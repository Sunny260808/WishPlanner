// What the Planner remembers between visits, and how it turns that into a timeline for the engine.
// Everything read back from storage is untrusted and sanitized, like the Simulation's.
import type { CharacterStart, WeaponStart } from '../engine/banner'
import { MAX_COPIES, type ObjectiveKind } from '../engine/plan'
import { CHARACTER_HARD_PITY, PRIMOGEMS_PER_PULL, WEAPON_HARD_PITY } from '../engine/rates'
import type { TimelineInput, TimelineObjective } from '../engine/montecarlo'
import { findItem, findItemExact } from '../data/items'
import { MAX_RESOURCE, isRecord, newId, normalizeCharacter, normalizeWeapon, whole } from './persistence'
import type { Resources } from './resources'
import { type PhaseSlot, slotDays, slotLength } from './timeline'

export const PLANNER_KEY = 'wishplanner.planner'
export const MAX_PLANNER_OBJECTIVES = 16
export const DEFAULT_PHASE_COUNT = 6
export const MIN_PHASE_COUNT = 2
export const MAX_PHASE_COUNT = 24
export const MAX_PER_DAY = 2000
export const MAX_FATES_PER_PHASE = 200
export const MAX_NAME_LENGTH = 30
const MAX_OVERRIDES = 60
const SLOT_ID = /^\d{1,2}\.\d{1,2}-[12]$/

/** A character or weapon to get during one phase. */
export interface PlannerObjective {
  readonly id: string
  readonly kind: ObjectiveKind
  /** Level wanted, as the total number of copies: 1 = C0 / R1, 4 = C3 / R4. What is already owned is taken off when planning. */
  readonly copies: number
  /** The phase it is aimed at ("7.3-1"). */
  readonly slot: string
  /** A featured item of that phase picked from the list, when the calendar knows it. */
  readonly itemId: number | null
  /** Free name for a banner that is not announced yet; used when no item is picked. */
  readonly name: string
}

/** A phase's income typed by hand: each part overrides its default independently. */
export interface IncomeOverride {
  readonly primogems?: number
  readonly fates?: number
}

export interface PlannerData {
  readonly version: 1
  resources: Resources
  character: CharacterStart
  weapon: WeaponStart
  /** Default income: primogems (and crystals) earned per day, and fates earned per phase. Not guessed: 0 until set. */
  perDay: number
  fatesPerPhase: number
  overrides: Record<string, IncomeOverride>
  objectives: PlannerObjective[]
  phaseCount: number
}

export function defaultPlannerData(): PlannerData {
  return {
    version: 1,
    resources: { primogems: 0, genesis: 0, fates: 0 },
    character: { pity: 0, guaranteed: false, lost: 0 },
    weapon: { pity: 0, fatePoints: 0, guaranteed: false },
    perDay: 0,
    fatesPerPhase: 0,
    overrides: {},
    objectives: [],
    phaseCount: DEFAULT_PHASE_COUNT,
  }
}

export function sanitizePlanner(raw: unknown): PlannerData {
  const base = defaultPlannerData()
  if (!isRecord(raw)) return base

  const objectives: PlannerObjective[] = []
  if (Array.isArray(raw.objectives)) {
    for (const item of raw.objectives) {
      if (objectives.length >= MAX_PLANNER_OBJECTIVES || !isRecord(item)) continue
      if (item.kind !== 'character' && item.kind !== 'weapon') continue
      if (typeof item.slot !== 'string' || !SLOT_ID.test(item.slot)) continue
      const kind: ObjectiveKind = item.kind
      const itemId = typeof item.itemId === 'number' && Number.isInteger(item.itemId) && item.itemId > 0 ? item.itemId : null
      objectives.push({
        id: typeof item.id === 'string' && item.id ? item.id : newId(),
        kind,
        copies: whole(item.copies, 1, MAX_COPIES[kind], 1),
        slot: item.slot,
        itemId,
        name: typeof item.name === 'string' ? item.name.slice(0, MAX_NAME_LENGTH) : '',
      })
    }
  }

  const overrides: Record<string, IncomeOverride> = {}
  if (isRecord(raw.overrides)) {
    for (const [key, value] of Object.entries(raw.overrides)) {
      if (Object.keys(overrides).length >= MAX_OVERRIDES) break
      if (!SLOT_ID.test(key) || !isRecord(value)) continue
      const override: { primogems?: number; fates?: number } = {}
      if (typeof value.primogems === 'number') override.primogems = whole(value.primogems, 0, MAX_RESOURCE, 0)
      if (typeof value.fates === 'number') override.fates = whole(value.fates, 0, MAX_FATES_PER_PHASE, 0)
      if (override.primogems !== undefined || override.fates !== undefined) overrides[key] = override
    }
  }

  const r = isRecord(raw.resources) ? raw.resources : {}
  const c = isRecord(raw.character) ? raw.character : {}
  const w = isRecord(raw.weapon) ? raw.weapon : {}
  return {
    version: 1,
    resources: {
      primogems: whole(r.primogems, 0, MAX_RESOURCE, 0),
      genesis: whole(r.genesis, 0, MAX_RESOURCE, 0),
      fates: whole(r.fates, 0, 5000, 0),
    },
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
    perDay: whole(raw.perDay, 0, MAX_PER_DAY, 0),
    fatesPerPhase: whole(raw.fatesPerPhase, 0, MAX_FATES_PER_PHASE, 0),
    overrides,
    objectives,
    phaseCount: whole(raw.phaseCount, MIN_PHASE_COUNT, MAX_PHASE_COUNT, DEFAULT_PHASE_COUNT),
  }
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

export function loadPlanner(storage: ReadableStorage | null = browserStorage()): PlannerData {
  try {
    const text = storage?.getItem(PLANNER_KEY)
    return text ? sanitizePlanner(JSON.parse(text)) : defaultPlannerData()
  } catch {
    return defaultPlannerData()
  }
}

export function savePlanner(data: PlannerData, storage: WritableStorage | null = browserStorage()): void {
  try {
    storage?.setItem(PLANNER_KEY, JSON.stringify(data))
  } catch {
    // Quota or blocked storage: the page still works, it just will not remember.
  }
}

// ---- from the saved plan to what the page shows and what the engine needs ------------------------------------------

export interface SlotIncome {
  readonly primogems: number
  readonly fates: number
  /** True for a part typed by hand (it no longer follows the daily default). */
  readonly customPrimogems: boolean
  readonly customFates: boolean
}

export function defaultIncome(data: Pick<PlannerData, 'perDay' | 'fatesPerPhase'>, slot: PhaseSlot, now: number): { primogems: number; fates: number } {
  const days = slotDays(slot, now)
  const share = slotLength(slot) > 0 ? Math.min(1, days / slotLength(slot)) : 0
  return { primogems: Math.round(data.perDay * days), fates: Math.round(data.fatesPerPhase * share) }
}

export function incomeOf(data: PlannerData, slot: PhaseSlot, now: number): SlotIncome {
  const fallback = defaultIncome(data, slot, now)
  const override = data.overrides[slot.id]
  return {
    primogems: override?.primogems ?? fallback.primogems,
    fates: override?.fates ?? fallback.fates,
    customPrimogems: override?.primogems !== undefined,
    customFates: override?.fates !== undefined,
  }
}

/** Wishes a phase's income is worth (a fate is one wish, 160 primogems are one). */
export function incomeInPulls(income: { primogems: number; fates: number }): number {
  return Math.floor(income.primogems / PRIMOGEMS_PER_PULL) + income.fates
}

export function walletValue(resources: Resources): number {
  return resources.primogems + resources.genesis + resources.fates * PRIMOGEMS_PER_PULL
}

/** What to show for an objective: the picked item, else the typed name, else a generic label. */
export function objectiveName(objective: PlannerObjective, featured?: readonly number[]): string {
  if (objective.itemId !== null) {
    const item = findItem({ id: objective.itemId, kind: objective.kind })
    if (item) return item.nameFr
    // The calendar knows the item but the names table does not (it is newer): say so instead of showing a number.
    const index = featured?.indexOf(objective.itemId) ?? -1
    const what = objective.kind === 'character' ? 'Nouveau personnage' : 'Nouvelle arme'
    return index >= 0 && (featured?.length ?? 0) > 1 ? `${what} ${index + 1}` : what
  }
  const typed = objective.name.trim()
  if (typed) return typed
  return objective.kind === 'character' ? 'Personnage à venir' : 'Arme à venir'
}

/**
 * The item an objective is about: the featured item picked from the list, else the one whose full name was typed ("Zhongli"),
 * which lets a rerun planned on a phase that is not announced yet still know what the player owns. Null when it is unknown.
 */
export function resolvedItemId(objective: Pick<PlannerObjective, 'kind' | 'itemId' | 'name'>): number | null {
  if (objective.itemId !== null) return objective.itemId
  const typed = objective.name.trim()
  return typed === '' ? null : (findItemExact(objective.kind, typed)?.id ?? null)
}

/** How many copies an objective still needs, given what the player owns and what the plan already counts on. */
export interface ObjectiveNeed {
  /** Copies already there before this objective: owned, or reached by an earlier objective of the plan. */
  readonly have: number
  /** Copies still to get (0 = nothing to wish for). */
  readonly need: number
  /** Why `have` is not 0: the player's collection, or an earlier objective on the same item. */
  readonly by: 'collection' | 'plan' | null
}

/** Copies of an item the player owns; 0 when none or unknown. */
export type OwnedLookup = (kind: ObjectiveKind, itemId: number) => number

export interface TimelinePlan {
  readonly input: TimelineInput
  /** Objectives of the plan that sit on a phase that is over or unknown: they are left out of the calculation. */
  readonly orphans: readonly PlannerObjective[]
  /** For every objective on a phase of the timeline: what is left to wish for. Objectives with nothing left are not simulated. */
  readonly needs: ReadonlyMap<string, ObjectiveNeed>
}

/**
 * Turns the saved plan into the engine's timeline. `slots` are the phases on screen, in order.
 * An objective's level is the total wanted (C3 = 4 copies): what is already owned is taken off, and so is whatever an earlier
 * objective of the plan on the same item already reaches (C3 now, then C4 later = one more copy later).
 */
export function buildTimeline(data: PlannerData, slots: readonly PhaseSlot[], now: number, owned: OwnedLookup = () => 0): TimelinePlan {
  const known = new Set(slots.map((s) => s.id))
  const orphans = data.objectives.filter((o) => !known.has(o.slot))
  const needs = new Map<string, ObjectiveNeed>()
  const reached = new Map<number, number>() // item id -> copies the plan reaches so far
  const input: TimelineInput = {
    wallet: walletValue(data.resources),
    character: data.character,
    weapon: data.weapon,
    slots: slots.map((slot) => {
      const income = incomeOf(data, slot, now)
      const objectives: TimelineObjective[] = []
      for (const o of data.objectives) {
        if (o.slot !== slot.id) continue
        let have = 0
        let inCollection = 0
        let by: ObjectiveNeed['by'] = null
        const itemId = resolvedItemId(o)
        if (itemId !== null) {
          inCollection = owned(o.kind, itemId)
          const inPlan = reached.get(itemId) ?? 0
          have = Math.max(inCollection, inPlan)
          by = have === 0 ? null : inPlan > inCollection ? 'plan' : 'collection'
          reached.set(itemId, Math.max(have, o.copies))
        }
        const need = Math.max(0, o.copies - have)
        needs.set(o.id, { have, need, by })
        if (need === 0) continue
        // Known item: the engine counts the copies from the collection and shares them between the objectives on that item,
        // so a copy missed by an earlier objective is still to get (the chance of "C1 later" is then the real one, not a
        // "one more copy, supposing the earlier objective succeeded"). Unknown item: it stands alone.
        if (itemId !== null) objectives.push({ id: o.id, kind: o.kind, copies: o.copies - inCollection, item: String(itemId) })
        else objectives.push({ id: o.id, kind: o.kind, copies: need })
      }
      return { income: income.primogems + income.fates * PRIMOGEMS_PER_PULL, objectives }
    }),
  }
  return { input, orphans, needs }
}
