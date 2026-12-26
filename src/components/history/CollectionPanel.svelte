<script lang="ts">
  // "Ma collection": what the player owns, from the wish history and a Genshin Optimizer file (both incomplete), plus
  // corrections by hand. The Planner uses it so that it only counts the copies that are still missing.
  // The file is read in the browser and never sent anywhere; only characters and weapons are looked at (never the artifacts).
  import { MAX_GOOD_BYTES, parseGoodText, type GoodRoster } from '../../collection/good'
  import { maxCopies, type OwnedItem } from '../../collection/ownership'
  import { findItem, normalizeName } from '../../data/items'
  import { ImportError } from '../../history/types'
  import { formatDay, formatInteger } from '../../lib/format'
  import { levelLabel } from '../../lib/labels'
  import { history } from '../../state/history.svelte'

  let pending = $state.raw<GoodRoster | null>(null)
  let fileName = $state('')
  let error = $state<string | null>(null)
  let details = $state<string | null>(null)
  let busy = $state(false)
  let dragging = $state(false)
  let done = $state<string | null>(null)
  let replacing = $state(false)
  let search = $state('')
  let kindFilter = $state<'character' | 'weapon'>('character')

  const good = $derived(history.active?.collection.good ?? null)
  const hasPulls = $derived((history.analysis?.totalPulls ?? 0) > 0)

  async function load(file: File | undefined) {
    if (!file) return
    error = details = done = null
    pending = null
    fileName = file.name
    if (file.size > MAX_GOOD_BYTES) {
      error = 'Ce fichier est trop gros pour être une base de données Genshin Optimizer.'
      return
    }
    busy = true
    try {
      pending = parseGoodText(await file.text())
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
    input.value = ''
  }
  function ondrop(event: DragEvent) {
    event.preventDefault()
    dragging = false
    void load(event.dataTransfer?.files?.[0])
  }

  /** "1 arme", "3 armes". */
  const plural = (count: number, word: string) => `${formatInteger(count)} ${word}${count > 1 ? 's' : ''}`

  function counts(roster: GoodRoster) {
    const fives = (record: Readonly<Record<number, number>>) => Object.keys(record).filter((id) => findItem({ id: Number(id) })?.rarity === 5).length
    return {
      characters: Object.keys(roster.characters).length,
      charactersFive: fives(roster.characters),
      weapons: Object.keys(roster.weapons).length,
      weaponsFive: fives(roster.weapons),
    }
  }

  function confirmImport() {
    if (!pending) return
    const ok = history.importGood(pending)
    done = ok ? 'Collection enregistrée dans ce profil.' : null
    error = ok ? null : 'Tu as atteint le nombre maximal de profils.'
    pending = null
    replacing = false
  }

  // ---- what the history sees ----
  const span = $derived.by(() => {
    const banners = history.active?.banners
    if (!banners) return null
    let first = ''
    let last = ''
    for (const pulls of Object.values(banners)) {
      for (const pull of pulls) {
        if (first === '' || pull.time < first) first = pull.time
        if (pull.time > last) last = pull.time
      }
    }
    return first === '' ? null : { from: first.slice(0, 10), to: last.slice(0, 10) }
  })
  const historyFound = $derived({
    characters: history.ownership.filter((r) => r.item.kind === 'character' && r.history > 0).length,
    weapons: history.ownership.filter((r) => r.item.kind === 'weapon' && r.history > 0).length,
  })

  // ---- differences between the two sources ----
  const differences = $derived(history.ownership.filter((r) => r.differs).sort((a, b) => a.item.nameFr.localeCompare(b.item.nameFr, 'fr')))
  /** The ones still to look at, and the ones the player already settled (kept in a folded list, in case of a change of mind). */
  const waiting = $derived(differences.filter((r) => !r.settled))
  const settledRows = $derived(differences.filter((r) => r.settled))

  /** "C2", or a word when there is nothing. */
  function level(row: OwnedItem, copies: number | null): string {
    return copies === null || copies === 0 ? 'pas possédé' : levelLabel(row.item.kind, copies)
  }

  // ---- the full list, to correct by hand ----
  const rows = $derived.by(() => {
    const term = normalizeName(search)
    const matching = history.ownership.filter((r) => r.item.kind === kindFilter)
    const chosen =
      term === ''
        ? matching.filter((r) => r.source !== 'none' || r.manual !== null)
        : matching.filter((r) => normalizeName(r.item.nameFr).includes(term) || normalizeName(r.item.nameEn).includes(term))
    return chosen.sort((a, b) => b.copies - a.copies || a.item.nameFr.localeCompare(b.item.nameFr, 'fr')).slice(0, 40)
  })
  const corrections = $derived(history.ownership.filter((r) => r.manual !== null).length)

  const SOURCE_LABEL = { history: 'historique', good: 'Optimizer', both: 'les deux', manual: 'à la main', none: '' } as const

  function levelOptions(row: OwnedItem): number[] {
    return Array.from({ length: maxCopies(row.item.kind) + 1 }, (_, i) => i)
  }
</script>

<section class="card collection" aria-labelledby="collection-title">
  <div class="head">
    <h2 id="collection-title" class="eyebrow">Ma collection</h2>
    {#if history.active}<span class="muted who">{history.active.name}</span>{/if}
  </div>
  <p class="intro">
    Ce que tu possèdes déjà, pour que le Planificateur ne compte que les exemplaires qui te manquent. Deux sources, chacune incomplète : ton
    historique de vœux (il ne voit que ce qui vient des vœux) et ton fichier Genshin Optimizer (il ne contient que ce que tu y as mis).
    Comme on ne perd jamais un exemplaire, je retiens le plus haut des deux ; tu tranches quand ils ne sont pas d’accord.
  </p>

  <ul class="sources">
    <li>
      <span class="tag" class:on={hasPulls}>Historique</span>
      {#if hasPulls && span}
        <span>
          {plural(historyFound.characters, 'personnage')} et {plural(historyFound.weapons, 'arme')} 5★ retrouvé{historyFound.characters + historyFound.weapons > 1 ? 's' : ''} dans tes vœux
          <span class="muted">(du {formatDay(span.from)} au {formatDay(span.to)})</span>
        </span>
      {:else}
        <span class="muted">Aucun historique pour ce profil : importe-le plus haut pour une base fiable.</span>
      {/if}
    </li>
    <li>
      <span class="tag" class:on={good !== null}>Genshin Optimizer</span>
      {#if good}
        {@const c = counts(good)}
        <span>
          {plural(c.characters, 'personnage')} ({formatInteger(c.charactersFive)} en 5★) et {plural(c.weapons, 'arme')}
          ({formatInteger(c.weaponsFive)} en 5★)
          <span class="muted">· fichier lu le {new Date(good.importedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </span>
        <span class="actions">
          <button
            type="button"
            class="btn"
            onclick={() => {
              replacing = !replacing
              error = details = done = null
              pending = null
            }}>{replacing ? 'Annuler' : 'Mettre à jour'}</button
          >
          <button type="button" class="btn" onclick={() => history.removeGood()}>Retirer</button>
        </span>
      {:else}
        <span class="muted">Pas de fichier : dépose-le ci-dessous.</span>
      {/if}
    </li>
  </ul>

  {#if good && good.unknownCharacters.length > 0}
    <p class="note">
      {good.unknownCharacters.length} personnage{good.unknownCharacters.length > 1 ? 's' : ''} du fichier {good.unknownCharacters.length > 1 ? 'ne sont pas reconnus' : 'n’est pas reconnu'}
      ({good.unknownCharacters.join(', ')}) : trop récent{good.unknownCharacters.length > 1 ? 's' : ''} pour les données embarquées, mise à jour nécessaire.
    </p>
  {/if}
  {#if good && good.unknownWeapons > 0}
    <p class="note muted">
      {formatInteger(good.unknownWeapons)} arme{good.unknownWeapons > 1 ? 's' : ''} du fichier non reconnue{good.unknownWeapons > 1 ? 's' : ''} (armes 1★ ou 2★, ou trop récentes) : sans effet sur les 5★ déjà connus.
    </p>
  {/if}

  {#if !good || replacing}
    {#if !pending}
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
        <strong>{busy ? 'Lecture du fichier…' : 'Dépose ton fichier Genshin Optimizer ici, ou clique pour le choisir'}</strong>
        <span class="muted">Export de la base de données (format GOOD, .json)</span>
      </label>
      <p class="privacy">
        🔒 Le fichier est lu dans ton navigateur et n’est envoyé nulle part. Seuls les personnages et les armes sont regardés : les artefacts ne
        sont ni lus ni gardés. Si tu n’as mis dans Genshin Optimizer que les personnages qui portent des artefacts, ce n’est pas grave : l’historique
        complète.
      </p>
    {:else}
      {@const c = counts(pending)}
      <div class="preview">
        <p class="file">Fichier : <b>{fileName}</b> · format GOOD</p>
        <p>
          {plural(c.characters, 'personnage')} ({formatInteger(c.charactersFive)} en 5★), {plural(c.weapons, 'arme')}
          ({formatInteger(c.weaponsFive)} en 5★).
        </p>
        {#if pending.unknownCharacters.length > 0}
          <p class="note">Non reconnus (trop récents) : {pending.unknownCharacters.join(', ')}.</p>
        {/if}
        <div class="buttons">
          <button type="button" class="btn gold" onclick={confirmImport}>Utiliser cette collection</button>
          <button type="button" class="btn" onclick={() => (pending = null)}>Annuler</button>
        </div>
      </div>
    {/if}
  {/if}

  <div aria-live="polite">
    {#if error}
      <p class="error" role="alert">
        {error}
        {#if details}<small>{details}</small>{/if}
      </p>
    {/if}
    {#if done}<p class="done">✓ {done}</p>{/if}
    {#if history.saveFailed}
      <p class="error" role="alert">Ton navigateur refuse de garder ces données (stockage plein ou bloqué) : elles disparaîtront à la fermeture de la page.</p>
    {/if}
  </div>

  {#snippet differenceRow(row: OwnedItem, waiting: boolean)}
    <li class:settled={!waiting}>
      <span class="name">{row.item.nameFr}</span>
      <span class="choices" role="group" aria-label="Valeur retenue pour {row.item.nameFr}">
        <button type="button" class="choice" aria-pressed={row.copies === row.history} onclick={() => history.choose(row.item.id, row.history)}>
          <small>Historique</small>{level(row, row.history)}
        </button>
        <button type="button" class="choice" aria-pressed={row.copies === row.good} onclick={() => history.choose(row.item.id, row.good ?? 0)}>
          <small>Optimizer</small>{level(row, row.good)}
        </button>
      </span>
      {#if waiting}
        <button
          type="button"
          class="ok"
          title="Garder la valeur entourée en doré"
          aria-label="Valider {row.item.nameFr} : garder {level(row, row.copies)}"
          onclick={() => history.settle([row.item.id])}>✓ Valider</button
        >
      {/if}
    </li>
  {/snippet}

  {#if waiting.length > 0}
    <div class="diffs">
      <div class="diffs-head">
        <h3>{waiting.length} différence{waiting.length > 1 ? 's' : ''} à vérifier entre tes deux sources</h3>
        <button type="button" class="btn gold" onclick={() => history.settleAll()}>
          {waiting.length > 1 ? 'Tout valider' : 'Valider'} (garder le plus haut)
        </button>
      </div>
      <p class="muted">
        Je retiens le plus haut. Si la valeur entourée en doré te va, valide-la ; sinon clique sur l’autre. Une différence validée ne revient que si un
        nouvel historique ou fichier change l’une des deux valeurs.
      </p>
      <ul>
        {#each waiting as row (row.item.id)}
          {@render differenceRow(row, true)}
        {/each}
      </ul>
    </div>
  {/if}
  {#if settledRows.length > 0}
    <details class="settled-box">
      <summary>
        {#if waiting.length === 0}<span class="check">✓</span> Toutes les différences sont réglées ·{/if}
        {settledRows.length} validée{settledRows.length > 1 ? 's' : ''} (revoir)
      </summary>
      <ul>
        {#each settledRows as row (row.item.id)}
          {@render differenceRow(row, false)}
        {/each}
      </ul>
    </details>
  {/if}

  <details class="all">
    <summary>Voir et corriger ma collection{corrections > 0 ? ` (${corrections} correction${corrections > 1 ? 's' : ''} à la main)` : ''}</summary>
    <div class="filters">
      <div class="kinds" role="group" aria-label="Type">
        <button type="button" class="chip" aria-pressed={kindFilter === 'character'} onclick={() => (kindFilter = 'character')}>Personnages</button>
        <button type="button" class="chip" aria-pressed={kindFilter === 'weapon'} onclick={() => (kindFilter = 'weapon')}>Armes</button>
      </div>
      <input type="search" bind:value={search} placeholder="Chercher un nom pour l’ajouter ou le corriger" aria-label="Chercher dans la collection" autocomplete="off" spellcheck="false" />
    </div>
    {#if rows.length === 0}
      <p class="muted none">
        {search === '' ? 'Rien à afficher pour l’instant : importe un historique ou un fichier, ou cherche un nom ci-dessus.' : 'Aucun résultat.'}
      </p>
    {:else}
      <ul class="list">
        {#each rows as row (row.item.id)}
          <li>
            <span class="name">{row.item.nameFr}</span>
            {#if SOURCE_LABEL[row.source]}<span class="muted src">{SOURCE_LABEL[row.source]}</span>{/if}
            <select
              aria-label="Niveau de {row.item.nameFr}"
              value={row.copies}
              onchange={(event) => history.setOwned(row.item.id, Number(event.currentTarget.value))}
            >
              {#each levelOptions(row) as copies (copies)}
                <option value={copies}>{copies === 0 ? 'Pas possédé' : levelLabel(row.item.kind, copies)}</option>
              {/each}
            </select>
            {#if row.manual !== null}
              <button type="button" class="undo" title="Reprendre ce que proposent les sources" aria-label="Reprendre la proposition pour {row.item.nameFr}" onclick={() => history.setOwned(row.item.id, null)}>↺</button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if corrections > 0}
      <button type="button" class="btn reset" onclick={() => history.clearCorrections()}>Annuler toutes mes corrections</button>
    {/if}
    <p class="muted foot">Les armes en double d’un fichier Genshin Optimizer sont additionnées, comme si tu les avais fusionnées (deux R1 valent R2).</p>
  </details>
</section>

<style>
  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }
  .who {
    font-size: 13px;
  }
  .intro {
    margin-top: 8px;
    font-size: 13.5px;
    color: var(--text-2);
    max-width: 760px;
  }
  .sources {
    list-style: none;
    margin: 14px 0 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  .sources li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    font-size: 14px;
  }
  .tag {
    min-width: 128px;
    padding: 2px 10px;
    border-radius: 99px;
    border: 1px solid var(--line);
    font-size: 12px;
    text-align: center;
    color: var(--text-3);
  }
  .tag.on {
    border-color: rgba(242, 187, 75, 0.5);
    color: var(--gold-3);
    background: var(--gold-wash);
  }
  .actions {
    display: flex;
    gap: 8px;
    margin-left: auto;
  }
  .note {
    margin-top: 10px;
    font-size: 12.5px;
    color: var(--risky);
  }
  .note.muted {
    color: var(--text-3);
  }
  .drop {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    margin-top: 14px;
    padding: 26px 16px;
    text-align: center;
    border: 1.5px dashed var(--line-strong);
    border-radius: var(--radius-l);
    background: rgba(8, 11, 28, 0.4);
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
  .privacy {
    margin-top: 12px;
    font-size: 12.5px;
    color: var(--text-3);
    max-width: 760px;
  }
  .preview {
    margin-top: 14px;
    padding: 14px 16px;
    border-radius: var(--radius-m);
    border: 1px solid var(--line);
    background: rgba(8, 11, 28, 0.4);
    display: grid;
    gap: 6px;
    font-size: 14px;
  }
  .file {
    font-size: 13px;
    color: var(--text-3);
  }
  .file b {
    color: var(--text-2);
    font-weight: 600;
    word-break: break-all;
  }
  .buttons {
    display: flex;
    gap: 10px;
    margin-top: 6px;
  }
  .error {
    margin-top: 12px;
    padding: 10px 14px;
    border-radius: var(--radius-m);
    background: rgba(239, 106, 94, 0.12);
    border: 1px solid rgba(239, 106, 94, 0.4);
    color: #ffc2bc;
    font-size: 13.5px;
  }
  .error small {
    display: block;
    margin-top: 4px;
    color: var(--text-3);
    font-size: 12px;
    word-break: break-word;
  }
  .done {
    margin-top: 12px;
    padding: 10px 14px;
    border-radius: var(--radius-m);
    background: rgba(76, 195, 138, 0.1);
    border: 1px solid rgba(76, 195, 138, 0.4);
    color: #bdf0d6;
    font-size: 13.5px;
  }
  .diffs {
    margin-top: 18px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
  .diffs-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
  }
  .diffs h3 {
    font-size: 15px;
    font-weight: 600;
  }
  .ok {
    padding: 6px 12px;
    border-radius: var(--radius-s);
    border: 1px solid var(--line-strong);
    background: none;
    color: var(--text-2);
    font-size: 13px;
    cursor: pointer;
  }
  .ok:hover {
    border-color: var(--gold);
    color: var(--gold-3);
  }
  .settled-box {
    margin-top: 14px;
  }
  .settled-box summary {
    cursor: pointer;
    font-size: 13.5px;
    color: var(--text-3);
  }
  .settled-box .check {
    color: var(--safe);
    font-weight: 600;
  }
  .settled-box ul {
    list-style: none;
    margin: 10px 0 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .settled-box li {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 12px;
    padding: 6px 10px;
    border-radius: var(--radius-s);
    border: 1px solid var(--line);
    background: rgba(8, 11, 28, 0.3);
    opacity: 0.85;
  }
  .diffs > p {
    margin-top: 2px;
    font-size: 13px;
  }
  .diffs ul,
  .list {
    list-style: none;
    margin: 10px 0 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .diffs li,
  .list li {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 12px;
    padding: 6px 10px;
    border-radius: var(--radius-s);
    border: 1px solid var(--line);
    background: rgba(8, 11, 28, 0.3);
  }
  .name {
    flex: 1 1 160px;
    font-size: 14px;
  }
  .choices {
    display: flex;
    gap: 6px;
  }
  .choice {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    min-width: 108px;
    padding: 4px 10px;
    border-radius: var(--radius-s);
    border: 1px solid var(--line-strong);
    background: rgba(255, 255, 255, 0.03);
    color: var(--text-2);
    font-size: 13.5px;
    text-align: left;
    cursor: pointer;
  }
  .choice small {
    font-size: 11px;
    color: var(--text-3);
  }
  .choice[aria-pressed='true'] {
    border-color: var(--gold);
    background: var(--gold-wash);
    color: var(--gold-3);
  }
  .all {
    margin-top: 18px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  .all summary {
    cursor: pointer;
    color: var(--gold-3);
    font-size: 14px;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 14px;
    margin-top: 12px;
  }
  .kinds {
    display: flex;
    gap: 6px;
  }
  .chip {
    padding: 5px 12px;
    border-radius: 99px;
    border: 1px solid var(--line-strong);
    background: none;
    color: var(--text-2);
    font-size: 13px;
    cursor: pointer;
  }
  .chip[aria-pressed='true'] {
    border-color: var(--gold);
    background: var(--gold-wash);
    color: var(--gold-3);
  }
  .filters input {
    flex: 1 1 240px;
    min-width: 0;
    padding: 7px 10px;
    border-radius: var(--radius-s);
    border: 1px solid var(--line-strong);
    background: rgba(8, 11, 28, 0.7);
    color: var(--text);
    font-size: 14px;
  }
  .none {
    margin-top: 12px;
    font-size: 13.5px;
  }
  .src {
    font-size: 12px;
  }
  .list select {
    padding: 4px 8px;
    border-radius: var(--radius-s);
    border: 1px solid var(--line-strong);
    background: rgba(8, 11, 28, 0.7);
    color: var(--text);
    font-size: 13.5px;
  }
  .list select option {
    background: var(--surface);
    color: var(--text);
  }
  .undo {
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text-3);
    font-size: 15px;
    cursor: pointer;
  }
  .undo:hover {
    background: rgba(255, 255, 255, 0.08);
    color: var(--text);
  }
  .reset {
    margin-top: 12px;
  }
  .foot {
    margin-top: 12px;
    font-size: 12.5px;
  }
</style>
