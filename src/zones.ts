import { simulateBeside, version, type SimulationOptions } from './simulate.js'
import { declaration, planOf, type Study } from './study.js'
import { check, checkPlant, checkSettle, cooledWith, generationsOf, haveOnePlant, isPlantKind, networksOfHomes, same, ZONES, type SettleOption } from './common-plant.js'
import { seasonsTogether, yearsTogether, type BesideOthers } from './years-together.js'
import { spacesBeside, type SpacesBeside } from './shared-spaces.js'
import type { StudyDeclaration } from './house.js'
import type { Indicator, Measure, Report } from './report.js'
import type { SharedGenerationSeason } from './method/simulation/thc-hourly-controls.js'
import { floorTogether, idleSharesOf } from './method/core/thermal-model/zones-on-one-plant.js'
import { runZonesTogether } from './method/simulation/shared-zone-dh.js'
import type { ZoneOnPanels } from './method/simulation/photovoltaic-self-consumption.js'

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
  /** Only with electric heaters or a plant of one generation that is always connected: the days on which each zone alone is in its heating season, and those on which one of them is. */
  readonly sharedHeatingDays?: { readonly zones: readonly number[], readonly together: number }
}

export interface ZonesOptions extends Omit<SimulationOptions, 'onIndicator'>, SettleOption {}

const crossed = ({ building }: StudyDeclaration) => building.zones[0]!.infiltrationGeometry?.winterTraversant === true
const flatsOf = ({ building }: StudyDeclaration) => building.zones[0]!.dwellingInfo!.numberOfDwellings
const areaOf = ({ building }: StudyDeclaration) => building.zones[0]!.groups[0]!.area as number
/** @internal What a study uses beside its rooms and water, for its consumption. */
export const usesOf = ({ installation }: StudyDeclaration) => (installation.house as { thc?: { installedUses?: { lifts?: unknown, carParks?: unknown }, seasonalNetworkConnections?: { connection?: string } } }).thc

/** @internal The solar panels of a study. */
export const panelsIn = ({ installation }: StudyDeclaration) => installation.components.find(component => component.kind === 'BUILDING_PHOTOVOLTAIC')?.installation
/** Checks the solar panels of the building (AMB-224). Those that no service names are refused with their zone. */
function panelsOfBoth(declarations: readonly [StudyDeclaration, StudyDeclaration]): boolean {
  const [one, other] = declarations.map(panelsIn), homes = flatsOf(declarations[0]) + flatsOf(declarations[1]), at = 'installation.services.LOCAL_PRODUCTION'
  if (!one && !other) return false
  check(one && other && same(one, other), `zones[1].${at}`, 'The solar panels serve the whole building, so both zones describe them in the same words.')
  check(one.homes === homes, `zones[0].${at}`, `Both zones together have ${homes} flats. Give this number as homes of the solar panels.`)
  return true
}

interface Shared { readonly season: boolean, readonly plant: boolean, readonly panels: boolean }
/**
 * @internal Whether both zones have one boiler or heat pump, the same panels and the same heating season (Annexe III §8.4), after checking what they share.
 * `more` says that the plant also serves other buildings, so that the caller checks it for all of them.
 */
export function sharedBy([first, second]: readonly [StudyDeclaration, StudyDeclaration], more = false): Shared {
  const own = generationsOf(first), shared = [...generationsOf(second)].filter(([id]) => own.has(id)), [one, other] = [first, second].map(usesOf)
  const plant = haveOnePlant([first, second])
  check(shared.every(([id, kind]) => (kind === 'DIRECT_JOULE_HEATING' || (plant && isPlantKind(kind))) && own.get(id) === kind), 'zones[1].installation.components',
    'Two zones can share electric heaters, or one gas boiler or heat pump on outdoor air that heats the rooms. Other common plants are not calculated yet (AMB-206).')
  if (plant && !more) checkPlant([first, second], flatsOf(first) + flatsOf(second), ZONES)
  const panels = panelsOfBoth([first, second])
  if (!one || !other) return { season: false, plant, panels }
  const connections = [one, other].map(uses => uses.seasonalNetworkConnections?.connection)
  check(!shared.length || connections[0] === connections[1], 'zones[1].installation.house.thc.seasonalNetworkConnections', 'A generation that serves both zones has one connection to its networks.')
  check(same(one.installedUses?.carParks, other.installedUses?.carParks), 'zones[1].installation.house.thc.installedUses.carParks', 'Both zones name the same car parks. Each carries its part by floor area.')
  const [lifts, others] = [one, other].map(uses => uses.installedUses?.lifts)
  check(!lifts || !others || same(lifts, others), 'zones[1].installation.house.thc.installedUses.lifts', 'Both zones name all lifts of the building. Each carries its part.')
  return { season: shared.length > 0 && connections[0] === 'PERMANENT', plant, panels }
}

