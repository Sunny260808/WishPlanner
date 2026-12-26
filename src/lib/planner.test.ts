import { afterEach, describe, expect, it, vi } from 'vitest'
import { BANNER_PHASES, versionStart } from '../data/calendar'
import type { TimelineInput } from '../engine/montecarlo'
import {
  PLANNER_KEY,
  buildTimeline,
  defaultPlannerData,
  incomeInPulls,
  incomeOf,
  loadPlanner,
  objectiveName,
  resolvedItemId,
  sanitizePlanner,
  savePlanner,
  walletValue,
  type PlannerData,
  type PlannerObjective,
} from './plannerData'
import { PRECISE_RUNS, PlannerRunner, QUICK_RUNS, preciseRunsFor } from './plannerRunner'
import { DAY, formatCalendarDate, isCurrent, nextVersion, slotDays, upcomingSlots, versionPhases } from './timeline'

const NOW = Date.parse('2026-12-18T00:00:00+08:00')
const MINUTE = 60_000

function objective(patch: Partial<PlannerObjective> & Pick<PlannerObjective, 'slot'>): PlannerObjective {
  return { id: `id-${Math.random()}`, kind: 'character', copies: 1, itemId: null, name: '', ...patch }
}

describe('phases', () => {
  it('starts with the phase running now, read from the calendar', () => {
    const slots = upcomingSlots(NOW)
    expect(slots[0].id).toBe('7.3-1')
    expect(slots[0].estimated).toBe(false)
    expect(isCurrent(slots[0], NOW)).toBe(true)
    expect(slots[0].characters).toHaveLength(2) // two character banners per phase
    expect(slots[0].weapons).toHaveLength(2)
    expect(slots[1].id).toBe('7.3-2')
  })

  it('is in time order, without overlap and without a hole larger than the version-change maintenance', () => {
    const slots = upcomingSlots(NOW)
    expect(slots.length).toBeGreaterThan(30)
    expect(new Set(slots.map((s) => s.id)).size).toBe(slots.length)
    for (let i = 1; i < slots.length; i++) {
      const gap = slots[i].start - slots[i - 1].end
      expect(gap).toBeGreaterThan(0)
      expect(gap).toBeLessThanOrEqual(16 * 60 * MINUTE)
      expect(slots[i - 1].periodEnd).toBe(slots[i].start)
    }
  })

  it('estimates the future with the exact pattern of the recent versions', () => {
    for (const version of ['6.6', '6.7', '7.0', '7.1', '7.2']) {
      const start = versionStart(version)
      if (start === undefined) throw new Error(`calendar lacks ${version}`)
      const estimated = versionPhases(version, start)
      for (const phase of estimated) {
        const real = BANNER_PHASES.filter((b) => b.version === version && b.phase === phase.phase && b.type !== 500)
        expect(real.length).toBeGreaterThan(0)
        expect(Math.abs(real[0].start - phase.start)).toBeLessThanOrEqual(MINUTE)
        expect(Math.abs(real[0].end - phase.end)).toBeLessThanOrEqual(MINUTE)
      }
    }
  })

  it('numbers estimated versions', () => {
    expect(nextVersion('7.3')).toBe('7.4')
    expect(nextVersion('7.8')).toBe('8.0')
  })

  it('counts the days of income left in the current phase and the full length of a later one', () => {
    const [current, next, later] = upcomingSlots(NOW)
    // From 18 Dec 00:00 to the next phase's start, 5 Jan 18:00 (calendar clock): 18 days and 18 hours.
    expect(slotDays(current, NOW)).toBeCloseTo(18.75, 6)
    expect(slotDays(next, NOW)).toBeCloseTo((next.periodEnd - next.start) / DAY, 9)
    expect(slotDays(later, NOW)).toBeGreaterThan(20)
    expect(slotDays(current, current.periodEnd + DAY)).toBe(0)
  })

  it('writes dates on the calendar clock', () => {
    expect(formatCalendarDate(Date.parse('2026-12-16T06:00:00+08:00'))).toBe('16 déc.')
    expect(formatCalendarDate(Date.parse('2027-01-05T17:59:00+08:00'))).toBe('5 janv.')
  })
})

describe('simulation stages', () => {
  it('sizes the longer stage from the speed of the quick one, and skips it when it would barely help', () => {
    expect(preciseRunsFor(50)).toBe(PRECISE_RUNS) // a small plan gets the full precision
    expect(preciseRunsFor(1115)).toBe(35_000) // a very heavy plan gets what fits in about two seconds
    expect(preciseRunsFor(1500)).toBe(0) // not worth running again
    expect(preciseRunsFor(0)).toBe(PRECISE_RUNS)
    expect(PRECISE_RUNS).toBeGreaterThan(QUICK_RUNS)
  })
})

