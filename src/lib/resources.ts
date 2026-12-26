import { PRIMOGEMS_PER_PULL } from './format'

export interface Resources {
  readonly primogems: number
  readonly genesis: number
  /** Intertwined fates (the item that buys one pull). */
  readonly fates: number
}

/** Genesis crystals convert 1:1 into primogems; 160 primogems buy one pull. */
export function pullsFromResources(resources: Resources): number {
  return Math.floor((resources.primogems + resources.genesis) / PRIMOGEMS_PER_PULL) + resources.fates
}
