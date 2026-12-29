<script lang="ts">
  // A reminder at the top of the page: differences of the collection, further down, still wait for a look.
  import { history } from '../../state/history.svelte'

  const count = $derived(history.ownership.filter((row) => row.differs && !row.settled).length)

  function show() {
    const title = document.getElementById('differences')
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    title?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
    title?.focus({ preventScroll: true })
  }
</script>

{#if count > 0}
  <button type="button" class="btn from-history-button" onclick={show}>
    <span aria-hidden="true">↓</span>
    {count} différence{count > 1 ? 's' : ''} à vérifier
    <small>Ma collection</small>
  </button>
{/if}
