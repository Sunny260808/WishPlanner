<script lang="ts">
  // Reading a history file: pick or drop a file, check what it holds, choose the profile, then import.
  // Everything happens in the browser; the file is never sent anywhere.
  import { analyzeHistory } from '../../history/analysis'
  import { MAX_FILE_BYTES, parseHistoryText } from '../../history/parse'
  import { BANNER_IDS, BANNER_NAMES, ImportError, type BannerId, type ParsedAccount, type ParsedFile } from '../../history/types'
  import { formatDay, formatInteger } from '../../lib/format'
  import { history } from '../../state/history.svelte'

  const NEW = '__new__'

  let parsed = $state.raw<ParsedFile | null>(null)
  let fileName = $state('')
  let error = $state<string | null>(null)
  let details = $state<string | null>(null)
  let busy = $state(false)
  let dragging = $state(false)
  /** What the last import did, and in which profile (null: the account could not be imported). */
  let result = $state<{ profileId: string | null; text: string }[]>([])
  let userOpened = $state(false)
  /** Per account of the file: the profile it goes to (an id, or NEW), and the name if it is new. */
  let targets = $state<string[]>([])
  let names = $state<string[]>([])
  // A profile deleted while the file is being looked at can no longer receive an account: back to a new profile.
  $effect(() => {
    targets.forEach((target, i) => {
      if (target !== NEW && !history.data.profiles.some((p) => p.id === target)) targets[i] = NEW
    })
  })

  const hasPulls = $derived((history.analysis?.totalPulls ?? 0) > 0)
  /** A deleted profile takes its line with it. */
  const outcome = $derived(
    result.filter(({ profileId }) => (profileId === null ? history.data.profiles.length > 0 : history.data.profiles.some((p) => p.id === profileId))),
  )
  const expanded = $derived(!hasPulls || userOpened || parsed !== null || outcome.length > 0)

  function resetMessages() {
    error = null
    details = null
    result = []
  }

  async function load(file: File | undefined) {
    if (!file) return
    resetMessages()
    parsed = null
    fileName = file.name
    if (file.size > MAX_FILE_BYTES) {
      error = 'Ce fichier est trop gros pour être un historique de vœux.'
      return
    }
    busy = true
    try {
      const next = parseHistoryText(await file.text())
      parsed = next
      targets = next.accounts.map((_, i) => (i === 0 && history.active ? history.active.id : NEW))
      names = next.accounts.map((account) => (account.label === 'Compte' ? 'Mon compte' : account.label))
    } catch (cause) {
      if (cause instanceof ImportError) {
        error = cause.message
        details = cause.details ?? null
      } else {
        error = 'Impossible de lire ce fichier.'
      }
    } finally {
      busy = false
    }
  }

  function onpick(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget
    void load(input.files?.[0])
    input.value = '' // so the same file can be picked again later
  }
  function ondrop(event: DragEvent) {
    event.preventDefault()
    dragging = false
    void load(event.dataTransfer?.files?.[0])
  }

  // ---- what the file holds ----
  function figures(account: ParsedAccount) {
    const rows = BANNER_IDS.filter((id) => account.banners[id].length > 0).map((id) => ({
      id,
      name: BANNER_NAMES[id],
      pulls: account.banners[id].length,
      fives: account.banners[id].filter((p) => p.rarity === 5).length,
    }))
    const times = BANNER_IDS.flatMap((id) => account.banners[id].map((p) => p.time)).sort()
    return { rows, from: times[0]?.slice(0, 10), to: times[times.length - 1]?.slice(0, 10) }
  }

  /** Compares the counter of the app that made the file with ours, which proves the file was read correctly. */
  function crossCheck(account: ParsedAccount): { banner: BannerId; reported: number; ours: number }[] {
    const analysis = analyzeHistory(account.banners)
    const ours: Partial<Record<BannerId, number>> = {
      character: analysis.character.currentPity,
      weapon: analysis.weapon.currentPity,
      standard: analysis.standard.currentPity,
    }
    const out: { banner: BannerId; reported: number; ours: number }[] = []
    for (const id of ['character', 'weapon', 'standard'] as const) {
      const reported = account.reportedPity[id]
      if (reported !== undefined && account.banners[id].length > 0) out.push({ banner: id, reported, ours: ours[id] ?? 0 })
    }
    return out
  }

  const duplicateTarget = $derived(
    targets.some((target, i) => target !== NEW && targets.indexOf(target) !== i),
  )

  function doImport() {
    if (!parsed || duplicateTarget) return
    const lines: typeof result = []
    parsed.accounts.forEach((account, i) => {
      const imported = history.importInto(targets[i] === NEW ? { name: names[i] } : { id: targets[i] }, account.banners)
      const profile = imported && history.data.profiles.find((p) => p.id === imported.profileId)
      if (!imported || !profile) {
        lines.push({ profileId: null, text: `« ${account.label} » n’a pas été importé : tu as atteint le nombre maximal de profils.` })
      } else if (imported.added === 0) {
        lines.push({ profileId: profile.id, text: `« ${profile.name} » : rien de nouveau, ces ${formatInteger(imported.known)} vœux étaient déjà connus.` })
      } else {
        const known = imported.known > 0 ? `, ${formatInteger(imported.known)} déjà connus` : ''
        lines.push({ profileId: profile.id, text: `« ${profile.name} » : ${formatInteger(imported.added)} nouveaux vœux ajoutés${known}.` })
      }
    })
    parsed = null
    result = lines
  }
