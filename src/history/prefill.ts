// The starting situation a history suggests for the Simulation. It is only ever applied when the user asks for it.
import type { CharacterStart, WeaponStart } from '../engine/banner'
import { CHARACTER_HARD_PITY, WEAPON_HARD_PITY } from '../engine/rates'
import type { BannerAnalysis, HistoryAnalysis } from './analysis'

export interface Prefill {
  readonly character: CharacterStart
  readonly weapon: WeaponStart
  /** Short French remarks about what could not be read from the history exactly. */
  readonly notes: readonly string[]
}

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one)

/**
 * What is shaky about the pity read from one banner, in French, or null when it is solid. The two causes are different and
 * must not be mixed up: "no 5★ at all" (the real counter may be higher) and "pulls we could not identify" (very often a
 * 5★ so recent that the item table does not hold it yet: the counter and the guarantees are then wrong, not just a minimum).
 */
export function pityNote(label: string, banner: BannerAnalysis): string | null {
  const since = banner.unrecognisedSinceFive
  if (since > 0) {
    return (
      `${label} : ${since} ${plural(since, 'vœu', 'vœux')} récent${plural(since, '', 's')} de ton historique ${plural(since, 'porte', 'portent')} sur un objet que le site ne connaît pas encore ` +
      '(sans doute un 5★ très récent) : le compteur et les garanties affichés peuvent être faux. Vérifie-les en jeu.'
    )
  }
  if (banner.fiveStars.length === 0) return `${label} : aucun 5★ dans l’historique, le compteur réel est peut-être plus haut.`
  if (banner.unrecognised > 0) {
    return `${label} : ${banner.unrecognised} ${plural(banner.unrecognised, 'vœu', 'vœux')} plus ancien${plural(banner.unrecognised, '', 's')} n’a pas pu être identifié : si c’était un 5★, la garantie déduite peut être fausse.`
  }
  return null
}

export function prefillFrom(analysis: HistoryAnalysis): Prefill {
  const { character, weapon } = analysis
  const notes: string[] = []

  const characterNote = pityNote('Personnage', character)
  if (characterNote) notes.push(characterNote)
  if (character.state.lost > 0) {
    notes.push('Le compteur de l’Éclat de radiance est caché en jeu : il est déduit de ton historique.')
  }
  const weaponNote = pityNote('Arme', weapon)
  if (weaponNote) notes.push(weaponNote)
  if (!weapon.state.fateIsCertain) {
    notes.push('Arme : on ne peut pas savoir si ta dernière arme vedette était celle du Chemin du destin, vérifie tes points de destin en jeu.')
  } else if (weapon.state.fateIsStale) {
    notes.push('Arme : le calendrier embarqué ne couvre pas aujourd’hui, les points de destin sont à vérifier en jeu.')
  }
  // With no 5★ weapon at all, or an unknown last one, the guarantee is only a guess (the notes above already say why).
  if (!weapon.state.guaranteeIsCertain && weapon.fiveStars.length > 0 && weapon.unrecognisedSinceFive === 0) {
    notes.push('Arme : ton dernier 5★ arme est un objet que le site ne connaît pas encore, impossible de savoir si la garantie « arme vedette » est active.')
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
      guaranteed: weapon.state.guaranteed,
    },
    notes,
  }
}
