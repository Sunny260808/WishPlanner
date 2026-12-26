// The Planner page state: the saved plan (inputs) + what is computed from it (phases, simulation result).
import { untrack } from 'svelte'
import type { CharacterStart, WeaponStart } from '../engine/banner'
import { MAX_COPIES, type ObjectiveKind } from '../engine/plan'
import type { TimelineInput, TimelineResult } from '../engine/montecarlo'
import type { Prefill } from '../history/prefill'
import { PRIMOGEMS_PER_PULL } from '../engine/rates'
import {
  MAX_FATES_PER_PHASE,
  MAX_NAME_LENGTH,
  MAX_PER_DAY,
  MAX_PHASE_COUNT,
  MAX_PLANNER_OBJECTIVES,
  buildTimeline,
  incomeOf,
  loadPlanner,
  objectiveName,
  resolvedItemId,
  savePlanner,
  walletValue,
  type IncomeOverride,
  type ObjectiveNeed,
  type PlannerData,
  type PlannerObjective,
} from '../lib/plannerData'
import { PlannerRunner } from '../lib/plannerRunner'
import {
  MAX_RESOURCE,
  newId,
  normalizeCharacter,
  normalizeWeapon,
} from '../lib/persistence'
import { isBlankPlan, loadSetAside, saveSetAside, sharedPartOf, withSharedPlan, type SharedPlan } from '../lib/shareLink'
import type { Resources } from '../lib/resources'
import { upcomingSlots, type PhaseSlot } from '../lib/timeline'
import { history } from './history.svelte'

export type Status = 'idle' | 'computing' | 'refining' | 'done' | 'error'

/** A result kept on screen to compare with what the user changes next. */
export interface Comparison {
  readonly label: string
  readonly all: number
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)))
const MORE_PHASES = 4
const HOUR = 3_600_000
/** "Now" rounded down to the hour: income is counted in days, so a finer clock would re-simulate for nothing. */
const hourNow = () => Math.floor(Date.now() / HOUR) * HOUR

class Planner {
  data = $state<PlannerData>(loadPlanner())
  /** The moment the phases are counted from; refreshed when the page opens or comes back to the foreground. */
  now = $state(hourNow())
  result = $state.raw<TimelineResult | null>(null)
  status = $state<Status>('idle')
  errorMessage = $state('')
  comparison = $state.raw<Comparison | null>(null)
  /** Set after "use my history": where the starting situation came from, and what is uncertain in it. */
  fromHistory = $state.raw<{ source: string; notes: readonly string[] } | null>(null)

  /** The player's own plan, set aside while one received by link is open. */
  ownPlan = $state.raw<SharedPlan | null>(loadSetAside())

  private runner = new PlannerRunner()

  // ---- phases ----
  upcoming: readonly PhaseSlot[] = $derived(upcomingSlots(this.now))
  /** Phases shown: the chosen number, stretched to reach the last objective if it sits further. */
  slots: readonly PhaseSlot[] = $derived.by(() => {
    const index = new Map(this.upcoming.map((slot, i) => [slot.id, i]))
    let needed = 0
    for (const o of this.data.objectives) needed = Math.max(needed, (index.get(o.slot) ?? -1) + 1)
    return this.upcoming.slice(0, Math.max(this.data.phaseCount, needed))
  })
  canShowMore = $derived(this.slots.length < Math.min(MAX_PHASE_COUNT, this.upcoming.length))

  // ---- the plan ----
  /** What the player owns comes from the active profile (history + Genshin Optimizer file + corrections). */
  timeline = $derived(buildTimeline(this.data, this.slots, this.now, (_kind, id) => history.ownedCopies(id)))
  orphans: readonly PlannerObjective[] = $derived(this.timeline.orphans)
  /** True when at least one placed objective still has copies to wish for; if not, there is nothing to simulate. */
  hasWork = $derived(this.timeline.input.slots.some((slot) => slot.objectives.length > 0))
  /** The engine input as text: the page re-simulates only when it really changes (not for a renamed objective). */
  inputKey = $derived(JSON.stringify(this.timeline.input))
  placed: readonly PlannerObjective[] = $derived.by(() => {
    const lost = new Set(this.timeline.orphans.map((o) => o.id))
    return this.data.objectives.filter((o) => !lost.has(o.id))
  })
  /** The placed objectives that still have copies to wish for: the ones the verdict is about (a reached one is shown, not counted). */
  pending: readonly PlannerObjective[] = $derived(this.placed.filter((o) => (this.timeline.needs.get(o.id)?.need ?? 0) > 0))
  hasObjectives = $derived(this.placed.length > 0)
  hasCharacter = $derived(this.placed.some((o) => o.kind === 'character'))
  hasWeapon = $derived(this.placed.some((o) => o.kind === 'weapon'))
  full = $derived(this.data.objectives.length >= MAX_PLANNER_OBJECTIVES)

