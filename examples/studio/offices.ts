// What the page says of a building of offices alone, from a study. Its Bbio and its DH are calculated, and were compared
// with few studies: that is said beside its figures. Its Cep is not calculated.
import { isOffice, saidOf } from './home-words.ts'
import { isDeclaration } from './house-kind.ts'
import { L } from './i18n.ts'
import type { Figure, Inputs } from './types.ts'

let last: { json: string; office: boolean } | undefined
/** Whether these settings hold a declaration of offices. A text that cannot be read holds none. */
export function holdsOffice(inputs: Pick<Inputs, 'example' | 'json'> | undefined) {
  if (!inputs || !isDeclaration(inputs)) return false
  const { json } = inputs
  if (last?.json !== json) {
    let office = false
    try {
      office = isOffice(JSON.parse(json))
    } catch {
      // What is wrong with it is said where it is written.
    }
    last = { json, office }
  }
  return last.office
}
/** The words for the building of these settings, in the sentences that call every home a house. */
export const buildingWords = (inputs: Pick<Inputs, 'example' | 'json'> | undefined) =>
  saidOf(holdsOffice(inputs) ? 'offices' : 'homes')

/** Why a declaration of offices has no DH, or no Cep. */
export const notOfOffices = (fig: Figure) =>
  fig === 'cep'
    ? L('Nous ne calculons pas encore le Cep des bureaux.', 'We do not calculate the Cep of offices yet.')
    : L(
        'Cette déclaration de bureaux n’a pas les équipements que le DH demande.',
        'This declaration of offices does not have the equipment that DH needs.'
      )
// The four studies and their differences stand in docs/validation.md, "Offices, Bbio predicted first" and "Offices, DH
// predicted first".
/** Beside the figures: on how little our Bbio of offices rests. */
export const comparedWith = (fig: Figure = 'bbio') =>
  fig === 'dh'
    ? L(
        'Nous n’avons comparé notre DH qu’avec quatre études de bureaux. Dans l’une d’entre elles, un écart de 13 % reste inexpliqué.',
        'We have compared our DH with only four studies of offices. In one of them, a difference of 13% remains unexplained.'
      )
    : L(
        'Nous n’avons comparé notre calcul qu’avec quatre études de bureaux. Dans deux d’entre elles, des écarts d’éclairage, de chauffage ou de froid restent inexpliqués.',
        'We have compared our calculation with only four studies of offices. In two of them, differences in light, heating or cooling remain unexplained.'
      )
/** The same with its amounts, where one asks why there are two figures. */
export const howFar = (fig: Figure = 'bbio') =>
  fig === 'dh'
    ? L(
        'Avec la météo officielle et les règles proches de l’officiel, notre DH est égal à celui d’une des quatre études, 9 % au-dessous dans une autre et 13 % au-dessus dans une troisième. Dans la quatrième, il n’y a presque pas de DH, chez nous comme dans ses fichiers. Selon le texte, l’écart le plus grand est de 45 %.',
        'With the official weather and the rules close to official, our DH equals that of one of the four studies, is 9% below it in another and 13% above it in a third. The fourth has almost no DH, in our calculation as in its files. By the text the largest difference is 45%.'
      )
    : L(
        'Avec la météo officielle et les règles proches de l’officiel, notre Bbio est de 0 à 6 % au-dessus de celui des quatre études. Dans les deux aux écarts inexpliqués, notre éclairage dépasse celui du fichier d’environ 20 %, et notre froid de 18 % et de 83 %. Dans l’une des deux, notre chauffage est 19 % plus bas.',
        'With the official weather and the rules close to official, our Bbio is 0 to 6% above that of the four studies. In the two with unexplained differences, our light is about 20% above that of the file, and our cooling 18% and 83%. In one of the two our heating is 19% lower.'
      )
/** Beside the DH: which hours count, against which limit, and what is left out. All of it differs from homes, or could be thought to. */
export const howDhCounts = (cooled: boolean) =>
  L(
    'Seules comptent les heures de la journée où il y a du monde. La limite de confort suit le temps des jours d’avant, entre 26 et 28 °C.',
    'Only the hours of the day with people in the offices count. The comfort limit follows the weather of the days before, between 26 and 28 °C.'
  ) +
  (cooled
    ? L(
        ' Ces bureaux sont climatisés, mais le DH se calcule comme s’ils ne l’étaient pas.',
        ' These offices have cooling, but DH is calculated as if they had none.'
      )
    : '')
