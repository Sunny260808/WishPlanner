<script lang="ts">
  // The headline: the chance to get everything planned, with the margin of error of the simulation.
  import { cubicOut } from 'svelte/easing'
  import { Tween } from 'svelte/motion'
  import { halfWidth95, type TimelineResult } from '../../engine/montecarlo'
  import { asEstimate, formatInteger, formatPercent, formatPoints, formatPrimogems, formatPulls } from '../../lib/format'
  import { formatCalendarDate } from '../../lib/timeline'
  import { verdictFor } from '../../lib/verdict'
  import { planner } from '../../state/planner.svelte'

  interface Props {
    result: TimelineResult
  }
  let { result }: Props = $props()

  // The number comes from a simulation: "never" and "always seen" are shown as "< 0,1 %" and "> 99,9 %", not as certainties.
  const all = $derived(asEstimate(result.all))

  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const shown = new Tween(0, { duration: reduced ? 0 : 650, easing: cubicOut })
  $effect(() => {
    shown.target = all
  })

  const verdict = $derived(verdictFor(all))
  const R = 62
  const CIRC = 2 * Math.PI * R
  const margin = $derived(halfWidth95(result.all, result.runs) * 100)
  const target90 = $derived(result.extra.find((e) => e.probability === 0.9))
  const delta = $derived(planner.comparison ? result.all - planner.comparison.all : null)
  const count = $derived(planner.pending.length)
  const title = $derived(count === 1 ? planner.name(planner.pending[0]) : `${count} objectifs`)
  const settled = $derived(planner.status === 'done')
  const busy = $derived(planner.status === 'computing' || planner.status === 'refining')
</script>

