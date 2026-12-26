<script lang="ts">
  import { untrack } from 'svelte'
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

  // Tells whether the big verdict card is on screen, so the floating mini verdict only shows when it is not.
  let verdictInView = $state(true)
  function watchVisibility(node: HTMLElement, callback: (visible: boolean) => void) {
    const observer = new IntersectionObserver(([entry]) => callback(entry.intersectionRatio > 0.2), { threshold: [0, 0.2, 0.5, 1] })
    observer.observe(node)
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

<main class="page">
  <div class="title">
    <h1>Planificateur</h1>
    <p>Atteindras-tu ce que tu vises avant la fin de chaque bannière ? Ton plan est joué des milliers de fois, avec ton revenu.</p>
  </div>

  <SharedPlanNotice />

  <div class="layout">
    <aside class="side">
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
      <WalletCard />
      <IncomeCard />
      <SituationPanel
        hasCharacter={planner.hasCharacter}
        hasWeapon={planner.hasWeapon}
        character={planner.data.character}
        weapon={planner.data.weapon}
        onCharacter={(patch) => planner.setCharacter(patch)}
        onWeapon={(patch) => planner.setWeapon(patch)}
        emptyHint="Ajoute un objectif dans la frise : la situation de la bannière concernée (pity, garantie) s’affichera ici."
      />
      {#if planner.placed.length > 0}<ShareCard />{/if}
      <button type="button" class="reset" class:armed={confirmReset} onclick={reset}>
        {confirmReset ? 'Confirmer : tout remettre à zéro' : 'Réinitialiser la page'}
      </button>
    </aside>

    <div class="results">
      {#if planner.hasObjectives && !planner.hasWork}
        <section class="card empty" aria-live="polite">
          <span class="spark">✦</span>
          <h2>Tout est déjà atteint</h2>
          <p>D’après ta collection, tu as déjà tout ce que tu vises : rien à tirer. Monte le niveau visé d’un objectif pour voir tes chances.</p>
        </section>
      {:else if planner.hasObjectives && planner.result}
        <div use:watchVisibility={(visible) => (verdictInView = visible)}>
          <PlannerVerdict result={planner.result} />
        </div>
      {:else if planner.hasObjectives && planner.status === 'error'}
        <section class="card empty" role="alert">
          <h2>Le calcul a échoué</h2>
          <p>{planner.errorMessage || 'Une erreur est survenue.'} Modifie ton plan pour réessayer.</p>
        </section>
      {:else if planner.hasObjectives}
        <section class="card empty" aria-live="polite">
          <span class="spark">✦</span>
          <h2>Calcul en cours…</h2>
          <p>Ton plan est joué des milliers de fois.</p>
        </section>
      {:else}
        <section class="card empty">
          <span class="spark">✦</span>
          <h2>Aucun objectif</h2>
          <p>Ajoute un personnage ou une arme sur la phase où il sort, dans la frise ci-dessous, pour voir tes chances.</p>
        </section>
      {/if}

      <Timeline />

      {#if planner.hasObjectives && planner.result}
        <ExtraTable result={planner.result} />
        <WalletChart result={planner.result} />
      {/if}
    </div>
  </div>

  <footer>
    <p>
      Hypothèses : pour chaque phase, tu tires à la fin, avec tout ce que tu as accumulé, jusqu’à obtenir tes objectifs dans l’ordre indiqué ; si ta réserve est vide, l’objectif est manqué.
      Pity et garantie se poursuivent d’une phase à l’autre ; le point de destin de l’arme repart de zéro à chaque nouvelle bannière d’arme, mais pas la garantie « arme vedette » qui suit un 5★ permanent. Mêmes taux que la Simulation (montée du 5★ arme calée sur son taux officiel de 1,85 % :
      quelques points d’incertitude pour les armes ; 50/50 avec compteur de l’Éclat de radiance, selon le modèle de la communauté, non confirmé officiellement). Les résultats viennent de simulations : la marge d’erreur est affichée. Outil non officiel, sans lien avec HoYoverse. <a href="./THIRD_PARTY_NOTICES.txt" target="_blank" rel="noopener">Licences</a>
    </p>
  </footer>
</main>

<style>
  .page {
    max-width: 1320px;
    margin: 0 auto;
    padding: 30px clamp(16px, 3vw, 36px) 96px; /* bottom room for the floating mini verdict */
  }
  .title h1 {
    font-family: var(--font-display);
    font-size: clamp(28px, 4vw, 38px);
    font-weight: 600;
    letter-spacing: 0.005em;
    background: linear-gradient(180deg, var(--gold-3), var(--gold));
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    width: fit-content;
  }
  .title p {
    margin-top: 4px;
    color: var(--text-2);
  }
  .layout {
    display: grid;
    grid-template-columns: 350px minmax(0, 1fr);
    gap: 24px;
    margin-top: 26px;
    align-items: start;
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .results {
    display: flex;
    flex-direction: column;
    gap: 22px;
    min-width: 0;
  }
  .from-history-button {
    flex-direction: column;
    gap: 2px;
    padding: 10px 14px;
    border-style: dashed;
  }
  .from-history-button small {
    color: var(--text-3);
    font-size: 12px;
  }
  .from-history {
    position: relative;
    padding: 12px 36px 12px 14px;
    border-radius: var(--radius-m);
    border: 1px solid rgba(242, 187, 75, 0.35);
    background: var(--gold-wash);
    font-size: 13px;
    color: var(--text-2);
  }
  .from-history b {
    color: var(--gold-3);
    font-weight: 600;
  }
  .from-history ul {
    margin: 8px 0 0;
    padding-left: 18px;
    color: var(--text-3);
    font-size: 12.5px;
  }
  .from-history .close {
    position: absolute;
    top: 6px;
    right: 8px;
    width: 26px;
    height: 26px;
    border: 0;
    background: none;
    color: var(--text-3);
    font-size: 18px;
    line-height: 1;
    border-radius: 8px;
  }
  .from-history .close:hover {
    color: var(--text);
    background: rgba(255, 255, 255, 0.07);
  }
  .reset {
    align-self: center;
    background: none;
    border: 0;
    color: var(--text-3);
    font-size: 12.5px;
    padding: 6px 10px;
    border-radius: 8px;
  }
  .reset:hover {
    color: var(--text-2);
    background: rgba(255, 255, 255, 0.05);
  }
  .reset.armed {
    color: var(--unlikely);
    background: rgba(239, 106, 94, 0.12);
  }
  .empty {
    text-align: center;
    padding: 44px 24px;
  }
  .empty .spark {
    font-size: 28px;
    color: var(--gold);
  }
  .empty h2 {
    font-family: var(--font-display);
    font-size: 26px;
    margin: 6px 0 4px;
  }
  .empty p {
    color: var(--text-2);
  }
  footer {
    margin-top: 44px;
    padding-top: 18px;
    border-top: 1px solid var(--line);
    font-size: 12.5px;
    line-height: 1.6;
    color: var(--text-3);
    max-width: 900px;
  }
  @media (max-width: 1020px) {
    .layout {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
