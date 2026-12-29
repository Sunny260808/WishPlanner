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
    min-height: calc(var(--tap) + 8px);
    padding: 5px 0;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .label {
    font-size: 14px;
    color: var(--text-2);
  }
  .hint {
    font-size: 13px;
    color: var(--text-3);
    line-height: 1.35;
  }
  .track {
    flex: none;
    width: 38px;
    height: 22px;
    border-radius: 99px;
    background: var(--well);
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
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--text-3);
    transition:
      transform 0.2s var(--ease),
      background 0.2s var(--ease);
  }
  .track.on {
    background: var(--gold);
    border-color: var(--gold);
  }
  .track.on .thumb {
    transform: translateX(16px);
    background: var(--card);
  }
  .toggle:hover .track {
    border-color: color-mix(in srgb, var(--gold) 60%, transparent);
  }
</style>
