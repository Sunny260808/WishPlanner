<script lang="ts">
  // The bar is luck itself, from the luckiest player (left) to the unluckiest (right). One player in ten needs no more wishes than
  // the first star says, one in two no more than the middle star, nine in ten no more than the last. It is filled up to the
  // player's own chance: a lit star is a kind of luck their wishes are enough for.
  import type { TotalCurve } from '../lib/analysis'
  import { formatInteger } from '../lib/format'

  interface Props {
    total: TotalCurve
    pulls: number
    /** The chance to succeed with these wishes (0 to 1). */
    chance: number
  }
  let { total, pulls, chance }: Props = $props()

  const marks = $derived([
    { at: 10, n: total.p10, name: 'Chanceux' },
    { at: 50, n: total.p50, name: 'Médian' },
    { at: 90, n: total.p90, name: 'Malchanceux' },
  ])
</script>

<div class="luck" role="group" aria-label="Fourchette de chance" style:--at="{chance * 100}%">
  <span class="flag">{formatInteger(pulls)}</span>
  <div class="rail">
    <div class="fill"></div>
    <i class="pin"></i>
    {#each marks as mark (mark.at)}
      <svg class="star" class:lit={pulls >= mark.n} style:left="{mark.at}%" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 1.500L14.7 9.300L22.5 12L14.7 14.700L12 22.500L9.3 14.700L1.5 12L9.3 9.300Z" />
      </svg>
    {/each}
  </div>
  <div class="labels">
    {#each marks as mark (mark.at)}
      <span class="mark" class:lit={pulls >= mark.n}>
        <b>{formatInteger(mark.n)}</b>
        <small>{mark.name}</small>
      </span>
    {/each}
  </div>
</div>

<style>
  .luck {
    position: relative;
    padding-top: 34px;
  }
  /* the same flag as on the curve: these are your wishes */
  .flag {
    position: absolute;
    top: 0;
    left: clamp(26px, var(--at), 100% - 26px); /* half of « 5 000 », the longest */
    min-width: 40px;
    padding: 1px 9px;
    border-radius: 99px;
    background: var(--gold-fill);
    color: var(--on-gold);
    font-size: 13px;
    font-weight: 700;
    text-align: center;
    white-space: nowrap;
    transform: translateX(-50%);
    transition: left 0.3s var(--ease);
  }
  .rail {
    position: relative;
    height: 10px;
    border: 1px solid var(--line-strong);
    border-radius: 99px;
    background: var(--well);
  }
  .fill {
    position: absolute;
    inset: 1px auto 1px 1px;
    width: calc(var(--at) - 2px);
    border-radius: 99px;
    background: linear-gradient(90deg, color-mix(in srgb, var(--v) 30%, var(--well)), var(--v));
    transition: width 0.3s var(--ease);
  }
  .pin {
    position: absolute;
    top: -10px;
    left: clamp(7px, var(--at), 100% - 7px);
    border: 5px solid transparent;
    border-top: 7px solid var(--gold-fill);
    border-bottom: 0;
    transform: translateX(-50%);
    transition: left 0.3s var(--ease);
  }
  .star {
    position: absolute;
    top: 50%;
    width: 22px;
    height: 22px;
    transform: translate(-50%, -50%);
    fill: var(--unlit);
    stroke: var(--page);
    stroke-width: 3;
    paint-order: stroke;
    transition: fill 0.3s var(--ease);
  }
  .star.lit {
    fill: var(--gold-3);
  }
  /* each figure stands under its star: at 10, 50 and 90 % of the width */
  .labels {
    display: grid;
    grid-template-columns: 1fr 3fr 1fr;
    justify-items: start;
    margin-top: 9px;
  }
  .mark {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 100%;
    line-height: 1.2;
    white-space: nowrap;
    color: var(--text-3);
  }
  /* wider than its column (narrow screen): the last name stays inside the bar */
  .mark:last-child {
    justify-self: end;
  }
  .mark b {
    font-family: var(--font-display);
    font-size: 18px;
    font-weight: 600;
  }
  .mark small {
    font-size: 13px;
  }
  .mark.lit b {
    color: var(--gold-3);
  }
  .mark.lit small {
    color: var(--text-2);
  }
</style>
