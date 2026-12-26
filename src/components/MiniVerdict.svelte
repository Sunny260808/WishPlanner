<script lang="ts">
  // Keeps the answer in view while the user edits inputs that sit away from the verdict card:
  // it slides in only when the big verdict card is (mostly) off screen.
  import { formatPercent } from '../lib/format'
  import { verdictFor } from '../lib/verdict'

  interface Props {
    /** True while the main verdict card is visible, in which case this bar stays hidden. */
    covered: boolean
    /** The chance to show; nothing is drawn without one. */
    probability: number | null
    /** What the chance is about, shown on the right. */
    summary: string
  }
  let { covered, probability, summary }: Props = $props()

  const verdict = $derived(probability === null ? null : verdictFor(probability))
</script>

{#if probability !== null && verdict}
  <div class="mini" class:shown={!covered} style:--v={verdict.color} aria-hidden="true">
    <strong>{formatPercent(probability)}</strong>
    <span class="label">{verdict.label}</span>
    <span class="plan">{summary}</span>
  </div>
{/if}

<style>
  .mini {
    position: fixed;
    left: 50%;
    bottom: 14px;
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 10px;
    width: min(560px, calc(100% - 20px));
    padding: 9px 18px;
    border-radius: 99px;
    background: rgba(9, 13, 32, 0.92);
    backdrop-filter: blur(14px);
    border: 1px solid color-mix(in srgb, var(--v) 55%, transparent);
    box-shadow:
      0 12px 30px -10px #000,
      0 0 26px -12px var(--v);
    opacity: 0;
    transform: translate(-50%, 24px);
    pointer-events: none;
    transition:
      opacity 0.25s var(--ease),
      transform 0.25s var(--ease),
      border-color 0.4s var(--ease);
  }
  .mini.shown {
    opacity: 1;
    transform: translate(-50%, 0);
  }
  strong {
    font-family: var(--font-display);
    font-size: 20px;
    font-weight: 600;
    color: var(--v);
    white-space: nowrap;
  }
  .label {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--v);
    white-space: nowrap;
  }
  .plan {
    flex: 1;
    min-width: 0;
    text-align: right;
    font-size: 12px;
    color: var(--text-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
