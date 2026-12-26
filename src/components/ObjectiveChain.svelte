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

<section aria-labelledby="plan-title">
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
    gap: 6px 16px;
    margin-bottom: 12px;
  }
  .note {
    font-size: 12.5px;
  }
  .chain {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 14px 30px;
    align-items: stretch;
  }
  .obj {
    position: relative;
    width: 176px;
    padding: 12px 14px 12px;
    border-radius: var(--radius-l);
    border: 1px solid rgba(242, 187, 75, 0.38);
    background: linear-gradient(180deg, rgba(34, 42, 84, 0.85), rgba(17, 22, 46, 0.92));
    box-shadow: var(--shadow-card);
    cursor: grab;
    transition:
      border-color 0.15s var(--ease),
      transform 0.15s var(--ease),
      opacity 0.15s var(--ease);
  }
  .obj:hover {
    border-color: rgba(255, 215, 122, 0.7);
  }
  .obj:not(.last)::after {
    content: '›';
    position: absolute;
    right: -22px;
    top: 50%;
    transform: translateY(-50%);
    font-size: 24px;
    color: var(--gold);
    opacity: 0.8;
  }
  .obj.dragging {
    opacity: 0.4;
    transform: scale(0.97);
  }
  .obj.over {
    border-color: var(--gold-2);
    box-shadow:
      0 0 0 3px rgba(242, 187, 75, 0.25),
      var(--shadow-card);
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 22px;
  }
  .rank {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-3);
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--dot);
    box-shadow: 0 0 8px var(--dot);
  }
  .tools {
    display: flex;
    gap: 2px;
    opacity: 0;
    transition: opacity 0.15s var(--ease);
  }
  .obj:hover .tools,
  .obj:focus-within .tools {
    opacity: 1;
  }
  .tools button {
    width: 22px;
    height: 22px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text-3);
    font-size: 16px;
    line-height: 1;
  }
  .tools button:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.08);
    color: var(--text);
  }
  .tools button:disabled {
    opacity: 0.25;
    cursor: default;
  }
  .tools .remove:hover {
    color: var(--unlikely);
  }
  .kind {
    margin-top: 2px;
    font-size: 12px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-2);
  }
  .star {
    color: var(--gold);
  }
  .level {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 4px 0 8px;
  }
  .level output {
    font-family: var(--font-display);
    font-size: 38px;
    font-weight: 600;
    line-height: 1.1;
    background: linear-gradient(180deg, var(--gold-3), var(--gold));
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .level button {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 1px solid var(--line-strong);
    background: rgba(255, 255, 255, 0.03);
    color: var(--text-2);
    font-size: 17px;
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
    align-items: center;
    gap: 10px;
    font-size: 13px;
    font-weight: 600;
    color: var(--c);
  }
  .bar {
    flex: 1;
    height: 4px;
    border-radius: 99px;
    background: rgba(255, 255, 255, 0.08);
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
    display: flex;
    min-width: 176px;
  }
  .add,
  .menu {
    width: 100%;
    min-height: 132px;
    border-radius: var(--radius-l);
  }
  .add {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border: 1.5px dashed var(--line-strong);
    background: rgba(255, 255, 255, 0.015);
    color: var(--text-2);
    font-size: 13px;
    transition: all 0.15s var(--ease);
  }
  .add:hover:not(:disabled) {
    border-color: var(--gold);
    color: var(--gold-3);
    background: var(--gold-wash);
  }
  .add:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .plus {
    font-size: 28px;
    line-height: 1;
    color: var(--gold);
  }
  .menu {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px;
    border: 1px solid var(--line-strong);
    background: rgba(17, 22, 46, 0.9);
  }
  .menu button {
    flex: 1;
    border: 1px solid var(--line);
    border-radius: var(--radius-m);
    background: rgba(255, 255, 255, 0.03);
    color: var(--text);
    font-size: 14px;
    transition: all 0.15s var(--ease);
  }
  .menu button:hover {
    border-color: var(--gold);
    background: var(--gold-wash);
  }
  .menu .cancel {
    flex: none;
    padding: 4px;
    font-size: 12px;
    color: var(--text-3);
    border-color: transparent;
    background: none;
  }
  @media (max-width: 560px) {
    .obj {
      width: calc(50% - 15px);
      min-width: 150px;
    }
    .obj:not(.last)::after {
      display: none;
    }
  }
</style>
