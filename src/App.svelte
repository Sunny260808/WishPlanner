<script lang="ts">
  import AppHeader from './components/AppHeader.svelte'
  import Backdrop from './components/Backdrop.svelte'
  import Tabs from './components/Tabs.svelte'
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

{#snippet corner(place: string)}
  <svg class="corner {place}" viewBox="0 0 66 66" aria-hidden="true">
    <path class="plate" d="M3 15Q3 3 15 3H62Q55 12 41 13Q37 24 26 26Q24 37 13 41Q12 55 3 62Z" />
    <path class="line" d="M6.5 16Q6.5 6.5 16 6.500H54Q48 10 38.5 10.500Q34.5 21.5 23.5 23.500Q21.5 34.5 10.5 38.500Q10 48 6.5 54Z" />
    <path class="star" d="M15 9.500l2 3.5 3.5 2-3.5 2-2 3.5-2-3.5-3.5-2 3.5-2z" />
  </svg>
{/snippet}

<div class="desk">
  <div class="top"><AppHeader {engine} /></div>
  <Tabs />
  <div class="book">
    {@render corner('tl')}{@render corner('tr')}{@render corner('bl')}{@render corner('br')}
    {#if router.current === 'history'}
      <HistoryPage />
    {:else if router.current === 'planner'}
      <PlannerPage />
    {:else}
      <SimulationPage />
    {/if}
  </div>
</div>

<style>
  .desk {
    display: grid;
    grid-template-columns: 116px minmax(0, 1fr);
    align-items: start;
    max-width: 1456px;
    margin: 0 auto;
    padding: 18px 28px 90px 14px; /* bottom room for the floating mini verdict */
  }
  .top {
    grid-column: 2;
  }
  .corner {
    position: absolute;
    z-index: 2;
    width: 62px;
    height: 62px;
    pointer-events: none;
  }
  .tl {
    left: -8px;
    top: -8px;
  }
  .tr {
    right: -8px;
    top: -8px;
    transform: scaleX(-1);
  }
  .bl {
    left: -8px;
    bottom: -8px;
    transform: scaleY(-1);
  }
  .br {
    right: -8px;
    bottom: -8px;
    transform: scale(-1);
  }
  .plate {
    fill: #c99a42;
  }
  .line {
    fill: none;
    stroke: #ffe7b0;
    stroke-width: 1.5;
  }
  .star {
    fill: #fff3d2;
  }
  @media (max-width: 1260px) {
    .desk {
      grid-template-columns: minmax(0, 1fr);
      padding: 14px 24px 90px;
    }
    .top {
      grid-column: 1;
    }
  }
  @media (max-width: 720px) {
    .desk {
      padding: 8px 8px 90px;
    }
    .corner {
      width: 34px;
      height: 34px;
    }
    .tl,
    .bl {
      left: -5px;
    }
    .tr,
    .br {
      right: -5px;
    }
    .tl,
    .tr {
      top: -5px;
    }
    .bl,
    .br {
      bottom: -5px;
    }
  }
</style>
