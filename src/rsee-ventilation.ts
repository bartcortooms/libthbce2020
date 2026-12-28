// The extract ventilation of homes with different outlets, ducts or fans, as that of their mean home (AMB-189).
import { NETWORK_LEAKAGE } from './method/core/ventilation/residential-installed-mouth.js'
import { extractionPathOf } from './method/core/ventilation/extracted-air.js'
import type { DhResidentialExtractionSystem } from './method/core/ventilation/dh-single-flow.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

/** Annexe III Tableau 59, in its printed order. */
export const leakageClasses = ['A', 'B', 'C', 'DEFAULT'] as const
/** The hours at the high airflow in a week by the control of an outlet, Annexe III second Tableau 57 in its printed order: by hand, the default, and with a timer. */
const peakHoursByControl = [14, 7] as const
const week = 168

/** A line of Annexe III Tableau 58: the default, certified self-regulating outlets, or a certified system with an evaluation. */
export type OverrunLine = 'UNCERTIFIED' | 'CERTIFIED_AUTOREGULATING' | 'EVALUATION'
const overrunLines: readonly OverrunLine[] = ['UNCERTIFIED', 'CERTIFIED_AUTOREGULATING', 'EVALUATION']
const printedOverrun = { UNCERTIFIED: 1.3, CERTIFIED_AUTOREGULATING: 1.15 }

export type HoursFrom = 'FILE' | 'CONTROL_CODE' | 'DEFAULT'

/** The hours of an outlet: those of its unit when the file gives them, else those of its control. The codes 0 and 1 are read in the printed order (AMB-198). */
export function peakHoursOf(records: Records, mouth: XmlNode, system: XmlNode): { readonly hours: number, readonly from: HoursFrom } {
  const declared = records.amount(system, 'Dugd'), byControl = peakHoursByControl[records.number(mouth, 'Type_Regul_Res') ?? -1]
  if (declared) return { hours: declared, from: 'FILE' }
  return byControl ? { hours: byControl, from: 'CONTROL_CODE' } : { hours: peakHoursByControl[0], from: 'DEFAULT' }
}

/** Where the hours of all outlets come from, the least certain one first. */
export const originOfHours = (all: readonly { readonly from: HoursFrom }[]): HoursFrom =>
  (['DEFAULT', 'CONTROL_CODE', 'FILE'] as const).find(from => all.some(item => item.from === from)) ?? 'DEFAULT'

/**
 * The line of Tableau 58 for an outlet and its coefficient. The file has the codes 0, 1 and 2, read in the printed order (AMB-198).
 * The first two lines have a printed coefficient, so another one beside them is a contradiction. The third takes the written one.
 */
export function overrunOf(records: Records, mouth: XmlNode): { readonly line: OverrunLine, readonly factor: number } | undefined {
  const line = overrunLines[records.number(mouth, 'Cdep') ?? -1], written = records.amount(mouth, 'Cdep_Value')
  if (line === undefined) return undefined
  if (line === 'EVALUATION') return written ? { line, factor: written } : undefined
  return !written || written === printedOverrun[line] ? { line, factor: printedOverrun[line] } : undefined
}

/**
 * The line of all outlets together. Each outlet has its own coefficient (AMB-198), so outlets with and without an evaluation may stand together: `meanExtract`
 * weighs the coefficients by flow, and the mean outlet has a coefficient of its own as one with an evaluation does. A mix of the two printed lines alone has no
 * evaluation to declare, so it is undefined, as a missing or contradicting coefficient is.
 */
export function lineOfAll(overruns: readonly ReturnType<typeof overrunOf>[]): OverrunLine | undefined {
  if (overruns.includes(undefined)) return undefined
  const lines = new Set(overruns.map(item => item!.line)), [first] = lines
  return lines.size === 1 ? first : lines.has('EVALUATION') ? 'EVALUATION' : undefined
}

export interface Extract {
  readonly base: number, readonly peak: number, readonly overrun: number, readonly peakHoursPerWeek: number, readonly hoursFrom: HoursFrom
  readonly leakageClass: typeof leakageClasses[number], readonly ducts: object
  readonly fans: { readonly extractBaseW: number, readonly extractPeakW: number }
}

const mean = (normal: number, high: number, hours: number) => normal === high ? normal : (high * hours + normal * (week - hours)) / week

/**
 * An extraction whose flow follows no humidity: Eq. 403 gives it the mean over the week, the same in every hour, and Eq. 641 its fan. So both
 * flows and both powers are that mean (AMB-198). The default ducts of flats follow the high flow (Eq. 424), so their area is taken before.
 */
export function steady(extract: Extract): Extract {
  const { base, peak, peakHoursPerWeek, fans, ducts } = extract
  if (base === peak && fans.extractBaseW === fans.extractPeakW) return extract
  const flow = mean(base, peak, peakHoursPerWeek), power = mean(fans.extractBaseW, fans.extractPeakW, peakHoursPerWeek)
  return { ...extract, base: flow, peak: flow, fans: { extractBaseW: power, extractPeakW: power },
    ducts: 'kind' in ducts && ducts.kind === 'CONVENTIONAL_COLLECTIVE_SINGLE_FLOW'
      ? { kind: 'DECLARED', area: 0.05 * peak, heatedVolumeLeakageFraction: 0.5, airtightnessTestAtReception: 'PERFORMED' } : ducts }
}

