// What the calculation does with a choice of equipment in this house, said right under that choice. Only what somebody
// needs to understand the result: the rest is in the calculation itself.
import { h } from './live.ts'
import { L, n } from './i18n.ts'
import { coldIn, margin } from './air-living.ts'
import { inGarage } from './garage-water.ts'
import type { InGarage } from './garage-water.ts'
import { reach } from './rooms.ts'
import { declare } from './model.ts'
import type { Child } from './dom.ts'
import type { Cold } from './air-living.ts'
import type { Inputs } from './types.ts'

/** The cold for which a unit in the living room is judged, or nothing with another heating. */
export const coldOf = (inputs: Inputs): Cold | undefined =>
  inputs.heat === 'air-living' ? coldIn(declare(inputs)) : undefined
const watts = (value: number) => n(Math.round(value / 10) * 10, 0) + '\u00a0W'
/** What the unit in the living room counts for, and why. The result jumps at this limit. */
export function unitWords({ outdoorC, unitW, needW, helps, helpedM2, apartM2 }: Cold) {
  const cold = n(outdoorC, 1) + '\u00a0°C',
    alone = apartM2
      ? L(
          ` ${n(apartM2, 1)}\u00a0m² de pièces n’ont que leurs radiateurs : la zone de l’unité a ${reach} m² au plus.`,
          ` ${n(apartM2, 1)}\u00a0m² of rooms have their heaters alone: the unit can serve ${reach} m² at most.`
        )
      : ''
  if (!helpedM2)
    return (
      L(
        'L’unité ne chauffe que le séjour. Les radiateurs électriques chauffent seuls les autres pièces.',
        'The unit heats the living room only. The electric heaters heat the other rooms alone.'
      ) + alone
    )
  return (
    (helps
      ? L(
          `Par grand froid (${cold} dehors), l’unité donne ${watts(unitW)}, plus que ${n(margin, 1)} fois ce qu’il faut au séjour (${watts(needW)}). Elle aide donc aussi à chauffer les autres pièces, sauf les salles de bains.`,
          `In deep cold (${cold} outside) the unit gives ${watts(unitW)}, more than ${n(margin, 1)} times what the living room needs (${watts(needW)}). So it also helps to heat the other rooms, but not the bathrooms.`
        )
      : L(
          `L’unité est trop faible pour aider les autres pièces : par grand froid (${cold} dehors), elle donne ${watts(unitW)}, moins que ${n(margin, 1)} fois ce qu’il faut au séjour (${watts(needW)}). Le calcul ne la compte que pour le séjour. Si le séjour demandait moins de ${watts(unitW / margin)}, elle aiderait ailleurs aussi, et les chiffres changeraient d’un coup.`,
          `The unit is too weak to help the other rooms: in deep cold (${cold} outside) it gives ${watts(unitW)}, less than ${n(margin, 1)} times what the living room needs (${watts(needW)}). The calculation counts it for the living room only. If the living room needed less than ${watts(unitW / margin)}, it would help elsewhere too, and the figures would change at once.`
        )) + alone
  )
}
/** What a tank in the garage changes, and what the calculation leaves out (AMB-118 and AMB-119). */
export const garageWords = (water: InGarage) =>
  L(
    'Le garage est plus froid que la maison l’hiver : le ballon y perd plus de chaleur, et les pièces n’en profitent pas.',
    'The garage is colder than the house in winter: the tank loses more heat there, and the rooms get none of it.'
  ) +
  (water === 'heat-pump-garage'
    ? L(
        ' Le calcul ne compte ni l’air froid que la machine souffle dans le garage, ni un ventilateur de gaine : la vraie consommation serait plus haute.',
        ' The calculation counts neither the cold air that the machine blows into the garage nor a duct fan: the real consumption would be higher.'
      )
    : '')
/** Under the choice in use, on the setting it belongs to. */
export function noteUnder(key: string, inputs: Inputs, correct: () => void): Child {
  if (key === 'water' && inputs.water === 'solar')
    return h(
      'p.choiceNote',
      L(
        'Ses valeurs sont indicatives : elles ne viennent d’aucun produit vendu. Les capteurs sont supposés sans ombre.',
        'Its values are illustrative: they come from no product on sale. The collectors are assumed to have no shade.'
      )
    )
  if (key === 'water' && inGarage(inputs.water)) return h('p.choiceNote', garageWords(inputs.water))
  const cold = key === 'heat' ? coldOf(inputs) : undefined
  if (!cold) return null
  return h(
    'p.choiceNote',
    unitWords(cold),
    inputs.example === 'mine'
      ? [
          L(' Surfaces des pièces et besoin du séjour : ', ' Areas of the rooms and need of the living room: '),
          h(
            'button.link',
            { type: 'button', 'data-key': 'correct-rooms', onclick: correct },
            L('les corriger', 'correct them')
          ),
          '.'
        ]
      : null
  )
}
