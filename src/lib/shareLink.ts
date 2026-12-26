// A plan shared as a link. The plan is written in the address itself, after "#", which a browser never sends to the server:
// nothing is stored anywhere. Only the plan travels (objectives and income), never the starting situation (reserve, pity,
// guarantees), the history or the collection. A link comes from someone else: everything read from it is untrusted.
import { levelLabel } from './labels'
import { objectiveName, sanitizePlanner, type PlannerData } from './plannerData'
import { isRecord } from './persistence'

/** The part of a saved plan that a link carries. */
export type SharedPlan = Pick<PlannerData, 'objectives' | 'perDay' | 'fatesPerPhase' | 'overrides' | 'phaseCount'>

const VERSION = 1
const PARAMETER = 'plan='
/** Far above what the largest allowed plan needs (under 2,000 characters), and small enough to be harmless. */
export const MAX_CODE_LENGTH = 8_000
/** A few bytes of compressed text can expand enormously: reading stops here. */
const MAX_TEXT_BYTES = 64_000

/** A link that cannot be read; the message is meant for the screen. */
export class ShareError extends Error {}

const unreadable = () => new ShareError('Ce lien est incomplet ou abîmé : demande à la personne de le copier à nouveau.')

async function transform(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const writer = stream.writable.getWriter()
  // A damaged input also makes these two fail; the reader below reports it.
  writer.write(bytes).catch(() => {})
  writer.close().catch(() => {})
  const reader = stream.readable.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      throw unreadable()
    }
    chunks.push(value)
  }
  const result = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) {
    result.set(chunk, at)
    at += chunk.byteLength
  }
  return result
}

function supported(): void {
  if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') {
    throw new ShareError('Ton navigateur est trop ancien pour les liens de partage : mets-le à jour.')
  }
}

/**
 * The plan as a short text for an address. `slots` are the phases on screen: objectives and hand-typed incomes of other
 * (past) phases stay private, since the sharer no longer sees them.
 */
