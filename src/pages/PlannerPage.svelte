<script lang="ts">
  import { follow } from '../components/follow'
  import { untrack } from 'svelte'
  import Emblem from '../components/Emblem.svelte'
  import MiniVerdict from '../components/MiniVerdict.svelte'
  import SituationPanel from '../components/SituationPanel.svelte'
  import ExtraTable from '../components/planner/ExtraTable.svelte'
  import IncomeCard from '../components/planner/IncomeCard.svelte'
  import PlannerVerdict from '../components/planner/PlannerVerdict.svelte'
  import ShareCard from '../components/planner/ShareCard.svelte'
  import SharedPlanNotice from '../components/planner/SharedPlanNotice.svelte'
  import Timeline from '../components/planner/Timeline.svelte'
  import WalletCard from '../components/planner/WalletCard.svelte'
  import WalletChart from '../components/planner/WalletChart.svelte'
  import { asEstimate, formatInteger } from '../lib/format'
  import { savePlanner } from '../lib/plannerData'
  import { history } from '../state/history.svelte'
  import { planner } from '../state/planner.svelte'

  // Remember the plan between visits.
  $effect(() => {
    savePlanner($state.snapshot(planner.data))
  })

  // Simulate again whenever something that matters to the result changes (not for a renamed objective, say).
  $effect(() => {
    void planner.inputKey
    untrack(() => planner.compute())
  })

  // Dates are counted from "now": refresh it when the page opens and when the tab comes back to the foreground.
  $effect(() => {
    planner.refreshNow()
    const onVisible = () => {
      if (document.visibilityState === 'visible') planner.refreshNow()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      planner.stop()
    }
  })

  // Tells whether the big percentage is on screen, so the floating mini verdict shows as soon as it is not.
  let verdictInView = $state(true)
  function watchVisibility(node: HTMLElement, callback: (visible: boolean) => void) {
    const observer = new IntersectionObserver(([entry]) => callback(entry.intersectionRatio > 0.5), { threshold: [0, 0.5, 1] })
    observer.observe(node.querySelector('[data-answer]') ?? node)
    return { destroy: () => observer.disconnect() }
  }

  let confirmReset = $state(false)
  let resetTimer: ReturnType<typeof setTimeout> | undefined
  function reset() {
    if (!confirmReset) {
      confirmReset = true
      resetTimer = setTimeout(() => (confirmReset = false), 3500)
      return
    }
    clearTimeout(resetTimer)
    confirmReset = false
    planner.reset()
  }

  function useHistory() {
    if (history.prefill && history.active) planner.applyHistory(history.prefill, history.active.name)
  }

  const miniSummary = $derived(
    `${planner.pending.length === 1 ? planner.name(planner.pending[0]) : `${planner.pending.length} objectifs`} · ${formatInteger(planner.budget.start)} vœux + revenu`,
  )
</script>

<MiniVerdict
  covered={verdictInView}
  probability={planner.hasObjectives && planner.result ? asEstimate(planner.result.all) : null}
  summary={miniSummary}
/>

