<script lang="ts">
  import { flip } from 'svelte/animate'
  import { MAX_COPIES, MAX_OBJECTIVES, type ObjectiveKind } from '../engine/plan'
  import { formatPercent } from '../lib/format'
  import { KIND_NAME, levelLabel, objectiveColor } from '../lib/labels'
  import { verdictFor } from '../lib/verdict'
  import { sim } from '../state/simulation.svelte'

  let adding = $state(false)
  let dragIndex = $state<number | null>(null)
  let overIndex = $state<number | null>(null)

  const full = $derived(sim.data.objectives.length >= MAX_OBJECTIVES)
  const multiple = $derived(sim.data.objectives.length > 1)

  function add(kind: ObjectiveKind) {
    sim.addObjective(kind)
    adding = false
  }
  function onDrop(event: DragEvent, index: number) {
    event.preventDefault()
    if (dragIndex !== null) sim.moveObjective(dragIndex, index)
    dragIndex = overIndex = null
  }
</script>

<section class="card" aria-labelledby="plan-title">
  <div class="head">
    <h2 id="plan-title" class="eyebrow">Mon plan</h2>
    <span class="muted note">Les objectifs se jouent dans l’ordre, avec les mêmes vœux.</span>
  </div>

  <ol class="chain">
    {#each sim.data.objectives as objective, i (objective.id)}
      {@const probability = sim.reading?.objectives[i]}
      {@const verdict = verdictFor(probability ?? 0)}
      <li
        class="obj"
        class:dragging={dragIndex === i}
        class:over={overIndex === i && dragIndex !== null && dragIndex !== i}
        class:last={i === sim.data.objectives.length - 1}
        style:--dot={objectiveColor(i, sim.data.objectives.length)}
        draggable="true"
        animate:flip={{ duration: 260 }}
        ondragstart={(e) => {
          dragIndex = i
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', String(i))
          }
        }}
        ondragover={(e) => {
          if (dragIndex === null) return
          e.preventDefault()
          overIndex = i
        }}
        ondragleave={() => (overIndex = overIndex === i ? null : overIndex)}
        ondrop={(e) => onDrop(e, i)}
        ondragend={() => (dragIndex = overIndex = null)}
      >
        <div class="top">
          <span class="rank">
            {#if multiple}<i class="dot"></i>{/if}
            {i + 1}
          </span>
          <span class="tools">
            <button type="button" aria-label="Décaler avant" disabled={i === 0} onclick={() => sim.moveObjective(i, i - 1)}>‹</button>
            <button type="button" aria-label="Décaler après" disabled={i === sim.data.objectives.length - 1} onclick={() => sim.moveObjective(i, i + 1)}>›</button>
            <button type="button" class="remove" aria-label="Retirer l’objectif {i + 1}" onclick={() => sim.removeObjective(objective.id)}>×</button>
          </span>
        </div>

        <p class="kind"><span class="star">★</span> {KIND_NAME[objective.kind]}</p>

        <div class="level">
          <button type="button" aria-label="Moins d’exemplaires" disabled={objective.copies <= 1} onclick={() => sim.setCopies(objective.id, objective.copies - 1)}>−</button>
          <output aria-label="Niveau visé">{levelLabel(objective.kind, objective.copies)}</output>
          <button type="button" aria-label="Plus d’exemplaires" disabled={objective.copies >= MAX_COPIES[objective.kind]} onclick={() => sim.setCopies(objective.id, objective.copies + 1)}>+</button>
        </div>

        {#if probability !== undefined}
          <div class="chance" style:--c={verdict.color}>
            <div class="bar"><i style:width="{Math.max(probability * 100, probability > 0 ? 2 : 0)}%"></i></div>
            <span>{formatPercent(probability)}</span>
          </div>
        {/if}
      </li>
    {/each}

    <li class="add-slot">
      {#if adding}
        <div class="menu" role="group" aria-label="Type d’objectif">
          <button type="button" onclick={() => add('character')}><span class="star">★</span> Personnage</button>
          <button type="button" onclick={() => add('weapon')}><span class="star">★</span> Arme</button>
          <button type="button" class="cancel" onclick={() => (adding = false)}>Annuler</button>
        </div>
      {:else}
        <button type="button" class="add" disabled={full} onclick={() => (adding = true)}>
          <span class="plus">+</span>
          <span>{full ? 'Maximum atteint' : 'Ajouter un objectif'}</span>
        </button>
      {/if}
    </li>
  </ol>
</section>

<style>
  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin-bottom: 6px;
  }
  .note {
    font-size: 13px;
  }
  .chain {
    container-type: inline-size;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .obj {
    display: grid;
    grid-template-columns: 34px minmax(104px, 0.8fr) auto minmax(120px, 1.4fr) auto;
    align-items: center;
    gap: 4px 18px;
    min-height: calc(var(--tap) + 10px);
    border-top: 1px solid var(--line);
    cursor: grab;
    transition:
      background 0.15s var(--ease),
      opacity 0.15s var(--ease);
  }
  .obj:hover {
    background: var(--veil);
  }
  .obj.dragging {
    opacity: 0.4;
  }
  .obj.over {
    background: var(--gold-wash);
    box-shadow: 0 -2px 0 var(--gold);
  }
  .top {
    display: contents;
  }
  .rank {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding-left: 4px;
    font-family: var(--font-display);
    font-size: 16px;
    color: var(--text-2);
  }
  .dot {
    flex: none;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--dot);
  }
  .tools {
    grid-row: 1;
    grid-column: 5;
    display: flex;
  }
  .tools button {
    width: var(--tap-s);
    height: var(--tap-s);
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--text-2);
    font-size: 20px;
    line-height: 1;
  }
  /* The list reads from top to bottom: the ‹ › arrows turn with it. */
  .tools button:not(.remove) {
    transform: rotate(90deg);
  }
  .tools button:hover:not(:disabled) {
    background: var(--veil);
    color: var(--text);
  }
  .tools button:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .kind {
    grid-row: 1;
    grid-column: 2;
    font-size: 15px;
    font-weight: 600;
  }
  .star {
    color: var(--gold);
  }
  .level {
    grid-row: 1;
    grid-column: 3;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .level output {
    min-width: 2.4ch;
    text-align: center;
    font-family: var(--font-display);
    font-size: 21px;
    font-weight: 600;
    line-height: 1.1;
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
  }
  .level button:hover:not(:disabled) {
    border-color: var(--gold);
    background: var(--gold-wash);
  }
  .level button:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .chance {
    grid-row: 1;
    grid-column: 4;
    display: flex;
    align-items: center;
    gap: 12px;
    font-weight: 600;
    color: var(--c);
  }
  .chance span {
    min-width: 6ch;
    text-align: right;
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
    background: var(--c);
    border-radius: 99px;
    transition: width 0.4s var(--ease);
  }
  .add-slot {
    border-top: 1px solid var(--line);
    padding-top: 10px;
  }
  .add,
  .menu button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: var(--tap);
    padding: 4px 16px;
    border-radius: 99px;
    border: 1px solid var(--line-strong);
    background: none;
    color: var(--text);
    font-size: 14px;
  }
  .add {
    border-style: dashed;
  }
  .add:hover:not(:disabled),
  .menu button:hover {
    border-color: var(--gold);
    background: var(--gold-wash);
  }
  .add:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .plus {
    font-size: 17px;
    line-height: 1;
    color: var(--gold);
  }
  .menu {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .menu .cancel {
    flex: none;
    border-color: transparent;
    color: var(--text-2);
  }
  @container (max-width: 590px) {
    .obj {
      grid-template-columns: 34px minmax(0, 1fr) auto;
      padding: 8px 0;
      gap: 6px 10px;
    }
    .tools {
      grid-column: 3;
    }
    .level {
      grid-row: 2;
      grid-column: 1 / 3;
    }
    .chance {
      grid-row: 2;
      grid-column: 3;
      min-width: 128px;
    }
  }
  @container (max-width: 275px) {
    .tools {
      grid-row: 3;
      grid-column: 1 / 4;
      justify-self: end;
    }
    .chance {
      min-width: 0;
    }
  }
</style>
