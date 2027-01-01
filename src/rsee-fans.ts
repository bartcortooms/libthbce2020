// The ceiling fans of a group in a study file (Annexe III §8.32, AMB-229 and AMB-401).
import { captureDhCeilingFanEnsemble } from './method/core/thermal-model/dh-ceiling-fan-ensemble.js'
import { fanActivityRatio } from './method/core/thermal-model/dh-ceiling-fan.js'
import type { UseWithSummer } from './method/core/internal-gains/use-scenarios.js'
import { prepareOfficeCeilingFans, type OfficeCeilingFan } from './method/simulation/office-ceiling-fans.js'
import { requireCeilingFanAdmission } from './method/composition/components.js'
import type { CeilingFanEnsembleComponent, InstallationComponent } from './method/composition/installation-graph.js'
import type { XmlNode } from './rsee-xml.js'
import type { Reading } from './rsee-summer.js'

/** The order of p. 993. The file does not document its codes. */
const statuses = ['CERTIFIED', 'JUSTIFIED', 'DECLARED']
/** Usp of p. 994: night and day. A fan for both is for homes without separate rooms, which this library does not take for several rooms. */
const periods = ['NIGHT', 'DAY'] as const

const KELVIN = 273.15
/**
 * AMB-401: Mode_gestion_brasseur counts the controls of p. 997 from 0, where the text counts from 1. The three differences stand in the order of
 * the text: stop, full speed and start. A fan worked by hand has the conventional ones, and what stands beside it does nothing.
 */
type OfFile = Pick<Reading, 'records'>
function controlOf({ records }: OfFile, fan: XmlNode) {
  const differences = (name: string) => {
    const [stopDrop, maximumRise, startRise, ...more] = (records.text(fan, name) ?? '').trim().split(/\s+/).map(Number)
    return more.length ? undefined : { stopDrop, maximumRise, startRise }
  }
  switch (records.number(fan, 'Mode_gestion_brasseur')) {
    case 0: return { control: 'MANUAL' }
    case 1: return { control: 'THERMOSTAT', thresholds: differences('Delta_theta_op_auto_thermostat') }
    case 2: return { control: 'FULLY_AUTOMATIC', thresholds: differences('Delta_theta_op_auto'), absoluteTrigger: (records.number(fan, 'Theta_op_dec_auto') ?? NaN) + KELVIN }
    default: return undefined
  }
}

/**
 * AMB-443: Table 257 gives the part of the floor area in use by the use of the building, so a file has nothing to add. 0 cannot be meant,
 * because Eq. 1660 divides by it: it stands for a field that nobody filled in.
 */
const withoutShare = ({ records }: OfFile, fan: XmlNode) => !(records.text(fan, 'Rat_Us') ?? '').trim() || records.number(fan, 'Rat_Us') === 0

/** Whether the file has another part in use than Table 257. */
const otherShare = (reading: OfFile, fan: XmlNode, inTable: number) => !withoutShare(reading, fan) && !(Math.abs((reading.records.number(fan, 'Rat_Us') ?? NaN) - inTable) <= 1e-6)
const installed = ({ records }: OfFile) => records.list(records.group, 'Brasseur_Air_Collection', 'Brasseur_Air').filter(fan => !records.off(fan, 'Nb'))

/** What the reading of the fans says. */
function noteFans(reading: OfFile & Pick<Reading, 'mapped' | 'approximated'>, fans: readonly XmlNode[], controls: readonly string[]) {
  const { mapped, approximated } = reading, empty = fans.filter(node => withoutShare(reading, node)).length
  mapped.add('CEILING_FANS_READ', fans.length)
  approximated.add('CEILING_FAN_CODES')
  if (empty) approximated.add('CEILING_FAN_SHARE', empty)
  if (controls.some(control => control !== 'MANUAL')) approximated.add('CEILING_FAN_CONTROLS')
}

interface Home { readonly groupId: string, readonly area: number, readonly volume: number }

/** One type of fan. The file gives the part of the floor area of all rooms with such fans, and not each room. */
function typeOf(reading: Reading, fan: XmlNode, id: string, home: Home) {
  const { records, homes, flats } = reading, control = controlOf(reading, fan)
  const usage = flats ? 'COLLECTIVE_HOUSING' : 'INDIVIDUAL_HOUSE', period = periods[records.number(fan, 'Us') ?? -1], share = records.amount(fan, 'Rat_surf')
  const count = (records.amount(fan, 'Nb') ?? 0) / (flats ? 1 : homes)
  if (!period || !share || !control) return undefined
  if (otherShare(reading, fan, fanActivityRatio(usage, period))) return undefined
  const source = 'RSEE thermal input: Brasseur_Air'
  return { kind: 'RESIDENTIAL_CEILING_FAN', fanTypeId: id, groupId: home.groupId, usage, count, mounting: 'CEILING_FIXED', period, ...control,
    servedRooms: [{ activity: period, id: id + '-rooms', groupId: home.groupId, area: share * home.area * (flats ? homes : 1), ceilingHeight: home.volume / home.area }],
    maxFlow: records.amount(fan, 'Qv_air_max'), maxPower: records.amount(fan, 'P_elec_max'),
    flowStatus: statuses[records.number(fan, 'Type_Qv_air_max') ?? -1], powerStatus: statuses[records.number(fan, 'Type_P_elec_max') ?? -1],
    declaration: { source, roomSource: source, basis: 'ACTUAL_DECLARATION' } }
}

