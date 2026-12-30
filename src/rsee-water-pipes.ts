// The pipes of a study file between its tanks and its taps that run outside the heated volume, for Cep (AMB-266).
import { positive, type Reading } from './rsee-equipment.js'
import { factorOf } from './rsee-shared-plant.js'
import { meters } from './method/utils/units.js'
import type { HotWaterPipeOutside } from './method/core/thermal-model/hot-water-pipe-outside.js'

const pipesOfTaps = ({ records }: Reading) => records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS').map(item => records.child(item, 'Distribution_Groupe_ECS'))
/** Whether a record of taps has any. */
export const hasPipesOutside = (reading: Reading) => pipesOfTaps(reading).some(item => !reading.records.off(item, 'l_hvc_2nd_e'))

/**
 * These pipes for the mean home, or undefined when a value is missing. They are as long, at the diameter of the first record of taps, as their loss asks (Eqs. 1730 and 1733,
 * AMB-187). `places` are the records of some homes, when each sort has pipes of its own. The loss is linear in b, so records in several spaces have the mean of b by the volume of water.
 */
export function pipeOutside(reading: Reading, places?: readonly number[]): 'NONE' | HotWaterPipeOutside | undefined {
  const { records, homes } = reading, all = pipesOfTaps(reading), taps = places?.map(place => all[place]) ?? all
  if (taps.every(item => records.off(item, 'l_hvc_2nd_e'))) return 'NONE'
  const diameter = records.amount(taps[0], 'd_int_2nd_e')
  const parts = taps.map(item => {
    const length = records.amount(item, 'l_hvc_2nd_e') ?? 0, networks = records.number(item, 'nb_dist_2nd_e'), own = records.amount(item, 'd_int_2nd_e')
    if (length === 0) return { length: 0, factor: 0 }
    const factor = item && factorOf(reading, item)
    return positive(networks) && Number.isInteger(networks) && positive(own) && positive(diameter) && factor !== undefined ? { length: length * networks * (own / diameter) ** 2, factor } : undefined
  })
  if (parts.includes(undefined)) return undefined
  const outside = parts as { length: number, factor: number }[], length = outside.reduce((sum, item) => sum + item.length, 0)
  return { length: meters(length / homes), bufferThermalCoefficient: outside.reduce((sum, item) => sum + item.length * item.factor, 0) / length }
}
