// What the page says of a building of offices alone, from a study. Its figures were compared with few studies: that is said
// beside them. Its Cep is calculated where the library knows all of its equipment.
import { hasOfficeCep } from './compile.ts'
import { isOffice, saidOf } from './home-words.ts'
import { isDeclaration } from './house-kind.ts'
import { L } from './i18n.ts'
import type { Declared, Figure, Inputs } from './types.ts'

interface Held {
  office: boolean
  /** Its declaration has the equipment that Cep needs. */
  cep: boolean
}
let last: (Held & { json: string }) | undefined
function held(inputs: Pick<Inputs, 'example' | 'json'> | undefined): Held {
  if (!inputs || !isDeclaration(inputs)) return { office: false, cep: false }
  const { json } = inputs
  if (last?.json !== json) {
    let office = false,
      cep = false
    try {
      const house = JSON.parse(json) as Declared
      office = isOffice(house)
      cep = office && hasOfficeCep(house)
    } catch {
      // What is wrong with it is said where it is written.
    }
    last = { json, office, cep }
  }
  return last
}
/** Whether these settings hold a declaration of offices. A text that cannot be read holds none. */
export const holdsOffice = (inputs: Pick<Inputs, 'example' | 'json'> | undefined) => held(inputs).office
/** Whether they are offices of which some equipment is not calculated, so that they have no Cep. */
export const officeLacksCep = (inputs: Pick<Inputs, 'example' | 'json'> | undefined) => {
  const { office, cep } = held(inputs)
  return office && !cep
}
/** The words for the building of these settings, in the sentences that call every home a house. */
export const buildingWords = (inputs: Pick<Inputs, 'example' | 'json'> | undefined) =>
  saidOf(holdsOffice(inputs) ? 'offices' : 'homes')

/** Why a declaration of offices has no DH, or no Cep. */
export const notOfOffices = (fig: Figure) =>
  fig === 'cep'
    ? L(
        'Cette déclaration de bureaux n’a pas tous les équipements que le Cep demande.',
        'This declaration of offices does not have all the equipment that Cep needs.'
      )
    : L(
        'Cette déclaration de bureaux n’a pas les équipements que le DH demande.',
        'This declaration of offices does not have the equipment that DH needs.'
      )
/** Which rules their Cep follows, whatever the choice for the other two figures. */
export const cepByText = () =>
  L(
    'Le Cep des bureaux suit seulement le texte publié : il n’a pas encore de règles proches de l’officiel.',
    'The Cep of offices follows the published text only: it has no rules close to official yet.'
  )
// The studies and their differences stand in docs/validation.md, "Offices, Bbio predicted first", "Offices, DH
// predicted first", "An office, Cep predicted first", "More offices, Cep predicted first" and "An office with one machine, Cep predicted first".
/** Beside the figures: on how little those of offices rest. */
export const comparedWith = (fig: Figure = 'bbio') =>
  fig === 'cep'
    ? L(
        'Nous n’avons comparé notre Cep qu’avec cinq études de bureaux. Dans deux d’entre elles, des écarts de 8 et 11 % restent inexpliqués.',
        'We have compared our Cep with only five studies of offices. In two of them, differences of 8 and 11% remain unexplained.'
      )
    : fig === 'dh'
      ? L(
          'Nous n’avons comparé notre DH qu’avec cinq études de bureaux. Dans trois d’entre elles, des écarts de 6 à 14 % restent inexpliqués.',
          'We have compared our DH with only five studies of offices. In three of them, differences of 6 to 14% remain unexplained.'
        )
      : L(
          'Nous n’avons comparé notre calcul qu’avec cinq études de bureaux. Dans trois d’entre elles, des écarts d’éclairage, de chauffage ou de froid restent inexpliqués.',
          'We have compared our calculation with only five studies of offices. In three of them, differences in light, heating or cooling remain unexplained.'
        )
/** The same with its amounts, where one asks why there are two figures. */
export const howFar = (fig: Figure = 'bbio') =>
  fig === 'cep'
    ? L(
        'Avec la météo officielle, notre Cep est de 3 à 4 % au-dessus de celui de trois des cinq études. L’une des trois a du froid : nous y comptons 44 % d’eau chaude et 15 % de froid en plus, et 5 % de chauffage en moins. Dans la quatrième, sur un réseau de chaleur, notre Cep est 8 % au-dessous : nous y comptons 18 % de chaleur du réseau en moins et 15 % d’éclairage en plus, et notre Cep,nr est 9 % au-dessus. Dans la cinquième, avec des ventilo-convecteurs, il est 11 % au-dessus : nous y comptons 31 % d’éclairage, 17 % de chauffage et 14 % de froid en plus.',
        'With the official weather, our Cep is 3 to 4% above that of three of the five studies. One of the three has cooling: there we count 44% more hot water, 15% more cooling and 5% less heating. In the fourth, on a heat network, our Cep is 8% below: there we count 18% less heat from the network and 15% more light, and our Cep,nr is 9% above it. In the fifth, with fan coils, it is 11% above: there we count 31% more light, 17% more heating and 14% more cooling.'
      )
    : fig === 'dh'
      ? L(
          'Avec la météo officielle et les règles proches de l’officiel, notre DH est égal à celui d’une des cinq études, 9 % au-dessous dans une autre, et 6 et 14 % au-dessus dans deux autres. Dans la cinquième, il n’y a presque pas de DH, chez nous comme dans ses fichiers. Selon le texte, l’écart le plus grand est de 46 %.',
          'With the official weather and the rules close to official, our DH equals that of one of the five studies, is 9% below it in another, and 6 and 14% above it in two others. The fifth has almost no DH, in our calculation as in its files. By the text the largest difference is 46%.'
        )
      : L(
          'Avec la météo officielle et les règles proches de l’officiel, notre Bbio est de 0 à 10 % au-dessus de celui des cinq études. Dans les trois aux écarts inexpliqués, notre éclairage dépasse celui du fichier d’environ 20 %, et notre froid de 8 à 21 %. Notre chauffage y est de 2 à 7 % plus bas.',
          'With the official weather and the rules close to official, our Bbio is 0 to 10% above that of the five studies. In the three with unexplained differences, our light is about 20% above that of the file, and our cooling 8 to 21%. Our heating is 2 to 7% lower there.'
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
