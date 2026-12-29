<script lang="ts">
  // What the player owns today. Primogems and genesis crystals both buy wishes at 160 each; a fate is a wish by itself.
  import { PRIMOGEMS_PER_PULL, formatInteger, formatPulls } from '../../lib/format'
  import { MAX_RESOURCE } from '../../lib/persistence'
  import { walletValue } from '../../lib/plannerData'
  import { planner } from '../../state/planner.svelte'
  import NumberField from '../NumberField.svelte'

  const resources = $derived(planner.data.resources)
  const pulls = $derived(Math.floor(walletValue(resources) / PRIMOGEMS_PER_PULL))
  const leftover = $derived((resources.primogems + resources.genesis) % PRIMOGEMS_PER_PULL)
</script>

<section class="card" aria-labelledby="wallet-title">
  <h2 id="wallet-title" class="eyebrow">Ma réserve aujourd’hui</h2>

  <div class="lines">
    <div class="set">
      <label for="wallet-primos">Primogemmes</label>
      <NumberField id="wallet-primos" label="Primogemmes" value={resources.primogems} min={0} max={MAX_RESOURCE} onchange={(primogems) => planner.setResources({ primogems })} />
    </div>
    <div class="set">
      <label for="wallet-genesis">Cristaux de la Genèse</label>
      <NumberField id="wallet-genesis" label="Cristaux de la Genèse" value={resources.genesis} min={0} max={MAX_RESOURCE} onchange={(genesis) => planner.setResources({ genesis })} />
    </div>
    <div class="set">
      <label for="wallet-fates">Destins entrelacés</label>
      <NumberField id="wallet-fates" label="Destins entrelacés" value={resources.fates} min={0} max={5000} onchange={(fates) => planner.setResources({ fates })} />
    </div>
  </div>

  <p class="result">
    <span class="muted">Total</span>
    <strong>{formatPulls(pulls)}</strong>
  </p>
  <p class="sum">
    160 primogemmes ou cristaux = 1 vœu.
    {#if leftover > 0}Il en reste {formatInteger(leftover)} qui ne font pas encore un vœu, ils comptent quand même avec ton revenu.{/if}
  </p>
</section>

<style>
  .lines {
    margin-top: 4px;
  }
  .result {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-top: 6px;
    padding-top: 6px;
    border-top: 1px solid var(--line);
    font-size: 14px;
  }
  .result strong {
    font-family: var(--font-display);
    font-size: 20px;
    color: var(--gold-2);
    font-weight: 600;
  }
  .sum {
    margin-top: 2px;
    font-size: 13px;
    line-height: 1.4;
    color: var(--text-3);
  }
</style>
