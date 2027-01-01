// Several uses in one building, such as a school with its canteen or homes above offices, each with its own ventilation: the DH of each, and the Cep of the building (AMB-462, AMB-647, AMB-648 and AMB-652).
import { check, generationsOf, same } from './common-plant.js'
import { HouseInputError } from './input.js'
import { groupsOfUse, zoneOfGroups, type GroupsOptions, type GroupsReport } from './groups.js'
import { checkedOffices, haveOffices } from './office-groups.js'
import { needsYear, panelsIn, together, usesOf, type BuildingMeasure } from './zones.js'
import { zonesOf, zonesOfUse, type ZoneStudies } from './zones-of-groups.js'
import { version } from './simulate.js'
import type { BioclimaticDeclaration, StudyDeclaration } from './house.js'
import type { Study } from './study.js'
import { isAssumed } from './method/simulation/office-hot-water.js'
import { officeProfile } from './method/simulation/official-differences.js'
import { usesEnergyRule } from './method/simulation/energy-comparison.js'
import { isOfSeveralUses } from './method/simulation/office-lifts.js'
import { annexEditionOf } from './method/core/regulatory/annex-edition.js'
import type { LiftInstallation, LiftZone, LiftZoneOfRooms } from './method/core/lifts.js'
import type { BuildingPhotovoltaicInstallation } from './method/core/generation/photovoltaic-field.js'
import { networksIn, plantsOfUses, usesTogether, type PlantOfUses, type SharedByUses } from './uses-on-one-plant.js'
import { floorTogether, type FloorOfNetworks } from './method/core/thermal-model/zones-on-one-plant.js'
import type { OfficeEquipment } from './method/simulation/office-dh.js'
import type { Progress } from './recording.js'
import type { Indicator } from './report.js'

/** One zone of a use: a study for each of its groups, as `simulateGroups` takes them. */
export interface ZoneOfUse extends ZoneStudies, Pick<GroupsOptions, 'houses'> {}

/** One use of a building, as if it were a building of its own, with the equipment that serves it alone. Lifts and solar panels of several uses are declared in each of them, in the same words (AMB-652). */
export interface UseOfBuilding {
  /** A name for it in the report, such as 'school'. */
  readonly id: string
  /** Its one zone. Flats can have two, as `simulateZonesOfGroups` takes them. */
  readonly zones: readonly ZoneOfUse[]
  /** The highest Cep and Cep,nr allowed for a building of this use. Give them for every use or for none. Those of the building are then their mean by floor area. */
  readonly maxima?: { readonly cep: number, readonly cepNr: number }
}
export interface UsesOptions extends Omit<GroupsOptions, 'hall' | 'houses' | 'onProgress'> {
  /** As in `simulateGroups`, with the use that is being calculated. They run one after the other. */
  readonly onProgress?: (progress: Progress, use: string) => void
}

export interface ReportOfUse {
  readonly id: string
  /** Its number in Annexe III Tableau 4. */
  readonly usage: number
  /** Its floor area that counts: SHAB for homes, and SU for every other use. */
  readonly areaM2: number
  readonly zones: readonly GroupsReport[]
  /** What this use consumes. Only the building has a Cep to compare with a maximum. */
  readonly finalEnergy?: BuildingMeasure<'kWh/year'>
  readonly cep?: BuildingMeasure<'kWhep/m²/year'>
  readonly cepNr?: BuildingMeasure<'kWhep/m²/year'>
}

/** A building with several uses. DH has no value for the building or a use: each group has its own, with its own maximum. */
export interface UsesReport extends Pick<GroupsReport, 'version' | 'climate'> {
  readonly areaM2: number
  /** In the order in which they were given. */
  readonly uses: readonly ReportOfUse[]
  readonly finalEnergy?: BuildingMeasure<'kWh/year'>
  readonly cep?: BuildingMeasure<'kWhep/m²/year'>
  readonly cepNr?: BuildingMeasure<'kWhep/m²/year'>
  /** The highest Cep and Cep,nr allowed for the building, when every use gives its own. */
  readonly maxima?: { readonly cep: number, readonly cepNr: number }
}

/** @internal A use after its checks. */
export interface CheckedUse extends Pick<UseOfBuilding, 'id' | 'zones'> { readonly usage: number, readonly areaM2: number, /** What its networks for heat and hot water serve. */ readonly networks: FloorOfNetworks, /** Solar panels serve the building. */ readonly panels: boolean, /** The boilers or heat network that it has with other uses. */ readonly plant?: PlantOfUses }
type Declared = StudyDeclaration | BioclimaticDeclaration
const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0)
const zoneIn = ({ building }: Declared) => building.zones[0]!
const equipmentOf = (study: Declared) => 'officeEquipment' in study ? study.officeEquipment as unknown as OfficeEquipment : undefined

