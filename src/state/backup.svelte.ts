// Gathers what the three pages remember, and puts a backup file back into them. Lives outside the components so that
// "undo" survives a change of page.
import { LAST_BACKUP_KEY, addProfiles, backupFileName, writeBackup, type Backup, type BackupParts, type MergedProfiles } from '../lib/backup'
import { history } from './history.svelte'
import { planner } from './planner.svelte'
import { sim } from './simulation.svelte'

export interface RestoreChoice {
  readonly simulation: boolean
  readonly planner: boolean
  /** "add": next to the existing profiles; "replace": instead of them. */
  readonly profiles: 'add' | 'replace' | 'none'
}

export interface RestoreOutcome {
  /** Only when profiles were added. */
  readonly merged: MergedProfiles | null
  /** False when the browser refused to keep the profiles (storage full or blocked). */
  readonly saved: boolean
}

function storedLastBackup(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY)
  } catch {
    return null
  }
}

class BackupStore {
  /** Time of the last save, as stored. */
  lastBackup = $state<string | null>(storedLastBackup())
  /** What the last restore replaced, as long as the page stays open. */
  before = $state.raw<BackupParts | null>(null)

  private current(): BackupParts {
    return {
      simulation: $state.snapshot(sim.data) as BackupParts['simulation'],
      planner: $state.snapshot(planner.data) as BackupParts['planner'],
      setAside: planner.ownPlan,
      history: history.data,
    }
  }

  /** The content and name of the file to download; remembers that a save was made. */
  save(now: Date = new Date()): { name: string; text: string } {
    const file = { name: backupFileName(now), text: writeBackup(this.current(), now) }
    this.lastBackup = String(now.getTime())
    try {
      localStorage.setItem(LAST_BACKUP_KEY, this.lastBackup)
    } catch {
      // Only the reminder is lost.
    }
    return file
  }

  restore(backup: Backup, choice: RestoreChoice): RestoreOutcome {
    this.before = this.current()
    if (choice.simulation && backup.simulation) sim.load(backup.simulation)
    if (choice.planner && backup.planner) planner.load(backup.planner, backup.setAside)
    let merged: MergedProfiles | null = null
    if (backup.history && choice.profiles === 'add') {
      merged = addProfiles(history.data, backup.history)
      history.replaceAll(merged.data)
    } else if (backup.history && choice.profiles === 'replace') {
      history.replaceAll(backup.history)
    }
    return { merged, saved: !history.saveFailed }
  }

  undo(): void {
    const before = this.before
    if (!before) return
    if (before.simulation) sim.load(before.simulation)
    if (before.planner) planner.load(before.planner, before.setAside)
    if (before.history) history.replaceAll(before.history)
    this.before = null
  }
}

export const backups = new BackupStore()
