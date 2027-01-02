// What the page says of a building without homes, from a study: offices, a school, higher education. The words for one use
// are in use-words.ts. The DH and the Cep of offices are calculated where the library knows their equipment.
import { hasOfficeCep } from './compile.ts'
import { saidOf } from './home-words.ts'
import { isDeclaration, isOffices } from './house-kind.ts'
import { declareOffices, officeKeys } from './office-house.ts'
import { L } from './i18n.ts'
import { rules } from './rules.ts'
import { useWords, withoutHomes } from './use-words.ts'
import { besideOf, hasCepBeside, isLeftOpen, leftOpenWords } from './uses.ts'
import type { BioclimaticDeclaration } from '../../dist/index.js'
import type { Declared, Figure, Inputs } from './types.ts'

interface Held {
  /** What is declared, when it has no homes. */
  house: Declared | undefined
  /** Its declaration has the equipment that Cep needs. */
  cep: boolean
}
type Holding = Inputs | undefined
let last: (Held & { json: string }) | undefined, lastOffices: (Held & { mark: string }) | undefined
/** Of described offices: the same object for the same settings, for who compares by it. */
function heldOffices(inputs: Inputs): Held {
  const mark = [inputs.zone, ...officeKeys.map(key => inputs[key])].join()
  if (lastOffices?.mark !== mark) lastOffices = { mark, house: declareOffices(inputs), cep: true }
  return lastOffices
}
function held(inputs: Holding): Held {
  if (isOffices(inputs)) return heldOffices(inputs!)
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
  return house !== undefined && (!cep || isLeftOpen(house, rules()))
}
/** The words for the building of these settings, in the sentences that call every home a house. */
export const buildingWords = (inputs: Holding) => saidOf(holdsNoHomes(inputs) ? 'building' : 'homes')

/** Why a declaration without homes has no DH, or no Cep. */
export const noYearHere = (house: unknown, fig: Figure) =>
  (fig === 'cep' && besideOf(house) ? noCepOfUses(house) : undefined) ?? withoutEquipment(house, fig)
/** Why a part of a building with several uses shows no Cep, where the reason is not its own equipment. */
export function noCepOfUses(house: unknown) {
  if (isLeftOpen(house, rules())) return leftOpenWords()
  return hasCepBeside(house)
    ? undefined
    : L(
        'Le Cep est celui du bâtiment entier. La déclaration n’a pas tous les équipements qu’il demande.',
        'Cep is that of the whole building. The declaration does not have all the equipment that it needs.'
      )
}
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
/** Beside the DH: which hours count, against which limit, and what is left out. All of it differs from homes, or could be thought to. */
export const howDhCounts = (house: Declared) =>
  L(
    'Seules comptent les heures où il y a du monde. La limite de confort suit le temps des jours d’avant, entre 26 et 28 °C.',
    `Only the hours with people ${useWords(house)!.inside} count. The comfort limit follows the weather of the days before, between 26 and 28 °C.`
  ) +
  // Eq. 2544: people sleep there, as at home.
  ((house as BioclimaticDeclaration).building.zones.some(({ usage }) => usage === 19)
    ? L(' De 23 h à 7 h, elle reste à 26 °C.', ' From 23:00 to 7:00 it stays at 26 °C.')
    : '') +
  ((house as BioclimaticDeclaration).building.zones.some(({ isCooled }) => isCooled)
    ? L(
        ' Il y a une climatisation, mais le DH se calcule comme si elle était éteinte.',
        ' There is cooling, but DH is calculated as if it were off.'
      )
    : '')
