// The pipes of a study file between a shared plant and the homes: the hot water loop (Annexe III §9.8.3.2, AMB-195), and those for heating (§8.9, AMB-223).
import type { Records } from './rsee-records.js'
import type { Reading } from './rsee-summer.js'
import type { XmlNode } from './rsee-xml.js'

/** The part of a loop that belongs to the building, and the generation that heats it. */
export interface StudyLoop {
  readonly generation: XmlNode
  /** The part of the building in the floor area behind the loop (Eq. 1737). 1 when no other building is on it. */
  readonly share: number
  readonly heatedLength: number
  readonly outsideLength: number
  readonly linearLossWPerMK: number
  readonly pumpPowerW: number
}

const branchesOf = (records: Records) => records.list(records.input, 'Distribution_Intergroupe_ECS_Collection', 'Distribution_Intergroupe_ECS')
const tapsOf = (records: Records, group: XmlNode) => records.list(group, 'Emetteur_ECS_Collection', 'Emetteur_ECS')
const linkOf = (records: Records, tap: XmlNode) => records.number(records.child(tap, 'Distribution_Groupe_ECS'), 'Id_Dist_Primaire')

/** The floor area of a building behind a shared network: for each record of taps, its part of the area of its group (Eq. 1682). */
function areaBehind(records: Records, building: XmlNode, index: number) {
  const groups = records.list(building, 'Zone_Collection', 'Zone').flatMap(zone => records.list(zone, 'Groupe_Collection', 'Groupe'))
  return groups.reduce((total, group) => {
    const area = records.amount(group, 'SU') || (records.amount(group, 'SHAB') ?? Number.NaN)
    return total + tapsOf(records, group).filter(tap => linkOf(records, tap) === index).reduce((sum, tap) => sum + area * (records.number(tap, 'Rat_em_e') ?? Number.NaN), 0)
  }, 0)
}

/** A loop as it stands, with the part of a building in it and the number of its groups that have taps on it, and of those of other buildings. */
export interface WholeLoop extends StudyLoop { readonly record: XmlNode, readonly groups: number, readonly groupsOfOthers: number }

/** The loop behind the taps of the group: 'NONE' without one, and undefined when it is not one that can be read. */
export function wholeLoopOf({ records }: Pick<Reading, 'records'>, building: XmlNode): WholeLoop | 'NONE' | undefined {
  const links = tapsOf(records, records.group).map(tap => linkOf(records, tap)), branches = branchesOf(records).filter(item => links.includes(records.number(item, 'Index') ?? Number.NaN))
  if (!branches.some(item => records.number(item, 'Type_Reseau_Intergroupe_ECS') === 1)) return 'NONE'
  const [record] = branches, index = records.number(record, 'Index')
  if (branches.length !== 1 || !links.every(link => link === index) || !records.off(record, 'Is_Rechauf_Bcl_e')) return undefined
  const [heatedLength, outsideLength, linearLossWPerMK, pumpPowerW] = ['l_vc_prim_bcl_e', 'l_hvc_prim_bcl_e', 'u_prim_e', 'p_circ_prim_e'].map(name => records.amount(record, name))
  const generation = records.list(records.input, 'Generation_Collection', 'Generation').find(item => records.number(item, 'Index') === records.number(record, 'Id_Gen'))
  const all = records.list(records.input, 'Batiment_Collection', 'Batiment').reduce((sum, item) => sum + areaBehind(records, item, index!), 0), share = areaBehind(records, building, index!) / all
  // The method has no default for any of these. A loss of zero is taken as written (AMB-252).
  if (!generation || heatedLength === undefined || outsideLength === undefined || !(heatedLength + outsideLength) || linearLossWPerMK === undefined || pumpPowerW === undefined || !(share > 0)) return undefined
  const behind = (item: XmlNode) => groupsWith(records, item, group => tapsOf(records, group).some(tap => linkOf(records, tap) === index))
  return { generation, record: record!, groups: behind(building), groupsOfOthers: countOf(othersThan(records, building), behind), share, heatedLength, outsideLength, linearLossWPerMK, pumpPowerW }
}

/** The part of a zone or a building in the loop behind its taps. */
export function studyLoopOf(reading: Reading): StudyLoop | 'NONE' | undefined {
  const loop = wholeLoopOf(reading, reading.records.building)
  if (loop === 'NONE' || loop === undefined) return loop
  const { generation, share, heatedLength, outsideLength, linearLossWPerMK, pumpPowerW } = loop
  return { generation, share, heatedLength: heatedLength * share, outsideLength: outsideLength * share, linearLossWPerMK, pumpPowerW: pumpPowerW * share }
}

const groupsWith = (records: Records, building: XmlNode, has: (group: XmlNode) => boolean) =>
  records.list(building, 'Zone_Collection', 'Zone').flatMap(zone => records.list(zone, 'Groupe_Collection', 'Groupe')).filter(has).length

const othersThan = (records: Records, building: XmlNode) =>
  records.list(records.input, 'Batiment_Collection', 'Batiment').filter(item => records.number(item, 'Index') !== records.number(building, 'Index'))
const countOf = (buildings: readonly XmlNode[], of: (building: XmlNode) => number) => buildings.reduce((sum, item) => sum + of(item), 0)

/** The heating pipes behind the radiators, the number of groups of the building and of others on them, and whether their generation also heats another building. */
export function branchOf(records: Records, radiators: XmlNode, building: XmlNode) {
  const all = records.list(records.input, 'Distribution_Intergroupe_Chaud_Collection', 'Distribution_Intergroupe_Chaud'), indexOf = (node: XmlNode) => records.number(node, 'Index')
  const linkOfEmitter = (emitter: XmlNode) => records.number(records.child(emitter, 'Distribution_Groupe_Chaud'), 'Id_Dist_1re'), link = linkOfEmitter(radiators)
  const branch = all.find(item => link !== undefined && indexOf(item) === link)
  if (!branch) return undefined
  const source = records.number(branch, 'Id_Gen'), together = all.filter(item => records.number(item, 'Id_Gen') === source).map(indexOf)
  const heated = (group: XmlNode, by: readonly (number | undefined)[]) => records.list(group, 'Emetteur_Collection', 'Emetteur').some(emitter => linkOfEmitter(emitter) !== undefined && by.includes(linkOfEmitter(emitter)))
  const others = othersThan(records, building), behind = (item: XmlNode) => groupsWith(records, item, group => heated(group, [link]))
  return { branch, groups: behind(building), groupsOfOthers: countOf(others, behind), elsewhere: others.some(item => groupsWith(records, item, group => heated(group, together)) > 0) }
}
