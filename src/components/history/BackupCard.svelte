<script lang="ts">
  // Save everything to a file, and restore it: the data otherwise only exists in this browser.
  import { BackupError, MAX_BACKUP_BYTES, readBackup, sinceLastBackup, type Backup } from '../../lib/backup'
  import { backups, type RestoreChoice } from '../../state/backup.svelte'
  import { history } from '../../state/history.svelte'

  let chosen = $state.raw<Backup | null>(null)
  let problem = $state('')
  let message = $state('')
  let simulation = $state(true)
  let planner = $state(true)
  let profiles = $state<RestoreChoice['profiles']>('add')
  let confirmReplace = $state(false)

  const since = $derived(sinceLastBackup(backups.lastBackup))
  const erases = $derived(profiles === 'replace' && history.data.profiles.length > 0 && chosen?.history != null)
  const nothing = $derived(!chosen || !((simulation && chosen.simulation) || (planner && chosen.planner) || (profiles !== 'none' && chosen.history)))

  function save() {
    const file = backups.save()
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([file.text], { type: 'application/json' }))
    link.download = file.name
    link.click()
    // Revoked a little later: some browsers start the download after the click returns.
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    message = `Fichier « ${file.name} » préparé : il se trouve dans tes téléchargements.`
  }

  async function pick(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = '' // so that the same file can be picked again
    if (!file) return
    chosen = null
    problem = ''
    message = ''
    confirmReplace = false
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new BackupError('Ce fichier est trop gros pour être une sauvegarde.')
      chosen = readBackup(await file.text())
      simulation = true
      planner = true
      profiles = 'add'
    } catch (error) {
      problem = error instanceof BackupError ? error.message : 'Ce fichier n’a pas pu être lu.'
    }
  }

  function restore() {
    if (!chosen) return
    if (erases && !confirmReplace) {
      confirmReplace = true
      return
    }
    const outcome = backups.restore(chosen, { simulation, planner, profiles })
    const parts = ['Restauration faite.']
    const merged = outcome.merged
    if (merged) {
      if (merged.added > 0) parts.push(`${merged.added} profil(s) ajouté(s).`)
      if (merged.same > 0) parts.push(`${merged.same} profil(s) déjà présent(s).`)
      if (merged.full > 0) parts.push(`${merged.full} profil(s) non ajouté(s) : la limite est atteinte.`)
    }
    if (!outcome.saved) parts.push('Attention : le navigateur a refusé d’enregistrer les profils (stockage plein ou bloqué).')
    message = parts.join(' ')
    chosen = null
    confirmReplace = false
  }

  function undo() {
    backups.undo()
    message = 'Restauration annulée : tu retrouves tes données d’avant.'
  }

  const day = (date: Date) => date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
</script>

<section class="pages backup">
  <div class="side">
  <h2 class="eyebrow">Sauvegarde de mes données</h2>
  <p>
    Simulation, plan et profils ne sont enregistrés que dans ce navigateur. Un fichier de sauvegarde permet de ne pas les perdre
    et de les emporter sur un autre appareil.
  </p>
  <p class="muted">{since ? `Dernière sauvegarde : ${since}.` : 'Aucune sauvegarde faite depuis ce navigateur.'}</p>

  </div>
  <div class="side">
  <div class="actions">
    <button type="button" class="btn gold" onclick={save}>Sauvegarder mes données</button>
    <label class="btn file">
      Restaurer un fichier
      <input class="sr-only" type="file" accept=".json,application/json" onchange={pick} />
    </label>
  </div>
  <p class="muted">Le fichier contient tes historiques de vœux (jamais ton UID) : garde-le pour toi.</p>

  {#if problem}<p class="problem" role="alert">{problem}</p>{/if}

  {#if chosen}
    <fieldset>
      <legend>{chosen.date ? `Sauvegarde du ${day(chosen.date)}` : 'Sauvegarde'} : que veux-tu restaurer ?</legend>
      {#if chosen.simulation}
        <label><input type="checkbox" bind:checked={simulation} /> La page Simulation (remplace l’actuelle)</label>
      {/if}
      {#if chosen.planner}
        <label>
          <input type="checkbox" bind:checked={planner} />
          Le Planificateur, {chosen.planner.objectives.length} objectif(s) (remplace l’actuel)
        </label>
      {/if}
      {#if chosen.history}
        <p>Profils du fichier : {chosen.history.profiles.map((p) => p.name).join(', ')}</p>
        <label><input type="radio" bind:group={profiles} value="add" onchange={() => (confirmReplace = false)} /> Les ajouter aux miens, sans rien effacer</label>
        <label><input type="radio" bind:group={profiles} value="replace" /> Remplacer tous mes profils par ceux du fichier</label>
        <label><input type="radio" bind:group={profiles} value="none" onchange={() => (confirmReplace = false)} /> Ne pas toucher à mes profils</label>
      {/if}
      {#if chosen.unreadable > 0}
        <p class="problem">{chosen.unreadable} profil(s) de ce fichier sont abîmés et ne seront pas repris.</p>
      {/if}
      <div class="actions">
        <button type="button" class="btn gold" class:armed={confirmReplace && erases} disabled={nothing} onclick={restore}>
          {confirmReplace && erases ? 'Confirmer : remplacer mes profils' : 'Restaurer'}
        </button>
        <button type="button" class="btn" onclick={() => (chosen = null)}>Annuler</button>
      </div>
    </fieldset>
  {/if}

  <p class="done" role="status">{message}</p>
  {#if backups.before}
    <div class="actions"><button type="button" class="btn" onclick={undo}>Annuler la restauration</button></div>
  {/if}
  </div>
</section>

<style>
  .backup {
    font-size: 14px;
    color: var(--text-2);
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .muted {
    font-size: 13px;
  }
  .file {
    cursor: pointer;
  }
  .file:focus-within {
    outline: 2px solid var(--gold-2);
    outline-offset: 2px;
  }
  .btn:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .armed {
    color: var(--unlikely);
    border-color: var(--unlikely);
  }
  fieldset {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 12px 14px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-m);
    min-width: 0;
  }
  legend {
    padding: 0 6px;
    color: var(--text);
  }
  fieldset label {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: var(--tap);
  }
  input[type='checkbox'],
  input[type='radio'] {
    width: 18px;
    height: 18px;
    flex: none;
    accent-color: var(--gold);
  }
  .problem {
    color: var(--unlikely);
  }
  .done:empty {
    display: none;
  }
  .done {
    color: var(--gold-3);
  }
</style>