/** Checks one use, and says in which one something is wrong. */
function inUse<T>(u: number, body: () => T): T {
  try { return body() } catch (error) {
    throw error instanceof HouseInputError ? new HouseInputError(error.issues.map(issue => ({ ...issue, path: `uses[${u}].${issue.path}` }))) : error
  }
}

function declaredZones(zones: readonly ZoneOfUse[], withConsumption: boolean): readonly { readonly declared: readonly Declared[], readonly areas: readonly number[] }[] {
  check(Array.isArray(zones) && (zones.length === 1 || zones.length === 2) && zones.every(zone => Array.isArray(zone?.groups) && zone.groups.length > 0), 'zones', 'Give the studies of the one zone of this use, or those of the two zones of its flats.')
  if (zones.length === 2) {
    check(zones.every(({ houses }) => houses === undefined), 'zones', 'Only flats have two zones here, and they give their number in their own study.')
    return zonesOf(zones).map(({ declared, areas }) => ({ declared, areas }))
  }
  const [{ groups, hall, houses }] = zones as [ZoneOfUse], options = { ...(hall && { hall }), ...(houses && { houses }) }
  if (haveOffices(groups)) {
    const declared = checkedOffices(groups, options, withConsumption)
    return [{ declared, areas: declared.map(study => zoneIn(study).groups[0]!.area as number) }]
  }
  const { declared, areas } = zoneOfGroups(groups, options)
  return [{ declared, areas }]
}

/** The generations that homes name. The names in `officeEquipment` are those of one zone. */
const namesIn = (study: Declared): readonly string[] => 'installation' in study ? [...generationsOf(study).keys()] : []
interface Placed { readonly use: number, readonly path: string, readonly study: Declared }
type Installed = { readonly dh?: { readonly comfortProfile?: string }, readonly thc?: { readonly comparisonProfile?: string } }
/** How the DH and the Cep of a study are calculated. */
function profilesOf(study: Declared): readonly string[] {
  const own = equipmentOf(study), { dh, thc } = 'installation' in study ? study.installation.house as Installed : {}
  return (own ? [own.comfortProfile, own.energyProfile] : [dh?.comfortProfile, thc?.comparisonProfile]).map(profile => profile ?? 'published')
}
const asPublished = (study: Declared) => profilesOf(study).map(profile => profile === 'published')
/** What the text calculates for the building as a whole, and this call does not: it adds up years that know nothing of each other (AMB-647). */
function checkApart(placed: readonly Placed[], withConsumption: boolean): readonly PlantOfUses[] {
  const plants = plantsOfUses(placed, profilesOf), common = new Set(plants.map(({ name }) => name))
  for (const { use, path, study } of placed) {
    const others = placed.filter(other => other.use !== use), id = (one: Declared) => [zoneIn(one).id, ...zoneIn(one).groups.map(group => group.id)]
    check(!others.some(other => id(other.study).some(name => id(study).includes(name))), `${path}.building.zones[0].id`, 'Give each zone and each group of the building its own id.')
    check(!others.some(other => namesIn(other.study).some(name => !common.has(name) && namesIn(study).includes(name))), path, 'Two uses name the same generation. Gas and wood boilers, heat networks and heat pumps on outdoor air can serve several uses. Other equipment is not calculated for them yet (AMB-462 and AMB-677). Give equipment that serves one use a name of its own.')
    const spaces = (one: Declared) => one.building.solarizedBuffers?.map(space => space.id) ?? []
    check(!others.some(other => spaces(other.study).some(name => spaces(study).includes(name))), `${path}.building.solarizedBuffers`, 'A sunlit space that touches several uses has a temperature that depends on all of them (Annexe III Eq. 108). It is not calculated for several uses (AMB-461).')
    check(same(asPublished(study), asPublished(placed[0]!.study)), path, 'All uses of a building are calculated in the same way: as published, or closest to official results.')
    if (withConsumption) checkHotWater(study, path)
  }
  if (withConsumption) {
    checkPanels(placed)
    checkLifts(placed)
  }
  return plants
}
const panelsOf = (study: Declared): BuildingPhotovoltaicInstallation | undefined => 'installation' in study ? panelsIn(study) as BuildingPhotovoltaicInstallation | undefined : equipmentOf(study)?.photovoltaic
/** The panels are set against what the whole building uses in each hour (Eqs. 2519 and 2527, p. 1393), so every use has to know them. Homes add their number to them. */
function checkPanels(placed: readonly Placed[]): void {
  const fields = placed.map(({ study }) => { const panels = panelsOf(study); return panels && { ...panels, homes: undefined } }), at = ({ path, study }: Placed) => path + ('installation' in study ? '.installation.components' : '.officeEquipment.photovoltaic')
  placed.forEach((one, i) => check(same(fields[i], fields[0]), at(one), 'The solar panels serve the whole building. Every use describes them in the same words, and each gets its part by what it uses in the hour (AMB-652).'))
}

