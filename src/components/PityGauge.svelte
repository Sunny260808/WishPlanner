<script lang="ts">
  // Read-only picture of a pity counter: base zone, soft-pity zone (gold), guaranteed pull at the end.
  interface Props {
    value: number
    soft: number
    hard: number
  }
  let { value, soft, hard }: Props = $props()

  const pct = (n: number) => `${(n / hard) * 100}%`
  // Pull number `soft` is the first raised one, so the soft zone starts after (soft - 1) pulls.
  const softStart = $derived(pct(soft - 1))
  const fill = $derived(pct(Math.min(value, hard)))
</script>

<div class="gauge" aria-hidden="true">
  <div class="rail">
    <div class="soft" style:left={softStart}></div>
    <div class="fill" style:width={fill}></div>
    <div class="cursor" style:left={fill}></div>
  </div>
  <div class="ticks">
    <span>0</span>
    <span class="soft-label" style:left={softStart}>{soft}</span>
    <span class="hard-label">{hard}</span>
  </div>
</div>

<style>
  .gauge {
    margin-top: 10px;
  }
  .rail {
    position: relative;
    height: 10px;
    border-radius: 99px;
    background: rgba(8, 11, 28, 0.75);
    border: 1px solid var(--line);
    overflow: hidden;
  }
  .soft {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    background: repeating-linear-gradient(135deg, rgba(242, 187, 75, 0.3) 0 4px, rgba(242, 187, 75, 0.12) 4px 8px);
  }
  .fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    background: linear-gradient(90deg, #b8861f, var(--gold-2));
    border-radius: 99px;
    transition: width 0.35s var(--ease);
  }
  .cursor {
    position: absolute;
    top: -2px;
    bottom: -2px;
    width: 2px;
    margin-left: -1px;
    background: var(--gold-3);
    box-shadow: 0 0 8px var(--gold-2);
    transition: left 0.35s var(--ease);
  }
  .ticks {
    position: relative;
    height: 16px;
    margin-top: 4px;
    font-size: 11px;
    color: var(--text-3);
  }
  .ticks span {
    position: absolute;
    top: 0;
  }
  .soft-label {
    transform: translateX(-50%);
    color: var(--gold);
  }
  .hard-label {
    right: 0;
  }
</style>