<main>
  <div class="spread">
    <div class="leaf head">
      <h1>Planificateur</h1>
      <p>Atteindras-tu ce que tu vises avant la fin de chaque bannière ? Ton plan est joué des milliers de fois, avec ton revenu.</p>
    </div>

    <!-- before the answer: whose plan this is, and where my banners stand -->
    <div class="leaf start">
      <SharedPlanNotice />
      {#if planner.fromHistory}
        <div class="from-history" role="status">
          <button type="button" class="close" aria-label="Fermer ce message" onclick={() => planner.dismissHistoryNotice()}>×</button>
          <p>Situation de départ reprise de ton historique <b>({planner.fromHistory.source})</b>. Tu peux encore la modifier.</p>
          {#if planner.fromHistory.notes.length > 0}
            <ul>
              {#each planner.fromHistory.notes as note (note)}<li>{note}</li>{/each}
            </ul>
          {/if}
        </div>
      {:else if history.prefill && history.active}
        <button type="button" class="btn from-history-button" onclick={useHistory}>
          <span aria-hidden="true">↻</span> Reprendre ma situation depuis l’historique
          <small>{history.active.name}</small>
        </button>
      {/if}
    </div>

    <!-- left page: the answer, then the wishes it counts on -->
    <div class="leaf l">
      <div class="stack follow" use:follow>
        <div class="answer">
          {#if !planner.hasObjectives}
            <section class="empty">
              <Emblem />
              <h2>Aucun objectif</h2>
              <p>Ajoute un personnage ou une arme sur la phase où il sort, dans la frise<span class="stacked">{' '}ci-dessous</span>, pour voir tes chances.</p>
            </section>
          {:else if !planner.hasWork}
            <section class="empty" aria-live="polite">
              <Emblem />
              <h2>Tout est déjà atteint</h2>
              <p>D’après ta collection, tu as déjà tout ce que tu vises : rien à tirer. Monte le niveau visé d’un objectif pour voir tes chances.</p>
            </section>
          {:else if planner.result}
            <div use:watchVisibility={(visible) => (verdictInView = visible)}>
              <PlannerVerdict result={planner.result} />
            </div>
          {:else if planner.status === 'error'}
            <section class="empty" role="alert">
              <h2>Le calcul a échoué</h2>
              <p>{planner.errorMessage || 'Une erreur est survenue.'} Modifie ton plan pour réessayer.</p>
            </section>
          {:else}
            <section class="empty" aria-live="polite">
              <Emblem />
              <h2>Calcul en cours…</h2>
              <p>Ton plan est joué des milliers de fois.</p>
            </section>
          {/if}
        </div>
        <WalletCard />
        <IncomeCard />
      </div>
    </div>

    <!-- right page: what I aim at, phase after phase, then the counters of my banners -->
    <div class="leaf r">
      <div class="stack">
        <Timeline />
        <div class="panels">
          <SituationPanel
            hasCharacter={planner.hasCharacter}
            hasWeapon={planner.hasWeapon}
            character={planner.data.character}
            weapon={planner.data.weapon}
            onCharacter={(patch) => planner.setCharacter(patch)}
            onWeapon={(patch) => planner.setWeapon(patch)}
            emptyHint="Ajoute un objectif dans la frise : la situation de la bannière concernée (pity, garantie) s’affichera ici."
          />
        </div>
      </div>
    </div>

    <!-- below: the details of the answer -->
    {#if planner.hasObjectives && planner.result}
      <div class="leaf wide">
        <div class="pages">
          <div class="side"><ExtraTable result={planner.result} /></div>
          <div class="side"><WalletChart result={planner.result} /></div>
        </div>
      </div>
    {/if}

    <div class="leaf wide end">
      {#if planner.placed.length > 0}<ShareCard />{/if}
      <p class="reset-line">
        <button type="button" class="reset" class:armed={confirmReset} onclick={reset}>
          {confirmReset ? 'Confirmer : tout remettre à zéro' : 'Réinitialiser la page'}
        </button>
      </p>
    </div>
  </div>

  <footer class="foot">
    <p>
      Hypothèses : pour chaque phase, tu tires à la fin, avec tout ce que tu as accumulé, jusqu’à obtenir tes objectifs dans l’ordre indiqué ; si ta réserve est vide, l’objectif est manqué.
      Pity et garantie se poursuivent d’une phase à l’autre ; le point de destin de l’arme repart de zéro à chaque nouvelle bannière d’arme, mais pas la garantie « arme vedette » qui suit un 5★ permanent. Mêmes taux que la Simulation (montée du 5★ arme calée sur son taux officiel de 1,85 % :
      quelques points d’incertitude pour les armes ; 50/50 avec compteur de l’Éclat de radiance, selon le modèle de la communauté, non confirmé officiellement). Les résultats viennent de simulations : la marge d’erreur est affichée. Outil non officiel, sans lien avec HoYoverse. <a href="./THIRD_PARTY_NOTICES.txt" target="_blank" rel="noopener">Licences</a>
    </p>
  </footer>
</main>

<style>
  @media (min-width: 1081px) {
    .spread {
      grid-template-rows: auto auto 1fr;
    }
    .leaf.l {
      grid-row: 1 / 4;
    }
  }
</style>