/** The lifts of a study with all zones that they serve, or nothing when they serve its zone alone without saying so. */
function liftsOf(study: Declared): LiftInstallation | undefined {
  const own = equipmentOf(study)?.lifts
  return 'installation' in study ? usesOf(study)?.installedUses?.lifts as LiftInstallation | undefined : isOfSeveralUses(own) ? own : undefined
}
/** The edition of the text for the permit of a use, which fixes the trips that people make (AMB-491). */
const editionOf = (study: Declared) => annexEditionOf('installation' in study ? study.permitDepositDate : study.dhFiling?.permitDepositDate)
/** A lift of several uses makes the trips of all of them (Eqs. 2282 and 2296). So each has to name the same lifts and zones, as they are in the building. */
function checkLifts(placed: readonly Placed[]): void {
  const inZone = new Map<string, Declared[]>()
  for (const { study } of placed) inZone.set(zoneIn(study).id, [...inZone.get(zoneIn(study).id) ?? [], study])
  const isAsBuilt = (zone: LiftZone | LiftZoneOfRooms): boolean => {
    const studies = inZone.get(zone.id), [first] = studies ?? []
    if (!studies || !first) return false
    if (!('usage' in zone)) return 'installation' in first
    const areaM2 = total(studies.map(study => zoneIn(study).groups[0]!.area as number))
    return zone.usage === zoneIn(first).usage && Math.abs(zone.areaM2 - areaM2) <= 1e-9 * areaM2
  }
  const lifts = placed.map(({ study }) => liftsOf(study)), isCommon = (own: LiftInstallation, { study }: Placed) => own.zones.some(({ id }) => id !== zoneIn(study).id)
  const at = ({ path, study }: Placed) => path + ('installation' in study ? '.installation.house.thc.installedUses.lifts' : '.officeEquipment.lifts')
  placed.forEach((one, i) => check(!lifts[i] || lifts[i].zones.every(isAsBuilt), at(one), 'Each zone on the lifts is one of the building: flats with their number and mean area, and another use with its number in Tableau 4 and its whole useful area (AMB-652).'))
  placed.forEach((one, i) => {
    const own = lifts[i]
    if (!own || !isCommon(own, one)) return
    placed.forEach((other, k) => check(!own.zones.some(({ id }) => id === zoneIn(other.study).id) || same(lifts[k], own), at(one), 'A lift of several uses makes the trips of all of them. Every use that it serves names the same zones and lifts (AMB-652).'))
    check(placed.every(({ study }) => !own.zones.some(({ id }) => id === zoneIn(study).id) || editionOf(study) === editionOf(one.study)), at(one), 'The uses on one lift have permits from before 1 May 2026, or all from that day on. A use without a date counts as the second. The order of 19 March 2026 changed the trips that people make, and the lift has one number of them (AMB-647).')
  })
}
function checkHotWater(study: Declared, path: string): void {
  const own = equipmentOf(study)
  // AMB-648. Without the tanks that the text assumes there is nothing to decide.
  const counted = own?.hotWater && isAssumed(own.hotWater) && !usesEnergyRule(officeProfile('cep', own.energyProfile), 'NO_ASSUMED_HOT_WATER')
  check(!counted, `${path}.officeEquipment.hotWater`, 'Annexe III §9.24 assumes water heaters for a building without hot water, and does not say what holds when only one of its uses has none, or how the uses share them (AMB-648). Declare the hot water of this use, or calculate closest to official results.')
}

