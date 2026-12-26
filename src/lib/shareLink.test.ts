import { describe, expect, it } from 'vitest'
import { defaultPlannerData, type PlannerData } from './plannerData'
import {
  MAX_CODE_LENGTH,
  SET_ASIDE_KEY,
  ShareError,
  decodePlan,
  encodePlan,
  incomeSummary,
  isBlankPlan,
  loadSetAside,
  planCodeFrom,
  planLines,
  saveSetAside,
  shareUrl,
  sharedPartOf,
  withSharedPlan,
} from './shareLink'

const SLOTS = ['7.3-1', '7.3-2', '7.4-1']

function own(): PlannerData {
  return {
    ...defaultPlannerData(),
    resources: { primogems: 12_345, genesis: 60, fates: 7 },
    character: { pity: 61, guaranteed: true, lost: 1 },
    weapon: { pity: 33, fatePoints: 1, guaranteed: true },
    perDay: 120,
    fatesPerPhase: 5,
    phaseCount: 8,
    overrides: { '7.3-2': { primogems: 4000 }, '7.4-1': { fates: 3 }, '1.0-1': { primogems: 999 } },
    objectives: [
      { id: 'a', kind: 'character', copies: 3, slot: '7.3-1', itemId: 10000046, name: '' },
      { id: 'b', kind: 'weapon', copies: 1, slot: '7.4-1', itemId: null, name: 'Une arme à venir <b>' },
      { id: 'old', kind: 'character', copies: 1, slot: '1.0-1', itemId: null, name: 'phase passée' },
    ],
  }
}

