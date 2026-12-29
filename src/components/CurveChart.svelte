<script lang="ts">
  // Interactive probability curve. Drag the gold flag (or use ← → on it) to change the number of pulls;
  // hover anywhere to read the exact chance at that number of pulls.
  import { probabilityWithin } from '../engine/stats'
  import type { PlanAnalysis } from '../lib/analysis'
  import { chartDomain, type ChartDomain } from '../lib/chart'
  import { formatInteger, formatPercent, formatPrimogems } from '../lib/format'
  import { objectiveColor } from '../lib/labels'
  import type { Ghost } from '../state/simulation.svelte'

  interface Props {
    plan: PlanAnalysis
    pulls: number
    ghost: Ghost | null
    onpulls: (pulls: number) => void
    onfreeze: () => void
    onclearghost: () => void
  }
  let { plan, pulls, ghost, onpulls, onfreeze, onclearghost }: Props = $props()

  // The SVG viewBox follows the real width so text keeps its true size on small screens.
  let width = $state(900)
  const W = $derived(Math.max(300, Math.round(width)))
  const compact = $derived(W < 560)
  const H = $derived(compact ? 320 : 400)
  const M = $derived(compact ? { l: 44, r: 14, t: 40, b: 40 } : { l: 56, r: 28, t: 40, b: 44 })
  const PLOT_W = $derived(W - M.l - M.r)
  const PLOT_H = $derived(H - M.t - M.b)
  const Y_TICKS = [0, 0.25, 0.5, 0.75, 0.9, 1]

  let svg: SVGSVGElement | undefined = $state()
  let frozen = $state<ChartDomain | null>(null) // domain pinned while dragging, so the axis does not move under the pointer
  let dragging = $state(false)
  let hover = $state<number | null>(null)

  const domain = $derived(frozen ?? chartDomain(plan.total.p999, pulls))
  const x = (n: number) => M.l + (n / domain.xMax) * PLOT_W
  const y = (p: number) => M.t + (1 - p) * PLOT_H

  function line(cdf: ArrayLike<number>): string {
    const last = Math.min(domain.xMax, cdf.length - 1)
    const stride = Math.max(1, Math.floor(domain.xMax / 450))
    let d = ''
    for (let n = 0; n <= last; n += stride) d += `${n === 0 ? 'M' : 'L'}${x(n).toFixed(1)},${y(cdf[n]).toFixed(1)}`
    if (last % stride !== 0) d += `L${x(last).toFixed(1)},${y(cdf[last]).toFixed(1)}`
    if (last < domain.xMax) d += `L${x(domain.xMax).toFixed(1)},${y(cdf[last]).toFixed(1)}`
    return d
  }

  const multiple = $derived(plan.objectives.length > 1)
  const totalPath = $derived(line(plan.total.cdf))
  const areaPath = $derived(`${totalPath}L${x(domain.xMax)},${y(0)}L${x(0)},${y(0)}Z`)
  const ghostPath = $derived(ghost ? line(ghost.cdf) : '')
  const objectivePaths = $derived(multiple ? plan.objectives.slice(0, -1).map((o) => line(o.cdf)) : [])
  const xTicks = $derived(Array.from({ length: Math.floor(domain.xMax / domain.step) + 1 }, (_, i) => i * domain.step))

  const flagN = $derived(Math.min(pulls, domain.xMax))
  const flagOutside = $derived(pulls > domain.xMax)
  // Keep the number pill inside the picture when the flag sits at an edge.
  const pillX = $derived(Math.max(40, Math.min(W - 40, x(flagN))))
  const atFlag = $derived(probabilityWithin(plan.total.cdf, pulls))

  function pullsAt(event: PointerEvent): number {
    const rect = svg!.getBoundingClientRect()
    const px = ((event.clientX - rect.left) * W) / rect.width
    return Math.max(0, Math.min(domain.xMax, Math.round(((px - M.l) / PLOT_W) * domain.xMax)))
  }

  function onmove(event: PointerEvent) {
    if (dragging) {
      onpulls(pullsAt(event))
      return
    }
    const rect = svg!.getBoundingClientRect()
    const px = ((event.clientX - rect.left) * W) / rect.width
    const py = ((event.clientY - rect.top) * H) / rect.height
    const inside = px >= M.l && px <= W - M.r && py >= M.t - 6 && py <= H - M.b
    hover = inside ? pullsAt(event) : null
  }

  function startDrag(event: PointerEvent) {
    event.preventDefault()
    ;(event.currentTarget as Element).setPointerCapture(event.pointerId)
    frozen = domain
    dragging = true
    hover = null
  }
  function endDrag() {
    dragging = false
    frozen = null
  }

  function onkey(event: KeyboardEvent) {
    const big = event.shiftKey ? 10 : 1
    let next = pulls
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next += big
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next -= big
    else if (event.key === 'PageUp') next += 10
    else if (event.key === 'PageDown') next -= 10
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = domain.xMax
    else return
    event.preventDefault()
    onpulls(Math.max(0, next))
  }

  const tipFlip = $derived(hover !== null && x(hover) / W > 0.6)
  const color = (i: number) => objectiveColor(i, plan.objectives.length)
