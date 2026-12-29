// The tank of a study file that an electric element alone heats, for Th-C (AMB-345). It may stand beside the heat pump water heaters of other homes.
import type { HotWater, Reading } from './rsee-equipment.js'
import { electricAlone, electricOf } from './rsee-tanks.js'
import type { XmlNode } from './rsee-xml.js'

type Sort = Pick<HotWater['system'], 'generator' | 'tank'>

/** Whether a generation holds nothing but such tanks. Another heater beside one is not read. */
export const onElement = ({ records }: Reading, generation: XmlNode, tank: XmlNode | undefined): tank is XmlNode =>
  !!tank && electricAlone(records, generation, tank) && !records.any(generation, 'Generateur_Collection') && !records.child(tank, 'Source_Ballon_Appoint_Collection')?.children.length

/** The element in place of the machine that stands for it in Th-D, on the tank and the thermostat that Th-D has read. */
export function withElement(reading: Reading, tank: XmlNode, sort: Sort) {
  const electric = electricOf(reading.records, tank), { generatorId, generationId, groupId } = sort.generator as Readonly<Record<string, string>>
  if (!electric) return void reading.blockers.add('WATER_HEATER_VALUES')
  reading.mapped.add('ELECTRIC_TANK')
  return { ...sort, backup: 'NONE', generator: { kind: 'DIRECT_JOULE', generatorId, generationId, groupId, service: 'ECS', nominalPower: electric.power } }
}
