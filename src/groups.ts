import { version, type SimulationOptions } from './simulate.js'
import { bioclimaticDeclaration, declaration, planOf, type Study } from './study.js'
import { check, checkSettle, same, type SettleOption } from './common-plant.js'
import type { StudyDeclaration } from './house.js'
import type { Indicator, Report } from './report.js'
import { together, type BuildingMeasure } from './zones.js'
import { UsageType } from './method/core/building/types.js'
import { isForOneHouse, type DhComparisonProfile } from './method/simulation/dh-comparison.js'
import { total, yearsOfGroups, zoneOf, type ZoneOfGroups } from './groups-together.js'
import { haveOffices, simulateOfficeGroups } from './office-groups.js'

export interface GroupsOptions extends Omit<SimulationOptions, 'onIndicator' | 'heatBudget' | 'heatBudgetDays'>, SettleOption {
  /** The group that is itself the hall of the homes (Annexe III p. 133). Without one, a hall without walls or volume mixes the air. */
  readonly hall?: { readonly groupId: string }
  /** The number of houses that each study stands for, in the same order, when it is a mean house. Flats say it themselves. */
  readonly houses?: readonly number[]
}

/** The thermal groups of one zone of homes (AMB-230, AMB-233) or of offices (AMB-481). DH has no value for the zone: each group has its own. */
export interface GroupsReport extends Pick<Report, 'version' | 'climate'> {
  /** The living area of the zone in m², or the useful area of offices, and its number of homes: 0 for offices. */
  readonly areaM2: number
  readonly homes: number
  /** The report of each group, in the order in which they were given. Its study is one part of a zone, and not a building of its own. */
  readonly groups: readonly Report[]
  /** The consumption of the whole zone. That of each group is in its report. */
  readonly finalEnergy?: BuildingMeasure<'kWh/year'>
  readonly cep?: BuildingMeasure<'kWhep/m²/year'>
  readonly cepNr?: BuildingMeasure<'kWhep/m²/year'>
}

const groupOf = (study: StudyDeclaration) => zoneOf(study).groups[0]!
type SummerPlace = { readonly siteAltitude?: unknown, readonly floorAboveGround?: unknown, readonly windExposure?: unknown, readonly comfortProfile?: unknown }
const summerOf = ({ installation }: StudyDeclaration) => (installation.house as { dh?: SummerPlace }).dh ?? {}

/** What a zone has only once, with the place in a study where it stands. */
const once: readonly (readonly [path: string, of: (study: StudyDeclaration) => unknown, message: string])[] = [
  ['building', ({ building }) => [building.id, building.location], 'The groups belong to one building, in one place.'],
  ['building.zones[0].id', study => zoneOf(study).id, 'The groups belong to one zone. Give its id in each study.'],
  ['building.zones[0].usage', study => zoneOf(study).usage, 'All homes of a zone are flats, or all are houses.'],
  ['building.zones[0].isCooled', study => zoneOf(study).isCooled, 'A zone is cooled or not as a whole (Annexe III Tableau 4).'],
  ['building.zones[0].infiltrationGeometry', study => zoneOf(study).infiltrationGeometry, 'A zone has one height, and air can cross its homes in winter or not (Annexe III p. 143).'],
  ['building.envelope.q4PaSurf', ({ building }) => [building.envelope.q4PaSurf, building.zones[0]!.effectiveQ4PaSurf], 'A zone has one air permeability (Annexe III Tableau 21).'],
  ['building.zones[0].groups[0]', study => [groupOf(study).heatingSetpoint, groupOf(study).coolingSetpoint], 'A zone has one pair of setpoints.'],
  ['installation.house.dh', study => [summerOf(study).siteAltitude, summerOf(study).floorAboveGround, summerOf(study).windExposure, summerOf(study).comfortProfile],
    'A zone has one altitude, one floor height, one exposure to wind and one way of calculating.'],
  ['installation.house.thc.comparisonProfile', ({ installation }) => (installation.house as { thc?: { comparisonProfile?: unknown } }).thc?.comparisonProfile, 'A zone has one way of calculating.'],
  ['permitDepositDate', study => [study.permitDepositDate, study.cep?.edition], 'The groups have one permit and one edition of the regulation.']
]

