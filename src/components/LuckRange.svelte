<script lang="ts">
  // Where would you land? 1 time in 10 you finish before the left mark, 1 time in 10 after the right one.
  import type { TotalCurve } from '../lib/analysis'
  import { formatInteger } from '../lib/format'

  interface Props {
    total: TotalCurve
    pulls: number
  }
  let { total, pulls }: Props = $props()

  const scaleMax = $derived(Math.max(total.p99 * 1.04, total.p50 + 1, 20))
  const pos = (n: number) => Math.max(0, Math.min(100, (n / scaleMax) * 100))
  const beyond = $derived(pulls > scaleMax)

  const marks = $derived([
    { n: total.p10, name: 'Chanceux', tone: 'var(--safe)' },
    { n: total.p50, name: 'Médian', tone: 'var(--gold)' },
    { n: total.p90, name: 'Malchanceux', tone: 'var(--unlikely)' },
  ])
  const anchor = (p: number) => (p < 14 ? '0%' : p > 86 ? '-100%' : '-50%')
</script>

<div class="luck" role="group" aria-label="Fourchette de chance">
  <div class="you" style:left="{beyond ? 100 : pos(pulls)}%" class:beyond>
    <span class="you-label">{beyond ? `${formatInteger(pulls)} →` : formatInteger(pulls)}</span>
    <span class="you-pin"></span>
  </div>
  <div class="rail">
    <div class="band" style:left="{pos(total.p10)}%" style:width="{pos(total.p90) - pos(total.p10)}%"></div>
    {#each marks as mark}
      <span class="tick" style:left="{pos(mark.n)}%" style:background={mark.tone}></span>
    {/each}
  </div>
  <div class="labels">
    {#each marks as mark}
      <span class="mark" style:left="{pos(mark.n)}%" style:transform="translateX({anchor(pos(mark.n))})">
        <b style:color={mark.tone}>{formatInteger(mark.n)}</b>
        <small>{mark.name}</small>
      </span>
    {/each}
  </div>
</div>

<style>
  .luck {
    position: relative;
    padding-top: 30px;
  }
  .rail {
    position: relative;
    height: 8px;
    border-radius: 99px;
    background: rgba(8, 11, 28, 0.75);
    border: 1px solid var(--line);
  }
  .band {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: 99px;
    background: linear-gradient(90deg, rgba(76, 195, 138, 0.55), rgba(242, 187, 75, 0.55), rgba(239, 106, 94, 0.55));
  }
  .tick {
    position: absolute;
    top: -4px;
    width: 3px;
    height: 16px;
    margin-left: -1.5px;
    border-radius: 2px;
    box-shadow: 0 0 8px currentColor;
  }
  .labels {
    position: relative;
    height: 40px;
    margin-top: 8px;
  }
  .mark {
    position: absolute;
    top: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 1.15;
    white-space: nowrap;
  }
  .mark b {
    font-family: var(--font-display);
    font-size: 17px;
    font-weight: 600;
  }
  .mark small {
    font-size: 11px;
    color: var(--text-3);
  }
  .you {
    position: absolute;
    top: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    transform: translateX(-50%);
    transition: left 0.3s var(--ease);
    z-index: 1;
  }
  .you.beyond {
    transform: translateX(-100%);
    align-items: flex-end;
  }
  .you-label {
    font-size: 12px;
    font-weight: 700;
    color: #231a05;
    background: var(--gold-2);
    border-radius: 99px;
    padding: 1px 9px;
    white-space: nowrap;
  }
  .you-pin {
    width: 0;
    height: 0;
    border-left: 5px solid transparent;
    border-right: 5px solid transparent;
    border-top: 6px solid var(--gold-2);
  }
  .you.beyond .you-pin {
    margin-right: 4px;
  }
</style>
