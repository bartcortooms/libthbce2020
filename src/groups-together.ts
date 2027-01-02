// The groups of a zone, or of the two zones of a building, whose years run side by side: what they share, and one year of all (AMB-230, AMB-233, AMB-430).
import { simulateBeside, type SimulationOptions } from './simulate.js'
import type { Study } from './study.js'
import { check, checkAirMachines, checkPlant, cooledWith, generationsOf, GROUPS, haveOnePlant, homesOnPlant, isAirMachines, isPlantKind, networksOfHomes, plantGenerationOf, same, type Sharers } from './common-plant.js'
import { spacesBeside } from './shared-spaces.js'
import type { StudyDeclaration } from './house.js'
import type { Indicator, Report } from './report.js'
import { needsYear, panelsIn, usesOf } from './zones.js'
import { UsageType } from './method/core/building/types.js'
import { OccupancyCalculator } from './method/core/internal-gains/occupancy-calculator.js'
import { seasonsTogether, yearsTogether, type BesideOthers } from './years-together.js'
import type { SharedByUses } from './uses-on-one-plant.js'
import { coolsOf } from './uses-on-one-plant.js'
import { floorTogether, idleSharesOf } from './method/core/thermal-model/zones-on-one-plant.js'
import { runZonesOfGroups } from './method/simulation/shared-zone-dh.js'

/** The groups of one zone, each declared as the only group of its study. */
export interface ZoneOfGroups {
  readonly studies: readonly Study[]
  readonly declared: readonly StudyDeclaration[]
  readonly ids: readonly string[]
  readonly homes: readonly number[]
  readonly areas: readonly number[]
  readonly hallGroupId?: string
}
export type Asked = SimulationOptions & { readonly indicators: readonly Indicator[] }

export const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0)
export const zoneOf = ({ building }: Pick<StudyDeclaration, 'building'>) => building.zones[0]!
/** @internal The mean home of all groups of a zone together. The adults of the zone follow from it (Annexe III Eqs. 32 to 36). */
export const meanHomeArea = (declared: readonly Pick<StudyDeclaration, 'building'>[], homes: readonly number[]) =>
  total(declared.map((study, i) => zoneOf(study).dwellingInfo!.averageDwellingArea * homes[i]!)) / total(homes)

/** All groups in one list, and for each zone their places in it. */
interface Members { readonly studies: readonly Study[], readonly declared: readonly StudyDeclaration[], readonly homes: readonly number[], readonly areas: readonly number[]
  readonly places: readonly (readonly number[])[], readonly sharers: Sharers }
function membersOf(zones: readonly ZoneOfGroups[]): Members {
  let next = 0
  const places = zones.map(({ studies }) => studies.map(() => next++)), at = places.flatMap((own, z) => own.map((_, i) => `zones[${z}].groups[${i}]`))
  return { studies: zones.flatMap(({ studies }) => studies), declared: zones.flatMap(({ declared }) => declared), homes: zones.flatMap(({ homes }) => homes), areas: zones.flatMap(({ areas }) => areas), places,
    sharers: zones.length === 1 ? GROUPS : { ...GROUPS, pathOf: i => at[i]! } }
}

const ELECTRIC = 'DIRECT_JOULE_HEATING', connectionOf = (study: StudyDeclaration) => usesOf(study)?.seasonalNetworkConnections?.connection
/** What the groups share for their consumption. */
interface Shared {
  /** For each group those that share its heating season (Annexe III Eqs. 839 and 840). */
  readonly seasons: readonly (readonly number[])[]
  /** The groups behind each boiler or heat pump that serves several: all of the building, or all of a zone. */
  readonly plants: readonly (readonly number[])[]
  /** Reversible air-to-air machines serve units of several groups (AMB-271). */
  readonly air: boolean
  /** The groups that tell each other in every hour what they ask of what they share. */
  readonly circles: readonly (readonly number[])[]
  readonly panels: boolean
}
const NOTHING: Omit<Shared, 'seasons'> = { plants: [], air: false, circles: [], panels: false }

/** The groups that name the generation of one boiler or heat pump. */
function namedTogether({ declared }: Members): readonly (readonly number[])[] {
  const on = new Map<string, number[]>()
  declared.forEach((study, i) => { const id = plantGenerationOf(study); if (id !== undefined) on.set(id, [...on.get(id) ?? [], i]) })
  return [...on.values()].filter(own => own.length > 1)
}
/** Those groups after checking them. Pipes, tanks and hours of work are those of all homes behind a plant, so it has all groups of the building or of a zone. */
function plantsOf(members: Members): readonly (readonly number[])[] {
  const { declared, places, sharers: { pathOf } } = members, all = places.flat()
  return namedTogether(members).map(own => {
    check(haveOnePlant(own.map(i => declared[i]!)) && [all, ...places].some(set => same(set, own)), `${pathOf(own[0]!)}.installation.components`,
      'A common boiler or heat pump serves all groups of the building, or all groups of one zone.')
    return own
  })
}

