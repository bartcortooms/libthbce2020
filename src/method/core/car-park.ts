/** Lighting and ventilation of the car parks of a project (Annexe III §§10.3 and 10.4). */
import { scenarioTime } from './calendar/conventional-calendar.js'

/** Legal hours of the day, from the first included to the last excluded: [6, 22] runs from 6:00 to 22:00. */
export type CarParkHours = readonly [start: number, end: number]
/** Typeusage of Tableau 320. A project has one car park per use (§10.3.3). */
export type CarParkUse = 'DWELLINGS' | 'OFFICES' | 'SHOPS'
export interface CarPark {
  readonly id: string
  /** `Type`: an exterior car park needs light by the hour (Tableau 323) and is never ventilated (Eq. 2333). */
  readonly position: 'INTERIOR' | 'EXTERIOR'
  readonly use: CarParkUse
  /** `Npl`, which may be fractional. */
  readonly places: number
  /** `Net`. */
  readonly levels: number
  readonly lighting: {
    /** `Pecins` in W, or the default of Eqs. 2349 and 2350. */
    readonly installedPowerW: number | 'DEFAULT'
    /** Hours when presence detection controls the light, at most three ranges each. NONE is the default of §10.4.3.2. */
    readonly presenceDetection: 'NONE' | { readonly weekdays: readonly CarParkHours[], readonly weekend: readonly CarParkHours[] }
    /** `Ex`: what the light does while the car park is closed. */
    readonly whenClosed: 'OFF' | 'ON'
  }
  readonly ventilation: 'NONE'
    /** §10.3.3.6, dwellings only. `powerPerPlaceW` is Pvent600. */
    | { readonly kind: 'PER_PLACE', readonly powerPerPlaceW: number | 'DEFAULT', readonly regulated: boolean }
    /** §10.3.3.5, offices and shops only. Flows in m³/h, powers in W. */
    | { readonly kind: 'TWO_SPEEDS', readonly speeds: 'DEFAULT' | { readonly low: CarParkFanSpeed, readonly high: CarParkFanSpeed } }
}
export interface CarParkFanSpeed { readonly flowM3PerHour: number, readonly powerW: number }
export interface CarParkInstallation {
  /** Sum of SREF over every zone of the project, this house included. The car parks are shared by it. */
  readonly projectReferenceAreaM2: number
  readonly parks: readonly CarPark[]
}
/** Average power over an hour, so also the energy in Wh. */
export interface CarParkHour { readonly lightingWh: number, readonly ventilationWh: number }

export class CarParkDeclarationError extends Error {
  override readonly name = 'CarParkDeclarationError'
  constructor(readonly inputPath: string, message: string) { super(message) }
}

/** Tableau 323, Fhext by the legal hour which ends the step, 1 to 24. */
const exteriorNeed = [1, 1, 1, 1, 1, 1, 0.79, 0.48, 0.15, 0, 0, 0, 0, 0, 0, 0, 0.03, 0.2, 0.36, 0.5, 0.65, 0.84, 1, 1] as const
/** Tableau 321, Rmvtpl by the legal hour which ends the step, 1 to 24. See AMB-092 for hour 8. */
const movements: Readonly<Record<CarParkUse, readonly number[]>> = {
  OFFICES: [0, 0, 0, 0, 0, 0, 0, 0, 0.308, 0.308, 0.308, 0.154, 0, 0.154, 0.154, 0, 0.308, 0.308, 0, 0, 0, 0, 0, 0],
  DWELLINGS: [0, 0, 0, 0, 0, 0, 0, 0.19, 0.19, 0.19, 0.095, 0.095, 0.095, 0.095, 0.095, 0.095, 0.19, 0.19, 0.19, 0.095, 0.095, 0.095, 0, 0],
  SHOPS: [0, 0, 0, 0, 0, 0, 0, 0.278, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.278, 0.278, 0, 0]
}
/** TauDet, Eq. 2348. */
const detectionRate = 0.2
/** Tableau 320: Rutil, ProdCOveh (m³ of CO per hour), CCOlim, Effvent, Dfix (h), Vmoy (m/h), Rl and Spl (m²). */
const occupied = 1, emission = 0.35, limit = 5e-5, efficiency = 0.5, idling = 0.01, speed = 10000, elongation = 2, placeArea = 12
const saturday = 5, sunday = 6

