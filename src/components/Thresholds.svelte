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
    {#each thresholds as t, i (t.probability)}
      {@const ok = pulls >= t.pulls}
      <li class="card" class:ok class:best={i === reached}>
        <span class="level">{Math.round(t.probability * 100)} % de chances</span>
        <strong>{formatInteger(t.pulls)} <small>vœux</small></strong>
        <span class="primos">≈ {formatPrimogems(t.pulls)}</span>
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
    margin-bottom: 10px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(168px, 1fr));
    gap: 12px;
  }
  li {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 14px 16px;
    border-radius: var(--radius-m);
  }
  .level {
    font-size: 12px;
    letter-spacing: 0.04em;
    color: var(--text-3);
  }
  strong {
    font-family: var(--font-display);
    font-size: 30px;
    font-weight: 600;
    line-height: 1.15;
    color: var(--text);
  }
  strong small {
    font-family: var(--font-ui);
    font-size: 13px;
    font-weight: 400;
    color: var(--text-3);
  }
  .primos {
    font-size: 12px;
    color: var(--text-3);
  }
  .state {
    margin-top: 8px;
    font-size: 12.5px;
    color: var(--text-2);
  }
  .state i {
    font-style: normal;
    color: var(--safe);
    margin-right: 2px;
  }
  li.ok strong {
    color: var(--gold-3);
  }
  @media (max-width: 560px) {
    ul {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    li {
      padding: 12px 13px;
    }
    strong {
      font-size: 26px;
    }
  }
  li.best {
    border-color: rgba(242, 187, 75, 0.6);
    box-shadow:
      var(--shadow-card),
      0 0 34px -18px var(--gold);
  }
</style>
