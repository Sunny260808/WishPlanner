<script lang="ts">
  interface Props {
    checked: boolean
    label: string
    hint?: string
    onchange: (checked: boolean) => void
  }
  let { checked, label, hint, onchange }: Props = $props()
</script>

<button type="button" class="toggle" role="switch" aria-checked={checked} onclick={() => onchange(!checked)}>
  <span class="text">
    <span class="label">{label}</span>
    {#if hint}<span class="hint">{hint}</span>{/if}
  </span>
  <span class="track" class:on={checked}><span class="thumb"></span></span>
</button>

<style>
  .toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    width: 100%;
    text-align: left;
    background: none;
    border: 0;
    padding: 6px 0;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .label {
    font-size: 14px;
    color: var(--text);
  }
  .hint {
    font-size: 12px;
    color: var(--text-3);
  }
  .track {
    flex: none;
    width: 42px;
    height: 24px;
    border-radius: 99px;
    background: rgba(8, 11, 28, 0.7);
    border: 1px solid var(--line-strong);
    position: relative;
    transition:
      background 0.18s var(--ease),
      border-color 0.18s var(--ease);
  }
  .thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--text-3);
    transition:
      transform 0.2s var(--ease),
      background 0.2s var(--ease);
  }
  .track.on {
    background: rgba(242, 187, 75, 0.22);
    border-color: var(--gold);
  }
  .track.on .thumb {
    transform: translateX(18px);
    background: var(--gold-2);
    box-shadow: 0 0 10px rgba(255, 215, 122, 0.6);
  }
  .toggle:hover .track {
    border-color: rgba(242, 187, 75, 0.6);
  }
</style>
