<script lang="ts">
  import { sim } from '../state/simulation.svelte'
  import { PRIMOGEMS_PER_PULL, formatInteger, formatPrimogems, formatPulls } from '../lib/format'
  import { MAX_PULLS, MAX_RESOURCE } from '../lib/persistence'
  import NumberField from './NumberField.svelte'
  import Segmented from './Segmented.svelte'

  const gemsLeft = $derived((sim.data.resources.primogems + sim.data.resources.genesis) % PRIMOGEMS_PER_PULL)

  // On a phone the word may go under the figure (it is glued to it everywhere else).
  const worth = $derived(formatPrimogems(sim.pulls).replace(/\s(?=\D+$)/, ' '))

  const modes = [
    { value: 'pulls' as const, label: 'Mes vœux' },
    { value: 'resources' as const, label: 'Mes ressources' },
  ]
</script>

<section class="card purse" aria-labelledby="res-title">
  <h2 id="res-title" class="eyebrow">Vœux disponibles</h2>

  <div class="mode">
    <Segmented options={modes} value={sim.data.pullsMode} label="Façon de renseigner les vœux" onchange={(m) => sim.setPullsMode(m)} />
  </div>

  {#if sim.data.pullsMode === 'pulls'}
    <div class="amount">
      <NumberField id="pulls" label="Nombre de vœux disponibles" value={sim.data.pulls} min={0} max={MAX_PULLS} unit="vœux" onchange={(n) => sim.setPulls(n)} />
    </div>
    <p class="sum">≈&nbsp;{worth}</p>
  {:else}
    <div class="grid">
      <div>
        <label for="res-primos">Primogemmes</label>
        <NumberField id="res-primos" label="Primogemmes" value={sim.data.resources.primogems} min={0} max={MAX_RESOURCE} onchange={(primogems) => sim.setResources({ primogems })} />
      </div>
      <div>
        <label for="res-genesis">Cristaux de la Genèse</label>
        <NumberField id="res-genesis" label="Cristaux de la Genèse" value={sim.data.resources.genesis} min={0} max={MAX_RESOURCE} onchange={(genesis) => sim.setResources({ genesis })} />
      </div>
      <div>
        <label for="res-fates">Destins entrelacés</label>
        <NumberField id="res-fates" label="Destins entrelacés" value={sim.data.resources.fates} min={0} max={MAX_PULLS} onchange={(fates) => sim.setResources({ fates })} />
      </div>
    </div>
    <p class="amount result">
      <span class="muted">Total</span>
      <strong>{formatPulls(sim.pulls)}</strong>
    </p>
    <p class="sum">
      160 primogemmes ou cristaux = 1 vœu.
      {#if gemsLeft > 0}Il en reste {formatInteger(gemsLeft)} qui ne font pas encore un vœu.{/if}
    </p>
  {/if}
</section>

<style>
  .purse {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 218px var(--control);
    align-items: center;
    gap: 0 14px;
  }
  .sum {
    grid-row: 2;
    grid-column: 1;
    padding-left: 22px; /* under the title, past its star */
    overflow-wrap: anywhere;
    font-size: 13px;
    line-height: 1.35;
    color: var(--text-3);
  }
  .mode {
    grid-row: 1 / 3;
    grid-column: 2;
  }
  .amount {
    grid-row: 1 / 3;
    grid-column: 3;
  }
  .result {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding-left: 10px;
  }
  .result strong {
    font-family: var(--font-display);
    font-size: 20px;
    color: var(--gold-2);
    font-weight: 600;
  }
  .grid {
    grid-row: 3;
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px 14px;
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--line);
  }
  .grid label {
    display: block;
    margin-bottom: 4px;
    font-size: 14px;
    color: var(--text-2);
  }
  @media (max-width: 720px) {
    /* The title, then the number and what it is worth, then the way to give it. */
    .purse {
      grid-template-columns: minmax(0, 1fr) 190px; /* four figures and « vœux » between the two buttons */
    }
    h2,
    .result,
    .result + .sum {
      grid-column: 1 / -1;
    }
    .sum {
      padding-left: 0;
    }
    .amount {
      grid-row: 2;
      grid-column: 2;
      margin-top: 6px;
    }
    .result {
      grid-column: 1 / -1;
      padding-left: 22px;
    }
    .result + .sum {
      grid-row: 3;
    }
    .mode {
      grid-row: 4;
      grid-column: 1 / -1;
      margin-top: 10px;
    }
    .grid {
      grid-row: 5;
      grid-template-columns: minmax(0, 1fr);
    }
    .grid > div {
      display: grid;
      grid-template-columns: minmax(0, 1fr) var(--control);
      align-items: center;
      gap: 0 10px;
    }
    .grid label {
      margin: 0;
    }
  }
  @media (max-width: 360px) {
    .purse {
      grid-template-columns: minmax(0, 1fr);
    }
    .amount,
    .sum,
    .mode,
    .grid {
      grid-row: auto;
      grid-column: 1;
    }
    .amount {
      margin-top: 8px;
    }
    .grid > div {
      grid-template-columns: minmax(0, 1fr);
      gap: 4px;
    }
  }
</style>