</script>

<section class="card import" aria-labelledby="import-title">
  <div class="head">
    <h2 id="import-title" class="eyebrow">{hasPulls ? 'Mettre à jour mon historique' : 'Importer mon historique'}</h2>
    {#if hasPulls && !expanded}
      <button type="button" class="btn" onclick={() => (userOpened = true)}>Ajouter un fichier</button>
    {/if}
  </div>

  {#if expanded}
    {#if !parsed}
      <label
        class="drop"
        class:dragging
        ondragover={(event) => {
          event.preventDefault()
          dragging = true
        }}
        ondragleave={() => (dragging = false)}
        {ondrop}
      >
        <input type="file" accept=".json,application/json" class="sr-only" onchange={onpick} />
        <span class="spark" aria-hidden="true">✦</span>
        <strong>{busy ? 'Lecture du fichier…' : 'Dépose ton fichier ici, ou clique pour le choisir'}</strong>
        <span class="muted">Export de paimon.moe ou fichier UIGF (.json)</span>
      </label>

      <details class="help">
        <summary>Comment obtenir mon fichier ?</summary>
        <ul>
          <li>
            <b>paimon.moe</b> : dans ses paramètres, exporte tes données. Le fichier s’appelle « paimon-moe-local-data.json » et garde
            tout ton historique, même au-delà des 6 mois que le jeu conserve.
          </li>
          <li><b>UIGF</b> : des outils comme Snap Hutao ou Starward exportent ton historique dans ce format ouvert.</li>
          <li>Tu peux importer plusieurs fichiers : les vœux déjà connus ne sont jamais comptés deux fois.</li>
        </ul>
      </details>
      <p class="privacy">
        🔒 Le fichier est lu dans ton navigateur et n’est envoyé nulle part. L’identifiant de compte (UID) qu’il contient est ignoré :
        il n’est ni affiché ni enregistré.
      </p>
    {:else}
      <p class="file">Fichier : <b>{fileName}</b> · {parsed.format === 'uigf' ? 'format UIGF' : 'export paimon.moe'}</p>

      {#each parsed.accounts as account, i (i)}
        {@const info = figures(account)}
        {@const checks = crossCheck(account)}
        <div class="account">
          <div class="account-head">
            <h3>{parsed.accounts.length > 1 ? account.label : 'Contenu du fichier'}</h3>
            {#if info.from && info.to}<span class="muted">du {formatDay(info.from)} au {formatDay(info.to)}</span>{/if}
          </div>
          <table>
            <thead>
              <tr><th scope="col">Bannière</th><th scope="col">Vœux</th><th scope="col">5★</th></tr>
            </thead>
            <tbody>
              {#each info.rows as row (row.id)}
                <tr><th scope="row">{row.name}</th><td>{formatInteger(row.pulls)}</td><td>{formatInteger(row.fives)}</td></tr>
              {/each}
            </tbody>
          </table>

          {#each checks as check (check.banner)}
            <p class="check" class:ok={check.reported === check.ours}>
              {BANNER_NAMES[check.banner]} : paimon.moe compte {check.reported} vœux depuis le dernier 5★ ;
              {check.reported === check.ours ? 'on trouve la même chose ✓' : `on en trouve ${check.ours}.`}
            </p>
          {/each}
          {#if Object.keys(account.unknown).length > 0}
            <p class="check">
              {formatInteger(Object.values(account.unknown).reduce((a, b) => a + b, 0))} objets n’ont pas été reconnus (trop récents pour
              les données embarquées : mise à jour nécessaire). Les compteurs peuvent être décalés d’autant en attendant.
            </p>
          {/if}

          <div class="target">
            <label>
              <span>Ajouter à</span>
              <select bind:value={targets[i]}>
                {#each history.data.profiles as profile (profile.id)}
                  <option value={profile.id}>{profile.name}</option>
                {/each}
                <option value={NEW}>Nouveau profil…</option>
              </select>
            </label>
            {#if targets[i] === NEW}
              <label>
                <span>Nom du profil</span>
                <input bind:value={names[i]} maxlength="30" />
              </label>
            {/if}
          </div>
        </div>
      {/each}

      {#if duplicateTarget}
        <p class="check">Deux comptes du fichier vont dans le même profil : choisis des profils différents.</p>
      {/if}
      {#each parsed.warnings as warning (warning)}
        <p class="check">{warning}</p>
      {/each}

      <div class="buttons">
        <button type="button" class="btn gold" onclick={doImport} disabled={duplicateTarget}>Importer</button>
        <button type="button" class="btn" onclick={() => (parsed = null)}>Annuler</button>
      </div>
    {/if}

    <div aria-live="polite">
      {#if error}
        <p class="error" role="alert">
          {error}
          {#if details}<small>{details}</small>{/if}
        </p>
      {/if}
      {#if outcome.length > 0}
        <div class="done">
          {#each outcome as line, i (i)}<p>{line.profileId === null ? '' : '✓ '}{line.text}</p>{/each}
        </div>
      {/if}
      {#if history.saveFailed}
        <p class="error" role="alert">
          Ton navigateur refuse de garder ces données (stockage plein ou bloqué) : elles disparaîtront à la fermeture de la page.
        </p>
      {/if}
    </div>
  {/if}
</section>

<style>
  .import {
    padding-block: 9px;
  }
  .head {
    min-height: var(--tap);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .head .btn {
    flex: none;
  }
  .drop {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    margin-top: 8px;
    padding: 22px 16px;
    text-align: center;
    border: 1.5px dashed var(--line-strong);
    border-radius: var(--radius-l);
    background: var(--well);
    cursor: pointer;
    transition:
      border-color 0.15s var(--ease),
      background 0.15s var(--ease);
  }
  .drop:hover,
  .drop.dragging,
  .drop:focus-within {
    border-color: var(--gold);
    background: var(--gold-wash);
  }
  .drop .spark {
    color: var(--gold);
    font-size: 22px;
  }
  .help {
    margin-top: 12px;
    font-size: 13.5px;
    color: var(--text-2);
  }
  .help summary {
    cursor: pointer;
    color: var(--gold-3);
  }
  .help ul {
    margin: 8px 0 0;
    padding-left: 20px;
    display: grid;
    gap: 6px;
  }
  .privacy {
    margin-top: 12px;
    font-size: 13px;
    color: var(--text-3);
  }
  .file {
    margin-top: 10px;
    font-size: 13px;
    color: var(--text-3);
  }
  .file b {
    color: var(--text-2);
    font-weight: 600;
    word-break: break-all;
  }
  .account {
    margin-top: 14px;
    padding: 14px 16px;
    border-radius: var(--radius-m);
    border: 1px solid var(--line);
    background: var(--well);
  }
  .account-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 12px;
  }
  h3 {
    font-size: 15px;
    font-weight: 600;
  }
  table {
    width: 100%;
    margin-top: 8px;
    border-collapse: collapse;
    font-size: 14px;
  }
  th,
  td {
    padding: 5px 0;
    text-align: right;
    border-bottom: 1px solid var(--line);
  }
  th:first-child {
    text-align: left;
    font-weight: 400;
    color: var(--text-2);
  }
  thead th {
    font-size: 13px;
    color: var(--text-3);
    font-weight: 600;
  }
  .check {
    margin-top: 8px;
    font-size: 13px;
    color: var(--risky);
  }
  .check.ok {
    color: var(--safe);
  }
  .target {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    margin-top: 12px;
  }
  .target label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
    color: var(--text-3);
  }
  .target select,
  .target input {
    min-width: 190px;
    min-height: var(--tap);
    padding: 7px 10px;
    border-radius: var(--radius-s);
    border: 1px solid var(--line-strong);
    background: var(--well);
    color: var(--text);
    font-size: 14px;
  }
  .buttons {
    display: flex;
    gap: 10px;
    margin-top: 14px;
  }
  .btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .error {
    margin-top: 12px;
    padding: 10px 14px;
    border-radius: var(--radius-m);
    background: color-mix(in srgb, var(--unlikely) 12%, transparent);
    border: 1px solid color-mix(in srgb, var(--unlikely) 40%, transparent);
    color: var(--bad-tx);
    font-size: 13.5px;
  }
  .error small {
    display: block;
    margin-top: 4px;
    color: var(--text-3);
    font-size: 13px;
    word-break: break-word;
  }
  .done {
    margin-top: 12px;
    padding: 10px 14px;
    border-radius: var(--radius-m);
    background: color-mix(in srgb, var(--safe) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--safe) 40%, transparent);
    color: var(--good-tx);
    font-size: 13.5px;
    display: grid;
    gap: 4px;
  }
  @media (max-width: 360px) {
    .head {
      flex-wrap: wrap;
      gap: 8px 12px;
    }
  }
</style>