export async function encodePlan(plan: SharedPlan, slots: readonly string[]): Promise<string> {
  supported()
  const shown = new Set(slots)
  const compact = {
    v: VERSION,
    o: plan.objectives
      .filter((o) => shown.has(o.slot))
      .map((o) => [o.kind === 'character' ? 0 : 1, o.copies, o.slot, o.itemId ?? 0, ...(o.itemId === null && o.name.trim() ? [o.name.trim()] : [])]),
    d: plan.perDay,
    f: plan.fatesPerPhase,
    i: Object.fromEntries(
      Object.entries(plan.overrides)
        .filter(([slot]) => shown.has(slot))
        .map(([slot, income]) => [slot, [income.primogems ?? null, income.fates ?? null]]),
    ),
    n: plan.phaseCount,
  }
  const bytes = new TextEncoder().encode(JSON.stringify(compact))
  const packed = await transform(bytes, new CompressionStream('deflate-raw'), MAX_TEXT_BYTES)
  return btoa(String.fromCharCode(...packed)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Reads a code back, through the same sanitizer as the browser storage. Throws `ShareError`. */
export async function decodePlan(code: string): Promise<SharedPlan> {
  supported()
  if (code.length > MAX_CODE_LENGTH || !/^[A-Za-z0-9_-]+$/.test(code)) throw unreadable()
  let raw: unknown
  try {
    const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'))
    const packed = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    const bytes = await transform(packed, new DecompressionStream('deflate-raw'), MAX_TEXT_BYTES)
    raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw unreadable()
  }
  if (!isRecord(raw)) throw unreadable()
  if (typeof raw.v === 'number' && raw.v > VERSION) {
    throw new ShareError('Ce lien vient d’une version plus récente du site : recharge la page puis réessaie.')
  }
  if (raw.v !== VERSION || !Array.isArray(raw.o)) throw unreadable()

  const overrides = isRecord(raw.i) ? raw.i : {}
  const clean = sanitizePlanner({
    perDay: raw.d,
    fatesPerPhase: raw.f,
    phaseCount: raw.n,
    objectives: raw.o.filter(Array.isArray).map((entry: unknown[]) => ({
      kind: entry[0] === 0 ? 'character' : entry[0] === 1 ? 'weapon' : null,
      copies: entry[1],
      slot: entry[2],
      itemId: entry[3],
      name: entry[4],
    })),
    overrides: Object.fromEntries(
      Object.entries(overrides).map(([slot, pair]) => [slot, Array.isArray(pair) ? { primogems: pair[0], fates: pair[1] } : null]),
    ),
  })
  if (clean.objectives.length === 0) throw new ShareError('Ce lien ne contient aucun objectif lisible.')
  return {
    objectives: clean.objectives,
    perDay: clean.perDay,
    fatesPerPhase: clean.fatesPerPhase,
    overrides: clean.overrides,
    phaseCount: clean.phaseCount,
  }
}

/** The recipient's plan once the shared one is opened: its objectives and income, the recipient's own starting situation. */
export function withSharedPlan(own: PlannerData, shared: SharedPlan): PlannerData {
  return { ...own, ...shared }
}

/** The part of a plan a shared one replaces. */
export function sharedPartOf({ objectives, perDay, fatesPerPhase, overrides, phaseCount }: PlannerData): SharedPlan {
  return { objectives, perDay, fatesPerPhase, overrides, phaseCount }
}

/** Nothing to lose: opening a shared plan needs no copy of this one. */
export function isBlankPlan(data: PlannerData): boolean {
  return data.objectives.length === 0 && data.perDay === 0 && data.fatesPerPhase === 0 && Object.keys(data.overrides).length === 0
}

// The player's own plan, set aside while a shared one is open, so that opening a link never loses it.
export const SET_ASIDE_KEY = 'wishplanner.planner.set-aside'
type AsideStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function loadSetAside(storage: AsideStorage | null = browserStorage()): SharedPlan | null {
  try {
    const text = storage?.getItem(SET_ASIDE_KEY)
    return text ? sharedPartOf(sanitizePlanner(JSON.parse(text))) : null
  } catch {
    return null
  }
}

/** `null` forgets the copy. */
export function saveSetAside(plan: SharedPlan | null, storage: AsideStorage | null = browserStorage()): void {
  try {
    if (plan) storage?.setItem(SET_ASIDE_KEY, JSON.stringify(plan))
    else storage?.removeItem(SET_ASIDE_KEY)
  } catch {
    // Quota or blocked storage: the copy then only lasts as long as the page.
  }
}

/** The address to send, built from the page's own address (without its query or fragment). */
export function shareUrl(pageAddress: string, code: string): string {
  return `${pageAddress.split(/[?#]/)[0]}#/planificateur?${PARAMETER}${code}`
}

/** The code carried by a "#/planificateur?plan=…" fragment, or null. */
export function planCodeFrom(hash: string): string | null {
  const [path, query = ''] = hash.replace(/^#/, '').split('?', 2)
  if (path !== '/planificateur') return null
  const part = query.split('&').find((p) => p.startsWith(PARAMETER))
  return part ? part.slice(PARAMETER.length) : null
}

export interface SharedLine {
  readonly phase: string
  readonly goal: string
}

/** One line per objective, in phase order then priority order: what a link holds, shown before sending or opening it. */
export function planLines(plan: Pick<PlannerData, 'objectives'>, featured: (slot: string) => { characters: readonly number[]; weapons: readonly number[] } | undefined): SharedLine[] {
  const order = (slot: string) => {
    const [version, half] = slot.split('-')
    const [major, minor] = version.split('.')
    return Number(major) * 1000 + Number(minor) * 10 + Number(half)
  }
  return [...plan.objectives]
    .sort((a, b) => order(a.slot) - order(b.slot))
    .map((o) => {
      const slot = featured(o.slot)
      const [version, half] = o.slot.split('-')
      const name = objectiveName(o, o.kind === 'character' ? slot?.characters : slot?.weapons)
      return {
        phase: `${version} · phase ${half}${slot ? '' : ' (passée)'}`,
        goal: `${name} ${levelLabel(o.kind, o.copies)}`,
      }
    })
}

/** The income carried by a plan, in words. */
export function incomeSummary(plan: Pick<PlannerData, 'perDay' | 'fatesPerPhase' | 'overrides'>): string {
  const typed = Object.keys(plan.overrides).length
  const parts = [`${plan.perDay} primogemmes par jour`, `${plan.fatesPerPhase} destins par phase`]
  if (typed > 0) parts.push(`${typed} phase${typed > 1 ? 's' : ''} réglée${typed > 1 ? 's' : ''} à la main`)
  return parts.join(', ')
}
