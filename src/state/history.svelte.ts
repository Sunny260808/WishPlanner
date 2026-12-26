// The Historique page state: profiles (remembered in the browser) and the analysis of the active one.
import type { GoodRoster } from '../collection/good'
import { reconcile, type OwnedItem, type OwnershipSource } from '../collection/ownership'
import { MAX_COPIES } from '../engine/plan'
import { analyzeHistory, type HistoryAnalysis } from '../history/analysis'
import { luckOf, type LuckReport } from '../history/luck'
import { mergeBanners } from '../history/merge'
import { prefillFrom, type Prefill } from '../history/prefill'
import {
  MAX_PROFILES,
  cleanName,
  createProfile,
  loadHistory,
  saveHistory,
  type HistoryData,
  type Profile,
} from '../history/profiles'
import { emptyBanners, type BannerPulls } from '../history/types'

export interface ImportOutcome {
  readonly profileId: string
  readonly added: number
  readonly known: number
}

class HistoryStore {
  // The pulls are big, flat arrays that are only ever replaced as a whole: no deep reactivity needed.
  data = $state.raw<HistoryData>(loadHistory())
  /** Set when the browser refused to keep the data (storage full or blocked). */
  saveFailed = $state(false)

  active: Profile | null = $derived(this.data.profiles.find((p) => p.id === this.data.activeId) ?? null)
  analysis: HistoryAnalysis | null = $derived(this.active ? analyzeHistory(this.active.banners) : null)
  luck: LuckReport | null = $derived(
    this.analysis ? luckOf(this.analysis.character, this.analysis.weapon, this.analysis.standard) : null,
  )
  prefill: Prefill | null = $derived(this.analysis && this.analysis.totalPulls > 0 ? prefillFrom(this.analysis) : null)
  canAddProfile = $derived(this.data.profiles.length < MAX_PROFILES)

  /** What the active profile owns among the wishable 5★ items: both sources and the player's corrections combined. */
  ownership: readonly OwnedItem[] = $derived(this.active ? reconcile(this.active.banners, this.active.collection) : [])
  private ownedById = $derived(new Map(this.ownership.map((row) => [row.item.id, row])))
  /** True when there is something to know the roster from (a history or a Genshin Optimizer file); else "owned" means nothing. */
  ownershipKnown = $derived(this.active !== null && ((this.analysis?.totalPulls ?? 0) > 0 || this.active.collection.good !== null))

  /**
   * True when we can say something about the item: it is a wishable 5★ of the embedded data. A very recent release is not (until
   * `npm run update-data`), and then "not owned" would be a guess, so the screens say nothing about it.
   */
  isTracked(id: number): boolean {
    return this.ownedById.has(id)
  }

  /** Copies of an item the active profile owns (0 = none, or not known). Only 5★ items are followed. */
  ownedCopies(id: number): number {
    return this.ownedById.get(id)?.copies ?? 0
  }

  /** Where the number for an item comes from, for a tooltip. */
  ownedSource(id: number): OwnershipSource {
    return this.ownedById.get(id)?.source ?? 'none'
  }

  private commit(next: HistoryData): void {
    this.data = next
    this.saveFailed = !saveHistory(next)
  }

  /** Takes all the profiles from a backup file (or puts back the ones there were before). */
  replaceAll(data: HistoryData): void {
    this.commit(data)
  }

  setActive(id: string): void {
    if (this.data.profiles.some((p) => p.id === id)) this.commit({ ...this.data, activeId: id })
  }

  addProfile(name: string): string | null {
    if (!this.canAddProfile) return null
    const profile = createProfile(name)
    this.commit({ profiles: [...this.data.profiles, profile], activeId: profile.id })
    return profile.id
  }

  renameProfile(id: string, name: string): void {
    this.commit({
      ...this.data,
      profiles: this.data.profiles.map((p) => (p.id === id ? { ...p, name: cleanName(name) } : p)),
    })
  }

