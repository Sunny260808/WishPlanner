<script lang="ts">
  // "To be at ease": how many extra wishes, available today, bring the whole plan to a given chance.
  import type { TimelineResult } from '../../engine/montecarlo'
  import { PRIMOGEMS_PER_PULL, formatInteger, formatPercent, formatPrimogems, formatPulls } from '../../lib/format'
  import { DAY, formatCalendarDate } from '../../lib/timeline'
  import { verdictFor } from '../../lib/verdict'
  import { planner } from '../../state/planner.svelte'

  interface Props {
    result: TimelineResult
  }
  let { result }: Props = $props()

  // Days until the last phase that matters, to translate the extra wishes into a daily effort.
  const daysLeft = $derived(planner.horizon ? Math.max(1, (planner.horizon.periodEnd - planner.now) / DAY) : 0)
  const perDay = (pulls: number) => Math.ceil((pulls * PRIMOGEMS_PER_PULL) / daysLeft)
</script>

<section class="plain extra" aria-labelledby="extra-title">
  <h2 id="extra-title" class="eyebrow">Pour être tranquille</h2>
  <p class="intro">
    Vœux à avoir <b>en plus</b>, dès aujourd’hui (ou au plus tard avant la phase qui coince), pour atteindre une chance donnée sur l’ensemble du plan.
  </p>

  <table>
    <thead>
      <tr><th scope="col">Chance visée</th><th scope="col">Vœux en plus</th><th scope="col" class="effort">En moyenne</th></tr>
    </thead>
    <tbody>
      {#each result.extra as row (row.probability)}
        {@const reached = row.pulls === 0}
        <tr class:reached>
          <th scope="row">
            {formatPercent(row.probability)}
            <span class="level" style:color={verdictFor(row.probability).color}>{verdictFor(row.probability).label}</span>
          </th>
          <td>
            {#if reached}
              <span class="ok">Déjà atteint</span>
            {:else}
              <b>+{formatPulls(row.pulls)}</b> <span class="muted">≈&nbsp;{formatPrimogems(row.pulls)}</span>
              {#if daysLeft > 0}<span class="muted under">En moyenne ≈&nbsp;+{formatInteger(perDay(row.pulls))} primogemmes par jour</span>{/if}
            {/if}
          </td>
          <td class="effort muted">
            {#if !reached && daysLeft > 0}≈&nbsp;+{formatInteger(perDay(row.pulls))} primogemmes par jour{/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>

  {#if planner.horizon}
    <p class="note">
      « En moyenne » répartit l’effort sur les {formatInteger(Math.round(daysLeft))} jours qui restent jusqu’au {formatCalendarDate(planner.horizon.end)}. Les chiffres viennent de simulations
      ({formatInteger(result.runs)}) : à quelques vœux près pour les chances très élevées.
    </p>
  {/if}
</section>

<style>
  .intro {
    margin-top: 4px;
    font-size: 14px;
    color: var(--text-2);
    line-height: 1.5;
  }
  .intro b {
    color: var(--text);
    font-weight: 600;
  }
  table {
    width: 100%;
    margin-top: 8px;
    border-collapse: collapse;
  }
  th,
  td {
    padding: 7px 4px;
    text-align: left;
    border-bottom: 1px solid var(--line);
    font-size: 14px;
  }
  thead th {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-3);
  }
  tbody th {
    font-weight: 600;
  }
  .level {
    margin-left: 8px;
    font-weight: 600;
  }
  td b {
    color: var(--gold-3);
    font-weight: 600;
  }
  .ok {
    color: var(--safe);
    font-weight: 600;
  }
  .reached th {
    color: var(--text-2);
  }
  .note {
    margin-top: 10px;
    font-size: 13px;
    color: var(--text-3);
    line-height: 1.5;
  }
  .under {
    display: none;
  }
  .extra {
    container-type: inline-size;
  }
  /* On the narrow page the daily effort goes under the wishes it is worth. */
  @container (max-width: 520px) {
    table {
      table-layout: fixed;
    }
    th,
    td {
      padding-inline: 0 6px;
    }
    th:first-child {
      width: 24%;
    }
    .effort {
      display: none;
    }
    td:nth-child(2) {
      padding-right: 0;
    }
    .under {
      display: block;
      text-wrap: balance;
    }
    .level {
      display: block;
    }
    .level {
      margin: 0;
    }
    thead th {
      line-height: 1.3;
      vertical-align: bottom;
    }
    td {
      font-size: 13px;
    }
    td b {
      font-size: 14px;
    }
  }
</style>