  /** The last phase that holds an objective with something left to wish for: nothing after it matters. */
  horizon: PhaseSlot | null = $derived.by(() => {
    const used = new Set(this.pending.map((o) => o.slot))
    return this.slots.findLast((slot) => used.has(slot.id)) ?? null
  })
  /** What the plan can spend, in wishes: today's reserve, and the income up to the last objective's phase. */
  budget = $derived.by(() => {
    const start = Math.floor(walletValue(this.data.resources) / PRIMOGEMS_PER_PULL)
    let income = 0
    for (const slot of this.horizon ? this.slots : []) {
      const earned = incomeOf(this.data, slot, this.now)
      income += earned.primogems + earned.fates * PRIMOGEMS_PER_PULL
      if (slot === this.horizon) break
    }
    return { start, income: Math.floor(income / PRIMOGEMS_PER_PULL) }
  })

  // ---- computing ----
  /** Asks for a new simulation of the current plan. Called by the page whenever `inputKey` changes. */
  compute(): void {
    // Plain data only: the saved plan is made of Svelte proxies, which a Web Worker cannot receive.
    const input: TimelineInput = JSON.parse(untrack(() => this.inputKey))
    if (!untrack(() => this.hasObjectives && this.hasWork)) {
      this.runner.cancel()
      this.result = null
      this.status = 'idle'
      return
    }
    this.status = 'computing'
    this.errorMessage = ''
    this.runner.run(input, {
      onResult: (result, final) => {
        this.result = result
        this.status = final ? 'done' : 'refining'
      },
      onError: (message) => {
        this.status = 'error'
        this.errorMessage = message
      },
    })
  }

  stop(): void {
    this.runner.cancel()
  }

  refreshNow(): void {
    this.now = hourNow()
  }

  // ---- objectives ----
  addObjective(slot: string, kind: ObjectiveKind): void {
    if (this.full) return
    this.data.objectives.push({ id: newId(), kind, copies: 1, slot, itemId: null, name: '' })
  }

  removeObjective(id: string): void {
    this.data.objectives = this.data.objectives.filter((o) => o.id !== id)
  }

  private patchObjective(id: string, patch: Partial<PlannerObjective>): void {
    this.data.objectives = this.data.objectives.map((o) => (o.id === id ? { ...o, ...patch } : o))
  }

  setCopies(id: string, copies: number): void {
    const objective = this.data.objectives.find((o) => o.id === id)
    if (objective) this.patchObjective(id, { copies: clamp(copies, 1, MAX_COPIES[objective.kind]) })
  }

  /** Picks the featured item aimed at. An item already owned moves the level up to the next copy, so the objective means something. */
  setItem(id: string, itemId: number | null): void {
    const objective = this.data.objectives.find((o) => o.id === id)
    if (!objective) return
    const owned = itemId === null ? 0 : history.ownedCopies(itemId)
    const copies = owned >= objective.copies ? Math.min(owned + 1, MAX_COPIES[objective.kind]) : objective.copies
    this.patchObjective(id, { itemId, copies })
  }

  /** What is left to wish for on an objective (copies already owned or already counted by the plan are taken off). */
  needOf(id: string): ObjectiveNeed | undefined {
    return this.timeline.needs.get(id)
  }

  setName(id: string, name: string): void {
    const objective = this.data.objectives.find((o) => o.id === id)
    if (!objective) return
    const typed = name.slice(0, MAX_NAME_LENGTH)
    // A full name that is a known item ("Zhongli") ties the objective to what the player owns of it: move up to the next copy.
    const before = resolvedItemId(objective)
    const after = resolvedItemId({ ...objective, name: typed })
    const owned = after !== null && after !== before ? history.ownedCopies(after) : 0
    const copies = owned >= objective.copies ? Math.min(owned + 1, MAX_COPIES[objective.kind]) : objective.copies
    this.patchObjective(id, { name: typed, copies })
  }

  moveToSlot(id: string, slot: string): void {
    this.patchObjective(id, { slot, itemId: null })
  }

  /** Changes the priority of an objective inside its phase: swaps it with the neighbour in the same phase. */
  moveInSlot(id: string, direction: -1 | 1): void {
    const list = [...this.data.objectives]
    const from = list.findIndex((o) => o.id === id)
    if (from < 0) return
    const sameSlot = list.map((o, i) => (o.slot === list[from].slot ? i : -1)).filter((i) => i >= 0)
    const position = sameSlot.indexOf(from)
    const to = sameSlot[position + direction]
    if (to === undefined) return
    ;[list[from], list[to]] = [list[to], list[from]]
    this.data.objectives = list
  }