</script>

<section class="plain" aria-labelledby="chart-title">
  <div class="head">
    <h2 id="chart-title" class="eyebrow">Chances selon le nombre de vœux</h2>
    <div class="actions">
      {#if ghost}
        <span class="ghost-chip" title={ghost.label}>
          <i></i> Comparaison : {ghost.label}
          <button type="button" aria-label="Retirer la comparaison" onclick={onclearghost}>×</button>
        </span>
      {:else}
        <button type="button" class="btn gold" onclick={onfreeze}>Garder comme comparaison</button>
      {/if}
    </div>
  </div>

  <div class="wrap" bind:clientWidth={width}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <svg
      bind:this={svg}
      viewBox="0 0 {W} {H}"
      role="img"
      aria-label="Courbe de la probabilité de réussite en fonction du nombre de vœux"
      onpointermove={onmove}
      onpointerleave={() => (hover = null)}
      onpointerup={endDrag}
      onpointercancel={endDrag}
    >
      <defs>
        <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--area)" stop-opacity="0.34" />
          <stop offset="1" stop-color="var(--area)" stop-opacity="0" />
        </linearGradient>
      </defs>

      {#each Y_TICKS as t}
        <line class="grid" class:strong={t === 0 || t === 1} x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} />
        <text class="axis" x={M.l - 10} y={y(t) + 4} text-anchor="end">{Math.round(t * 100)} %</text>
      {/each}
      {#each xTicks as n}
        <line class="tick" x1={x(n)} x2={x(n)} y1={H - M.b} y2={H - M.b + 5} />
        <text class="axis" x={x(n)} y={H - M.b + 20} text-anchor="middle">{formatInteger(n)}</text>
      {/each}
      <text class="axis unit" x={W - M.r} y={H - 6} text-anchor="end">vœux</text>

      <path d={areaPath} fill="url(#area)" />
      {#if ghost}<path class="ghost" d={ghostPath} />{/if}
      {#each objectivePaths as d, i}
        <path class="obj" {d} style:stroke={color(i)} />
      {/each}
      <path class="main draw" d={totalPath} pathLength="1" />

      <!-- the chosen number of pulls -->
      <line class="flag-line" x1={x(flagN)} x2={x(flagN)} y1={M.t - 8} y2={H - M.b} />
      <circle class="flag-dot" cx={x(flagN)} cy={y(atFlag)} r="6" />

      {#if hover !== null}
        <line class="cross" x1={x(hover)} x2={x(hover)} y1={M.t} y2={H - M.b} />
        <circle class="cross-dot" cx={x(hover)} cy={y(probabilityWithin(plan.total.cdf, hover))} r="4.5" />
      {/if}

      <g
        class="flag"
        class:active={dragging}
        role="slider"
        tabindex="0"
        aria-label="Nombre de vœux disponibles"
        aria-valuemin="0"
        aria-valuemax={domain.xMax}
        aria-valuenow={pulls}
        aria-valuetext="{pulls} vœux"
        onpointerdown={startDrag}
        onkeydown={onkey}
      >
        <rect class="ring" x={pillX - 40} y="1" width="80" height="32" rx="16" />
        <rect class="pill" x={pillX - 36} y="4" width="72" height="26" rx="13" />
        <path d="M{x(flagN) - 5},29 L{x(flagN)},36 L{x(flagN) + 5},29Z" />
        <text x={pillX} y="22" text-anchor="middle">{flagOutside ? `${formatInteger(pulls)} →` : formatInteger(pulls)}</text>
        <rect class="hit" x={x(flagN) - 40} y="0" width="80" height={H - M.b} fill="transparent" />
      </g>
    </svg>

    {#if hover !== null}
      {@const total = probabilityWithin(plan.total.cdf, hover)}
      <div class="tip" class:flip={tipFlip} style:left="{(x(hover) / W) * 100}%" style:top="{(y(total) / H) * 100}%">
        <p class="tip-head"><strong>{formatInteger(hover)}</strong> vœux <span class="muted">· {formatPrimogems(hover)}</span></p>
        {#if multiple}
          {#each plan.objectives.slice(0, -1) as o, i}
            <p class="row"><i style:background={color(i)}></i>{o.label}<b>{formatPercent(probabilityWithin(o.cdf, hover))}</b></p>
          {/each}
        {/if}
        <p class="row total"><i class="gold"></i>{multiple ? 'Plan complet' : plan.objectives[0].label}<b>{formatPercent(total)}</b></p>
        {#if ghost}
          <p class="row"><i class="dash"></i>Comparaison<b>{formatPercent(probabilityWithin(ghost.cdf, hover))}</b></p>
        {/if}
      </div>
    {/if}
  </div>

  <ul class="legend">
    {#if multiple}
      {#each plan.objectives.slice(0, -1) as o, i}
        <li><i style:background={color(i)}></i>{o.label}</li>
      {/each}
    {/if}
    <li><i class="gold"></i>{multiple ? 'Plan complet' : plan.objectives[0].label}</li>
    {#if ghost}<li><i class="dash"></i>Comparaison</li>{/if}
    <li class="hint">Glisse le drapeau doré pour changer ton nombre de vœux.</li>
  </ul>
</section>

<style>
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 8px;
  }
  .ghost-chip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 440px;
    padding: 2px 2px 2px 14px;
    border-radius: 22px;
    border: 1px dashed var(--line-strong);
    font-size: 13px;
    line-height: 1.35;
    color: var(--text-2);
  }
  .ghost-chip i,
  .ghost-chip button {
    flex: none;
  }
  .ghost-chip i,
  .legend i.dash {
    display: inline-block;
    width: 16px;
    border-top: 2px dashed var(--text-3);
  }
  .ghost-chip button {
    width: var(--tap);
    height: var(--tap);
    border-radius: 50%;
    border: 0;
    background: var(--veil);
    color: var(--text-2);
    line-height: 1;
  }
  .ghost-chip button:hover {
    background: var(--veil);
    color: var(--text);
  }
  .wrap {
    position: relative;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
    touch-action: pan-y;
    user-select: none;
  }
  .grid {
    stroke: var(--grid);
    stroke-width: 1;
  }
  .grid.strong {
    stroke: var(--grid);
  }
  .tick {
    stroke: var(--grid);
  }
  .axis {
    font-size: 13px;
    fill: var(--text-3);
    font-family: var(--font-ui);
  }
  .axis.unit {
    font-style: italic;
  }
  .main {
    fill: none;
    stroke: var(--gold);
    stroke-width: 3;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .main.draw {
    stroke-dasharray: 1;
    stroke-dashoffset: 0;
    animation: draw 1.1s var(--ease) both;
  }
  @keyframes draw {
    from {
      stroke-dashoffset: 1;
    }
    to {
      stroke-dashoffset: 0;
    }
  }
  .obj {
    fill: none;
    stroke-width: 1.8;
    stroke-linejoin: round;
    opacity: 0.85;
  }
  .ghost {
    fill: none;
    stroke: var(--text-3);
    stroke-width: 2;
    stroke-dasharray: 6 5;
  }
  .flag-line {
    stroke: var(--gold-2);
    stroke-width: 1.4;
    stroke-dasharray: 4 4;
    opacity: 0.85;
  }
  .flag-dot {
    fill: var(--gold);
    stroke: var(--card);
    stroke-width: 2.5;
  }
  .cross {
    stroke: var(--text-3);
    stroke-width: 1;
  }
  .cross-dot {
    fill: var(--text);
    stroke: var(--card);
    stroke-width: 2;
  }
  .flag {
    cursor: ew-resize;
    outline: none;
  }
  .flag .pill {
    fill: var(--gold-fill);
    stroke: var(--gold);
    transition: fill 0.15s var(--ease);
  }
  .flag path {
    fill: var(--gold-fill);
  }
  .flag text {
    font-size: 14px;
    font-weight: 700;
    fill: var(--on-gold);
    font-family: var(--font-ui);
    pointer-events: none;
  }
  .flag:hover .pill,
  .flag.active .pill,
  .flag:focus-visible .pill {
    fill: var(--gold-fill-2);
  }
  /* keyboard focus: the same ring as everywhere else */
  .flag .ring {
    fill: none;
    stroke: none;
  }
  .flag:focus-visible .ring {
    stroke: var(--gold-2);
    stroke-width: 2;
  }
  .tip {
    position: absolute;
    min-width: 190px;
    padding: 9px 12px;
    border-radius: var(--radius-m);
    background: var(--surface);
    border: 1px solid var(--line-strong);
    box-shadow: 0 14px 30px -14px #000;
    font-size: 13px;
    pointer-events: none;
    transform: translate(14px, -50%);
    z-index: 2;
  }
  .tip.flip {
    transform: translate(calc(-100% - 14px), -50%);
  }
  .tip-head {
    margin-bottom: 5px;
    color: var(--text-2);
  }
  .tip-head strong {
    color: var(--text);
    font-size: 14px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--text-2);
    line-height: 1.7;
  }
  .row b {
    margin-left: auto;
    padding-left: 14px;
    color: var(--text);
  }
  .row.total b {
    color: var(--gold-2);
  }
  .row i,
  .legend i {
    width: 10px;
    height: 10px;
    border-radius: 3px;
    flex: none;
  }
  i.gold {
    background: var(--gold);
  }
  i.dash {
    height: 0;
    border-radius: 0;
    border-top: 2px dashed var(--text-3);
    background: none;
  }
  .legend {
    list-style: none;
    margin: 12px 0 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    font-size: 13px;
    color: var(--text-2);
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .legend .hint {
    margin-left: auto;
    color: var(--text-3);
  }
</style>
