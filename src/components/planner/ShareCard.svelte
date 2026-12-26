<script lang="ts">
  // Sends the plan as a link (objectives and income only) or as a few lines of text.
  import { asEstimate, formatPercent } from '../../lib/format'
  import { ShareError, encodePlan, incomeSummary, planLines, shareUrl } from '../../lib/shareLink'
  import { planner } from '../../state/planner.svelte'

  const shown = $derived({
    ...planner.data,
    objectives: [...planner.placed],
    overrides: Object.fromEntries(Object.entries(planner.data.overrides).filter(([id]) => planner.slots.some((s) => s.id === id))),
  })
  const lines = $derived(planLines(shown, (id) => planner.upcoming.find((s) => s.id === id)))
  const local = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)

  let message = $state('')
  /** What could not be copied automatically, to be copied by hand. */
  let manual = $state('')

  // A change of plan makes the last message and the text to copy by hand out of date.
  $effect(() => {
    void JSON.stringify(shown)
    message = ''
    manual = ''
  })

  async function copy(text: string, done: string) {
    manual = ''
    try {
      await navigator.clipboard.writeText(text)
      message = done
    } catch {
      message = 'La copie automatique est bloquée : sélectionne le texte ci-dessous et copie-le.'
      manual = text
    }
  }

  async function copyLink() {
    try {
      const code = await encodePlan($state.snapshot(planner.data), planner.slots.map((s) => s.id))
      await copy(shareUrl(location.href, code), 'Lien copié.')
    } catch (error) {
      message = error instanceof ShareError ? error.message : 'Le lien n’a pas pu être préparé.'
    }
  }

  function summary(): string {
    const goals = lines.map((l) => `${l.phase} : ${l.goal}`).join('\n')
    const result = planner.status === 'done' && planner.hasWork ? planner.result : null
    const chance = result ? `\nChance de tout obtenir avec ma situation : ${formatPercent(asEstimate(result.all))} (simulation)` : ''
    return `Mon plan de vœux\n${goals}${chance}`
  }
</script>

<section class="card share">
  <h2 class="eyebrow">Partager ce plan</h2>
  <p>Le lien contient tes objectifs et ton revenu. Ni ta réserve, ni ta pity, ni tes garanties, ni ton historique.</p>
  <details>
    <summary>Voir ce que contient le lien</summary>
    <ul>
      {#each lines as line, i (i)}<li>{line.phase} : {line.goal}</li>{/each}
    </ul>
    <p>Revenu : {incomeSummary(shown)}.</p>
  </details>
  <button type="button" class="btn gold" onclick={copyLink}>Copier le lien</button>
  <button type="button" class="btn" onclick={() => copy(summary(), 'Résumé copié.')}>Copier un résumé en texte</button>
  {#if local}<p class="muted">Ce site tourne sur ton PC : le lien ne marchera que chez toi.</p>{/if}
  <p class="message" role="status">{message}</p>
  {#if manual}
    <textarea readonly rows="4" aria-label="Texte à copier" value={manual} onfocus={(event) => event.currentTarget.select()}></textarea>
  {/if}
</section>

<style>
  .share {
    display: flex;
    flex-direction: column;
    gap: 10px;
    font-size: 13px;
    color: var(--text-2);
    overflow-wrap: anywhere;
  }
  summary {
    cursor: pointer;
    color: var(--text-3);
    padding: 4px 0;
  }
  ul {
    margin: 6px 0;
    padding-left: 18px;
  }
  .btn {
    min-height: 40px;
  }
  .message:empty {
    display: none;
  }
  .message {
    color: var(--gold-3);
  }
  textarea {
    width: 100%;
    resize: vertical;
    background: var(--bg-1);
    color: var(--text);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-s);
    padding: 8px;
    font: inherit;
  }
</style>
