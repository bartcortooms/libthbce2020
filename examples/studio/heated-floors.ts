// What heats the upper floor of a described house with a heated floor: nothing, the same floor, or radiators on a circuit of their own.
import { exampleHouse } from '../../dist/index.js'
import { describedBy } from './own.ts'
import type { Answers } from './own.ts'
import type { Inputs } from './types.ts'

/** The library calculates no radiators beside a floor that is cooled in summer. The slab then gives all the heat. */
export const upstairsOf = (inputs: Inputs): Answers['heatedFloors'] => {
  const { heatedFloors } = describedBy(inputs).answers
  return inputs.heat === 'ground-cooled' && heatedFloors === 'radiators' ? 'slab' : heatedFloors
}

interface Heated {
  floorEmitter?: {
    radiators?: object
    internalResistanceM2KPerW?: number
    storeyPlacement?: 'GROUND_SLAB_ONLY'
    otherFloors?: object[]
  }
}
/** What the heated floors serve, each as a part of the whole area. What stands over the garage loses heat to it. */
interface Parts {
  slab: number
  rooms: number
  garage: number
}
export function partsOf([ground, upper]: readonly number[], overGarage: number): Parts {
  const rounded = (value: number) => Number(value.toFixed(4)),
    upstairs = upper / (ground + upper),
    garage = rounded(upstairs * overGarage),
    rooms = rounded(upstairs - garage)
  return { slab: 1 - garage - rooms, rooms, garage }
}
/** The water of the radiators in °C, as in the other houses of the page with a heat pump and radiators. Values of our own. */
export const radiatorWater = { departureC: 42.5, returnC: 37.5 }
interface WithCircuits {
  floorEmitter?: { storeyPlacement?: 'GROUND_SLAB_ONLY'; radiators?: object }
  hydraulic?: { radiators?: object }
  generationControl?: { distributionMaximumC: number }
  hp?: { heating: { compressor: object } }
  heatingGenerator?: { compressor: object }
}
/** Gives the upper floor radiators on a circuit of their own, for `part` of the whole area. In place. */
export function radiatorsUpstairs(installation: object, [ground, upper]: readonly number[]) {
  const { floorEmitter, hydraulic, generationControl, hp, heatingGenerator } = installation as WithCircuits,
    part = Number((upper / (ground + upper)).toFixed(4)),
    { installation: example } = exampleHouse('air-water'),
    { radiatorEmitter, hydraulic: pipes } = example
  if (!floorEmitter || !hydraulic || !generationControl) return
  const { spatialClass, ceilingBand, temporalControl } = radiatorEmitter,
    { flowControl, temperatureControl, nominalEmitterDropK, pumpControl, groupPumpPowerW, network } = pipes
  delete floorEmitter.storeyPlacement
  floorEmitter.radiators = { servedAreaRatio: part, spatialClass, ceilingBand, temporalControl }
  hydraulic.radiators = {
    ...{ flowControl, temperatureControl, nominalEmitterDropK, pumpControl, groupPumpPowerW },
    // The pipes and the water of a whole house, for this part of it. The pump stays as large.
    nominalFlowM3PerHour: Number((pipes.nominalFlowM3PerHour * part).toFixed(3)),
    network: { ...network, heatedLengthM: Number((network.heatedLengthM * part).toFixed(1)) }
  }
  generationControl.distributionMaximumC = (radiatorWater.departureC + radiatorWater.returnC) / 2
  // The heat pump has the class of what heats most of the house (Annexe III, p. 752).
  const machine = hp?.heating ?? heatingGenerator
  if (machine) machine.compressor = { ...machine.compressor, emitterTypology: part > 0.5 ? 2 : 1 }
}
/** Lays the floors upstairs on the circuit of the slab. In place. */
export function placeFloors({ floorEmitter }: Heated, parts: Parts | undefined) {
  if (!floorEmitter) return
  if (!parts) {
    floorEmitter.storeyPlacement = 'GROUND_SLAB_ONLY'
    return
  }
  const { rooms, garage } = parts,
    { internalResistanceM2KPerW } = floorEmitter
  delete floorEmitter.storeyPlacement
  floorEmitter.otherFloors = [
    ...(rooms ? [{ servedAreaRatio: rooms, backLoss: { boundary: 'HEATED_ADJACENT' } }] : []),
    // The pipes are taken to lie as deep as in the slab.
    ...(garage
      ? [{ servedAreaRatio: garage, backLoss: { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW } }]
      : [])
  ]
}
/**
 * The heat that comes from below all cooled floors, when `share` is that of the slab (AMB-631). A floor over rooms has none.
 * One over the garage is taken to have as much as the slab.
 */
export const fromBelow = (share: number, { slab, rooms, garage }: Parts) =>
  1 - 1 / ((slab + garage) / (1 - share) + rooms)
