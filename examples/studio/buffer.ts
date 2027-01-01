// The buffer tank between a heat pump and the heating of a described house: where the page asks for it, what it assumes,
// and what the calculation gets. No product is behind the figures: a visitor who has one gives its volume and temperature.
import { describedBy } from './own.ts'
import { isDescribed } from './house-kind.ts'
import { radiatorWater, upstairsOf } from './heated-floors.ts'
import type { Answers } from './own.ts'
import type { House } from '../../dist/index.js'
import type { Heat, Inputs } from './types.ts'

/** The highest temperature of the water that leaves for the rooms, in °C, in the examples of the library. */
const departureC: Partial<Record<Heat, number>> = {
  pump: 42.5,
  'pump-default': 42.5,
  'pump-reset': 42.5,
  ground: 42.5,
  floor: 35,
  'floor-default': 35,
  'ground-floor': 35,
  'ground-cooled': 35
}
/** With radiators upstairs the tank feeds these too, and they need the warmer water. */
const waterOf = (inputs: Inputs) =>
  departureC[inputs.heat] === 35 && describedBy(inputs).floors.length > 1 && upstairsOf(inputs) === 'radiators'
    ? radiatorWater.departureC
    : departureC[inputs.heat]!
/** The library calculates such a tank only behind a heat pump that makes the hot water too. */
export const asksBuffer = (inputs: Inputs) =>
  isDescribed(inputs) && inputs.water === 'same' && inputs.heat in departureC
export const hasBuffer = (inputs: Inputs) => asksBuffer(inputs) && describedBy(inputs).answers.buffer !== 'none'

interface Buffer {
  litres: number
  setpointC: number
  /** Below this the water would be too cold for the rooms, which the method does not allow (Annexe III, p. 673). */
  leastC: number
  place: Exclude<Answers['buffer'], 'none'>
  waterC: number
}
/** The tank of this house, or nothing. */
export function bufferOf(inputs: Inputs): Buffer | undefined {
  if (!hasBuffer(inputs)) return undefined
  const { bufferLitres: litres, bufferC, buffer } = describedBy(inputs).answers,
    waterC = waterOf(inputs),
    leastC = Math.ceil(waterC)
  // Nobody gave a temperature: about 5 °C above the water of the rooms, in whole tens.
  return {
    litres,
    setpointC: Math.max(leastC, bufferC || Math.ceil((waterC + 5) / 10) * 10),
    leastC,
    place: buffer as Buffer['place'],
    waterC
  }
}

const source =
  'Atelier described house — illustrative value — buffer tank of the visitor, with the default losses of the method'
/** Adds the tank to the installation, in place. Outside the heated rooms the hot water tank and the heat pump go with it. */
export function bufferFor(installation: House['installation'], inputs: Inputs) {
  const buffer = bufferOf(inputs)
  if (!buffer) return
  const all = installation as unknown as {
    bufferTank?: object
    tank: { position: object }
    unheatedBufferFactor: number
  }
  all.bufferTank = {
    volume: buffer.litres,
    setpointC: buffer.setpointC,
    standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK',
    maximumTemperature: 363.15,
    controller: { baseSensorZone: 2, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } },
    source,
    basis: 'REFERENCE_EQUIPMENT'
  }
  // The same unheated space as the pipes of the heating that leave the rooms.
  if (buffer.place === 'outside')
    all.tank.position = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: all.unheatedBufferFactor }
}
