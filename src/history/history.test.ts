// Tests of the history feature. Every file here is synthetic: invented pulls and a made-up account identifier, which the
// parsers must never let through.
import { describe, expect, it } from 'vitest'
import { BANNER_PHASES, CAPTURING_RADIANCE_START, type BannerPhase } from '../data/calendar'
import { findItem, itemLabel } from '../data/items'
import { analyzeCharacter, analyzeHistory, analyzeWeapon } from './analysis'
import { decodeBanner, encodeBanner } from './codec'
import { normalizeTime } from './common'
import { LUCK_WORDS, luckOf, luckPercentile, luckVerdict, sumLaw, waitingLaw } from './luck'
import { mergeBanners, mergePulls } from './merge'
import { parseHistoryText } from './parse'
import { prefillFrom } from './prefill'
import { createProfile, deserialize, serialize, type HistoryData } from './profiles'
import { ImportError, emptyBanners, type Pull } from './types'
import { CHARACTER_5STAR, WEAPON_5STAR, meanPullsPer5Star } from '../engine/rates'

const FAKE_UID = '999000111'
const JEAN = 10000003 // permanent 5★ character
const AMOS = 15502 // permanent 5★ weapon

/** Banner dates are UTC+8 instants; pull times are written as that clock reading. */
const clock = (ms: number) => new Date(ms + 8 * 3_600_000).toISOString().slice(0, 19).replace('T', ' ')
const HOUR = 3_600_000

const phases301 = BANNER_PHASES.filter((p) => p.type === 301)
const phases302 = BANNER_PHASES.filter((p) => p.type === 302)
const modernCharacterPhases = phases301.filter((p) => p.start >= CAPTURING_RADIANCE_START && p.up5.length === 1)
const oldCharacterPhase = phases301.find((p) => p.end < CAPTURING_RADIANCE_START - 400 * 24 * HOUR) as BannerPhase

const pull = (time: string, rarity: 0 | 3 | 4 | 5, item = ''): Pull => ({ time, rarity, item })
/** `count` 3★ pulls then one 5★ (so the 5★ has pity count + 1). */
function run(time: string, count: number, five: number | null): Pull[] {
  const out = Array.from({ length: count }, () => pull(time, 3))
  if (five !== null) out.push(pull(time, 5, String(five)))
  return out
}

describe('item table', () => {
  it('finds items by id, by slug and by name in either language', () => {
    expect(findItem({ id: 10000002 })?.nameEn).toBe('Kamisato Ayaka')
    expect(findItem({ id: 'kamisato_ayaka' })?.id).toBe(10000002)
    expect(findItem({ name: 'Éclair des impasses' })?.id).toBe(11410)
    expect(findItem({ name: "Amos' Bow", kind: 'weapon' })?.id).toBe(AMOS)
    expect(findItem({ id: 'no_such_item' })).toBeUndefined()
    expect(itemLabel('10000003')).toBe('Jean')
    expect(itemLabel('~Mystery')).toBe('Mystery')
  })
})

describe('time reading', () => {
  it('normalises the usual spellings', () => {
    expect(normalizeTime('2024-03-05 18:04:09')).toBe('2024-03-05 18:04:09')
    expect(normalizeTime('2024-03-05T18:04:09.123Z')).toBe('2024-03-05 18:04:09')
    expect(normalizeTime(1_709_661_849)).toBe('2024-03-06 02:04:09') // 18:04:09 UTC, written on the UTC+8 calendar clock
    expect(normalizeTime('yesterday')).toBeNull()
    expect(normalizeTime(undefined)).toBeNull()
  })
})

