// The balanced ventilation of homes from a study file: a unit that draws air out and blows air in, with a heat exchanger between the two.
//
// The library calculates such a unit with a fixed flow (Annexe III §6.3, AMB-046). A file that has more in it than that gives no declaration.
import { previousSupply } from './method/core/ventilation/dh-supply-flow.js'
import type { DhDoubleFlowSystem } from './method/core/ventilation/dh-double-flow.js'
import type { Records } from './rsee-records.js'
import { winterSideOf, type WinterSide } from './rsee-coils.js'
import { coldAroundDucts, originOfHours, outletOf, overrunOf, weeklyMean, type HoursFrom, type Side } from './rsee-ventilation.js'
import type { XmlNode } from './rsee-xml.js'

export const isBalanced = (records: Records, unit: XmlNode) => records.number(unit, 'Type_Ventilation_Mecanique') === 1

/** What the reading of the units says beside the system. */
export interface BalancedUnits {
  readonly system: Omit<DhDoubleFlowSystem, 'groupId' | 'systemId' | 'usage' | 'supply' | 'extract'> & { readonly supply: object, readonly extract: object }
  readonly hoursFrom: HoursFrom
  /** Whether a flow or a fan has two values. */
  readonly varies: boolean
  /** The outlets with a printed coefficient of Tableau 58. */
  readonly printed: number
  /** Whether the units differ, so that the mean of them is not each of them. */
  readonly differ: boolean
  /** The coils of the units, or undefined when they are left out (AMB-433). */
  readonly winter: WinterSide | undefined
}
/** PART: something in the unit that is not calculated. VALUES: a value that is missing, contradicts another or differs where it may not. */
export type BalancedRefusal = 'PART' | 'VALUES'
interface Homes { readonly homes: number, readonly flats: boolean, readonly area: number }

/** Parts of a unit and of its outlets that the calculation of a home does not have. What only works in the heating season is left to `worksInWinter`. */
const partsOfUnit = ['Is_Rafnoc', 'Id_Puits_Climatique', 'Id_Puits_Hydraulique', 'Type_CTA_DAC', 'Type_Echangeur_Detaille', 'Is_Prefroid', 'Type_Humidification_Ete']
const partsOfOutlet = ['Qspec_rep_rafnoc', 'Qspec_souf_rafnoc', 'Qv_souf_CH', 'Qv_rep_CH']

/** The coils that all these units have (AMB-435), or undefined when one has something else that works in winter, or the coils differ. All of it stops with the heating season (§6.3.3.4.6.4 and §6.3.3.4.9, pp. 379 to 381). */
function winterOf(records: Records, units: readonly XmlNode[]): WinterSide | undefined {
  const found = units.map(unit => winterSideOf(records, unit)), limits = units.map(unit => records.number(unit, 'T_sec_h_rep_LIM'))
  const [first] = found, alike = new Set(found.map((item, i) => JSON.stringify([item, item?.frostProtection === 'NONE' ? 0 : limits[i]]))).size === 1
  return alike ? first : undefined
}
/** AMB-433: whether the balanced ventilation has something that works in winter and is not calculated. */
export function leavesOutWinter(records: Records): boolean {
  const units = records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique').filter(unit => isBalanced(records, unit))
  return units.length > 0 && winterOf(records, units) === undefined
}

/** AMB-434: whether a balanced unit stands beside extraction. */
export function besideExtraction(records: Records): boolean {
  const units = records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique'), balanced = units.filter(unit => isBalanced(records, unit))
  return balanced.length > 0 && balanced.length < units.length
}

/** p. 346, idstatut_echangeur: 0 declared by the maker, 1 justified and 2 certified. */
const statuses = ['DECLARED', 'JUSTIFIED', 'CERTIFIED'] as const

/** Table 62 (p. 379), for « autres cas ». The limit changes nothing without a coil against frost (AMB-168), and with one the file has to give it. */
const usualFrostLimit = 5

