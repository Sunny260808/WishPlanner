// The starting situation a history suggests for the Simulation. It is only ever applied when the user asks for it.
import type { CharacterStart, WeaponStart } from '../engine/banner'
import { CHARACTER_HARD_PITY, WEAPON_HARD_PITY } from '../engine/rates'
import type { HistoryAnalysis } from './analysis'

export interface Prefill {
  readonly character: CharacterStart
  readonly weapon: WeaponStart
  /** Short French remarks about what could not be read from the history exactly. */
  readonly notes: readonly string[]
}

export function prefillFrom(analysis: HistoryAnalysis): Prefill {
  const { character, weapon } = analysis
  const notes: string[] = []

  if (!character.pityIsExact) notes.push('Personnage : aucun 5★ dans l’historique, le compteur réel est peut-être plus haut.')
  if (character.state.lost > 0) {
    notes.push('Le compteur de l’Éclat de radiance est caché en jeu : il est déduit de ton historique.')
  }
  if (!weapon.pityIsExact) notes.push('Arme : aucun 5★ dans l’historique, le compteur réel est peut-être plus haut.')
  if (!weapon.state.fateIsCertain) {
    notes.push('Arme : on ne peut pas savoir si ta dernière arme vedette était celle du Chemin du destin, vérifie tes points de destin en jeu.')
  } else if (weapon.state.fateIsStale) {
    notes.push('Arme : le calendrier embarqué ne couvre pas aujourd’hui, les points de destin sont à vérifier en jeu.')
  }

  return {
    character: {
      pity: Math.min(CHARACTER_HARD_PITY - 1, character.currentPity),
      guaranteed: character.state.guaranteed,
      lost: character.state.lost,
    },
    weapon: {
      pity: Math.min(WEAPON_HARD_PITY - 1, weapon.currentPity),
      fatePoints: weapon.state.fatePoints,
      guaranteed: false,
    },
    notes,
  }
}
