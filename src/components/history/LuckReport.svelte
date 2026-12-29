<script lang="ts">
  // "Bilan de chance": compares the pulls made with what the game's rates would give on average.
  import { LUCK_WORDS, luckVerdict, shareOfPlayers, type LuckVerdict } from '../../history/luck'
  import { BANNER_NAMES } from '../../history/types'
  import { history } from '../../state/history.svelte'

  const luck = $derived(history.luck)

  const COLORS: Record<LuckVerdict, string> = {
    'very-lucky': 'var(--safe)',
    lucky: 'var(--safe)',
    average: 'var(--likely)',
    unlucky: 'var(--risky)',
    'very-unlucky': 'var(--unlikely)',
  }

  const one = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const percentText = shareOfPlayers

  /** The 50/50 verdict compares the wins with what was expected, in units of the usual spread. */
  const fifty = $derived.by(() => {
    const f = luck?.fiftyFifty
    if (!f) return null
    const gap = f.won - f.expectedWon
    const word = Math.abs(gap) <= f.sigma ? 'Dans la moyenne' : gap > 0 ? 'Plutôt chanceux' : 'Plutôt malchanceux'
    const color = Math.abs(gap) <= f.sigma ? 'var(--likely)' : gap > 0 ? 'var(--safe)' : 'var(--risky)'
    return { ...f, word, color }
  })
</script>

{#if luck && history.analysis && history.analysis.totalPulls > 0}
  <section class="plain luck" aria-labelledby="luck-title">
    <h2 id="luck-title" class="eyebrow">Bilan de chance</h2>

    {#if luck.overall}
      {@const verdict = luckVerdict(luck.overall.percentile)}
      <div class="overall" style:--v={COLORS[verdict]}>
        <div>
          <p><span class="verdict-word">{LUCK_WORDS[verdict]}</span></p>
          <p class="sub">
            Sur {luck.overall.count} 5★ (hors premier de chaque bannière), tu as eu besoin de moins de vœux que
            <b>{percentText(luck.overall.percentile)}</b> des joueurs.
          </p>
        </div>
        <div class="scale" role="img" aria-label="Position sur l’échelle de chance : {percentText(luck.overall.percentile)}">
          <i style:left="{luck.overall.percentile * 100}%"></i>
          <span class="l">Malchanceux</span><span class="r">Chanceux</span>
        </div>
      </div>
    {:else}
      <p class="empty">
        Pas assez de données pour juger : il faut au moins 4 fois un 5★ sur une bannière (le premier ne compte pas, car son compteur a
        pu commencer avant l’historique).
      </p>
    {/if}

    <div class="grid">
      {#if luck.lines.length > 0}
        <table>
          <caption class="sr-only">Vœux par 5★, comparés à l’attendu</caption>
          <thead>
            <tr><th scope="col">Bannière</th><th scope="col">Vœux par 5★</th><th scope="col">Attendu</th><th scope="col">Verdict</th></tr>
          </thead>
          <tbody>
            {#each luck.lines as line (line.banner)}
              <tr>
                <th scope="row">{BANNER_NAMES[line.banner]} <small>({line.count} mesure{line.count > 1 ? 's' : ''})</small></th>
                <td>{one.format(line.averagePity)}</td>
                <td class="muted">{one.format(line.expectedPity)}</td>
                <td>
                  {#if line.percentile !== null}
                    {@const v = luckVerdict(line.percentile)}
                    <span class="tag" style:--v={COLORS[v]}>{LUCK_WORDS[v]}</span>
                  {:else}
                    <span class="muted">trop peu</span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}

      {#if fifty}
        <div class="tile" style:--v={fifty.color}>
          <span class="eyebrow">50/50 personnage</span>
          <p class="num"><b>{fifty.won}</b> gagné{fifty.won > 1 ? 's' : ''} sur {fifty.played}</p>
          <p class="muted">Attendu ≈&nbsp;{one.format(fifty.expectedWon)} · <span class="tag">{fifty.word}</span></p>
        </div>
      {/if}
    </div>

    <details class="how">
      <summary>Comment est calculé ce bilan ?</summary>
      <p>
        Pour chaque 5★, on compte les vœux nécessaires depuis le précédent. D’après les taux officiels, on connaît exactement la loi
        de ce nombre ; on en déduit la probabilité qu’un joueur ordinaire ait eu besoin de plus de vœux que toi au total. 50 % veut
        dire « dans la moyenne ». Le premier 5★ de chaque bannière est écarté, et les 50/50 garantis ne comptent pas comme des pièces
        jouées. Les chances du 50/50 tiennent compte de l’Éclat de radiance à partir de la version 5.0.
      </p>
    </details>
  </section>
{/if}

<style>
  .luck {
    container-type: inline-size;
  }
  .overall {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
    gap: 12px 28px;
    margin-top: 6px;
  }
  .sub {
    margin-top: 6px;
    font-size: 14px;
    color: var(--text-2);
  }
  .sub b {
    color: var(--text);
  }
  .scale {
    position: relative;
    height: 9px;
    margin-bottom: 22px;
    border-radius: 99px;
    background: linear-gradient(90deg, var(--unlikely), var(--risky), var(--likely), var(--safe));
    opacity: 0.9;
  }
  .scale i {
    position: absolute;
    top: -5px;
    width: 4px;
    height: 19px;
    margin-left: -2px;
    border-radius: 3px;
    background: var(--text);
  }
  .scale span {
    position: absolute;
    top: 14px;
    font-size: 13px;
    color: var(--text-3);
  }
  .scale .l {
    left: 0;
  }
  .scale .r {
    right: 0;
  }
  .empty {
    margin-top: 14px;
    color: var(--text-2);
    font-size: 14px;
  }
  .grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
    margin-top: 14px;
    align-items: start;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }
  th,
  td {
    padding: 7px 4px;
    text-align: right;
    border-bottom: 1px solid var(--line);
  }
  th:first-child {
    text-align: left;
    font-weight: 400;
    color: var(--text-2);
  }
  th small {
    font-size: 13px;
    color: var(--text-3);
  }
  thead th {
    font-size: 13px;
    color: var(--text-3);
    font-weight: 600;
  }
  .tag {
    display: inline-block;
    font-weight: 600;
    color: var(--v, var(--text-2));
    font-size: 13px;
    white-space: nowrap;
  }
  .tile {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    padding: 14px 4px 0 0;
  }
  .tile .num {
    font-size: 14px;
  }
  .tile > .muted {
    grid-column: 1 / -1;
    text-align: right;
  }
  .tile .num b {
    font-family: var(--font-display);
    font-weight: 600;
    font-size: 22px;
  }
  .tile .muted {
    margin-top: 4px;
    font-size: 13px;
  }
  .how {
    margin-top: 6px;
    font-size: 13px;
    color: var(--text-3);
  }
  .how summary {
    cursor: pointer;
    color: var(--gold-3);
  }
  .how p {
    margin-top: 8px;
    line-height: 1.55;
    max-width: 760px;
  }
  @container (max-width: 420px) {
    th,
    td {
      padding: 8px 3px;
      font-size: 13px;
    }
    th small {
      display: block;
    }
    table .tag {
      text-align: right;
      white-space: normal;
    }
  }
  @container (max-width: 290px) {
    thead th,
    td {
      overflow-wrap: anywhere;
      hyphens: auto;
    }
  }
</style>
