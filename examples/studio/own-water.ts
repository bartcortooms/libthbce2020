// The hot water of a described house. The form asks what heats the water and when. The machine itself is a usual one:
// the median of published tests, with the reduction that the method gives to a value nobody certified for this product.
// Where the values come from and what they are worth: docs/studio.md, "The hot water of a described house". No study of
// a real house was used.
import { describedBy } from './own.ts'
import type { Recharge } from './own.ts'
import type { House } from '../../dist/index.js'
import type { Inputs } from './types.ts'

const note = (text: string) => 'Atelier described house — ' + text
/** The tank of every machine, in litres. */
export const volumeL = 200
/** What a test of NF EN 16147 at 7 °C outside measures, with the taps of profile L (sheet 9.22, Table 305). */
export interface WaterTest {
  /** Time to heat the tank from cold, in minutes. */
  heatingMin: number
  /** Power it takes to stay warm, in W. */
  standbyW: number
  cop: number
  /** Temperature of the water in the tank, in °C. */
  waterC: number
}
/** What the calculation needs of the machine: its COP and power at 7 °C outside and 45 °C in the water, its losses. */
export interface WaterMachine {
  cop: number
  absorbedW: number
  /** W/K. */
  loss: number
}
/**
 * Medians of the Heat Pump Keymark database in the copy of the hplib project, April 2023, and what sheet 9.22 makes of
 * them for a tank of 200 L. `water-test.ts` runs the test of the sheet, and the tests of this page repeat it.
 */
export const usualPumps = {
  /** Air-to-water heat pumps for the rooms and the water. */
  heating: {
    test: { heatingMin: 95, standbyW: 36, cop: 3, waterC: 52.8 },
    machine: { cop: 3.3137, absorbedW: 1179.6, loss: 2.7992 }
  },
  /**
   * Heat pump water heaters. The median time is 421 minutes, for which the sheet has no solution: its nearest one takes
   * 420, and is 0.24 % away where the sheet allows 0.01 %. This is the exact solution for 420 minutes.
   */
  heater: {
    test: { heatingMin: 420, standbyW: 26.3, cop: 2.96, waterC: 53.3 },
    machine: { cop: 3.101, absorbedW: 340.8, loss: 1.9403 }
  }
} as const satisfies Record<string, { test: WaterTest; machine: WaterMachine }>
/** Losses of electric tanks at 65 °C in a room of 20 °C, in kWh a day: the median of ten of 200 L, few models. */
export const electricLossKwh = 1.73
/** W/K, from the difference of 45 K. */
const electricLoss = (electricLossKwh * 1000) / (45 * 24)

const programmes: Record<Recharge, 'PERMANENT' | 'NIGHT_ONLY' | 'DAY_ONLY'> = {
  any: 'PERMANENT',
  night: 'NIGHT_ONLY',
  day: 'DAY_ONLY'
}
/** The hours in which the calculation heats the tank (Annexe III, Eqs. 1811 and 1812): from the first to the second. */
export const rechargeHours = { night: [0, 5], day: [11, 17] } as const
/**
 * Whether the hours can be chosen. The calculation stops when a tank stays too cold for a week. The heat pump water heater
 * needs seven hours from cold, more than the night has. The element of the electric tank, 2.2 kW, falls short in the
 * larger houses. Every year from 50 to 110 m² passed in the four coldest zones, low and high. From 120 m² some did not.
 */
export function rechargeable(inputs: Inputs) {
  const { water } = inputs
  return water === 'same' || (water === 'tank' && describedBy(inputs).answers.area <= 100)
}

const pumpSource = note('median of the Heat Pump Keymark tests, converted by sheet 9.22 of the method for 200 L')
const performance = ({ cop, absorbedW }: WaterMachine) => ({
  // Neither certified nor tested for the product of this house: the method takes 80 % of it, and 2.7 at most.
  kind: 'DECLARED_COP',
  declaredCopPivot: cop,
  absorbedPowerPivotW: absorbedW
})
// The method has no declared losses. Of what it has, a test that is not a certificate comes nearest: 10 % more.
const losses = ({ loss }: WaterMachine) => ({ standingLossStatus: 'JUSTIFIED', standingLossCoefficient: loss })

interface Stored {
  tank: Record<string, unknown>
  controller: Record<string, unknown>
  secondary?: object
}
interface Watered {
  hp?: { source: string; ecs: { performance: { kind: string } } }
  tank?: Record<string, unknown> & { controller: object }
  secondary?: object
  domesticHotWater?: {
    kind?: string
    secondary?: object
    distribution?: object
    generator?: { performance: object; source: string }
  }
}
/** Six metres of pipe for 80 m² (Annexe III, Eq. 1730). */
const pipes = { heatedPipeLength: { kind: 'SOURCE_EQ1730' } }
/** Changes the hot water of `installation` in place. The pumps without a certificate keep the values of the method. */
export function waterFor(installation: House['installation'], inputs: Inputs) {
  const all = installation as unknown as Watered,
    { hp, tank, domesticHotWater: own } = all,
    programming = programmes[rechargeable(inputs) ? describedBy(inputs).answers.recharge : 'any']
  if (all.secondary) Object.assign(all.secondary, pipes)
  if (own?.secondary) Object.assign(own.secondary, pipes)
  if (tank) Object.assign(tank.controller, { programming })
  if (hp && tank && hp.ecs.performance.kind === 'MEASURED_PIVOT') {
    const { machine } = usualPumps.heating
    Object.assign(hp.ecs, { performance: performance(machine) })
    Object.assign(tank, losses(machine), { source: tank.source + ' · ' + pumpSource })
  }
  const { controller, tank: ownTank } = (own ?? {}) as Partial<Stored>
  if (!own || !controller || !ownTank) return
  Object.assign(controller, { programming })
  if (own.kind === 'STORAGE') {
    // The orientation only goes with the default losses.
    delete ownTank.orientation
    Object.assign(ownTank, {
      lossStatus: 'JUSTIFIED',
      lossCoefficient: electricLoss,
      source: note(`vertical ${volumeL} L tank that loses ${electricLossKwh} kWh a day, the median of ten tanks`)
    })
  } else if (own.generator && !inputs.heat.endsWith('-default')) {
    const { machine } = usualPumps.heater
    Object.assign(own.generator, { performance: performance(machine), source: pumpSource })
    // The sheet lets the water cool by 2 K before the pump starts again (Eq. 2263).
    Object.assign(controller, { hysteresis: { status: 'SOURCE_DEFAULT_2K' } })
    Object.assign(ownTank, losses(machine))
  }
}
