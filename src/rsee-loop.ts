// The hot water loop of a study file, between shared tanks and the homes, for Th-D (Annexe III §9.8.3.2, AMB-195).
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

/** The loop behind the taps of the group: 'NONE' without one, and undefined when it is not one that can be read. */
export function studyLoopOf({ records }: Reading): StudyLoop | 'NONE' | undefined {
  const links = tapsOf(records, records.group).map(tap => linkOf(records, tap)), branches = branchesOf(records).filter(item => links.includes(records.number(item, 'Index') ?? Number.NaN))
  if (!branches.some(item => records.number(item, 'Type_Reseau_Intergroupe_ECS') === 1)) return 'NONE'
  const [loop] = branches, index = records.number(loop, 'Index')
  if (branches.length !== 1 || !links.every(link => link === index) || !records.off(loop, 'Is_Rechauf_Bcl_e')) return undefined
  const [heatedLength, outsideLength, linearLossWPerMK, pumpPowerW] = ['l_vc_prim_bcl_e', 'l_hvc_prim_bcl_e', 'u_prim_e', 'p_circ_prim_e'].map(name => records.amount(loop, name))
  const generation = records.list(records.input, 'Generation_Collection', 'Generation').find(item => records.number(item, 'Index') === records.number(loop, 'Id_Gen'))
  const all = records.list(records.input, 'Batiment_Collection', 'Batiment').reduce((sum, building) => sum + areaBehind(records, building, index!), 0), share = areaBehind(records, records.building, index!) / all
  // The method has no default for any of these, and a pipe always loses something.
  if (!generation || heatedLength === undefined || outsideLength === undefined || !(heatedLength + outsideLength) || !linearLossWPerMK || pumpPowerW === undefined || !(share > 0)) return undefined
  return { generation, share, heatedLength: heatedLength * share, outsideLength: outsideLength * share, linearLossWPerMK, pumpPowerW: pumpPowerW * share }
}
