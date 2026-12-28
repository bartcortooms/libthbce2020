// The slats of the Venetian blinds of a study file: tables of solar and light factors by the angle of the slats and the height of the sun.
import { prepareManualVenetianOptics, prepareManualVenetianThDOptics, prepareSunTrackingOptics,
  type ManualVenetianOptics, type ManualVenetianThDOptics, type SunTrackingVenetianOptics, type VenetianDirectSample, type VenetianOptics, type VenetianPosition, type VenetianSix } from './method/core/solar/manual-venetian-optics.js'

/** The factors of one blind for the three calculations, as a declared window has them. */
export interface SlatFactors { readonly manualVenetianOptics: VenetianOptics, readonly manualVenetianOpticsThC: VenetianOptics, readonly manualVenetianOpticsThD: ManualVenetianThDOptics }

/** AMB-211. The rows go from 90°, closed, to 0°, horizontal, by 15°. Those of slats turned the other way may follow (Annexe III pp. 235 and 236). */
const closed = 0, halfOpen = 3, shortest = 7
/** Six heights of the sun, 0° to 75°, then diffuse and reflected light. Solar: Sw1, Sw2 and Sw3 for each. Light: global and diffuse, but one value for diffuse light. */
const solarColumns = 24, lightColumns = 15

function tableOf(text: string | undefined, columns: number): number[][] | undefined {
  const rows = (text ?? '').split(';').map(row => row.split(/\s+/).filter(Boolean).map(Number)).filter(row => row.length)
  return rows.length >= shortest && rows.every(row => row.length === columns && row.every(value => value >= 0 && value <= 1)) ? rows : undefined
}

const solarAt = (row: readonly number[], place: number) => ({ sw1: row[3 * place]!, sw2: row[3 * place + 1]!, sw3: row[3 * place + 2]! })
const lightAt = (row: readonly number[], place: number) => ({ global: row[place]!, diffuse: row[place + 1]! })
/** One row of both tables, with the sun at one of the six heights. */
const positionAt = (sw: readonly number[], tl: readonly number[], height: number): VenetianPosition => ({ directSolar: solarAt(sw, height), diffuseSolar: solarAt(sw, 6), reflectedSolar: solarAt(sw, 7),
  directLight: lightAt(tl, 2 * height), diffuseLight: tl[12]!, reflectedLight: lightAt(tl, 13) })
// Slats that catch the sun warm the room a little. Only zeros are a table that nobody filled.
const filled = (rows: readonly (readonly number[])[]) => rows.every(row => row.some(value => value > 0))
const origin = { contourIntegration: 'SEPARATE_HOURLY' as const, source: 'RSEE thermal input' }

/**
 * The factors of slats fixed at 45° for Bbio and Cep and of closed slats for DH (Annexe III §5.10.3.6.2, Eqs. 212 and 213), or nothing when the tables are
 * missing, empty or hold values that cannot be. For DH the pages colour the column of a sun at 0° alone.
 */
export function slatFactors(textOf: (name: string) => string | undefined): SlatFactors | undefined {
  const [solar, light, solarE, lightE] = [tableOf(textOf('M_fixe_Sw_BC'), solarColumns), tableOf(textOf('M_fixe_Tl_BC'), lightColumns), tableOf(textOf('M_fixe_Sw_E'), solarColumns), tableOf(textOf('M_fixe_Tl_E'), lightColumns)]
  if (!solar || !light || !solarE || !lightE) return undefined
  const sw = solar[halfOpen]!, tl = light[halfOpen]!, swE = solarE[closed]!, tlE = lightE[closed]!
  if (!filled([sw, swE])) return undefined
  const fixed: ManualVenetianOptics = { kind: 'ASSEMBLED_BAY', ...origin, basis: 'M_fixe_Sw_BC and M_fixe_Tl_BC, slats at 45°', coefficients: {
    direct: [0, 1, 2, 3, 4, 5].map(height => ({ solar: solarAt(sw, height), light: lightAt(tl, 2 * height) })) as unknown as VenetianSix<VenetianDirectSample>,
    diffuseSolar: solarAt(sw, 6), reflectedSolar: solarAt(sw, 7), diffuseLight: tl[12]!, reflectedLight: lightAt(tl, 13) } }
  const summer: ManualVenetianThDOptics = { kind: 'ASSEMBLED_BAY', ...origin, basis: 'M_fixe_Sw_E and M_fixe_Tl_E, slats at 90°', ...positionAt(swE, tlE, 0) }
  try {
    // The calculation refuses, for instance, more diffuse light than light.
    prepareManualVenetianOptics(fixed)
    prepareManualVenetianThDOptics(summer)
  } catch {
    return undefined
  }
  return { manualVenetianOptics: fixed, manualVenetianOpticsThC: fixed, manualVenetianOpticsThD: summer }
}

/**
 * AMB-212. The factors of slats that follow the sun. With the sun at 0°, 15°, … 75° they stand at 90°, 75°, … 15°, so each height has a row of its own, the one with
 * the same number (Annexe III p. 234 and the coloured cells of p. 236). For DH they are closed, as fixed ones are. One table of light serves the three calculations.
 */
