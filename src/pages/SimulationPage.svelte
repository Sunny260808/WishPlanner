<script lang="ts">
  import { follow } from '../components/follow'
  import Emblem from '../components/Emblem.svelte'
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

<main>
  <div class="spread">
    <div class="leaf head">
      <h1>Simulation de vœux</h1>
      <p>Est-ce réaliste d’obtenir ce que tu vises avec tes vœux ? Calcul exact, sans hasard.</p>
    </div>

    <!-- left page: the answer -->
    <div class="leaf l">
      <div class="answer fill">
        <div class="follow" use:follow>
          {#if sim.plan && sim.reading}
            <div use:watchVisibility={(visible) => (verdictInView = visible)}>
              <VerdictCard plan={sim.plan} reading={sim.reading} pulls={sim.pulls} />
            </div>
          {:else}
            <section class="empty">
              <Emblem />
              <h2>Aucun objectif</h2>
              <p>Ajoute un personnage ou une arme dans « Mon plan » pour voir tes chances.</p>
            </section>
          {/if}
        </div>
      </div>
    </div>

    <!-- right page: what I aim at, what I have, where my banners stand -->
    <div class="leaf r">
      <div class="stack">
        <ObjectiveChain />
        <ResourcesCard />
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
        <div class="panels">
          <SituationPanel
            hasCharacter={sim.hasCharacter}
            hasWeapon={sim.hasWeapon}
            character={sim.data.character}
            weapon={sim.data.weapon}
            onCharacter={(patch) => sim.setCharacter(patch)}
            onWeapon={(patch) => sim.setWeapon(patch)}
          />
        </div>
      </div>
    </div>

    <!-- below: the details of the answer -->
    {#if sim.plan && sim.reading}
      <div class="leaf wide">
        <div class="pages">
          <div class="side">
            <Thresholds thresholds={sim.plan.total.thresholds} pulls={sim.pulls} />
            <ObjectiveTable plan={sim.plan} reading={sim.reading} pulls={sim.pulls} />
          </div>
          <div class="side">
            <CurveChart
              plan={sim.plan}
              pulls={sim.pulls}
              ghost={sim.ghost}
              onpulls={(n) => sim.setPulls(n)}
              onfreeze={() => sim.freezeGhost()}
              onclearghost={() => sim.clearGhost()}
            />
          </div>
        </div>
      </div>
    {/if}

    <div class="leaf wide end">
      <p class="reset-line">
        <button type="button" class="reset" class:armed={confirmReset} onclick={reset}>
          {confirmReset ? 'Confirmer : tout remettre à zéro' : 'Réinitialiser la page'}
        </button>
      </p>
    </div>
  </div>

  <footer class="foot">
    <p>
      Probabilités calculées exactement à partir des taux de base du jeu. Hypothèses : montée du 5★ arme calée sur son taux
      officiel de 1,85 % (la forme exacte n’est pas publiée : pour les armes, compte quelques points d’incertitude, jusqu’à ≈ 3,5 points
      vers 70 vœux) ; 50/50 avec compteur de l’Éclat de radiance, selon le modèle de la communauté, non confirmé officiellement (≈ 55 %
      effectif). Outil non officiel, sans lien avec HoYoverse. <a href="./THIRD_PARTY_NOTICES.txt" target="_blank" rel="noopener">Licences</a>
    </p>
  </footer>
</main>
