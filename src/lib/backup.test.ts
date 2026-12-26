import { describe, expect, it } from 'vitest'
import { createProfile, serialize, type HistoryData, type Profile } from '../history/profiles'
import { emptyBanners } from '../history/types'
import { BackupError, addProfiles, backupFileName, readBackup, sinceLastBackup, writeBackup, type BackupParts } from './backup'
import { defaultData } from './persistence'
import { defaultPlannerData } from './plannerData'

/** Invented pulls: nothing here comes from a real account. */
function profile(name: string, pulls = 3): Profile {
  const banners = emptyBanners()
  banners.character = Array.from({ length: pulls }, (_, i) => ({ time: `2026-03-0${i + 1} 12:00:00`, item: '~Objet inventé', rarity: 4 as const }))
  return { ...createProfile(name, 1_700_000_000_000), banners, collection: { good: null, overrides: { 10000046: 2 }, reviewed: {} } }
}

const history = (...profiles: Profile[]): HistoryData => ({ profiles, activeId: profiles[0]?.id ?? null })

function parts(): BackupParts {
  return {
    simulation: { ...defaultData(), pulls: 123 },
    planner: { ...defaultPlannerData(), perDay: 90, objectives: [{ id: 'a', kind: 'weapon', copies: 2, slot: '7.3-1', itemId: null, name: 'Arme inventée' }] },
    setAside: { objectives: [], perDay: 10, fatesPerPhase: 1, overrides: {}, phaseCount: 6 },
    history: history(profile('Principal'), profile('Second', 2)),
  }
}

const same = (data: HistoryData | null) => (data ? serialize(data) : null)

describe('a backup file', () => {
  it('brings everything back without loss', () => {
    const original = parts()
    const back = readBackup(writeBackup(original, new Date('2026-12-26T10:00:00Z')))
    expect(back.date?.toISOString()).toBe('2026-12-26T10:00:00.000Z')
    expect(back.simulation).toEqual(original.simulation)
    expect(back.planner).toEqual(original.planner)
    expect(back.setAside).toEqual(original.setAside)
    expect(same(back.history)).toBe(same(original.history))
    expect(back.unreadable).toBe(0)
    // Saved by a browser, edited on Windows: a byte order mark must not break it.
    expect(readBackup(`\uFEFF${writeBackup(original)}`).planner?.perDay).toBe(90)
  })

  it('says what is wrong with a file that is not a readable save', () => {
    const good = writeBackup(parts())
    const refused: [string, RegExp][] = [
      ['', /abîmé/],
      [good.slice(0, good.length / 2), /abîmé/],
      ['[1,2]', /pas une sauvegarde/],
      ['{"list":[]}', /pas une sauvegarde/],
      ['{"app":"wishplanner","format":"1"}', /pas une sauvegarde/],
      ['{"app":"wishplanner","format":2}', /plus récente/],
      ['{"app":"wishplanner","format":1,"simulation":5}', /rien de lisible/],
      [' '.repeat(10_000_001), /trop gros/],
    ]
    for (const [text, message] of refused) {
      expect(() => readBackup(text)).toThrow(BackupError)
      expect(() => readBackup(text)).toThrow(message)
    }
  })

  it('cleans hostile values like a damaged browser storage', () => {
    const back = readBackup(
      '{"app":"wishplanner","format":1,"date":"never","simulation":{"pulls":1e99,"character":{"pity":-5}},' +
        '"planner":{"__proto__":{"polluted":1},"perDay":1e99,"objectives":[{"kind":"character","slot":"<x>"}]},' +
        '"history":{"profiles":[null,{"name":"' + 'x'.repeat(500) + '","uid":"123456789","banners":{"character":"nope"}}]}}',
    )
    expect(back.date).toBeNull()
    expect(back.simulation?.pulls).toBe(5000)
    expect(back.simulation?.character.pity).toBe(0)
    expect(back.planner?.perDay).toBe(2000)
    expect(back.planner?.objectives).toEqual([])
    expect(back.history?.profiles).toHaveLength(1)
    expect(back.history?.profiles[0].name).toHaveLength(30)
    expect(back.unreadable).toBe(1)
    expect(serialize(back.history!)).not.toContain('123456789')
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('adds profiles without erasing, numbering a taken name and skipping what is already there', () => {
    const mine = history(profile('Principal'))
    const other = profile('Principal', 2)
    const merged = addProfiles(mine, history({ ...mine.profiles[0], id: 'other-id' }, { ...other, id: mine.profiles[0].id }, profile('Neuf')))
    expect([merged.added, merged.same, merged.full]).toEqual([2, 1, 0])
    expect(merged.data.profiles.map((p) => p.name)).toEqual(['Principal', 'Principal (2)', 'Neuf'])
    expect(new Set(merged.data.profiles.map((p) => p.id)).size).toBe(3)
    expect(merged.data.profiles[0]).toBe(mine.profiles[0])
    expect(merged.data.activeId).toBe(mine.activeId)
    // Restoring the same file a second time changes nothing.
    expect(addProfiles(merged.data, readBackup(writeBackup({ ...parts(), history: merged.data })).history!).added).toBe(0)
  })

  it('keeps the active profile of the file in an empty browser, and stops at the profile limit', () => {
    const file = history(profile('A'), profile('B', 1))
    expect(addProfiles({ profiles: [], activeId: null }, { ...file, activeId: file.profiles[1].id }).data.activeId).toBe(file.profiles[1].id)
    const full = history(...Array.from({ length: 12 }, (_, i) => profile(`P${i}`)))
    const merged = addProfiles(full, history(profile('Trop')))
    expect([merged.added, merged.full, merged.data.profiles.length]).toEqual([0, 1, 12])
  })

  it('names the file by day and tells how old the last save is', () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe('wishplanner-sauvegarde-2026-01-05.json')
    const now = Date.parse('2026-12-26T12:00:00Z')
    expect(sinceLastBackup(null, now)).toBeNull()
    expect(sinceLastBackup('abc', now)).toBeNull()
    expect(sinceLastBackup(String(now - 1000), now)).toBe('aujourd’hui')
    expect(sinceLastBackup(String(now - 86_400_000 * 45), now)).toBe('il y a 45 jours')
  })
})