<section class="card verdict" class:busy style:--v={verdict.color} aria-label="Verdict du plan">
  <div class="top">
    <div class="ring" role="img" aria-label="{formatPercent(all)} de chances de tout obtenir">
      <svg viewBox="0 0 150 150">
        <circle class="track" cx="75" cy="75" r={R} />
        <circle class="arc" cx="75" cy="75" r={R} stroke-dasharray={CIRC} stroke-dashoffset={CIRC * (1 - shown.current)} transform="rotate(-90 75 75)" />
      </svg>
      <div class="num" class:long={formatPercent(shown.current).length > 6}>{formatPercent(shown.current)}</div>
    </div>

    <div class="text">
      <span class="badge">{verdict.label}</span>
      <p class="plan">{title}{count > 1 ? ' à obtenir en temps voulu' : ''}</p>
      <p class="budget">
        avec <strong>{formatPulls(planner.budget.start)}</strong> aujourd’hui
        {#if planner.budget.income > 0}+ <strong>{formatPulls(planner.budget.income)}</strong> de revenu{/if}
        {#if planner.horizon}<span class="muted">· jusqu’au {formatCalendarDate(planner.horizon.end)}</span>{/if}
      </p>
      <p class="summary">
        {#if result.all === 0}
          Sur {formatInteger(result.runs)} simulations, aucune n’y arrive : il faudrait des ressources bien plus importantes.
        {:else}
          {verdict.summary}
        {/if}
      </p>
    </div>
  </div>

  <div class="stats">
    <div class="precision" title="Le résultat vient de simulations : la vraie valeur est dans cette marge 19 fois sur 20.">
      <span class="k">Précision</span>
      <span class="v">{margin < 0.05 ? '< 0,1 pt' : `± ${margin.toFixed(1).replace('.', ',')} pts`}</span>
      <span class="sub">
        {#if busy}Affinage en cours…{:else}{formatInteger(result.runs)} simulations{/if}
      </span>
    </div>
    <div class="boost" title="Vœux à avoir en plus dès aujourd’hui pour atteindre 90 % de chances sur tout le plan">
      {#if target90 && target90.pulls > 0}
        <span class="k">Pour viser 90 %</span>
        <span class="v">+{formatPulls(target90.pulls)}</span>
        <span class="sub">≈&nbsp;{formatPrimogems(target90.pulls)}</span>
      {:else}
        <span class="k">Pour viser 90 %</span>
        <span class="v">Déjà acquis</span>
      {/if}
    </div>
    {#if delta !== null && planner.comparison}
      <div class="ghost" title={planner.comparison.label}>
        <span class="k">Vs comparaison</span>
        <span class="v" style:color={delta >= 0 ? 'var(--safe)' : 'var(--unlikely)'}>{formatPoints(delta)}</span>
        <span class="sub">{formatPercent(asEstimate(planner.comparison.all))} avant</span>
      </div>
    {/if}
  </div>

  <div class="actions">
    {#if planner.comparison}
      <span class="ghost-chip" title={planner.comparison.label}>
        <i></i> Comparaison gardée
        <button type="button" aria-label="Retirer la comparaison" onclick={() => planner.clearComparison()}>×</button>
      </span>
    {:else}
      <button type="button" class="btn gold" onclick={() => planner.keepComparison()}>Garder comme comparaison</button>
      <span class="muted hint">Modifie ensuite ton plan pour voir l’écart.</span>
    {/if}
  </div>

  <p class="sr-only" aria-live="polite">
    {#if settled}{verdict.label} : {formatPercent(all)} de chances de tout obtenir.{/if}
  </p>
</section>

<style>
  .verdict {
    border-color: color-mix(in srgb, var(--v) 45%, transparent);
    box-shadow:
      var(--shadow-card),
      0 0 60px -30px var(--v);
    transition:
      border-color 0.4s var(--ease),
      box-shadow 0.4s var(--ease);
  }
  .top {
    display: flex;
    gap: 26px;
    align-items: center;
    flex-wrap: wrap;
  }
  .ring {
    position: relative;
    width: 170px;
    height: 170px;
    flex: none;
  }
  svg {
    width: 100%;
    height: 100%;
    display: block;
  }
  .track {
    fill: none;
    stroke: rgba(255, 255, 255, 0.07);
    stroke-width: 9;
  }
  .arc {
    fill: none;
    stroke: var(--v);
    stroke-width: 9;
    stroke-linecap: round;
    filter: drop-shadow(0 0 7px var(--v));
    transition: stroke 0.4s var(--ease);
  }
  .busy .arc {
    opacity: 0.8;
  }
  .num {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: var(--font-display);
    font-size: 38px;
    font-weight: 600;
    letter-spacing: -0.5px;
    color: var(--v);
    white-space: nowrap;
  }
  .num.long {
    font-size: 28px;
  }
  .text {
    flex: 1;
    min-width: 220px;
  }
  .badge {
    display: inline-block;
    padding: 3px 14px;
    border-radius: 99px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--v);
    background: color-mix(in srgb, var(--v) 16%, transparent);
    border: 1px solid color-mix(in srgb, var(--v) 45%, transparent);
  }
  .plan {
    margin-top: 10px;
    font-family: var(--font-display);
    font-size: 24px;
    line-height: 1.2;
    color: var(--text);
  }
  .budget {
    margin-top: 4px;
    color: var(--text-2);
  }
  .budget strong {
    color: var(--gold-3);
    font-weight: 600;
  }
  .summary {
    margin-top: 10px;
    font-size: 14px;
    color: var(--text-2);
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px;
    margin-top: 20px;
  }
  .stats > div {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 10px 14px;
    border-radius: var(--radius-m);
    background: rgba(8, 11, 28, 0.45);
    border: 1px solid var(--line);
  }
  .precision {
    cursor: help;
  }
  .k {
    font-size: 11.5px;
    color: var(--text-3);
  }
  .v {
    font-size: 17px;
    font-weight: 600;
  }
  .sub {
    font-size: 11.5px;
    color: var(--text-3);
  }
  .boost {
    border-color: rgba(242, 187, 75, 0.35);
  }
  .boost .v {
    color: var(--gold-3);
  }
  .actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 14px;
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
  .hint {
    font-size: 12.5px;
  }
  .ghost-chip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 100%;
    padding: 5px 6px 5px 12px;
    border-radius: 99px;
    border: 1px dashed var(--line-strong);
    font-size: 12.5px;
    color: var(--text-2);
  }
  .ghost-chip i {
    width: 14px;
    border-top: 2px dashed var(--text-3);
  }
  .ghost-chip button {
    width: 22px;
    height: 22px;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--text-3);
    font-size: 16px;
    line-height: 1;
  }
  .ghost-chip button:hover {
    color: var(--text);
    background: rgba(255, 255, 255, 0.08);
  }
  @media (max-width: 560px) {
    .top {
      gap: 16px;
      justify-content: center;
    }
    .ring {
      width: 150px;
      height: 150px;
    }
    .num {
      font-size: 32px;
    }
    .num.long {
      font-size: 24px;
    }
    .plan {
      font-size: 21px;
    }
    .stats {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
