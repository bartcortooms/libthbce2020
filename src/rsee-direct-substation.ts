// The substation of a heat network in a study file that heats the radiators of a whole building, and its hot water at the moment of use, without a tank (Annexe III §8.28, AMB-337).
import { boilerForSummer } from './rsee-boiler.js'
import { studyLoopOf, wholeLoopOf } from './rsee-loop.js'
import { loopNotes, primaryLoop } from './rsee-tanks.js'
import { generationBehind } from './rsee-shared-plant.js'
import { substation, substationValues, type SharedBoiler } from './rsee-shared-boiler.js'
import type { Records } from './rsee-records.js'
import type { Reading } from './rsee-summer.js'
import type { XmlNode } from './rsee-xml.js'

const substationName = 'Generateur_Reseau_Fourniture'

export interface DirectSubstation extends Omit<SharedBoiler, 'tank'> { /** The taps name a network that is not in the file. */ readonly networkMissing: boolean }

/** Whether the taps can only lead to this generation: the file holds no hot-water network at all, and nothing else that makes heat. */
const nothingElse = (records: Records) => !records.any(records.input, 'Distribution_Intergroupe_ECS_Collection') && records.list(records.input, 'Generation_Collection', 'Generation').length === 1

/** Whether this is a substation without a tank. It loses no heat to the rooms, wherever it stands (Eq. 1480), so those who share it have nothing of it to share in DH (AMB-437). */
export function warmsNoRoom(records: Records, generation: XmlNode) {
  const machines = records.child(generation, 'Generateur_Collection')?.children ?? []
  return machines.length > 0 && machines.every(({ name }) => name === substationName) && !records.any(generation, 'Production_Stockage_ECS_Collection')
}

/** The substation, when it is all that heats the building and its water. A loop may lead to the homes (AMB-437). */
export function directSubstationOf(records: Records): DirectSubstation | undefined {
  const networkMissing = nothingElse(records), generation = generationBehind(records, [], !networkMissing)
  const [record, ...others] = records.child(generation, 'Generateur_Collection')?.children ?? [], place = records.number(generation, 'Pos_Gen')
  if (!generation || !record || others.length || !warmsNoRoom(records, generation) ||
      !substation(records, record) || (place !== 0 && place !== 1) || wholeLoopOf({ records }, records.building) === undefined) return undefined
  return { network: true, wood: false, generation, record, count: records.number(record, 'Rdim')!, networkMissing }
}

/** What the taps lead to, through a loop or not, when that is one substation without a tank. Other machines may heat the rooms: DH does not depend on them (AMB-438). */
export function waterSubstationOf(records: Records): DirectSubstation | undefined {
  const whole = directSubstationOf(records)
  if (whole) return whole
  const networks = records.list(records.input, 'Distribution_Intergroupe_ECS_Collection', 'Distribution_Intergroupe_ECS'), loop = wholeLoopOf({ records }, records.building)
  const behind = new Set(records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS').map(tap => {
    const link = records.number(records.child(tap, 'Distribution_Groupe_ECS'), 'Id_Dist_Primaire'), network = networks.find(item => link !== undefined && records.number(item, 'Index') === link)
    return loop !== 'NONE' || records.off(network, 'Type_Reseau_Intergroupe_ECS') ? records.number(network, 'Id_Gen') : undefined
  })), [index] = behind
  const generation = records.list(records.input, 'Generation_Collection', 'Generation').find(item => index !== undefined && records.number(item, 'Index') === index)
  const [record, ...others] = records.child(generation, 'Generateur_Collection')?.children ?? [], count = records.number(record, 'Rdim') ?? 0
  // Id_Fou_Gen 3 is hot water alone, and 4 heating and hot water.
  const service = records.number(record, 'Id_Fou_Gen')
  if (behind.size !== 1 || loop === undefined || !generation || !record || others.length || !warmsNoRoom(records, generation) || (service !== 3 && service !== 4) || !Number.isInteger(count) || count < 1) return undefined
  return { network: true, wood: false, generation, record, count, networkMissing: false }
}

/** The temperature of the water in the substation when it heats the hot water, °C. */
export function waterOfSubstation(records: Records, generation: XmlNode) {
  const waterC = records.number(generation, 'Theta_Wm_Ecs')
  return waterC !== undefined && waterC >= 30 && waterC <= 100 ? waterC : undefined
}

/** The substation and the hot water for Th-D. Its radiators are represented, as those of a boiler are. It warms no room (Eq. 1480). */
export function directSubstationForSummer(reading: Reading,
  { generation, record, count, networkMissing }: DirectSubstation, taps: Parameters<typeof boilerForSummer>[1], id: string, groupId: string) {
  const { records, mapped, approximated, blockers, homes } = reading, loop = studyLoopOf(reading) ?? 'NONE'
  const values = substationValues(records, record), ecsOperatingWaterC = waterOfSubstation(records, generation), kind = 'HEAT_NETWORK_SUBSTATION'
  if (!values || ecsOperatingWaterC === undefined) return void blockers.add('BOILER_VALUES')
  mapped.add('SUBSTATION_WITHOUT_TANK')
  if (networkMissing) approximated.add('HOT_WATER_NETWORK_MISSING')
  if (loop !== 'NONE') loopNotes(reading, loop, false)
  const pipes = loop === 'NONE' ? taps.pipes : { ...taps.pipes, primaryNetwork: primaryLoop(loop, homes) }
  const component = boilerForSummer({ ecsOperatingWaterC, generator: {} }, { ...taps, pipes }, id, groupId), { generatorId, generationId, source, basis } = component.installation.generator
  return { ...component, kind, installation: { ...component.installation,
    generator: { kind, service: 'HEATING_AND_ECS', ...values, count, location: 'UNHEATED', generatorId, generationId, groupId, source, basis } } }
}
