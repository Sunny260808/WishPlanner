<script lang="ts">
  // The banner phases from today on, each holding the objectives aimed at it.
  import { wishableNames } from '../../collection/ownership'
  import { LAST_KNOWN_END, formatCalendarDate } from '../../lib/timeline'
  import { planner } from '../../state/planner.svelte'
  import PhaseCard from './PhaseCard.svelte'

  const firstSlot = $derived(planner.slots[0])
</script>

<section aria-labelledby="timeline-title">
  <div class="head">
    <h2 id="timeline-title" class="eyebrow">Frise des bannières</h2>
    <span class="muted note">Place chaque objectif sur la phase où il sort. Tout se joue à la fin de la phase, avec ce que tu as gagné d’ici là.</span>
  </div>

  {#if planner.orphans.length > 0}
    <div class="orphans" role="status">
      <p>
        <b>{planner.orphans.length} objectif{planner.orphans.length > 1 ? 's' : ''} sur une phase terminée ou inconnue.</b> Il n’est pas compté dans le calcul.
      </p>
      <ul>
        {#each planner.orphans as orphan (orphan.id)}
          <li>
            <span>{planner.name(orphan)}</span>
            {#if firstSlot}
              <button type="button" class="btn" onclick={() => planner.moveToSlot(orphan.id, firstSlot.id)}>Le placer sur la phase en cours</button>
            {/if}
            <button type="button" class="btn" onclick={() => planner.removeObjective(orphan.id)}>Le retirer</button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  <!-- Suggestions for a name typed by hand: a known 5★ typed in full is tied to what the player owns of it. -->
  <datalist id="wishable-character">
    {#each wishableNames('character') as name (name)}<option value={name}></option>{/each}
  </datalist>
  <datalist id="wishable-weapon">
    {#each wishableNames('weapon') as name (name)}<option value={name}></option>{/each}
  </datalist>

  <ol class="phases">
    {#each planner.slots as slot, i (slot.id)}
      <PhaseCard {slot} index={i} />
    {/each}
  </ol>

  <div class="more">
    {#if planner.canShowMore}
      <button type="button" class="btn" onclick={() => planner.showMorePhases()}>Voir plus loin</button>
    {/if}
    <p class="muted">
      Le calendrier officiel est connu jusqu’au {formatCalendarDate(LAST_KNOWN_END)} ; les phases « estimées » suivent le rythme habituel des versions
      (6 semaines, deux phases) et leur contenu n’est pas annoncé. Les dates sont celles du calendrier du jeu (serveur Asie), à quelques heures près selon ton serveur.
    </p>
  </div>
</section>

<style>
  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px 16px;
    margin-bottom: 10px;
  }
  .note {
    font-size: 13px;
    max-width: 640px;
  }
  .phases {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .orphans {
    margin-bottom: 16px;
    padding: 12px 16px;
    border-radius: var(--radius-m);
    border: 1px solid color-mix(in srgb, var(--unlikely) 40%, transparent);
    background: color-mix(in srgb, var(--unlikely) 8%, transparent);
    font-size: 13.5px;
    color: var(--text-2);
  }
  .orphans b {
    color: var(--text);
    font-weight: 600;
  }
  .orphans ul {
    list-style: none;
    margin: 10px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .orphans li {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 10px;
  }
  .orphans li span {
    margin-right: auto;
    color: var(--text);
  }
  .orphans .btn {
    padding: 5px 11px;
  }
  .more {
    margin-top: 16px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }
  .more p {
    font-size: 13px;
    line-height: 1.55;
    max-width: 760px;
  }
</style>
