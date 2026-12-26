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
    gap: 3px;
    padding: 3px;
    border-radius: var(--radius-m);
    background: rgba(8, 11, 28, 0.6);
    border: 1px solid var(--line);
  }
  button {
    flex: 1;
    border: 0;
    background: none;
    color: var(--text-3);
    padding: 7px 4px;
    border-radius: 9px;
    font-size: 14px;
    transition:
      background 0.15s var(--ease),
      color 0.15s var(--ease);
  }
  button:hover:not(.on) {
    color: var(--text);
    background: rgba(255, 255, 255, 0.05);
  }
  button.on {
    background: linear-gradient(180deg, var(--gold-2), var(--gold));
    color: #231a05;
    font-weight: 700;
    box-shadow: 0 4px 14px -6px rgba(242, 187, 75, 0.8);
  }
</style>
