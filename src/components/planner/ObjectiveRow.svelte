<script lang="ts">
  // One objective inside a phase: what it is, its level, its priority, and the chance to get it.
  import { untrack } from 'svelte'
  import { MAX_COPIES } from '../../engine/plan'
  import type { ObjectiveChance } from '../../engine/montecarlo'
  import { asEstimate, formatPercent } from '../../lib/format'
  import { KIND_NAME, levelLabel } from '../../lib/labels'
  import { MAX_NAME_LENGTH, objectiveName, resolvedItemId, type PlannerObjective } from '../../lib/plannerData'
  import type { PhaseSlot } from '../../lib/timeline'
  import { verdictFor } from '../../lib/verdict'
  import { history } from '../../state/history.svelte'
  import { planner } from '../../state/planner.svelte'

  interface Props {
    objective: PlannerObjective
    slot: PhaseSlot
    /** Place among the objectives of the phase (0 = chased first) and how many there are. */
    position: number
    count: number
    outcome: ObjectiveChance | undefined
    /** True while a new result is being computed: the shown numbers belong to an earlier version of the plan. */
    stale: boolean
  }
  let { objective, slot, position, count, outcome, stale }: Props = $props()

  const featured = $derived(objective.kind === 'character' ? slot.characters : slot.weapons)
  const kindName = $derived(KIND_NAME[objective.kind])
  const placeholder = $derived(objective.kind === 'character' ? 'Personnage à venir' : 'Arme à venir')

  // "Own name" mode: for a featured item that is not in the list, or a banner not announced yet.
  // Decided once when the row appears (a saved name opens the text field); after that only the user's choice moves it.
  let typing = $state(untrack(() => objective.itemId === null && objective.name.trim() !== ''))
  const choice = $derived(objective.itemId !== null ? String(objective.itemId) : typing ? 'custom' : '')

  function choose(value: string) {
    if (value === '') {
      typing = false
      planner.setItem(objective.id, null)
    } else if (value === 'custom') {
      typing = true
      planner.setItem(objective.id, null)
    } else {
      typing = false
      planner.setItem(objective.id, Number(value))
    }
  }

  // The numbers come from a simulation: 0 and 1 only mean "never" and "always seen", so they are shown as estimates.
  const chance = $derived(outcome ? asEstimate(outcome.chance) : 0)
  const verdict = $derived(outcome ? verdictFor(chance) : null)
  const showCumulative = $derived(outcome !== undefined && outcome.cumulative < outcome.chance - 0.0005)
  const label = $derived(planner.name(objective))

  // What the player already owns of the picked item (only when a history or a Genshin Optimizer file says something),
  // and how many copies are really left to wish for.
  // The item is the picked featured one, or one whose full name was typed ("Zhongli" on a phase not announced yet).
  const itemId = $derived(resolvedItemId(objective))
  const owned = $derived(itemId !== null && history.ownershipKnown && history.isTracked(itemId) ? history.ownedCopies(itemId) : null)
  const need = $derived(planner.needOf(objective.id))
  const reached = $derived(need !== undefined && need.need === 0)
  const SOURCES: Record<string, string> = {
    history: 'D’après ton historique de vœux.',
    good: 'D’après ton fichier Genshin Optimizer.',
    both: 'Ton historique et ton fichier Genshin Optimizer sont d’accord.',
    manual: 'Corrigé à la main dans « Ma collection ».',
    none: '',
  }
  const ownedTitle = $derived(itemId === null ? '' : `${SOURCES[history.ownedSource(itemId)]} À corriger dans Historique › Ma collection.`)
  const extra = $derived(need !== undefined && need.have > 0 && need.need > 0 ? `${need.need} exemplaire${need.need > 1 ? 's' : ''} de plus` : '')
</script>

