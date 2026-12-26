<script lang="ts">
  // Profiles = one per game account. Create, switch, rename, delete (with a second click to confirm).
  import { MAX_NAME_LENGTH, MAX_PROFILES } from '../../history/profiles'
  import { history } from '../../state/history.svelte'

  let renaming = $state(false)
  let draft = $state('')
  let confirmDelete = $state(false)
  let deleteTimer: ReturnType<typeof setTimeout> | undefined

  function startRename() {
    draft = history.active?.name ?? ''
    renaming = true
  }
  function commitRename() {
    if (history.active && renaming) history.renameProfile(history.active.id, draft)
    renaming = false
  }
  function addProfile() {
    const id = history.addProfile(`Compte ${history.data.profiles.length + 1}`)
    if (id) {
      draft = history.active?.name ?? ''
      renaming = true
    }
  }
  function remove() {
    if (!history.active) return
    if (!confirmDelete) {
      confirmDelete = true
      deleteTimer = setTimeout(() => (confirmDelete = false), 3500)
      return
    }
    clearTimeout(deleteTimer)
    confirmDelete = false
    history.deleteProfile(history.active.id)
  }
  function focusOnMount(node: HTMLInputElement) {
    node.focus()
    node.select()
  }
</script>

<section class="bar card" aria-label="Profils">
  <div class="who">
    <span class="eyebrow">Profil</span>
    {#if renaming}
      <form
        class="rename"
        onsubmit={(event) => {
          event.preventDefault()
          commitRename()
        }}
      >
        <input
          use:focusOnMount
          bind:value={draft}
          maxlength={MAX_NAME_LENGTH}
          aria-label="Nom du profil"
          onblur={commitRename}
          onkeydown={(event) => event.key === 'Escape' && (renaming = false)}
        />
      </form>
    {:else}
      <div class="select-wrap">
        <select
          aria-label="Profil actif"
          value={history.data.activeId}
          onchange={(event) => history.setActive(event.currentTarget.value)}
        >
          {#each history.data.profiles as profile (profile.id)}
            <option value={profile.id}>{profile.name}</option>
          {/each}
        </select>
      </div>
    {/if}
  </div>

  <div class="actions">
    <button type="button" class="btn" onclick={startRename} disabled={renaming}>Renommer</button>
    <button type="button" class="btn" onclick={addProfile} disabled={!history.canAddProfile} title={history.canAddProfile ? '' : `${MAX_PROFILES} profils au maximum`}>
      + Nouveau profil
    </button>
    <button type="button" class="btn danger" class:armed={confirmDelete} onclick={remove}>
      {confirmDelete ? 'Confirmer la suppression' : 'Supprimer'}
    </button>
  </div>
</section>

<style>
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px 20px;
    padding: 12px 16px;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }
  select,
  .rename input {
    min-width: 200px;
    max-width: 100%;
    padding: 8px 12px;
    border-radius: var(--radius-m);
    border: 1px solid var(--line-strong);
    background: rgba(8, 11, 28, 0.7);
    color: var(--text);
    font-size: 15px;
  }
  select {
    cursor: pointer;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .btn.danger {
    color: var(--text-3);
  }
  .btn.danger:hover,
  .btn.danger.armed {
    color: var(--unlikely);
    border-color: rgba(239, 106, 94, 0.55);
    background: rgba(239, 106, 94, 0.1);
  }
  @media (max-width: 560px) {
    .who {
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
      width: 100%;
    }
    select,
    .rename input {
      width: 100%;
    }
  }
</style>
