<script lang="ts">
  // The wallet (in wishes) from today to the last objective: it climbs with income and drops when wishes are spent at the
  // end of a phase. The line is the middle case, the band holds 8 simulations out of 10.
  import type { TimelineResult, WalletBand } from '../../engine/montecarlo'
  import { formatInteger } from '../../lib/format'
  import { formatCalendarDate, type PhaseSlot } from '../../lib/timeline'
  import { planner } from '../../state/planner.svelte'

  interface Props {
    result: TimelineResult
  }
  let { result }: Props = $props()

  let width = $state(720)
  const W = $derived(Math.max(300, Math.round(width)))
  const compact = $derived(W < 560)
  const H = $derived(compact ? 260 : 300)
  const M = $derived(compact ? { l: 40, r: 16, t: 18, b: 46 } : { l: 54, r: 28, t: 20, b: 48 })
  const PLOT_W = $derived(W - M.l - M.r)
  const PLOT_H = $derived(H - M.t - M.b)

  const slots = $derived(planner.slots.slice(0, result.wallet.slots.length))
  const t0 = $derived(planner.now)
  const t1 = $derived(slots.length > 0 ? slots[slots.length - 1].periodEnd : t0 + 1)
  const x = (t: number) => M.l + ((t - t0) / Math.max(1, t1 - t0)) * PLOT_W

  const flat = (v: number): WalletBand => ({ p10: v, p50: v, p90: v })

  interface Segment {
    readonly slot: PhaseSlot
    readonly x0: number
    readonly x1: number
    readonly from: WalletBand
    readonly before: WalletBand
    readonly after: WalletBand
    readonly goal: boolean
  }
  const segments = $derived.by((): Segment[] => {
    let previous = flat(result.wallet.start)
    const withGoal = new Set(planner.pending.map((o) => o.slot))
    return slots.map((slot, i) => {
      const { before, after } = result.wallet.slots[i]
      const segment = { slot, x0: x(Math.max(slot.start, t0)), x1: x(slot.periodEnd), from: previous, before, after, goal: withGoal.has(slot.id) }
      previous = after
      return segment
    })
  })

  const STEPS = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]
  const top = $derived(Math.max(result.wallet.start, ...result.wallet.slots.map((s) => s.before.p90), 1))
  const step = $derived(STEPS.find((s) => top / s <= 5) ?? STEPS[STEPS.length - 1])
  const yMax = $derived(Math.ceil(top / step) * step)
  const y = (v: number) => M.t + (1 - v / yMax) * PLOT_H
  const yTicks = $derived(Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step))

  // Date labels: as many as fit.
  const labelEvery = $derived(Math.max(1, Math.ceil(segments.length / Math.max(1, Math.floor(PLOT_W / 78)))))
  const crowded = $derived(segments.length > 0 && segments[0].x1 - M.l < 120)
  const fixed = (n: number) => n.toFixed(1)
  const polygon = (s: Segment) =>
    `${fixed(s.x0)},${fixed(y(s.from.p90))} ${fixed(s.x1)},${fixed(y(s.before.p90))} ${fixed(s.x1)},${fixed(y(s.before.p10))} ${fixed(s.x0)},${fixed(y(s.from.p10))}`

  const pulls = (n: number) => formatInteger(n)
  const range = (b: WalletBand) => `${pulls(b.p10)} à ${pulls(b.p90)}`
</script>

