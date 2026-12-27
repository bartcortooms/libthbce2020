import { simulateBeside, version, type SimulationOptions } from './simulate.js'
import { declaration, planOf, type Study } from './study.js'
import { HouseInputError } from './input.js'
import type { StudyDeclaration } from './house.js'
import type { Indicator, Report } from './report.js'
import { generationsOf, needsYear, together, usesOf, type BuildingMeasure } from './zones.js'
import type { GroupOfZone, YearTogether } from './method/authoring/residential-composed-evaluation.js'
import { UsageType } from './method/core/building/types.js'
import { OccupancyCalculator } from './method/core/internal-gains/occupancy-calculator.js'
import { ConsumerInputError } from './method/composition/consumer-input.js'
import { ALL_HYPOTHESES } from './method/simulation/dh-comparison.js'
import { runGroupsOfZone, type GroupInZone } from './method/simulation/shared-zone-dh.js'
import { withInvariantViolationScope } from './method/validation/invariants/invariant-violation-log.js'

export interface GroupsOptions extends Omit<SimulationOptions, 'onIndicator' | 'heatBudget' | 'heatBudgetDays'> {
  /** The group that is itself the hall of the homes (Annexe III p. 133). Without one, a hall without walls or volume mixes the air. */
  readonly hall?: { readonly groupId: string }
  /** The number of houses that each study stands for, in the same order, when it is a mean house. Flats say it themselves. */
  readonly houses?: readonly number[]
}

/** The thermal groups of one zone of homes (AMB-230, AMB-233). DH has no value for the zone: each group has its own. */
export interface GroupsReport extends Pick<Report, 'version' | 'climate'> {
  /** The living area of the zone in m², and its number of homes. */
  readonly areaM2: number
  readonly homes: number
  /** The report of each group, in the order in which they were given. Its study is one part of a zone, and not a building of its own. */
  readonly groups: readonly Report[]
  /** The consumption of all homes of the zone. That of each group is in its report. */
  readonly finalEnergy?: BuildingMeasure<'kWh/year'>
  readonly cep?: BuildingMeasure<'kWhep/m²/year'>
  readonly cepNr?: BuildingMeasure<'kWhep/m²/year'>
}

function check(condition: unknown, path: string, message: string): asserts condition {
  if (!condition) throw new HouseInputError([{ code: 'INVALID_DECLARATION', path, message }])
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const zoneOf = ({ building }: StudyDeclaration) => building.zones[0]!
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
  ['permitDepositDate', study => [study.permitDepositDate, study.cep?.edition], 'The groups have one permit and one edition of the regulation.']
]