/** Panels serve the whole building, so each group describes them in the same words (AMB-224). */
function panelsOfAll({ declared, homes, sharers: { pathOf } }: Members): boolean {
  const [first, ...others] = declared.map(panelsIn), at = 'installation.services.LOCAL_PRODUCTION'
  if (!first && !others.some(Boolean)) return false
  check(declared.every(study => zoneOf(study).usage === UsageType.COLLECTIVE_HOUSING), `${pathOf(0)}.${at}`, 'Solar panels of several groups are calculated for flats only.')
  others.forEach((panels, i) => check(same(first, panels), `${pathOf(i + 1)}.${at}`, 'The solar panels serve the whole building, so all groups describe them in the same words.'))
  check(first!.homes === total(homes), `${pathOf(0)}.${at}`, `All groups together have ${total(homes)} flats. Give this number as homes of the solar panels.`)
  return true
}

function sharedBy(members: Members): Shared {
  const { declared, homes, places, sharers } = members, { pathOf } = sharers
  const generations = declared.map(generationsOf), [first] = declared as [StudyDeclaration], uses = 'installation.house.thc.installedUses', plants = plantsOf(members)
  declared.forEach((study, i) => {
    const [own, one] = [usesOf(study)?.installedUses, usesOf(first)?.installedUses]
    check(same(own?.carParks, one?.carParks), `${pathOf(i)}.${uses}.carParks`, 'All groups name the same car parks. Each carries its part by floor area.')
  })
  for (const zone of places) for (const i of zone) check(same(usesOf(declared[i]!)?.installedUses?.lifts, usesOf(declared[zone[0]!]!)?.installedUses?.lifts), `${pathOf(i)}.${uses}.lifts`, 'All groups name all lifts of the building. Each carries its part.')
  const seasons = declared.map((study, i) => declared.flatMap((other, k) => {
    const shared = k === i ? [] : [...generations[i]!].filter(([id]) => generations[k]!.has(id)), plant = plants.some(own => own.includes(i) && own.includes(k))
    check(shared.every(([id, kind]) => (kind === ELECTRIC || isAirMachines(kind) || (plant && isPlantKind(kind))) && generations[k]!.get(id) === kind), `${pathOf(i)}.installation.components`,
      'The groups of a zone can share electric heaters, reversible air-to-air machines, or one gas boiler or heat pump on outdoor air that heats the rooms and the water of all. Another common plant is not calculated yet (AMB-233).')
    check(!shared.length || connectionOf(study) === connectionOf(other), `${pathOf(i)}.installation.house.thc.seasonalNetworkConnections`, 'A generation that serves several groups has one connection to its networks.')
    return shared.length && connectionOf(study) === 'PERMANENT' ? [k] : []
  }))
  for (const own of plants) checkPlant(own.map(i => declared[i]!), total(own.map(i => homes[i]!)), { ...sharers, pathOf: k => pathOf(own[k]!) })
  const air = checkAirMachines(declared, homes, pathOf), all = places.flat()
  // With units on common machines every group tells what it asks, so a plant beside them has every group too.
  check(!air || !plants.length || plants.some(own => own.length === all.length), `${pathOf(0)}.installation.components`, 'Beside air-to-air machines of several groups, a common boiler or heat pump serves all groups of the building.')
  return { seasons, plants, air, circles: air ? [all] : plants, panels: panelsOfAll(members) }
}

/** @internal What the groups of these zones share for their consumption, after the checks of `simulateGroups`. They count through all zones. */
export const sharedInZones = (zones: readonly ZoneOfGroups[]): Shared => sharedBy(membersOf(zones))
/** @internal The adults for each m² of a zone, and the flats that its lifts serve. A group that is alone in it has them already. */
export function peopleOfZone({ declared: own, homes: count, areas: floor }: ZoneOfGroups) {
  if (own.length === 1) return undefined
  const averageDwellingArea = meanHomeArea(own, count), numberOfDwellings = total(count)
  return { adultsPerM2: OccupancyCalculator.calculateDensity(zoneOf(own[0]!).usage, total(floor), averageDwellingArea, numberOfDwellings, own.length), flats: { numberOfDwellings, averageDwellingArea } }
}