<section class="plain" aria-labelledby="wallet-chart-title">
  <div class="head">
    <h2 id="wallet-chart-title" class="eyebrow">Ta réserve de vœux au fil du temps</h2>
  </div>

  <div class="wrap" bind:clientWidth={width}>
    <svg viewBox="0 0 {W} {H}" role="img" aria-label="Réserve de vœux de {pulls(result.wallet.start)} aujourd’hui jusqu’à la dernière phase de ton plan : elle monte avec le revenu et baisse à la fin de chaque phase où tu dépenses.">
      {#each yTicks as tick (tick)}
        <line class="grid" class:strong={tick === 0} x1={M.l} x2={W - M.r} y1={y(tick)} y2={y(tick)} />
        <text class="axis" x={M.l - 8} y={y(tick) + 4} text-anchor="end">{pulls(tick)}</text>
      {/each}
      <text class="axis unit" x={M.l - 8} y={M.t - 8} text-anchor="end">vœux</text>

      {#each segments as s (s.slot.id)}
        {#if s.goal}<line class="guide" x1={s.x1} x2={s.x1} y1={M.t} y2={y(0)} />{/if}
        <polygon class="ribbon" points={polygon(s)} />
        <line class="after" x1={s.x1} x2={s.x1} y1={y(s.after.p10)} y2={y(s.after.p90)} />
        <line class="spend" x1={s.x1} x2={s.x1} y1={y(s.before.p50)} y2={y(s.after.p50)} />
        <line class="median" x1={s.x0} y1={y(s.from.p50)} x2={s.x1} y2={y(s.before.p50)} />
        <circle class="end" class:goal={s.goal} cx={s.x1} cy={y(0)} r={s.goal ? 5 : 3} />
      {/each}

      <circle class="today" cx={M.l} cy={y(result.wallet.start)} r="4.5" />
      <text class="axis" x={M.l} y={H - M.b + (crowded ? 39 : 22)} text-anchor={crowded ? 'middle' : 'start'}>aujourd’hui</text>
      {#each segments as s, i (s.slot.id)}
        {#if (i + 1) % labelEvery === 0 || i === segments.length - 1}
          <text class="axis" class:goal={s.goal} x={Math.min(s.x1, W - M.r)} y={H - M.b + 22} text-anchor={i === segments.length - 1 ? 'end' : 'middle'}>{formatCalendarDate(s.slot.end)}</text>
        {/if}
      {/each}
    </svg>
  </div>

  <ul class="legend">
    <li><i class="sw median-sw"></i> Cas médian</li>
    <li><i class="sw band-sw"></i> 8 cas sur 10 (de 10 % à 90 %)</li>
    <li><i class="sw spend-sw"></i> Vœux dépensés en fin de phase</li>
    <li><i class="sw goal-sw"></i> Phase avec un objectif</li>
  </ul>
  <p class="note">
    La réserve ne peut pas descendre sous zéro : quand elle est vide, l’objectif en cours est manqué et la phase suivante repart de ce qu’il reste.
  </p>

  <details class="numbers">
    <summary>Voir les chiffres phase par phase</summary>
    <table>
      <thead>
        <tr><th scope="col">Fin de la phase</th><th scope="col">Réserve avant dépense</th><th scope="col">Réserve après dépense</th></tr>
      </thead>
      <tbody>
        {#each segments as s (s.slot.id)}
          <tr>
            <th scope="row">{s.slot.version}-{s.slot.phase} · {formatCalendarDate(s.slot.end)}</th>
            <td>{pulls(s.before.p50)} <span class="muted">({range(s.before)})</span></td>
            <td>{pulls(s.after.p50)} <span class="muted">({range(s.after)})</span></td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="muted small">Médiane, puis entre parenthèses la plage qui couvre 8 cas sur 10. Valeurs en vœux.</p>
  </details>
</section>

<style>
  .head {
    margin-bottom: 8px;
  }
  .wrap {
    width: 100%;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }
  .grid {
    stroke: var(--line);
    stroke-width: 1;
  }
  .grid.strong {
    stroke: var(--line-strong);
  }
  .axis {
    fill: var(--text-3);
    font-size: 13px;
  }
  .axis.goal {
    fill: var(--gold-2);
    font-weight: 600;
  }
  .axis.unit {
    font-size: 13px;
  }
  .guide {
    stroke: color-mix(in srgb, var(--gold) 35%, transparent);
    stroke-width: 1;
    stroke-dasharray: 3 4;
  }
  .ribbon {
    fill: color-mix(in srgb, var(--area) 24%, transparent);
    stroke: none;
  }
  .after {
    stroke: color-mix(in srgb, var(--area) 60%, transparent);
    stroke-width: 6;
    stroke-linecap: round;
  }
  .median {
    stroke: var(--gold);
    stroke-width: 2.4;
    stroke-linecap: round;
  }
  .spend {
    stroke: var(--text-2);
    stroke-width: 1.6;
    stroke-dasharray: 4 3;
  }
  .end {
    fill: var(--surface-3);
    stroke: var(--text-3);
    stroke-width: 1;
  }
  .end.goal {
    fill: var(--gold);
    stroke: var(--text);
  }
  .today {
    fill: var(--gold-fill);
    stroke: var(--gold);
    stroke-width: 2;
  }
  .legend {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    margin: 8px 0 0;
    padding: 0;
    font-size: 13px;
    color: var(--text-2);
  }
  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }
  .sw {
    display: inline-block;
    width: 18px;
    height: 0;
  }
  .median-sw {
    border-top: 2.4px solid var(--gold);
  }
  .band-sw {
    height: 10px;
    background: color-mix(in srgb, var(--area) 40%, transparent);
    border-radius: 2px;
  }
  .spend-sw {
    border-top: 1.6px dashed var(--text-2);
  }
  .goal-sw {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--gold);
  }
  .note {
    margin-top: 10px;
    font-size: 13px;
    color: var(--text-3);
    line-height: 1.5;
  }
  .numbers {
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
    font-size: 13px;
  }
  .numbers summary {
    cursor: pointer;
    color: var(--text-2);
  }
  table {
    width: 100%;
    margin-top: 10px;
    border-collapse: collapse;
    font-size: 13px;
  }
  th,
  td {
    padding: 6px 8px;
    text-align: left;
    border-bottom: 1px solid var(--line);
  }
  thead th {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-3);
  }
  tbody th {
    font-weight: 500;
    color: var(--text-2);
  }
  .small {
    margin-top: 8px;
    font-size: 13px;
  }
</style>