function exchangerOf(records: Records, unit: XmlNode): DhDoubleFlowSystem['exchanger'] | undefined {
  const written = records.number(unit, 'T_sec_h_rep_LIM') ?? usualFrostLimit
  const common = { kind: 'SIMPLIFIED', frostProtection: 'NONE', exhaustFrostLimit: (Math.abs(written) <= 10 ? written : usualFrostLimit) as never } as const
  // p. 378: without an exchanger nothing is recovered and nothing is used.
  if (records.off(unit, 'Type_Echangeur')) return { ...common, efficiencyStatus: 'CERTIFIED', efficiency: 0, electricalPowerW: 0, bypass: { kind: 'NONE' } }
  const efficiency = records.amount(unit, 'Epsilon'), efficiencyStatus = statuses[records.number(unit, 'Certificat_Efficacite_Echangeur') ?? -1], passes = records.number(unit, 'Is_ByPass') ?? 0
  const [heatingOutdoorThreshold, heatingIndoorThreshold, otherOutdoorThreshold, otherIndoorThreshold] = ['T_ext_bp_hiver', 'T_int_bp_hiver', 'T_ext_bp_ete', 'T_int_bp_ete'].map(name => records.number(unit, name) as never)
  if (!efficiency || efficiency > 1 || !efficiencyStatus || (passes !== 0 && passes !== 1)) return undefined
  const limits = { heatingOutdoorThreshold, heatingIndoorThreshold, otherOutdoorThreshold, otherIndoorThreshold } as const
  if (passes && Object.values(limits).includes(undefined as never)) return undefined
  return { ...common, efficiencyStatus, efficiency, electricalPowerW: records.amount(unit, 'P_elec_ech') ?? 0,
    bypass: passes ? { kind: 'TEMPERATURE_CONTROLLED', ...limits as Record<keyof typeof limits, never> } : { kind: 'NONE' } }
}

const add = <T>(items: readonly T[], value: (item: T) => number) => items.reduce((sum, item) => sum + value(item), 0)

/** The outlets of one side as one, for the mean home (AMB-432). Flows, excesses and leaks add up as in AMB-189. The ducts outside have one resistance and one airtightness, so their area adds up too. */
function sideOf(records: Records, mouths: readonly XmlNode[], side: Side, { homes, flats, area }: Homes) {
  const normal = add(mouths, mouth => records.amount(mouth, `Qv_${side}_base`) ?? NaN)
  const read = mouths.map(mouth => outletOf(records, mouth, flats, 0.05 * area * (records.amount(mouth, `Qv_${side}_base`) ?? NaN) / normal, side))
  if (!read.length || read.includes(undefined)) return undefined
  const all = read as NonNullable<typeof read[number]>[], { leakageClass } = all[0]!, outside = add(all, item => item.area * (1 - item.inside))
  const resistances = new Set(mouths.map(mouth => records.amount(mouth, 'R_' + side))), [resistance] = resistances
  if (all.some(item => item.leakageClass !== leakageClass) || (outside > 0 && (resistances.size > 1 || resistance === undefined))) return undefined
  const lines = new Set(mouths.map(mouth => overrunOf(records, mouth)!.line)), [line] = lines
  const flow = add(all, item => item.flow), ducts = add(all, item => item.area)
  return { hours: all, mouth: { systemKind: 'DOUBLE_FLOW', direction: side === 'rep' ? 'EXTRACT' : 'SUPPLY', baseFlow: flow / homes, peakFlow: flow / homes,
    overrun: lines.size === 1 && line !== 'EVALUATION' ? line : { evaluated: add(all, item => item.flow * item.excess) / flow }, leakageClass,
    ducts: { kind: 'DECLARED', area: ducts / homes, heatedVolumeLeakageFraction: ducts > 0 ? 1 - outside / ducts : 1, airtightnessTestAtReception: 'PERFORMED' },
    outsideDuctResistanceM2KPerW: outside > 0 ? resistance : 0 } }
}

/** The outlets of each unit, or undefined when an outlet has no unit, a unit lacks one side, or an outlet has a flow of the other side. */
function outletsOf(records: Records, units: readonly XmlNode[], mouths: readonly XmlNode[]) {
  const unitOf = (mouth: XmlNode) => {
    const link = records.number(mouth, 'Id_Systeme_Mecanique')
    return link === undefined && units.length === 1 ? units[0] : units.find(unit => link !== undefined && records.number(unit, 'Index') === link)
  }
  const isSide = (mouth: XmlNode, side: Side) => {
    const other = side === 'rep' ? 'souf' : 'rep'
    return (records.number(mouth, 'Type_Bouche_Conduit') ?? 0) === (side === 'rep' ? 0 : 1) && records.off(mouth, `Qv_${other}_base`, `Qv_${other}_pointe`)
  }
  if (!mouths.every(mouth => unitOf(mouth) && (isSide(mouth, 'rep') || isSide(mouth, 'souf')))) return undefined
  const found = units.map(unit => {
    const own = mouths.filter(mouth => unitOf(mouth) === unit)
    return { unit, rep: own.filter(mouth => isSide(mouth, 'rep')), souf: own.filter(mouth => isSide(mouth, 'souf')) }
  })
  return found.every(({ rep, souf }) => rep.length && souf.length) ? found : undefined
}

/** The power of a fan over the week, or undefined. Eq. 390 (p. 360): both fans run at their high power as long as the outlet of the unit with the most hours. */
function wattsOf(records: Records, unit: XmlNode, side: Side, hours: number) {
  const base = records.amount(unit, 'Pvent_base_' + side), peak = records.amount(unit, 'Pvent_pointe_' + side)
  return base === undefined || peak === undefined ? undefined : weeklyMean(base, peak, hours)
}