/** A code holding any JSON, to play the part of a hand-made or hostile link. */
async function codeOf(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value))
  const packed = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())
  return btoa(String.fromCharCode(...packed)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

describe('a plan shared as a link', () => {
  it('comes back with the same objectives and income, and nothing about the starting situation', async () => {
    const code = await encodePlan(own(), SLOTS)
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(code.length).toBeLessThan(400)
    const plan = await decodePlan(code)
    expect(plan.objectives.map(({ kind, copies, slot, itemId, name }) => ({ kind, copies, slot, itemId, name }))).toEqual([
      { kind: 'character', copies: 3, slot: '7.3-1', itemId: 10000046, name: '' },
      { kind: 'weapon', copies: 1, slot: '7.4-1', itemId: null, name: 'Une arme à venir <b>' },
    ])
    expect(plan.perDay).toBe(120)
    expect(plan.fatesPerPhase).toBe(5)
    expect(plan.phaseCount).toBe(8)
    // Past phases are neither shown to the sharer nor sent.
    expect(plan.overrides).toEqual({ '7.3-2': { primogems: 4000 }, '7.4-1': { fates: 3 } })
    expect(Object.keys(plan).sort()).toEqual(['fatesPerPhase', 'objectives', 'overrides', 'perDay', 'phaseCount'])
  })

  it('holds no reserve, pity or guarantee, whatever their values', async () => {
    const other: PlannerData = { ...own(), resources: { primogems: 1, genesis: 2, fates: 3 }, character: { pity: 5, guaranteed: false, lost: 0 }, weapon: { pity: 6, fatePoints: 0, guaranteed: false } }
    expect(await encodePlan(other, SLOTS)).toBe(await encodePlan(own(), SLOTS))
  })

  it('keeps the recipient’s own starting situation when the shared plan is opened', async () => {
    const mine: PlannerData = { ...defaultPlannerData(), resources: { primogems: 500, genesis: 0, fates: 1 }, character: { pity: 9, guaranteed: false, lost: 0 } }
    const opened = withSharedPlan(mine, await decodePlan(await encodePlan(own(), SLOTS)))
    expect(opened.resources).toEqual(mine.resources)
    expect(opened.character).toEqual(mine.character)
    expect(opened.weapon).toEqual(mine.weapon)
    expect(opened.objectives).toHaveLength(2)
    expect(opened.perDay).toBe(120)
  })

  it('fits in a short address even at the largest plan', async () => {
    const big: PlannerData = {
      ...own(),
      objectives: Array.from({ length: 16 }, (_, i) => ({ id: `o${i}`, kind: 'character' as const, copies: 7, slot: SLOTS[i % 3], itemId: null, name: `Nom inventé numéro ${i} très long` })),
    }
    const code = await encodePlan(big, SLOTS)
    expect(code.length).toBeLessThan(1500)
    expect((await decodePlan(code)).objectives).toHaveLength(16)
  })

  it('refuses a broken or oversized link with a readable message', async () => {
    const good = await encodePlan(own(), SLOTS)
    for (const bad of ['', 'abc', good.slice(0, good.length - 8), `${good}<script>`, 'A'.repeat(MAX_CODE_LENGTH + 1), await codeOf('not json'), await codeOf([1, 2])]) {
      await expect(decodePlan(bad)).rejects.toBeInstanceOf(ShareError)
    }
  })

  it('does not expand a tiny link into a huge text', async () => {
    const bomb = await codeOf(JSON.stringify({ v: 1, o: [], pad: 'x'.repeat(2_000_000) }))
    expect(bomb.length).toBeLessThan(MAX_CODE_LENGTH)
    await expect(decodePlan(bomb)).rejects.toBeInstanceOf(ShareError)
  })

  it('says when the link comes from a newer version', async () => {
    await expect(decodePlan(await codeOf({ v: 2, o: [] }))).rejects.toThrow('version plus récente')
  })

  it('cleans hostile contents like a damaged save', async () => {
    const code = await codeOf(
      '{"v":1,"d":1e99,"f":-4,"n":999,"i":{"__proto__":[1,2],"7.3-1":"x","zzz":[1,1]},' +
        '"o":[[0,99,"7.3-1",0,"' + 'n'.repeat(500) + '"],[7,1,"7.3-1",0],[1,2,"nope",0],"junk",[1,2,"7.3-2",-5]]}',
    )
    const plan = await decodePlan(code)
    expect(plan.objectives.map((o) => [o.kind, o.copies, o.slot, o.itemId, o.name.length])).toEqual([
      ['character', 7, '7.3-1', null, 30],
      ['weapon', 2, '7.3-2', null, 0],
    ])
    expect(plan.perDay).toBe(2000)
    expect(plan.fatesPerPhase).toBe(0)
    expect(plan.phaseCount).toBe(24)
    expect(plan.overrides).toEqual({})
    expect(({} as Record<string, unknown>).primogems).toBeUndefined()
  })

  it('refuses a link without any readable objective', async () => {
    await expect(decodePlan(await codeOf({ v: 1, o: [[9, 1, 'x', 0]] }))).rejects.toThrow('aucun objectif')
  })

  it('builds the address from the page address, and finds the code back', async () => {
    const url = shareUrl('https://example.github.io/WishPlanner/?x=1#/historique', 'Ab-_9')
    expect(url).toBe('https://example.github.io/WishPlanner/#/planificateur?plan=Ab-_9')
    expect(planCodeFrom(new URL(url).hash)).toBe('Ab-_9')
    expect(planCodeFrom('#/planificateur')).toBeNull()
    expect(planCodeFrom('#/?plan=abc')).toBeNull()
    expect(planCodeFrom('')).toBeNull()
  })

  it('sets the player’s own plan aside, and gets it back', () => {
    const kept = new Map<string, string>()
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    }
    expect(loadSetAside(storage)).toBeNull()
    saveSetAside(sharedPartOf(own()), storage)
    expect(kept.get(SET_ASIDE_KEY)).not.toContain('resources')
    expect(loadSetAside(storage)).toEqual(sharedPartOf(own()))
    saveSetAside(null, storage)
    expect(kept.size).toBe(0)
    kept.set(SET_ASIDE_KEY, '{broken')
    expect(loadSetAside(storage)).toBeNull()
    expect(isBlankPlan(defaultPlannerData())).toBe(true)
    expect(isBlankPlan({ ...defaultPlannerData(), perDay: 60 })).toBe(false)
  })

  it('lists what a link holds, in phase order', () => {
    const lines = planLines(own(), (slot) => (SLOTS.includes(slot) ? { characters: [], weapons: [] } : undefined))
    expect(lines.map((l) => l.phase)).toEqual(['1.0 · phase 1 (passée)', '7.3 · phase 1', '7.4 · phase 1'])
    expect(lines[1].goal).toMatch(/ C2$/)
    expect(lines[2].goal).toBe('Une arme à venir <b> R1')
    expect(incomeSummary(own())).toBe('120 primogemmes par jour, 5 destins par phase, 3 phases réglées à la main')
  })
})
