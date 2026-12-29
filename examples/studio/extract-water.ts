// A water heater that takes its heat from the air that ventilation takes out of the house. What it is, which house can have
// it, and the machine of a described house. Where the values come from: docs/studio/equipment.md, "The hot water of a described house".
import { exampleExtractWater } from '../../dist/index.js'
import { airFlow, leastFlow } from './fitted.ts'
import { machineOf } from './garage-water.ts'
import { L, n } from './i18n.ts'
import type { Fit } from './fitted.ts'
import type { EnergyRun, Inputs, Run, Water } from './types.ts'

export const onExtract = (water: Water) => water === 'heat-pump-extract'
/** The machine as the rest of the equipment goes with it: neither its place nor its air changes which heating it can stand beside. */
export const besideHeating = (water: Water): Water => (onExtract(water) ? 'heat-pump' : machineOf(water))
/** Why the ventilation gives this water heater no air that can be calculated, or nothing. */
export const airRefusal = ({ water, vent }: Pick<Inputs, 'water' | 'vent'>) =>
  onExtract(water) && vent === 'recovery'
    ? L(
        'Avec un double flux, la méthode ne dit pas si ce chauffe-eau reçoit l’air avant ou après l’échangeur.',
        'With heat recovery, the method does not say if this water heater gets the air before or after the exchanger.'
      )
    : undefined

/**
 * One product on sale, by the air that passes it in m³/h: COP and electric power with air at 20 °C and water at 45 °C, and
 * the loss of its tank in W/K. The maker prints them for the calculation of Th-BCE. No other maker with such values was found.
 */
const printed = [
  { flow: 49.1, cop: 4.49, absorbedW: 120, loss: 2.23 },
  { flow: 100, cop: 4.81, absorbedW: 140, loss: 2.17 },
  { flow: 222.8, cop: 5.33, absorbedW: 140, loss: 2.33 }
] as const
/** The power of its fan beside ventilation that follows humidity, in W: from the smallest home to the largest. */
const printedFan = [17.8, 26.8] as const
/** The air that the fan moves, with the leaks of the ducts, in m³/h. A test holds it to what the library finds. */
export const fanFlow = (fit: Fit, vent: Inputs['vent']) =>
  vent === 'hygro' ? leastFlow(fit.rooms) : 1.3 * airFlow(fit) + 18
/** The machine at this flow, between two of its tests (AMB-176). Outside them the nearest one counts. */
export function machineAt(flow: number) {
  const i = flow < printed[1].flow ? 0 : 1,
    [a, b] = [printed[i], printed[i + 1]],
    share = Math.min(1, Math.max(0, (flow - a.flow) / (b.flow - a.flow))),
    at = (key: 'cop' | 'absorbedW' | 'loss') => a[key] + (b[key] - a[key]) * share
  return { cop: at('cop'), absorbedW: at('absorbedW'), loss: at('loss') }
}
/** The power of the fan of a described house with this water heater. The larger the house, the more. Two to seven main rooms. */
export const fanW = ({ rooms }: Fit) =>
  printedFan[0] + ((printedFan[1] - printedFan[0]) * (Math.min(7, Math.max(2, rooms)) - 2)) / 5

const source =
  'Atelier — values that one maker prints for its water heater on extracted air, taken at the air flow of this house; no certificate was seen'
interface Heater {
  generator: { extractedAir: object }
  tank: object
}
/** Puts the water heater of the library's example in place of the present one, with its ducts. */
export function toExtract(installation: object) {
  const { domesticHotWater } = exampleExtractWater().installation
  Object.assign(installation, { domesticHotWater: structuredClone(domesticHotWater) })
}
/** Gives a described house the product instead of the machine of the example, and the fan that goes with it. */
export function printedMachine(house: object, fit: Fit, vent: Inputs['vent']) {
  const { installation, ventilation } = house as {
      installation: { domesticHotWater: Heater }
      ventilation: object
    },
    { generator, tank } = installation.domesticHotWater,
    { cop, absorbedW, loss } = machineAt(fanFlow(fit, vent))
  Object.assign(generator, {
    // Tested, but without a certificate that we have seen: the method takes 90 % of the COP (Eq. 1238).
    performance: { kind: 'MEASURED_PIVOT', status: 'JUSTIFIED', copPivot: cop, absorbedPowerPivotW: absorbedW },
    // The tests were done with as little air as this, so what the machine takes from it is in their results already.
    extractedAir: { ...generator.extractedAir, lowestOutletC: 'NONE', source },
    source
  })
  Object.assign(tank, { standingLossStatus: 'JUSTIFIED', standingLossCoefficient: loss, source })
  if (vent === 'hygro')
    Object.assign(ventilation, { fanBaseW: fanW(fit), fanPeakW: fanW(fit), fanPowerReference: source })
}

/** What it is, for somebody who never heard of it. A described house has the fan of the product, where one is printed. */
export const extractWords = (vent: Inputs['vent'], described: boolean) =>
  L(
    'Il prend sa chaleur dans l’air tiède que la ventilation sort de la maison, au lieu de l’air du dehors. ',
    'It takes its heat from the warm air that the ventilation takes out of the house, not from the outside air. '
  ) +
  (described && vent === 'hygro'
    ? L('La ventilation consomme alors plus d’électricité. ', 'The ventilation then uses more electricity. ')
    : '') +
  (described
    ? L(
        'Ses valeurs sont celles d’un seul modèle vendu en France.',
        'Its values are those of one model on sale in France.'
      )
    : L('Ses valeurs sont indicatives.', 'Its values are illustrative.'))

/** Whether the only water heater of this year took its heat from the extracted air. */
export function tookHouseAir(run: Run) {
  const heater = (run as Partial<EnergyRun>).report?.finalEnergy?.detail?.annual.thermodynamicWaterHeater
  return heater !== undefined && !heater.heaters && heater.hoursLimitedByExtractedAir !== undefined
}
/** How often there was too little of that air, in words. Nothing where that never was so. */
export const limitedWords = (hours: number) =>
  hours
    ? L(
        ` Pendant ${n(hours, 0)} heure${hours > 1 ? 's' : ''} de l’année, cet air ne donne pas toute la chaleur que la machine pourrait prendre.`,
        ` In ${n(hours, 0)} hour${hours > 1 ? 's' : ''} of the year this air does not give all the heat that the machine could take.`
      )
    : ''
