// What the page says of a building without homes, from a study: offices, a school, higher education. The words for one use
// are in use-words.ts. The DH and the Cep of offices are calculated where the library knows their equipment.
import { hasOfficeCep } from './compile.ts'
import { saidOf } from './home-words.ts'
import { isDeclaration } from './house-kind.ts'
import { L } from './i18n.ts'
import { rulesNote } from './rules.ts'
import { hasDhByText, useWords, whyBbioAlone, withoutHomes } from './use-words.ts'
import type { BioclimaticDeclaration } from '../../dist/index.js'
import type { Declared, Figure, Inputs } from './types.ts'

interface Held {
  /** What is declared, when it has no homes. */
  house: Declared | undefined
  /** Its declaration has the equipment that Cep needs. */
  cep: boolean
}
type Holding = Pick<Inputs, 'example' | 'json'> | undefined
let last: (Held & { json: string }) | undefined
function held(inputs: Holding): Held {
  if (!inputs || !isDeclaration(inputs)) return { house: undefined, cep: false }
  const { json } = inputs
  if (last?.json !== json) {
    last = { json, house: undefined, cep: false }
    try {
      const house = JSON.parse(json) as Declared
      if (withoutHomes(house)) last = { json, house, cep: hasOfficeCep(house) }
    } catch {
      // What is wrong with it is said where it is written.
    }
  }
  return last
}
/** What these settings declare, when it has no homes: offices, a school. A text that cannot be read has nothing. */
export const heldWithoutHomes = (inputs: Holding) => held(inputs).house
/** Whether these settings hold a declaration without homes. */
export const holdsNoHomes = (inputs: Holding) => held(inputs).house !== undefined
/** Whether some equipment of it is not calculated, or none of it, so that it has no Cep. */
export const lacksCepHere = (inputs: Holding) => {
  const { house, cep } = held(inputs)
  return house !== undefined && !cep
}
/** Whether only its Bbio can be calculated. */
export const hasBbioAlone = (inputs: Holding) => whyBbioAlone(held(inputs).house) !== undefined
/** The words for the building of these settings, in the sentences that call every home a house. */
export const buildingWords = (inputs: Holding) => saidOf(holdsNoHomes(inputs) ? 'building' : 'homes')

/** Why a declaration without homes has no DH, or no Cep. */
export const noYearHere = (house: unknown, fig: Figure) => whyBbioAlone(house) ?? withoutEquipment(house, fig)
function withoutEquipment(house: unknown, fig: Figure) {
  const { of } = useWords(house)!
  return fig === 'cep'
    ? L(
        `La déclaration ${of} n’a pas tous les équipements que le Cep demande.`,
        `The declaration ${of} does not have all the equipment that Cep needs.`
      )
    : L(
        `La déclaration ${of} n’a pas les équipements que le DH demande.`,
        `The declaration ${of} does not have the equipment that DH needs.`
      )
}
/** Which rules their Cep follows, whatever the choice for the other two figures. */
export const cepByText = (house: unknown) => {
  const [of, inEnglish] = hasDhByText(house)
    ? ['des bâtiments d’enseignement', 'buildings for teaching']
    : ['des bureaux', 'offices']
  return L(
    `Le Cep ${of} suit seulement le texte publié : il n’a pas encore de règles proches de l’officiel.`,
    `The Cep of ${inEnglish} follows the published text only: it has no rules close to official yet.`
  )
}
/** Which rules the DH of teaching follows, whatever the choice. */
export const dhByText = () =>
  L(
    'Le DH des bâtiments d’enseignement suit seulement le texte publié : aucun résultat n’appuie encore d’autres règles.',
    'The DH of buildings for teaching follows the published text only: no results support other rules yet.'
  )
/** Under an account of DH whose equations are those of the text: whether some of what goes into them follows another rule. */
export const dhRulesNote = (house: unknown) => (hasDhByText(house) ? rulesNote() && ' ' + dhByText() : rulesNote())
/** Beside the DH: which hours count, against which limit, and what is left out. All of it differs from homes, or could be thought to. */
export const howDhCounts = (house: Declared) =>
  L(
    'Seules comptent les heures de la journée où il y a du monde. La limite de confort suit le temps des jours d’avant, entre 26 et 28 °C.',
    `Only the hours of the day with people ${useWords(house)!.inside} count. The comfort limit follows the weather of the days before, between 26 and 28 °C.`
  ) +
  ((house as BioclimaticDeclaration).building.zones.some(({ isCooled }) => isCooled)
    ? L(
        ' Il y a une climatisation, mais le DH se calcule comme si elle était éteinte.',
        ' There is cooling, but DH is calculated as if it were off.'
      )
    : '') +
  (hasDhByText(house) && rulesNote() ? ' ' + dhByText() : '')
