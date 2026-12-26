// Runs the Planner's simulation in a Web Worker, in two stages: a quick answer first (so the page reacts at once),
// then a longer run for a tighter margin. A new request cancels whatever is still running.
// If a worker cannot be created (some browsers, strict settings), it falls back to the page's own thread.
import { simulateTimeline, type TimelineInput, type TimelineResult } from '../engine/montecarlo'
import type { WorkerRequest, WorkerResponse } from '../workers/planner.worker'

export const QUICK_RUNS = 20_000
export const PRECISE_RUNS = 100_000
/** The longer stage is sized to last about this long, so a big plan never keeps the user waiting minutes. */
const PRECISE_TARGET_MS = 2_000
/** Without a worker the page itself would freeze, so a single moderate stage is used. */
const FALLBACK_RUNS = 30_000
/** Wait for typing to pause before simulating. */
const DEBOUNCE_MS = 140

/** How many runs the second stage gets, given how long the first took; below 1.5x the first, it is not worth doing. */
export function preciseRunsFor(quickMs: number): number {
  const affordable = Math.floor((QUICK_RUNS * PRECISE_TARGET_MS) / Math.max(quickMs, 1) / 5000) * 5000
  const runs = Math.min(PRECISE_RUNS, affordable)
  return runs >= QUICK_RUNS * 1.5 ? runs : 0
}

export interface RunnerEvents {
  /** `final` is true for the last result of a request. */
  onResult(result: TimelineResult, final: boolean): void
  onError(message: string): void
}

export class PlannerRunner {
  private worker: Worker | null = null
  private busy = false
  private generation = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private workerFailed = false

  /** Simulates `input` (after a short pause), cancelling any earlier request. */
  run(input: TimelineInput, events: RunnerEvents): void {
    this.cancel()
    const generation = this.generation
    this.timer = setTimeout(() => this.stage(generation, input, QUICK_RUNS, events), DEBOUNCE_MS)
  }

  /** Forgets the pending request and stops a simulation in progress. */
  cancel(): void {
    this.generation++
    clearTimeout(this.timer)
    if (this.busy) this.dropWorker()
  }

  private dropWorker(): void {
    this.worker?.terminate()
    this.worker = null
    this.busy = false
  }

  private ensureWorker(): Worker | null {
    if (this.workerFailed) return null
    if (this.worker) return this.worker
    try {
      this.worker = new Worker(new URL('../workers/planner.worker.ts', import.meta.url), { type: 'module' })
      return this.worker
    } catch {
      this.workerFailed = true
      return null
    }
  }

  private stage(generation: number, input: TimelineInput, runs: number, events: RunnerEvents): void {
    if (generation !== this.generation) return

    const finish = (result: TimelineResult) => {
      if (generation !== this.generation) return
      const more = runs === QUICK_RUNS && !this.workerFailed ? preciseRunsFor(result.elapsedMs) : 0
      events.onResult(result, more === 0)
      if (more > 0) this.stage(generation, input, more, events)
    }

    const worker = this.ensureWorker()
    if (!worker) {
      // No worker: do it here, once, after letting the page paint the "calcul en cours" state.
      setTimeout(() => {
        if (generation !== this.generation) return
        try {
          finish(simulateTimeline(input, { runs: FALLBACK_RUNS }))
        } catch (error) {
          events.onError(error instanceof Error ? error.message : 'Calcul impossible.')
        }
      }, 30)
      return
    }

    this.busy = true
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      this.busy = false
      if (generation !== this.generation) return
      if ('error' in event.data) events.onError(event.data.error)
      else finish(event.data.result)
    }
    worker.onerror = () => {
      // The worker itself could not start or crashed: switch to the page's own thread for good.
      this.dropWorker()
      this.workerFailed = true
      if (generation === this.generation) this.stage(generation, input, runs, events)
    }
    const request: WorkerRequest = { input, runs }
    try {
      worker.postMessage(request)
    } catch (error) {
      // Never leave the page on "calcul en cours" forever: say what went wrong.
      this.busy = false
      events.onError(error instanceof Error ? error.message : 'Le calcul n’a pas pu démarrer.')
    }
  }
}
