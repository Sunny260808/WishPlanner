<script lang="ts">
  // The default income, applied to every phase until a phase is adjusted on its own in the timeline.
  // No figure is guessed here: it starts at 0 and the player sets what they really earn.
  import { formatInteger } from '../../lib/format'
  import { MAX_FATES_PER_PHASE, MAX_PER_DAY, incomeInPulls } from '../../lib/plannerData'
  import { slotLength } from '../../lib/timeline'
  import { planner } from '../../state/planner.svelte'
  import NumberField from '../NumberField.svelte'

  // A typical full phase (the first one that has not started), to give the daily figure a scale: about 3 weeks.
  const phaseDays = $derived.by(() => {
    const full = planner.upcoming.find((slot) => slot.start > planner.now)
    return full ? Math.round(slotLength(full)) : 21
  })
  const perPhasePulls = $derived(incomeInPulls({ primogems: planner.data.perDay * phaseDays, fates: planner.data.fatesPerPhase }))
  const unset = $derived(planner.data.perDay === 0 && planner.data.fatesPerPhase === 0 && Object.keys(planner.data.overrides).length === 0)
  const edited = $derived(Object.keys(planner.data.overrides).length)
</script>

<section class="card" aria-labelledby="income-title">
  <h2 id="income-title" class="eyebrow">Mon revenu habituel</h2>

  <label class="label" for="income-day">Primogemmes gagnées par jour</label>
  <NumberField id="income-day" label="Primogemmes par jour" value={planner.data.perDay} min={0} max={MAX_PER_DAY} unit="/ jour" onchange={(n) => planner.setPerDay(n)} />

  <label class="label" for="income-fates">Destins entrelacés par phase</label>
  <NumberField
    id="income-fates"
    label="Destins entrelacés par phase"
    value={planner.data.fatesPerPhase}
    min={0}
    max={MAX_FATES_PER_PHASE}
    unit="/ phase"
    onchange={(n) => planner.setFatesPerPhase(n)}
  />

  {#if unset}
    <p class="notice" role="status">Aucun revenu renseigné : seule ta réserve d’aujourd’hui est comptée.</p>
  {:else}
    <p class="sum">Soit environ <strong>{formatInteger(perPhasePulls)} vœux</strong> sur une phase de {formatInteger(phaseDays)} jours.</p>
  {/if}
  <p class="hint">
    Compte tout ce que tu gagnes en moyenne : quêtes, Bénédiction, Abîme, événements, passe… Ton revenu change d’une version à
    l’autre ? Règle chaque phase séparément dans la frise.
    {#if edited > 0}<b>{formatInteger(edited)} phase{edited > 1 ? 's' : ''} réglée{edited > 1 ? 's' : ''} à la main.</b>{/if}
  </p>
</section>

<style>
  .label {
    display: block;
    font-size: 13px;
    color: var(--text-2);
    margin: 14px 0 7px;
  }
  .sum {
    margin-top: 12px;
    font-size: 13px;
    color: var(--text-2);
  }
  .sum strong {
    color: var(--gold-3);
    font-weight: 600;
  }
  .hint {
    margin-top: 10px;
    font-size: 12.5px;
    color: var(--text-3);
    line-height: 1.5;
  }
  .hint b {
    color: var(--text-2);
    font-weight: 600;
  }
  .notice {
    margin-top: 12px;
    padding: 9px 12px;
    border-radius: var(--radius-s);
    border: 1px dashed rgba(242, 187, 75, 0.45);
    background: var(--gold-wash);
    font-size: 12.5px;
    color: var(--gold-3);
  }
</style>
