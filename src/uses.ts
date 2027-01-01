// Several uses in one building, such as a school with its canteen or homes above offices, each with equipment of its own: the DH of each, and the Cep of the building (AMB-647 and AMB-648).
import { check, generationsOf, same } from './common-plant.js'
import { HouseInputError } from './input.js'
import { simulateGroups, zoneOfGroups, type GroupsOptions, type GroupsReport } from './groups.js'
import { checkedOffices, haveOffices } from './office-groups.js'
import { panelsIn, together, usesOf, type BuildingMeasure } from './zones.js'
import { simulateZonesOfGroups, zonesOf, type ZoneStudies } from './zones-of-groups.js'
import { version } from './simulate.js'
import type { BioclimaticDeclaration, StudyDeclaration } from './house.js'
import type { Study } from './study.js'
import { isAssumed } from './method/simulation/office-hot-water.js'
import { officeProfile } from './method/simulation/official-differences.js'
import { usesEnergyRule } from './method/simulation/energy-comparison.js'
import type { OfficeEquipment } from './method/simulation/office-dh.js'
import type { Progress } from './recording.js'
import type { Indicator } from './report.js'

/** One zone of a use: a study for each of its groups, as `simulateGroups` takes them. */
export interface ZoneOfUse extends ZoneStudies, Pick<GroupsOptions, 'houses'> {}

/** One use of a building, as if it were a building of its own, with the equipment that serves it alone. */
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
export interface CheckedUse extends Pick<UseOfBuilding, 'id' | 'zones'> { readonly usage: number, readonly areaM2: number }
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

function declaredZones(zones: readonly ZoneOfUse[], withConsumption: boolean): readonly { readonly declared: readonly Declared[], readonly areaM2: number }[] {
  check(Array.isArray(zones) && (zones.length === 1 || zones.length === 2) && zones.every(zone => Array.isArray(zone?.groups) && zone.groups.length > 0), 'zones', 'Give the studies of the one zone of this use, or those of the two zones of its flats.')
  if (zones.length === 2) {
    check(zones.every(({ houses }) => houses === undefined), 'zones', 'Only flats have two zones here, and they give their number in their own study.')
    return zonesOf(zones).map(({ declared, areas }) => ({ declared, areaM2: total(areas) }))
  }
  const [{ groups, hall, houses }] = zones as [ZoneOfUse], options = { ...(hall && { hall }), ...(houses && { houses }) }
  if (haveOffices(groups)) {
    const declared = checkedOffices(groups, options, withConsumption)
    return [{ declared, areaM2: total(declared.map(study => zoneIn(study).groups[0]!.area as number)) }]
  }
  const { declared, areas } = zoneOfGroups(groups, options)
  return [{ declared, areaM2: total(areas) }]
}

