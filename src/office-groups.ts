// The summer comfort and the consumption of offices, schools or higher education in several groups that share the air of one zone (AMB-481, AMB-490).
import { checkIndicators, type GroupsOptions, type GroupsReport } from './groups.js'
import type { OfficeResults } from './report.js'
import { together } from './zones.js'
import type { BioclimaticDeclaration } from './house.js'
import { check, same } from './common-plant.js'
import { version } from './simulate.js'
import { bioclimaticDeclaration, planOf, type Study } from './study.js'
import { yearsTogether } from './years-together.js'
import { assumedOfficeTanks, type OfficeElectricTanks } from './method/simulation/office-hot-water.js'
import type { OfficeHeating } from './method/simulation/office-heating.js'
import { sharedHeatersOf } from './method/simulation/shared-heaters-of-offices.js'
import { networksIn, type PlaceOnPlant, type SharedByUses } from './uses-on-one-plant.js'
import { idleSharesOf } from './method/core/thermal-model/zones-on-one-plant.js'
import type { OnCommonPlant } from './method/simulation/office-common-plant.js'
import type { AmongGroups } from './method/simulation/shared-plant-of-offices.js'
import { unitsOf, type OfficeBalancedUnit } from './method/core/ventilation/office-ventilation.js'
import { firstHourOfZone, runGroupsOfZone, type GroupYear } from './method/simulation/shared-zone-dh.js'
import { annexEditionOf } from './method/core/regulatory/annex-edition.js'
import type { Kelvin } from './method/utils/units.js'
import { SimulationDiagnostics } from './method/validation/invariants/invariant-violation-log.js'
import { weatherFor } from './climate.js'
import { beginOfficeDh } from './office-dh.js'
import { beginOfficeEnergy } from './office-energy.js'

const isOffice = (study: Study) => { const plan = planOf(study); return plan.kind === 'bioclimatic' && plan.office !== undefined }
/** Whether one of these studies is of offices with their equipment. */
export const haveOffices = (studies: readonly Study[]) => Array.isArray(studies) && studies.some(isOffice)

const zoneOf = ({ building }: BioclimaticDeclaration) => building.zones[0]!, groupOf = (study: BioclimaticDeclaration) => zoneOf(study).groups[0]!
/** What a zone has only once, with the place in a study where it stands. */
const once: readonly (readonly [path: string, of: (study: BioclimaticDeclaration) => unknown, message: string])[] = [
  ['building', ({ building }) => [building.id, building.location], 'The groups belong to one building, in one place.'],
  ['building.zones[0].id', study => zoneOf(study).id, 'The groups belong to one zone. Give its id in each study.'],
  ['building.zones[0].usage', study => zoneOf(study).usage, 'A zone has one use (Annexe III Tableau 4).'],
  ['building.zones[0].infiltrationGeometry', study => zoneOf(study).infiltrationGeometry, 'A zone has one height (Annexe III p. 143).'],
  ['building.envelope.q4PaSurf', ({ building }) => [building.envelope.q4PaSurf, building.zones[0]!.effectiveQ4PaSurf], 'A zone has one air permeability (Annexe III Tableau 21).'],
  ['officeEquipment', ({ officeEquipment: own }) => [own?.floorAboveGround, own?.windExposure, own?.comfortProfile ?? 'published', own?.energyProfile ?? 'published'], 'A zone has one floor height, one exposure to wind and one way of calculating.'],
  ['dhFiling', ({ dhFiling }) => dhFiling && [dhFiling.permitDepositDate, dhFiling.category], 'The groups have one permit and one category of external constraint.']
]