describe('UIGF import', () => {
  const entry = (id: string, type: string, itemId: string, time: string, rank: string) => ({
    uigf_gacha_type: type,
    gacha_type: type === '301' ? '400' : type,
    item_id: itemId,
    time,
    id,
    rank_type: rank,
    name: 'whatever',
  })

  it('reads v4 files, merges 301 and 400, orders by pull id and never keeps the uid', () => {
    const file = {
      info: { export_app: 'test', version: 'v4.0' },
      hk4e: [
        {
          uid: FAKE_UID,
          timezone: 8,
          list: [
            entry('1700000000000000003', '301', String(JEAN), '2024-03-05 10:00:00', '5'),
            entry('1700000000000000001', '301', '10000002', '2024-03-05 10:00:00', '4'),
            entry('1700000000000000002', '301', '10000002', '2024-03-05 10:00:00', '3'),
            entry('1700000000000000009', '302', String(AMOS), '2024-03-06 10:00:00', '5'),
            entry('1700000000000000010', '999', '1', '2024-03-06 10:00:00', '3'),
          ],
        },
        { uid: '777888999', timezone: 1, list: [entry('1', '200', '11301', '2023-01-01 00:00:00', '3')] },
      ],
    }
    const parsed = parseHistoryText(JSON.stringify(file))
    expect(parsed.format).toBe('uigf')
    expect(parsed.accounts.map((a) => a.label)).toEqual(['Compte 1', 'Compte 2'])
    const [first] = parsed.accounts
    expect(first.banners.character.map((p) => p.rarity)).toEqual([4, 3, 5]) // by pull id, not file order
    expect(first.banners.weapon[0]).toEqual({ time: '2024-03-06 10:00:00', rarity: 5, item: String(AMOS) })
    expect(parsed.warnings.join(' ')).toMatch(/1 vœux d’un type de bannière inconnu/)
    expect(JSON.stringify(parsed)).not.toContain(FAKE_UID)
    expect(JSON.stringify(parsed)).not.toContain('777888999')
  })

  it('reads the older single-account layout', () => {
    const file = { info: { uid: FAKE_UID, lang: 'fr-fr' }, list: [entry('5', '200', String(JEAN), '2022-02-02 02:02:02', '5')] }
    const parsed = parseHistoryText(JSON.stringify(file))
    expect(parsed.accounts).toHaveLength(1)
    expect(parsed.accounts[0].label).toBe('Compte')
    expect(parsed.accounts[0].banners.standard).toHaveLength(1)
    expect(JSON.stringify(parsed)).not.toContain(FAKE_UID)
  })

  it('keeps 4★/5★ it cannot name and counts them as unrecognised', () => {
    const file = { info: {}, list: [{ gacha_type: '301', item_id: '10099999', time: '2030-01-01 00:00:00', id: '1', rank_type: '5', name: 'Futur' }] }
    const parsed = parseHistoryText(JSON.stringify(file))
    expect(parsed.accounts[0].banners.character[0]).toEqual({ time: '2030-01-01 00:00:00', rarity: 5, item: '~Futur' })
    expect(parsed.accounts[0].unknown).toEqual({ Futur: 1 })
  })
})

describe('paimon.moe import', () => {
  const counter = (pulls: object[], extra: object = {}) => ({ total: pulls.length, legendary: 3, rare: 1, pulls, ...extra })
  const p = (id: string, type: string, time: string, code = '301') => ({ type, code, id, time, pity: 1 })

  it('reads wish counters, looks up rarity from the item and ignores the uid keys', () => {
    const file = {
      'wish-uid': FAKE_UID,
      locale: 'fr',
      'wish-counter-character-event': counter(
        [p('jean', 'character', '2024-03-05 10:00:00'), p('kamisato_ayaka', 'character', '2024-03-05 10:00:01', '400'), p('xinyan', 'character', '2024-03-05 10:00:02')],
        { guaranteed: { legendary: true, rare: false } },
      ),
      'wish-counter-weapon-event': counter([p('amos_bow', 'weapon', '2024-03-06 10:00:00', '302'), p('cool_steel', 'weapon', '2024-03-06 10:00:01', '302')]),
      'wish-counter-setting': { firstTime: false },
    }
    const parsed = parseHistoryText(JSON.stringify(file))
    expect(parsed.format).toBe('paimon-moe')
    const account = parsed.accounts[0]
    expect(account.label).toBe('Compte principal')
    expect(account.banners.character.map((x) => x.rarity)).toEqual([5, 5, 4])
    expect(account.banners.character[0].item).toBe(String(JEAN))
    expect(account.banners.weapon.map((x) => x.rarity)).toEqual([5, 3])
    expect(account.reportedPity.character).toBe(3)
    expect(account.reportedGuaranteed).toBe(true)
    expect(JSON.stringify(parsed)).not.toContain(FAKE_UID)
  })

  it('separates accounts by their key prefix', () => {
    const file = {
      accounts: 'Main,Alt',
      'Main-wish-uid': FAKE_UID,
      'Main-wish-counter-standard': counter([p('jean', 'character', '2022-01-01 00:00:00', '200')]),
      'Alt-wish-counter-standard': counter([p('diluc', 'character', '2022-01-02 00:00:00', '200')]),
    }
    const parsed = parseHistoryText(JSON.stringify(file))
    expect(parsed.accounts.map((a) => a.label).sort()).toEqual(['Alt', 'Main'])
    expect(JSON.stringify(parsed)).not.toContain(FAKE_UID)
  })

  it('gives a pull with no readable date the previous pull’s date', () => {
    const file = { 'wish-counter-standard': counter([p('jean', 'character', '2022-01-01 00:00:00', '200'), p('diluc', 'character', 'garbage', '200')]) }
    const parsed = parseHistoryText(JSON.stringify(file))
    expect(parsed.accounts[0].banners.standard.map((x) => x.time)).toEqual(['2022-01-01 00:00:00', '2022-01-01 00:00:00'])
    expect(parsed.warnings.join(' ')).toMatch(/sans date lisible/)
  })
})

