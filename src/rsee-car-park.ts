// The car parks of a study file, `Projet/Parking_Collection` (Annexe III Tableaux 320 and 322, AMB-091).
import type { CarPark, CarParkHours, CarParkInstallation } from './method/core/car-park.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'

const uses = ['OFFICES', 'SHOPS', 'DWELLINGS'] as const
const positive = (value: number | undefined): value is number => value !== undefined && value > 0

/** SREF of the whole project: SHAB for houses and collective housing, SU for every other use (§1.3.2). Undefined when an area is missing. */
export function projectArea(records: Records): number | undefined {
  let total = 0
  const buildings = records.list(records.input, 'Batiment_Collection', 'Batiment')
  for (const building of buildings) {
    const zones = records.list(building, 'Zone_Collection', 'Zone')
    if (!zones.length) return undefined
    for (const zone of zones) {
      const usage = records.number(zone, 'Usage'), groups = records.list(zone, 'Groupe_Collection', 'Groupe')
      const areas = groups.map(group => records.number(group, usage === 1 || usage === 2 ? 'SHAB' : 'SU'))
      if (!positive(usage) || !areas.length || !areas.every(positive)) return undefined
      total += areas.reduce((sum, area) => sum + area, 0)
    }
  }
  return total
}

/**
 * « 6 9 17 22 » as the hours from 6:00 to 10:00 and from 17:00 to 23:00. §10.4.3 prints its own pairs with the last hour
 * included: {0 ; 23} is « 24h / 24h », {9 ; 18} is « 9h à 19h », and {0 ; 0} is never (p. 1331, AMB-091).
 */
function rangesOf(records: Records, park: XmlNode, field: string): CarParkHours[] | undefined {
  // Only code 0 is known, with the hours written out.
  if (!records.off(park, 'Type_' + field)) return undefined
  const written = records.text(park, field)?.trim(), hours = written ? written.split(/\s+/).map(Number) : []
  if (hours.length % 2 || hours.length > 6 || !hours.every(hour => Number.isInteger(hour) && hour >= 0 && hour <= 24)) return undefined
  const pairs = Array.from({ length: hours.length / 2 }, (_, i): CarParkHours => [hours[2 * i]!, hours[2 * i + 1]!])
  if (!pairs.every(([first, last]) => first <= last)) return undefined
  return pairs.filter(([first, last]) => first < last).map(([first, last]): CarParkHours => [first, Math.min(24, last + 1)])
}

/** The value of a field which is 0 or 1, and nothing else. */
function flag(records: Records, park: XmlNode, name: string) {
  const value = records.number(park, name)
  return value === 0 || value === 1 ? value === 1 : undefined
}

function lightingOf(records: Records, park: XmlNode): CarPark['lighting'] | undefined {
  const standard = flag(records, park, 'IsParamEclPuisDefaut'), undetected = flag(records, park, 'IsParamEclHdDefaut'), goesOff = flag(records, park, 'Ex')
  const power = records.number(park, 'Pec_ins')
  if (standard === undefined || undetected === undefined || goesOff === undefined || !(standard || positive(power))) return undefined
  const weekdays = undetected ? [] : rangesOf(records, park, 'PlagDse'), weekend = undetected ? [] : rangesOf(records, park, 'PlagDwe')
  if (!weekdays || !weekend) return undefined
  // The file writes the power in kW, and 1 for light that goes off: the codes of Tableau 322 are the other way round (AMB-091).
  return { installedPowerW: standard ? 'DEFAULT' : 1000 * power!, presenceDetection: undetected ? 'NONE' : { weekdays, weekend }, whenClosed: goesOff ? 'OFF' : 'ON' }
}