function requireValue(valid: boolean, path: string, message: string): asserts valid {
  if (!valid) throw new CarParkDeclarationError(path, message)
}
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0
const within = (hour: number, [start, end]: CarParkHours) => hour >= start && hour < end

/** Ouv(h), §10.4.3: dwellings always, offices 9:00 to 19:00 on weekdays, shops 7:00 to 22:00 except on Sunday. */
function isOpen(use: CarParkUse, day: number, hour: number) {
  if (use === 'DWELLINGS') return true
  return use === 'OFFICES' ? day < saturday && within(hour, [9, 19]) : day !== sunday && within(hour, [7, 22])
}

function lightingOf({ position, use, places, lighting }: CarPark, day: number, hour: number) {
  const { installedPowerW, presenceDetection, whenClosed } = lighting
  const installed = installedPowerW === 'DEFAULT' ? places * (position === 'INTERIOR' ? 75 : 8) : installedPowerW
  // Eq. 2353: a light left on while the car park is closed runs at full power, also in daylight.
  if (!isOpen(use, day, hour)) return whenClosed === 'ON' ? installed : 0
  const ranges = presenceDetection === 'NONE' ? [] : day < saturday ? presenceDetection.weekdays : presenceDetection.weekend
  const need = position === 'INTERIOR' ? 1 : exteriorNeed[hour]!
  return installed * need * (ranges.some(range => within(hour, range)) ? detectionRate : 1)
}

/** Dreq, Eqs. 2327 to 2337: the flow in m³/h which keeps carbon monoxide under its limit. */
function requiredFlow({ use, places, levels }: CarPark, hour: number) {
  const width = Math.sqrt(placeArea * places / levels / elongation), perimeter = 2 * elongation * width + 2 * width
  const engineHours = idling + perimeter * (levels / 4 + 1 / 4) / speed
  return emission * places * occupied * movements[use][hour]! * engineHours / (limit * efficiency)
}

function ventilationOf(park: CarPark, hour: number) {
  const { ventilation, use, places } = park
  if (park.position === 'EXTERIOR' || ventilation === 'NONE') return 0
  if (ventilation.kind === 'PER_PLACE') {
    const power = ventilation.powerPerPlaceW === 'DEFAULT' ? 40 : ventilation.powerPerPlaceW
    return power * places * occupied * (ventilation.regulated ? movements[use][hour]! : 1)
  }
  const { low, high } = ventilation.speeds === 'DEFAULT'
    ? { low: { flowM3PerHour: 450 * places, powerW: 5 * places }, high: { flowM3PerHour: 900 * places, powerW: 40 * places } } : ventilation.speeds
  const flow = requiredFlow(park, hour), chosen = low.flowM3PerHour > flow ? low : high
  return flow * chosen.powerW / chosen.flowM3PerHour
}

/** What all car parks use in one hour of the UTC year, before it is shared. */
export function carParksHour(parks: readonly CarPark[], iteration: number): CarParkHour {
  const { dayOfWeek, hourOfDay } = scenarioTime(iteration)
  return {
    lightingWh: parks.reduce((sum, park) => sum + lightingOf(park, dayOfWeek, hourOfDay), 0),
    ventilationWh: parks.reduce((sum, park) => sum + ventilationOf(park, hourOfDay), 0)
  }
}

