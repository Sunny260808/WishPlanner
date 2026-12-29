<script lang="ts">
  // What a plan received by link contains, shown before anything changes; then the way back to one's own plan.
  import { onMount } from 'svelte'
  import { ShareError, decodePlan, incomeSummary, isBlankPlan, planCodeFrom, planLines, type SharedPlan } from '../../lib/shareLink'
  import { planner } from '../../state/planner.svelte'
  import { ROUTE_HREF } from '../../state/router.svelte'

  let incoming = $state.raw<SharedPlan | null>(null)
  let problem = $state('')
  let current: string | null = null

  async function readAddress() {
    const code = planCodeFrom(location.hash)
    if (code === current) return
    current = code
    incoming = null
    problem = ''
    if (code === null) return
    try {
      const plan = await decodePlan(code)
      if (current === code) incoming = plan
    } catch (error) {
      if (current === code) problem = error instanceof ShareError ? error.message : 'Ce lien n’a pas pu être lu.'
    }
  }
  onMount(() => {
    void readAddress()
  })

  /** Takes the code out of the address, so that a reload does not offer the same plan again. */
  function forgetLink() {
    current = null
    incoming = null
    problem = ''
    window.history.replaceState(null, '', ROUTE_HREF.planner)
  }

  function open() {
    if (incoming) planner.openShared(incoming)
    forgetLink()
  }

  const lines = $derived(incoming ? planLines(incoming, (id) => planner.upcoming.find((s) => s.id === id)) : [])

  let confirmKeep = $state(false)
  let keepTimer: ReturnType<typeof setTimeout> | undefined
  function keep() {
    if (!confirmKeep) {
      confirmKeep = true
      keepTimer = setTimeout(() => (confirmKeep = false), 3500)
      return
    }
    clearTimeout(keepTimer)
    confirmKeep = false
    planner.forgetOwnPlan()
  }
</script>

<svelte:window onhashchange={readAddress} />

{#if incoming}
  <section class="card notice" aria-label="Plan partagé">
    <h2>On t’a partagé un plan</h2>
    <ul>
      {#each lines as line, i (i)}<li><span>{line.phase}</span> {line.goal}</li>{/each}
    </ul>
    <p class="muted">Revenu : {incomeSummary(incoming)}.</p>
    <p>
      Les chances seront calculées avec <b>ta</b> situation (réserve, pity, garanties).
      {#if !planner.ownPlan && !isBlankPlan(planner.data)}Ton plan actuel est mis de côté : tu pourras le reprendre.{/if}
      {#if planner.ownPlan}Ton propre plan reste mis de côté.{/if}
    </p>
    <div class="actions">
      <button type="button" class="btn gold" onclick={open}>Ouvrir ce plan</button>
      <button type="button" class="btn" onclick={forgetLink}>Ignorer</button>
    </div>
  </section>
{:else if problem}
  <section class="card notice" role="alert">
    <p>{problem}</p>
    <div class="actions">
      <button type="button" class="btn" onclick={forgetLink}>Fermer</button>
    </div>
  </section>
{:else if planner.ownPlan}
  <section class="card notice" role="status">
    <p>Tu regardes un <b>plan partagé</b>. Le tien est mis de côté.</p>
    <div class="actions">
      <button type="button" class="btn gold" onclick={() => planner.restoreOwnPlan()}>Reprendre mon plan</button>
      <button type="button" class="btn" class:armed={confirmKeep} onclick={keep}>
        {confirmKeep ? 'Confirmer : effacer mon ancien plan' : 'Garder celui-ci'}
      </button>
    </div>
  </section>
{/if}

<style>
  .notice {
    border-color: color-mix(in srgb, var(--gold) 45%, transparent);
    display: flex;
    flex-direction: column;
    gap: 10px;
    color: var(--text-2);
    overflow-wrap: anywhere;
  }
  h2 {
    font-family: var(--font-display);
    font-size: 22px;
    color: var(--gold-3);
  }
  ul {
    margin: 0;
    padding-left: 18px;
    color: var(--text);
  }
  li span {
    color: var(--text-3);
    margin-right: 6px;
  }
  b {
    color: var(--gold-3);
    font-weight: 600;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .btn {
    min-height: var(--tap);
  }
  .armed {
    color: var(--unlikely);
    border-color: var(--unlikely);
  }
</style>
