import { simulateBeside, version, type SimulationOptions } from './simulate.js'
import { declaration, planOf, type Study } from './study.js'
import { HouseInputError } from './input.js'
import type { StudyDeclaration } from './house.js'
import type { Indicator, Measure, Report } from './report.js'
import type { SharedGenerationSeason } from './method/simulation/thc-hourly-controls.js'

/** A result of the building. How it comes about is in the reports of the zones. */
export type BuildingMeasure<Unit extends string> = Exclude<Measure<unknown, Unit>, { status: 'computed' }> | { readonly status: 'computed', readonly value: number, readonly unit: Unit }

/** A building of flats in two zones (AMB-206). DH has no value for the building: each zone has its own. */
export interface ZonesReport extends Pick<Report, 'version' | 'climate'> {
  /** The living area of the building in m², and its number of flats. */
  readonly areaM2: number
  readonly flats: number
  /** The whole report of each zone, in the order in which they were given. */
  readonly zones: readonly Report[]
  readonly bbio?: BuildingMeasure<'points'>
  readonly finalEnergy?: BuildingMeasure<'kWh/year'>
  readonly cep?: BuildingMeasure<'kWhep/m²/year'>
  readonly cepNr?: BuildingMeasure<'kWhep/m²/year'>
  /** Only with electric heaters of one generation that is always connected: the days on which each zone alone is in its heating season, and those on which one of them is. */
  readonly sharedHeatingDays?: { readonly zones: readonly number[], readonly together: number }
}

function check(condition: unknown, path: string, message: string): asserts condition {
  if (!condition) throw new HouseInputError([{ code: 'INVALID_DECLARATION', path, message }])
}

