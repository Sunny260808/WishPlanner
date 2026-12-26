<script lang="ts">
  import CurveChart from '../components/CurveChart.svelte'
  import MiniVerdict from '../components/MiniVerdict.svelte'
  import ObjectiveChain from '../components/ObjectiveChain.svelte'
  import ObjectiveTable from '../components/ObjectiveTable.svelte'
  import ResourcesCard from '../components/ResourcesCard.svelte'
  import SituationPanel from '../components/SituationPanel.svelte'
  import Thresholds from '../components/Thresholds.svelte'
  import VerdictCard from '../components/VerdictCard.svelte'
  import { formatInteger } from '../lib/format'
  import { describePlan } from '../lib/labels'
  import { saveData } from '../lib/persistence'
  import { history } from '../state/history.svelte'
  import { sim } from '../state/simulation.svelte'

  // Remember the inputs between visits.
  $effect(() => {
    saveData($state.snapshot(sim.data))
  })

  // Tells whether the big verdict card is on screen, so the floating mini verdict only shows when it is not.
  let verdictInView = $state(true)
  function watchVisibility(node: HTMLElement, callback: (visible: boolean) => void) {
    const observer = new IntersectionObserver(
      ([entry]) => callback(entry.intersectionRatio > 0.2),
      { threshold: [0, 0.2, 0.5, 1] },
    )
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
    sim.reset()
  }

  function useHistory() {
    if (history.prefill && history.active) sim.applyHistory(history.prefill, history.active.name)
  }
</script>

<MiniVerdict
  covered={verdictInView}
  probability={sim.reading?.total ?? null}
  summary="{describePlan(sim.data.objectives)} · {formatInteger(sim.pulls)} vœux"
/>

<main class="page">
  <div class="title">
    <h1>Simulation de vœux</h1>
    <p>Est-ce réaliste d’obtenir ce que tu vises avec tes vœux ? Calcul exact, sans hasard.</p>
  </div>

  <div class="layout">
    <div class="chain"><ObjectiveChain /></div>

    <aside class="side">
      {#if sim.fromHistory}
        <div class="from-history" role="status">
          <button type="button" class="close" aria-label="Fermer ce message" onclick={() => sim.dismissHistoryNotice()}>×</button>
          <p>Situation de départ reprise de ton historique <b>({sim.fromHistory.source})</b>. Tu peux encore la modifier.</p>
          {#if sim.fromHistory.notes.length > 0}
            <ul>
              {#each sim.fromHistory.notes as note (note)}<li>{note}</li>{/each}
            </ul>
          {/if}
        </div>
      {:else if history.prefill && history.active}
        <button type="button" class="btn from-history-button" onclick={useHistory}>
          <span aria-hidden="true">↻</span> Reprendre ma situation depuis l’historique
          <small>{history.active.name}</small>
        </button>
      {/if}
      <SituationPanel
        hasCharacter={sim.hasCharacter}
        hasWeapon={sim.hasWeapon}
        character={sim.data.character}
        weapon={sim.data.weapon}
        onCharacter={(patch) => sim.setCharacter(patch)}
        onWeapon={(patch) => sim.setWeapon(patch)}
      />
      <ResourcesCard />
      <button type="button" class="reset" class:armed={confirmReset} onclick={reset}>
        {confirmReset ? 'Confirmer : tout remettre à zéro' : 'Réinitialiser la page'}
      </button>
    </aside>

    <div class="results">
      {#if sim.plan && sim.reading}
        <div use:watchVisibility={(visible) => (verdictInView = visible)}>
          <VerdictCard plan={sim.plan} reading={sim.reading} pulls={sim.pulls} />
        </div>
        <Thresholds thresholds={sim.plan.total.thresholds} pulls={sim.pulls} />
        <CurveChart
          plan={sim.plan}
          pulls={sim.pulls}
          ghost={sim.ghost}
          onpulls={(n) => sim.setPulls(n)}
          onfreeze={() => sim.freezeGhost()}
          onclearghost={() => sim.clearGhost()}
        />
        <ObjectiveTable plan={sim.plan} reading={sim.reading} pulls={sim.pulls} />
      {:else}
        <section class="card empty">
          <span class="spark">✦</span>
          <h2>Aucun objectif</h2>
          <p>Ajoute un personnage ou une arme dans « Mon plan » pour voir tes chances.</p>
        </section>
      {/if}
    </div>
  </div>

  <footer>
    <p>
      Probabilités calculées exactement à partir des taux de base du jeu. Hypothèses : montée du 5★ arme calée sur son taux
      officiel de 1,85 % (la forme exacte n’est pas publiée : pour les armes, compte quelques points d’incertitude, jusqu’à ≈ 3,5 points
      vers 70 vœux) ; 50/50 avec compteur de l’Éclat de radiance, selon le modèle de la communauté, non confirmé officiellement (≈ 55 %
      effectif). Outil non officiel, sans lien avec HoYoverse. <a href="./THIRD_PARTY_NOTICES.txt" target="_blank" rel="noopener">Licences</a>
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
    grid-template-areas:
      'chain chain'
      'side results';
    gap: 24px;
    margin-top: 26px;
    align-items: start;
  }
  .chain {
    grid-area: chain;
  }
  .side {
    grid-area: side;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  /* Only stick when the whole column fits on screen; otherwise its lower cards would be unreachable. */
  @media (min-width: 1021px) and (min-height: 1050px) {
    .side {
      position: sticky;
      top: 78px;
    }
  }
  .results {
    grid-area: results;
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
    padding: 56px 24px;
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
    max-width: 860px;
  }
  @media (max-width: 1020px) {
    .layout {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas:
        'chain'
        'side'
        'results';
    }
  }
</style>
