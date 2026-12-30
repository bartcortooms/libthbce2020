// Several buildings of flats on one boiler, heat pump or substation of a heat network (AMB-256). Each building has its own results.
import { simulateBeside, version } from './simulate.js'
import { declaration, planOf, type Study } from './study.js'
import { check, checkPlant, checkSettle, generationsOf, haveOnePlant, isPlantKind, warmsRooms, type Sharers } from './common-plant.js'
import { HouseInputError } from './input.js'
import { buildingOf, declarationsOf, heatingDaysOf, needsYear, panelsBeside, sharedBy, usesOf, yearsSideBySide, simulateZones, type PanelsOf, type ZonesOptions, type ZonesReport } from './zones.js'
import { spacesBeside } from './shared-spaces.js'
import type { StudyDeclaration } from './house.js'

/** Buildings on one plant. They have no result together, because Cep and its limit belong to each building. */
export interface BuildingsReport extends Pick<ZonesReport, 'version' | 'climate'> {
  /** The results of each building, in the order in which they were given. A building of one zone has one report in `zones`. */
  readonly buildings: readonly ZonesReport[]
  /** Only with a plant that is always connected: the days on which each zone alone is in its heating season, in the order of the buildings, and those on which one of them is. */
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
  check(zone!.usage === 2 && zone!.dwellingInfo, 'zones[0].building.zones[0].usage', 'One plant for several buildings is calculated for flats only.')
  return [study]
}

interface Placed { readonly study: StudyDeclaration, readonly building: number, readonly path: string }

/** Checks the plant and everything else that buildings may not have together. */
function checkTogether(zones: readonly Placed[], buildings: readonly (readonly StudyDeclaration[])[]): void {
  const all = zones.map(({ study }) => study), ids = (of: (study: StudyDeclaration) => string) => new Set(all.map(of)).size
  check(new Set(buildings.map(([study]) => study!.building.id)).size === buildings.length, 'buildings', 'Give each building its own id.')
  check(ids(({ building }) => building.zones[0]!.id) === all.length, 'buildings', 'Give each zone its own id, also in different buildings.')
  check(haveOnePlant(all), 'buildings', 'All zones of these buildings are on one gas boiler, heat pump on outdoor air or substation that heats the rooms and the water. Calculate buildings that share nothing one by one.')
  const generations = all.map(generationsOf)
  zones.forEach(({ study, path }, i) => {
    check(!warmsRooms(study), `${path}.installation.components`, 'A plant among the rooms of one building would warm only that one (Annexe III Eqs. 988 and 989). For several buildings it is calculated outside the heated volume.')
    check(connectionOf(study) === connectionOf(all[0]!), `${path}.installation.house.thc.seasonalNetworkConnections`, 'A plant that serves several buildings has one connection to its networks.')
    zones.forEach((other, k) => {
      if (other.building === zones[i]!.building) return
      check([...generations[i]!].every(([id, kind]) => !generations[k]!.has(id) || isPlantKind(kind)), `${path}.installation.components`, 'Buildings on one plant can share nothing else that heats. Give electric heaters of different buildings their own generationId.')
    })
  })
  const homes = total(all.map(flatsOf)), sharers: Sharers = { pathOf: i => zones[i]!.path, all: 'All zones', together: 'All buildings together',
    buildings: { of: zones.map(({ building }) => building), homes: buildings.map(own => total(own.map(flatsOf))) } }
  checkPlant(all, homes, sharers)
}

/**
 * Calculate several buildings of flats on one plant, from one study for each zone: one or two for each building. In every hour the plant works for what
 * all of them ask, and each gets its part of what it uses by its demand (AMB-256). Each building has its own Cep.
 */
export async function simulateBuildings(buildings: readonly (readonly Study[])[], options: ZonesOptions = {}): Promise<BuildingsReport> {
  const { settle, ...each } = options
  checkSettle(settle)
  check(Array.isArray(buildings) && buildings.length > 0 && buildings.every(studies => Array.isArray(studies) && (studies.length === 1 || studies.length === 2)), 'buildings', 'Give each building as a list with the study of its one zone or of its two zones.')
  const declared = buildings.map((studies, b) => inBuilding(b, () => zonesOf(studies))), studies = buildings.flat()
  if (buildings.length === 1) {
    const report = studies.length === 2 ? await simulateZones(studies, options) : buildingOf(declared[0]!, [await simulateBeside(studies[0]!, each)])
    return { version, climate: report.climate, buildings: [report] }
  }
  check(studies.every(({ climate }) => climate === studies[0]!.climate), 'buildings', 'Buildings on one plant have one climate.')
  const zones = declared.flatMap((own, building) => own.map((study, z): Placed => ({ study, building, path: `buildings[${building}].zones[${z}]` })))
  const starts = declared.map((_, b) => zones.findIndex(({ building }) => building === b)), placeOf = (i: number) => i - starts[zones[i]!.building]!
  const panelsOfEach = declared.map((own, b): PanelsOf => own.length === 1 ? () => ({}) : panelsBeside(own, inBuilding(b, () => sharedBy(own as readonly [StudyDeclaration, StudyDeclaration], true)).panels))
  checkTogether(zones, declared)
  const permanent = connectionOf(zones[0]!.study) === 'PERMANENT' && needsYear(options.indicators)
  const years = await yearsSideBySide({ studies, declarations: zones.map(({ study }) => study),
    // One plant that is always connected keeps every zone in season as long as one is (Eqs. 839 and 840).
    seasons: zones.map((_, i) => permanent ? zones.flatMap((_other, k) => k === i ? [] : [k]) : []),
    panels: (i, other) => panelsOfEach[zones[i]!.building]!(placeOf(i), other), partners: zones.map(({ building }, i) => declared[building]!.length === 1 ? undefined : i + 1 - 2 * placeOf(i)),
    plant: true, spaces: declared.flatMap((own, b) => inBuilding(b, () => spacesBeside(buildings[b]!, own, 'zones'))),
    buildings: zones.map(({ building }) => building) }, each)
  const reports = declared.map((own, b) => buildingOf(own, years.zones.slice(starts[b], starts[b]! + own.length)))
  return { version, climate: reports[0]!.climate, buildings: reports, ...(permanent ? { sharedHeatingDays: heatingDaysOf(years.own) } : {}) }
}