describe('unreadable files', () => {
  it('rejects non-JSON text and unknown layouts, reporting only key names', () => {
    expect(() => parseHistoryText('not json')).toThrow(ImportError)
    try {
      parseHistoryText(JSON.stringify({ secret: 'do-not-echo-me', other: 1 }))
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(ImportError)
      const { message, details } = error as ImportError
      expect(details).toBe('Clés trouvées : secret, other')
      expect(message + (details ?? '')).not.toContain('do-not-echo-me')
    }
  })

  it('rejects a UIGF file without any pull', () => {
    expect(() => parseHistoryText(JSON.stringify({ info: {}, hk4e: [{ uid: FAKE_UID, list: [] }] }))).toThrow(ImportError)
  })
})

describe('merging histories', () => {
  const a = [pull('2024-01-01 10:00:00', 3), pull('2024-01-01 10:00:00', 4, '10000002'), pull('2024-01-02 10:00:00', 3)]

  it('is idempotent: importing the same pulls again adds nothing', () => {
    const result = mergePulls(a, a)
    expect(result.added).toBe(0)
    expect(result.pulls).toEqual(a)
  })

  it('adds only what is new, keeping time order and the order inside a second', () => {
    const b = [pull('2023-12-31 10:00:00', 3), pull('2024-01-01 10:00:00', 4, '10000002'), pull('2024-01-03 10:00:00', 5, String(JEAN))]
    const result = mergePulls(a, b)
    expect(result.added).toBe(2)
    expect(result.pulls.map((x) => x.time)).toEqual([
      '2023-12-31 10:00:00',
      '2024-01-01 10:00:00',
      '2024-01-01 10:00:00',
      '2024-01-02 10:00:00',
      '2024-01-03 10:00:00',
    ])
    expect(result.pulls[1].rarity).toBe(3) // the existing order inside the second is kept
  })

  it('counts two identical pulls in one second as two, not one', () => {
    const twice = [pull('2024-05-05 05:05:05', 3), pull('2024-05-05 05:05:05', 3)]
    expect(mergePulls(twice, twice).added).toBe(0)
    expect(mergePulls(twice.slice(0, 1), twice).added).toBe(1)
  })

  it('merges every banner and reports known pulls', () => {
    const existing = emptyBanners()
    existing.character = a.slice()
    const incoming = emptyBanners()
    incoming.character = a.slice(0, 2)
    incoming.weapon = [pull('2024-02-02 02:02:02', 3)]
    const result = mergeBanners(existing, incoming)
    expect(result.added).toBe(1)
    expect(result.known).toBe(2)
  })
})

describe('compact storage', () => {
  it('round-trips pulls and drops what is malformed', () => {
    const pulls = [pull('2024-01-01 10:00:00', 3), pull('2024-01-01 10:00:05', 4, '10000002'), pull('2024-02-01 00:00:00', 5, '~Futur')]
    expect(decodeBanner(encodeBanner(pulls))).toEqual(pulls)
    expect(decodeBanner(null)).toEqual([])
    expect(decodeBanner({ t: 'x', p: [] })).toEqual([])
    expect(decodeBanner({ t: 0, p: [[0, 9], 'bad', [1, 3]] })).toHaveLength(1)
  })

  it('resolves an item that was unknown at import time but is known now', () => {
    const decoded = decodeBanner({ t: 1_700_000_000, p: [[0, 0, '~Jean']] })
    expect(decoded[0]).toMatchObject({ rarity: 5, item: String(JEAN) })
  })

  it('keeps profiles across a save and load, and survives garbage', () => {
    const profile = createProfile('  Mon   compte  principal ')
    const data: HistoryData = { profiles: [{ ...profile, banners: { ...emptyBanners(), character: [pull('2024-01-01 10:00:00', 3)] } }], activeId: profile.id }
    const back = deserialize(serialize(data))
    expect(back.profiles[0].name).toBe('Mon compte principal')
    expect(back.profiles[0].banners.character).toHaveLength(1)
    expect(back.activeId).toBe(profile.id)
    expect(deserialize('{"profiles": 5}')).toEqual({ profiles: [], activeId: null })
    expect(deserialize('][')).toEqual({ profiles: [], activeId: null })
    expect(deserialize(null)).toEqual({ profiles: [], activeId: null })
  })
})