/** @internal The fans of the group, or undefined without any. What the library cannot calculate is named as a blocker. `home` is the mean home. */
export function fansOf(reading: Reading, id: string, home: Home, isCooled: boolean): CeilingFanEnsembleComponent | undefined {
  const { homes, flats, blockers } = reading, fans = installed(reading)
  if (!fans.length) return undefined
  // §8.32.3.1, p. 993: only in a group without air conditioning.
  if (isCooled) return void blockers.add('CEILING_FANS')
  const types = fans.map((fan, i) => typeOf(reading, fan, `${id}-fan-${i + 1}`, home))
  try {
    const fan = captureDhCeilingFanEnsemble({ kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE', ensembleId: id + '-fans', groupId: home.groupId, usage: flats ? 'COLLECTIVE_HOUSING' : 'INDIVIDUAL_HOUSE',
      ...(flats ? { homes } : {}), ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source: 'RSEE thermal input: Brasseur_Air_Collection' }, types },
    home as unknown as Parameters<typeof captureDhCeilingFanEnsemble>[1])
    noteFans(reading, fans, fan.types.map(({ control }) => control))
    return { id: 'fans', kind: 'CEILING_FAN_ENSEMBLE', fan }
  } catch { return void blockers.add('CEILING_FANS') }
}

/** One type of fan in a building without homes. */
function officeFanOf(reading: OfFile, fan: XmlNode, id: string, group: Omit<Home, 'groupId'>, usage: UseWithSummer): OfficeCeilingFan | undefined {
  const { records } = reading, control = controlOf(reading, fan), share = records.amount(fan, 'Rat_surf'), period = periods[records.number(fan, 'Us') ?? -1]
  if (!period || !share || !control || otherShare(reading, fan, fanActivityRatio(usage, period))) return undefined
  const { thresholds, absoluteTrigger } = { thresholds: undefined, absoluteTrigger: undefined, ...control }
  return { id, ...(period === 'NIGHT' ? { period } : {}), count: records.amount(fan, 'Nb') ?? 0, roomsAreaM2: share * group.area, ceilingHeightM: group.volume / group.area, control: control.control,
    ...(thresholds && { differences: { stopDropK: thresholds.stopDrop, fullSpeedRiseK: thresholds.maximumRise, startRiseK: thresholds.startRise } }), ...(absoluteTrigger === undefined ? {} : { startsAtC: records.number(fan, 'Theta_op_dec_auto') }),
    maxFlowM3PerHour: records.amount(fan, 'Qv_air_max'), maxPowerW: records.amount(fan, 'P_elec_max'),
    flowStatus: statuses[records.number(fan, 'Type_Qv_air_max') ?? -1], powerStatus: statuses[records.number(fan, 'Type_P_elec_max') ?? -1] } as OfficeCeilingFan
}

/** @internal The fans of a group without homes (AMB-659): none, or `'REFUSED'` where the library cannot calculate what the file has. */
export function officeFansOf(reading: OfFile & Pick<Reading, 'mapped' | 'approximated'>, group: Omit<Home, 'groupId'>, { usage, isCooled }: { readonly usage: number, readonly isCooled: boolean }): readonly OfficeCeilingFan[] | 'REFUSED' {
  const nodes = installed(reading)
  if (!nodes.length) return []
  const fans = nodes.flatMap((fan, i) => officeFanOf(reading, fan, `fan-${i + 1}`, group, usage as UseWithSummer) ?? [])
  // §8.32.3.1, p. 993: only in a group without air conditioning.
  if (isCooled || fans.length < nodes.length) return 'REFUSED'
  // The capacity decides nothing about what is allowed.
  try { prepareOfficeCeilingFans(fans, { ...group, id: 'group' } as unknown as Parameters<typeof prepareOfficeCeilingFans>[1], usage as UseWithSummer, 1 as Parameters<typeof prepareOfficeCeilingFans>[3]) } catch { return 'REFUSED' }
  noteFans(reading, nodes, fans.map(({ control }) => control))
  return fans
}

/** @internal Whether this library calculates these fans beside the equipment of the home. */
export function fansBeside(fan: CeilingFanEnsembleComponent, components: readonly unknown[]): boolean {
  try { requireCeilingFanAdmission(components.map(component => ({ component: component as InstallationComponent, path: 'components' })), fan, 'fans') } catch { return false }
  return true
}

/** @internal What the fans add to an installation. */
export const placed = (fan: CeilingFanEnsembleComponent | undefined) => fan
  ? { label: 'CEILING_FAN', components: [fan], services: { CEILING_FANS: fan.id } } as const : { label: 'NONE', components: [], services: {} } as const
