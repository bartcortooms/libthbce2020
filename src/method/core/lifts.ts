/** Lifts of a building (Annexe III §10.1). See AMB-202 for the constants, AMB-203 for the equations, AMB-421 for offices and AMB-652 for a lift of several uses. */
import { UsageType } from './building/types.js'
import { HOURS_PER_YEAR, scenarioTime } from './calendar/conventional-calendar.js'
import { movementOfOccupants } from './common-parts-light.js'
import type { AnnexEdition } from './regulatory/annex-edition.js'
import { OccupancyCalculator } from './internal-gains/occupancy-calculator.js'
import { useScenario, type UseWithSummer } from './internal-gains/use-scenarios.js'

/** TechMac of the table on p. 1296: traction with a gear, traction without one, hydraulic, other. */
export type LiftKind = 'GEARED' | 'GEARLESS' | 'HYDRAULIC' | 'OTHER'
/** A fall of the standby power after a time. For the first the time runs from the closing of the doors, for the second from the first. */
export interface LiftStandbyStep { readonly dropW: number, readonly afterS: number }
export interface Lift {
  readonly id: string
  readonly kind: LiftKind
  /** The zones that it serves, by their `id`. */
  readonly zones: readonly string[]
  /** `Q` in kg, as in EN 81-1. */
  readonly loadKg: number
  /** `V` in m/s. */
  readonly speedMPerS: number
  /** `H`: the height in m between the lowest and the highest stop, basements included. */
  readonly travelM: number
  /** `netage`: the floors served without the lowest stop, so 4 for a ground floor and four floors above it. */
  readonly floors: number
  /** `Cp`: the share of the full load that the counterweight balances. A hydraulic lift has DEFAULT. */
  readonly balance: number | 'DEFAULT'
  /** `Pti` with `dP1`, `T1`, `dP2` and `T2`: the measured power of the waiting lift and how it falls. */
  readonly standby: 'DEFAULT' | { readonly powerW: number, readonly first?: LiftStandbyStep, readonly second?: LiftStandbyStep }
}
/** A zone of flats with a lift. The two fields of the homes are those of the `dwellingInfo` of the zone. */
export interface LiftZone { readonly id: string, readonly numberOfDwellings: number, readonly averageDwellingArea: number }
/** A zone of another use on a lift that flats or a third use take too: its use in Annexe III Tableau 4, and its useful area in m². */
export interface LiftZoneOfRooms { readonly id: string, readonly usage: UseWithSummer, readonly areaM2: number }
export interface LiftInstallation {
  /** Every zone of the building that a lift serves, this one included. The lifts are shared by them. */
  readonly zones: readonly (LiftZone | LiftZoneOfRooms)[]
  /** Every lift that serves one of these zones. */
  readonly lifts: readonly Lift[]
}
/** Average power over an hour, so also the energy in Wh. */
export interface LiftHour { readonly liftsWh: number }

export class LiftDeclarationError extends Error {
  override readonly name = 'LiftDeclarationError'
  constructor(readonly inputPath: string, message: string) { super(message) }
}

