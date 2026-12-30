// The summer comfort and the consumption of offices or higher education in several groups that share the air of one zone (AMB-481, AMB-490).
import { checkIndicators, type GroupsOptions, type GroupsReport } from './groups.js'
import type { OfficeResults } from './report.js'
import { together } from './zones.js'
import type { BioclimaticDeclaration } from './house.js'
import { check, same } from './common-plant.js'
import { version } from './simulate.js'
import { bioclimaticDeclaration, planOf, type Study } from './study.js'
import { yearsTogether } from './years-together.js'
import { UsageType } from './method/core/building/types.js'
import type { OfficeBalancedUnit } from './method/core/ventilation/office-ventilation.js'
import { runGroupsOfZone } from './method/simulation/shared-zone-dh.js'

const isOffice = (study: Study) => { const plan = planOf(study); return plan.kind === 'bioclimatic' && plan.office !== undefined }
/** Whether one of these studies is of offices with their equipment. */
export const haveOffices = (studies: readonly Study[]) => Array.isArray(studies) && studies.some(isOffice)

const zoneOf = ({ building }: BioclimaticDeclaration) => building.zones[0]!, groupOf = (study: BioclimaticDeclaration) => zoneOf(study).groups[0]!
/** The uses that this calculates (AMB-481). */
const calculated: ReadonlySet<UsageType> = new Set([UsageType.OFFICE, UsageType.HIGHER_EDUCATION])
/** What a zone has only once, with the place in a study where it stands. */
const once: readonly (readonly [path: string, of: (study: BioclimaticDeclaration) => unknown, message: string])[] = [
  ['building', ({ building }) => [building.id, building.location], 'The groups belong to one building, in one place.'],
  ['building.zones[0].id', study => zoneOf(study).id, 'The groups belong to one zone. Give its id in each study.'],
  ['building.zones[0].usage', study => zoneOf(study).usage, 'A zone has one use (Annexe III Tableau 4).'],
  ['building.zones[0].isCooled', study => zoneOf(study).isCooled, 'A zone is cooled or not as a whole (Annexe III Tableau 4).'],
  ['building.zones[0].infiltrationGeometry', study => zoneOf(study).infiltrationGeometry, 'A zone has one height (Annexe III p. 143).'],
  ['building.envelope.q4PaSurf', ({ building }) => [building.envelope.q4PaSurf, building.zones[0]!.effectiveQ4PaSurf], 'A zone has one air permeability (Annexe III Tableau 21).'],
  ['officeEquipment', ({ officeEquipment: own }) => [own?.floorAboveGround, own?.windExposure, own?.comfortProfile ?? 'published'], 'A zone has one floor height, one exposure to wind and one way of calculating.'],
  ['dhFiling', ({ dhFiling }) => dhFiling && [dhFiling.permitDepositDate, dhFiling.category], 'The groups have one permit and one category of external constraint.']
]

function declarationsOf(studies: readonly Study[]): readonly BioclimaticDeclaration[] {
  studies.forEach((study, i) => check(isOffice(study), `groups[${i}]`, 'All groups of a zone are offices or higher education with their officeEquipment, or all are homes.'))
  const declared = studies.map(bioclimaticDeclaration), [first] = declared as [BioclimaticDeclaration]
  declared.forEach((study, i) => {
    check(calculated.has(zoneOf(study).usage), `groups[${i}].building.zones[0].usage`, 'Several groups are calculated for offices (use 3) and higher education (use 7), not for schools yet.')
    check(studies.length === 1 || zoneOf(study).infiltrationGeometry, `groups[${i}].building.zones[0].infiltrationGeometry`, 'Give the height of the zone. That of one group does not say it.')
    for (const [path, of, message] of once) check(same(of(study), of(first)), `groups[${i}].${path}`, message)
    check(studies[i]!.climate === studies[0]!.climate, `groups[${i}].climate`, 'The groups have one climate.')
  })
  const ids = declared.map(study => groupOf(study).id)
  check(new Set(ids).size === ids.length, 'groups', 'Give each group its own id.')
  checkSharedUnits(declared)
  return declared
}