/** The generations that homes name. The names in `officeEquipment` are those of one zone. */
const namesIn = (study: Declared): readonly string[] => 'installation' in study ? [...generationsOf(study).keys()] : []
interface Placed { readonly use: number, readonly path: string, readonly study: Declared }
type Installed = { readonly dh?: { readonly comfortProfile?: string }, readonly thc?: { readonly comparisonProfile?: string } }
/** Whether the DH and the Cep of a study follow the text. */
function asPublished(study: Declared): readonly boolean[] {
  const own = equipmentOf(study), { dh, thc } = 'installation' in study ? study.installation.house as Installed : {}
  return (own ? [own.comfortProfile, own.energyProfile] : [dh?.comfortProfile, thc?.comparisonProfile]).map(profile => (profile ?? 'published') === 'published')
}
/** What the text calculates for the building as a whole, and this call does not: it adds up years that know nothing of each other (AMB-647). */
function checkApart(placed: readonly Placed[], withConsumption: boolean): void {
  for (const { use, path, study } of placed) {
    const others = placed.filter(other => other.use !== use), id = (one: Declared) => [zoneIn(one).id, ...zoneIn(one).groups.map(group => group.id)]
    check(!others.some(other => id(other.study).some(name => id(study).includes(name))), `${path}.building.zones[0].id`, 'Give each zone and each group of the building its own id.')
    check(!others.some(other => namesIn(other.study).some(name => namesIn(study).includes(name))), path, 'Two uses name the same generation. What serves several uses is not calculated yet (AMB-647). Give equipment that serves one use a name of its own.')
    const spaces = (one: Declared) => one.building.solarizedBuffers?.map(space => space.id) ?? []
    check(!others.some(other => spaces(other.study).some(name => spaces(study).includes(name))), `${path}.building.solarizedBuffers`, 'A sunlit space that touches several uses has a temperature that depends on all of them (Annexe III Eq. 108). It is not calculated for several uses (AMB-461).')
    check(same(asPublished(study), asPublished(placed[0]!.study)), path, 'All uses of a building are calculated in the same way: as published, or closest to official results.')
    if (withConsumption) checkConsumption(study, path, placed.filter(other => other.use === use).map(other => zoneIn(other.study).id))
  }
}
function checkConsumption(study: Declared, path: string, zones: readonly string[]): void {
  const own = equipmentOf(study), panels = own ? own.photovoltaic : 'installation' in study ? panelsIn(study) : undefined
  check(panels === undefined, own ? `${path}.officeEquipment.photovoltaic` : `${path}.installation.components`, 'Solar panels are set against what the whole building uses in each hour (Annexe III Eqs. 2519 and 2527, p. 1393). They are not calculated for several uses together yet (AMB-647).')
  const lifts = !own && 'installation' in study ? usesOf(study)?.installedUses?.lifts as { readonly zones?: readonly { readonly id: string }[] } | undefined : undefined
  check(!lifts?.zones || lifts.zones.every(({ id }) => zones.includes(id)), `${path}.installation.house.thc.installedUses.lifts`, 'A lift that serves several uses makes the trips of all of them (Annexe III Eqs. 2294 to 2296, p. 1306). It is not calculated for several uses together yet (AMB-647).')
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
  checkApart(placed, withConsumption)
  return uses.map(({ id, zones: given }, u) => ({ id, zones: given, usage: usages[u]!, areaM2: total(zones[u]!.map(({ areaM2 }) => areaM2)) }))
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

/**
 * Calculate a building with several uses of which each has its own equipment, from the studies of each use: the DH of each group, and Cep and Cep,nr of the
 * building (AMB-647). Each use is declared as a building of its own, and can be homes, offices, teaching, a school canteen or a sports hall. Refused are solar
 * panels, and what serves several uses. Without `indicators`, DH and both Cep are calculated. Bbio is that of `simulateBbioParts`.
 */
export async function simulateUses(uses: readonly UseOfBuilding[], { indicators = ['dh', 'finalEnergy', 'cep', 'cepNr'], onProgress, ...options }: UsesOptions = {}): Promise<UsesReport> {
  const checked = checkedUses(uses, asksConsumption(indicators)), areaM2 = total(checked.map(use => use.areaM2)), parts = checked.map(use => use.areaM2 / areaM2), maxima = maximaOf(uses, parts)
  const reports: ReportOfUse[] = []
  for (const { zones, ...use } of checked) {
    const asked = { ...options, indicators, ...(onProgress && { onProgress: (progress: Progress) => onProgress(progress, use.id) }) }
    const [{ groups, ...one }] = zones as [ZoneOfUse]
    const { zones: all, ...whole } = zones.length === 2 ? await simulateZonesOfGroups(zones, asked) : await simulateGroups(groups, { ...asked, ...one }).then(report => ({ ...report, zones: [report] }))
    reports.push({ ...use, zones: all, ...measuresTogether([whole], [1]) })
  }
  return { version, climate: reports[0]!.zones[0]!.climate, areaM2, uses: reports, ...measuresTogether(reports, parts), ...maxima }
}
