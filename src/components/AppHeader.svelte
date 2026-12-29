<script lang="ts">
  import { ROUTE_HREF } from '../state/router.svelte'

  interface Props {
    /** How the numbers of the current page are obtained (exact calculation, simulation…); nothing to show on some pages. */
    engine: { text: string; title: string } | null
  }
  let { engine }: Props = $props()
</script>

<header class="bar">
  <a class="brand" href={ROUTE_HREF.simulation} aria-label="WishPlanner, accueil">
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 2 L19.2 12.8 L30 16 L19.2 19.2 L16 30 L12.8 19.2 L2 16 L12.8 12.8 Z" />
    </svg>
    <span>Wish<b>Planner</b></span>
  </a>

  {#if engine}
    <span class="engine" title={engine.title}><i></i>{engine.text}</span>
  {/if}
</header>

<style>
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0 20px;
    min-height: 44px;
    margin-bottom: 14px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 40px;
    text-decoration: none;
    color: var(--text);
    font-family: var(--font-display);
    font-size: 24px;
  }
  .brand svg {
    width: 26px;
    height: 26px;
    fill: var(--gold);
  }
  .brand b {
    font-weight: 600;
    color: var(--gold-2);
  }
  .engine {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--text-2);
    white-space: nowrap;
  }
  .engine i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--gold);
  }
  @media (max-width: 720px) {
    .bar {
      margin-bottom: 4px;
    }
    .brand {
      font-size: 21px;
    }
  }
</style>
