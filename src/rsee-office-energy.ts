// What the Cep of offices in a study file needs beside their DH, as far as the library can calculate it: electric heaters, and car parks and bicycle parks.
import type { OfficeEquipment, OfficeHeatingEmitter } from './method/simulation/office-dh.js'
import type { OfficeElectricHeating } from './method/simulation/office-thc.js'
import { carParksOf } from './rsee-car-park.js'
import { generationOf } from './rsee-equipment.js'
import { kindOf, powerOf } from './rsee-heaters.js'
import type { Records } from './rsee-records.js'

const restarts = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER'] as const

/** AMB-410: heaters of one kind for the whole floor, on electric generators alone. Undefined for anything else. */
function heatersOf(records: Records): { readonly heating: OfficeElectricHeating, readonly heatingEmitter: OfficeHeatingEmitter } | undefined {
  const all = records.list(records.input, 'Generation_Collection', 'Generation'), emitters = records.list(records.group, 'Emetteur_Collection', 'Emetteur')
  const kinds = emitters.map(item => kindOf(records, item)), sources = [...new Set(emitters.map(item => generationOf(records, item, all)))]
  const powers = sources.map(item => item && powerOf(records, item)), restart = restarts[(records.number(records.group, 'Type_Pgrm_Ch') ?? 0) - 1]
  const [first] = kinds, floor = kinds.reduce((sum, kind) => sum + (kind?.servedAreaRatio ?? NaN), 0)
  if (!first || !restart || Math.abs(floor - 1) > 1e-3 || powers.includes(undefined) || first.presenceDetection !== 'NONE') return undefined
  const { convectionCategory, convectiveShare, spatialClass, ceilingBand, temporalControl } = first
  const heatingEmitter = { convectionCategory, ...(convectiveShare === undefined ? {} : { convectiveShare }), spatialClass, ceilingBand, temporalControl }
  const alike = kinds.every(kind => JSON.stringify({ ...kind, servedAreaRatio: 1 }) === JSON.stringify({ ...first, servedAreaRatio: 1 }))
  return alike ? { heatingEmitter: heatingEmitter as OfficeHeatingEmitter, heating: { kind: 'ELECTRIC', restart, nominalPowerW: 1000 * powers.reduce<number>((sum, power) => sum + power!, 0) } } : undefined
}

/** Whether the file has equipment whose energy the Cep of offices does not count yet. Nothing may be left out of a Cep in silence. */
function hasMore(records: Records) {
  const systems = records.list(records.zone, 'Ventilation_Mecanique_Collection', 'Ventilation_Mecanique')
  return records.any(records.input, 'PV_install_Collection', 'PCAD_Collection') || records.any(records.building, 'PV_install_Collection', 'Ascenseur_Collection', 'Escalator_Collection') ||
    !records.off(records.group, 'Is_Climatise') || !systems.every(system => records.off(system, 'Is_Prechaud', 'Is_Prefroid', 'Is_ChaudHR', 'Is_Antigel', 'Type_Humidification', 'Type_Humidification_Ete', 'Is_Rafnoc'))
}

/** The rest of the equipment, or nothing when a Cep would miss something. */
export function officeEnergyOf(records: Records, { hotWater, automaticWindows }: Pick<OfficeEquipment, 'hotWater' | 'automaticWindows'>): Pick<OfficeEquipment, 'heating' | 'heatingEmitter' | 'carParks'> | undefined {
  const heaters = heatersOf(records), parks = carParksOf(records)
  if (!heaters || typeof parks === 'string' && parks !== 'NONE' || !hotWater || automaticWindows?.length || hasMore(records)) return undefined
  return { ...heaters, ...(typeof parks === 'string' ? {} : { carParks: parks }) }
}
