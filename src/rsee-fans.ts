// The ceiling fans of a group in a study file (Annexe III §8.32, AMB-229).
import { captureDhCeilingFanEnsemble } from './method/core/thermal-model/dh-ceiling-fan-ensemble.js'
import { requireCeilingFanAdmission } from './method/composition/components.js'
import type { CeilingFanEnsembleComponent, InstallationComponent } from './method/composition/installation-graph.js'
import type { XmlNode } from './rsee-xml.js'
import type { Reading } from './rsee-summer.js'

/** The order of p. 993. The file does not document its codes. */
const statuses = ['CERTIFIED', 'JUSTIFIED', 'DECLARED']
/** Usp of p. 994: night and day. A fan for both is for homes without separate rooms, which this library does not take for several rooms. */
const periods = ['NIGHT', 'DAY'] as const
/** Table 257: the part of the floor area in use at that time. */
const inUse = { INDIVIDUAL_HOUSE: { DAY: 0.6, NIGHT: 0.4 }, COLLECTIVE_HOUSING: { DAY: 0.54, NIGHT: 0.36 } }

interface Home { readonly groupId: string, readonly area: number, readonly volume: number }

/** One type of fan. The file gives the part of the floor area of all rooms with such fans, and not each room. */
function typeOf({ records, homes, flats }: Reading, fan: XmlNode, id: string, home: Home) {
  const usage = flats ? 'COLLECTIVE_HOUSING' : 'INDIVIDUAL_HOUSE', period = periods[records.number(fan, 'Us') ?? -1], share = records.amount(fan, 'Rat_surf')
  const count = (records.amount(fan, 'Nb') ?? 0) / (flats ? 1 : homes)
  // Mode_gestion_brasseur counts from 0: worked by hand, with thermostats, automatic (p. 997 has 1 to 3).
  if (!period || !share || records.number(fan, 'Mode_gestion_brasseur') !== 0 || Math.abs((records.number(fan, 'Rat_Us') ?? 0) - inUse[usage][period]) > 1e-6) return undefined
  const source = 'RSEE thermal input: Brasseur_Air'
  return { kind: 'RESIDENTIAL_CEILING_FAN', fanTypeId: id, groupId: home.groupId, usage, count, mounting: 'CEILING_FIXED', period, control: 'MANUAL',
    servedRooms: [{ activity: period, id: id + '-rooms', groupId: home.groupId, area: share * home.area * (flats ? homes : 1), ceilingHeight: home.volume / home.area }],
    maxFlow: records.amount(fan, 'Qv_air_max'), maxPower: records.amount(fan, 'P_elec_max'),
    flowStatus: statuses[records.number(fan, 'Type_Qv_air_max') ?? -1], powerStatus: statuses[records.number(fan, 'Type_P_elec_max') ?? -1],
    declaration: { source, roomSource: source, basis: 'ACTUAL_DECLARATION' } }
}

/** @internal The fans of the group, or undefined without any. What the library cannot calculate is named as a blocker. `home` is the mean home. */
export function fansOf(reading: Reading, id: string, home: Home, isCooled: boolean): CeilingFanEnsembleComponent | undefined {
  const { records, homes, flats, mapped, approximated, blockers } = reading
  const fans = records.list(records.group, 'Brasseur_Air_Collection', 'Brasseur_Air').filter(fan => !records.off(fan, 'Nb'))
  if (!fans.length) return undefined
  // §8.32.3.1, p. 993: only in a group without air conditioning.
  if (isCooled) return void blockers.add('CEILING_FANS')
  const types = fans.map((fan, i) => typeOf(reading, fan, `${id}-fan-${i + 1}`, home))
  try {
    const fan = captureDhCeilingFanEnsemble({ kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE', ensembleId: id + '-fans', groupId: home.groupId, usage: flats ? 'COLLECTIVE_HOUSING' : 'INDIVIDUAL_HOUSE',
      ...(flats ? { homes } : {}), ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source: 'RSEE thermal input: Brasseur_Air_Collection' }, types },
    home as unknown as Parameters<typeof captureDhCeilingFanEnsemble>[1])
    mapped.add('CEILING_FANS_READ', fans.length)
    approximated.add('CEILING_FAN_CODES')
    return { id: 'fans', kind: 'CEILING_FAN_ENSEMBLE', fan }
  } catch { return void blockers.add('CEILING_FANS') }
}

/** @internal Whether this library calculates these fans beside the equipment of the home. */
export function fansBeside(fan: CeilingFanEnsembleComponent, components: readonly unknown[]): boolean {
  try { requireCeilingFanAdmission(components.map(component => ({ component: component as InstallationComponent, path: 'components' })), fan, 'fans') } catch { return false }
  return true
}

/** @internal What the fans add to an installation. */
export const placed = (fan: CeilingFanEnsembleComponent | undefined) => fan
  ? { label: 'CEILING_FAN', components: [fan], services: { CEILING_FANS: fan.id } } as const : { label: 'NONE', components: [], services: {} } as const