/** @internal The uses of a building, once all is checked that they have to say together. `withConsumption`: for more than their DH. */
export function checkedUses(uses: readonly UseOfBuilding[], withConsumption: boolean): readonly CheckedUse[] {
  check(Array.isArray(uses) && uses.length > 1 && uses.every(use => use && typeof use.id === 'string' && use.id.trim()), 'uses', 'Give at least two uses, each with its id and its zones. simulateGroups and simulateZonesOfGroups take one.')
  check(new Set(uses.map(({ id }) => id)).size === uses.length, 'uses', 'Give each use its own id.')
  const zones = uses.map((use, u) => inUse(u, () => declaredZones(use.zones, withConsumption))), placed = zones.flatMap((own, use) => own.flatMap(({ declared }, z) => declared.map((study, g): Placed => ({ use, study, path: `uses[${use}].zones[${z}].groups[${g}]` }))))
  const usages = zones.map(([own]) => zoneIn(own!.declared[0]!).usage), [first] = placed as [Placed], climates = uses.flatMap(use => use.zones.flatMap(({ groups }: ZoneOfUse) => groups.map(({ climate }: Study) => climate)))
  check(new Set(usages).size === uses.length, 'uses', 'Each use has one entry (Annexe III Tableau 4). Put all groups of a use in its zone.')
  check(placed.every(({ study }) => same(study.building.location, first.study.building.location)) && climates.every(climate => climate === climates[0]), 'uses', 'All uses stand in one building, with one place and one climate.')
  const plants = checkApart(placed, withConsumption)
  const panels = panelsOf(first.study) !== undefined
  const plantOf = (u: number) => { const plant = plants.find(({ uses: on }) => on.includes(u)); return plant && { plant } }
  return uses.map(({ id, zones: given }, u) => ({ ...plantOf(u), id, zones: given, panels, usage: usages[u]!, areaM2: total(zones[u]!.flatMap(({ areas }) => areas)), networks: floorTogether(zones[u]!.flatMap(({ declared, areas }) => declared.map((study, i) => networksIn(study, areas[i]!)))) }))
}

/** ✅ Annexe à l'article R.172-4, II.V: « au prorata des surfaces de référence ». */
function maximaOf(uses: readonly UseOfBuilding[], parts: readonly number[]): Pick<UsesReport, 'maxima'> {
  const given = uses.flatMap(({ maxima }) => maxima ?? [])
  check(given.length === 0 || given.length === uses.length, 'uses', 'Give the maxima of every use, or of none. The maximum of the building needs all of them.')
  check(given.every(({ cep, cepNr }) => [cep, cepNr].every(value => Number.isFinite(value) && value > 0)), 'uses', 'Give maxima as { cep, cepNr }, in kWh of primary energy for each m² and year.')
  const mean = (of: (one: NonNullable<UseOfBuilding['maxima']>) => number) => total(given.map((one, u) => of(one) * parts[u]!))
  return given.length ? { maxima: { cep: mean(({ cep }) => cep), cepNr: mean(({ cepNr }) => cepNr) } } : {}
}

type Measures = Pick<ReportOfUse, 'finalEnergy' | 'cep' | 'cepNr'>
/** Amounts of all over the sum of their areas (Annexe III Eqs. 2412 to 2415). */
function measuresTogether(all: readonly Measures[], parts: readonly number[]): Measures {
  const whole = { finalEnergy: together(all.map(one => one.finalEnergy), all.map(() => 1)), cep: together(all.map(one => one.cep), parts), cepNr: together(all.map(one => one.cepNr), parts) }
  return Object.fromEntries(Object.entries(whole).filter(([, measure]) => measure !== undefined))
}

/** @internal Whether more than the DH is asked. */
export const asksConsumption = (indicators: readonly Indicator[]) => indicators.some(key => key !== 'dh')

/** One use with the calculation of its zones. */
async function yearOf({ id, usage, areaM2, zones }: CheckedUse, asked: GroupsOptions, beyond?: SharedByUses): Promise<ReportOfUse> {
  const [{ groups, ...one }] = zones as [ZoneOfUse]
  const { zones: all, ...whole } = zones.length === 2 ? await zonesOfUse(zones, asked, beyond) : await groupsOfUse(groups, { ...asked, ...one }, beyond).then(report => ({ ...report, zones: [report] }))
  return { id, usage, areaM2, zones: all, ...measuresTogether([whole], [1]) }
}
const hours = Array.from({ length: 8760 }, (_, hour) => hour)
/** Of each group only what was asked, when more had to be calculated. */
const noDh = <T extends object>(own: T): Omit<T, 'dh'> => Object.fromEntries(Object.entries(own).filter(([key]) => key !== 'dh')) as Omit<T, 'dh'>
const withoutDh = ({ zones, ...use }: ReportOfUse) => ({ ...use, zones: zones.map(zone => ({ ...zone, groups: zone.groups.map(group => noDh({ ...group, limits: noDh(group.limits) })) })) }) as unknown as ReportOfUse