/** @internal The two zones of one building of flats, each declared as the only zone of its study. */
export function declarationsOf(studies: readonly Study[]): readonly [StudyDeclaration, StudyDeclaration] {
  check(Array.isArray(studies) && studies.length === 2, 'zones', 'Give the study of each of the two zones.')
  studies.forEach((study, i) => check(planOf(study).kind === 'house', `zones[${i}]`, 'Each zone needs its installed equipment.'))
  const [first, second] = studies.map(declaration) as [StudyDeclaration, StudyDeclaration], both = [first, second]
  both.forEach(({ building }, i) => {
    check(building.zones[0]!.usage === 2 && building.zones[0]!.dwellingInfo, `zones[${i}].building.zones[0].usage`, 'Only a building of flats has two zones here (Annexe III p. 143).')
  })
  check(first.building.id === second.building.id && same(first.building.location, second.building.location) && studies[0]!.climate === studies[1]!.climate,
    'zones[1].building', 'Both zones belong to one building, with one place and one climate.')
  check(first.building.zones[0]!.id !== second.building.zones[0]!.id, 'zones[1].building.zones[0].id', 'Give each zone its own id.')
  check(crossed(first) !== crossed(second), 'zones[1].building.zones[0].infiltrationGeometry.winterTraversant',
    'Flats are in two zones only when air can cross those of one and not those of the other in winter. Otherwise they are one zone, and share its air (Annexe III pp. 69 and 143).')
  check(same([first.permitDepositDate, first.cep?.edition], [second.permitDepositDate, second.cep?.edition]), 'zones[1].permitDepositDate', 'Both zones have one permit and one edition of the regulation.')
  return [first, second]
}

const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0)
const days = Array.from({ length: 365 }, (_, day) => day), hours = Array.from({ length: 8760 }, (_, hour) => hour), isIn = (season: readonly boolean[]) => (hour: number) => season[hour] === true

/** @internal The panels of a zone beside the electricity that the other uses in each hour, or nothing (AMB-224). */
export type PanelsOf = (i: number, uses: readonly number[]) => { readonly panels?: ZoneOnPanels }
/** @internal */
export function panelsBeside(declarations: readonly StudyDeclaration[], shared: boolean): PanelsOf {
  const homes = declarations.map(flatsOf), areas = declarations.map(areaOf)
  return (i, other) => shared ? { panels: { homes: homes[i]!, homesTogether: homes[0]! + homes[1]!, areaShare: areas[i]! / (areas[0]! + areas[1]!), other, own: [] } } : {}
}
/** Two zones with their own plants. The panels cover the same share of every use, so each zone needs what the other uses (Eqs. 2519 and 2536). */
async function yearsBeside(studies: readonly Study[], options: SimulationOptions, seasons: readonly (readonly boolean[])[] | undefined, panels: PanelsOf): Promise<Report[]> {
  const uses: (readonly number[])[] = studies.map(() => [])
  const year = async (i: number, asked: SimulationOptions) => {
    const beside = panels(i, uses[1 - i]!)
    const report = await simulateBeside(studies[i]!, asked, { ...(seasons && { season: { others: isIn(seasons[1 - i]!), own: [] } }), ...beside })
    uses[i] = beside.panels?.own ?? []
    return report
  }
  // What a zone uses does not depend on the panels, so one year of the second zone is enough to start with.
  if (panels(1, []).panels && needsYear(options.indicators)) await year(1, { indicators: ['finalEnergy'] })
  return [await year(0, options), await year(1, options)]
}

/**
 * The own heating season of each zone, when each is also heated while the other is in season. A zone runs again only when the other
 * changes an hour of its year. The hours before that one keep, so every round settles at least one more.
 */
