<script lang="ts">
  // Typed whole-number field with − / + buttons. Deliberately not a slider: precise values are typed.
  // Keyboard: ↑ ↓ = ±1, Shift or Page = ±10. Buttons repeat while held. No mouse-wheel changes.
  interface Props {
    id: string
    value: number
    min: number
    max: number
    label: string
    unit?: string
    size?: 'md' | 'lg'
    onchange: (value: number) => void
  }

  let { id, value, min, max, label, unit, size = 'md', onchange }: Props = $props()

  let text = $state('')
  let focused = $state(false)
  let notice = $state('')
  let noticeTimer: ReturnType<typeof setTimeout> | undefined

  $effect(() => {
    if (!focused) text = String(value)
  })

  const clamp = (n: number) => Math.max(min, Math.min(max, n))

  function flash(message: string) {
    notice = message
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => (notice = ''), 2200)
  }

  function commit(n: number) {
    const next = clamp(n)
    if (next !== n) flash(n > max ? `Maximum : ${max}` : `Minimum : ${min}`)
    text = String(next)
    onchange(next)
  }

  function oninput(event: Event) {
    const digits = (event.currentTarget as HTMLInputElement).value.replace(/\D/g, '').slice(0, 9)
    text = digits
    if (digits !== '') commit(parseInt(digits, 10))
  }

  function onkeydown(event: KeyboardEvent) {
    const big = event.shiftKey ? 10 : 1
    let delta = 0
    if (event.key === 'ArrowUp') delta = big
    else if (event.key === 'ArrowDown') delta = -big
    else if (event.key === 'PageUp') delta = 10
    else if (event.key === 'PageDown') delta = -10
    else return
    event.preventDefault()
    commit(value + delta)
  }

  // Hold-to-repeat on the buttons. Keyboard activation is a click with detail 0 and is handled separately.
  let holdTimer: ReturnType<typeof setTimeout> | undefined
  let repeatTimer: ReturnType<typeof setInterval> | undefined
  function stopHold() {
    clearTimeout(holdTimer)
    clearInterval(repeatTimer)
  }
  function startHold(event: PointerEvent, direction: 1 | -1) {
    if (event.button !== 0) return
    const step = event.shiftKey ? 10 : 1
    let current = value
    commit((current += direction * step))
    holdTimer = setTimeout(() => {
      repeatTimer = setInterval(() => commit((current += direction * step)), 60)
    }, 420)
  }
  function keyClick(event: MouseEvent, direction: 1 | -1) {
    if (event.detail === 0) commit(value + direction * (event.shiftKey ? 10 : 1))
  }

  $effect(() => () => {
    stopHold()
    clearTimeout(noticeTimer)
  })
</script>

<div class="field {size}" class:warn={notice !== ''}>
  <button
    type="button"
    class="step"
    aria-label="Diminuer : {label}"
    tabindex="-1"
    disabled={value <= min}
    onpointerdown={(e) => startHold(e, -1)}
    onpointerup={stopHold}
    onpointerleave={stopHold}
    onpointercancel={stopHold}
    onclick={(e) => keyClick(e, -1)}>−</button
  >
  <div class="box">
    <input
      {id}
      type="text"
      inputmode="numeric"
      autocomplete="off"
      spellcheck="false"
      aria-label={label}
      value={text}
      {oninput}
      {onkeydown}
      onfocus={(e) => {
        focused = true
        e.currentTarget.select()
      }}
      onblur={() => {
        focused = false
        text = String(value)
      }}
    />
    {#if unit}<span class="unit">{unit}</span>{/if}
  </div>
  <button
    type="button"
    class="step"
    aria-label="Augmenter : {label}"
    tabindex="-1"
    disabled={value >= max}
    onpointerdown={(e) => startHold(e, 1)}
    onpointerup={stopHold}
    onpointerleave={stopHold}
    onpointercancel={stopHold}
    onclick={(e) => keyClick(e, 1)}>+</button
  >
</div>
<p class="notice" role="status" aria-live="polite">{notice}</p>

<style>
  .field {
    display: flex;
    align-items: stretch;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-m);
    background: rgba(8, 11, 28, 0.55);
    overflow: hidden;
    transition:
      border-color 0.15s var(--ease),
      box-shadow 0.15s var(--ease);
  }
  .field:focus-within {
    border-color: var(--gold);
    box-shadow: 0 0 0 3px rgba(242, 187, 75, 0.16);
  }
  .field.warn {
    border-color: var(--unlikely);
  }
  .box {
    flex: 1;
    display: flex;
    align-items: center;
    min-width: 0;
    padding: 0 6px;
    gap: 6px;
  }
  input {
    flex: 1;
    min-width: 0;
    width: 100%;
    background: none;
    border: 0;
    outline: none;
    text-align: center;
    font-size: 17px;
    font-weight: 600;
    padding: 9px 0;
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }
  .lg input {
    font-size: 22px;
    padding: 11px 0;
    font-family: var(--font-display);
  }
  .unit {
    font-size: 12px;
    color: var(--text-3);
    white-space: nowrap;
  }
  .step {
    width: 38px;
    border: 0;
    background: rgba(255, 255, 255, 0.03);
    color: var(--text-2);
    font-size: 19px;
    line-height: 1;
    user-select: none;
    touch-action: manipulation;
    transition:
      background 0.12s var(--ease),
      color 0.12s var(--ease);
  }
  .step:first-child {
    border-right: 1px solid var(--line);
  }
  .step:last-child {
    border-left: 1px solid var(--line);
  }
  .step:hover:not(:disabled) {
    background: var(--gold-wash);
    color: var(--gold-2);
  }
  .step:active:not(:disabled) {
    background: rgba(242, 187, 75, 0.26);
  }
  .step:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .notice {
    min-height: 0;
    font-size: 12px;
    color: var(--unlikely);
    margin: 0;
  }
  .notice:empty {
    display: none;
  }
</style>
