<script lang="ts">
  import { cubicOut } from 'svelte/easing'
  import { Tween } from 'svelte/motion'
  import { probabilityWithin } from '../engine/stats'
  import { SIGNIFICANT_GAIN, type PlanAnalysis, type Reading } from '../lib/analysis'
  import { formatInteger, formatPercent, formatPoints, formatPrimogems, formatPulls } from '../lib/format'
  import { describePlan } from '../lib/labels'
  import { verdictFor } from '../lib/verdict'
  import { sim } from '../state/simulation.svelte'
  import Dial from './Dial.svelte'
  import LuckRange from './LuckRange.svelte'

  interface Props {
    plan: PlanAnalysis
    reading: Reading
    pulls: number
  }
  let { plan, reading, pulls }: Props = $props()

  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const shown = new Tween(0, { duration: reduced ? 0 : 650, easing: cubicOut })
  $effect(() => {
    shown.target = reading.total
  })

  const verdict = $derived(verdictFor(reading.total))
  const planText = $derived(describePlan(sim.data.objectives))
  const ghostDelta = $derived(sim.ghost ? reading.total - probabilityWithin(sim.ghost.cdf, pulls) : null)
  // "Pour +10 pts" normally; when 10 points would exceed what is possible, name the target itself.
  const boostLabel = $derived(
    !reading.boost
      ? ''
      : reading.boost.target - reading.total >= SIGNIFICANT_GAIN - 1e-9
        ? `Pour +${Math.round(SIGNIFICANT_GAIN * 100)} pts`
        : `Pour atteindre ${formatPercent(reading.boost.target)}`,
  )
</script>

<section class="verdict" style:--v={verdict.color} aria-label="Verdict">
  <div class="top">
    <Dial shown={shown.current} color={verdict.color} label="{formatPercent(reading.total)} de chances" />

    <div class="text">
      <span class="verdict-word">{verdict.label}</span>
      <p class="plan" class:lengthy={sim.data.objectives.length > 3}>{planText}</p>
      <p class="budget">avec <strong>{formatPulls(pulls)}</strong> <span class="muted">· {formatPrimogems(pulls)}</span></p>
      <p class="summary">
        {#if pulls === 0}
          Sans vœu, rien n’est possible. Renseigne tes vœux disponibles.
        {:else if reading.total === 0}
          Impossible avec si peu de vœux : le meilleur cas demande {formatPulls(plan.total.best)}.
        {:else}
          {verdict.summary}
        {/if}
      </p>
    </div>
  </div>

  <div class="stats">
    <div>
      <span class="k">En moyenne</span>
      <span class="v">{formatPulls(plan.total.mean)}</span>
    </div>
    <div>
      <span class="k">Quasi certain</span>
      <span class="v">{formatPulls(plan.total.worst)}</span>
    </div>
    <div class="boost" title="Nombre de vœux à ajouter pour que la chance de réussite progresse nettement">
      {#if reading.boost}
        <span class="k">{boostLabel}</span>
        <span class="v">+{formatPulls(reading.boost.extra)}</span>
        <span class="sub">≈&nbsp;{formatPrimogems(reading.boost.extra)}</span>
      {:else}
        <span class="k">Pour progresser</span>
        <span class="v">Déjà acquis</span>
      {/if}
    </div>
    {#if ghostDelta !== null && sim.ghost}
      <div class="ghost" title={sim.ghost.label}>
        <span class="k">Vs comparaison</span>
        <span class="v" style:color={ghostDelta >= 0 ? 'var(--safe)' : 'var(--unlikely)'}>{formatPoints(ghostDelta)}</span>
      </div>
    {/if}
  </div>

  <div class="luck wide">
    <h3 class="eyebrow">Selon ta chance</h3>
    <LuckRange total={plan.total} {pulls} chance={reading.total} />
  </div>

  <p class="sr-only" aria-live="polite">
    {verdict.label} : {formatPercent(reading.total)} de chances avec {formatInteger(pulls)} vœux.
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
  .plan.lengthy {
    font-size: 17px;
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

  .luck {
    margin-top: 12px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
</style>
