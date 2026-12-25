// What the calculation does with a choice of equipment in this house, said right under that choice. Only what somebody
// needs to understand the result: the rest is in the calculation itself.
import { h } from './live.ts'
import { L, n } from './i18n.ts'
import { coldIn, margin } from './air-living.ts'
import { isGround, probe } from './ground.ts'
import { wallFan } from './own-fan.ts'
import { garagePipeM, inGarage } from './garage-water.ts'
import type { InGarage } from './garage-water.ts'
import { reach } from './rooms.ts'
import { declare } from './model.ts'
import type { Child } from './dom.ts'
import type { Cold } from './air-living.ts'
import type { Inputs } from './types.ts'

/** The cold for which a unit in the living room is judged, or nothing with another heating. */
export const coldOf = (inputs: Inputs): Cold | undefined =>
  inputs.heat === 'air-living' ? coldIn(declare(inputs)) : undefined
const watts = (value: number, round = Math.round) => n(round(value / 10) * 10, 0) + '\u00a0W'
const degrees = (value: number) => n(value, 1) + '\u00a0°C'
/** What the unit in the living room does for the other rooms, and why. `limitWords` has the rule behind it. */
export function unitWords({ outdoorC, unitW, needW, helps, helpedM2, apartM2 }: Cold) {
  const alone = apartM2
    ? L(
        ` ${n(apartM2, 1)}\u00a0m² de pièces restent hors de sa portée, qui est de ${reach}\u00a0m².`,
        ` ${n(apartM2, 1)}\u00a0m² of rooms stay out of its reach, which is ${reach}\u00a0m².`
      )
    : ''
  if (!helpedM2)
    return (
      L(
        'L’unité ne chauffe que le séjour. Les radiateurs chauffent seuls les autres pièces.',
        'The unit heats the living room only. The heaters heat the other rooms alone.'
      ) + alone
    )
  return (
    L(
      `Par grand froid (${degrees(outdoorC)}), l’unité donne ${watts(unitW)} et le séjour en demande ${watts(needW)}. `,
      `In deep cold (${degrees(outdoorC)}) the unit gives ${watts(unitW)} and the living room needs ${watts(needW)}. `
    ) +
    (helps
      ? L(
          'Elle aide aussi les autres pièces, sauf les salles de bains.',
          'It also helps the other rooms, but not the bathrooms.'
        )
      : L(
          `C’est trop ${unitW < needW ? 'peu' : 'juste'} pour aider les autres pièces : leurs radiateurs les chauffent seuls.`,
          'That is too little to help the other rooms: their heaters heat them alone.'
        )) +
    alone
  )
}
/** The rule of the method for that help, and where the result jumps. Said in the calculation. */
export function limitWords({ outdoorC, unitW, needW, helps, helpedM2 }: Cold) {
  if (!helpedM2) return ''
  return (
    L(
      `Le calcul laisse la pompe aider les autres pièces si elle donne au moins ${n(margin, 1)} fois ce qu’il faut au séjour par grand froid. Ici, à ${degrees(outdoorC)}, elle donne ${watts(unitW)} et le séjour en demande ${watts(needW)}, soit ${n(unitW / needW, 2)} fois. `,
      `The calculation lets the heat pump help the other rooms if it gives at least ${n(margin, 1)} times what the living room needs in deep cold. Here, at ${degrees(outdoorC)}, it gives ${watts(unitW)} and the living room needs ${watts(needW)}, which is ${n(unitW / needW, 2)} times. `
    ) +
    (helps
      ? L(
          `Si le séjour demandait plus de ${watts(unitW / margin, Math.ceil)}, elle ne compterait que pour lui, et les chiffres changeraient d’un coup.`,
          `If the living room needed more than ${watts(unitW / margin, Math.ceil)}, it would count for that room only, and the figures would change at once.`
        )
      : L(
          `Si le séjour demandait moins de ${watts(unitW / margin, Math.floor)}, elle aiderait ailleurs aussi, et les chiffres changeraient d’un coup.`,
          `If the living room needed less than ${watts(unitW / margin, Math.floor)}, it would help elsewhere too, and the figures would change at once.`
        ))
  )
}
/** What a tank in the garage changes, and the largest thing that the calculation leaves out (AMB-118 and AMB-119). */
export const garageWords = (water: InGarage) =>
  L(
    'Le garage est plus froid l’hiver : le ballon y perd plus de chaleur.',
    'The garage is colder in winter: the tank loses more heat there.'
  ) +
  (water === 'heat-pump-garage'
    ? L(
        ' Le calcul ne compte pas l’air froid que la machine y souffle, donc la vraie consommation serait plus haute.',
        ' The calculation does not count the cold air that the machine blows into it, so the real consumption would be higher.'
      )
    : '')
