// The collection: reading a GOOD file, combining it with the wish history, and remembering it. All files are invented.
import { describe, expect, it } from 'vitest'
import { ImportError, emptyBanners, type BannerPulls, type Pull } from '../history/types'
import { createProfile, deserialize, serialize } from '../history/profiles'
import { parseHistoryText } from '../history/parse'
import { ITEMS, findItem } from '../data/items'
import { parseGoodText } from './good'
import { deserializeCollection, emptyCollection, historyCopies, reconcile, serializeCollection, type Collection } from './ownership'

const character = (name: string) => {
  const item = ITEMS.find((i) => i.kind === 'character' && i.nameEn === name)
  if (!item) throw new Error(`test data: no character ${name}`)
  return item
}
const weapon = (name: string) => {
  const item = ITEMS.find((i) => i.kind === 'weapon' && i.nameEn === name)
  if (!item) throw new Error(`test data: no weapon ${name}`)
  return item
}

const HU_TAO = character('Hu Tao')
const AYAKA = character('Kamisato Ayaka')
const ZHONGLI = character('Zhongli')
const HARP = weapon('Skyward Harp')
const SERPENT = weapon("Rainbow Serpent's Rain Bow")

function good(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: 'GOOD',
    source: 'Genshin Optimizer',
    version: 3,
    characters: [
      { key: 'HuTao', level: 90, constellation: 1, ascension: 6, talent: { auto: 9, skill: 9, burst: 9 } },
      { key: 'KamisatoAyaka', level: 80, constellation: 0, ascension: 6, talent: { auto: 1, skill: 1, burst: 1 } },
      { key: 'TravelerAnemo', level: 90, constellation: 6, ascension: 6, talent: { auto: 1, skill: 1, burst: 1 } },
      { key: 'SomeoneNewFromTheFuture', level: 1, constellation: 0, ascension: 0, talent: { auto: 1, skill: 1, burst: 1 } },
    ],
    weapons: [
      { key: 'SkywardHarp', level: 90, ascension: 6, refinement: 1, location: 'Venti', lock: true },
      { key: 'SkywardHarp', level: 1, ascension: 0, refinement: 2, location: '', lock: false },
      { key: 'RainbowSerpentsRainBow', level: 90, ascension: 6, refinement: 5, location: '', lock: true },
      { key: 'ASwordNobodyKnows', level: 1, ascension: 0, refinement: 1, location: '', lock: false },
    ],
    artifacts: [{ setKey: 'GladiatorsFinale', slotKey: 'flower', rarity: 5, level: 20, mainStatKey: 'hp', substats: [] }],
    ...extra,
  })
}

/** A history that holds the given 5★ items, one pull each. */
function banners(items: number[]): BannerPulls {
  const result = emptyBanners()
  const pulls: Pull[] = items.map((id, i) => ({ time: `2026-01-01 00:00:${String(i % 60).padStart(2, '0')}`, rarity: 5, item: String(id) }))
  result.character = pulls
  return result
}

describe('reading a GOOD file', () => {
  it('turns constellations and refinements into copies owned', () => {
    const roster = parseGoodText(good())
    expect(roster.characters[HU_TAO.id]).toBe(2) // C1
    expect(roster.characters[AYAKA.id]).toBe(1) // C0
  })

  it('adds up the copies of a weapon that appears several times, like merging them in the game', () => {
    const roster = parseGoodText(good())
    expect(roster.weapons[HARP.id]).toBe(3) // R1 + R2
    expect(roster.weapons[SERPENT.id]).toBe(5) // matched although the key spells it as one word
  })

  it('never goes beyond the highest level', () => {
    const roster = parseGoodText(
      JSON.stringify({
        format: 'GOOD',
        version: 3,
        characters: [{ key: 'HuTao', constellation: 99 }],
        weapons: [
          { key: 'SkywardHarp', refinement: 5 },
          { key: 'SkywardHarp', refinement: 5 },
        ],
      }),
    )
    expect(roster.characters[HU_TAO.id]).toBe(7)
    expect(roster.weapons[HARP.id]).toBe(5)
  })

  it('ignores the Traveler and reports what it cannot match', () => {
    const roster = parseGoodText(good())
    expect(Object.keys(roster.characters)).toHaveLength(2)
    expect(roster.unknownCharacters).toEqual(['SomeoneNewFromTheFuture'])
    expect(roster.unknownWeapons).toBe(1)
  })

  it('never keeps anything from the artifacts', () => {
    const roster = parseGoodText(good())
    expect(JSON.stringify(roster)).not.toMatch(/Gladiator|flower|substats/)
  })

  it('refuses files that are not a roster, saying what they are when it can', () => {
    expect(() => parseGoodText('not json')).toThrow(ImportError)
    expect(() => parseGoodText('[]')).toThrow(ImportError)
    expect(() => parseGoodText(JSON.stringify({ hello: 'world' }))).toThrow(/Format non reconnu/)
    expect(() => parseGoodText(JSON.stringify({ format: 'GOOD', version: 3 }))).toThrow(/ni personnages ni armes/)
    // a wish history dropped in the wrong box
    const uigf = JSON.stringify({ info: { version: 'v4.0' }, hk4e: [] })
    expect(() => parseGoodText(uigf)).toThrow(/historique de vœux/)
  })

  it('only reports key names for a file it does not understand', () => {
    try {
      parseGoodText(JSON.stringify({ secret: 'do-not-show-this-value', other: 1 }))
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(ImportError)
      expect((error as ImportError).details).toContain('secret')
      expect((error as ImportError).details).not.toContain('do-not-show')
    }
  })

  it('is sent to the right box when dropped in the history import', () => {
    expect(() => parseHistoryText(good())).toThrow(/Ma collection/)
  })

  it('matches a good share of the real GOOD keys of the game (names spelled without spaces)', () => {
    const keys = ['AratakiItto', 'KaedeharaKazuha', 'RaidenShogun', 'SangonomiyaKokomi', 'YaeMiko', 'KujouSara', 'Tartaglia', 'Wanderer', 'Neuvillette', 'Furina']
    const roster = parseGoodText(JSON.stringify({ format: 'GOOD', version: 3, characters: keys.map((key) => ({ key, constellation: 0 })) }))
    expect(roster.unknownCharacters).toEqual([])
    expect(Object.keys(roster.characters)).toHaveLength(keys.length)
  })
})

