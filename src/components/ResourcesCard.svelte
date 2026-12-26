<script lang="ts">
  import { sim } from '../state/simulation.svelte'
  import { PRIMOGEMS_PER_PULL, formatInteger, formatPrimogems, formatPulls } from '../lib/format'
  import { MAX_PULLS, MAX_RESOURCE } from '../lib/persistence'
  import NumberField from './NumberField.svelte'
  import Segmented from './Segmented.svelte'

  const gemsLeft = $derived((sim.data.resources.primogems + sim.data.resources.genesis) % PRIMOGEMS_PER_PULL)

  const modes = [
    { value: 'pulls' as const, label: 'Mes vœux' },
    { value: 'resources' as const, label: 'Mes ressources' },
  ]
</script>

<section class="card" aria-labelledby="res-title">
  <h2 id="res-title" class="eyebrow">Vœux disponibles</h2>

  <div class="mode">
    <Segmented options={modes} value={sim.data.pullsMode} label="Façon de renseigner les vœux" onchange={(m) => sim.setPullsMode(m)} />
  </div>

  {#if sim.data.pullsMode === 'pulls'}
    <NumberField
      id="pulls"
      size="lg"
      label="Nombre de vœux disponibles"
      value={sim.data.pulls}
      min={0}
      max={MAX_PULLS}
      unit="vœux"
      onchange={(n) => sim.setPulls(n)}
    />
    <p class="sum">≈ {formatPrimogems(sim.pulls)}</p>
  {:else}
    <div class="grid">
      <label for="res-primos">Primogemmes</label>
      <NumberField id="res-primos" label="Primogemmes" value={sim.data.resources.primogems} min={0} max={MAX_RESOURCE} onchange={(primogems) => sim.setResources({ primogems })} />
      <label for="res-genesis">Cristaux de la Genèse</label>
      <NumberField id="res-genesis" label="Cristaux de la Genèse" value={sim.data.resources.genesis} min={0} max={MAX_RESOURCE} onchange={(genesis) => sim.setResources({ genesis })} />
      <label for="res-fates">Destins entrelacés</label>
      <NumberField id="res-fates" label="Destins entrelacés" value={sim.data.resources.fates} min={0} max={MAX_PULLS} onchange={(fates) => sim.setResources({ fates })} />
    </div>
    <p class="result">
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
  .mode {
    margin: 12px 0 14px;
  }
  .grid {
    display: grid;
    gap: 6px;
  }
  .grid label {
    font-size: 13px;
    color: var(--text-2);
    margin-top: 8px;
  }
  .sum {
    margin-top: 10px;
    font-size: 12.5px;
    color: var(--text-3);
  }
  .result {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  .result strong {
    font-family: var(--font-display);
    font-size: 24px;
    color: var(--gold-2);
    font-weight: 600;
  }
</style>
