// Heat pumps of a study file that make heating water of one constant temperature (Annexe III §8.17.3, Tableau 110, p. 658, and Eq. 1010, p. 671, AMB-287).
import { positive, type Reading } from './rsee-equipment.js'
import type { XmlNode } from './rsee-xml.js'

/** The constant temperature of the generation in °C, or undefined when it follows the networks. */
export const constantWaterOf = ({ records }: Pick<Reading, 'records'>, generation: XmlNode) => {
  const written = records.number(generation, 'Type_Gestion_Chaud_Gen') === 1 ? records.number(generation, 'Theta_Wm_Ch') : undefined
  return positive(written) ? written : undefined
}

/**
 * How the water of the generation is controlled. `highest` is the highest mean temperature of the networks. A constant temperature below it contradicts
 * the check of Eq. 983 (p. 665). Eq. 1010 uses the constant temperature alone, so that is what is calculated, and the report names the contradiction.
 */
export function waterControlOf(reading: Reading, generation: XmlNode, highest: number) {
  const constant = constantWaterOf(reading, generation)
  if (constant === undefined) return { kind: 'NETWORK_FOLLOWING', distributionMaximumC: highest, generatorMaximumC: highest }
  if (constant < highest) reading.approximated.add('WATER_BELOW_NEED')
  return { kind: 'CONSTANT', constantWaterC: constant, distributionMaximumC: highest, generatorMaximumC: Math.max(constant, highest), ...(constant < highest ? { belowNetworks: true } : {}) }
}
