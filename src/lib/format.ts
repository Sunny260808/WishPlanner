// French number formatting. Non-breaking spaces keep a number and its unit on the same line.
import { PRIMOGEMS_PER_PULL } from '../engine/rates'

export { PRIMOGEMS_PER_PULL }

const NBSP = ' '
const integer = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function formatInteger(n: number): string {
  return integer.format(Math.round(n))
}

/** "82,4 %", with honest edges: never rounds a possible event to 0 % nor an uncertain one to 100 %. */
export function formatPercent(p: number): string {
  if (!(p > 0)) return `0${NBSP}%`
  if (p >= 1 - 1e-9) return `100${NBSP}%`
  if (p < 0.0005) return `< 0,1${NBSP}%`
  if (p >= 0.9995) return `> 99,9${NBSP}%`
  return `${oneDecimal.format(p * 100)}${NBSP}%`
}

/**
 * A simulated probability is never certain: 0 or 1 only mean "not seen in the runs". Moves such a value just inside the
 * edges so it prints as "< 0,1 %" or "> 99,9 %" instead of a promise of 0 % or 100 %.
 */
export function asEstimate(p: number): number {
  return p <= 0 ? 0.0001 : p >= 1 ? 0.9995 : p
}

/** Difference between two probabilities, in percentage points: "+2,7 pts". */
export function formatPoints(delta: number): string {
  const points = delta * 100
  if (Math.abs(points) < 0.05) return `0${NBSP}pt`
  const sign = points > 0 ? '+' : '−'
  return `${sign}${oneDecimal.format(Math.abs(points))}${NBSP}pts`
}

export function formatPulls(n: number): string {
  const rounded = Math.round(n)
  return `${integer.format(rounded)}${NBSP}vœu${rounded > 1 ? 'x' : ''}`
}

/** "5 mars 2024" from "2024-03-05" or "2024-03-05 18:04:09"; an empty text when the date is unreadable. */
export function formatDay(time: string): string {
  const date = new Date(`${time.slice(0, 10)}T12:00:00`)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}


export function formatPrimogems(pulls: number): string {
  return `${integer.format(Math.round(pulls) * PRIMOGEMS_PER_PULL)}${NBSP}primogemmes`
}