  deleteProfile(id: string): void {
    const profiles = this.data.profiles.filter((p) => p.id !== id)
    const activeId = this.data.activeId === id ? (profiles[0]?.id ?? null) : this.data.activeId
    this.commit({ profiles, activeId })
  }

  /** Adds the pulls of an imported file to a profile, creating it first when `target` is a new name. */
  importInto(target: { id: string } | { name: string }, banners: BannerPulls): ImportOutcome | null {
    let profiles = this.data.profiles
    let profile: Profile | undefined
    if ('id' in target) {
      profile = profiles.find((p) => p.id === target.id)
    } else {
      if (!this.canAddProfile) return null
      profile = createProfile(target.name)
      profiles = [...profiles, profile]
    }
    if (!profile) return null
    const merged = mergeBanners(profile.banners, banners)
    const updated: Profile = { ...profile, banners: merged.banners, updatedAt: Date.now() }
    this.commit({ profiles: profiles.map((p) => (p.id === updated.id ? updated : p)), activeId: updated.id })
    return { profileId: updated.id, added: merged.added, known: merged.known }
  }

  private updateActive(change: (profile: Profile) => Profile): void {
    const id = this.data.activeId
    if (id === null) return
    this.commit({ ...this.data, profiles: this.data.profiles.map((p) => (p.id === id ? { ...change(p), updatedAt: Date.now() } : p)) })
  }

  /** Keeps the roster read from a Genshin Optimizer file in the active profile (one is created when there is none). */
  importGood(roster: GoodRoster): boolean {
    if (this.data.activeId === null && this.addProfile('Mon compte') === null) return false
    this.updateActive((p) => ({ ...p, collection: { ...p.collection, good: { ...roster, importedAt: Date.now() } } }))
    return true
  }

  removeGood(): void {
    // Without the file there is nothing left to disagree about: what was settled goes with it.
    this.updateActive((p) => ({ ...p, collection: { ...p.collection, good: null, reviewed: {} } }))
  }

  /**
   * Marks differences between the two sources as settled: the value kept for each stays as it is, and the item leaves the list of
   * differences to check. It comes back only if a new history or file changes what one of the sources says.
   */
  settle(ids: readonly number[]): void {
    const reviewed = { ...(this.active?.collection.reviewed ?? {}) }
    let changed = false
    for (const id of ids) {
      const row = this.ownedById.get(id)
      if (!row || !row.differs || row.good === null) continue
      reviewed[id] = [row.history, row.good]
      changed = true
    }
    if (changed) this.updateActive((p) => ({ ...p, collection: { ...p.collection, reviewed } }))
  }

  /** Settles every difference still waiting for a look, keeping the value retained for each. */
  settleAll(): void {
    this.settle(this.ownership.filter((row) => row.differs && !row.settled).map((row) => row.item.id))
  }

  /** The player picks the value of a difference: it is kept, and the difference is settled. */
  choose(id: number, copies: number): void {
    this.setOwned(id, copies)
    this.settle([id])
  }

  /** The player corrects one item by hand; `null`, or the value the sources already suggest, takes the correction back. */
  setOwned(id: number, copies: number | null): void {
    const row = this.ownedById.get(id)
    if (!row) return
    this.updateActive((p) => {
      const overrides = { ...p.collection.overrides }
      if (copies === null || copies === row.suggested) delete overrides[id]
      else overrides[id] = Math.max(0, Math.min(MAX_COPIES[row.item.kind], Math.round(copies)))
      return { ...p, collection: { ...p.collection, overrides } }
    })
  }

  /** Takes back every correction of the active profile. */
  clearCorrections(): void {
    this.updateActive((p) => ({ ...p, collection: { ...p.collection, overrides: {} } }))
  }

  /** Forgets the pulls of a profile but keeps the profile itself. */
  clearPulls(id: string): void {
    this.commit({
      ...this.data,
      profiles: this.data.profiles.map((p) =>
        p.id === id ? { ...p, banners: emptyBanners(), updatedAt: Date.now() } : p,
      ),
    })
  }
}

export const history = new HistoryStore()