function declarationsOf(studies: readonly Study[]): readonly BioclimaticDeclaration[] {
  studies.forEach((study, i) => check(isOffice(study), `groups[${i}]`, 'All groups of a zone are offices, a school or higher education with their officeEquipment, or all are homes.'))
  const declared = studies.map(bioclimaticDeclaration), [first] = declared as [BioclimaticDeclaration]
  declared.forEach((study, i) => {
    check(studies.length === 1 || zoneOf(study).infiltrationGeometry, `groups[${i}].building.zones[0].infiltrationGeometry`, 'Give the height of the zone. That of one group does not say it.')
    for (const [path, of, message] of once) check(same(of(study), of(first)), `groups[${i}].${path}`, message)
    check(studies[i]!.climate === studies[0]!.climate, `groups[${i}].climate`, 'The groups have one climate.')
  })
  const ids = declared.map(study => groupOf(study).id)
  check(new Set(ids).size === ids.length, 'groups', 'Give each group its own id.')
  checkSharedUnits(declared)
  checkWithoutHotWater(declared)
  checkSharedPlants(declared)
  return declared
}

/** AMB-486: the groups of one ventilation unit declare the same machine, each with its own outlets and ducts. */
function checkSharedUnits(declared: readonly BioclimaticDeclaration[]) {
  const units = declared.flatMap(({ officeEquipment }, group) => officeEquipment ? unitsOf(officeEquipment.ventilation).map((unit, place) => ({ group, place, unit })) : [])
  units.forEach(({ group, place, unit }) => {
    if (unit.sharedAs === undefined) return
    const path = `groups[${group}].officeEquipment.ventilation.${place === 0 ? 'unit' : `otherUnits[${place - 1}]`}`, others = units.filter(other => other.group !== group && other.unit.sharedAs === unit.sharedAs)
    check(others.length > 0, path + '.sharedAs', 'No other group of the zone has a unit with this name.')
    const machine = (whole: OfficeBalancedUnit) => ({ ...whole, supply: undefined, extract: undefined })
    check(others.every(other => same(machine(other.unit), machine(unit))), path, 'The groups of one unit declare the same machine. Only their outlets and ducts are their own.')
  })
}

const nameOfTanks = ({ officeEquipment: own }: BioclimaticDeclaration) => own?.hotWater?.kind === 'ELECTRIC_TANKS' ? own.hotWater.sharedAs : undefined
const heatersOf = ({ officeEquipment: own }: BioclimaticDeclaration) => sharedHeatersOf(own?.heating as OfficeHeating | undefined), nameOfHeaters = (study: BioclimaticDeclaration) => heatersOf(study)?.name
/** AMB-492: the groups of common tanks describe the same tanks, each with its own taps and pipes. Those of common heaters give the same power. */
const plants = [
  { path: 'hotWater', name: nameOfTanks, common: ({ officeEquipment: own }: BioclimaticDeclaration) => { const tanks = own!.hotWater as OfficeElectricTanks; return { ...tanks, taps: undefined, needAreaM2: undefined, pipes: tanks.pipes?.temperatureC } },
    message: 'The groups of common tanks describe the same tanks, with water that leaves them at the same temperature. Only their taps and the rest of their pipes are their own.' },
  { path: 'heating', name: nameOfHeaters, common: (study: BioclimaticDeclaration) => heatersOf(study)!.nominalPowerW, message: 'The groups of common heaters give the same power: that of all of them together.' }
] as const
function checkSharedPlants(declared: readonly BioclimaticDeclaration[]) {
  for (const { path, name, common, message } of plants) declared.forEach((study, i) => {
    if (name(study) === undefined) return
    const at = `groups[${i}].officeEquipment.${path}`, others = declared.filter((other, k) => k !== i && name(other) === name(study))
    check(others.length > 0, at + '.sharedAs', 'No other group of the zone has equipment with this name.')
    check(others.every(other => same(common(other), common(study))), at, message)
  })
}

/** §9.24 is about a building without hot water, so all of its groups have none, and its tanks serve all of them. */
function checkWithoutHotWater(declared: readonly BioclimaticDeclaration[]) {
  const tanks = declared.map(({ officeEquipment: own }) => own?.hotWater), without = tanks.filter(own => own?.kind === 'NONE_IN_THE_PROJECT')
  if (declared.length === 1 || !without.length) return
  check(without.length === tanks.length && tanks.every(own => same(own, tanks[0])), 'groups', "Hot water that is 'NONE_IN_THE_PROJECT' counts for the whole building (Annexe III §9.24). Give it to every group, with the same storeyAreasM2 of the zone.")
  const areaM2 = declared.reduce((sum, study) => sum + (groupOf(study).area as number), 0)
  try { assumedOfficeTanks(areaM2, without[0]!.storeyAreasM2) } catch (error) { check(false, 'groups[0].officeEquipment.hotWater.storeyAreasM2', error instanceof Error ? error.message : String(error)) }
}

