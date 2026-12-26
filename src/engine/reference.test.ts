// Non-regression against the OLD pygame engine (random simulation, 150 000 runs per case).
// Fixture built by scripts/make_reference.py. The exact result must fall within a few standard deviations of each
// simulated value. The old engine used a weapon ramp of 0.055, so we ask the new solver to use it for this comparison.
import { describe, expect, it } from 'vitest'
import reference from './__fixtures__/reference-montecarlo.json'
import type { PlanInput } from './plan'
import { solvePlan } from './plan'
import { weaponTable } from './rates'

type Case = (typeof reference.cases)[number]

describe(`exact solver vs old Monte-Carlo engine (${reference.sims} runs)`, () => {
  for (const c of reference.cases as Case[]) {
    it(c.name, () => {
      const plan: PlanInput = {
        objectives: c.objectives as PlanInput['objectives'],
        character: c.character,
        weapon: c.weapon,
        weaponRates: weaponTable(reference.weaponRamp),
      }
      const result = solvePlan(plan)
      for (const check of c.checks) {
        const exact = result.cdf[check.milestone][check.pulls]
        const sigma = Math.sqrt((check.p * (1 - check.p)) / reference.sims)
        // 4.5 sigma + a small floor: ~100 checks per run, so a false alarm is very unlikely.
        expect(Math.abs(exact - check.p), `milestone ${check.milestone} at ${check.pulls} pulls`).toBeLessThanOrEqual(4.5 * sigma + 1e-4)
      }
    })
  }
})
