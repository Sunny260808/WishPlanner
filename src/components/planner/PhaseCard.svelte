<script lang="ts">
  // One banner phase on the timeline: its dates, what it features, the objectives chased in it, and its income.
  import { formatInteger, formatPulls } from '../../lib/format'
  import { levelLabel } from '../../lib/labels'
  import { MAX_FATES_PER_PHASE, defaultIncome, incomeInPulls, incomeOf, objectiveName } from '../../lib/plannerData'
  import { MAX_RESOURCE } from '../../lib/persistence'
  import { formatCalendarDate, isCurrent, slotDays, type PhaseSlot } from '../../lib/timeline'
  import { history } from '../../state/history.svelte'
  import { planner } from '../../state/planner.svelte'
  import NumberField from '../NumberField.svelte'
  import ObjectiveRow from './ObjectiveRow.svelte'

  interface Props {
    slot: PhaseSlot
    /** Position of this phase on the timeline, 0 = the one running now. */
    index: number
  }
  let { slot, index }: Props = $props()

  const current = $derived(isCurrent(slot, planner.now))
  const objectives = $derived(planner.data.objectives.filter((o) => o.slot === slot.id))
  const outcomes = $derived(new Map(planner.result?.objectives.map((o) => [o.id, o]) ?? []))
  const stale = $derived(planner.status === 'computing')

  const income = $derived(incomeOf(planner.data, slot, planner.now))
  const defaults = $derived(defaultIncome(planner.data, slot, planner.now))
  const custom = $derived(income.customPrimogems || income.customFates)
  const days = $derived(slotDays(slot, planner.now))
  const hasLater = $derived(index < planner.slots.length - 1)

  /**
   * Featured items of the phase, as names (an item newer than the names table is described instead of numbered), each with
   * what the player already has of it when something is known: "Hu Tao (C1)", "Zhongli (pas possédé)".
   */
  function names(ids: readonly number[], kind: 'character' | 'weapon'): string {
    return ids
      .map((id) => {
        const name = objectiveName({ id: '', kind, copies: 1, slot: slot.id, itemId: id, name: '' }, ids)
        if (!history.ownershipKnown || !history.isTracked(id)) return name
        const copies = history.ownedCopies(id)
        return `${name} (${copies > 0 ? levelLabel(kind, copies) : 'pas possédé'})`
      })
      .join(', ')
  }

  function applyToFollowing() {
    for (const later of planner.slots.slice(index + 1)) planner.setIncome(later.id, { primogems: income.primogems, fates: income.fates })
  }

  let open = $state(false)
</script>

