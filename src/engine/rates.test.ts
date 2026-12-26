import { describe, expect, it } from 'vitest'
import { CHARACTER_5STAR, consolidated5StarRate } from './rates'

describe('character 5★ table', () => {
  it('has 90 entries and a guaranteed 5★ at pull 90', () => {
    expect(CHARACTER_5STAR).toHaveLength(90)
    expect(CHARACTER_5STAR[89]).toBe(1)
  })

  it('matches the published consolidated rate of 1.606 %', () => {
    expect(consolidated5StarRate(CHARACTER_5STAR) * 100).toBeCloseTo(1.606, 2)
  })
})