/** Every generation of an installation, with the kind of the component that has it. */
function generationsOf({ installation }: StudyDeclaration): ReadonlyMap<string, string> {
  const found = new Map<string, string>()
  const visit = (value: unknown, kind: string) => {
    if (value === null || typeof value !== 'object') return
    for (const [key, item] of Object.entries(value)) {
      if (key === 'generationId' && typeof item === 'string') found.set(item, kind)
      else visit(item, kind)
    }
  }
  for (const component of installation.components) visit(component, component.kind)
  return found
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const crossed = ({ building }: StudyDeclaration) => building.zones[0]!.infiltrationGeometry?.winterTraversant === true
const usesOf = ({ installation }: StudyDeclaration) => (installation.house as { thc?: { installedUses?: { lifts?: unknown, carParks?: unknown }, seasonalNetworkConnections?: { connection?: string } } }).thc

/** Whether both zones have the same heating season (Annexe III §8.4), after checking what they share. */
function seasonIsShared([first, second]: readonly [StudyDeclaration, StudyDeclaration]): boolean {
  const own = generationsOf(first), shared = [...generationsOf(second)].filter(([id]) => own.has(id)), [one, other] = [first, second].map(usesOf)
  check(shared.every(([id, kind]) => kind === 'DIRECT_JOULE_HEATING' && own.get(id) === kind), 'zones[1].installation.components',
    'Two zones can share electric heaters only. The hours of a tank, a boiler or a heat pump depend on the needs of both together, and each zone is calculated by itself (AMB-206).')
  if (!one || !other) return false
  const connections = [one, other].map(uses => uses.seasonalNetworkConnections?.connection)
  check(!shared.length || connections[0] === connections[1], 'zones[1].installation.house.thc.seasonalNetworkConnections', 'A generation that serves both zones has one connection to its networks.')
  check(same(one.installedUses?.carParks, other.installedUses?.carParks), 'zones[1].installation.house.thc.installedUses.carParks', 'Both zones name the same car parks. Each carries its part by floor area.')
  const [lifts, others] = [one, other].map(uses => uses.installedUses?.lifts)
  check(!lifts || !others || same(lifts, others), 'zones[1].installation.house.thc.installedUses.lifts', 'Both zones name all lifts of the building. Each carries its part.')
  return shared.length > 0 && connections[0] === 'PERMANENT'
}

/** The two zones of one building of flats, each declared as the only zone of its study. */
function declarationsOf(studies: readonly Study[]): readonly [StudyDeclaration, StudyDeclaration] {
  check(Array.isArray(studies) && studies.length === 2, 'zones', 'Give the study of each of the two zones.')
  studies.forEach((study, i) => check(planOf(study).kind === 'house', `zones[${i}]`, 'Each zone needs its installed equipment.'))
  const [first, second] = studies.map(declaration) as [StudyDeclaration, StudyDeclaration], both = [first, second]
  both.forEach(({ building, installation }, i) => {
    check(building.zones[0]!.usage === 2 && building.zones[0]!.dwellingInfo, `zones[${i}].building.zones[0].usage`, 'Only a building of flats has two zones here (Annexe III p. 143).')
    check(!building.solarizedBuffers?.length, `zones[${i}].building.solarizedBuffers`, 'A sunlit space can touch both zones. It is not calculated with two.')
    check(!('LOCAL_PRODUCTION' in installation.services), `zones[${i}].installation.services.LOCAL_PRODUCTION`, 'The electricity of the building is set against the use of both zones in each hour (Annexe III Eqs. 2530 to 2536). It is not calculated with two.')
  })
  check(first.building.id === second.building.id && same(first.building.location, second.building.location) && studies[0]!.climate === studies[1]!.climate,
    'zones[1].building', 'Both zones belong to one building, with one place and one climate.')
  check(first.building.zones[0]!.id !== second.building.zones[0]!.id, 'zones[1].building.zones[0].id', 'Give each zone its own id.')
  check(crossed(first) !== crossed(second), 'zones[1].building.zones[0].infiltrationGeometry.winterTraversant',
    'Flats are in two zones only when air can cross those of one and not those of the other in winter. Otherwise they are one zone, and share its air (Annexe III pp. 69 and 143).')
  check(same([first.permitDepositDate, first.cep?.edition], [second.permitDepositDate, second.cep?.edition]), 'zones[1].permitDepositDate', 'Both zones have one permit and one edition of the regulation.')
  return [first, second]
}

const days = Array.from({ length: 365 }, (_, day) => day)

/**
 * The own heating season of each zone, when each is also heated while the other is in season. A zone runs again only when the other
 * changes a day of its year. The days before that day keep, so every round settles at least one more day.
 */
async function ownSeasons(studies: readonly Study[]): Promise<readonly (readonly boolean[])[] | undefined> {
  const own: (readonly boolean[])[] = studies.map(() => []), heated: (readonly boolean[])[] = studies.map(() => [])
  for (let still = true; still;) {
    still = false
    for (const [i, study] of studies.entries()) {
      const others = own[1 - i]!, together = days.map(day => own[i]![day] === true || others[day] === true)
      if (heated[i]!.length && same(together, heated[i])) continue
      const season: SharedGenerationSeason = { others, own: [] }, { finalEnergy } = await simulateBeside(study, { indicators: ['finalEnergy'] }, season)
      // The refusal comes back with the full run.
      if (finalEnergy?.status !== 'computed') return undefined
      own[i] = season.own
      heated[i] = days.map(day => season.own[day] === true || others[day] === true)
      still = true
    }
  }
  return own
}

/** Amounts of the zones over the area of the building (Annexe III Eqs. 2377, 2414 and 2415): the mean of the values per m², by area. */
function together<Unit extends string>(measures: readonly (Measure<unknown, Unit> | undefined)[], parts: readonly number[]): BuildingMeasure<Unit> | undefined {
  const refused = measures.find(item => item !== undefined && item.status !== 'computed')
  if (refused) return refused as Exclude<Measure<unknown, Unit>, { status: 'computed' }>
  let value = 0, unit: Unit | undefined
  for (const [i, item] of measures.entries()) {
    if (item?.status !== 'computed') return undefined
    value += parts[i]! * item.value
    unit = item.unit
  }
  return { status: 'computed', value, unit: unit! }
}

const needsYear = (indicators: readonly Indicator[] | undefined) => indicators === undefined || ['finalEnergy', 'cep', 'cepNr'].some(key => indicators.includes(key as Indicator))

/**
 * Calculate a building of flats in two zones, each with its equipment, from one study for each zone. Nothing in the method lets heat or air
 * pass between them. What the building has only once is shared out: its lifts, its car parks and the season of common electric heaters (AMB-206).
 */
export async function simulateZones(studies: readonly Study[], options: Omit<SimulationOptions, 'onIndicator'> = {}): Promise<ZonesReport> {
  const declarations = declarationsOf(studies), own = seasonIsShared(declarations) && needsYear(options.indicators) ? await ownSeasons(studies) : undefined
  const zones: Report[] = []
  for (const [i, study] of studies.entries()) zones.push(await simulateBeside(study, options, own && { others: own[1 - i]!, own: [] }))
  const areas = declarations.map(({ building }) => building.zones[0]!.groups[0]!.area as number), flats = declarations.map(({ building }) => building.zones[0]!.dwellingInfo!.numberOfDwellings)
  const areaM2 = areas.reduce((sum, area) => sum + area, 0), parts = areas.map(area => area / areaM2)
  // The final energy of a zone of flats is that of its mean flat (AMB-180).
  const whole = { bbio: together(zones.map(zone => zone.bbio), parts), finalEnergy: together(zones.map(zone => zone.finalEnergy), flats),
    cep: together(zones.map(zone => zone.cep), parts), cepNr: together(zones.map(zone => zone.cepNr), parts) }
  return { version, climate: zones[0]!.climate, areaM2, flats: flats.reduce((sum, count) => sum + count, 0), zones,
    ...Object.fromEntries(Object.entries(whole).filter(([, measure]) => measure !== undefined)),
    ...(own ? { sharedHeatingDays: { zones: own.map(season => days.filter(day => season[day]).length), together: days.filter(day => own.some(season => season[day])).length } } : {}) }
}
