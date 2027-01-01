// Several buildings of flats on one boiler, heat pump or substation of a heat network (AMB-256), or homes on one electric generation (AMB-621). Each building has its own results.
import { simulateBeside, version } from './simulate.js'
import { declaration, planOf, type Study } from './study.js'
import { check, checkPlant, checkSettle, generationsOf, haveOnePlant, heaterGenerationsOf, isPlantKind, warmsRooms, type Sharers } from './common-plant.js'
import { HouseInputError } from './input.js'
import { buildingOf, declarationsOf, heatingDaysOf, needsYear, panelsBeside, sharedBy, usesOf, yearsSideBySide, simulateZones, type PanelsOf, type ZonesOptions, type ZonesReport } from './zones.js'
import { spacesBeside } from './shared-spaces.js'
import { zoneOfGroups } from './groups.js'
import type { ZoneOfGroups } from './groups-together.js'
import type { StudyDeclaration } from './house.js'

/** Buildings on one plant or electric generation. They have no result together, because Cep and its limit belong to each building. */
export interface BuildingsReport extends Pick<ZonesReport, 'version' | 'climate'> {
  /** The results of each building, in the order in which they were given. A building of one zone has one report in `zones`. */
  readonly buildings: readonly ZonesReport[]
  /** Only with a plant or electric generation that is always connected: the days on which each zone alone is in its heating season, in the order of the buildings, and those on which one of them is. */
  readonly sharedHeatingDays?: ZonesReport['sharedHeatingDays']
}

const flatsOf = ({ building }: StudyDeclaration) => building.zones[0]!.dwellingInfo!.numberOfDwellings
const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0)
const connectionOf = (study: StudyDeclaration) => usesOf(study)?.seasonalNetworkConnections?.connection

/** Checks one building, and says in which one something is wrong. */
function inBuilding<T>(b: number, body: () => T): T {
  try { return body() } catch (error) {
    throw error instanceof HouseInputError ? new HouseInputError(error.issues.map(issue => ({ ...issue, path: `buildings[${b}].${issue.path}` }))) : error
  }
}

/** The one or two zones of a building, each declared as the only zone of its study. */
function zonesOf(studies: readonly Study[]): readonly StudyDeclaration[] {
  if (studies.length !== 1) return declarationsOf(studies)
  check(planOf(studies[0]!).kind === 'house', 'zones[0]', 'Each zone needs its installed equipment.')
  const study = declaration(studies[0]!) as StudyDeclaration, [zone] = study.building.zones
  check((zone!.usage === 1 || zone!.usage === 2) && zone!.dwellingInfo, 'zones[0].building.zones[0].usage', 'Several buildings are calculated together for homes only.')
  return [study]
}

interface Placed { readonly study: StudyDeclaration, readonly building: number, readonly path: string }
/** Whether two zones are on one generation, and so in one heating season when it is always connected (Annexe III Eqs. 839 and 840). */
const onOneGeneration = (one: StudyDeclaration, other: StudyDeclaration) => {
  const own = generationsOf(one)
  return [...generationsOf(other).keys()].some(id => own.has(id))
}
/** Whether all name one generation of electric heaters. It consumes what it supplies, so they share no more than a season (Eqs. 1065 to 1070). */
function haveOneHeater(all: readonly StudyDeclaration[]): boolean {
  const [first, ...others] = all.map(heaterGenerationsOf)
  return [...first!].some(id => others.every(own => own.has(id)))
}

/** Checks the plant or the electric generation, and everything else that buildings may not have together. Says whether it is a plant. */
function checkTogether(zones: readonly Placed[], buildings: readonly (readonly StudyDeclaration[])[]): boolean {
  const all = zones.map(({ study }) => study), ids = (of: (study: StudyDeclaration) => string) => new Set(all.map(of)).size
  check(new Set(buildings.map(([study]) => study!.building.id)).size === buildings.length, 'buildings', 'Give each building its own id.')
  check(ids(({ building }) => building.zones[0]!.id) === all.length, 'buildings', 'Give each zone its own id, also in different buildings.')
  const plant = haveOnePlant(all)
  check(plant || haveOneHeater(all), 'buildings', 'All zones of these buildings are on one gas boiler, heat pump on outdoor air or substation that heats the rooms and the water, or on one generation of electric heaters. Calculate buildings that share nothing one by one.')
  const generations = all.map(generationsOf), heaters = all.map(heaterGenerationsOf)
  zones.forEach(({ study, path }, i) => {
    check(!plant || (study.building.zones[0]!.usage === 2), `${path}.building.zones[0].usage`, 'One plant for several buildings is calculated for flats only.')
    check(!plant || !warmsRooms(study), `${path}.installation.components`, 'A plant among the rooms of one building would warm only that one (Annexe III Eqs. 988 and 989). For several buildings it is calculated outside the heated volume.')
    check(connectionOf(study) === connectionOf(all[0]!), `${path}.installation.house.thc.seasonalNetworkConnections`, 'What serves several buildings has one connection to its networks.')
    zones.forEach((other, k) => {
      if (other.building === zones[i]!.building) return
      check([...generations[i]!].every(([id, kind]) => !generations[k]!.has(id) || (plant ? isPlantKind(kind) : heaters[i]!.has(id) && heaters[k]!.has(id))), `${path}.installation.components`, plant ? 'Buildings on one plant can share nothing else that heats. Give electric heaters of different buildings their own generationId.'
        : 'Buildings on one generation of electric heaters can share nothing else that heats.')
    })
  })
  if (!plant) return false
  const homes = total(all.map(flatsOf)), sharers: Sharers = { pathOf: i => zones[i]!.path, all: 'All zones', together: 'All buildings together',
    buildings: { of: zones.map(({ building }) => building), homes: buildings.map(own => total(own.map(flatsOf))) } }
  checkPlant(all, homes, sharers)
  return true
}

