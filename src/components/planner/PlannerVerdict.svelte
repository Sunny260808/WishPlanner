<script lang="ts">
  // The headline: the chance to get everything planned, with the margin of error of the simulation.
  import { cubicOut } from 'svelte/easing'
  import { Tween } from 'svelte/motion'
  import { halfWidth95, type TimelineResult } from '../../engine/montecarlo'
  import { asEstimate, formatInteger, formatPercent, formatPoints, formatPrimogems, formatPulls } from '../../lib/format'
  import { formatCalendarDate } from '../../lib/timeline'
  import { verdictFor } from '../../lib/verdict'
  import { planner } from '../../state/planner.svelte'
  import Dial from '../Dial.svelte'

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
  const margin = $derived(halfWidth95(result.all, result.runs) * 100)
  const target90 = $derived(result.extra.find((e) => e.probability === 0.9))
  const delta = $derived(planner.comparison ? result.all - planner.comparison.all : null)
  const count = $derived(planner.pending.length)
  const title = $derived(count === 1 ? planner.name(planner.pending[0]) : `${count} objectifs`)
  const settled = $derived(planner.status === 'done')
  const busy = $derived(planner.status === 'computing' || planner.status === 'refining')
</script>

<section class="verdict" class:busy style:--v={verdict.color} aria-label="Verdict du plan">
  <div class="top">
    <Dial shown={shown.current} color={verdict.color} label="{formatPercent(all)} de chances de tout obtenir" dim={busy} />

    <div class="text">
      <span class="verdict-word">{verdict.label}</span>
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

  <div class="actions wide">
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
    text-align: center;
  }
  .text {
    margin-top: 8px;
  }
  .plan {
    margin-top: 6px;
    font-family: var(--font-display);
    font-size: 22px;
    font-weight: 600;
    line-height: 1.25;
    text-wrap: balance;
    overflow-wrap: anywhere;
    color: var(--text);
  }
  .budget {
    margin-top: 6px;
    text-wrap: balance;
    color: var(--text-2);
  }
  .budget strong {
    color: var(--gold-2);
    font-weight: 600;
  }
  .summary {
    margin-top: 4px;
    color: var(--text-2);
    text-wrap: balance;
  }
  /* Ledger lines: name, dots, figure. */
  .stats {
    margin-top: 16px;
    padding-top: 10px;
    border-top: 1px solid var(--line);
    text-align: left;
  }
  .stats > div {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 8px;
    padding: 3px 0;
  }
  .k {
    flex: 1;
    display: flex;
    align-items: baseline;
    gap: 8px;
    color: var(--text-2);
  }
  .k::after {
    content: '';
    flex: 1;
    min-width: 14px;
    border-bottom: 2px dotted var(--line-strong);
  }
  .v {
    font-family: var(--font-display);
    font-size: 18px;
    font-weight: 600;
  }
  .sub {
    flex-basis: 100%;
    margin-top: -2px;
    text-align: right;
    font-size: 13px;
    color: var(--text-3);
  }
  .boost .v {
    color: var(--gold-2);
  }
  @media (min-width: 721px) and (max-width: 1080px) {
    .verdict {
      display: grid;
      grid-template-columns: 248px minmax(0, 1fr);
      gap: 0 34px;
      align-items: start;
    }
    .top {
      display: contents;
    }
    .top > :global(:first-child) {
      grid-row: 1 / 3;
    }
    .text {
      grid-column: 2;
      grid-row: 1;
      align-self: end;
      text-align: left;
    }
    .stats {
      grid-row: 2;
      grid-column: 2;
    }
    .verdict > :global(.wide) {
      grid-column: 1 / -1;
    }
  }

  .precision {
    cursor: help;
  }
  .actions {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    margin-top: 10px;
  }
  .hint {
    font-size: 13px;
  }
  .ghost-chip {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    max-width: 100%;
    padding-left: 16px;
    border-radius: 99px;
    border: 1px dashed var(--line-strong);
    font-size: 14px;
    color: var(--text-2);
  }
  .ghost-chip i {
    width: 14px;
    border-top: 2px dashed var(--text-3);
  }
  .ghost-chip button {
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--text-2);
    font-size: 18px;
    line-height: 1;
  }
  .ghost-chip button:hover {
    color: var(--text);
    background: var(--veil);
  }
</style>