/** The duct area of an outlet and its part in the heated volume. The default area of a house is shared by normal flow (note on p. 340, AMB-155). */
function ductsOf(records: Records, mouth: XmlNode, flats: boolean, houseArea: number) {
  const selector = records.number(mouth, 'valeur_surface_conduit_rep'), area = records.amount(mouth, 'A_cond_rep') ?? 0, inside = records.amount(mouth, 'Ratfuitevc')
  if (inside === undefined || inside > 1) return undefined
  if (selector === 1 && area > 0) return { area, inside }
  const usual = flats ? 0.05 * (records.amount(mouth, 'Qv_rep_pointe') ?? 0) : houseArea
  // Flats may have the value of Eq. 424 written beside the default.
  return selector === 0 && (area === 0 || (flats && Math.abs(area - usual) <= 0.01 * usual)) ? { area: usual, inside } : undefined
}

function outletOf(records: Records, mouth: XmlNode, system: XmlNode, flats: boolean, houseArea: number) {
  const base = records.amount(mouth, 'Qv_rep_base'), peak = records.amount(mouth, 'Qv_rep_pointe'), overrun = overrunOf(records, mouth)?.factor
  const leakageClass = leakageClasses[records.number(mouth, 'Classe_Etancheite') ?? -1], ducts = ductsOf(records, mouth, flats, houseArea)
  const { hours, from } = peakHoursOf(records, mouth, system)
  if (!base || !peak || base > peak || !overrun || !leakageClass || !ducts || hours >= week) return undefined
  // Eqs. 403 and 412: the mean over the week and the excess of the outlet. Eq. 419: the leaks follow class and area.
  return { flow: mean(base, peak, hours), excess: overrun, leaks: NETWORK_LEAKAGE[leakageClass] * ducts.area, inside: ducts.inside, leakageClass, hours, from }
}

const add = <T>(items: readonly T[], value: (item: T) => number) => items.reduce((sum, item) => sum + value(item), 0)

/**
 * All outlets and fans of a group, divided by its homes. Every flow, leak and power is a weekly mean, the same in each hour, and the group takes their
 * sum (Eqs. 403, 419, 428 and 641, and p. 1390 for the fans). So one outlet with the mean flow, excess and leaks gives the same air in every hour.
 * Undefined when a value is missing, an outlet has no unit or a unit no outlet.
 */
export function meanExtract(records: Records, mouths: readonly XmlNode[], systems: readonly XmlNode[], { homes, flats, area }: { homes: number, flats: boolean, area: number }): Extract | undefined {
  const unitOf = (mouth: XmlNode) => {
    const link = records.number(mouth, 'Id_Systeme_Mecanique')
    return link === undefined && systems.length === 1 ? systems[0] : systems.find(system => link !== undefined && records.number(system, 'Index') === link)
  }
  const units = mouths.map(unitOf), normal = add(mouths, mouth => records.amount(mouth, 'Qv_rep_base') ?? NaN)
  if (!systems.every(system => units.includes(system)) || units.includes(undefined)) return undefined
  const outlets = mouths.map((mouth, i) => outletOf(records, mouth, units[i]!, flats, 0.05 * area * (records.amount(mouth, 'Qv_rep_base') ?? NaN) / normal))
  const powers = systems.map(system => {
    // Eq. 640: a unit runs at its high power as long as the outlet with the most hours.
    const hours = Math.max(...outlets.filter((_, i) => units[i] === system).map(outlet => outlet?.hours ?? NaN))
    const base = records.amount(system, 'Pvent_base_rep'), peak = records.amount(system, 'Pvent_pointe_rep')
    return base === undefined || peak === undefined ? undefined : mean(base, peak, hours)
  })
  if (outlets.includes(undefined) || powers.includes(undefined)) return undefined
  const all = outlets as NonNullable<typeof outlets[number]>[], flow = add(all, item => item.flow), leaks = add(all, item => item.leaks), { leakageClass } = all[0]!
  const power = add(powers as number[], watts => watts) / homes
  return { base: flow / homes, peak: flow / homes, overrun: add(all, item => item.flow * item.excess) / flow, leakageClass, peakHoursPerWeek: peakHoursByControl[0],
    hoursFrom: originOfHours(all), fans: { extractBaseW: power, extractPeakW: power },
    ducts: { kind: 'DECLARED', area: leaks / NETWORK_LEAKAGE[leakageClass] / homes, heatedVolumeLeakageFraction: add(all, item => item.leaks * item.inside) / leaks, airtightnessTestAtReception: 'PERFORMED' } }
}

/** The air, ducts and fan of what `meanExtract` gives, for a machine that takes its heat from one unit among several (AMB-213). */
export function pathOfMeanExtract({ base, peak, overrun, peakHoursPerWeek, leakageClass, ducts, fans }: Extract, flats: boolean) {
  const names = { groupId: 'group', systemId: 'unit', usage: flats ? 'COLLECTIVE_HOUSING' : 'INDIVIDUAL_HOUSE' }, reference = 'RSEE thermal input'
  return extractionPathOf({ kind: 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', ...names, fans: { ...fans, peakHoursPerWeek },
    extract: { ...names, mouthId: 'outlets', systemKind: 'SINGLE_FLOW', direction: 'EXTRACT', leakageClass, ducts,
      assessment: { id: 'outlets', certification: 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT', equivalentFlow: base, peakFlow: peak, peakHoursPerWeek, overrunFactor: overrun,
        installedCompositionReference: reference, inletCharacteristicReference: reference, durationReference: reference } } } as unknown as DhResidentialExtractionSystem)
}
