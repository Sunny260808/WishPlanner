<script lang="ts">
  // Page markers of the book: on its left edge on a wide screen, across the top on a tablet or a phone.
  import { ROUTE_HREF, router } from '../state/router.svelte'

  const TABS = [
    { id: 'simulation', name: 'Simulation', d: 'M16 3L19 13L29 16L19 19L16 29L13 19L3 16L13 13Z' },
    { id: 'planner', name: 'Planificateur', d: 'M5 8H27V27H5ZM5 14H27M11 4V10M21 4V10M10 19H14M10 23H18' },
    { id: 'history', name: 'Historique', d: 'M16 8C12 5 8 4.5 3.5 5V25C8 24.5 12 25 16 28C20 25 24 24.5 28.5 25V5C24 4.5 20 5 16 8ZM16 8V28' },
  ] as const

  // Across the top, the tabs stay in view: they only need a background once the page slides under them.
  let nav = $state<HTMLElement>()
  let stuck = $state(false)
  const follow = () => (stuck = !!nav && window.scrollY > 0 && nav.getBoundingClientRect().top <= 0)
</script>

<svelte:window onscroll={follow} onresize={follow} />

<nav aria-label="Pages" class:stuck bind:this={nav}>
  {#each TABS as tab (tab.id)}
    <a class:on={router.current === tab.id} href={ROUTE_HREF[tab.id]} aria-current={router.current === tab.id ? 'page' : undefined}>
      <svg viewBox="0 0 32 32" aria-hidden="true"><path d={tab.d} /></svg>{tab.name}</a
    >
  {/each}
</nav>

<style>
  nav {
    position: sticky;
    top: 24px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-top: 36px;
  }
  a {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    min-height: 80px;
    margin-left: 10px;
    border: 1px solid #d9ad5577;
    border-right: 0;
    border-radius: 8px 0 0 8px;
    background: linear-gradient(90deg, #20255f, #141743);
    color: #e9e2d2;
    font-size: 14px;
    text-decoration: none;
    transition: margin 0.2s var(--ease);
  }
  a:hover {
    margin-left: 4px;
    color: #fff;
  }
  a.on {
    margin-left: 0;
    border-color: #ffe7b0;
    background: linear-gradient(90deg, #ffe7b0, #dfb25a);
    color: var(--on-gold);
    font-weight: 600;
  }
  svg {
    width: 26px;
    height: 26px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  @media (max-width: 1260px) {
    nav {
      top: 0;
      z-index: 15;
      flex-direction: row;
      gap: 6px;
      padding: 8px 14px 0;
      margin: 0 -2px;
    }
    .stuck {
      background: #090b20;
      box-shadow: 0 0 0 100vmax #090b20;
      clip-path: inset(0 -100vmax);
    }
    a,
    a:hover {
      flex: 0 1 190px;
      flex-direction: row;
      gap: 9px;
      min-height: 46px;
      margin: 0;
      border-right: 1px solid #d9ad5577;
      border-bottom: 0;
      border-radius: 8px 8px 0 0;
    }
    a.on {
      border-color: #ffe7b0;
    }
    svg {
      width: 20px;
      height: 20px;
    }
  }
  @media (max-width: 720px) {
    nav {
      gap: 4px;
      padding: 6px 4px 0;
    }
    a,
    a:hover {
      flex: 1 1 auto;
      min-width: 0;
      gap: 6px;
      font-size: 13px;
    }
    svg {
      width: 16px;
      height: 16px;
    }
  }
</style>
