// The Simulation page state: user inputs (persisted) + everything computed from them.
import type { CharacterStart, WeaponStart } from '../engine/banner'
import { MAX_COPIES, MAX_OBJECTIVES, type ObjectiveKind } from '../engine/plan'
import type { Prefill } from '../history/prefill'
import { analyzePlan, readAt, type PlanAnalysis, type Reading } from '../lib/analysis'
import { describePlan } from '../lib/labels'
import {
  MAX_PULLS,
  defaultData,
  loadData,
  newId,
  normalizeCharacter,
  normalizeWeapon,
  saveData,
  type SimulationData,
} from '../lib/persistence'
import { moveItem } from '../lib/reorder'
import { pullsFromResources, type Resources } from '../lib/resources'

/** A frozen curve kept on screen to compare with what the user changes next. */
export interface Ghost {
  readonly label: string
  readonly cdf: Float64Array
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)))

class Simulation {
  data = $state<SimulationData>(loadData())
  ghost = $state.raw<Ghost | null>(null)
  /** Set after "use my history": where the starting situation came from, and what is uncertain in it. */
  fromHistory = $state.raw<{ source: string; notes: readonly string[] } | null>(null)

  pulls = $derived(this.data.pullsMode === 'pulls' ? this.data.pulls : pullsFromResources(this.data.resources))
  hasCharacter = $derived(this.data.objectives.some((o) => o.kind === 'character'))
  hasWeapon = $derived(this.data.objectives.some((o) => o.kind === 'weapon'))

  /** Heavy part: depends on the plan and the starting situation only. */
  plan: PlanAnalysis | null = $derived.by(() =>
    analyzePlan({ objectives: this.data.objectives, character: this.data.character, weapon: this.data.weapon }),
  )
  /** Cheap part: chances for the current number of pulls. */
  reading: Reading | null = $derived(this.plan ? readAt(this.plan, this.pulls) : null)

  // ---- plan ----
  addObjective(kind: ObjectiveKind): void {
    if (this.data.objectives.length >= MAX_OBJECTIVES) return
    this.data.objectives.push({ id: newId(), kind, copies: 1 })
  }

  removeObjective(id: string): void {
    this.data.objectives = this.data.objectives.filter((o) => o.id !== id)
  }

  setCopies(id: string, copies: number): void {
    this.data.objectives = this.data.objectives.map((o) =>
      o.id === id ? { ...o, copies: clamp(copies, 1, MAX_COPIES[o.kind]) } : o,
    )
  }

  moveObjective(from: number, to: number): void {
    this.data.objectives = moveItem(this.data.objectives, from, to)
  }

  // ---- starting situation ----
  setCharacter(patch: Partial<CharacterStart>): void {
    const next = { ...this.data.character, ...patch }
    // Turning the guarantee off while keeping a lost 50/50 is fine; setting lost to 0 clears the guarantee.
    this.data.character = normalizeCharacter(next)
  }

  setWeapon(patch: Partial<WeaponStart>): void {
    this.data.weapon = normalizeWeapon({ ...this.data.weapon, ...patch })
  }

  /**
   * Takes the starting situation suggested by a history. Only ever called from a button: the history never
   * changes the Simulation by itself. `source` is remembered (not saved) to tell the user where the numbers came from.
   */
  applyHistory(prefill: Prefill, source: string): void {
    this.data.character = normalizeCharacter(prefill.character)
    this.data.weapon = normalizeWeapon(prefill.weapon)
    this.fromHistory = { source, notes: prefill.notes }
  }

  dismissHistoryNotice(): void {
    this.fromHistory = null
  }

  // ---- pulls ----
  /** Setting a number of pulls directly (typing, dragging the chart flag) means working in pulls mode. */
  setPulls(pulls: number): void {
    this.data.pulls = clamp(pulls, 0, MAX_PULLS)
    this.data.pullsMode = 'pulls'
  }

  setPullsMode(mode: SimulationData['pullsMode']): void {
    if (mode === this.data.pullsMode) return
    if (mode === 'pulls') {
      // Keep the number the user was looking at, so switching mode never changes the result by itself.
      this.data.pulls = clamp(this.pulls, 0, MAX_PULLS)
    } else {
      const r = this.data.resources
      // First visit to the resources view: start from the current pulls instead of an empty wallet.
      if (r.primogems === 0 && r.genesis === 0 && r.fates === 0) {
        this.data.resources = { ...r, fates: clamp(this.data.pulls, 0, MAX_PULLS) }
      }
    }
    this.data.pullsMode = mode
  }

  setResources(patch: Partial<Resources>): void {
    this.data.resources = { ...this.data.resources, ...patch }
  }

  // ---- comparison ----
  freezeGhost(): void {
    if (!this.plan) return
    const c = this.data.character
    const w = this.data.weapon
    const situation = [this.hasCharacter ? `pity ${c.pity}` : '', this.hasWeapon ? `arme pity ${w.pity}` : '']
      .filter(Boolean)
      .join(', ')
    this.ghost = {
      label: `${describePlan(this.data.objectives)}${situation ? ` · ${situation}` : ''}`,
      cdf: this.plan.total.cdf,
    }
  }

  clearGhost(): void {
    this.ghost = null
  }

  /** Takes a whole saved page, from a backup file. Saved at once: the page that usually saves may not be open. */
  load(data: SimulationData): void {
    this.data = data
    this.ghost = null
    this.fromHistory = null
    saveData(data)
  }

  reset(): void {
    this.data = defaultData()
    this.ghost = null
    this.fromHistory = null
  }
}

export const sim = new Simulation()
