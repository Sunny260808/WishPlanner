<script lang="ts">
  import { cubicOut } from 'svelte/easing'
  import { Tween } from 'svelte/motion'
  import { probabilityWithin } from '../engine/stats'
  import { SIGNIFICANT_GAIN, type PlanAnalysis, type Reading } from '../lib/analysis'
  import { formatInteger, formatPercent, formatPoints, formatPrimogems, formatPulls } from '../lib/format'
  import { describePlan } from '../lib/labels'
  import { verdictFor } from '../lib/verdict'
  import { sim } from '../state/simulation.svelte'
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
  const R = 62
  const CIRC = 2 * Math.PI * R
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

<section class="card verdict" style:--v={verdict.color} aria-label="Verdict">
  <div class="top">
    <div class="ring" role="img" aria-label="{formatPercent(reading.total)} de chances">
      <svg viewBox="0 0 150 150">
        <circle class="track" cx="75" cy="75" r={R} />
        <circle
          class="arc"
          cx="75"
          cy="75"
          r={R}
          stroke-dasharray={CIRC}
          stroke-dashoffset={CIRC * (1 - shown.current)}
          transform="rotate(-90 75 75)"
        />
      </svg>
      <div class="num" class:long={formatPercent(shown.current).length > 6}>{formatPercent(shown.current)}</div>
    </div>

    <div class="text">
      <span class="badge">{verdict.label}</span>
      <p class="plan">{planText}</p>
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

  <div class="luck">
    <h3 class="eyebrow">Selon ta chance</h3>
    <LuckRange total={plan.total} {pulls} />
  </div>

  <p class="sr-only" aria-live="polite">
    {verdict.label} : {formatPercent(reading.total)} de chances avec {formatInteger(pulls)} vœux.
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
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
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
  .luck {
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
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
    .boost {
      grid-column: 1 / -1;
    }
  }
</style>