/** What a building or a zone has once: every group describes it in the same words, and carries its part (AMB-490 and AMB-493). */
function checkConsumption(declared: readonly BioclimaticDeclaration[]) {
  if (declared.length === 1) return
  declared.forEach(({ officeEquipment: own }, i) => {
    const path = `groups[${i}].officeEquipment`
    check(same(own?.lifts, declared[0]!.officeEquipment?.lifts), path + '.lifts', 'A lift serves the whole zone. All groups name the same lifts, and each carries its part by floor area.')
    check(same(own?.photovoltaic, declared[0]!.officeEquipment?.photovoltaic), path + '.photovoltaic', 'The solar panels serve the whole building. All groups name the same panels, and each gets its part by what it uses.')
    check(same(own?.carParks, declared[0]!.officeEquipment?.carParks), path + '.carParks', 'All groups name the same car parks. Each carries its part by floor area.')
  })
}

/** The place of a group on a plant that other uses have too, as if it were one home in a building of its own. */
function onPlantOf({ machines, areaM2, networks, season }: PlaceOnPlant, study: BioclimaticDeclaration, area: number): OnCommonPlant {
  const ofStudy = networksIn(study, area), own = season(ofStudy.coolingM2 !== undefined)
  return { machines, zone: { homes: 1, homesTogether: 1, areaShare: area / areaM2, idle: idleSharesOf(ofStudy, networks), withUses: true }, ...(own && { season: own }) }
}

/** What each group shares with the others (AMB-492 and AMB-493). A group alone shares nothing. */
function sharedBy(declared: readonly BioclimaticDeclaration[], withPanels: boolean, beyond?: SharedByUses): readonly (AmongGroups | undefined)[] {
  const { panels: ofUses, plant } = beyond ?? {}
  if (declared.length === 1 && !ofUses && !plant) return [undefined]
  const areas = declared.map(study => groupOf(study).area as number), sum = (on: (k: number) => boolean) => areas.reduce((total, area, k) => on(k) ? total + area : total, 0)
  const on = (names: readonly (string | undefined)[], i: number) => names[i] === undefined ? areas[i]! : sum(k => names[k] === names[i])
  const tanks = declared.map(study => study.officeEquipment?.hotWater?.kind === 'NONE_IN_THE_PROJECT' ? 'assumed' : nameOfTanks(study)), heaters = declared.map(nameOfHeaters), uses = declared.map((): number[] => [])
  ofUses?.own.push(...uses)
  return declared.map((_, i) => ({ zoneAreaM2: sum(() => true), onTanksM2: on(tanks, i), onHeatersM2: heaters[i] === undefined ? areas[i]! : areas.reduce((total, area, k) => heaters[k] === heaters[i] ? total + area * heatersOf(declared[k]!)!.part : total, 0), ...(withPanels && { panels: { own: uses[i]!, others: [...uses.filter((_uses, k) => k !== i), ...(ofUses ? [ofUses.others] : [])], areaM2: ofUses?.areaM2 ?? sum(() => true) } }), ...(plant && { plant: onPlantOf(plant, declared[i]!, areas[i]!) }) }))
}

/** @internal The declarations of the groups of a zone of offices, once all is checked that they have to say together. */
export function checkedOffices(studies: readonly Study[], { hall, houses }: Pick<GroupsOptions, 'hall' | 'houses'>, withConsumption: boolean): readonly BioclimaticDeclaration[] {
  check(houses === undefined, 'houses', 'Offices, schools and higher education have no houses.')
  const declared = declarationsOf(studies)
  check(hall === undefined || (declared.length > 1 && declared.some(study => groupOf(study).id === hall.groupId)), 'hall.groupId', 'The hall is one of at least two groups of the zone.')
  if (withConsumption) checkConsumption(declared)
  return declared
}

