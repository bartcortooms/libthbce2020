// The slats of the Venetian blinds of a study file: tables of solar and light factors by the angle of the slats and the height of the sun.
import { prepareManualVenetianOptics, prepareManualVenetianThDOptics, type ManualVenetianOptics, type ManualVenetianThDOptics, type VenetianSix, type VenetianDirectSample } from './method/core/solar/manual-venetian-optics.js'

/** The factors of one blind for the three calculations, as a declared window has them. */
export interface SlatFactors { readonly manualVenetianOptics: ManualVenetianOptics, readonly manualVenetianOpticsThC: ManualVenetianOptics, readonly manualVenetianOpticsThD: ManualVenetianThDOptics }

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

/**
 * The factors of slats fixed at 45° for Bbio and Cep and of closed slats for DH (Annexe III §5.10.3.6.2, Eqs. 212 and 213), or nothing when the tables are
 * missing, empty or hold values that cannot be. For DH the pages colour the column of a sun at 0° alone.
 */
export function slatFactors(textOf: (name: string) => string | undefined): SlatFactors | undefined {
  const [solar, light, solarE, lightE] = [tableOf(textOf('M_fixe_Sw_BC'), solarColumns), tableOf(textOf('M_fixe_Tl_BC'), lightColumns), tableOf(textOf('M_fixe_Sw_E'), solarColumns), tableOf(textOf('M_fixe_Tl_E'), lightColumns)]
  if (!solar || !light || !solarE || !lightE) return undefined
  const sw = solar[halfOpen]!, tl = light[halfOpen]!, swE = solarE[closed]!, tlE = lightE[closed]!
  // Slats that catch the sun warm the room a little. Only zeros are a table that nobody filled.
  if (![sw, swE].every(row => row.some(value => value > 0))) return undefined
  const origin = { contourIntegration: 'SEPARATE_HOURLY' as const, source: 'RSEE thermal input' }
  const fixed: ManualVenetianOptics = { kind: 'ASSEMBLED_BAY', ...origin, basis: 'M_fixe_Sw_BC and M_fixe_Tl_BC, slats at 45°', coefficients: {
    direct: [0, 1, 2, 3, 4, 5].map(height => ({ solar: solarAt(sw, height), light: lightAt(tl, 2 * height) })) as unknown as VenetianSix<VenetianDirectSample>,
    diffuseSolar: solarAt(sw, 6), reflectedSolar: solarAt(sw, 7), diffuseLight: tl[12]!, reflectedLight: lightAt(tl, 13) } }
  const summer: ManualVenetianThDOptics = { kind: 'ASSEMBLED_BAY', ...origin, basis: 'M_fixe_Sw_E and M_fixe_Tl_E, slats at 90°',
    directSolar: solarAt(swE, 0), diffuseSolar: solarAt(swE, 6), reflectedSolar: solarAt(swE, 7), directLight: lightAt(tlE, 0), diffuseLight: tlE[12]!, reflectedLight: lightAt(tlE, 13) }
  try {
    // The calculation refuses, for instance, more diffuse light than light.
    prepareManualVenetianOptics(fixed)
    prepareManualVenetianThDOptics(summer)
  } catch {
    return undefined
  }
  return { manualVenetianOptics: fixed, manualVenetianOpticsThC: fixed, manualVenetianOpticsThD: summer }
}
