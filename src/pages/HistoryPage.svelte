<script lang="ts">
  import { follow } from '../components/follow'
  import Emblem from '../components/Emblem.svelte'
  import BackupCard from '../components/history/BackupCard.svelte'
  import CollectionPanel from '../components/history/CollectionPanel.svelte'
  import FiveStarList from '../components/history/FiveStarList.svelte'
  import ImportPanel from '../components/history/ImportPanel.svelte'
  import LuckReport from '../components/history/LuckReport.svelte'
  import ProfileBar from '../components/history/ProfileBar.svelte'
  import SituationCards from '../components/history/SituationCards.svelte'
  import ToCheck from '../components/history/ToCheck.svelte'
  import { CALENDAR_END } from '../data/calendar'
  import { history } from '../state/history.svelte'

  const calendarEnd = new Date(CALENDAR_END).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

  /** Something to read on the left page. */
  const known = $derived(!!history.analysis && history.analysis.totalPulls > 0)
</script>

<main>
  <div class="spread">
    <div class="leaf head">
      <h1>Historique</h1>
      <p>Importe ton historique de vœux pour partir de ta vraie situation et voir si la chance t’a souri. Tout reste dans ton navigateur.</p>
    </div>

    <!-- before the answer: whose history, from which file -->
    <div class="leaf start">
      {#if history.data.profiles.length > 0}<ProfileBar />{/if}
      <ToCheck />
      <ImportPanel />
    </div>

    <!-- left page: where I stand, then what my luck was -->
    <div class="leaf l" class:blank={!known && !history.active}>
      {#if known}
        <div class="stack follow" use:follow>
          <div class="answer"><SituationCards /></div>
          <div class="inset"><LuckReport /></div>
        </div>
      {:else}
        <div class="answer fill opening">
          <section class="empty">
            <Emblem />
            {#if history.active}
              <h2>« {history.active.name} » n’a pas encore d’historique</h2>
              <p>Importe un fichier<span class="stacked">{' '}ci-dessus</span> pour voir où tu en es.</p>
            {/if}
          </section>
        </div>
      {/if}
    </div>

    <!-- right page: what the history holds -->
    <div class="leaf r">
      {#if known}<div class="list"><FiveStarList /></div>{/if}
    </div>

    <!-- below: what I own -->
    <div class="leaf wide"><CollectionPanel /></div>

    <div class="leaf wide end"><BackupCard /></div>
  </div>

  <footer class="foot">
    <p>
      Données de bannières : TeyvatGuide (MIT), calendrier embarqué jusqu’au {calendarEnd}. Noms et objets : genshin-db (MIT). Les compteurs sont déduits de ton historique
      de vœux ; ce que le jeu ne laisse pas voir (compteur de l’Éclat de radiance, point de destin) est signalé comme estimé. Outil non
      officiel, sans lien avec HoYoverse. <a href="./THIRD_PARTY_NOTICES.txt" target="_blank" rel="noopener">Licences</a>
    </p>
  </footer>
</main>

<style>
  .inset {
    padding: 12px 18px 0;
  }
  /* the first page of the book: its emblem in the middle of the frame */
  .opening {
    display: grid;
    align-content: center;
  }
  .list {
    height: 100%;
    margin-top: 12px;
  }
  @media (max-width: 720px) {
    .inset,
    .list {
      padding-inline: 6px;
    }
  }
  @media (max-width: 1080px) {
    /* nothing to say yet: on one column the page goes straight on */
    .leaf.l.blank {
      display: none;
    }
  }
  @media (min-width: 1081px) {
    .spread {
      grid-template-rows: auto auto 1fr;
    }
    .leaf.l {
      grid-row: 1 / 4;
    }
  }
</style>
