// What the calculation does with a choice of equipment in this house, said right under that choice. Only what somebody
// needs to understand the result: the rest is in the calculation itself.
import { h } from './live.ts'
import { L, n } from './i18n.ts'
import { coldIn, margin } from './air-living.ts'
import { isGround } from './ground.ts'
import { groundOf } from './own-ground.ts'
import { exchangerWords, tooSmall } from './product-words.ts'
import { computed, visible } from './figures.ts'
import { cepParts } from './lessons.ts'
import { garagePipeM, inGarage } from './garage-water.ts'
import { extractWords, onExtract } from './extract-water.ts'
import type { InGarage } from './garage-water.ts'
import { reach } from './rooms.ts'
import { declare } from './model.ts'
import type { Child } from './dom.ts'
import type { Cold } from './air-living.ts'
import { isDescribed } from './house-kind.ts'
import type { EnergyRun, Inputs, Run } from './types.ts'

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
/** What the result rests on, where the visitor chooses the heat pump that takes its heat from the ground. */
function groundWords(inputs: Inputs) {
  const { values, keys, given } = groundOf(inputs),
    [winter, summer] = [values.groundWinter, values.groundSummer].map(value => n(value, 1))
  const what = !given
    ? L(
        `La machine, la sonde et le sol (${winter}\u00a0°C l’hiver, ${summer}\u00a0°C l’été) sont supposés.`,
        `The machine, the probe and the ground (${winter}\u00a0°C in winter, ${summer}\u00a0°C in summer) are assumed.`
      )
    : L(
        `Le calcul prend un COP de ${n(values.pumpCop, 1)}, une sonde de ${n(values.probeM, 0)} m et un sol de ${winter}\u00a0°C l’hiver, ${summer}\u00a0°C l’été${given < keys.length ? ', en partie supposés' : ''}.`,
        `The calculation takes a COP of ${n(values.pumpCop, 1)}, a probe of ${n(values.probeM, 0)} m and ground of ${winter}\u00a0°C in winter, ${summer}\u00a0°C in summer${given < keys.length ? ', partly assumed' : ''}.`
      )
  return (
    what +
    L(
      ' L’écart avec une pompe sur l’air dépend de ces valeurs.',
      ' The difference with a heat pump on the air depends on these values.'
    )
  )
}
/** What a floor cooled by the ground is not, and what its effect rests on. */
function cooledFloorWords(inputs: Inputs) {
  const { keys, given } = groundOf(inputs),
    [fr, en] = !given
      ? [', supposés ici', ', which are assumed here']
      : given < keys.length
        ? [', en partie supposés ici', ', which are partly assumed here']
        : ['', '']
  return L(
    `Ce n’est pas une climatisation. L’effet dépend beaucoup du sol et de la sonde${fr} ; l’eau qui peut se déposer sur un sol froid n’est pas calculée.`,
    `This is no air conditioning. The effect depends a lot on the ground and the probe${en}; the water that can settle on a cold floor is not calculated.`
  )
}
/** What a lower Cep means, where the summer allowance falls. Nothing where it does not, or without a house to compare with. */
export function allowanceWords(before: Run | undefined, after: Run | undefined) {
  if (!before || !after || !computed(before.report.cep) || !computed(after.report.cep)) return ''
  const [a, b] = [before, after].map(run => cepParts(run as EnergyRun)),
    fall = visible('cep', b.allowance + b.bought - a.allowance - a.bought)
  if (fall >= 0 || visible('cep', b.allowance - a.allowance) >= 0) return ''
  return b.bought < a.bought
    ? L(
        ' Le Cep baisse en partie par le forfait d’été, qui n’est pas une économie d’électricité.',
        ' Cep falls partly by the summer allowance, which is no electricity saved.'
      )
    : L(
        ' Le Cep baisse par le forfait d’été, pas par une économie d’électricité.',
        ' Cep falls by the summer allowance, not by electricity saved.'
      )
}
/** What is said of the choice in use, on the setting it belongs to. */
export function noteUnder(key: string, inputs: Inputs, correct: () => void, before?: Run, after?: Run): Child {
  if (key === 'water' && inputs.water === 'solar')
    return L(
      'Ses valeurs sont indicatives : elles ne viennent d’aucun produit vendu. Les capteurs sont supposés sans ombre.',
      'Its values are illustrative: they come from no product on sale. The collectors are assumed to have no shade.'
    )
  if (key === 'water' && onExtract(inputs.water)) return extractWords(inputs.vent, isDescribed(inputs))
  if (key === 'water' && inGarage(inputs.water)) return garageWords(inputs.water)
  if (key === 'heat' && isGround(inputs.heat))
    return inputs.heat === 'ground-cooled'
      ? cooledFloorWords(inputs) + allowanceWords(before, after)
      : groundWords(inputs)
  if (key === 'vent' && inputs.vent === 'recovery') return exchangerWords(inputs)
  const cold = key === 'heat' ? coldOf(inputs) : undefined
  if (!cold) return key === 'heat' ? tooSmall(inputs, after) : null
  if (!isDescribed(inputs)) return unitWords(cold)
  return [
    unitWords(cold) + ' ',
    h(
      'button.link',
      { type: 'button', 'data-key': 'correct-rooms', onclick: correct },
      L('Corriger les pièces', 'Correct the rooms')
    )
  ]
}