describe('combining the history and the GOOD file', () => {
  it('counts the copies of each 5★ in the history, in every banner', () => {
    const b = banners([HU_TAO.id, HU_TAO.id, AYAKA.id])
    b.chronicled = [{ time: '2026-02-01 00:00:00', rarity: 5, item: String(HU_TAO.id) }]
    b.weapon = [{ time: '2026-02-01 00:00:01', rarity: 5, item: String(HARP.id) }]
    const copies = historyCopies(b)
    expect(copies.get(HU_TAO.id)).toBe(3)
    expect(copies.get(AYAKA.id)).toBe(1)
    expect(copies.get(HARP.id)).toBe(1)
  })

  it('ignores 4★, 3★ and unrecognised items', () => {
    const b = emptyBanners()
    b.character = [
      { time: '2026-01-01 00:00:00', rarity: 4, item: String(HU_TAO.id) },
      { time: '2026-01-01 00:00:01', rarity: 3, item: '' },
      { time: '2026-01-01 00:00:02', rarity: 5, item: '~Somebody' },
    ]
    expect(historyCopies(b).size).toBe(0)
  })

  const owned = (b: BannerPulls, collection: Collection, id: number) => {
    const row = reconcile(b, collection).find((r) => r.item.id === id)
    if (!row) throw new Error('row missing')
    return row
  }
  const withGood = (text: string, overrides: Record<number, number> = {}): Collection => ({
    good: { ...parseGoodText(text), importedAt: 1 },
    overrides,
    reviewed: {},
  })

  it('uses the history alone when there is no GOOD file', () => {
    const row = owned(banners([HU_TAO.id, HU_TAO.id]), emptyCollection(), HU_TAO.id)
    expect(row).toMatchObject({ history: 2, good: null, copies: 2, source: 'history', differs: false })
  })

  it('does not take a character missing from the GOOD file for a character the player lacks', () => {
    // Zhongli has no artifacts in Genshin Optimizer, but he is in the history.
    const row = owned(banners([ZHONGLI.id]), withGood(good()), ZHONGLI.id)
    expect(row).toMatchObject({ history: 1, good: null, copies: 1, source: 'history', differs: false })
  })

  it('takes the higher of the two, because copies never disappear', () => {
    // History: Hu Tao three times (C2). The file says C1 (stale): the history wins.
    const stale = owned(banners([HU_TAO.id, HU_TAO.id, HU_TAO.id]), withGood(good()), HU_TAO.id)
    expect(stale).toMatchObject({ history: 3, good: 2, copies: 3, source: 'history', differs: true })
    // History: once. The file says C1 (a copy came from elsewhere, or from before the history): the file wins.
    const richer = owned(banners([HU_TAO.id]), withGood(good()), HU_TAO.id)
    expect(richer).toMatchObject({ history: 1, good: 2, copies: 2, source: 'good', differs: true })
  })

  it('says when both agree, and knows a character only the file has', () => {
    expect(owned(banners([AYAKA.id]), withGood(good()), AYAKA.id)).toMatchObject({ copies: 1, source: 'both', differs: false })
    expect(owned(emptyBanners(), withGood(good()), AYAKA.id)).toMatchObject({ history: 0, good: 1, copies: 1, source: 'good', differs: true })
  })

  it('lets the player correct an item, and the correction wins', () => {
    const row = owned(banners([HU_TAO.id]), withGood(good(), { [HU_TAO.id]: 4 }), HU_TAO.id)
    expect(row).toMatchObject({ suggested: 2, copies: 4, manual: 4, source: 'manual' })
    expect(owned(banners([HU_TAO.id]), { ...emptyCollection(), overrides: { [HU_TAO.id]: 0 } }, HU_TAO.id).copies).toBe(0)
  })

  it('lets the player settle a difference, until a source changes', () => {
    const history = banners([HU_TAO.id])
    const open = withGood(good()) // history 1 copy, file 2 copies
    expect(owned(history, open, HU_TAO.id)).toMatchObject({ differs: true, settled: false })
    // Settled with what the two sources say now: it stays settled, and the retained value is untouched.
    const settled: Collection = { ...open, reviewed: { [HU_TAO.id]: [1, 2] } }
    expect(owned(history, settled, HU_TAO.id)).toMatchObject({ differs: true, settled: true, copies: 2 })
    // A new history (two more Hu Tao: 3 copies against the file's 2) or a different file brings the difference back.
    expect(owned(banners([HU_TAO.id, HU_TAO.id, HU_TAO.id]), settled, HU_TAO.id)).toMatchObject({ differs: true, settled: false })
    expect(owned(history, { ...settled, reviewed: { [HU_TAO.id]: [1, 3] } }, HU_TAO.id).settled).toBe(false)
    // An item with no difference is never "settled": there is nothing to settle.
    expect(owned(banners([AYAKA.id]), { ...withGood(good()), reviewed: { [AYAKA.id]: [1, 1] } }, AYAKA.id)).toMatchObject({ differs: false, settled: false })
  })

  it('knows nothing about items it has no source for', () => {
    expect(owned(emptyBanners(), emptyCollection(), HU_TAO.id)).toMatchObject({ copies: 0, source: 'none' })
  })

  it('leaves the Traveler out', () => {
    const ids = reconcile(emptyBanners(), emptyCollection()).map((r) => r.item.id)
    expect(ids).not.toContain(10000005)
    expect(ids).not.toContain(10000007)
    expect(ids).toContain(HU_TAO.id)
  })
})