/** The list on p. 1300: g, Eporte (J), deco, Mpass (kg), Pveilleporte (W), Cf (m/s²), Cor_Ch and Cor_Emobcab. */
const gravity = 9.81, doors = 1188, emptyCabin = 1.2, person = 75, waitingDoors = 13, friction = 0.45, meanTrip = 1.1, motorFactor = 0.9
/** Table 316, p. 1303, in W: controls, display on one floor, buttons and display in the cabin, alarm. The other two are 0. */
const controls = 75, display = 2, cabin = 5, alarm = 10
/** Tables 311, 313 and 314, p. 1302. A hydraulic lift has no counterweight: −1.2 makes its mass 0. */
const machines: Readonly<Record<LiftKind, { readonly efficiency: number, readonly inertia: number, readonly balance: number }>> = {
  GEARED: { efficiency: 0.6, inertia: 6, balance: 0.5 },
  GEARLESS: { efficiency: 0.8, inertia: 0, balance: 0.5 },
  HYDRAULIC: { efficiency: 0.29, inertia: 0, balance: -1.2 },
  OTHER: { efficiency: 0.6, inertia: 6, balance: 0.5 }
}
/** Table 317, p. 1303: share of the trips in each direction by load. None is full. Their mean load is 0.2 (Eq. 2284). */
const loads = [[0, 0.5], [0.25, 0.3], [0.5, 0.1], [0.75, 0.1]] as const, meanLoad = 0.2
const fastest = 2.5, lightest = 75, fewestFloors = 2
const daysInYear = 365, secondsInHour = 3600, hoursInYear = 24 * daysInYear
/** Eq. 2294: the nights of homes. */
export const HOME_LIFT_NIGHT_S = 8 * daysInYear * secondsInHour
/** Eq. 2295: 12 hours of every day, 48 of every weekend and 24 of nine other days count as night where nobody lives. The three add up as printed. Every lift of one zone stands still through the whole of them, also beside others (AMB-421). */
export const OFFICE_LIFT_NIGHT_S = (12 * daysInYear + 52 * 48 + 9 * 24) * secondsInHour
/** Table 310, pp. 1300 and 1301: trips that one person makes in a year, by the use of the zone. */
export const TRIPS_OF_USE = { [UsageType.COLLECTIVE_HOUSING]: 1582.4, [UsageType.OFFICE]: 1731.9, [UsageType.PRIMARY_EDUCATION]: 804, [UsageType.SECONDARY_EDUCATION_DAY]: 1206, [UsageType.HIGHER_EDUCATION]: 1608,
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: 402, [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: 1206, [UsageType.SPORTS_FACILITY]: 2680,
  [UsageType.RESTAURANT_ALL_DAY]: 2190, [UsageType.RESTAURANT_ONE_MEAL]: 510, [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: 1460, [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: 1248, [UsageType.PRIVATE_SPORTS_FACILITY]: 2680, [UsageType.SHOP]: 4158, [UsageType.LIBRARY]: 1608, [UsageType.DAY_NURSERY]: 924, [UsageType.CHANGING_ROOMS]: 402,
  [UsageType.HOTEL_DAY]: 2920, [UsageType.LARGE_HOTEL_DAY]: 2920, [UsageType.HEALTH_DAY]: 2920, [UsageType.AIRPORT]: 7665,
  [UsageType.INDUSTRY_THREE_SHIFTS]: 2190, [UsageType.INDUSTRY_DAY]: 1040,
  [UsageType.HOTEL_NIGHT]: 2920, [UsageType.LARGE_HOTEL_NIGHT]: 2920, [UsageType.CARE_HOME]: 2190, [UsageType.HEALTH_NIGHT]: 4380 } as const
/** The same in the editions before that of 19 March 2026 (AMB-491). The others came with the new one. */
const TRIPS_BEFORE_2026: Partial<Record<UsageType, number>> = { [UsageType.COLLECTIVE_HOUSING]: 1600, [UsageType.OFFICE]: 1700, [UsageType.PRIMARY_EDUCATION]: 800, [UsageType.SECONDARY_EDUCATION_DAY]: 1200 }
export const tripsOf = (usage: keyof typeof TRIPS_OF_USE, edition?: AnnexEdition): number => (edition === 'BEFORE_MAY_2026' ? TRIPS_BEFORE_2026[usage] : undefined) ?? TRIPS_OF_USE[usage]
export const TRIPS_IN_OFFICES = TRIPS_OF_USE[UsageType.OFFICE]

/** Our hypothesis LIFT_TRIPS (AMB-641), for a comparison with official results: how far a lift moves, and how often in flats. */
export type LiftTrips = 'OWN_HYPOTHESIS:LIFT_TRIPS'
/** Ch of Eq. 2286: the height of a mean trip as a share of the whole. With our hypothesis it is that of trips between the lowest stop and any of the floors above it, each as often. */
export const meanTripShare = (floors: number, rule?: LiftTrips) => (floors + 1) / (rule === undefined ? floors + 2 : 2 * floors) * meanTrip

/** Table 312, p. 1302. */
const accelerationOf = (speed: number) => speed <= 1 ? 0.5 : speed <= 2 ? 0.8 : 1.2
/** Table 315, p. 1303: the light of the cabin in W. */
const lightOf = (load: number) => load <= 630 ? 140 : load <= 1275 ? 210 : 280

/** Eqs. 2299 to 2301 in J: a mean trip up and one down. The motor pays for each part of a trip that needs work, and gets nothing back. */
function roundTrip({ kind, loadKg, speedMPerS, travelM, balance }: Lift, tripShare: number) {
  const { efficiency, inertia, balance: usual } = machines[kind], acceleration = accelerationOf(speedMPerS)
  const empty = emptyCabin * loadKg, counterweight = empty + (balance === 'DEFAULT' ? usual : balance) * loadKg, turning = inertia * (counterweight + empty)
  // AMB-203: V²/2a to speed up and the same to brake.
  const ramp = speedMPerS ** 2 / (2 * acceleration), steady = tripShare * travelM - 2 * ramp
  const work = (load: number, direction: 1 | -1) => {
    const full = empty + load * loadKg, moving = counterweight + full
    // For each metre: friction, and the weight which is not balanced (AMB-203). A heavy counterweight resists on the way down.
    const perMetre = moving * friction + direction * (counterweight - full) * gravity, motion = (moving + turning) * speedMPerS ** 2 / 2
    return Math.max(0, perMetre * ramp + motion) + Math.max(0, perMetre * steady) + Math.max(0, perMetre * ramp - motion)
  }
  return loads.reduce((sum, [load, share]) => sum + share * (work(load, 1) + work(load, -1)), 0) / efficiency
}

/** The rules of p. 1304 and Eqs. 2274 to 2278. A step which is not known never comes. */
function standbyOf({ standby, floors, loadKg }: Lift) {
  if (standby === 'DEFAULT') return { powerW: controls + (floors + 1) * display + waitingDoors + cabin + lightOf(loadKg) + alarm, steps: [] }
  const { powerW, first, second } = standby
  return { powerW, steps: [...(first ? [first] : []), ...(first && second ? [{ dropW: second.dropW, afterS: first.afterS + second.afterS }] : [])] }
}

/** The electricity of one lift in a year, in motion and standing still, in Wh, for this number of trips of one person (Eqs. 2283 to 2303). `nightsS` is Timmob,n of Eq. 2296. */
export function liftYear(lift: Lift, personTrips: number, nightsS = HOME_LIFT_NIGHT_S, rule?: LiftTrips) {
  const { loadKg, speedMPerS, travelM, floors } = lift, { powerW, steps } = standbyOf(lift)
  const starts = personTrips * person / (loadKg * meanLoad), tripShare = meanTripShare(floors, rule)
  const movingS = (tripShare * travelM / speedMPerS + speedMPerS / accelerationOf(speedMPerS)) * starts, stillS = hoursInYear * secondsInHour - movingS
  // AMB-203: a night is not longer than the whole standstill.
  const night = Math.min(stillS, nightsS), day = stillS - night
  // AMB-203: before a step the power is still there, at every stop by day and once a night.
  const saved = steps.reduce((sum, { dropW, afterS }) => sum + dropW * (Math.max(0, day - afterS * starts) + Math.max(0, night - afterS * daysInYear)), 0)
  return { starts, movingHoursPerDay: movingS / (daysInYear * secondsInHour),
    movingWh: (roundTrip(lift, tripShare) * motorFactor * starts / 2 + doors * starts + powerW * movingS) / secondsInHour,
    stillWh: (powerW * stillS - saved) / secondsInHour }
}

function requireValue(valid: boolean, path: string, message: string): asserts valid {
  if (!valid) throw new LiftDeclarationError(path, message)
}
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0
const notNegative = (value: unknown): value is number => value === 0 || positive(value)

function checkStandby({ standby }: Lift, path: string) {
  if (standby === 'DEFAULT') return
  const { first, second } = standby ?? {}
  requireValue(notNegative(standby?.powerW), path + '.powerW', 'Give the power of the waiting lift in W, or DEFAULT for the whole standby.')
  requireValue(second === undefined || first !== undefined, path + '.second', 'The second step of the standby needs the first.')
  const steps = [first, second].filter(step => step !== undefined)
  requireValue(steps.every(step => notNegative(step?.dropW) && notNegative(step.afterS)), path, 'Give the fall of each step in W and its time in s.')
  requireValue(steps.reduce((sum, { dropW }) => sum + dropW, 0) <= standby.powerW * (1 + 1e-9), path, 'The power of the waiting lift cannot fall below zero.')
}

function checkLift(lift: Lift, zones: ReadonlySet<string>, path: string) {
  requireValue(Object.hasOwn(machines, lift?.kind), path + '.kind', 'A lift is GEARED, GEARLESS, HYDRAULIC or OTHER.')
  requireValue(Array.isArray(lift.zones) && lift.zones.length > 0 && new Set(lift.zones).size === lift.zones.length && lift.zones.every(id => zones.has(id)),
    path + '.zones', 'Name each zone that the lift serves once, by its id.')
  requireValue(positive(lift.loadKg) && lift.loadKg >= lightest, path + '.loadKg', 'Give a load of at least 75 kg (Table 309).')
  requireValue(positive(lift.speedMPerS) && lift.speedMPerS <= fastest, path + '.speedMPerS', 'Give a speed up to 2.5 m/s (Table 312).')
  requireValue(positive(lift.travelM), path + '.travelM', 'Give the height between the lowest and the highest stop in m.')
  requireValue(Number.isInteger(lift.floors) && lift.floors >= fewestFloors, path + '.floors',
    'Give the number of floors above the lowest stop. The method starts at 2 (Table 309, AMB-203).')
  requireValue(lift.balance === 'DEFAULT' || (lift.kind !== 'HYDRAULIC' && typeof lift.balance === 'number' && lift.balance >= -1.2 && lift.balance <= 0.5),
    path + '.balance', 'Give the balance between -1.2 and 0.5, or DEFAULT. A hydraulic lift has DEFAULT (Table 314).')
  checkStandby(lift, path + '.standby')
}

/** Eqs. 2305 to 2308: what does not follow the people, Wh in every hour, and what does, Wh in a year. The hours of standstill are those of the clock less those in motion (Eq. 2307). */
function byHour({ movingWh, stillWh, movingHoursPerDay }: ReturnType<typeof liftYear>) {
  const stillHours = hoursInYear - daysInYear * movingHoursPerDay
  return { movingWh: movingWh - stillWh * daysInYear * movingHoursPerDay / stillHours, stillWh: stillWh / stillHours }
}

/** The lifts of one zone of offices or teaching, hour by hour (AMB-421). `people` are the most at one moment (Eq. 2280), `movementAt` is Uk, and `trips` those of one person in a year. The lifts serve no other zone. */
export function prepareOfficeLifts(lifts: readonly Lift[], people: number, movementAt: (iteration: number) => number, trips: number = TRIPS_IN_OFFICES, rule?: LiftTrips) {
  requireValue(Array.isArray(lifts) && lifts.length > 0, '.lifts', 'Describe at least one lift.')
  const [zone] = lifts[0]!.zones ?? []
  lifts.forEach((lift, index) => { checkLift(lift, new Set(zone === undefined ? [] : [zone]), `.lifts[${index}]`) })
  const load = lifts.reduce((sum, { loadKg }) => sum + loadKg, 0), ofYear = Array.from({ length: hoursInYear }, (_, i) => movementAt(i)).reduce((sum, value) => sum + value, 0)
  let movingWh = 0, stillWh = 0
  for (const lift of lifts) {
    const part = lift.loadKg / load, year = liftYear(lift, part * trips * people, OFFICE_LIFT_NIGHT_S, rule)
    requireValue(year.movingHoursPerDay < 24, '.lifts', 'The people of this building need more trips than the lifts can make in a year.')
    const hours = byHour(year)
    movingWh += hours.movingWh
    stillWh += hours.stillWh
  }
  return { hour: (iteration: number): LiftHour => ({ liftsWh: stillWh + movingWh * movementAt(iteration) / ofYear }) }
}

/** The year of a lift that serves these zones: `part` of the trips of each falls to it (Eq. 2282). Its night is the mean of theirs, with these parts as weights (Eq. 2296, AMB-652). */
export function yearOfZones(lift: Lift, zones: readonly { readonly part: number, readonly trips: number, readonly nightsS: number }[], rule?: LiftTrips) {
  const sum = (of: (zone: typeof zones[number]) => number) => zones.reduce((total, zone) => total + of(zone), 0)
  return liftYear(lift, sum(({ part, trips }) => part * trips), sum(({ part, nightsS }) => part * nightsS) / sum(({ part }) => part), rule)
}

const mostPeople = new Map<UseWithSummer, number>()
/** Eq. 2280: the most people at one moment of the year, for each m² of useful area of another use than homes. */
export function mostPeoplePerM2(usage: UseWithSummer): number {
  const known = mostPeople.get(usage)
  if (known !== undefined) return known
  const { people } = useScenario(usage)
  let most = 0
  for (let iteration = 0; iteration < HOURS_PER_YEAR; iteration++) {
    const { dayOfYear, hourOfDay } = scenarioTime(iteration)
    most = Math.max(most, people(dayOfYear, hourOfDay))
  }
  mostPeople.set(usage, most)
  return most
}

/** Uk of a use in an hour. */
const movementOf = (usage: UseWithSummer) => (iteration: number): number => {
  const { dayOfYear, hourOfDay } = scenarioTime(iteration)
  return useScenario(usage).movement(dayOfYear, hourOfDay)
}
const movementsOfYear = new Map<UsageType, number>()
/** The sum of Uk over the year, for Eq. 2306. */
function yearOfMovements(usage: UsageType, movementAt: (iteration: number) => number): number {
  const known = movementsOfYear.get(usage) ?? Array.from({ length: hoursInYear }, (_, i) => movementAt(i)).reduce((sum, value) => sum + value, 0)
  movementsOfYear.set(usage, known)
  return known
}

const isOfRooms = (zone: LiftZone | LiftZoneOfRooms): zone is LiftZoneOfRooms => 'usage' in zone
/** The flats of a zone as its lifts describe them. */
export const flatsOnLifts = (lifts: LiftInstallation | undefined, zoneId: string): LiftZone | undefined => {
  const own = lifts?.zones?.find?.(({ id }) => id === zoneId)
  return own && !isOfRooms(own) ? own : undefined
}
/** What a zone asks of its lifts: the trips of all its people in a year, its nights, and when they move about. `parts`: the homes that share what Eq. 2309 gives the zone. */
function askOf(zone: LiftZone | LiftZoneOfRooms, edition: AnnexEdition | undefined, rule: LiftTrips | undefined) {
  if (isOfRooms(zone)) return { usage: zone.usage, trips: tripsOf(zone.usage, edition) * zone.areaM2 * mostPeoplePerM2(zone.usage), nightsS: OFFICE_LIFT_NIGHT_S, movementAt: movementOf(zone.usage), parts: 1 }
  const usage = UsageType.COLLECTIVE_HOUSING, { averageDwellingArea, numberOfDwellings } = zone
  // Eq. 2280: every adult of a flat is at home at night, so the most people at one moment are all of them.
  return { usage, trips: tripsOf(usage, rule === undefined ? edition : undefined) * OccupancyCalculator.calculateNadeq(usage, averageDwellingArea, numberOfDwellings), nightsS: HOME_LIFT_NIGHT_S, movementAt: movementOfOccupants, parts: numberOfDwellings }
}

function checkZones(zones: LiftInstallation['zones']): void {
  requireValue(Array.isArray(zones) && new Set(zones.map((zone: LiftZone) => zone?.id)).size === zones.length, '.zones', 'Describe each zone with a lift once.')
  zones.forEach((zone: LiftZone | LiftZoneOfRooms, index) => {
    requireValue(typeof zone === 'object' && zone !== null, `.zones[${index}]`, 'Describe each zone with a lift.')
    if (isOfRooms(zone)) {
      requireValue(zone.usage in TRIPS_OF_USE && (zone.usage as UsageType) !== UsageType.COLLECTIVE_HOUSING && positive(zone.areaM2), `.zones[${index}]`, 'Give the use of a zone without homes, as in the building, and its useful area in m².')
    } else requireValue(Number.isInteger(zone.numberOfDwellings) && zone.numberOfDwellings > 0 && positive(zone.averageDwellingArea),
      `.zones[${index}]`, 'Give the number of flats and their mean area, as in the dwellingInfo of the zone.')
  })
}

/** The lifts for one home of a zone of flats, or for the whole of a zone of another use, hour by hour (Eqs. 2279 to 2310). `edition` sets the trips, and without it they are those of 2026. */
export function prepareLifts({ zones, lifts }: LiftInstallation, zoneId: string, edition?: AnnexEdition, rule?: LiftTrips) {
  checkZones(zones)
  requireValue(Array.isArray(lifts) && lifts.length > 0, '.lifts', 'Describe at least one lift.')
  const known = new Set(zones.map(({ id }) => id))
  lifts.forEach((lift: Lift, index) => checkLift(lift, known, `.lifts[${index}]`))
  // Qz, Eq. 2279.
  const loadOf = (id: string) => lifts.reduce((sum: number, lift: Lift) => sum + (lift.zones.includes(id) ? lift.loadKg : 0), 0)
  requireValue(zones.every(({ id }) => loadOf(id) > 0), '.zones', 'Leave out the zones without a lift.')
  requireValue(known.has(zoneId), '.zones', `The zone ${zoneId} is one of the zones with a lift.`)
  const asks = new Map(zones.map(zone => [zone.id, askOf(zone, edition, rule)])), { parts } = asks.get(zoneId)!
  const own = (lifts as readonly Lift[]).filter(lift => lift.zones.includes(zoneId)).map(lift => {
    const served = lift.zones.map(id => ({ ...asks.get(id)!, part: lift.loadKg / loadOf(id) })), sum = (of: (zone: typeof served[number]) => number) => served.reduce((total, zone) => total + of(zone), 0)
    const year = yearOfZones(lift, served, rule)
    requireValue(year.movingHoursPerDay < 24, '.lifts', 'The people of these zones need more trips than the lift can make in a year.')
    // Eq. 2309, for one home where there are homes.
    const share = loadOf(zoneId) / lift.zones.reduce((total, id) => total + loadOf(id), 0) / parts, { movingWh, stillWh } = byHour(year)
    return { served, movingWh: share * movingWh, stillWh: share * stillWh, ofYear: sum(({ part, usage, movementAt }) => part * yearOfMovements(usage, movementAt)) }
  })
  // Eqs. 2305 and 2306: the timetables of the zones of a lift count by the same parts.
  return { hour: (iteration: number): LiftHour => ({ liftsWh: own.reduce((total, { served, movingWh, stillWh, ofYear }) =>
    total + stillWh + movingWh * served.reduce((sum, { part, movementAt }) => sum + part * movementAt(iteration), 0) / ofYear, 0) }) }
}
