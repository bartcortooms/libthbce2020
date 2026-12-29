// What stands in the rooms with a reversible air-to-air machine of a study file, for Th-C: the fans and coils of its indoor units with ducts
// (AMB-262, AMB-270), and the electric heaters of rooms without a unit (AMB-186, AMB-272).
import type { XmlNode } from './rsee-xml.js'
import { positive, type Reading } from './rsee-equipment.js'
import { kindOf } from './rsee-heaters.js'
import type { IndoorUnitFans, ModulatedCoil } from './method/core/generation/air-to-air-cooling.js'

/** What the units may say each in their own way: the power of their fans and the air that these move. */
export const ofFans = ['P_VCV_gv', 'P_VCV_mv', 'P_VCV_pv', 'P_VCV_spv', 'Q_v_recirc_GV', 'Q_v_recirc_MV', 'Q_v_recirc_PV'] as const
const powers = ofFans.slice(0, 4)

/** The coil of each emitter with a modulated flow (`Id_Regul_Batt` 0), for one home. Its part in the cold is that of its floor (Eq. 797). */
function coilsOf({ records, homes }: Reading, units: readonly XmlNode[]): readonly ModulatedCoil[] | undefined {
  const parts = units.map(unit => records.number(unit, 'Rat_s_fr') ?? Number.NaN), all = parts.reduce((sum, part) => sum + part, 0)
  const coils = units.map((unit, i) => {
    const air = (name: string) => (records.amount(unit, name) ?? Number.NaN) / homes
    return { share: parts[i]! / all, highSpeedM3PerHour: air('Q_v_recirc_GV'), middleSpeedM3PerHour: air('Q_v_recirc_MV'), lowSpeedM3PerHour: air('Q_v_recirc_PV') }
  })
  return coils.every(coil => Object.values(coil).every(positive)) ? coils : undefined
}

/**
 * The fans of all units, for one home (AMB-262). The power of an emitter is that of all its units (Eqs. 812 and 815). Fans that people
 * set by hand (1) are not calculated.
 */
export function fansOf(reading: Reading, units: readonly XmlNode[]): IndoorUnitFans | 'NONE' | undefined {
  const { records, homes } = reading, [unit] = units, kind = records.number(unit, 'Gest_vcv') ?? 0
  if (kind === 0) return units.every(item => records.off(item, ...powers)) ? 'NONE' : undefined
  const slow = kind === 2 && records.number(unit, 'I_spv') === 1, coil = records.number(unit, 'Id_Regul_Batt')
  const watts = (name: string) => units.reduce((sum, item) => sum + (records.amount(item, name) ?? Number.NaN), 0) / homes
  const speeds = { highSpeedW: watts('P_VCV_gv'), middleSpeedW: watts('P_VCV_mv'), lowSpeedW: watts('P_VCV_pv'), ...(slow ? { veryLowSpeedW: watts('P_VCV_spv') } : {}) }
  const modulatedCoils = coil === 0 ? coilsOf(reading, units) : undefined
  const known = (kind === 2 || kind === 3) && (coil === 1 || modulatedCoils) && Object.values(speeds).every(positive)
  return known ? { control: kind === 2 ? 'NEVER_STOPS' : 'STOPS_WITHOUT_NEED', ...speeds, ...(modulatedCoils ? { modulatedCoils } : {}) } : undefined
}

type Kind = Omit<NonNullable<ReturnType<typeof kindOf>>, 'servedAreaRatio' | 'presenceDetection'>
/** The heaters of one sort in rooms without a unit. The engine has two places for them. */
export interface HeatersBeside { readonly place: 'bathrooms' | 'outOfReach', readonly heater: Kind, readonly emitters: readonly XmlNode[], /** Their part of the floor, as written. */ readonly part: number }

/** The convective share too, when the file enters one (AMB-279). */
const convectionIn = ({ convectionCategory, convectiveShare }: { readonly convectionCategory: Kind['convectionCategory'], readonly convectiveShare?: number }) =>
  ({ convectionCategory, ...(convectiveShare === undefined ? {} : { convectiveShare }) })

/** The heaters by sort (AMB-272): one or two sorts. Undefined when a heater is not read, or when there are more sorts. */
export function heatersBeside({ records }: Reading, emitters: readonly XmlNode[]): readonly HeatersBeside[] | undefined {
  const sorts = new Map<string, { readonly heater: Kind, readonly emitters: XmlNode[], part: number }>()
  for (const emitter of emitters) {
    const read = kindOf(records, emitter)
    if (read?.presenceDetection !== 'NONE') return undefined
    const { servedAreaRatio, spatialClass, ceilingBand, temporalControl } = read, heater = { ...convectionIn(read), spatialClass, ceilingBand, temporalControl }, key = JSON.stringify(heater), sort = sorts.get(key) ?? { heater, emitters: [], part: 0 }
    sort.emitters.push(emitter)
    sort.part += servedAreaRatio
    sorts.set(key, sort)
  }
  return sorts.size > 2 ? undefined : [...sorts.values()].map((sort, i) => ({ ...sort, place: i === 0 ? 'bathrooms' : 'outOfReach' }))
}