/** AMB-486: the groups of one ventilation unit declare the same machine, each with its own outlets and ducts. */
function checkSharedUnits(declared: readonly BioclimaticDeclaration[]) {
  const units = declared.map(({ officeEquipment }) => { const unit = officeEquipment?.ventilation.unit; return unit === 'NONE' ? undefined : unit })
  units.forEach((unit, i) => {
    if (unit?.sharedAs === undefined) return
    const path = `groups[${i}].officeEquipment.ventilation.unit`, others = units.filter((other, k) => k !== i && other?.sharedAs === unit.sharedAs)
    check(others.length > 0, path + '.sharedAs', 'No other group of the zone has a unit with this name.')
    const machine = (whole: OfficeBalancedUnit) => ({ ...whole, supply: undefined, extract: undefined })
    check(others.every(other => same(machine(other!), machine(unit))), path, 'The groups of one unit declare the same machine. Only their outlets and ducts are their own.')
  })
}

/** AMB-490: what the consumption of several groups still leaves out. Each group has heaters and tanks of its own. */
function checkConsumption(declared: readonly BioclimaticDeclaration[]) {
  if (declared.length === 1) return
  declared.forEach(({ officeEquipment: own }, i) => {
    const path = `groups[${i}].officeEquipment`
    check(own?.lifts === undefined, path + '.lifts', 'The lifts of several groups are not calculated yet.')
    check(own?.photovoltaic === undefined, path + '.photovoltaic', 'The solar panels of several groups are not calculated yet.')
    check(own?.hotWater?.kind !== 'NONE_IN_THE_PROJECT', path + '.hotWater', 'The text assumes one tank for a building without hot water, and its part for each of several groups is not calculated yet.')
    check(same(own?.carParks, declared[0]!.officeEquipment?.carParks), path + '.carParks', 'All groups name the same car parks. Each carries its part by floor area.')
  })
}

/** @internal The years of all groups of a zone of offices, hour by hour. Each has its own DH, and the air of the others where the balance of the zone brings it. */
export async function simulateOfficeGroups(studies: readonly Study[], { hall, houses, onProgress, indicators = ['dh'], ...options }: GroupsOptions): Promise<GroupsReport> {
  checkIndicators(indicators)
  check(hall === undefined, 'hall', 'A group with rooms as the hall is not calculated. Leave this out, and a hall without walls or volume mixes the air.')
  check(houses === undefined, 'houses', 'Offices and higher education have no houses.')
  const declared = declarationsOf(studies)
  if (indicators.some(key => key !== 'dh')) checkConsumption(declared)
  const groups = await yearsTogether(studies, { ...options, indicators }, { word: 'group', ids: declared.map(study => groupOf(study).id), homes: declared.map(() => 1), run: years => runGroupsOfZone(years),
    // All are in the same hour, so the first tells how far they are.
    groupOf: () => ({}), beside: () => ({}), progressOf: i => i === 0 ? onProgress : undefined })
  const areas = declared.map(study => groupOf(study).area as number), areaM2 = areas.reduce((sum, area) => sum + area, 0), parts = areas.map(area => area / areaM2)
  const of = <Key extends 'finalEnergy' | 'cep' | 'cepNr'>(key: Key) => groups.map(({ office, [key]: refused }) => office?.[key] ?? refused) as readonly OfficeResults[Key][]
  // Each group has its Cep over its own area. That of the zone is the amounts of all over all areas (Annexe III Eqs. 2412 to 2414 and 2494 to 2496).
  const whole = { finalEnergy: together(of('finalEnergy'), areas.map(() => 1)), cep: together(of('cep'), parts), cepNr: together(of('cepNr'), parts) }
  return { version, climate: groups[0]!.climate, areaM2, homes: 0, ...Object.fromEntries(Object.entries(whole).filter(([, measure]) => measure !== undefined)),
    // Of the ceilings, only that of DH belongs to a group (Annexe III p. 1379).
    groups: groups.map(({ limits: { dh }, ...report }) => ({ ...report, limits: dh === undefined ? {} : { dh } })) }
}
