<script lang="ts">
  import BackupCard from '../components/history/BackupCard.svelte'
  import CollectionPanel from '../components/history/CollectionPanel.svelte'
  import FiveStarList from '../components/history/FiveStarList.svelte'
  import ImportPanel from '../components/history/ImportPanel.svelte'
  import LuckReport from '../components/history/LuckReport.svelte'
  import ProfileBar from '../components/history/ProfileBar.svelte'
  import SituationCards from '../components/history/SituationCards.svelte'
  import { CALENDAR_END } from '../data/calendar'
  import { history } from '../state/history.svelte'

  const calendarEnd = new Date(CALENDAR_END).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
</script>

<main class="page">
  <div class="title">
    <h1>Historique</h1>
    <p>Importe ton historique de vœux pour partir de ta vraie situation et voir si la chance t’a souri. Tout reste dans ton navigateur.</p>
  </div>

  <div class="stack">
    {#if history.data.profiles.length > 0}<ProfileBar />{/if}
    <ImportPanel />
    {#if history.active && history.analysis && history.analysis.totalPulls === 0}
      <section class="card empty">
        <span class="spark">✦</span>
        <h2>« {history.active.name} » n’a pas encore d’historique</h2>
        <p>Importe un fichier ci-dessus pour voir où tu en es.</p>
      </section>
    {/if}
    <CollectionPanel />
    <SituationCards />
    <FiveStarList />
    <LuckReport />
    <BackupCard />
  </div>

  <footer>
    <p>
      Données de bannières : TeyvatGuide (MIT), calendrier embarqué jusqu’au {calendarEnd}. Noms et objets : genshin-db (MIT). Les compteurs sont déduits de ton historique
      de vœux ; ce que le jeu ne laisse pas voir (compteur de l’Éclat de radiance, point de destin) est signalé comme estimé. Outil non
      officiel, sans lien avec HoYoverse. <a href="./THIRD_PARTY_NOTICES.txt" target="_blank" rel="noopener">Licences</a>
    </p>
  </footer>
</main>

<style>
  .page {
    max-width: 1020px;
    margin: 0 auto;
    padding: 30px clamp(16px, 3vw, 36px) 72px;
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
    max-width: 720px;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 22px;
    margin-top: 26px;
  }
  .empty {
    text-align: center;
    padding: 40px 24px;
  }
  .empty .spark {
    font-size: 26px;
    color: var(--gold);
  }
  .empty h2 {
    font-family: var(--font-display);
    font-size: 22px;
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
</style>