const alongside = <R extends { readonly endAir: Kelvin }>(ids: readonly string[], years: readonly GroupYear<R>[]) => years.map((year, i) => ({ groupId: ids[i]!, homes: 1, year, endAir: ({ endAir }: R) => endAir, within: <T>(body: () => T) => body() }))
/** @internal Begins the years of all groups of a zone for one figure and stops after the first hour, as `startYear` does for one study. The Cep needs the DH too, for the lump sum for cooling. `beyond`: as in `simulateOfficeGroups`. */
export function startOffices(studies: readonly Study[], options: Pick<GroupsOptions, 'hall' | 'houses'>, indicator: 'dh' | 'cep', beyond?: SharedByUses): void {
  const declared = checkedOffices(studies, options, indicator === 'cep'), among = sharedBy(declared, false, beyond), ids = declared.map(study => groupOf(study).id)
  const members = studies.map((study, i) => {
    const state = planOf(study)
    if (state.kind !== 'bioclimatic' || state.office === undefined) throw new Error('A study without equipment has no DH and no Cep.')
    return { plan: state.office, building: state.prepared.building, weather: weatherFor(study.climate), edition: annexEditionOf(state.input.dhFiling?.permitDepositDate), ...(among[i] && { among: among[i] }) }
  })
  new SimulationDiagnostics().run(() => {
    if (indicator === 'cep') firstHourOfZone(alongside(ids, members.map(({ plan, ...own }) => beginOfficeEnergy(plan.equipment, own))), options.hall?.groupId)
    firstHourOfZone(alongside(ids, members.map(({ plan, ...own }) => beginOfficeDh(plan, own))), options.hall?.groupId)
  })
}

/** @internal The years of all groups of a zone of offices, hour by hour. Each has its own DH, and the air of the others where the balance of the zone brings it. */
export async function simulateOfficeGroups(studies: readonly Study[], { hall, houses, onProgress, indicators = ['dh'], ...options }: GroupsOptions, beyond?: SharedByUses): Promise<GroupsReport> {
  checkIndicators(indicators)
  const declared = checkedOffices(studies, { ...(hall && { hall }), ...(houses && { houses }) }, indicators.some(key => key !== 'dh'))
  const among = sharedBy(declared, declared[0]!.officeEquipment?.photovoltaic !== undefined, beyond)
  const groups = await yearsTogether(studies, { ...options, indicators }, { word: 'group', ids: declared.map(study => groupOf(study).id), homes: declared.map(() => 1), run: (years, name) => beyond?.plant ? beyond.plant.run(name, years, [{ places: years.map((_, i) => i), ...(hall && { hallGroupId: hall.groupId }) }]) : runGroupsOfZone(years, hall?.groupId),
    // All are in the same hour, so the first tells how far they are.
    groupOf: i => among[i] ? { office: among[i] } : {}, beside: () => ({}), progressOf: i => i === 0 ? onProgress : undefined })
  const areas = declared.map(study => groupOf(study).area as number), areaM2 = areas.reduce((sum, area) => sum + area, 0), parts = areas.map(area => area / areaM2)
  const of = <Key extends 'finalEnergy' | 'cep' | 'cepNr'>(key: Key) => groups.map(({ office, [key]: refused }) => office?.[key] ?? refused) as readonly OfficeResults[Key][]
  // Each group has its Cep over its own area. That of the zone is the amounts of all over all areas (Annexe III Eqs. 2412 to 2414 and 2494 to 2496).
  const whole = { finalEnergy: together(of('finalEnergy'), areas.map(() => 1)), cep: together(of('cep'), parts), cepNr: together(of('cepNr'), parts) }
  return { version, climate: groups[0]!.climate, areaM2, homes: 0, ...Object.fromEntries(Object.entries(whole).filter(([, measure]) => measure !== undefined)),
    // Of the ceilings, only that of DH belongs to a group (Annexe III p. 1379).
    groups: groups.map(({ limits: { dh }, ...report }) => ({ ...report, limits: dh === undefined ? {} : { dh } })) }
}
