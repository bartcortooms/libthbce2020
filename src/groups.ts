import { simulateBeside, version, type SimulationOptions } from './simulate.js'
import { declaration, planOf, type Study } from './study.js'
import { HouseInputError } from './input.js'
import type { StudyDeclaration } from './house.js'
import type { Report } from './report.js'
import type { GroupOfZone } from './method/authoring/residential-composed-evaluation.js'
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

/** The summer comfort of the thermal groups of one zone of homes (AMB-230 to AMB-232). DH has no value for the zone: each group has its own. */
export interface GroupsReport extends Pick<Report, 'version' | 'climate'> {
  /** The living area of the zone in m², and its number of homes. */
  readonly areaM2: number
  readonly homes: number
  /** The report of each group, in the order in which they were given. Its study is one part of a zone, and not a building of its own. */
  readonly groups: readonly Report[]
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

/** Adults per m² of the zone (Annexe III Eqs. 32 to 36): from the mean home of all groups together. */
function adultsPerM2(declared: readonly StudyDeclaration[], areas: readonly number[], homes: readonly number[]): number {
  const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0), count = total(homes)
  const mean = total(declared.map((study, i) => zoneOf(study).dwellingInfo!.averageDwellingArea * homes[i]!)) / count
  return OccupancyCalculator.calculateDensity(zoneOf(declared[0]!).usage, total(areas), mean, count, declared.length)
}

type Run = GroupOfZone['run']
type Result = Awaited<ReturnType<Run>>
interface Arrived { readonly group: GroupInZone<Result>, readonly resolve: (result: Result) => void, readonly reject: (error: unknown) => void }

const anotherFailed = () => new ConsumerInputError({ code: 'UNSUPPORTED_RESIDENTIAL_SCOPE', inputPaths: ['groups'],
  message: 'Another group of this zone cannot be calculated. The groups share their air, so none of them has a DH.' })

/** Where the years of the groups wait until all are there. When one cannot come, no group has a DH. */
class Meeting {
  readonly #arrived = new Map<number, Arrived>()
  #missing = false
  #failed: number | undefined
  constructor(private readonly ids: readonly string[], private readonly homes: readonly number[], private readonly hallGroupId?: string) {}

  join(index: number): Run {
    return (year, within) => new Promise((resolve, reject) => {
      const groupId = this.ids[index]!
      this.#arrived.set(index, { resolve, reject, group: { groupId, homes: this.homes[index]!, year,
        within: body => {
          try { return within(() => withInvariantViolationScope(`Th-D annual year, group ${groupId}`, body)) } catch (error) { this.#failed = index; throw error }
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

/** Of the ceilings, only that of DH belongs to a group (Annexe III p. 1379). The others are those of the building. */
const onlyDhLimit = ({ limits: { dh }, ...report }: Report): Report => ({ ...report, limits: dh === undefined ? {} : { dh } })

/**
 * Calculate the summer comfort of each thermal group of a zone of homes, from one study for each group. Air passes between them in
 * every hour, through the hall (Annexe III pp. 133 and 134). Each study declares its group as the only one of the zone, with its own
 * homes and the equipment of its mean home. Bbio is that of the whole zone, in a study of its own.
 */
export async function simulateGroups(studies: readonly Study[], { hall, houses, ...options }: GroupsOptions = {}): Promise<GroupsReport> {
  const { indicators = ['dh'] } = options
  check(Array.isArray(indicators) && indicators.length === 1 && indicators[0] === 'dh', 'indicators', indicators.includes('bbio')
    ? 'Bbio is that of the whole zone. Take it from the study of the envelope, which holds all its groups.'
    : 'Only DH is calculated for the groups of a zone. Consumption needs the equipment that they share, which is not calculated here.')
  const declared = declarationsOf(studies), ids = declared.map(study => groupOf(study).id), homes = homesOf(declared, houses)
  check(hall === undefined || (studies.length > 1 && ids.includes(hall.groupId)), 'hall.groupId', 'The hall is one of at least two groups of the zone.')
  const areas = declared.map((study, i) => groupOf(study).area as number * (houses === undefined ? 1 : homes[i]!))
  const areaM2 = areas.reduce((sum, area) => sum + area, 0), density = adultsPerM2(declared, areas, homes)
  const meeting = new Meeting(ids, homes, hall?.groupId), alone = studies.length === 1
  const groups = await Promise.all(studies.map(async (study, i) => {
    try {
      return onlyDhLimit(await simulateBeside(study, { ...options, indicators: ['dh'] }, undefined, alone ? undefined : { adultsPerM2: density, run: meeting.join(i) }))
    } finally { meeting.left(i) }
  }))
  return { version, climate: groups[0]!.climate, areaM2, homes: homes.reduce((sum, count) => sum + count, 0), groups }
}