/** All units of a group as that of its mean home (AMB-432), or what stands in the way. */
export function balancedUnitsOf(records: Records, units: readonly XmlNode[], mouths: readonly XmlNode[], of: Homes): BalancedUnits | BalancedRefusal {
  if (!units.every(unit => records.off(unit, ...partsOfUnit) && [0, 1].includes(records.number(unit, 'Type_Echangeur') ?? 0)) ||
      !mouths.every(mouth => records.off(mouth, ...partsOfOutlet) && !records.any(mouth, 'Emetteur_Collection'))) return 'PART'
  const found = outletsOf(records, units, mouths), exchangers = units.map(unit => exchangerOf(records, unit)), [exchanger] = exchangers
  // The electricity of the exchangers adds up, as that of the fans does.
  const same = new Set(exchangers.map(item => JSON.stringify({ ...item, electricalPowerW: 0 }))).size === 1
  const winter = winterOf(records, units)
  const places = new Set(units.map(unit => coldAroundDucts(records, unit))), [cold] = places
  if (!found || !exchanger || !same || cold === undefined || cold > 1 || places.size > 1) return 'VALUES'
  const supply = sideOf(records, found.flatMap(item => item.souf), 'souf', of), extract = sideOf(records, found.flatMap(item => item.rep), 'rep', of)
  if (!supply || !extract) return 'VALUES'
  const hoursOf = (item: typeof found[number]) => Math.max(...[...item.rep.map(mouth => outletOf(records, mouth, of.flats, 0, 'rep')), ...item.souf.map(mouth => outletOf(records, mouth, of.flats, 0, 'souf'))].map(outlet => outlet?.hours ?? NaN))
  const powers = (side: Side) => found.map(item => wattsOf(records, item.unit, side, hoursOf(item)))
  const blowing = powers('souf'), drawing = powers('rep')
  if ([...blowing, ...drawing].includes(undefined)) return 'VALUES'
  const meanOf = (watts: readonly (number | undefined)[]) => add(watts, value => value!) / of.homes, supplyW = meanOf(blowing), extractW = meanOf(drawing)
  const shape = (item: typeof found[number], i: number) => JSON.stringify([blowing[i], drawing[i], ...[...item.souf, ...item.rep].map(mouth => outletOf(records, mouth, of.flats, 1, item.souf.includes(mouth) ? 'souf' : 'rep'))])
  const twoValues = (node: XmlNode, field: string, side: Side) => records.amount(node, `${field}_base_${side}`) !== records.amount(node, `${field}_pointe_${side}`)
  return {
    system: { kind: 'FIXED_RESIDENTIAL_DOUBLE_FLOW', supply: supply.mouth, extract: extract.mouth,
      ductAmbientReductionFactor: cold, fans: { supplyBaseW: supplyW, supplyPeakW: supplyW, extractBaseW: extractW, extractPeakW: extractW, peakHoursPerWeek: 14 },
      exchanger: { ...exchanger, frostProtection: winter?.frostProtection ?? 'NONE', electricalPowerW: add(exchangers, item => item!.electricalPowerW) / of.homes },
      extras: { climaticWell: 'NONE', hydraulicWell: 'NONE', preheating: winter?.preheating ?? 'NONE', precooling: 'NONE', winterHumidification: 'NONE', summerHumidification: 'NONE', mechanicalOverventilation: 'NONE', recirculation: 'NONE' } },
    hoursFrom: originOfHours([...supply.hours, ...extract.hours]),
    varies: units.some(unit => twoValues(unit, 'Pvent', 'rep') || twoValues(unit, 'Pvent', 'souf')) ||
      (['rep', 'souf'] as const).some(side => found.flatMap(item => item[side]).some(mouth => records.amount(mouth, `Qv_${side}_base`) !== records.amount(mouth, `Qv_${side}_pointe`))),
    printed: mouths.filter(mouth => overrunOf(records, mouth)!.line !== 'EVALUATION').length,
    differ: new Set(found.map(shape)).size > 1, winter
  }
}

/** Dry air at 20 °C, in kg/m³ (Table 61, p. 352): what a unit blew in before the first hour. The value is gone after one hour. */
const densityAtStart = 1.2
/** The start of the year for a balanced unit, for Th-D and for Th-C. Any other ventilation needs none. */
export const suppliedAtStart = (ventilation: { readonly kind?: string } | undefined) => ventilation?.kind === 'FIXED_DOUBLE_FLOW_VENTILATION' ? { previousSupplyDensity: densityAtStart } : {}
export const supplyBeforeYear = (ventilation: { readonly kind?: string, readonly system?: object } | undefined) =>
  ventilation?.kind === 'FIXED_DOUBLE_FLOW_VENTILATION' ? { previousSupply: previousSupply(ventilation.system as DhDoubleFlowSystem, 0, densityAtStart as never) } : {}
