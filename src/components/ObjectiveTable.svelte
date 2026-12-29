<script lang="ts">
  import type { PlanAnalysis, Reading } from '../lib/analysis'
  import { formatInteger, formatPercent } from '../lib/format'
  import { objectiveColor } from '../lib/labels'
  import { verdictFor } from '../lib/verdict'

  interface Props {
    plan: PlanAnalysis
    reading: Reading
    pulls: number
  }
  let { plan, reading, pulls }: Props = $props()

  const multiple = $derived(plan.objectives.length > 1)
  const rows = $derived([
    ...plan.objectives.map((o, i) => ({
      key: o.id,
      label: o.label,
      kind: o.kind,
      dot: multiple ? objectiveColor(i, plan.objectives.length) : null,
      probability: reading.objectives[i],
      median: o.median,
      p90: o.p90,
      total: false,
    })),
  ])
</script>

<section class="plain table" aria-labelledby="table-title">
  <h2 id="table-title" class="eyebrow">Détail par objectif</h2>
  <div class="scroll">
    <table>
      <thead>
        <tr>
          <th scope="col">Objectif</th>
          <th scope="col" class="chance">Chance avec {formatInteger(pulls)} vœux</th>
          <th scope="col" class="num">Médian</th>
          <th scope="col" class="num">90&nbsp;% sûr</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as row, i (row.key)}
          {@const v = verdictFor(row.probability)}
          <tr class:final={i === rows.length - 1 && multiple}>
            <th scope="row">
              {#if row.dot}<i class="dot" style:background={row.dot}></i>{/if}
              <span class="star">★</span>
              {row.label}
            </th>
            <td class="chance">
              <div class="bar"><i style:width="{Math.max(row.probability * 100, row.probability > 0 ? 1.5 : 0)}%" style:background={v.color}></i></div>
              <span style:color={v.color}>{formatPercent(row.probability)}</span>
            </td>
            <td class="num">{formatInteger(row.median)}</td>
            <td class="num">{formatInteger(row.p90)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="note">
    {#if multiple}
      Les vœux sont cumulés : chaque ligne compte tous les objectifs jusqu’à elle. La dernière ligne est le plan complet.
    {:else}
      « Médian » : une fois sur deux, tu l’obtiens avec ce nombre de vœux ou moins. « 90&nbsp;% sûr » : neuf fois sur dix.
    {/if}
  </p>
</section>

<style>
  .table {
    container-type: inline-size;
  }
  .scroll {
    overflow-x: auto;
    margin-top: 6px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }
  th,
  td {
    padding: 8px 6px;
    text-align: left;
    border-bottom: 1px solid var(--line);
    vertical-align: middle;
  }
  thead th {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-3);
  }
  tbody th {
    font-weight: 500;
    white-space: nowrap;
  }
  tbody tr:last-child th,
  tbody tr:last-child td {
    border-bottom: 0;
  }
  .num {
    text-align: right;
    white-space: nowrap;
  }
  .chance {
    min-width: 230px;
  }
  td.chance {
    display: table-cell;
  }
  .bar {
    display: inline-block;
    vertical-align: middle;
    width: 55%;
    height: 7px;
    margin-right: 12px;
    border-radius: 99px;
    background: var(--track);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    border-radius: 99px;
    transition: width 0.4s var(--ease);
  }
  td.chance span {
    font-weight: 700;
    display: inline-block;
    min-width: 64px;
  }
  .dot {
    display: inline-block;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    margin-right: 8px;
  }
  .star {
    color: var(--gold);
    margin-right: 4px;
  }
  .final th,
  .final td {
    background: var(--gold-wash);
    font-weight: 700;
  }
  .note {
    margin-top: 10px;
    font-size: 13px;
    color: var(--text-3);
    line-height: 1.5;
  }
  /* The bar already stands in « Mon plan »: the figure is enough here. */
  @container (max-width: 520px) {
    th,
    td {
      padding-inline: 4px;
    }
    thead .num {
      white-space: normal;
    }
    .chance {
      min-width: 78px;
      text-align: right;
    }
    .bar {
      display: none;
    }
    td.chance span {
      min-width: 0;
    }
    thead th {
      line-height: 1.3;
      vertical-align: bottom;
    }
  }
  @container (max-width: 300px) {
    tbody th {
      white-space: normal;
    }
    .star {
      display: none;
    }
  }
</style>