<li class="row" class:stale class:many={count > 1}>
  <div class="what">
    <span class="kind"><span class="star">★</span> {kindName}</span>

    {#if featured.length > 0}
      <select aria-label="{kindName} visé dans cette phase" value={choice} onchange={(e) => choose(e.currentTarget.value)}>
        <option value="">{featured.length > 1 ? `Un des ${featured.length} de la phase` : 'Celui de la phase'}</option>
        {#each featured as id (id)}
          <option value={String(id)}>{objectiveName({ ...objective, itemId: id }, featured)}</option>
        {/each}
        <option value="custom">Un autre (écrire son nom)…</option>
      </select>
    {/if}
    {#if featured.length === 0 || typing}
      <input
        type="text"
        class="name"
        aria-label="{objective.kind === 'character' ? 'Nom du personnage' : 'Nom de l’arme'} (facultatif)"
        placeholder={placeholder}
        maxlength={MAX_NAME_LENGTH}
        list="wishable-{objective.kind}"
        title="Tape le nom complet d’un {objective.kind === 'character' ? 'personnage' : 'arme'} connu (une suggestion s’affiche) : ce que tu possèdes déjà est alors pris en compte."
        autocomplete="off"
        spellcheck="false"
        value={objective.name}
        oninput={(e) => planner.setName(objective.id, e.currentTarget.value)}
      />
    {/if}
    {#if owned !== null}
      <span class="own" class:has={owned > 0} title={ownedTitle}>{owned > 0 ? `Tu l’as : ${levelLabel(objective.kind, owned)}` : 'Pas possédé'}</span>
    {/if}
  </div>

  <div class="level">
    <div class="stepper">
      <button type="button" aria-label="Moins d’exemplaires : {label}" disabled={objective.copies <= 1} onclick={() => planner.setCopies(objective.id, objective.copies - 1)}>−</button>
      <output aria-label="Niveau visé">{levelLabel(objective.kind, objective.copies)}</output>
      <button
        type="button"
        aria-label="Plus d’exemplaires : {label}"
        disabled={objective.copies >= MAX_COPIES[objective.kind]}
        onclick={() => planner.setCopies(objective.id, objective.copies + 1)}>+</button
      >
    </div>
    {#if extra}<span class="more">{extra}</span>{/if}
  </div>

  {#if reached && need}
    <div class="chance reached">
      <div class="line"><span class="pct">Déjà atteint</span></div>
      <span class="sub">
        {need.by === 'plan' ? 'Un objectif plus haut du plan le couvre déjà.' : `Tu as déjà ${levelLabel(objective.kind, need.have)} : rien à tirer.`}
      </span>
    </div>
  {:else}
  <div class="chance" style:--c={verdict?.color ?? 'var(--text-3)'} role="img" aria-label={outcome ? `${label} : ${formatPercent(chance)} de chances` : `${label} : calcul en cours`}>
    {#if outcome}
      <div class="line">
        <div class="bar"><i style:width="{Math.max(outcome.chance * 100, outcome.chance > 0 ? 2 : 0)}%"></i></div>
        <span class="pct">{formatPercent(chance)}</span>
      </div>
      {#if showCumulative}
        <span class="sub" title="Chance d’obtenir cet objectif et tous ceux qui passent avant lui">avec les précédents : {formatPercent(asEstimate(outcome.cumulative))}</span>
      {/if}
    {:else}
      <span class="sub">…</span>
    {/if}
  </div>
  {/if}

  <div class="tools">
    {#if count > 1}
      <button type="button" aria-label="Chasser plus tôt : {label}" title="Priorité plus haute dans la phase" disabled={position === 0} onclick={() => planner.moveInSlot(objective.id, -1)}>↑</button>
      <button type="button" aria-label="Chasser plus tard : {label}" title="Priorité plus basse dans la phase" disabled={position === count - 1} onclick={() => planner.moveInSlot(objective.id, 1)}>↓</button>
    {/if}
    <button type="button" class="remove" aria-label="Retirer : {label}" onclick={() => planner.removeObjective(objective.id)}>×</button>
  </div>
</li>

<style>
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto 178px auto; /* the name comes first: it takes all the room left */
    min-height: calc(var(--tap) + 14px);
    align-items: center;
    gap: 6px 10px;
    padding: 6px 0;
    border-top: 1px solid var(--line);
    transition: opacity 0.2s var(--ease);
  }
  .row.many {
    grid-template-columns: minmax(0, 1fr) auto 124px auto;
  }
  .row.stale {
    opacity: 0.6;
  }
  .what {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    min-width: 0;
  }
  .kind {
    min-width: 92px;
    font-size: 14px;
    font-weight: 600;
  }
  .star {
    color: var(--gold);
  }
  select,
  .name {
    flex: 1 1 230px;
    width: 0;
    min-width: 0;
    min-height: var(--tap);
    padding: 4px 10px;
    border-radius: var(--radius-s);
    border: 1px solid var(--line-strong);
    background: var(--well);
    color: var(--text);
    font-size: 14px;
    outline: none;
  }
  /* a name of one's own goes under the list it comes from */
  select + .name {
    flex-basis: calc(100% - 100px);
    margin-left: 100px;
  }
  select:focus,
  .name:focus {
    border-color: var(--gold);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--gold) 16%, transparent);
  }
  select option {
    background: var(--surface);
    color: var(--text);
  }
  .name::placeholder {
    color: var(--text-3);
  }
  .own {
    width: fit-content;
    margin-left: 100px;
    padding: 1px 8px;
    border-radius: 3px;
    font-size: 13px;
    color: var(--text-3);
  }
  .own.has {
    color: var(--gold-3);
    background: var(--gold-wash);
  }
  .level {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }
  .stepper {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .more {
    font-size: 13px;
    color: var(--text-3);
  }
  .chance.reached {
    color: var(--safe);
  }
  .chance.reached .pct {
    text-align: left;
  }
  .level output {
    min-width: 2.2ch;
    text-align: center;
    font-family: var(--font-display);
    font-size: 21px;
    font-weight: 600;
    color: var(--gold-2);
  }
  .level button {
    width: var(--tap-s);
    height: var(--tap-s);
    border-radius: 50%;
    border: 1px solid var(--line-strong);
    background: var(--well);
    color: var(--text);
    font-size: 16px;
    line-height: 1;
    transition: all 0.15s var(--ease);
  }
  .level button:hover:not(:disabled) {
    border-color: var(--gold);
    color: var(--gold-2);
    background: var(--gold-wash);
  }
  .level button:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .chance {
    display: flex;
    flex-direction: column;
    gap: 3px;
    color: var(--c);
    font-weight: 600;
    min-width: 0;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .bar {
    flex: 1;
    height: 7px;
    border-radius: 99px;
    background: var(--track);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    border-radius: 99px;
    background: var(--c);
    transition: width 0.4s var(--ease);
  }
  .pct {
    min-width: 6ch;
    text-align: right;
    font-size: 14px;
  }
  .sub {
    font-size: 13px;
    font-weight: 400;
    color: var(--text-3);
  }
  .tools {
    display: flex;
    gap: 0;
  }
  .tools button {
    width: var(--tap-s);
    height: var(--tap-s);
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--text-2);
    font-size: 17px;
    line-height: 1;
  }
  .tools button:hover:not(:disabled) {
    background: var(--veil);
    color: var(--text);
  }
  .tools button:disabled {
    opacity: 0.25;
    cursor: default;
  }
  .tools .remove:hover {
    color: var(--unlikely);
  }
  /* Not enough room for a whole name on one line: the name and the tools, then the level and the chance. */
  @container goals (max-width: 699px) {
    .row,
    .row.many {
      grid-template-columns: auto minmax(0, 1fr) auto;
      padding: 8px 0;
    }
    .what {
      grid-column: 1 / 3;
      grid-row: 1;
    }
    .tools {
      grid-column: 3;
      grid-row: 1;
      align-self: start;
    }
    .level {
      grid-column: 1;
    }
    .chance {
      grid-column: 2 / -1;
    }
    .own {
      margin-left: 0;
    }
    select + .name + .own {
      margin-left: 100px;
    }
  }
  /* Phone: the name has a line of its own. */
  @container goals (max-width: 479px) {
    .what {
      display: contents;
    }
    .kind {
      grid-column: 1 / 3;
      grid-row: 1;
    }
    select,
    .name,
    .own,
    select + .name,
    select + .name + .own {
      grid-column: 1 / -1;
      margin-left: 0;
    }
    select,
    .name {
      width: 100%;
    }
  }
  @container goals (max-width: 259px) {
    .level,
    .chance {
      grid-column: 1 / -1;
    }
  }
</style>
