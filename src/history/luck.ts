// "Bilan de chance": how lucky the pulls were, compared with what the game's own rates would give.
//
// Each 5★ on a banner waits a random number of pulls whose law is fixed by the rate table. For k observed waits we know the
// exact law of their sum (a convolution), so "luckier than X % of players" is a plain probability, not an estimate.
// The first 5★ of a banner is left out: its count may have started before the history does.
import { CHARACTER_5STAR, WEAPON_5STAR, meanPullsPer5Star } from '../engine/rates'
import type { BannerAnalysis } from './analysis'

/** Fewer observed waits than this say too little about luck. */
export const MIN_SEGMENTS = 3

/** pmf[n] = chance that the 5★ comes exactly on pull n (n = 1..rates.length), from a table of per-pull chances. */
export function waitingLaw(rates: readonly number[]): Float64Array {
  const pmf = new Float64Array(rates.length + 1)
  let alive = 1
  for (let n = 1; n <= rates.length; n++) {
    pmf[n] = alive * rates[n - 1]
    alive *= 1 - rates[n - 1]
  }
  return pmf
}

function convolve(a: Float64Array, b: Float64Array): Float64Array {
  const out = new Float64Array(a.length + b.length - 1)
  for (let i = 0; i < a.length; i++) {
    const x = a[i]
    if (x === 0) continue
    for (let j = 0; j < b.length; j++) out[i + j] += x * b[j]
  }
  return out
}

/** The law of the sum of k independent waits (square-and-multiply on convolutions). */
export function sumLaw(pmf: Float64Array, k: number): Float64Array {
  let result: Float64Array = new Float64Array([1])
  let base: Float64Array = pmf
  let rest = k
  while (rest > 0) {
    if (rest & 1) result = convolve(result, base)
    rest >>= 1
    if (rest > 0) base = convolve(base, base)
  }
  return result
}

/**
 * Share of players who would have needed MORE pulls than this total (half of those who needed exactly as many):
 * 0.5 is average, close to 1 is very lucky, close to 0 is very unlucky.
 */
export function luckPercentile(law: Float64Array, observed: number): number {
  let more = 0
  for (let s = observed + 1; s < law.length; s++) more += law[s]
  const same = observed < law.length ? law[observed] : 0
  return Math.min(1, Math.max(0, more + same / 2))
}

export interface Waits {
  readonly rates: readonly number[]
  readonly pities: readonly number[]
}

export interface LuckLine {
  readonly banner: 'character' | 'weapon' | 'standard'
  /** Number of waits used (5★ minus the first). */
  readonly count: number
  readonly averagePity: number
  readonly expectedPity: number
  /** null when there are too few waits to say anything. */
  readonly percentile: number | null
}

export interface FiftyFifty {
  readonly played: number
  readonly won: number
  /** What the game's rules (with Capturing Radiance) would give on average over the same situations. */
  readonly expectedWon: number
  readonly sigma: number
}

export interface LuckReport {
  readonly lines: readonly LuckLine[]
  /** All banners together. */
  readonly overall: { readonly count: number; readonly percentile: number } | null
  readonly fiftyFifty: FiftyFifty | null
}

const RATES: Record<LuckLine['banner'], readonly number[]> = {
  character: CHARACTER_5STAR,
  weapon: WEAPON_5STAR,
  standard: CHARACTER_5STAR, // the permanent banner uses the same 5★ rates as the character one
}

function waitsOf(analysis: BannerAnalysis): number[] {
  return analysis.fiveStars.slice(1).map((five) => five.pity)
}

export function luckOf(character: BannerAnalysis, weapon: BannerAnalysis, standard: BannerAnalysis): LuckReport {
  const lines: LuckLine[] = []
  const groups: { law: Float64Array; observed: number; count: number }[] = []
  for (const analysis of [character, weapon, standard] as const) {
    const banner = analysis.banner as LuckLine['banner']
    const pities = waitsOf(analysis)
    if (pities.length === 0) continue
    const rates = RATES[banner]
    const observed = pities.reduce((a, b) => a + Math.min(b, rates.length), 0)
    const law = sumLaw(waitingLaw(rates), pities.length)
    lines.push({
      banner,
      count: pities.length,
      averagePity: observed / pities.length,
      expectedPity: meanPullsPer5Star(rates),
      percentile: pities.length >= MIN_SEGMENTS ? luckPercentile(law, observed) : null,
    })
    groups.push({ law, observed, count: pities.length })
  }

  const counted = groups.reduce((sum, g) => sum + g.count, 0)
  let overall: LuckReport['overall'] = null
  if (counted >= MIN_SEGMENTS) {
    let law: Float64Array = new Float64Array([1])
    let observed = 0
    for (const g of groups) {
      law = convolve(law, g.law)
      observed += g.observed
    }
    overall = { count: counted, percentile: luckPercentile(law, observed) }
  }

  // 50/50: every character 5★ that was not guaranteed was a coin toss with a known chance of success.
  const tosses = character.fiveStars.filter((five) => five.winChance !== undefined)
  let fiftyFifty: FiftyFifty | null = null
  if (tosses.length > 0) {
    const won = tosses.filter((five) => five.status === 'won').length
    const expectedWon = tosses.reduce((sum, five) => sum + (five.winChance as number), 0)
    const variance = tosses.reduce((sum, five) => sum + (five.winChance as number) * (1 - (five.winChance as number)), 0)
    fiftyFifty = { played: tosses.length, won, expectedWon, sigma: Math.sqrt(variance) }
  }
  return { lines, overall, fiftyFifty }
}

export type LuckVerdict = 'very-lucky' | 'lucky' | 'average' | 'unlucky' | 'very-unlucky'

export function luckVerdict(percentile: number): LuckVerdict {
  if (percentile >= 0.8) return 'very-lucky'
  if (percentile >= 0.6) return 'lucky'
  if (percentile > 0.4) return 'average'
  if (percentile > 0.2) return 'unlucky'
  return 'very-unlucky'
}

/**
 * A share of players as text ("42 %"), never claiming the extremes: a rounded 100 % would say nobody ever did better, and
 * 0 % that nobody ever did worse, which no estimate can promise. Non-breaking space before the percent sign.
 */
export function shareOfPlayers(share: number): string {
  const nbsp = ' '
  const percent = share * 100
  if (percent >= 99.5) return `plus de 99${nbsp}%`
  if (percent < 0.5) return `moins de 1${nbsp}%`
  return `${Math.round(percent)}${nbsp}%`
}

export const LUCK_WORDS: Record<LuckVerdict, string> = {
  'very-lucky': 'Très chanceux',
  lucky: 'Plutôt chanceux',
  average: 'Dans la moyenne',
  unlucky: 'Plutôt malchanceux',
  'very-unlucky': 'Très malchanceux',
}