/** One year of all groups side by side. What they ask of one plant, each hour knows of all (AMB-233). */
async function yearOfAll(zones: readonly ZoneOfGroups[], members: Members, asked: Asked, { seasons, plants, air, circles, panels }: Shared, beyond?: SharedByUses): Promise<Report[]> {
  const { panels: others } = beyond ?? {}
  const { onProgress, ...each } = asked, { studies, declared, homes, areas, places, sharers } = members
  const spaces = spacesBeside(studies, declared, sharers.pathOf, homes.map((count, i) => count / zoneOf(declared[i]!).dwellingInfo!.numberOfDwellings))
  const groups = zones.flatMap(zone => {
    const people = peopleOfZone(zone)
    return zone.declared.map(() => people === undefined ? {} : { adultsPerM2: people.adultsPerM2, ...(needsYear(asked.indicators) ? { flats: people.flats } : {}) })
  })
  const plantOf = (i: number): Pick<BesideOthers, 'plant'> => {
    const own = plants.find(set => set.includes(i)), networks = (k: number) => networksOfHomes(declared[k]!, areas[k]!)
    if (beyond?.plant) return { plant: { homes: homes[i]!, homesTogether: total(homes), areaShare: areas[i]! / beyond.plant.areaM2, idle: idleSharesOf(networks(i), beyond.plant.networks), inBuilding: { homes: total(homes), areaShare: areas[i]! / total(areas), idle: idleSharesOf(networks(i), floorTogether(homes.map((_, k) => networks(k)))) }, withUses: true, ...coolsOf(beyond.plant.machines) } }
    return own ? { plant: { homes: homes[i]!, homesTogether: total(own.map(k => homes[k]!)), areaShare: areas[i]! / total(own.map(k => areas[k]!)), idle: idleSharesOf(networks(i), floorTogether(own.map(networks))) } } : {}
  }
  const inZones = zones.map(({ hallGroupId }, z) => ({ places: places[z]!, ...(hallGroupId === undefined ? {} : { hallGroupId }) }))
  const year = async (options: SimulationOptions, used: readonly (readonly number[])[]) => {
    const { onProgress: progress, ...rest } = options, season = seasonsTogether(seasons, cooledWith(declared, seasons)), uses: number[][] = studies.map(() => [])
    // What all others use in an hour, for their part of the panels (AMB-224).
    const usedByOthers = (i: number) => (used[i] ?? []).map((_, hour) => total(used.map((of, k) => k === i ? 0 : of[hour]!)) + (others?.others[hour] ?? 0))
    // With a plant of several uses every group shares its season with all of them, and a cooled one still with those that one machine cools.
    const seasonOf = (i: number) => { const own = season.of(i), ofAll = beyond?.plant?.season(networksOfHomes(declared[i]!, areas[i]!).coolingM2 !== undefined); return ofAll ? { season: { ...own.season, ...ofAll } } : own }
    const reports = await yearsTogether(studies, rest, { word: zones.length === 1 ? 'group' : 'member', ids: zones.flatMap(({ ids }) => ids), homes,
      run: (years, name) => beyond?.plant ? beyond.plant.run(name, years, inZones) : runZonesOfGroups(years, inZones, circles), groupOf: i => groups[i]!,
      // All are in the same hour, so the first tells how far they are.
      progressOf: i => i === 0 ? progress : undefined,
      beside: i => ({ ...seasonOf(i), ...(spaces[i] && { spaces: spaces[i] }), ...plantOf(i), ...(air && { airMachines: { homes: homes[i]! } }),
        ...(panels && { panels: { homes: homes[i]!, homesTogether: total(homes), areaShare: areas[i]! / (others?.areaM2 ?? total(areas)), other: usedByOthers(i), own: uses[i]! } }) }) })
    return { reports, uses }
  }
  // What a group uses does not depend on the panels, so one year before gives what the others use.
  // With other uses under them that year may be there already, or be the one that is asked for (AMB-652).
  const isBefore = others !== undefined && others.others.length === 0
  const before = others?.known ?? (panels && !isBefore && needsYear(asked.indicators) ? (await year({ indicators: ['finalEnergy'] }, [])).uses : [])
  const { reports, uses } = await year({ ...each, ...(onProgress && { onProgress }) }, before)
  others?.own.push(...uses)
  return reports
}

/** The year of every group of these zones, for each zone. `beyond`: the other uses of the building under the same panels (AMB-652) or on the same plant (AMB-462). */
export async function yearsOfGroups(zones: readonly ZoneOfGroups[], asked: Asked, beyond?: SharedByUses): Promise<readonly (readonly Report[])[]> {
  const members = membersOf(zones), { studies, declared, homes, places } = members
  if (studies.length === 1 && !beyond?.plant) {
    const own: number[] = [], [count, area] = [homes[0]!, members.areas[0]!], panels = beyond?.panels
    panels?.own.push(own)
    return [[await simulateBeside(studies[0]!, asked, panels && { panels: { homes: count, homesTogether: count, areaShare: area / panels.areaM2, other: panels.others, own } })]]
  }
  // For DH alone each study may still describe the part of the plant that serves its own homes (AMB-231).
  const whole = () => namedTogether(members).some(own => own.every(i => homesOnPlant(declared[i]!) === total(own.map(k => homes[k]!))))
  const shared = needsYear(asked.indicators) || beyond?.plant || whole() ? sharedBy(members) : { ...NOTHING, seasons: declared.map(() => []) }
  check(!beyond?.plant || !shared.air, 'installation.components', 'Beside air-to-air machines of several groups, a boiler or heat network of several uses is not calculated (AMB-462).')
  const reports = await yearOfAll(zones, members, asked, shared, beyond)
  return places.map(own => own.map(i => reports[i]!))
}
