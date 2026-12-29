// Radiators of a study file that heat with computers (Annexe III §16.14, AMB-332 to AMB-335).
import type { RadiatorWithComputers } from './method/core/generation/radiators-with-computers.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'
import { positive, tanksOf } from './rsee-equipment.js'

const name = 'T5_QARNOT_QRAD'
export const heatsWithComputers = (records: Records, generation: XmlNode | undefined) =>
  records.child(generation, 'Generateur_Collection')?.children.some(item => item.name === name) === true

/** The radiators of a whole generation, or undefined when it holds anything else or its values are not those of §16.14. */
export function radiatorsOf(records: Records, generation: XmlNode): readonly RadiatorWithComputers[] | undefined {
  const all = records.child(generation, 'Generateur_Collection')?.children ?? [], found: RadiatorWithComputers[] = []
  // 1 is without priority: the sorts share the demand by their power. In a cascade the first sort would work alone.
  if (tanksOf(records, generation).length || (all.length > 1 && records.number(generation, 'Type_Priorite') !== 1)) return undefined
  for (const item of all) {
    const [count, fullPower, computerPower, standbyPower, supplyEfficiency] =
      ['Rdim', 'Pw_abs_Qrad_pc', 'Pw_abs_CM_pc', 'Pw_abs_veille', 'Eta_alimentation'].map(field => records.number(item, field))
    const known = positive(count) && Number.isInteger(count) && positive(fullPower) && computerPower !== undefined && computerPower >= 0 &&
      standbyPower !== undefined && standbyPower >= 0 && standbyPower <= fullPower && positive(supplyEfficiency) && supplyEfficiency <= 1
    if (item.name !== name || !known) return undefined
    found.push({ count, fullPower, computerPower, standbyPower, supplyEfficiency } as RadiatorWithComputers)
  }
  return found
}

/** The radiators of the mean home, with equal sorts of several generations as one. */
export function radiatorsOfMeanHome(sorts: readonly RadiatorWithComputers[], homes: number): readonly RadiatorWithComputers[] {
  const kinds = new Map<string, RadiatorWithComputers>()
  for (const { count, ...kind } of sorts) {
    const key = JSON.stringify(kind)
    kinds.set(key, { count: (kinds.get(key)?.count ?? 0) + count / homes, ...kind })
  }
  return [...kinds.values()]
}
