<script lang="ts">
  // "Bilan de chance": compares the pulls made with what the game's rates would give on average.
  import { LUCK_WORDS, luckVerdict, type LuckVerdict } from '../../history/luck'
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
  const NBSP = ' '
  const percentText = (p: number) => `${Math.round(p * 100)}${NBSP}%`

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
  <section class="card" aria-labelledby="luck-title">
    <h2 id="luck-title" class="eyebrow">Bilan de chance</h2>

    {#if luck.overall}
      {@const verdict = luckVerdict(luck.overall.percentile)}
      <div class="overall" style:--v={COLORS[verdict]}>
        <div>
          <p class="word">{LUCK_WORDS[verdict]}</p>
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
          <p class="muted">Attendu ≈ {one.format(fifty.expectedWon)} · <span class="tag">{fifty.word}</span></p>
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
  .overall {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(220px, 340px);
    align-items: center;
    gap: 14px 28px;
    margin-top: 14px;
    padding: 16px 18px;
    border-radius: var(--radius-m);
    border: 1px solid color-mix(in srgb, var(--v) 45%, transparent);
    background: color-mix(in srgb, var(--v) 9%, transparent);
  }
  .word {
    font-family: var(--font-display);
    font-size: 26px;
    font-weight: 600;
    color: var(--v);
  }
  .sub {
    margin-top: 4px;
    font-size: 13.5px;
    color: var(--text-2);
  }
  .sub b {
    color: var(--text);
  }
  .scale {
    position: relative;
    height: 9px;
    margin-bottom: 18px;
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
    background: #fff;
    box-shadow: 0 0 10px rgba(255, 255, 255, 0.8);
  }
  .scale span {
    position: absolute;
    top: 14px;
    font-size: 11px;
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
    grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
    gap: 18px;
    margin-top: 16px;
    align-items: start;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }
  th,
  td {
    padding: 8px 6px;
    text-align: right;
    border-bottom: 1px solid var(--line);
  }
  th:first-child {
    text-align: left;
    font-weight: 400;
    color: var(--text-2);
  }
  th small {
    color: var(--text-3);
  }
  thead th {
    font-size: 11px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-3);
    font-weight: 600;
  }
  .tag {
    display: inline-block;
    padding: 2px 9px;
    border-radius: 99px;
    border: 1px solid color-mix(in srgb, var(--v, var(--text-3)) 55%, transparent);
    color: var(--v, var(--text-2));
    font-size: 12.5px;
    white-space: nowrap;
  }
  .tile {
    padding: 14px 16px;
    border-radius: var(--radius-m);
    border: 1px solid var(--line);
    background: rgba(8, 11, 28, 0.4);
  }
  .tile .num {
    margin-top: 8px;
    font-size: 15px;
  }
  .tile .num b {
    font-size: 30px;
    color: var(--v);
  }
  .tile .muted {
    margin-top: 4px;
    font-size: 13px;
  }
  .how {
    margin-top: 16px;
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
  @media (max-width: 800px) {
    .overall,
    .grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