describe('simulation runner (no worker here: it falls back on the page itself)', () => {
  const input = (wishes: number): TimelineInput => ({
    wallet: wishes * 160,
    slots: [{ income: 0, objectives: [{ id: 'o', kind: 'character', copies: 1 }] }],
    character: { pity: 0, guaranteed: false, lost: 0 },
    weapon: { pity: 0, fatePoints: 0, guaranteed: false },
  })
  const listener = (log: { all: number; final: boolean }[], errors: string[] = []) => ({
    onResult: (result: { all: number }, final: boolean) => log.push({ all: result.all, final }),
    onError: (message: string) => errors.push(message),
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('answers only the latest request: an older one that is still waiting is dropped', () => {
    vi.useFakeTimers()
    const runner = new PlannerRunner()
    const log: { all: number; final: boolean }[] = []
    runner.run(input(10), listener(log)) // would give a very low chance
    runner.run(input(400), listener(log)) // the one that must be shown
    vi.advanceTimersByTime(2_000)
    expect(log).toHaveLength(1)
    expect(log[0].final).toBe(true)
    expect(log[0].all).toBeGreaterThan(0.99)
  })

  it('shows nothing after a cancel, and still works afterwards', () => {
    vi.useFakeTimers()
    const runner = new PlannerRunner()
    const log: { all: number; final: boolean }[] = []
    runner.run(input(400), listener(log))
    runner.cancel()
    vi.advanceTimersByTime(2_000)
    expect(log).toEqual([])
    runner.run(input(400), listener(log))
    vi.advanceTimersByTime(2_000)
    expect(log).toHaveLength(1)
  })

  it('does not let a request that was replaced while computing report its result', () => {
    vi.useFakeTimers()
    const runner = new PlannerRunner()
    const log: { all: number; final: boolean }[] = []
    runner.run(input(10), listener(log))
    vi.advanceTimersByTime(150) // past the typing pause: the first computation is now scheduled but has not run
    runner.run(input(400), listener(log)) // replaces it
    vi.advanceTimersByTime(2_000)
    expect(log).toHaveLength(1)
    expect(log[0].all).toBeGreaterThan(0.99)
  })

  it('says what went wrong instead of staying on "calcul en cours"', () => {
    vi.useFakeTimers()
    const runner = new PlannerRunner()
    const log: { all: number; final: boolean }[] = []
    const errors: string[] = []
    runner.run({ ...input(10), wallet: -5 }, listener(log, errors))
    vi.advanceTimersByTime(2_000)
    expect(log).toEqual([])
    expect(errors).toHaveLength(1)
  })
})

describe('saved plan', () => {
  const data = (): PlannerData => ({
    ...defaultPlannerData(),
    resources: { primogems: 3200, genesis: 800, fates: 12 },
    perDay: 100,
    fatesPerPhase: 6,
    overrides: { '7.3-2': { fates: 10 } },
    objectives: [objective({ slot: '7.3-1', id: 'a' }), objective({ slot: '7.3-2', id: 'b', kind: 'weapon', copies: 2 })],
  })

  it('round-trips through storage', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    savePlanner(data(), storage)
    expect(store.has(PLANNER_KEY)).toBe(true)
    expect(loadPlanner(storage)).toEqual(data())
  })

  it('never breaks on garbage and falls back to defaults', () => {
    for (const raw of [null, undefined, 12, 'x', [], { objectives: 'no', overrides: 7, resources: [] }]) {
      expect(sanitizePlanner(raw)).toEqual(defaultPlannerData())
    }
    const broken = { getItem: () => '{not json', setItem: () => undefined }
    expect(loadPlanner(broken)).toEqual(defaultPlannerData())
    expect(loadPlanner(null)).toEqual(defaultPlannerData())
  })

  it('clamps numbers and drops invalid entries', () => {
    const clean = sanitizePlanner({
      resources: { primogems: -5, genesis: 1e12, fates: 3.6 },
      character: { pity: 500, guaranteed: true, lost: 0 },
      perDay: 99999,
      fatesPerPhase: -2,
      phaseCount: 1000,
      overrides: { '7.3-1': { primogems: 1e12, fates: -4 }, bad: { primogems: 1 }, '7.3-2': {}, '7.4-1': { fates: 'x' } },
      objectives: [
        { id: 'ok', kind: 'weapon', copies: 99, slot: '7.4-1', itemId: 15517, name: 'x'.repeat(100) },
        { kind: 'spaceship', slot: '7.4-1' },
        { kind: 'character', slot: 'not-a-slot' },
        { kind: 'character', slot: '7.4-2', itemId: -3 },
        'junk',
      ],
    })
    expect(clean.resources).toEqual({ primogems: 0, genesis: 10_000_000, fates: 4 })
    expect(clean.character.pity).toBe(89)
    expect(clean.character.lost).toBe(1) // a guarantee implies a lost 50/50
    expect(clean.perDay).toBe(2000)
    expect(clean.fatesPerPhase).toBe(0)
    expect(clean.phaseCount).toBe(24)
    expect(clean.overrides).toEqual({ '7.3-1': { primogems: 10_000_000, fates: 0 } })
    expect(clean.objectives).toHaveLength(2)
    expect(clean.objectives[0]).toMatchObject({ id: 'ok', kind: 'weapon', copies: 5, itemId: 15517 })
    expect(clean.objectives[0].name).toHaveLength(30)
    expect(clean.objectives[1].itemId).toBeNull()
  })

  it('income follows the daily default until a part is typed by hand', () => {
    const slots = upcomingSlots(NOW)
    const current = incomeOf(data(), slots[0], NOW)
    expect(current.primogems).toBe(Math.round(100 * 18.75))
    expect(current.customPrimogems).toBe(false)
    // The fates are a share of a phase's worth, so the current phase only gets what is left of it.
    expect(current.fates).toBeGreaterThan(0)
    expect(current.fates).toBeLessThanOrEqual(6)

    const edited = incomeOf(data(), slots[1], NOW)
    expect(edited.fates).toBe(10)
    expect(edited.customFates).toBe(true)
    expect(edited.customPrimogems).toBe(false)
    expect(edited.primogems).toBeGreaterThan(2000)
  })

  it('values the wallet and the income in wishes', () => {
    expect(walletValue({ primogems: 3200, genesis: 800, fates: 12 })).toBe(3200 + 800 + 12 * 160)
    expect(incomeInPulls({ primogems: 1900, fates: 3 })).toBe(11 + 3)
  })

  it('builds the engine timeline and sets aside objectives on unknown phases', () => {
    const slots = upcomingSlots(NOW).slice(0, 3)
    const base = data()
    const stray = objective({ slot: '1.0-1', id: 'stray' })
    const second = objective({ slot: '7.3-2', id: 'c', kind: 'character' })
    const { input, orphans } = buildTimeline({ ...base, objectives: [...base.objectives, stray, second] }, slots, NOW)
    expect(orphans.map((o) => o.id)).toEqual(['stray'])
    expect(input.wallet).toBe(3200 + 800 + 12 * 160)
    expect(input.slots).toHaveLength(3)
    expect(input.slots[0].objectives.map((o) => o.id)).toEqual(['a'])
    // Priority inside a phase is the order of the saved list.
    expect(input.slots[1].objectives.map((o) => o.id)).toEqual(['b', 'c'])
    expect(input.slots[2].objectives).toEqual([])
    // Income is primogems plus 160 per fate.
    const income = incomeOf(base, slots[1], NOW)
    expect(input.slots[1].income).toBe(income.primogems + 160 * income.fates)
  })

  describe('with a collection', () => {
    const slots = upcomingSlots(NOW).slice(0, 3)
    const HERO = 10000149
    const plan = (...objectives: ReturnType<typeof objective>[]) => buildTimeline({ ...data(), objectives }, slots, NOW, (_kind, id) => (id === HERO ? 3 : 0))

    it('takes what is owned off the level wanted', () => {
      // Owning C2 (3 copies): C3 (4 copies) means one more copy.
      const { input, needs } = plan(objective({ slot: '7.3-1', id: 'x', itemId: HERO, copies: 4 }))
      expect(needs.get('x')).toEqual({ have: 3, need: 1, by: 'collection' })
      // The engine counts the copies from the collection (3 owned, 4 wanted = 1 to get) and knows which item it is.
      expect(input.slots[0].objectives).toEqual([{ id: 'x', kind: 'character', copies: 1, item: String(HERO) }])
    })

    it('leaves out an objective that is already reached, but still reports it', () => {
      const { input, needs } = plan(objective({ slot: '7.3-1', id: 'x', itemId: HERO, copies: 3 }), objective({ slot: '7.3-1', id: 'y', copies: 1 }))
      expect(needs.get('x')).toEqual({ have: 3, need: 0, by: 'collection' })
      expect(input.slots[0].objectives.map((o) => o.id)).toEqual(['y'])
    })

    it('does not use the collection for an objective without a picked item', () => {
      const { needs } = plan(objective({ slot: '7.3-1', id: 'x', itemId: null, copies: 2 }))
      expect(needs.get('x')).toEqual({ have: 0, need: 2, by: null })
    })

    it('counts a later objective on the same item from where an earlier one leaves off', () => {
      // Nothing owned: C0 now, then C2 on a later phase = 1 copy now, 2 more later.
      // (For the screen, "2 more" assumes the first objective succeeded; the engine is told the total, 3, on the same item,
      // so that a copy the first objective missed is still to get: see montecarlo.test.ts.)
      const other = 10000002
      const { input, needs } = plan(
        objective({ slot: '7.3-1', id: 'a', itemId: other, copies: 1 }),
        objective({ slot: '7.3-2', id: 'b', itemId: other, copies: 3 }),
        objective({ slot: '7.3-2', id: 'c', itemId: other, copies: 2 }),
      )
      expect(needs.get('a')).toEqual({ have: 0, need: 1, by: null })
      expect(needs.get('b')).toEqual({ have: 1, need: 2, by: 'plan' })
      expect(needs.get('c')).toEqual({ have: 3, need: 0, by: 'plan' }) // already covered by the objective before it
      expect(input.slots[0].objectives).toEqual([{ id: 'a', kind: 'character', copies: 1, item: String(other) }])
      expect(input.slots[1].objectives).toEqual([{ id: 'b', kind: 'character', copies: 3, item: String(other) }])
    })

    it('shares copies only between objectives on the same known item', () => {
      const { input } = plan(
        objective({ slot: '7.3-1', id: 'a', itemId: 10000002, copies: 1 }),
        objective({ slot: '7.3-1', id: 'b', itemId: null, name: '', copies: 2 }),
        objective({ slot: '7.3-2', id: 'c', itemId: null, name: '', copies: 1 }),
      )
      // Two objectives with no known item stand alone: they must not be mixed up with each other.
      expect(input.slots[0].objectives[1]).toEqual({ id: 'b', kind: 'character', copies: 2 })
      expect(input.slots[1].objectives[0]).toEqual({ id: 'c', kind: 'character', copies: 1 })
    })

    it('knows an item from its full name typed on a phase that is not announced yet', () => {
      const { needs } = plan(objective({ slot: '7.3-1', id: 'x', itemId: null, name: 'Hu Tao', copies: 4 }))
      // (the lookup above owns 3 copies of HERO only; Hu Tao is another id, so nothing is owned of him)
      expect(needs.get('x')).toEqual({ have: 0, need: 4, by: null })
      expect(resolvedItemId({ kind: 'character', itemId: null, name: '  hu tao ' })).toBe(10000046)
      expect(resolvedItemId({ kind: 'character', itemId: null, name: 'Hu' })).toBeNull() // a first name is not enough
      expect(resolvedItemId({ kind: 'weapon', itemId: null, name: 'Hu Tao' })).toBeNull() // wrong kind
      expect(resolvedItemId({ kind: 'character', itemId: 5, name: 'Hu Tao' })).toBe(5) // a picked item wins
      expect(resolvedItemId({ kind: 'character', itemId: null, name: '' })).toBeNull()
    })

    it('does not change a plan when nothing is owned', () => {
      const withoutCollection = buildTimeline({ ...data(), objectives: [objective({ slot: '7.3-1', id: 'x', itemId: HERO, copies: 2 })] }, slots, NOW)
      expect(withoutCollection.needs.get('x')).toEqual({ have: 0, need: 2, by: null })
    })
  })

  it('names objectives from the picked item, the typed name, or a generic label', () => {
    expect(objectiveName(objective({ slot: '7.3-1' }))).toBe('Personnage à venir')
    expect(objectiveName(objective({ slot: '7.3-1', kind: 'weapon' }))).toBe('Arme à venir')
    expect(objectiveName(objective({ slot: '7.3-1', name: '  Inconnue  ' }))).toBe('Inconnue')
    // An id the names table does not know yet (a very recent release): never show a raw number.
    expect(objectiveName(objective({ slot: '7.3-1', itemId: 999_999_999 }), [111, 999_999_999])).toBe('Nouveau personnage 2')
    expect(objectiveName(objective({ slot: '7.3-1', kind: 'weapon', itemId: 999_999_999 }), [999_999_999])).toBe('Nouvelle arme')
  })
})