const withBbioOnly: ReadonlySet<UsageType> = new Set([UsageType.SPORTS_FACILITY, UsageType.SCHOOL_CANTEEN_ONE_MEAL, UsageType.SCHOOL_CANTEEN_THREE_MEALS])
/** @internal The groups of one zone, each declared as the only group of its study. */
export function declarationsOf(studies: readonly Study[]): readonly StudyDeclaration[] {
  check(Array.isArray(studies) && studies.length > 0, 'groups', 'Give the study of each group of the zone.')
  studies.forEach((study, i) => {
    if (planOf(study).kind === 'house') return
    check(!bioclimaticDeclaration(study).building.zones.some(({ usage }) => withBbioOnly.has(usage)), `groups[${i}].building.zones[0].usage`, 'Sports halls (use 25) and school canteens (uses 26 and 27) have a Bbio only. Give simulateGroups offices, higher education or homes.')
    check(false, `groups[${i}]`, 'Each group needs its installed equipment.')
  })
  const declared = studies.map(declaration) as StudyDeclaration[], [first] = declared as [StudyDeclaration]
  declared.forEach((study, i) => {
    const at = `groups[${i}]`
    check(study.building.zones.length === 1 && zoneOf(study).groups.length === 1, `${at}.building.zones`, 'Each study holds one group, as the only one of its zone.')
    check([UsageType.SINGLE_FAMILY_HOUSE, UsageType.COLLECTIVE_HOUSING].includes(zoneOf(study).usage) && zoneOf(study).dwellingInfo, `${at}.building.zones[0].usage`, 'Only homes are calculated here.')
    check(!isForOneHouse(summerOf(study).comfortProfile as DhComparisonProfile | undefined), `${at}.installation.house.dh.comfortProfile`, 'This way of calculating is for one house alone.')
    for (const [path, of, message] of once) check(same(of(study), of(first)), `${at}.${path}`, message)
    check(studies[i]!.climate === studies[0]!.climate, `${at}.climate`, 'The groups have one climate.')
  })
  const ids = declared.map(study => groupOf(study).id)
  check(new Set(ids).size === ids.length, 'groups', 'Give each group its own id.')
  return declared
}

/** The homes of each group. A study of flats counts them. A study of houses is one house, or the mean one of `houses`. */
function homesOf(declared: readonly StudyDeclaration[], houses: GroupsOptions['houses']): readonly number[] {
  check(houses === undefined || (Array.isArray(houses) && houses.length === declared.length && houses.every(count => Number.isSafeInteger(count) && count > 0)),
    'houses', 'Give a whole number of houses for each study.')
  return declared.map((study, i) => {
    const { usage, dwellingInfo } = zoneOf(study), own = dwellingInfo!.numberOfDwellings
    check(houses === undefined || usage === UsageType.SINGLE_FAMILY_HOUSE, 'houses', 'Flats give their number in their own study.')
    return houses === undefined ? own : houses[i]!
  })
}

/** Of the ceilings, only that of DH belongs to a group (Annexe III p. 1379). The others are those of the building. */
const onlyDhLimit = ({ limits: { dh }, ...report }: Report): Report => ({ ...report, limits: dh === undefined ? {} : { dh } })

const calculated: readonly Indicator[] = ['dh', 'finalEnergy', 'cep', 'cepNr']
/** @internal */
export function checkIndicators(indicators: readonly Indicator[]): void {
  check(Array.isArray(indicators) && indicators.length > 0 && new Set(indicators).size === indicators.length && indicators.every(key => calculated.includes(key)), 'indicators',
    'Select from dh, finalEnergy, cep and cepNr. Bbio is that of the whole zone. Take it from the study of the envelope, which holds all its groups.')
}
/** @internal A zone with its homes and floor areas, after checking what its groups say of it. */
export function zoneOfGroups(studies: readonly Study[], { hall, houses }: Pick<GroupsOptions, 'hall' | 'houses'>): ZoneOfGroups {
  const declared = declarationsOf(studies), ids = declared.map(study => groupOf(study).id), homes = homesOf(declared, houses)
  check(hall === undefined || (studies.length > 1 && ids.includes(hall.groupId)), 'hall.groupId', 'The hall is one of at least two groups of the zone.')
  return { studies, declared, ids, homes, areas: declared.map((study, i) => groupOf(study).area as number * (houses === undefined ? 1 : homes[i]!)), ...(hall && { hallGroupId: hall.groupId }) }
}

/**
 * Calculate the thermal groups of a zone of homes, from one study for each group: the summer comfort of each, and the consumption of all together. Air passes
 * between them in every hour, through the hall (Annexe III pp. 133 and 134). Each study declares its group as the only one of the zone, with its own
 * homes and the equipment of its mean home. Without `indicators`, only DH is calculated. Bbio is that of the whole zone, in a study of its own.
 * The groups can also be offices, a school or higher education with their `officeEquipment`. Each has its consumption in `office` of its report.
 */
export async function simulateGroups(studies: readonly Study[], { hall, houses, settle, ...options }: GroupsOptions = {}): Promise<GroupsReport> {
  if (haveOffices(studies)) return simulateOfficeGroups(studies, { ...options, ...(hall && { hall }), ...(houses && { houses }) })
  const { indicators = ['dh'] } = options
  checkIndicators(indicators)
  checkSettle(settle)
  const zone = zoneOfGroups(studies, { ...(hall && { hall }), ...(houses && { houses }) })
  return reportOfZone(zone, (await yearsOfGroups([zone], { ...options, indicators }))[0]!)
}

/** @internal The results of a zone from those of its groups. */
export function reportOfZone({ homes, areas }: ZoneOfGroups, groups: readonly Report[]): GroupsReport {
  const parts = areas.map(area => area / total(areas))
  // The final energy of a group is that of its mean home (AMB-180). Cep is an amount for each m² (Annexe III Eqs. 2412 to 2426).
  const whole = { finalEnergy: together(groups.map(group => group.finalEnergy), homes), cep: together(groups.map(group => group.cep), parts), cepNr: together(groups.map(group => group.cepNr), parts) }
  return { version, climate: groups[0]!.climate, areaM2: total(areas), homes: total(homes), groups: groups.map(onlyDhLimit), ...Object.fromEntries(Object.entries(whole).filter(([, measure]) => measure !== undefined)) }
}