async function ownSeasons(studies: readonly Study[], panels: PanelsOf): Promise<readonly (readonly boolean[])[] | undefined> {
  const own: (readonly boolean[])[] = studies.map(() => []), heated: (readonly boolean[])[] = studies.map(() => [])
  for (let still = true; still;) {
    still = false
    for (const [i, study] of studies.entries()) {
      const others = own[1 - i]!, together = hours.map(hour => own[i]![hour] === true || others[hour] === true)
      if (heated[i]!.length && same(together, heated[i])) continue
      const season: SharedGenerationSeason = { others: isIn(others), own: [] }, { finalEnergy } = await simulateBeside(study, { indicators: ['finalEnergy'] }, { season, ...panels(i, []) })
      // The refusal comes back with the full run.
      if (finalEnergy?.status !== 'computed') return undefined
      own[i] = season.own
      heated[i] = hours.map(hour => season.own[hour] === true || others[hour] === true)
      still = true
    }
  }
  return own
}

/** A year of a zone is announced as complete once for each zone, also when both run at once. The first zone then tells for both, in two halves. */
function progressOf(zone: number, onProgress: SimulationOptions['onProgress']): SimulationOptions['onProgress'] {
  const told = new Set<string>()
  return onProgress && (({ mode, completed, total }) => {
    if (mode === 'bbio') return onProgress({ mode, completed, total })
    if (zone !== 0) return
    if (2 * completed < total) return onProgress({ mode, completed: 2 * completed, total })
    if (!told.has(mode)) onProgress({ mode, completed: total, total })
    told.add(mode)
    if (2 * completed > total) onProgress({ mode, completed: 2 * completed - total, total })
  })
}

/** @internal Zones whose years run side by side. */
export interface SideBySide {
  readonly studies: readonly Study[]
  readonly declarations: readonly StudyDeclaration[]
  /** For each zone those that share its heating season. */
  readonly seasons: readonly (readonly number[])[]
  readonly panels: PanelsOf
  /** One plant serves all of them. */
  readonly plant: boolean
  /** The sunlit spaces of each that also touch the other zone of its building (AMB-371). */
  readonly spaces: readonly (SpacesBeside | undefined)[]
  /** The other zone of the building of each, if there is one. */
  readonly partners: readonly (number | undefined)[]
  /** The number of the building of each, where there are several (AMB-256). */
  readonly buildings?: readonly number[]
}
/**
 * @internal Two zones on one boiler or heat pump (AMB-220) or beside one sunlit space (AMB-371), or the zones of several buildings on one plant (AMB-256).
 * Their years run side by side, so that each hour knows what all ask of the plant, and how the rooms around the space are.
 * Under common panels each also needs the electricity of the other zone. What a zone uses does not depend on the panels, so one year before gives that.
 */
export async function yearsSideBySide({ studies, declarations, seasons, panels, plant, spaces, partners, buildings }: SideBySide, options: SimulationOptions) {
  const homes = declarations.map(flatsOf), areas = declarations.map(areaOf), uses: (readonly number[])[] = studies.map(() => []), ids = declarations.map(({ building }) => building.zones[0]!.id)
  const networks = declarations.map((study, i) => networksOfHomes(study, areas[i]!)), homesTogether = total(homes), area = total(areas), usesBeside = (i: number) => partners[i] === undefined ? [] : uses[partners[i]]!
  const inBuilding = (i: number) => {
    const partner = partners[i]
    return buildings === undefined || partner === undefined ? {} : { inBuilding: { homes: homes[i]! + homes[partner]!, areaShare: areas[i]! / (areas[i]! + areas[partner]!), idle: idleSharesOf(networks[i]!, floorTogether([networks[i]!, networks[partner]!])) } }
  }
  const year = async ({ onProgress, ...asked }: SimulationOptions) => {
    const season = seasonsTogether(seasons, cooledWith(declarations, seasons)), besides = studies.map((_, i): BesideOthers =>
      ({ ...season.of(i), ...panels(i, usesBeside(i)), ...(spaces[i] && { spaces: spaces[i] }), ...(plant && { plant: { homes: homes[i]!, homesTogether, areaShare: areas[i]! / area, idle: idleSharesOf(networks[i]!, floorTogether(networks)), ...inBuilding(i) } }) }))
    const zones = await yearsTogether(studies, asked, { word: buildings ? 'building' : 'zone', ids, homes, ...(buildings && { buildings }), run: runZonesTogether, groupOf: () => ({}), beside: i => besides[i]!, progressOf: i => progressOf(i, onProgress) })
    besides.forEach((beside, i) => { uses[i] = beside.panels?.own ?? [] })
    return { zones, own: season.own }
  }
  if (studies.some((_, i) => panels(i, []).panels) && needsYear(options.indicators)) await year({ indicators: ['finalEnergy'] })
  return year(options)
}