/** The rest of it, said in the calculation. */
export const garageDetail = (water: InGarage) =>
  L(
    `La chaleur que le ballon perd dans le garage ne sert pas aux pièces. ${garagePipeM} m de tuyau y passent : c’est une valeur supposée.`,
    `The heat that the tank loses in the garage does not serve the rooms. ${garagePipeM} m of pipe run there: that is an assumed value.`
  ) +
  (water === 'heat-pump-garage'
    ? L(
        ' Deux choses ne sont pas comptées : l’air froid que la machine souffle dans le garage, et le ventilateur d’une gaine qui le mènerait dehors. Les deux augmenteraient la consommation.',
        ' Two things are not counted: the cold air that the machine blows into the garage, and the fan of a duct that would take it outside. Both would raise the consumption.'
      )
    : '')
/** What is assumed of the ground, where the visitor chooses the heat pump that takes its heat there. */
const groundWords = () =>
  L(
    `La machine, la sonde et le sol (${probe.minimumGroundC} °C l’hiver, ${probe.maximumGroundC} °C l’été) sont supposés. L’écart avec une pompe sur l’air dépend de ces valeurs.`,
    `The machine, the probe and the ground (${probe.minimumGroundC} °C in winter, ${probe.maximumGroundC} °C in summer) are assumed. The difference with a heat pump on the air depends on these values.`
  )
/** What a floor cooled by the ground is not, and what a lower Cep then means. */
const cooledFloorWords = () =>
  L(
    'Ce n’est pas une climatisation, et l’eau qui peut se déposer sur un sol froid n’est pas calculée. Si le Cep baisse face au même plancher non rafraîchi, c’est par le forfait d’été, pas par une économie d’électricité.',
    'This is no air conditioning, and the water that can settle on a cold floor is not calculated. If Cep is lower than with the same floor left uncooled, that is the summer allowance, not electricity saved.'
  )
/** What is assumed of a fan in the wall of a bathroom. */
const wallFanWords = () =>
  L(
    `Ce petit ventilateur est supposé : ${wallFan.baseM3PerHour} m³/h, ${wallFan.peakM3PerHour} quand l’air est humide. L’autre prend le reste de l’air, dans les autres pièces d’eau.`,
    `This small fan is assumed: ${wallFan.baseM3PerHour} m³/h, ${wallFan.peakM3PerHour} when the air is humid. The other one takes the rest of the air, in the other wet rooms.`
  )
/** What is said of the choice in use, on the setting it belongs to. */
export function noteUnder(key: string, inputs: Inputs, correct: () => void): Child {
  if (key === 'water' && inputs.water === 'solar')
    return L(
      'Ses valeurs sont indicatives : elles ne viennent d’aucun produit vendu. Les capteurs sont supposés sans ombre.',
      'Its values are illustrative: they come from no product on sale. The collectors are assumed to have no shade.'
    )
  if (key === 'water' && inGarage(inputs.water)) return garageWords(inputs.water)
  if (key === 'heat' && isGround(inputs.heat))
    return inputs.heat === 'ground-cooled' ? cooledFloorWords() : groundWords()
  if (key === 'vent' && inputs.vent === 'fixed-apart') return wallFanWords()
  const cold = key === 'heat' ? coldOf(inputs) : undefined
  if (!cold) return null
  if (inputs.example !== 'mine') return unitWords(cold)
  return [
    unitWords(cold) + ' ',
    h(
      'button.link',
      { type: 'button', 'data-key': 'correct-rooms', onclick: correct },
      L('Corriger les pièces', 'Correct the rooms')
    )
  ]
}
