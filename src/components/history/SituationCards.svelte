<script lang="ts">
  // Where the profile stands right now on each banner, and the explicit button that hands it to the Simulation.
  import { formatDay, formatInteger } from '../../lib/format'
  import { PITY_SCALE, pityHint } from '../../lib/pity'
  import { history } from '../../state/history.svelte'
  import { router } from '../../state/router.svelte'
  import { sim } from '../../state/simulation.svelte'
  import PityGauge from '../PityGauge.svelte'

  const analysis = $derived(history.analysis)
  /** The most recent pull on any banner (times are fixed-width text, so sorting them as text is sorting by date). */
  const lastTime = $derived(
    history.active
      ? Object.values(history.active.banners)
          .filter((pulls) => pulls.length > 0)
          .map((pulls) => pulls[pulls.length - 1].time)
          .sort()
          .pop()
      : undefined,
  )

  function useInSimulation() {
    if (!history.prefill || !history.active) return
    sim.applyHistory(history.prefill, history.active.name)
    router.go('simulation')
  }
</script>

{#if analysis && history.active}
  <section aria-labelledby="situation-title">
    <div class="section-head">
      <h2 id="situation-title" class="eyebrow">Ma situation actuelle</h2>
      <span class="muted">
        {formatInteger(analysis.totalPulls)} vœux au total{#if lastTime}{' '}
          · dernier vœu le {formatDay(lastTime)}{/if}
      </span>
    </div>

    <div class="cards">
      <article>
        <h3>Bannière personnage</h3>
        <p class="big">
          {#if !analysis.character.pityIsExact}<span class="atleast" title={analysis.character.unrecognisedSinceFive > 0 ? 'Des vœux récents portent sur un objet inconnu du site : le compteur réel peut être différent.' : 'Aucun 5★ dans l’historique : le compteur réel est peut-être plus haut.'}>au moins</span>{/if}
          <strong>{analysis.character.currentPity}</strong>
          <span class="of">/ {PITY_SCALE.character.hard}</span>
        </p>
        <PityGauge value={analysis.character.currentPity} soft={PITY_SCALE.character.soft} hard={PITY_SCALE.character.hard} />
        <p class="hint">{pityHint('character', Math.min(PITY_SCALE.character.hard - 1, analysis.character.currentPity))}</p>
        <ul class="chips">
          <li class:good={analysis.character.state.guaranteed}>
            {analysis.character.state.guaranteed ? 'Prochain 5★ garanti' : 'Prochain 5★ : 50/50'}
            {#if analysis.character.fiveStars.length === 0}<small>non vérifiable</small>{/if}
          </li>
          {#if analysis.character.state.lost > 0}
            <li title="Compteur caché de l’Éclat de radiance, déduit de ton historique.">
              {analysis.character.state.lost} 50/50 perdu{analysis.character.state.lost > 1 ? 's' : ''} d’affilée <small>estimé</small>
            </li>
          {/if}
          {#if analysis.character.unrecognised > 0}
            <li class="warn">{analysis.character.unrecognised} vœux non identifiés</li>
          {/if}
        </ul>
      </article>

      <article>
        <h3>Bannière arme</h3>
        <p class="big">
          {#if !analysis.weapon.pityIsExact}<span class="atleast" title={analysis.weapon.unrecognisedSinceFive > 0 ? 'Des vœux récents portent sur un objet inconnu du site : le compteur réel peut être différent.' : 'Aucun 5★ dans l’historique : le compteur réel est peut-être plus haut.'}>au moins</span>{/if}
          <strong>{analysis.weapon.currentPity}</strong>
          <span class="of">/ {PITY_SCALE.weapon.hard}</span>
        </p>
        <PityGauge value={analysis.weapon.currentPity} soft={PITY_SCALE.weapon.soft} hard={PITY_SCALE.weapon.hard} />
        <p class="hint">{pityHint('weapon', Math.min(PITY_SCALE.weapon.hard - 1, analysis.weapon.currentPity))}</p>
        <ul class="chips">
          <li class:good={analysis.weapon.state.fatePoints === 1}>
            Point de destin : {analysis.weapon.state.fatePoints} / 1
            {#if !analysis.weapon.state.fateIsCertain}<small>à confirmer</small>{/if}
          </li>
          <li class:good={analysis.weapon.state.guaranteed} title="Après un 5★ arme permanent, le suivant est une arme vedette. Cette garantie reste d’une bannière à l’autre.">
            {analysis.weapon.state.guaranteed ? 'Prochain 5★ : arme vedette garantie' : 'Prochain 5★ : 75 % vedette'}
            {#if !analysis.weapon.state.guaranteeIsCertain}<small>à confirmer</small>{/if}
          </li>
          {#if analysis.weapon.unrecognised > 0}
            <li class="warn">{analysis.weapon.unrecognised} vœux non identifiés</li>
          {/if}
        </ul>
        <p class="hint">Les points de destin repartent de zéro à chaque nouvelle bannière d’armes.</p>
      </article>
    </div>

    <p class="others muted">
      Bannière permanente : {analysis.standard.pulls > 0 ? `${analysis.standard.currentPity} vœux depuis le dernier 5★` : 'aucun vœu'}
      {#if analysis.chronicledPulls > 0}· Chroniques : {formatInteger(analysis.chronicledPulls)} vœux{/if}
      {#if analysis.beginnerPulls > 0}· Débutant : {formatInteger(analysis.beginnerPulls)} vœux{/if}
    </p>

    <div class="use">
      <button type="button" class="btn gold" onclick={useInSimulation}>Utiliser dans ma simulation</button>
      <span class="muted">Rien ne change dans ta simulation tant que tu ne cliques pas ; tu pourras tout modifier ensuite.</span>
    </div>
  </section>
{/if}

<style>
  .section-head {
    font-size: 13px;
  }
  .section-head .muted {
    display: block;
    margin-top: 2px;
    padding-left: 22px;
  }
  article {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  article > :global(*) {
    grid-column: 1 / -1;
  }
  article > h3 {
    grid-column: 1;
  }
  article > .big {
    grid-row: 1;
    grid-column: 2;
  }
  h3 {
    font-family: var(--font-display);
    font-size: 17px;
    font-weight: 600;
    color: var(--gold-3);
  }
  .big {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }
  .big strong {
    font-family: var(--font-display);
    font-size: 34px;
    line-height: 1.05;
    font-weight: 600;
    color: var(--text);
  }
  .of {
    color: var(--text-3);
    font-size: 16px;
  }
  .atleast {
    font-size: 14px;
    color: var(--text-2);
    cursor: help;
  }
  .hint {
    margin-top: 4px;
    font-size: 13px;
    color: var(--text-3);
    line-height: 1.45;
  }
  .chips {
    list-style: none;
    margin: 8px 0 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chips li {
    padding: 2px 9px;
    border-radius: 3px;
    background: var(--veil);
    font-size: 13px;
    color: var(--text-2);
  }
  .chips li.good {
    background: color-mix(in srgb, var(--safe) 10%, transparent);
    color: var(--good-tx);
  }
  .chips li.warn {
    color: var(--risky);
  }
  .chips small {
    margin-left: 6px;
    font-size: 13px;
    color: var(--text-3);
  }
  .others {
    margin-top: 14px;
    padding-top: 10px;
    border-top: 1px solid var(--line);
    font-size: 13px;
  }
  .use {
    display: flex;
    align-items: center;
    flex-direction: column;
    text-align: center;
    gap: 6px;
    margin-top: 12px;
    font-size: 13px;
  }
  /* A tablet is wide enough for the two banners side by side. */
  @media (min-width: 721px) and (max-width: 1080px) {
    .cards {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0 36px;
      align-items: start;
    }
  }
</style>
