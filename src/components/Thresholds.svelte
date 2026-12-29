<script lang="ts">
  import type { Threshold } from '../lib/analysis'
  import { formatInteger, formatPrimogems } from '../lib/format'

  interface Props {
    thresholds: readonly Threshold[]
    pulls: number
  }
  let { thresholds, pulls }: Props = $props()

  // The highest confidence level already covered by the current pulls.
  const reached = $derived(thresholds.reduce((best, t, i) => (pulls >= t.pulls ? i : best), -1))
</script>

<section aria-label="Vœux nécessaires selon le niveau de confiance">
  <h2 class="eyebrow head">Combien de vœux pour être tranquille ?</h2>
  <ul>
    {#each thresholds as t (t.probability)}
      {@const ok = pulls >= t.pulls}
      <li class:ok>
        <span class="level">{Math.round(t.probability * 100)} % de chances</span>
        <strong>{formatInteger(t.pulls)} <small>vœux</small></strong>
        <span class="primos">≈&nbsp;{formatPrimogems(t.pulls)}</span>
        <span class="state">
          {#if ok}
            <i>✓</i> Atteint
          {:else}
            Il manque {formatInteger(t.pulls - pulls)}
          {/if}
        </span>
      </li>
    {/each}
  </ul>
</section>

<style>
  .head {
    margin-bottom: 6px;
  }
  ul {
    container-type: inline-size;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto 90px;
    align-items: center;
    gap: 0 12px;
    padding: 6px 0 6px 30px;
    border-bottom: 1px solid var(--line);
  }
  li:last-child {
    border-bottom: 0;
  }
  li::before,
  li::after {
    content: '';
    position: absolute;
    left: 8px;
  }
  /* the thread between two stars */
  li::before {
    top: 0;
    bottom: 0;
    width: 2px;
    background: var(--unlit);
  }
  li.ok::before {
    background: var(--gold);
  }
  li:first-child::before {
    top: 50%;
  }
  li:last-child::before {
    bottom: 50%;
  }
  li::after {
    left: 0;
    top: 50%;
    width: 18px;
    height: 18px;
    margin-top: -9px;
    background: var(--unlit);
    clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%);
  }
  li.ok::after {
    background: var(--gold);
  }
  .level {
    color: var(--text-2);
  }
  strong {
    grid-row: 1 / 3;
    grid-column: 2;
    font-family: var(--font-display);
    font-size: 19px;
    font-weight: 600;
    line-height: 1.2;
    text-align: right;
  }
  strong small {
    font-family: var(--font-ui);
    font-size: 13px;
    font-weight: 400;
    color: var(--text-3);
  }
  .primos {
    grid-column: 1;
    font-size: 13px;
    white-space: nowrap;
    color: var(--text-3);
  }
  .state {
    grid-row: 1 / 3;
    grid-column: 3;
    text-align: right;
    font-size: 14px;
    color: var(--text-2);
  }
  .state i {
    font-style: normal;
  }
  li.ok .state {
    color: var(--gold-2);
    font-weight: 600;
  }
  /* the narrow page: what is missing goes under the number of wishes */
  @container (max-width: 360px) {
    .primos {
      white-space: normal;
    }
    li {
      grid-template-columns: minmax(0, 1fr) auto;
      padding-left: 28px;
    }
    strong {
      grid-row: 1;
    }
    .state {
      grid-row: 2;
      grid-column: 2;
    }
  }
  @container (max-width: 285px) {
    .primos {
      grid-column: 1 / -1;
    }
    .state {
      grid-row: 3;
      grid-column: 1 / -1;
    }
  }
</style>
