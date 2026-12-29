// The library explains a refusal in English, for the people who call it. The page says first, in the reader's
// language, what went wrong and what to do, and keeps the library's own words as the detail.
import { saidOf } from './home-words.ts'
import { L } from './i18n.ts'

const detail = (message: string) =>
  ' ' + L('Détail du calcul, en anglais : ', 'Detail: ') + message.replace(/[.\s]*$/, '.')
/** A value that the library does not take, from a file that could be read. */
export const refusedValue = (message: string, of = L('de cette maison', 'of this house')) =>
  L(`L’Atelier ne peut pas utiliser une valeur ${of}.`, `The Atelier cannot use a value ${of}.`) + detail(message)
export function plain(message: string, ownWeather?: boolean, home = saidOf('homes')) {
  if (/openings must leave/i.test(message))
    return L(
      'Une fenêtre est plus grande que le mur qui la porte. Réduisez sa surface ou changez la largeur de la maison.',
      'A window is larger than the wall it stands in. Reduce its area or change the width of the house.'
    )
  if (ownWeather)
    return (
      L(
        `Ces fichiers météo ne conviennent pas à ${home.this}, ou ne se lisent pas. Vérifiez leur zone et leur format.`,
        `These weather files do not suit ${home.this}, or cannot be read. Check their zone and format.`
      ) + detail(message)
    )
  return L(`Le calcul s’est arrêté sur ${home.this}.`, `The calculation stopped on ${home.this}.`) + detail(message)
}