describe('remembering the collection', () => {
  it('round-trips through a profile', () => {
    const collection: Collection = {
      good: { ...parseGoodText(good()), importedAt: 1234 },
      overrides: { [HU_TAO.id]: 3 },
      reviewed: { [HU_TAO.id]: [1, 2], [HARP.id]: [0, 1] },
    }
    const profile = { ...createProfile('Test'), collection }
    const back = deserialize(serialize({ profiles: [profile], activeId: profile.id })).profiles[0].collection
    expect(back).toEqual(collection)
  })

  it('reads an old profile that has no collection', () => {
    const profile = createProfile('Old')
    const raw = JSON.parse(serialize({ profiles: [profile], activeId: profile.id }))
    delete raw.profiles[0].collection
    expect(deserialize(JSON.stringify(raw)).profiles[0].collection).toEqual(emptyCollection())
  })

  it('drops damaged or invented entries instead of trusting them', () => {
    const back = deserializeCollection({
      good: { at: 'yesterday', c: [[HU_TAO.id, 99], [123, 2], 'x', [HARP.id, 3]], w: [[HARP.id, 9], [HU_TAO.id, 1]], uc: [1, 'Someone'], uw: -5 },
      o: [[HU_TAO.id, -3], [HARP.id, 2], [4, 4], [10000005, 2]],
      r: [[HU_TAO.id, 1, 2], [HU_TAO.id + 0.5, 1, 2], [4, 1, 2], [10000005, 1, 1], [ZHONGLI.id, -1, 2], [AYAKA.id, 99, 1], [HARP.id, 'x', 1], [HARP.id, 1], 'junk'],
    })
    expect(back.good?.importedAt).toBe(0)
    expect(back.good?.characters).toEqual({ [HU_TAO.id]: 7 }) // capped; the weapon id and the unknown id are dropped
    expect(back.good?.weapons).toEqual({ [HARP.id]: 5 }) // capped; the character id is dropped
    expect(back.good?.unknownCharacters).toEqual(['Someone'])
    expect(back.good?.unknownWeapons).toBe(0)
    expect(back.overrides).toEqual({ [HU_TAO.id]: 0, [HARP.id]: 2 }) // the Traveler is not wishable
    expect(back.reviewed).toEqual({ [HU_TAO.id]: [1, 2] }) // unknown, fractional, out of range, Traveler and half-written entries are dropped
    expect(deserializeCollection('garbage')).toEqual(emptyCollection())
    expect(serializeCollection(emptyCollection())).toEqual({ good: null, o: [], r: [] })
  })

  it('knows every item it is given by the tests', () => {
    for (const id of [HU_TAO.id, AYAKA.id, ZHONGLI.id, HARP.id, SERPENT.id]) expect(findItem({ id })).toBeDefined()
  })
})
