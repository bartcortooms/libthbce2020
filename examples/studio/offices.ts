// What the page says of a building of offices alone, from a study. Only its Bbio is calculated, and it was compared with
// few studies: that is said beside its figures.
import { isOffice, saidOf } from './home-words.ts'
import { isDeclaration } from './house-kind.ts'
import { L } from './i18n.ts'
import type { Inputs } from './types.ts'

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

export const onlyBbio = () =>
  L('Pour des bureaux, seul le Bbio se calcule ici.', 'For offices only Bbio is calculated here.')
// The four studies and their differences stand in docs/validation.md, "Offices, Bbio predicted first".
/** Beside the figures: on how little our Bbio of offices rests. */
export const comparedWith = () =>
  L(
    'Nous n’avons comparé notre calcul qu’avec quatre études de bureaux. Dans deux d’entre elles, des écarts d’éclairage, de chauffage ou de froid restent inexpliqués.',
    'We have compared our calculation with only four studies of offices. In two of them, differences in light, heating or cooling remain unexplained.'
  )
/** The same with its amounts, where one asks why there are two figures. */
export const howFar = () =>
  L(
    'Avec la météo officielle et les règles proches de l’officiel, notre Bbio est de 0 à 6 % au-dessus de celui des quatre études. Dans les deux aux écarts inexpliqués, notre éclairage dépasse celui du fichier d’environ 20 %, et notre froid de 18 % et de 83 %. Dans l’une des deux, notre chauffage est 19 % plus bas.',
    'With the official weather and the rules close to official, our Bbio is 0 to 6% above that of the four studies. In the two with unexplained differences, our light is about 20% above that of the file, and our cooling 18% and 83%. In one of the two our heating is 19% lower.'
  )
