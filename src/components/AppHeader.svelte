<script lang="ts">
  import { ROUTE_HREF, router } from '../state/router.svelte'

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

  <nav aria-label="Pages">
    <a class:on={router.current === 'simulation'} href={ROUTE_HREF.simulation} aria-current={router.current === 'simulation' ? 'page' : undefined}>Simulation</a>
    <a class:on={router.current === 'planner'} href={ROUTE_HREF.planner} aria-current={router.current === 'planner' ? 'page' : undefined}>Planificateur</a>
    <a class:on={router.current === 'history'} href={ROUTE_HREF.history} aria-current={router.current === 'history' ? 'page' : undefined}>Historique</a>
  </nav>

  {#if engine}
    <span class="engine" title={engine.title}><i></i>{engine.text}</span>
  {/if}
</header>

<style>
  .bar {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 28px;
    padding: 12px clamp(16px, 3vw, 36px);
    background: rgba(6, 9, 22, 0.72);
    backdrop-filter: blur(14px);
    border-bottom: 1px solid var(--line);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
    color: var(--text);
    font-family: var(--font-display);
    font-size: 22px;
    letter-spacing: 0.01em;
  }
  .brand svg {
    width: 26px;
    height: 26px;
    fill: var(--gold);
    filter: drop-shadow(0 0 8px rgba(242, 187, 75, 0.7));
  }
  .brand b {
    font-weight: 600;
    color: var(--gold-2);
  }
  nav {
    display: flex;
    gap: 4px;
    flex: 1;
  }
  nav a {
    padding: 7px 14px;
    border-radius: 10px;
    font-size: 14px;
    color: var(--text-3);
    text-decoration: none;
  }
  nav a:hover:not(.on) {
    color: var(--text);
  }
  nav a.on {
    color: var(--gold-3);
    background: var(--gold-wash);
    box-shadow: 0 -2px 0 var(--gold) inset;
  }
  .engine {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--text-2);
    border: 1px solid var(--line);
    border-radius: 99px;
    padding: 5px 12px;
    background: rgba(255, 255, 255, 0.03);
    white-space: nowrap;
  }
  .engine i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--safe);
    box-shadow: 0 0 8px var(--safe);
  }
  @media (max-width: 720px) {
    .bar {
      position: static; /* the mini verdict keeps the answer in view instead */
      flex-wrap: wrap;
      gap: 8px 16px;
    }
    nav {
      order: 3;
      flex-basis: 100%;
      gap: 0;
      margin: 0 -8px;
    }
    nav a {
      padding: 6px 10px;
      font-size: 13.5px;
    }
    .engine {
      margin-left: auto;
    }
  }
</style>
