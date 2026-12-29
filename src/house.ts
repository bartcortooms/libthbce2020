import { DEPARTMENT_CLIMATE_ZONES } from './method/core/regulatory/climate-zones.js'
import type { CompactResidentialInput } from './method/authoring/compact-residential.js'
import type { ResidentialComposedEvaluationRequest as Request } from './method/authoring/residential-evaluation-types.js'
import type { ClimateLocation } from './climate.js'
import type { BbioFiling } from './bbio-limit.js'
import type { OfficeDhFiling } from './office-dh.js'
import type { OfficeEquipment } from './method/simulation/office-dh.js'

/** Public declarations are editable plain data. Preserve literal choices such as 0 | 1. */
export type Declaration<T> = T extends number ? (Exclude<keyof T, keyof number> extends never ? T : number)
  : T extends string ? `${T}` : T extends object ? { -readonly [P in keyof T]: Declaration<T[P]> } : T

type Compact<T> = T extends unknown ? Omit<T, 'physicalHouse'> : never

/** A rectangular house with its construction, site, operating assumptions and installed equipment. */
export type House = Declaration<Compact<CompactResidentialInput>> & {
  /** Moisture is kg of water per kg of dry air at the end of hour zero. */
  bbioHumidity: { kgPerKg: number, source: string }
}

/** Plain, fully expanded declarations for applications which own all component inputs. */
export type StudyDeclaration = Declaration<Omit<Request, 'requestedIndicators'>> & {
  building: { location: { timeZone: number } }
}

export type BioclimaticDeclaration = Pick<StudyDeclaration, 'id' | 'building' | 'assumptions'> &
  Required<Pick<StudyDeclaration, 'bbio'>> & { bbioFiling?: BbioFiling
    /** Only for offices: their equipment, for the summer comfort (DH). The lamps stand with the rooms in `bureauxLighting`. */
    officeEquipment?: Declaration<OfficeEquipment>
    /** Only for offices: what sets the highest DH allowed. */
    dhFiling?: OfficeDhFiling }

/** The climate station must be declared at exactly the building's site. */
export function siteOf(input: Pick<House, 'site'> | Pick<StudyDeclaration, 'building'>): ClimateLocation {
  const site = 'site' in input ? input.site : input.building.location
  const { climateZone: zone, altitude, latitude, longitude, timeZone } = site
  return { zone, altitude, latitude, longitude, timeZone }
}

/** ✅ Annexe à l'article R.172-4, Chapitre IV. Use 2A/2B for Corsica, 01…09 for single digits. */
export function climateZoneFor(department: string): ClimateLocation['zone'] {
  if (typeof department !== 'string' || !Object.hasOwn(DEPARTMENT_CLIMATE_ZONES, department)) {
    throw new RangeError('Expected a metropolitan department code from Chapter IV, including the leading zero if present.')
  }
  return DEPARTMENT_CLIMATE_ZONES[department]!
}

/** ✅ Chapitre IV as a table: the climate zone of each of the 96 metropolitan departments, by code. */
export const departmentClimateZones: Readonly<Record<string, ClimateLocation['zone']>> =
  Object.freeze({ ...DEPARTMENT_CLIMATE_ZONES })
