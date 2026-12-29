<script lang="ts" generics="T extends string | number">
  interface Option {
    value: T
    label: string
  }
  interface Props {
    options: readonly Option[]
    value: T
    label: string
    onchange: (value: T) => void
  }
  let { options, value, label, onchange }: Props = $props()

  function onkeydown(event: KeyboardEvent) {
    const index = options.findIndex((o) => o.value === value)
    let next = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = Math.min(options.length - 1, index + 1)
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = Math.max(0, index - 1)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = options.length - 1
    else return
    event.preventDefault()
    onchange(options[next].value)
    const group = event.currentTarget as HTMLElement
    queueMicrotask(() => group.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus())
  }
</script>

<div class="seg" role="radiogroup" aria-label={label} {onkeydown} tabindex="-1">
  {#each options as option (option.value)}
    <button
      type="button"
      role="radio"
      aria-checked={option.value === value}
      tabindex={option.value === value ? 0 : -1}
      class:on={option.value === value}
      onclick={() => onchange(option.value)}>{option.label}</button
    >
  {/each}
</div>

<style>
  .seg {
    display: flex;
    gap: 2px;
    padding: 0;
    border-radius: 99px;
    background: var(--well);
    border: 1px solid var(--line-strong);
  }
  button {
    flex: 1 1 auto;
    border: 0;
    background: none;
    color: var(--text-2);
    min-height: var(--tap);
    padding: 2px 8px;
    border-radius: 99px;
    white-space: nowrap;
    font-size: 14px;
    transition:
      background 0.15s var(--ease),
      color 0.15s var(--ease);
  }
  button:hover:not(.on) {
    color: var(--text);
    background: var(--veil);
  }
  button.on {
    background: linear-gradient(var(--gold-fill-2), var(--gold-fill));
    color: var(--on-gold);
    font-weight: 700;
  }
  @media (max-width: 360px) {
    button {
      padding: 4px 2px;
      font-size: 13px;
    }
  }
</style>