describe('character banner reading', () => {
  it('has the calendar data these tests rely on', () => {
    expect(modernCharacterPhases.length).toBeGreaterThan(3)
    expect(oldCharacterPhase).toBeDefined()
  })

  it('counts pity, classifies 5★ and replays the guarantee', () => {
    const phase = modernCharacterPhases[1]
    const t = clock(phase.start + 24 * HOUR)
    const pulls = [
      ...run(t, 9, JEAN), // 10th pull: a permanent 5★ → lost the 50/50
      ...run(t, 19, phase.up5[0]), // 20th pull: guaranteed featured
      ...run(t, 14, phase.up5[0]), // 15th pull: 50/50 won
      ...run(t, 4, null), // 4 pulls since
    ]
    const result = analyzeCharacter(pulls)
    expect(result.fiveStars.map((f) => [f.pity, f.status])).toEqual([
      [10, 'lost'],
      [20, 'guaranteed'],
      [15, 'won'],
    ])
    expect(result.currentPity).toBe(4)
    expect(result.pityIsExact).toBe(true)
    expect(result.state).toEqual({ guaranteed: false, lost: 0 })
  })

  it('knows the next 5★ is guaranteed after a loss, and counts Capturing Radiance only from its launch', () => {
    const modern = modernCharacterPhases[0]
    const lostNow = analyzeCharacter(run(clock(modern.start + 24 * HOUR), 30, JEAN))
    expect(lostNow.state).toEqual({ guaranteed: true, lost: 1 })
    expect(lostNow.fiveStars[0].winChance).toBeCloseTo(0.5)

    const twice = analyzeCharacter([
      ...run(clock(modern.start + 24 * HOUR), 30, JEAN),
      ...run(clock(modern.start + 25 * HOUR), 30, modern.up5[0]), // guaranteed
      ...run(clock(modern.start + 26 * HOUR), 30, JEAN), // lost again
    ])
    expect(twice.state).toEqual({ guaranteed: true, lost: 2 })
    expect(twice.fiveStars[2].winChance).toBeCloseTo(0.5) // second toss: lost counter was 1 → still 50 %

    const before = analyzeCharacter(run(clock(oldCharacterPhase.start + 24 * HOUR), 30, JEAN))
    expect(before.fiveStars[0].winChance).toBeCloseTo(0.5)
    expect(before.state.guaranteed).toBe(true)
  })

  it('falls back on the permanent list when the calendar has no banner for the date', () => {
    const lateTime = clock(Date.UTC(2040, 0, 1))
    const lost = analyzeCharacter(run(lateTime, 5, JEAN))
    const won = analyzeCharacter(run(lateTime, 5, 10000002))
    expect(lost.fiveStars[0]).toMatchObject({ status: 'lost', guessed: true })
    expect(won.fiveStars[0]).toMatchObject({ status: 'won', guessed: true })
  })

  it('says the pity is a minimum when no 5★ is in the history', () => {
    const result = analyzeCharacter(run('2025-01-01 10:00:00', 25, null))
    expect(result.currentPity).toBe(25)
    expect(result.pityIsExact).toBe(false)
  })

  it('does not trust the pity when unidentified pulls follow the last 5★', () => {
    const result = analyzeCharacter([pull('2025-01-01 10:00:00', 5, String(JEAN)), pull('2025-01-01 10:00:01', 0, '~?')])
    expect(result.pityIsExact).toBe(false)
    expect(result.unrecognised).toBe(1)
  })
})

describe('weapon banner reading', () => {
  const current = phases302[phases302.length - 1]
  const previous = phases302[phases302.length - 2]
  const now = current.start + 24 * HOUR
  const inCurrent = clock(current.start + 6 * HOUR)
  const inPrevious = clock(previous.start + 6 * HOUR)

  it('starts every banner with no fate point', () => {
    const result = analyzeWeapon(run(inPrevious, 40, current.up5[0]), now)
    expect(result.state).toEqual({ fatePoints: 0, fateIsCertain: true, fateIsStale: false })
    expect(result.currentPity).toBe(0)
  })

  it('gives a fate point after a permanent weapon and clears it with the next featured one', () => {
    const afterStandard = analyzeWeapon([...run(inCurrent, 50, AMOS)], now)
    expect(afterStandard.fiveStars[0].status).toBe('standard')
    expect(afterStandard.state).toEqual({ fatePoints: 1, fateIsCertain: true, fateIsStale: false })

    const thenFeatured = analyzeWeapon([...run(inCurrent, 50, AMOS), ...run(inCurrent, 20, current.up5[0])], now)
    expect(thenFeatured.fiveStars[1].status).toBe('featured')
    expect(thenFeatured.state).toEqual({ fatePoints: 0, fateIsCertain: true, fateIsStale: false })
  })

  it('cannot tell whether a lone featured weapon was the chosen one', () => {
    const result = analyzeWeapon(run(inCurrent, 50, current.up5[0]), now)
    expect(result.state.fateIsCertain).toBe(false)
    expect(result.state.fatePoints).toBe(0)
  })

  it('flags a calendar that does not reach today', () => {
    const result = analyzeWeapon(run(inCurrent, 10, AMOS), Date.UTC(2040, 0, 1))
    expect(result.state.fateIsStale).toBe(true)
  })
})