function checkLighting({ lighting }: CarPark, path: string) {
  requireValue(lighting?.installedPowerW === 'DEFAULT' || positive(lighting?.installedPowerW), path + '.installedPowerW', 'Give the installed lighting power in W, or DEFAULT.')
  requireValue(lighting.whenClosed === 'OFF' || lighting.whenClosed === 'ON', path + '.whenClosed', 'Say whether the light stays ON or goes OFF while the car park is closed.')
  const { presenceDetection } = lighting
  if (presenceDetection === 'NONE') return
  for (const days of ['weekdays', 'weekend'] as const) {
    const ranges: unknown = presenceDetection?.[days]
    requireValue(Array.isArray(ranges) && ranges.length <= 3 && ranges.every(range => Array.isArray(range) && range.length === 2 &&
      range.every(hour => Number.isInteger(hour) && hour >= 0 && hour <= 24) && range[0] <= range[1]),
    `${path}.presenceDetection.${days}`, 'Give at most three ranges of whole legal hours between 0 and 24, or NONE.')
  }
}

function checkVentilation({ ventilation, use }: CarPark, path: string) {
  if (ventilation === 'NONE') return
  requireValue(ventilation?.kind === (use === 'DWELLINGS' ? 'PER_PLACE' : 'TWO_SPEEDS'), path + '.kind',
    'The car park of dwellings is ventilated PER_PLACE, and the one of offices or shops in TWO_SPEEDS (§§10.3.3.5 and 10.3.3.6).')
  if (ventilation.kind === 'PER_PLACE') {
    requireValue(typeof ventilation.regulated === 'boolean' && (ventilation.powerPerPlaceW === 'DEFAULT' || positive(ventilation.powerPerPlaceW)), path,
      'Give the fan power per place in W, or DEFAULT, and whether the ventilation is regulated.')
    return
  }
  const { speeds } = ventilation
  requireValue(speeds === 'DEFAULT' || ([speeds?.low, speeds?.high].every(item => positive(item?.flowM3PerHour) && positive(item?.powerW)) &&
    speeds.high.flowM3PerHour >= speeds.low.flowM3PerHour && speeds.high.powerW >= speeds.low.powerW), path + '.speeds',
  'Give the flow and the power of a low and a high speed, or DEFAULT.')
}

/** Our hypothesis CAR_PARK_DETECTED_ALL_DAY: any hour of detection stands for all of them. */
function detectedAllDay(park: CarPark): CarPark {
  const { presenceDetection } = park.lighting, day: readonly CarParkHours[] = [[0, 24]]
  if (presenceDetection === 'NONE' || ![...presenceDetection.weekdays, ...presenceDetection.weekend].some(([start, end]) => start < end)) return park
  return { ...park, lighting: { ...park.lighting, presenceDetection: { weekdays: day, weekend: day } } }
}

/** The part of the car parks which goes to a house, hour by hour, in proportion to SREF (§§10.3.3.8 and 10.4.3). */
export function prepareCarParks({ projectReferenceAreaM2, parks }: CarParkInstallation, houseReferenceAreaM2: number, allDay = false) {
  requireValue(positive(projectReferenceAreaM2) && projectReferenceAreaM2 >= houseReferenceAreaM2 * (1 - 1e-9), '.projectReferenceAreaM2',
    'The reference area of the project includes the one of the house.')
  requireValue(Array.isArray(parks) && parks.length > 0, '.parks', 'Describe at least one car park.')
  parks.forEach((park: CarPark, index) => {
    const path = `.parks[${index}]`
    requireValue(park?.position === 'INTERIOR' || park?.position === 'EXTERIOR', path + '.position', 'A car park is INTERIOR or EXTERIOR.')
    requireValue(Object.hasOwn(movements, park.use), path + '.use', 'A car park serves DWELLINGS, OFFICES or SHOPS.')
    requireValue(positive(park.places) && positive(park.levels), path, 'Give the number of places and of levels.')
    checkLighting(park, path + '.lighting')
    checkVentilation(park, path + '.ventilation')
  })
  const calculated = allDay ? parks.map(detectedAllDay) : parks, share = houseReferenceAreaM2 / projectReferenceAreaM2
  return { share, hour(iteration: number): CarParkHour {
    const { lightingWh, ventilationWh } = carParksHour(calculated, iteration)
    return { lightingWh: lightingWh * share, ventilationWh: ventilationWh * share }
  } }
}