/** The groups of one zone, each declared as the only group of its study. */
function declarationsOf(studies: readonly Study[]): readonly StudyDeclaration[] {
  check(Array.isArray(studies) && studies.length > 0, 'groups', 'Give the study of each group of the zone.')
  studies.forEach((study, i) => check(planOf(study).kind === 'house', `groups[${i}]`, 'Each group needs its installed equipment.'))
  const declared = studies.map(declaration) as StudyDeclaration[], [first] = declared as [StudyDeclaration]
  declared.forEach((study, i) => {
    const at = `groups[${i}]`
    check(study.building.zones.length === 1 && zoneOf(study).groups.length === 1, `${at}.building.zones`, 'Each study holds one group, as the only one of its zone.')
    check([UsageType.SINGLE_FAMILY_HOUSE, UsageType.COLLECTIVE_HOUSING].includes(zoneOf(study).usage) && zoneOf(study).dwellingInfo, `${at}.building.zones[0].usage`, 'Only homes are calculated here.')
    check(!study.building.solarizedBuffers?.length, `${at}.building.solarizedBuffers`, 'A sunlit space can touch several groups. It is not calculated with them.')
    check(summerOf(study).comfortProfile !== ALL_HYPOTHESES, `${at}.installation.house.dh.comfortProfile`, 'This way of calculating is for one house alone.')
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

const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0)
/** The mean home of all groups together. The adults of the zone follow from it (Annexe III Eqs. 32 to 36). */
const meanHomeArea = (declared: readonly StudyDeclaration[], homes: readonly number[]) =>
  total(declared.map((study, i) => zoneOf(study).dwellingInfo!.averageDwellingArea * homes[i]!)) / total(homes)

type ResultOf<Year extends 'dh' | 'thc'> = Awaited<ReturnType<GroupOfZone[Year]>>
type Member<Result> = Parameters<YearTogether<Result>>[0]
interface Arrived<Result> { readonly group: GroupInZone<Result>, readonly resolve: (result: Result) => void, readonly reject: (error: unknown) => void }

const anotherFailed = () => new ConsumerInputError({ code: 'UNSUPPORTED_RESIDENTIAL_SCOPE', inputPaths: ['groups'],
  message: 'Another group of this zone cannot be calculated. The groups share their air, so none of them has a result.' })

/** Where the years of the groups wait until all are there. When one cannot come, no group has a result. */
class Meeting<Result> {
  readonly #arrived = new Map<number, Arrived<Result>>()
  #missing = false
  #failed: number | undefined
  constructor(private readonly name: 'Th-D' | 'Th-C', private readonly ids: readonly string[], private readonly homes: readonly number[], private readonly hallGroupId?: string) {}

  join(index: number): YearTogether<Result> {
    return ({ within, ...member }: Member<Result>) => new Promise((resolve, reject) => {
      const groupId = this.ids[index]!
      this.#arrived.set(index, { resolve, reject, group: { ...member, groupId, homes: this.homes[index]!,
        within: body => {
          try { return within(() => withInvariantViolationScope(`${this.name} annual year, group ${groupId}`, body)) } catch (error) { this.#failed = index; throw error }
        } } })
      this.#go()
    })
  }

  /** Tells the others that the study of a group ended. If its year never came, they need not wait for it. */
  left(index: number): void {
    if (this.#arrived.has(index)) return
    this.#missing = true
    this.#go()
  }

  #go(): void {
    const waiting = [...this.#arrived.values()]
    if (this.#missing) {
      for (const { reject } of waiting) reject(anotherFailed())
      return
    }
    if (waiting.length < this.ids.length) return
    try {
      const inOrder = this.ids.map((_, i) => this.#arrived.get(i)!)
      runGroupsOfZone(inOrder.map(({ group }) => group), this.hallGroupId).forEach((result, i) => inOrder[i]!.resolve(result))
    } catch (error) {
      for (const [i, { reject }] of this.#arrived) reject(this.#failed === undefined || this.#failed === i ? error : anotherFailed())
    }
  }
}

const ELECTRIC = 'DIRECT_JOULE_HEATING', connectionOf = (study: StudyDeclaration) => usesOf(study)?.seasonalNetworkConnections?.connection
/** Checks what the groups share for their consumption, and gives for each the groups that share its heating season (Annexe III Eqs. 839 and 840). */
function besideInSeason(declared: readonly StudyDeclaration[]): readonly (readonly number[])[] {
  const generations = declared.map(generationsOf), [first] = declared as [StudyDeclaration], uses = 'installation.house.thc.installedUses'
  declared.forEach((study, i) => {
    const at = `groups[${i}]`, [own, one] = [usesOf(study)?.installedUses, usesOf(first)?.installedUses]
    check(!study.installation.components.some(({ kind }) => kind === 'BUILDING_PHOTOVOLTAIC'), `${at}.installation.services.LOCAL_PRODUCTION`, 'Solar panels are not calculated with several groups yet.')
    check(same(own?.carParks, one?.carParks), `${at}.${uses}.carParks`, 'All groups name the same car parks. Each carries its part by floor area.')
    check(same(own?.lifts, one?.lifts), `${at}.${uses}.lifts`, 'All groups name all lifts of the building. Each carries its part.')
  })
  return declared.map((study, i) => declared.flatMap((other, k) => {
    const shared = k === i ? [] : [...generations[i]!].filter(([id]) => generations[k]!.has(id))
    check(shared.every(([id, kind]) => kind === ELECTRIC && generations[k]!.get(id) === ELECTRIC), `groups[${i}].installation.components`,
      'The groups of a zone can share electric heaters. Their consumption with another common plant is not calculated yet (AMB-233).')
    check(!shared.length || connectionOf(study) === connectionOf(other), `groups[${i}].installation.house.thc.seasonalNetworkConnections`, 'A generation that serves several groups has one connection to its networks.')
    return shared.length && connectionOf(study) === 'PERMANENT' ? [k] : []
  }))
}

/** Of the ceilings, only that of DH belongs to a group (Annexe III p. 1379). The others are those of the building. */
const onlyDhLimit = ({ limits: { dh }, ...report }: Report): Report => ({ ...report, limits: dh === undefined ? {} : { dh } })

const calculated: readonly Indicator[] = ['dh', 'finalEnergy', 'cep', 'cepNr']

/**
 * Calculate the thermal groups of a zone of homes, from one study for each group: the summer comfort of each, and the consumption of all together. Air passes
 * between them in every hour, through the hall (Annexe III pp. 133 and 134). Each study declares its group as the only one of the zone, with its own
 * homes and the equipment of its mean home. Without `indicators`, only DH is calculated. Bbio is that of the whole zone, in a study of its own.
 */
export async function simulateGroups(studies: readonly Study[], { hall, houses, ...options }: GroupsOptions = {}): Promise<GroupsReport> {
  const { indicators = ['dh'] } = options
  check(Array.isArray(indicators) && indicators.length > 0 && new Set(indicators).size === indicators.length && indicators.every(key => calculated.includes(key)), 'indicators',
    'Select from dh, finalEnergy, cep and cepNr. Bbio is that of the whole zone. Take it from the study of the envelope, which holds all its groups.')
  const declared = declarationsOf(studies), ids = declared.map(study => groupOf(study).id), homes = homesOf(declared, houses)
  check(hall === undefined || (studies.length > 1 && ids.includes(hall.groupId)), 'hall.groupId', 'The hall is one of at least two groups of the zone.')
  const areas = declared.map((study, i) => groupOf(study).area as number * (houses === undefined ? 1 : homes[i]!)), count = total(homes)
  const areaM2 = total(areas), meanAreaM2 = meanHomeArea(declared, homes), adultsPerM2 = OccupancyCalculator.calculateDensity(zoneOf(declared[0]!).usage, areaM2, meanAreaM2, count, declared.length)
  const alone = studies.length === 1, year = needsYear(indicators), dh = new Meeting<ResultOf<'dh'>>('Th-D', ids, homes, hall?.groupId), thc = new Meeting<ResultOf<'thc'>>('Th-C', ids, homes, hall?.groupId)
  const beside = !alone && year ? besideInSeason(declared) : [], seasons: boolean[][] = declared.map(() => [])
  // The own season of a day is known before that day starts, so the years need not be repeated (AMB-233).
  const season = (i: number) => beside[i]?.length ? { season: { own: seasons[i]!, others: (day: number) => beside[i]!.some(k => seasons[k]![day] === true) } } : {}
  const flats = year ? { flats: { numberOfDwellings: count, averageDwellingArea: meanAreaM2 } } : {}
  const groups = await Promise.all(studies.map(async (study, i) => {
    try {
      return onlyDhLimit(await simulateBeside(study, { ...options, indicators }, alone ? {} : { ...season(i), group: { adultsPerM2, ...flats, dh: dh.join(i), thc: thc.join(i) } }))
    } finally { dh.left(i); thc.left(i) }
  }))
  // The final energy of a group is that of its mean home (AMB-180). Cep is an amount for each m² (Annexe III Eqs. 2412 to 2426).
  const whole = { finalEnergy: together(groups.map(group => group.finalEnergy), homes), cep: together(groups.map(group => group.cep), areas.map(area => area / areaM2)),
    cepNr: together(groups.map(group => group.cepNr), areas.map(area => area / areaM2)) }
  return { version, climate: groups[0]!.climate, areaM2, homes: count, groups, ...Object.fromEntries(Object.entries(whole).filter(([, measure]) => measure !== undefined)) }
}