describe('luck report', () => {
  it('has proper waiting laws', () => {
    for (const rates of [CHARACTER_5STAR, WEAPON_5STAR]) {
      const law = waitingLaw(rates)
      expect(law.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10)
      const mean = law.reduce((sum, p, n) => sum + n * p, 0)
      expect(mean).toBeCloseTo(meanPullsPer5Star(rates), 8)
    }
  })

  it('sums waits exactly: the mean adds up and the law stays a probability law', () => {
    const one = waitingLaw(CHARACTER_5STAR)
    const five = sumLaw(one, 5)
    expect(five.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
    expect(five.reduce((sum, p, n) => sum + n * p, 0)).toBeCloseTo(5 * meanPullsPer5Star(CHARACTER_5STAR), 6)
    expect(sumLaw(one, 1)).toEqual(one)
  })

  it('ranks luck: few pulls is lucky, many is not, the mean is average', () => {
    const law = sumLaw(waitingLaw(CHARACTER_5STAR), 10)
    expect(luckPercentile(law, 300)).toBeGreaterThan(0.99)
    expect(luckPercentile(law, 890)).toBeLessThan(0.01)
    const mean = Math.round(10 * meanPullsPer5Star(CHARACTER_5STAR))
    expect(luckPercentile(law, mean)).toBeGreaterThan(0.35)
    expect(luckPercentile(law, mean)).toBeLessThan(0.65)
    expect(luckVerdict(0.9)).toBe('very-lucky')
    expect(luckVerdict(0.5)).toBe('average')
    expect(luckVerdict(0.05)).toBe('very-unlucky')
    expect(LUCK_WORDS[luckVerdict(0.3)]).toBe('Plutôt malchanceux')
  })

  it('leaves out the first 5★ and the 50/50 toss that was guaranteed', () => {
    const phase = modernCharacterPhases[1]
    const t = clock(phase.start + 24 * HOUR)
    const pulls = [
      ...run(t, 79, JEAN), // first: left out of the waits (80 pulls)
      ...run(t, 69, phase.up5[0]), // guaranteed: a wait of 70, not a toss
      ...run(t, 69, phase.up5[0]), // toss won
      ...run(t, 59, JEAN), // toss lost
    ]
    const history = analyzeHistory({ ...emptyBanners(), character: pulls })
    const luck = luckOf(history.character, history.weapon, history.standard)
    const line = luck.lines[0]
    expect(line.count).toBe(3)
    expect(line.averagePity).toBeCloseTo((70 + 70 + 60) / 3)
    expect(line.percentile).not.toBeNull()
    expect(luck.fiftyFifty).toMatchObject({ played: 3, won: 1 }) // first (lost), third (won), fourth (lost)
    expect(luck.overall?.count).toBe(3)
  })

  it('stays silent about luck with too little data', () => {
    const history = analyzeHistory({ ...emptyBanners(), character: run('2025-01-01 10:00:00', 40, JEAN) })
    const luck = luckOf(history.character, history.weapon, history.standard)
    expect(luck.lines).toEqual([])
    expect(luck.overall).toBeNull()
  })
})

describe('hand-over to the Simulation', () => {
  it('clamps pity into the Simulation’s range and carries the state', () => {
    const phase = modernCharacterPhases[1]
    const t = clock(phase.start + 24 * HOUR)
    const history = analyzeHistory({ ...emptyBanners(), character: [...run(t, 9, JEAN), ...run(t, 120, null)] }, phase.start + 48 * HOUR)
    const prefill = prefillFrom(history)
    expect(prefill.character).toEqual({ pity: 89, guaranteed: true, lost: 1 })
    expect(prefill.weapon.guaranteed).toBe(false)
    expect(prefill.notes.length).toBeGreaterThan(0)
  })
})
