// A house of a study file with a heated floor and radiators, each on a circuit of its own behind one heat pump (Annexe III §§8.1.3, 8.7 and 8.9, AMB-635).
import { emissionOf, type Reading } from './rsee-equipment.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

/** Row 3 of Tableau 85, a floor with heat: 0.50 to the air. */
export const floors = 3
/** Wall emitters that radiate, as radiators do. */
const radiant = 2

export interface FloorAndRadiators { readonly floor: XmlNode, readonly radiators: XmlNode, /** The part of the floor area of both that the radiators heat. */ readonly part: number }

/** The two circuits of one home with a heated floor and radiators. Nothing for any other sort or number. */
export function floorAndRadiatorsIn(records: Records, circuits: readonly XmlNode[], homes: number): FloorAndRadiators | undefined {
  const of = (typology: number) => circuits.find(item => records.number(item, 'Typologie_Emetteur_Chaud') === typology), floor = of(floors), radiators = of(radiant)
  if (homes !== 1 || circuits.length !== 2 || !floor || !radiators) return undefined
  const [own, other] = [floor, radiators].map(item => records.number(item, 'Rat_s_ch') ?? 0) as [number, number]
  return own > 0 && other > 0 ? { floor, radiators, part: other / (own + other) } : undefined
}

/** Whether the radiators are the main emitter, whose class the heat pump has. */
export const mostlyRadiators = (both: FloorAndRadiators | undefined) => both !== undefined && both.part > 0.5

/** What the floor declares about the radiators beside it, or undefined when these have something that is not calculated. */
export function radiatorsBeside({ records }: Reading, { radiators, part }: FloorAndRadiators) {
  const read = emissionOf(records, radiators)
  return read && records.off(radiators, 'detection_presence') ? { ...read.emission, servedAreaRatio: part } : undefined
}

interface ReadCircuit { readonly hydraulic: { readonly network: { readonly unheatedLengthM: number } }, readonly unheatedBufferFactor: number, readonly generationControl: { readonly distributionMaximumC: number } }
const ofTheFloor = ['groupId', 'generationId', 'groupCircuitId', 'intergroupId', 'groupType', 'intergroupType', 'function', 'intergroup']

/** The circuit of the floor with that of the radiators in it. The heat pump follows the warmer of the two. Undefined when the pipes of both cross different unheated spaces. */
export function withRadiators<C extends ReadCircuit>(floor: C, radiators: C): C | undefined {
  const [crossing, other] = [floor, radiators].filter(({ hydraulic }) => hydraulic.network.unheatedLengthM > 0)
  if (other && crossing && other.unheatedBufferFactor !== crossing.unheatedBufferFactor) return undefined
  const own = Object.fromEntries(Object.entries(radiators.hydraulic).filter(([name]) => !ofTheFloor.includes(name)))
  const highest = Math.max(floor.generationControl.distributionMaximumC, radiators.generationControl.distributionMaximumC)
  return { ...floor, unheatedBufferFactor: (crossing ?? floor).unheatedBufferFactor, hydraulic: { ...floor.hydraulic, radiators: own },
    generationControl: { ...floor.generationControl, distributionMaximumC: highest, generatorMaximumC: highest } }
}
