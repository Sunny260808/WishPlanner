// Saving everything the browser remembers to a file, and reading it back. A file may have been edited or come from
// someone else, so it is untrusted: every part goes through the same cleaning as the browser storage.
import { MAX_NAME_LENGTH, MAX_PROFILES, readHistory, serialize, type HistoryData, type Profile } from '../history/profiles'
import { isRecord, newId, sanitize, type SimulationData } from './persistence'
import { sanitizePlanner, type PlannerData } from './plannerData'
import { sharedPartOf, type SharedPlan } from './shareLink'

const APP = 'wishplanner'
const FORMAT = 1
/** Far above any real save (a browser keeps about 5 million characters for a site). */
export const MAX_BACKUP_BYTES = 10_000_000
/** When the last save was made, to remind the player. */
export const LAST_BACKUP_KEY = `${APP}.lastBackup`

export interface BackupParts {
  readonly simulation: SimulationData | null
  readonly planner: PlannerData | null
  /** The player's own plan while a shared one is open. */
  readonly setAside: SharedPlan | null
  readonly history: HistoryData | null
}

export interface Backup extends BackupParts {
  readonly date: Date | null
  /** Profiles of the file that could not be read. */
  readonly unreadable: number
}

/** A file that cannot be restored; the message is meant for the screen. */
export class BackupError extends Error {}

export function writeBackup(parts: BackupParts, now: Date = new Date()): string {
  return JSON.stringify({
    app: APP,
    format: FORMAT,
    date: now.toISOString(),
    simulation: parts.simulation,
    planner: parts.planner,
    setAside: parts.setAside,
    // The same compact form as in the browser: pulls, names and collection, never an account ID.
    history: parts.history ? JSON.parse(serialize(parts.history)) : null,
  })
}

export function backupFileName(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${APP}-sauvegarde-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`
}

const notOurs = () => new BackupError(`Ce fichier n’est pas une sauvegarde WishPlanner (le fichier attendu s’appelle « ${APP}-sauvegarde-… .json »).`)

export function readBackup(text: string): Backup {
  if (text.length > MAX_BACKUP_BYTES) throw new BackupError('Ce fichier est trop gros pour être une sauvegarde.')
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new BackupError('Ce fichier est abîmé ou incomplet : il ne peut pas être lu.')
  }
  if (!isRecord(raw) || raw.app !== APP) throw notOurs()
  if (typeof raw.format === 'number' && raw.format > FORMAT) {
    throw new BackupError('Cette sauvegarde vient d’une version plus récente du site : recharge la page puis réessaie.')
  }
  if (raw.format !== FORMAT) throw notOurs()

  let history: HistoryData | null = null
  let unreadable = 0
  if (isRecord(raw.history)) {
    const reading = readHistory(JSON.stringify(raw.history))
    history = reading.data.profiles.length > 0 ? reading.data : null
    unreadable = reading.unreadable
  }
  const date = typeof raw.date === 'string' ? new Date(raw.date) : null
  const backup: Backup = {
    date: date && !Number.isNaN(date.getTime()) ? date : null,
    simulation: isRecord(raw.simulation) ? sanitize(raw.simulation) : null,
    planner: isRecord(raw.planner) ? sanitizePlanner(raw.planner) : null,
    setAside: isRecord(raw.setAside) ? sharedPartOf(sanitizePlanner(raw.setAside)) : null,
    history,
    unreadable,
  }
  if (!backup.simulation && !backup.planner && !backup.history) throw new BackupError('Cette sauvegarde ne contient rien de lisible.')
  return backup
}

/** What two profiles hold, whatever their internal identifier and dates. */
function contentOf(profile: Profile): string {
  return serialize({ profiles: [{ ...profile, id: '', createdAt: 0, updatedAt: 0 }], activeId: null })
}

export interface MergedProfiles {
  readonly data: HistoryData
  readonly added: number
  /** Already there, with the same name and the same content. */
  readonly same: number
  /** Not added because the page holds at most MAX_PROFILES. */
  readonly full: number
}

/** Adds the profiles of a save next to the existing ones: nothing is erased; a taken name gets a number. */
export function addProfiles(current: HistoryData, incoming: HistoryData): MergedProfiles {
  const profiles = [...current.profiles]
  const contents = new Set(profiles.map(contentOf))
  const names = new Set(profiles.map((p) => p.name))
  const ids = new Set(profiles.map((p) => p.id))
  let added = 0
  let same = 0
  let full = 0
  let activeId = current.activeId
  for (const profile of incoming.profiles) {
    if (contents.has(contentOf(profile))) {
      same += 1
      continue
    }
    if (profiles.length >= MAX_PROFILES) {
      full += 1
      continue
    }
    let name = profile.name
    for (let n = 2; names.has(name); n++) {
      const suffix = ` (${n})`
      name = `${profile.name.slice(0, MAX_NAME_LENGTH - suffix.length)}${suffix}`
    }
    const id = ids.has(profile.id) ? newId() : profile.id
    profiles.push({ ...profile, id, name })
    names.add(name)
    ids.add(id)
    added += 1
    if (activeId === null || (current.profiles.length === 0 && profile.id === incoming.activeId)) activeId = id
  }
  return { data: { profiles, activeId }, added, same, full }
}

/** "aujourd’hui", "il y a 3 jours"…; null when no save was ever made. */
export function sinceLastBackup(stored: string | null, now: number = Date.now()): string | null {
  const at = Number(stored)
  if (!stored || !Number.isFinite(at) || at <= 0) return null
  const days = Math.floor((now - at) / 86_400_000)
  if (days <= 0) return 'aujourd’hui'
  return days === 1 ? 'hier' : `il y a ${days} jours`
}
