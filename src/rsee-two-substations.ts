// Two substations of a heat network in a study file: one for the rooms of a whole building and one for its hot water, each a generation of its own (Annexe III §8.28, AMB-497).
import { generationsOf } from './rsee-equipment.js'
import { pumpedTankOf } from './rsee-heat-pump-tank.js'
import { wholeLoopOf } from './rsee-loop.js'
import type { Records } from './rsee-records.js'
import type { SharedBoiler } from './rsee-shared-boiler.js'
import { numbersBehind } from './rsee-shared-plant.js'
import type { XmlNode } from './rsee-xml.js'

type Water = NonNullable<SharedBoiler['water']> & Pick<SharedBoiler, 'tank'>

/** The number of equal substations in a record, or undefined when it is not whole. */
const countOf = (records: Records, record: XmlNode) => {
  const count = records.number(record, 'Rdim') ?? 0
  return Number.isInteger(count) && count >= 1 ? count : undefined
}

/** The only record of the generators of a generation, when it is a substation. */
function directIn(records: Records, generation: XmlNode) {
  const [record, ...others] = records.child(generation, 'Generateur_Collection')?.children ?? []
  return record?.name === 'Generateur_Reseau_Fourniture' && !others.length ? record : undefined
}

/** The substation behind the heat pumps of a tank (AMB-498). */
function behindHeatPumps(records: Records, generation: XmlNode): Water | undefined {
  const tanks = records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage'), [tank] = tanks, pump = tank && pumpedTankOf(records, generation, tank)
  const count = pump && countOf(records, pump.backup), service = records.number(pump?.backup, 'Id_Fou_Gen')
  return tank && tanks.length === 1 && pump && count && (service === 3 || service === 4) && !records.any(generation, 'Generateur_Collection') ? { generation, record: pump.backup, tank, count, pump } : undefined
}

/** The substation for hot water, at the moment of use or behind equal tanks without a second heater. Its generation heats no rooms, so `Id_Fou_Gen` 4 comes to the same as 3 (Eq. 839). */
function waterIn(records: Records, generation: XmlNode): Water | undefined {
  const tanks = records.list(generation, 'Production_Stockage_ECS_Collection', 'Production_Stockage'), [tank] = tanks
  const [source, ...more] = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? [], record = tank ? source : directIn(records, generation)
  if (tank && (tanks.length !== 1 || more.length || source?.name !== 'Source_Ballon_Base_Reseau_Fourniture' || records.any(generation, 'Generateur_Collection') ||
      records.any(tank, 'Source_Ballon_Appoint_Collection') || records.number(tank, 'Type_prod_stockage') !== 0 || records.number(tank, 'Id_Fou_Sto') !== 3)) return undefined
  const count = record && countOf(records, record), service = records.number(record, 'Id_Fou_Gen')
  if (!record || !count || (service !== 3 && service !== 4)) return undefined
  // Each of the equal assemblies of a tank has its own substations (Eq. 1960, AMB-228).
  return tank ? { generation, record, tank, count: count * (records.number(tank, 'nb_assembl') ?? 1) } : { generation, record, count }
}

/** Whether taps of another building lead to this generation. */
function servesOtherBuilding(records: Records, generation: XmlNode) {
  const index = records.number(generation, 'Index'), own = records.number(records.building, 'Index')
  return records.list(records.input, 'Batiment_Collection', 'Batiment').filter(item => records.number(item, 'Index') !== own)
    .flatMap(item => records.list(item, 'Zone_Collection', 'Zone')).flatMap(zone => records.list(zone, 'Groupe_Collection', 'Groupe'))
    .some(group => numbersBehind(records, 'ECS', records.list(group, 'Emetteur_ECS_Collection', 'Emetteur_ECS')).includes(index))
}

/** Both substations, when they are all that heats the building and its water, and stand in the same place. */
export function substationsApart(records: Records): SharedBoiler | undefined {
  const all = records.list(records.input, 'Generation_Collection', 'Generation')
  const behind = (side: 'Chaud' | 'ECS', name: string) => {
    const numbers = new Set(numbersBehind(records, side, records.list(records.group, name + '_Collection', name))), [number] = numbers
    return numbers.size === 1 && number !== undefined ? all.find(item => records.number(item, 'Index') === number) : undefined
  }
  const generation = behind('Chaud', 'Emetteur'), hot = behind('ECS', 'Emetteur_ECS')
  if (!generation || !hot || generation === hot || generationsOf(records).some(item => item !== generation && item !== hot)) return undefined
  const place = records.number(generation, 'Pos_Gen'), space = (item: XmlNode) => records.number(item, 'Id_Et') ?? 0
  if ((place !== 0 && place !== 1) || records.number(hot, 'Pos_Gen') !== place || (place === 0 && space(hot) !== space(generation))) return undefined
  const record = directIn(records, generation), count = record && countOf(records, record), water = waterIn(records, hot) ?? behindHeatPumps(records, hot)
  if (!record || !count || !water || records.number(record, 'Id_Fou_Gen') !== 1 || records.any(generation, 'Production_Stockage_ECS_Collection') ||
      wholeLoopOf({ records }, records.building) === undefined || servesOtherBuilding(records, hot)) return undefined
  const { tank, ...apart } = water
  return { network: true, wood: false, generation, record, count, ...(tank ? { tank } : {}), water: apart }
}