interface Place { readonly u: number, readonly use: CheckedUse }
type Askers = (use: CheckedUse) => GroupsOptions & { readonly indicators: readonly Indicator[] }
/** The uses on one plant, side by side, because each has its part of the plant in every hour (AMB-462). Or one use that has its own. */
async function unitOf(unit: readonly Place[], askedOf: Askers, panelsOf: (u: number) => SharedByUses['panels']): Promise<ReportOfUse[]> {
  const plant = unit[0]!.use.plant, shared = (u: number) => { const panels = panelsOf(u); return panels && { panels } }
  if (!plant) return Promise.all(unit.map(({ u, use }) => yearOf(use, askedOf(use), shared(u))))
  const meeting = usesTogether(plant, unit.map(({ use }) => use))
  const ended = await Promise.allSettled(unit.map(async ({ u, use }, k) => {
    // All calculate their years in one order, and the Cep needs the DH.
    const { indicators, onProgress, ...asked } = askedOf(use), needsDh = indicators.some(key => key !== 'finalEnergy'), inOrder = [...(needsDh ? ['dh' as const] : []), ...indicators.filter(key => key !== 'dh')]
    try {
      const report = await yearOf(use, { ...asked, indicators: inOrder, ...(k === 0 && onProgress && { onProgress }) }, { ...shared(u), plant: meeting.place(u) })
      return needsDh && !indicators.includes('dh') ? withoutDh(report) : report
    } finally { meeting.left(u) }
  }))
  return ended.map(one => { if (one.status === 'rejected') throw one.reason; return one.value })
}
/**
 * All uses, one after the other, and those on one plant together. Under common panels each needs what the others use in every hour (AMB-652). That does not depend on the panels,
 * so one year before gives it, for all but the first use when that has its own plant.
 */
async function yearsOf(checked: readonly CheckedUse[], askedOf: Askers, areaM2: number): Promise<ReportOfUse[]> {
  const [first] = checked as [CheckedUse], shared = first.panels && needsYear(askedOf(first).indicators), all = checked.map((use, u): Place => ({ use, u }))
  const units = all.flatMap(({ use, u }) => !use.plant ? [[all[u]!]] : use.plant.uses[0] === u ? [use.plant.uses.map(k => all[k]!)] : [])
  const used: (readonly (readonly number[])[] | undefined)[] = checked.map(() => undefined), reports: ReportOfUse[] = []
  const run = async (unit: readonly Place[], askedFor: Askers, panelsOf: (u: number, own: number[][]) => NonNullable<SharedByUses['panels']>) => {
    const own = new Map(unit.map(({ u }): [number, number[][]] => [u, []])), found = await unitOf(unit, askedFor, u => shared ? panelsOf(u, own.get(u)!) : undefined)
    if (shared) for (const [u, hoursOfUse] of own) used[u] = hoursOfUse
    return found
  }
  if (shared) for (const [k, unit] of units.entries()) if (k > 0 || unit.length > 1) await run(unit, () => ({ indicators: ['finalEnergy'] }), (_, own) => ({ areaM2, others: [], own }))
  for (const unit of units) {
    const found = await run(unit, askedOf, (u, own) => {
      const others = used.flatMap((of, k) => k === u ? [] : of ?? []), known = used[u]
      return { areaM2, others: hours.map(hour => total(others.map(of => of[hour] ?? 0))), own, ...(known && { known }) }
    })
    unit.forEach(({ u }, k) => { reports[u] = found[k]! })
  }
  return reports
}

/**
 * Calculate a building with several uses of which each has its own ventilation, from the studies of each use: the DH of each group, and Cep and Cep,nr
 * of the building (AMB-647). Each use is declared as a building of its own, and can be homes, offices, teaching, a restaurant, a shop, a library, a crèche, changing rooms, a hotel, residential care, a health establishment, an airport, industry, a school canteen or a sports hall. Lifts and solar
 * panels may serve several uses (AMB-652), and so may gas or wood boilers or a heat network (AMB-462). Without `indicators`, DH and both Cep are calculated. Bbio is that of `simulateBbioParts`.
 */
export async function simulateUses(uses: readonly UseOfBuilding[], { indicators = ['dh', 'finalEnergy', 'cep', 'cepNr'], onProgress, ...options }: UsesOptions = {}): Promise<UsesReport> {
  const checked = checkedUses(uses, asksConsumption(indicators)), areaM2 = total(checked.map(use => use.areaM2)), parts = checked.map(use => use.areaM2 / areaM2), maxima = maximaOf(uses, parts)
  const reports = await yearsOf(checked, use => ({ ...options, indicators, ...(onProgress && { onProgress: (progress: Progress) => onProgress(progress, use.id) }) }), areaM2)
  return { version, climate: reports[0]!.zones[0]!.climate, areaM2, uses: reports, ...measuresTogether(reports, parts), ...maxima }
}