export function followingFactors(textOf: (name: string) => string | undefined): SlatFactors | undefined {
  const solar = tableOf(textOf('M_suntracking_Sw_BC'), solarColumns), solarE = tableOf(textOf('M_suntracking_Sw_E'), solarColumns), light = tableOf(textOf('M_suntracking_Tl_BCE'), lightColumns)
  if (!solar || !solarE || !light || !filled([...solar.slice(0, 6), solarE[closed]!])) return undefined
  const following: SunTrackingVenetianOptics = { kind: 'SUN_TRACKING_BAY', ...origin, basis: 'M_suntracking_Sw_BC and M_suntracking_Tl_BCE, slats at 90° minus the height of the sun',
    heights: [0, 1, 2, 3, 4, 5].map(height => positionAt(solar[height]!, light[height]!, height)) as unknown as VenetianSix<VenetianPosition> }
  const summer: ManualVenetianThDOptics = { kind: 'ASSEMBLED_BAY', ...origin, basis: 'M_suntracking_Sw_E and M_suntracking_Tl_BCE, slats at 90°', ...positionAt(solarE[closed]!, light[closed]!, 0) }
  try {
    prepareSunTrackingOptics(following)
    prepareManualVenetianThDOptics(summer)
  } catch {
    return undefined
  }
  return { manualVenetianOptics: following, manualVenetianOpticsThC: following, manualVenetianOpticsThD: summer }
}

/** `Choix_PM_GPM` of a Venetian blind: automatic with slats that follow the sun, by hand, automatic with slats fixed at 45° (type-GPM-sv, p. 182). */
export const slatsFollow = 7, workedByHand = 8, slatsStay = 9
/** The control of an automatic blind, when all that the method asks for is known. */
interface VenetianManagement { readonly gpmControl: 'auto', readonly gpmClockType: 0 | 1 | 2, readonly gpmAutoController: { readonly eclimAutoLux: number, readonly vventlimAutoMs?: number } }
type Outcome = { readonly kind: 'BY_HAND' | 'AUTOMATIC' | 'UNREADABLE_BY_HAND', readonly management: object, readonly slats: SlatFactors } | { readonly kind: 'UNREADABLE' | 'NO_SLATS' }

/**
 * How one blind is carried. An automatic one whose clock or limits cannot be used counts as worked by hand where the file has slats at 45°, and otherwise
 * not at all.
 */
export function carryVenetian(code: number, control: VenetianManagement | undefined, textOf: (name: string) => string | undefined): Outcome {
  const own = code === slatsFollow ? followingFactors(textOf) : slatFactors(textOf)
  if (!own) return { kind: 'NO_SLATS' }
  if (code === workedByHand) return { kind: 'BY_HAND', management: { gpmControl: 'manual' }, slats: own }
  if (control) return { kind: 'AUTOMATIC', management: control, slats: own }
  const byHand = code === slatsStay ? own : slatFactors(textOf)
  return byHand ? { kind: 'UNREADABLE_BY_HAND', management: { gpmControl: 'manual' }, slats: byHand } : { kind: 'UNREADABLE' }
}

interface Limits { readonly eclimAutoLux?: number | undefined, readonly vventlimAutoMs?: number | undefined }
/**
 * AMB-212. What a file and a caller leave out. Annexe III Tableau 33 has no conventional value for either limit of an automatic blind (p. 181).
 * 15,000 lux is its value for a blind worked by hand (p. 182). No wind is this strong, so the control never raises the blind for it.
 */
export const assumedVenetianLimits = { eclimAutoLux: 15000, vventlimAutoMs: 100 } as const
/** Each limit from the file, otherwise from the caller, otherwise assumed. */
export function venetianLimits(file: Limits, supplied: Limits | undefined, exterior: boolean) {
  const keys = exterior ? ['eclimAutoLux', 'vventlimAutoMs'] as const : ['eclimAutoLux'] as const, missing = keys.filter(key => file[key] === undefined)
  return { limits: Object.fromEntries(keys.map(key => [key, file[key] ?? supplied?.[key] ?? assumedVenetianLimits[key]])) as Limits,
    supplied: missing.some(key => supplied?.[key] !== undefined), assumed: missing.some(key => supplied?.[key] === undefined) }
}

/** The light limit, the clock and, outside, the wind limit, or nothing when one of them cannot be used. */
export function venetianControl(limits: Limits, clock: number | undefined, schedule: object | undefined, exterior: boolean): VenetianManagement | undefined {
  const { eclimAutoLux, vventlimAutoMs } = limits, usable = (value: number | undefined): value is number => value !== undefined && value >= 0 && Number.isFinite(value)
  if (!usable(eclimAutoLux) || (exterior && !usable(vventlimAutoMs))) return undefined
  if (clock !== 0 && clock !== 1 && !(clock === 2 && schedule)) return undefined
  return { gpmControl: 'auto', gpmClockType: clock, ...(schedule ? { gpmDaySchedule: schedule } : {}),
    gpmAutoController: { eclimAutoLux, ...(exterior ? { vventlimAutoMs: vventlimAutoMs! } : {}) } }
}
