// The substation of a heat network in a study file that heats the radiators of a whole building, and its hot water at the moment of use, without a tank (Annexe III §8.28, AMB-337).
import { boilerForSummer } from './rsee-boiler.js'
import { wholeLoopOf } from './rsee-loop.js'
import { generationBehind } from './rsee-shared-plant.js'
import { substation, substationValues, type SharedBoiler } from './rsee-shared-boiler.js'
import type { Records } from './rsee-records.js'
import type { Reading } from './rsee-summer.js'
import type { XmlNode } from './rsee-xml.js'

export interface DirectSubstation extends Omit<SharedBoiler, 'tank'> { /** The taps name a network that is not in the file. */ readonly networkMissing: boolean }

/** Whether the taps can only lead to this generation: the file holds no hot-water network at all, and nothing else that makes heat. */
const nothingElse = (records: Records) => !records.any(records.input, 'Distribution_Intergroupe_ECS_Collection') && records.list(records.input, 'Generation_Collection', 'Generation').length === 1

/** The substation, when it is all that heats the building and its water and no hot-water pipes run between the homes and it. */
export function directSubstationOf(records: Records): DirectSubstation | undefined {
  const networkMissing = nothingElse(records), generation = generationBehind(records, [], !networkMissing)
  const [record, ...others] = records.child(generation, 'Generateur_Collection')?.children ?? [], place = records.number(generation, 'Pos_Gen')
  if (!generation || record?.name !== 'Generateur_Reseau_Fourniture' || others.length || records.any(generation, 'Production_Stockage_ECS_Collection') ||
      !substation(records, record) || (place !== 0 && place !== 1) || wholeLoopOf({ records }, records.building) !== 'NONE') return undefined
  return { network: true, wood: false, generation, record, count: records.number(record, 'Rdim')!, networkMissing }
}

/** The temperature of the water in the substation when it heats the hot water, °C. */
export function waterOfSubstation(records: Records, generation: XmlNode) {
  const waterC = records.number(generation, 'Theta_Wm_Ecs')
  return waterC !== undefined && waterC >= 30 && waterC <= 100 ? waterC : undefined
}

/** The substation and the hot water for Th-D. Its radiators are represented, as those of a boiler are. It warms no room (Eq. 1480). */
export function directSubstationForSummer({ records, mapped, approximated, blockers }: Pick<Reading, 'records' | 'mapped' | 'approximated' | 'blockers'>,
  { generation, record, count, networkMissing }: DirectSubstation, taps: Parameters<typeof boilerForSummer>[1], id: string, groupId: string) {
  const values = substationValues(records, record), ecsOperatingWaterC = waterOfSubstation(records, generation), kind = 'HEAT_NETWORK_SUBSTATION'
  if (!values || ecsOperatingWaterC === undefined) return void blockers.add('BOILER_VALUES')
  mapped.add('SUBSTATION_WITHOUT_TANK')
  if (networkMissing) approximated.add('HOT_WATER_NETWORK_MISSING')
  const component = boilerForSummer({ ecsOperatingWaterC, generator: {} }, taps, id, groupId), { generatorId, generationId, source, basis } = component.installation.generator
  return { ...component, kind, installation: { ...component.installation,
    generator: { kind, service: 'HEATING_AND_ECS', ...values, count, location: 'UNHEATED', generatorId, generationId, groupId, source, basis } } }
}
