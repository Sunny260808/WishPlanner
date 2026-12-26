<script lang="ts">
  import AppHeader from './components/AppHeader.svelte'
  import Backdrop from './components/Backdrop.svelte'
  import HistoryPage from './pages/HistoryPage.svelte'
  import PlannerPage from './pages/PlannerPage.svelte'
  import SimulationPage from './pages/SimulationPage.svelte'
  import { formatInteger } from './lib/format'
  import { planner } from './state/planner.svelte'
  import { router } from './state/router.svelte'
  import { sim } from './state/simulation.svelte'

  /** The engine badge in the header says how the numbers of the current page are obtained. */
  const engine = $derived.by(() => {
    if (router.current === 'simulation' && sim.plan) {
      const ms = sim.plan.elapsedMs
      return {
        text: `Calcul exact · ${ms < 1 ? '< 1 ms' : `${Math.round(ms)} ms`}`,
        title: 'Les probabilités sont calculées exactement, sans tirage aléatoire.',
      }
    }
    if (router.current === 'planner' && planner.hasObjectives && planner.result) {
      return {
        text: `Simulation · ${formatInteger(planner.result.runs)} parties`,
        title: 'Le plan est joué des milliers de fois : les pourcentages sont des estimations, avec la marge d’erreur affichée.',
      }
    }
    return null
  })
</script>

<Backdrop />
<AppHeader {engine} />

{#if router.current === 'history'}
  <HistoryPage />
{:else if router.current === 'planner'}
  <PlannerPage />
{:else}
  <SimulationPage />
{/if}