<li class="phase" class:current class:estimated={slot.estimated}>
  <span class="dot" aria-hidden="true"></span>
  <article class="card">
    <header>
      <div class="title">
        <h3>Version {slot.version} · phase {slot.phase}</h3>
        {#if current}<span class="tag now">En cours</span>{/if}
        {#if slot.estimated}<span class="tag est" title="Phase pas encore annoncée : dates et contenu estimés d’après les versions précédentes.">Estimée</span>{/if}
      </div>
      <p class="dates">
        {formatCalendarDate(slot.start)} → {formatCalendarDate(slot.end)}
        <span class="muted">· {current ? `${formatInteger(Math.ceil(days))} jours de revenu à venir` : `${formatInteger(Math.round(days))} jours`}</span>
      </p>
      {#if !slot.estimated && (slot.characters.length > 0 || slot.weapons.length > 0)}
        <p class="featured">
          {#if slot.characters.length > 0}<span><b>5★ personnages</b> {names(slot.characters, 'character')}</span>{/if}
          {#if slot.weapons.length > 0}<span><b>5★ armes</b> {names(slot.weapons, 'weapon')}</span>{/if}
        </p>
      {/if}
    </header>

    {#if objectives.length > 0}
      <ul class="objectives">
        {#each objectives as objective, i (objective.id)}
          <ObjectiveRow {objective} {slot} position={i} count={objectives.length} outcome={outcomes.get(objective.id)} {stale} />
        {/each}
      </ul>
    {/if}

    <div class="add">
      <button type="button" class="btn" disabled={planner.full} onclick={() => planner.addObjective(slot.id, 'character')}>+ Personnage</button>
      <button type="button" class="btn" disabled={planner.full} onclick={() => planner.addObjective(slot.id, 'weapon')}>+ Arme</button>
      {#if objectives.length === 0 || planner.full}
        <span class="muted none">{#if objectives.length === 0}Aucun objectif sur cette phase.{/if} {#if planner.full}Maximum atteint.{/if}</span>
      {/if}
    </div>

    <details class="income" bind:open>
      <summary>
        <span class="k">Revenu de la phase</span>
        <span class="v">{formatInteger(income.primogems)} primogemmes{income.fates > 0 ? ` + ${formatInteger(income.fates)} destin${income.fates > 1 ? 's' : ''}` : ''}</span>
        <span class="muted">≈&nbsp;{formatPulls(incomeInPulls(income))}</span>
        {#if custom}<span class="tag edited">réglé à la main</span>{/if}
      </summary>
      <div class="fields">
        <div>
          <label for="inc-p-{slot.id}">Primogemmes gagnées</label>
          <NumberField
            id="inc-p-{slot.id}"
            label="Primogemmes gagnées pendant la phase {slot.version}-{slot.phase}"
            value={income.primogems}
            min={0}
            max={MAX_RESOURCE}
            onchange={(n) => planner.setIncome(slot.id, { primogems: n })}
          />
          {#if income.customPrimogems}
            <button type="button" class="link" onclick={() => planner.resetIncome(slot.id, ['primogems'])}>Revenir au revenu habituel ({formatInteger(defaults.primogems)})</button>
          {/if}
        </div>
        <div>
          <label for="inc-f-{slot.id}">Destins entrelacés gagnés</label>
          <NumberField
            id="inc-f-{slot.id}"
            label="Destins entrelacés gagnés pendant la phase {slot.version}-{slot.phase}"
            value={income.fates}
            min={0}
            max={MAX_FATES_PER_PHASE}
            onchange={(n) => planner.setIncome(slot.id, { fates: n })}
          />
          {#if income.customFates}
            <button type="button" class="link" onclick={() => planner.resetIncome(slot.id, ['fates'])}>Revenir au revenu habituel ({formatInteger(defaults.fates)})</button>
          {/if}
        </div>
      </div>
      <div class="income-actions">
        {#if hasLater}
          <button type="button" class="btn" onclick={applyToFollowing}>Appliquer ces valeurs aux phases suivantes</button>
        {/if}
        {#if custom}
          <button type="button" class="btn" onclick={() => planner.resetIncome(slot.id)}>Remettre cette phase au revenu habituel</button>
        {/if}
      </div>
    </details>
  </article>
</li>

<style>
  .phase {
    position: relative;
    padding-left: 26px;
    list-style: none;
  }
  /* The timeline: a vertical gold thread with a dot per phase. */
  .phase::before {
    content: '';
    position: absolute;
    left: 6px;
    top: 0;
    bottom: -10px;
    width: 2px;
    background: var(--line-strong);
  }
  .phase:last-child::before {
    bottom: 50%;
    background: linear-gradient(var(--line-strong), transparent);
  }
  .dot {
    position: absolute;
    left: 0;
    top: 15px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--page);
    border: 2px solid var(--gold);
  }
  .estimated .dot {
    border-color: var(--text-3);
  }
  .current .dot {
    background: var(--gold);
  }
  .current .card {
    border-color: var(--gold);
  }
  /* announced phases carry the gold angles, estimated ones do not */
  .estimated .card {
    --tick: 0px;
  }
  /* Three lines at most: the phase, what is aimed at, then its income on the left and the two buttons on the right. */
  .card {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    padding: 10px 16px 6px;
  }
  header {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 12px;
  }
  .title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 9px;
  }
  h3 {
    font-family: var(--font-display);
    font-size: 17px;
    font-weight: 600;
    white-space: nowrap;
  }
  .tag {
    padding: 0 8px;
    border-radius: 3px;
    background: var(--veil);
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    color: var(--text-3);
  }
  .tag.now {
    color: var(--on-gold);
    background: var(--gold-fill);
  }
  .tag.est {
    cursor: help;
  }
  .tag.edited {
    color: var(--gold-3);
  }
  .dates {
    font-size: 14px;
    color: var(--text-2);
  }
  .featured {
    display: flex;
    flex-wrap: wrap;
    flex-basis: 100%;
    gap: 0 18px;
    font-size: 13px;
    color: var(--text-2);
  }
  .featured b {
    margin-right: 6px;
    font-weight: 600;
    color: var(--text-3);
  }
  .objectives {
    container: goals / inline-size;
    grid-column: 1 / -1;
    list-style: none;
    margin: 6px 0 0;
    padding: 0;
  }
  .add {
    grid-row: 3;
    grid-column: 2;
    align-self: start;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 4px 8px;
    padding: 4px 0;
  }
  .add .btn {
    min-height: var(--tap-s);
    padding: 2px 13px;
    border-style: dashed;
  }
  .none {
    order: -1;
  }
  .add .btn:hover:not(:disabled) {
    border-color: var(--gold);
    color: var(--gold-3);
    background: var(--gold-wash);
  }
  .add .btn:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .none {
    font-size: 13px;
  }
  .income {
    grid-row: 3;
    grid-column: 1 / -1;
    align-self: start;
    margin-top: 0;
    border-top: 1px solid var(--line);
  }
  summary {
    width: fit-content;
    max-width: calc(100% - 226px); /* leaves the room of the two buttons */
    min-height: calc(var(--tap-s) + 8px);
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 12px;
    cursor: pointer;
    font-size: 13px;
    list-style: none;
    border-radius: 6px;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary::before {
    content: '▸';
    color: var(--gold);
    font-size: 13px;
    transition: transform 0.15s var(--ease);
  }
  details[open] > summary::before {
    transform: rotate(90deg);
  }
  .k {
    color: var(--text-3);
  }
  .v {
    color: var(--text);
    font-weight: 600;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
    gap: 14px 20px;
    margin-top: 12px;
  }
  .fields label {
    display: block;
    margin-bottom: 6px;
    font-size: 13px;
    color: var(--text-2);
  }
  .link {
    margin-top: 6px;
    min-height: var(--tap);
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    color: var(--gold-2);
    font-size: 13px;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .link:hover {
    color: var(--gold-3);
  }
  .income-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }
  .income-actions:empty {
    display: none;
  }
  .income[open] {
    padding-bottom: 10px;
  }
  /* Nothing aimed at yet: the title and the two buttons share the first line. */
  .card:not(:has(.objectives)) header {
    grid-row: 1;
    grid-column: 1;
    padding-bottom: 8px;
  }
  .card:not(:has(.objectives)) .add {
    display: contents;
  }
  .card:not(:has(.objectives)) {
    grid-template-columns: minmax(0, 1fr) auto auto;
  }
  .card:not(:has(.objectives)) .btn {
    grid-row: 1;
    width: auto;
    margin: 0 0 8px 8px;
  }
  .card:not(:has(.objectives)) .income {
    grid-row: 2;
  }
  .card:not(:has(.objectives)) .income-actions .btn {
    margin: 0;
  }
  .card:not(:has(.objectives)) .none {
    grid-row: 2;
    grid-column: 2 / -1;
    justify-self: end;
    align-self: start;
    line-height: calc(var(--tap-s) + 8px);
  }
  @media (max-width: 720px) {
    .card,
    .card:not(:has(.objectives)) {
      grid-template-columns: minmax(0, 1fr);
      padding: 10px 12px 4px;
    }
    .card .add,
    .card:not(:has(.objectives)) .add {
      grid-row: auto;
      grid-column: 1;
      display: flex;
      justify-content: flex-start;
      padding: 8px 0;
    }
    .card:not(:has(.objectives)) .btn {
      margin: 0;
    }
    .card .income,
    .card:not(:has(.objectives)) .income {
      grid-row: auto;
    }
    summary {
      max-width: none;
    }
    .card:not(:has(.objectives)) .none {
      order: 1;
      justify-self: start;
      line-height: 1.4;
    }
  }
  @media (max-width: 560px) {
    .phase {
      padding-left: 22px;
    }
    .dot {
      width: 13px;
      height: 13px;
    }
    .phase::before {
      left: 5.5px;
    }
  }
</style>