  name(objective: PlannerObjective): string {
    const slot = this.slots.find((s) => s.id === objective.slot)
    return objectiveName(objective, objective.kind === 'character' ? slot?.characters : slot?.weapons)
  }

  // ---- starting situation ----
  setResources(patch: Partial<Resources>): void {
    this.data.resources = { ...this.data.resources, ...patch }
  }

  setCharacter(patch: Partial<CharacterStart>): void {
    this.data.character = normalizeCharacter({ ...this.data.character, ...patch })
  }

  setWeapon(patch: Partial<WeaponStart>): void {
    this.data.weapon = normalizeWeapon({ ...this.data.weapon, ...patch })
  }

  /** Takes the situation suggested by a history. Only ever called from a button. */
  applyHistory(prefill: Prefill, source: string): void {
    this.data.character = normalizeCharacter(prefill.character)
    this.data.weapon = normalizeWeapon(prefill.weapon)
    this.fromHistory = { source, notes: prefill.notes }
  }

  dismissHistoryNotice(): void {
    this.fromHistory = null
  }

  // ---- income ----
  setPerDay(value: number): void {
    this.data.perDay = clamp(value, 0, MAX_PER_DAY)
  }

  setFatesPerPhase(value: number): void {
    this.data.fatesPerPhase = clamp(value, 0, MAX_FATES_PER_PHASE)
  }

  /** Types a phase's income by hand: from then on that part no longer follows the default. */
  setIncome(slot: string, patch: { primogems?: number; fates?: number }): void {
    const current: IncomeOverride = this.data.overrides[slot] ?? {}
    const next: { primogems?: number; fates?: number } = { ...current }
    if (patch.primogems !== undefined) next.primogems = clamp(patch.primogems, 0, MAX_RESOURCE)
    if (patch.fates !== undefined) next.fates = clamp(patch.fates, 0, MAX_FATES_PER_PHASE)
    this.data.overrides = { ...this.data.overrides, [slot]: next }
  }

  /** Goes back to the default for the given parts (or both) of a phase. */
  resetIncome(slot: string, parts: ('primogems' | 'fates')[] = ['primogems', 'fates']): void {
    const current = this.data.overrides[slot]
    if (!current) return
    const next: { primogems?: number; fates?: number } = { ...current }
    for (const part of parts) delete next[part]
    const overrides = { ...this.data.overrides }
    if (next.primogems === undefined && next.fates === undefined) delete overrides[slot]
    else overrides[slot] = next
    this.data.overrides = overrides
  }

  // ---- view ----
  showMorePhases(): void {
    this.data.phaseCount = clamp(Math.max(this.data.phaseCount, this.slots.length) + MORE_PHASES, 2, MAX_PHASE_COUNT)
  }

  // ---- plans received by link ----
  /** Opens a shared plan. The player's starting situation stays; their own plan is kept until they decide. */
  openShared(shared: SharedPlan): void {
    const current = $state.snapshot(this.data) as PlannerData
    // Opening a second link must not replace the copy of the player's own plan with the first shared one.
    if (!this.ownPlan && !isBlankPlan(current)) {
      this.ownPlan = sharedPartOf(current)
      saveSetAside(this.ownPlan)
    }
    this.data = withSharedPlan(current, shared)
    this.comparison = null
  }

  /** Back to the player's own objectives and income (the starting situation was never touched). */
  restoreOwnPlan(): void {
    if (!this.ownPlan) return
    this.data = withSharedPlan($state.snapshot(this.data) as PlannerData, this.ownPlan)
    this.forgetOwnPlan()
    this.comparison = null
  }

  /** Keeps what is on screen as the player's plan. */
  forgetOwnPlan(): void {
    this.ownPlan = null
    saveSetAside(null)
  }

  // ---- backup ----
  /** Takes a whole saved plan, from a backup file. Saved at once: the page that usually saves may not be open. */
  load(data: PlannerData, ownPlan: SharedPlan | null): void {
    this.runner.cancel()
    this.data = data
    this.ownPlan = ownPlan
    this.result = null
    this.status = 'idle'
    this.comparison = null
    this.fromHistory = null
    savePlanner(data)
    saveSetAside(ownPlan)
  }

  // ---- comparison ----
  keepComparison(): void {
    if (!this.result) return
    const parts = this.pending.map((o) => this.name(o))
    this.comparison = { label: parts.join(', '), all: this.result.all }
  }

  clearComparison(): void {
    this.comparison = null
  }

  reset(): void {
    this.data = loadPlanner(null)
    this.comparison = null
    this.fromHistory = null
  }
}

export const planner = new Planner()