/** Two buildings or more after their checks: their zones in one list, whether they share a plant, and for each building whether its two zones share its panels. */
function checkBuildings(buildings: readonly (readonly Study[])[]) {
  const declared = buildings.map((studies, b) => inBuilding(b, () => zonesOf(studies))), studies = buildings.flat()
  check(studies.every(({ climate }) => climate === studies[0]!.climate), 'buildings', 'Buildings that share what heats them have one climate.')
  const zones = declared.flatMap((own, building) => own.map((study, z): Placed => ({ study, building, path: `buildings[${building}].zones[${z}]` })))
  const panels = declared.map((own, b) => own.length === 2 && inBuilding(b, () => sharedBy(own as readonly [StudyDeclaration, StudyDeclaration], true)).panels), plant = checkTogether(zones, declared)
  /** A generation that is always connected keeps every zone on it in season as long as one is (Eqs. 839 and 840). */
  const seasons = zones.map(({ study }, i) => connectionOf(study) !== 'PERMANENT' ? [] : zones.flatMap((other, k) => k === i || !onOneGeneration(study, other.study) ? [] : [k]))
  return { declared, studies, zones, panels, plant, seasons }
}

/** @internal The same for the fast calculation: the zones as those of one group, the places of those that share a season, a plant or panels, and the building of each zone. */
export function sharedInBuildings(buildings: readonly (readonly Study[])[]) {
  check(Array.isArray(buildings) && buildings.length > 1 && buildings.every(isBuilding), 'buildings', GIVE_BUILDINGS)
  const { zones, panels, plant, seasons } = checkBuildings(buildings), all = zones.map((_, i) => i)
  const ofBuilding = (b: number) => all.filter(i => zones[i]!.building === b)
  return { seasons, plants: plant ? [all] : [], panels: panels.flatMap((shared, b) => shared ? [ofBuilding(b)] : []), buildings: zones.map(({ building }) => building),
    zones: buildings.flatMap((studies, b): readonly ZoneOfGroups[] => inBuilding(b, () => studies.map((study: Study) => zoneOfGroups([study], {})))) }
}
const isBuilding = (studies: unknown) => Array.isArray(studies) && (studies.length === 1 || studies.length === 2)
const GIVE_BUILDINGS = 'Give each building as a list with the study of its one zone or of its two zones.'

/**
 * Calculate several buildings of flats on one plant, from one study for each zone: one or two for each building. In every hour the plant works for what
 * all of them ask, and each gets its part of what it uses by its demand (AMB-256). Each building has its own Cep.
 * Homes on one generation of electric heaters that is always connected share their heating season, and nothing else (AMB-621). They can be houses too.
 */
export async function simulateBuildings(buildings: readonly (readonly Study[])[], options: ZonesOptions = {}): Promise<BuildingsReport> {
  const { settle, ...each } = options
  checkSettle(settle)
  check(Array.isArray(buildings) && buildings.length > 0 && buildings.every(isBuilding), 'buildings', GIVE_BUILDINGS)
  if (buildings.length === 1) {
    const declared = buildings.map((studies, b) => inBuilding(b, () => zonesOf(studies))), studies = buildings.flat()
    const report = studies.length === 2 ? await simulateZones(studies, options) : buildingOf(declared[0]!, [await simulateBeside(studies[0]!, each)])
    return { version, climate: report.climate, buildings: [report] }
  }
  const { declared, studies, zones, panels, plant, seasons } = checkBuildings(buildings)
  const starts = declared.map((_, b) => zones.findIndex(({ building }) => building === b)), placeOf = (i: number) => i - starts[zones[i]!.building]!
  const panelsOfEach = declared.map((own, b): PanelsOf => own.length === 1 ? () => ({}) : panelsBeside(own, panels[b]!))
  const permanent = connectionOf(zones[0]!.study) === 'PERMANENT' && needsYear(options.indicators)
  const years = await yearsSideBySide({ studies, declarations: zones.map(({ study }) => study),
    seasons: permanent ? seasons : zones.map(() => []),
    panels: (i, other) => panelsOfEach[zones[i]!.building]!(placeOf(i), other), partners: zones.map(({ building }, i) => declared[building]!.length === 1 ? undefined : i + 1 - 2 * placeOf(i)),
    plant, spaces: declared.flatMap((own, b) => inBuilding(b, () => spacesBeside(buildings[b]!, own, 'zones'))),
    buildings: zones.map(({ building }) => building) }, each)
  const reports = declared.map((own, b) => buildingOf(own, years.zones.slice(starts[b], starts[b]! + own.length)))
  return { version, climate: reports[0]!.climate, buildings: reports, ...(permanent ? { sharedHeatingDays: heatingDaysOf(years.own) } : {}) }
}