/** @internal Amounts of the zones over the area of the building (Annexe III Eqs. 2377, 2414 and 2415): the mean of the values per m², by area. */
export function together<Unit extends string>(measures: readonly (BuildingMeasure<Unit> | undefined)[], parts: readonly number[]): BuildingMeasure<Unit> | undefined {
  const refused = measures.find(item => item !== undefined && item.status !== 'computed')
  if (refused) return refused
  let value = 0, unit: Unit | undefined
  for (const [i, item] of measures.entries()) {
    if (item?.status !== 'computed') return undefined
    value += parts[i]! * item.value
    unit = item.unit
  }
  return { status: 'computed', value, unit: unit! }
}

/** @internal Whether the year of DH is needed. */
export const needsComfort = (indicators: readonly Indicator[] | undefined) => indicators === undefined || ['dh', 'cep', 'cepNr'].some(key => indicators.includes(key as Indicator))
/** @internal Whether the year of consumption is needed. */
export const needsYear = (indicators: readonly Indicator[] | undefined) => indicators === undefined || ['finalEnergy', 'cep', 'cepNr'].some(key => indicators.includes(key as Indicator))

/**
 * Calculate a building of flats in two zones, each with its equipment, from one study for each zone. Nothing in the method lets heat or air
 * pass between them. What the building has only once is shared out: its lifts, its car parks, the season of common electric heaters (AMB-206) and its solar panels (AMB-224).
 * One gas boiler or heat pump can serve both. It then works in each hour for what both ask (AMB-220). A sunlit space can touch both (AMB-371). Its Bbio
 * is then that of the whole building, in a study of its own.
 */
export async function simulateZones(studies: readonly Study[], options: ZonesOptions = {}): Promise<ZonesReport> {
  const { settle, ...each } = options
  checkSettle(settle)
  const declarations = declarationsOf(studies), shared = sharedBy(declarations), season = shared.season && needsYear(options.indicators)
  const panels = panelsBeside(declarations, shared.panels), spaces = spacesBeside(studies, declarations, 'zones')
  const beside = shared.plant || spaces.some(space => space !== undefined)
    ? await yearsSideBySide({ studies, declarations, seasons: season ? [[1], [0]] : [[], []], panels, plant: shared.plant, spaces, partners: [1, 0] }, each) : undefined
  const own = !season ? undefined : beside ? beside.own : await ownSeasons(studies, panels)
  const zones = beside?.zones ?? await yearsBeside(studies, each, own, panels)
  return { ...buildingOf(declarations, zones), ...(own ? { sharedHeatingDays: heatingDaysOf(own) } : {}) }
}

/** @internal The days that start with each zone alone in its heating season, and those with one of them. */
export const heatingDaysOf = (own: readonly (readonly boolean[])[]) =>
  ({ zones: own.map(season => days.filter(day => season[24 * day]).length), together: days.filter(day => own.some(season => season[24 * day])).length })

/** @internal The results of a building from those of its zones. */
export function buildingOf(declarations: readonly StudyDeclaration[], zones: readonly Report[]): ZonesReport {
  const areas = declarations.map(areaOf), flats = declarations.map(flatsOf)
  const areaM2 = total(areas), parts = areas.map(area => area / areaM2)
  // The final energy of a zone of flats is that of its mean flat (AMB-180).
  const whole = { bbio: together(zones.map(zone => zone.bbio), parts), finalEnergy: together(zones.map(zone => zone.finalEnergy), flats),
    cep: together(zones.map(zone => zone.cep), parts), cepNr: together(zones.map(zone => zone.cepNr), parts) }
  return { version, climate: zones[0]!.climate, areaM2, flats: total(flats), zones, ...Object.fromEntries(Object.entries(whole).filter(([, measure]) => measure !== undefined)) }
}
