<script lang="ts">
  // Starting situation of the banners that matter (pity, guarantee, fate point). Shared by the Simulation and the Planner:
  // it does not know where the numbers live, the page passes them in and gets changes back.
  import type { CharacterStart, WeaponStart } from '../engine/banner'
  import { PITY_SCALE, pityHint } from '../lib/pity'
  import NumberField from './NumberField.svelte'
  import PityGauge from './PityGauge.svelte'
  import Segmented from './Segmented.svelte'
  import Toggle from './Toggle.svelte'

  interface Props {
    hasCharacter: boolean
    hasWeapon: boolean
    character: CharacterStart
    weapon: WeaponStart
    onCharacter: (patch: Partial<CharacterStart>) => void
    onWeapon: (patch: Partial<WeaponStart>) => void
    /** Shown when no banner is concerned yet. */
    emptyHint?: string
  }
  let {
    hasCharacter,
    hasWeapon,
    character,
    weapon,
    onCharacter,
    onWeapon,
    emptyHint = 'Ajoute un objectif : la situation de la bannière concernée s’affichera ici.',
  }: Props = $props()

  const lostOptions = [0, 1, 2, 3].map((n) => ({ value: n, label: String(n) }))
</script>

{#if hasCharacter}
  <section class="card sit" aria-labelledby="char-title">
    <h2 id="char-title" class="eyebrow">Bannière personnage</h2>

    <div class="set">
      <label for="char-pity">Vœux depuis le dernier 5★</label>
      <NumberField
        id="char-pity"
        label="Pity de la bannière personnage"
        value={character.pity}
        min={0}
        max={PITY_SCALE.character.hard - 1}
        unit="/ {PITY_SCALE.character.hard}"
        onchange={(pity) => onCharacter({ pity })}
      />
    </div>
    <PityGauge value={character.pity} soft={PITY_SCALE.character.soft} hard={PITY_SCALE.character.hard} />
    <p class="hint">{pityHint('character', character.pity)}</p>

    <div class="divider"></div>

    <Toggle
      label="Prochain 5★ garanti"
      hint="Le dernier 50/50 a été perdu"
      checked={character.guaranteed}
      onchange={(guaranteed) => onCharacter({ guaranteed })}
    />

    <div class="group">
      <div class="set">
        <span id="lost-label">50/50 perdus d’affilée</span>
        <Segmented options={lostOptions} value={character.lost} label="50/50 perdus d’affilée" onchange={(lost) => onCharacter({ lost })} />
      </div>
      <p class="hint">Compteur de l’Éclat de radiance : chaque défaite améliore tes chances au 50/50 suivant.</p>
    </div>
  </section>
{/if}

{#if hasWeapon}
  <section class="card sit" aria-labelledby="weapon-title">
    <h2 id="weapon-title" class="eyebrow">Bannière arme</h2>

    <div class="set">
      <label for="weapon-pity">Vœux depuis le dernier 5★</label>
      <NumberField
        id="weapon-pity"
        label="Pity de la bannière arme"
        value={weapon.pity}
        min={0}
        max={PITY_SCALE.weapon.hard - 1}
        unit="/ {PITY_SCALE.weapon.hard}"
        onchange={(pity) => onWeapon({ pity })}
      />
    </div>
    <PityGauge value={weapon.pity} soft={PITY_SCALE.weapon.soft} hard={PITY_SCALE.weapon.hard} />
    <p class="hint">{pityHint('weapon', weapon.pity)}</p>

    <div class="divider"></div>

    <Toggle
      label="Point de destin"
      hint="Le prochain 5★ sera l’arme choisie"
      checked={weapon.fatePoints === 1}
      onchange={(on) => onWeapon({ fatePoints: on ? 1 : 0 })}
    />

    <div class="group">
      <Toggle
        label="Prochain 5★ : arme vedette garantie"
        hint="Ton dernier 5★ arme était une arme permanente. Cette garantie reste quand la bannière change, contrairement au point de destin."
        checked={weapon.guaranteed}
        onchange={(guaranteed) => onWeapon({ guaranteed })}
      />
    </div>
  </section>
{/if}

{#if !hasCharacter && !hasWeapon}
  <section class="card">
    <h2 class="eyebrow">Situation de départ</h2>
    <p class="hint">{emptyHint}</p>
  </section>
{/if}

<style>
  .set {
    margin-top: 4px;
  }
  .hint {
    font-size: 13px;
    color: var(--text-3);
    margin-top: 4px;
    line-height: 1.4;
  }
  .divider {
    height: 1px;
    background: var(--line);
    margin: 10px 0 4px;
  }
  /* Alone on its line: the counter on the left, the guarantees on the right. */
  @container panels (min-width: 640px) {
    .sit:only-child {
      grid-column: 1 / -1;
      columns: 2;
      column-gap: 36px;
    }
    .sit:only-child h2 {
      column-span: all;
    }
    .sit:only-child .divider {
      break-before: column;
      height: 0;
      margin: 0;
      background: none;
    }
  }
</style>