function ventilationOf(records: Records, park: XmlNode, use: CarPark['use']): CarPark['ventilation'] | undefined {
  const present = flag(records, park, 'Vent')
  if (present !== true) return present === false ? 'NONE' : undefined
  if (use === 'DWELLINGS') {
    const standard = flag(records, park, 'IsParamVentilationHabDefaut'), regulated = flag(records, park, 'Reg'), power = records.number(park, 'Pvent600')
    if (standard === undefined || regulated === undefined || !(standard || positive(power))) return undefined
    return { kind: 'PER_PLACE', powerPerPlaceW: standard ? 'DEFAULT' : power!, regulated }
  }
  const standard = flag(records, park, 'IsParamVentilationDefaut')
  if (standard === undefined) return undefined
  if (standard) return { kind: 'TWO_SPEEDS', speeds: 'DEFAULT' }
  const [lowFlow, lowPower, highFlow, highPower] = ['Dvent1', 'Pvent1', 'Dvent2', 'Pvent2'].map(name => records.number(park, name))
  if (!positive(lowFlow) || !positive(lowPower) || !positive(highFlow) || !positive(highPower) || highFlow < lowFlow || highPower < lowPower) return undefined
  return { kind: 'TWO_SPEEDS', speeds: { low: { flowM3PerHour: lowFlow, powerW: lowPower }, high: { flowM3PerHour: highFlow, powerW: highPower } } }
}

function carParkOf(records: Records, park: XmlNode, index: number): CarPark | undefined {
  const exterior = flag(records, park, 'Type_Parking'), use = uses[records.number(park, 'Type_Usage') ?? -1]
  const places = records.number(park, 'Npl'), levels = records.number(park, 'Net'), lighting = lightingOf(records, park)
  if (exterior === undefined || !use || !positive(places) || !positive(levels) || !lighting) return undefined
  // An open car park has no fans, whatever the file says (Eq. 2333).
  const ventilation = exterior ? 'NONE' : ventilationOf(records, park, use)
  return ventilation && { id: 'car-park-' + (index + 1), position: exterior ? 'EXTERIOR' : 'INTERIOR', use, places, levels, lighting, ventilation }
}

/** The car parks of the project, NONE without any, or what is missing from the file. */
export function carParksOf(records: Records): CarParkInstallation | 'NONE' | 'CAR_PARK_VALUES' | 'PROJECT_AREAS' {
  const written = records.child(records.input, 'Parking_Collection')?.children ?? []
  if (!written.length) return 'NONE'
  const parks = written.map((park, index) => park.name === 'Parking' ? carParkOf(records, park, index) : undefined)
  if (!parks.every(park => park !== undefined)) return 'CAR_PARK_VALUES'
  const projectReferenceAreaM2 = projectArea(records)
  return projectReferenceAreaM2 === undefined ? 'PROJECT_AREAS' : { projectReferenceAreaM2, parks }
}

/** The whole day is the one entry which every reading of the hours gives the same meaning. */
const detectedForPartOfTheDay = ({ lighting: { presenceDetection: hours } }: CarPark) =>
  hours !== 'NONE' && [hours.weekdays, hours.weekend].some(ranges => !ranges.some(([start, end]) => start === 0 && end === 24))
export const isVentilated = ({ parks }: CarParkInstallation) => parks.some(park => park.ventilation !== 'NONE')

/** What the report on an import says about them. */
export const carParkNotes = {
  CAR_PARK_DETECTION: 'Hours of presence detection in a car park. They are assumed to be pairs of a first and a last hour, as the text writes such hours (Annexe III p. 1331, AMB-091). The file does not say so, and results printed in such files look like those of detection at every hour. The light of the car park, and so Cep, can be higher here.',
  CAR_PARK_CLOSED: 'The light of a car park of offices or shops while it is closed. The file has a code for it, and 1 is read as light that goes off. Annexe III Tableau 322 has the codes the other way round, but the results printed in two studies fit only this reading (AMB-091).',
  CAR_PARK_VENTILATION: 'A ventilated car park. Its fans follow Annexe III §10.3 as printed, but no real study with one has been set beside the result.'
} as const

/** What is assumed about them, as codes of the report. The car park of homes never closes. */
export function assumedOfCarParks(found: CarParkInstallation): readonly (keyof typeof carParkNotes)[] {
  return [...(found.parks.some(detectedForPartOfTheDay) ? ['CAR_PARK_DETECTION' as const] : []),
    ...(found.parks.some(({ use }) => use !== 'DWELLINGS') ? ['CAR_PARK_CLOSED' as const] : []),
    ...(isVentilated(found) ? ['CAR_PARK_VENTILATION' as const] : [])]
}
