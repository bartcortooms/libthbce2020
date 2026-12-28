// The ventilation unit of other homes of the building that a heat pump water heater of a study file takes its air from (AMB-286).
import { meanExtract, pathOfMeanExtract } from './rsee-ventilation.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

export interface UnitElsewhere { readonly unit: XmlNode, readonly mouths: readonly XmlNode[], readonly zone: XmlNode }

/**
 * The unit with this number in any zone of the building, with its outlets. The text lets the user choose the unit by its number (« en choisissant l'Id_SF_Extraction »,
 * Annexe III p. 1478), and nothing says that it stands in the same zone or group. Records of one zone or group leave the others out, so the whole file is read.
 */
export function unitElsewhere(records: Records, index: number | undefined): UnitElsewhere | undefined {
  const own = records.number(records.building, 'Index'), [building, ...same] = records.list(records.input, 'Batiment_Collection', 'Batiment').filter(item => own !== undefined && records.number(item, 'Index') === own)
  if (index === undefined || same.length) return undefined
  const found = records.list(building, 'Zone_Collection', 'Zone').flatMap(zone => records.list(zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique')
    .filter(unit => records.number(unit, 'Index') === index).map(unit => ({ unit, zone })))
  const [only] = found
  if (!only || found.length > 1) return undefined
  const mouths = records.list(only.zone, 'Groupe_Collection', 'Groupe').flatMap(group => records.list(group, 'Bouche_Conduit_Collection', 'Bouche_Conduit')).filter(item => records.number(item, 'Id_Systeme_Mecanique') === index)
  return mouths.length ? { ...only, mouths } : undefined
}

/** The air, ducts and fan of that unit for the mean of the flats of its zone, and their number, so that both together are the whole unit. */
export function airElsewhere(records: Records, { unit, mouths, zone }: UnitElsewhere) {
  const homes = records.number(zone, 'NB_logement'), area = records.list(zone, 'Groupe_Collection', 'Groupe').reduce((sum, group) => sum + (records.amount(group, 'SHAB') ?? Number.NaN), 0)
  const extract = homes ? meanExtract(records, mouths, [unit], { homes, flats: true, area }) : undefined
  return extract && { path: { ...pathOfMeanExtract(extract, true), ofOtherHomes: true as const }, homes: homes! }
}
