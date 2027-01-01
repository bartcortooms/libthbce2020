// The noise around a described house: the class of Annexe III §5.11, one for all its windows. It says how far people open them,
// and some ceilings follow. Where it comes from: docs/studio/own-house.md, "A noisy road, railway or airport".
import { L, n } from './i18n.ts'
import type { Zone } from './types.ts'

export type Noise = 'BR1' | 'BR2' | 'BR3'
export const noises: readonly Noise[] = ['BR1', 'BR2', 'BR3']
/** What the openings of a noisy house keep outside the heating season, by day (7 to 21 h) and at night (Table 42). */
export const keptOpen = { day: 0.7, night: 0.3 } as const

interface Place {
  zone: Zone
  /** Below 400 m, the lowest class of altitude of the method. */
  low: boolean
}
const inTheSouth = ({ zone }: Place) => zone === 'H2d' || zone === 'H3'
/**
 * Category 2 of the external constraints (annex to article R. 172-4, chapter V, part II): a cooled home in H2d or H3, below
 * 400 m, whose windows are exposed to noise. Its ceilings of Cep and DH are higher.
 */
export const constrained = (noise: Noise, cooled: boolean, place: Place) =>
  noise !== 'BR1' && cooled && inTheSouth(place) && place.low
/** What the class does to this house, in words, or nothing in a quiet place. */
export function noiseWords(noise: Noise, cooled: boolean, place: Place) {
  if (noise === 'BR1') return ''
  const [day, night] = [keptOpen.day, keptOpen.night].map(share => n(100 * share, 0))
  return (
    L(
      `Hors saison de chauffe, la méthode n’ouvre alors les fenêtres qu’à ${day} % le jour et ${night} % la nuit : la maison se rafraîchit moins. BR2 et BR3 donnent ici les mêmes chiffres. `,
      `Outside the heating season the method then opens the windows to only ${day}% by day and ${night}% at night: the house cools down less. BR2 and BR3 give the same figures here. `
    ) +
    (constrained(noise, cooled, place)
      ? L(
          'Dans ce climat et avec une climatisation, les plafonds du Bbio, du Cep et du DH sont plus hauts.',
          'In this climate and with air conditioning, the ceilings of Bbio, Cep and DH are higher.'
        )
      : inTheSouth(place)
        ? L('Dans ce climat, le plafond du Bbio est plus haut.', 'In this climate the Bbio ceiling is higher.')
        : L('Dans ce climat, les plafonds ne changent pas.', 'In this climate the ceilings do not change.'))
  )
}
