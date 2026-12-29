<script lang="ts">
  // Every 5★ of the profile, newest first, with the number of pulls it took and how the 50/50 went.
  import type { FiveStarStatus } from '../../history/analysis'
  import { formatDay } from '../../lib/format'
  import { PITY_SCALE } from '../../lib/pity'
  import { history } from '../../state/history.svelte'
  import Segmented from '../Segmented.svelte'

  type View = 'character' | 'weapon' | 'standard'

  let view = $state<View>('character')
  let showAll = $state(false)
  const LIMIT = 30

  const analysis = $derived(history.analysis)
  const options = $derived([
    { value: 'character' as View, label: `Personnage · ${analysis?.character.fiveStars.length ?? 0}` },
    { value: 'weapon' as View, label: `Arme · ${analysis?.weapon.fiveStars.length ?? 0}` },
    { value: 'standard' as View, label: `Permanente · ${analysis?.standard.fiveStars.length ?? 0}` },
  ])
  const list = $derived(analysis ? analysis[view].fiveStars : [])
  const rows = $derived([...list].reverse())
  const shown = $derived(showAll ? rows : rows.slice(0, LIMIT))
  const hard = $derived(view === 'weapon' ? PITY_SCALE.weapon.hard : PITY_SCALE.character.hard)

  const LABELS: Record<FiveStarStatus, string> = {
    won: '50/50 gagné',
    lost: '50/50 perdu',
    guaranteed: 'Garanti',
    featured: 'Arme vedette',
    standard: 'Permanent',
  }

  /** Green when quick, gold in the soft-pity zone, orange when close to the hard pity. */
  function colorOf(pity: number): string {
    const ratio = pity / hard
    return ratio < 0.6 ? 'var(--safe)' : ratio < 0.85 ? 'var(--likely)' : 'var(--risky)'
  }
</script>

{#if analysis && analysis.totalPulls > 0}
  <section class="plain fives" aria-labelledby="fives-title">
    <div class="head">
      <h2 id="fives-title" class="eyebrow">Mes 5★</h2>
      <div class="seg">
        <Segmented {options} value={view} label="Bannière" onchange={(next) => ((view = next), (showAll = false))} />
      </div>
    </div>

    {#if rows.length === 0}
      <p class="empty muted">Aucun 5★ sur cette bannière dans l’historique.</p>
    {:else}
      <ol class="rows" style:--n={shown.length}>
        {#each shown as five (five.n)}
          <li style:--w="{Math.min(100, (five.pity / hard) * 100)}%" style:--c={colorOf(five.pity)}>
            <div class="who">
              <strong>{five.name}{#if five.guessed}<span class="guess" title="Classé sans le calendrier des bannières (date ou objet inconnus de cette version).">≈</span>{/if}</strong>
              <span class="muted">{formatDay(five.time)}</span>
            </div>
            <div class="bar" aria-hidden="true"><i></i></div>
            <div class="pity" title="Vœux nécessaires depuis le 5★ précédent">
              <b>{five.pity}</b>{#if five.n === 1}<span class="first" title="Premier 5★ de l’historique : son compteur a pu commencer avant le début des données.">*</span>{/if}
            </div>
            {#if view !== 'standard'}
              <span class="badge {five.status}">{LABELS[five.status]}</span>
            {/if}
          </li>
        {/each}
      </ol>
      {#if rows.length > LIMIT}
        <button type="button" class="btn more" onclick={() => (showAll = !showAll)}>
          {showAll ? 'Réduire la liste' : `Voir les ${rows.length - LIMIT} autres`}
        </button>
      {/if}
      {#if list.length > 0 && list[0].n === 1}
        <p class="note muted">* Premier 5★ des données : son compteur a pu commencer avant l’historique.</p>
      {/if}
    {/if}
  </section>
{/if}

<style>
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 16px;
  }
  .seg {
    width: min(400px, 100%);
  }
  .empty {
    margin-top: 14px;
  }
  .rows {
    list-style: none;
    margin: 8px 0 0;
    padding: 0;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1.9fr) minmax(70px, 1fr) 46px 92px;
    align-items: center;
    gap: 14px;
    min-height: 42px;
    padding: 4px 2px;
    border-bottom: 1px solid var(--line);
  }
  li:last-child {
    border-bottom: 0;
  }
  .who {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
    align-items: baseline;
    gap: 0 12px;
    min-width: 0;
  }
  .who strong {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .who .muted {
    font-size: 13px;
  }
  .guess {
    margin-left: 5px;
    color: var(--text-3);
    cursor: help;
  }
  .bar {
    height: 7px;
    border-radius: 99px;
    background: var(--well);
    border: 1px solid var(--line);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    width: var(--w);
    background: var(--c);
    border-radius: 99px;
  }
  .pity {
    text-align: right;
    font-size: 17px;
  }
  .pity b {
    font-family: var(--font-display);
    font-size: 19px;
    font-weight: 600;
  }
  .first {
    color: var(--text-3);
    cursor: help;
    margin-left: 2px;
  }
  .badge {
    justify-self: end;
    font-size: 13px;
    padding: 1px 0;
    font-weight: 600;
    color: var(--text-2);
    white-space: nowrap;
  }
  .badge.won,
  .badge.featured {
    color: var(--safe);
  }
  .badge.lost {
    color: var(--unlikely);
  }
  .badge.guaranteed {
    color: var(--text-2);
  }
  .more {
    margin-top: 12px;
  }
  .note {
    margin-top: 12px;
    font-size: 13px;
  }
  /* Beside a longer left page, the lines take a little more air instead of leaving a hole below them. */
  @media (min-width: 1081px) {
    .fives {
      height: 100%;
      display: flex;
      flex-direction: column;
    }
    .rows {
      flex: 0 1 auto;
      display: flex;
      flex-direction: column;
      flex-grow: 1;
      max-height: calc(var(--n) * 56px);
    }
    li {
      flex: 1 1 42px;
    }
  }
  @media (max-width: 600px) {
    li {
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 6px 12px;
    }
    li {
      padding-block: 8px;
    }
    .who {
      grid-template-columns: minmax(0, 1fr) 118px;
    }
    .who .muted {
      white-space: nowrap;
    }
    .bar {
      grid-column: 1;
      grid-row: 2;
    }
    .badge {
      grid-column: 2;
      grid-row: 2;
      min-width: 84px;
      text-align: right;
    }
  }
  @media (max-width: 360px) {
    .who {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
