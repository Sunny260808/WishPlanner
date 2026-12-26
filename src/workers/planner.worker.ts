// Runs the Planner's simulation off the page's thread, so typing and scrolling never stutter while it works.
import { simulateTimeline, type TimelineInput, type TimelineResult } from '../engine/montecarlo'

export interface WorkerRequest {
  readonly input: TimelineInput
  readonly runs: number
}

export type WorkerResponse = { readonly result: TimelineResult } | { readonly error: string }

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  let response: WorkerResponse
  try {
    response = { result: simulateTimeline(event.data.input, { runs: event.data.runs }) }
  } catch (error) {
    response = { error: error instanceof Error ? error.message : 'Calcul impossible.' }
  }
  self.postMessage(response)
}
