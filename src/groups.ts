import { simulateBeside, version, type OtherZone, type SimulationOptions } from './simulate.js'
import { declaration, planOf, type Study } from './study.js'
import { check, checkPlant, checkSettle, figureLimitsWh, generationsOf, GROUPS, haveOnePlant, homesOnPlant, isPlantKind, MODES, same, sameYears, type Mode, type SettleOption, type Told } from './common-plant.js'
import type { StudyDeclaration } from './house.js'
import type { Indicator, Report } from './report.js'
import type { Progress } from './recording.js'
import { needsComfort, needsYear, together, usesOf, type BuildingMeasure } from './zones.js'
import type { GroupOfZone, YearTogether } from './method/authoring/residential-composed-evaluation.js'
import { togetherOnPlant, type ZoneOnPlant } from './method/core/thermal-model/zones-on-one-plant.js'
import { UsageType } from './method/core/building/types.js'
import { OccupancyCalculator } from './method/core/internal-gains/occupancy-calculator.js'
import { ConsumerInputError } from './method/composition/consumer-input.js'
import { ALL_HYPOTHESES } from './method/simulation/dh-comparison.js'
import { runGroupsOfZone, type GroupInZone } from './method/simulation/shared-zone-dh.js'
import { withInvariantViolationScope } from './method/validation/invariants/invariant-violation-log.js'

export interface GroupsOptions extends Omit<SimulationOptions, 'onIndicator' | 'heatBudget' | 'heatBudgetDays'>, SettleOption {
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

const zoneOf = ({ building }: Pick<StudyDeclaration, 'building'>) => building.zones[0]!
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
/** @internal The mean home of all groups together. The adults of the zone follow from it (Annexe III Eqs. 32 to 36). */
export const meanHomeArea = (declared: readonly Pick<StudyDeclaration, 'building'>[], homes: readonly number[]) =>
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
/** What the groups share for their consumption: for each those that share its heating season (Annexe III Eqs. 839 and 840), and whether one boiler or heat pump serves all. */
interface Shared { readonly seasons: readonly (readonly number[])[], readonly plant: boolean }
function sharedBy(declared: readonly StudyDeclaration[], count: number): Shared {
  const generations = declared.map(generationsOf), [first] = declared as [StudyDeclaration], uses = 'installation.house.thc.installedUses', plant = haveOnePlant(declared)
  declared.forEach((study, i) => {
    const at = `groups[${i}]`, [own, one] = [usesOf(study)?.installedUses, usesOf(first)?.installedUses]
    check(!study.installation.components.some(({ kind }) => kind === 'BUILDING_PHOTOVOLTAIC'), `${at}.installation.services.LOCAL_PRODUCTION`, 'Solar panels are not calculated with several groups yet.')
    check(same(own?.carParks, one?.carParks), `${at}.${uses}.carParks`, 'All groups name the same car parks. Each carries its part by floor area.')
    check(same(own?.lifts, one?.lifts), `${at}.${uses}.lifts`, 'All groups name all lifts of the building. Each carries its part.')
  })
  const seasons = declared.map((study, i) => declared.flatMap((other, k) => {
    const shared = k === i ? [] : [...generations[i]!].filter(([id]) => generations[k]!.has(id))
    check(shared.every(([id, kind]) => (kind === ELECTRIC || (plant && isPlantKind(kind))) && generations[k]!.get(id) === kind), `groups[${i}].installation.components`,
      'The groups of a zone can share electric heaters, or one gas boiler or heat pump on outdoor air that heats the rooms and the water of all. Another common plant is not calculated yet (AMB-233).')
    check(!shared.length || connectionOf(study) === connectionOf(other), `groups[${i}].installation.house.thc.seasonalNetworkConnections`, 'A generation that serves several groups has one connection to its networks.')
    return shared.length && connectionOf(study) === 'PERMANENT' ? [k] : []
  }))
  if (plant) {
    check(zoneOf(first).usage === UsageType.COLLECTIVE_HOUSING, 'groups[0].building.zones[0].usage', 'One boiler or heat pump for several groups is calculated for flats only.')
    checkPlant(declared, count, GROUPS)
  }
  return { seasons, plant }
}

/** Of the ceilings, only that of DH belongs to a group (Annexe III p. 1379). The others are those of the building. */
const onlyDhLimit = ({ limits: { dh }, ...report }: Report): Report => ({ ...report, limits: dh === undefined ? {} : { dh } })

const calculated: readonly Indicator[] = ['dh', 'finalEnergy', 'cep', 'cepNr']

interface ZoneOfGroups {
  readonly studies: readonly Study[]
  readonly declared: readonly StudyDeclaration[]
  readonly ids: readonly string[]
  readonly homes: readonly number[]
  readonly areas: readonly number[]
  readonly hallGroupId?: string
}
type Asked = SimulationOptions & { readonly indicators: readonly Indicator[] }
/** What a group has beside the others in one round of years. */
type BesideOthers = (i: number) => Pick<OtherZone, 'season' | 'plant'>

/** One year of all groups side by side. */
async function yearOfAll({ studies, declared, ids, homes, areas, hallGroupId }: ZoneOfGroups, asked: Asked, beside: BesideOthers): Promise<Report[]> {
  const { onProgress, ...each } = asked, count = total(homes), averageDwellingArea = meanHomeArea(declared, homes), adultsPerM2 = OccupancyCalculator.calculateDensity(zoneOf(declared[0]!).usage, total(areas), averageDwellingArea, count, declared.length)
  const dh = new Meeting<ResultOf<'dh'>>('Th-D', ids, homes, hallGroupId), thc = new Meeting<ResultOf<'thc'>>('Th-C', ids, homes, hallGroupId)
  const flats = needsYear(asked.indicators) ? { flats: { numberOfDwellings: count, averageDwellingArea } } : {}
  return Promise.all(studies.map(async (study, i) => {
    try {
      // All are in the same hour, so the first tells how far they are.
      return await simulateBeside(study, i === 0 && onProgress !== undefined ? asked : each, { ...beside(i), group: { adultsPerM2, ...flats, dh: dh.join(i), thc: thc.join(i) } })
    } finally { dh.left(i); thc.left(i) }
  }))
}

/** The own season of a day is known before that day starts, so the years need not be repeated for it (AMB-233). */
function seasonsTogether(besides: readonly (readonly number[])[]) {
  const own: boolean[][] = besides.map(() => [])
  return { own, of: (i: number) => besides[i]!.length ? { season: { own: own[i]!, others: (day: number) => besides[i]!.some(k => own[k]![day] === true) } } : {} }
}

/** Years of all groups: after so many the figures are enough for the hours too, and after so many it is an error. */
const ROUNDS_FOR_HOURS = 8, ROUNDS = 20
/**
 * Groups on one boiler or heat pump (AMB-233). All run side by side, beside the last year of the others on the plant. When a year of all is like the one before it,
 * it was calculated beside the right hours, and is the result. If a group cannot be calculated, the reports say why.
 */
async function yearsOnPlant(zone: ZoneOfGroups, seasons: Shared['seasons'], asked: Asked, settle: SettleOption['settle']): Promise<Report[]> {
  const { homes, areas } = zone, { indicators, onProgress, ...recorded } = asked, modes = MODES.filter(mode => mode === 'dh' ? needsComfort(indicators) : needsYear(indicators))
  const limitsWh = figureLimitsWh(areas), forHours = (settle ?? (asked.hours === undefined ? 'FIGURES' : 'HOURS')) === 'HOURS', besides = (i: number, all: readonly Told[]) => all.filter((_, k) => k !== i)
  let told: readonly Told[] = homes.map(() => ({ dh: [], thc: [], season: [], uses: [] }))
  for (let round = 0; round < ROUNDS; round++) {
    const season = seasonsTogether(seasons), plants = homes.map((count, i) => {
      const plant = (mode: Mode): ZoneOnPlant => ({ homes: count, homesTogether: total(homes), areaShare: areas[i]! / total(areas), other: togetherOnPlant(besides(i, told).map(year => year[mode])), own: [] })
      return { dh: plant('dh'), thc: plant('thc') }
    })
    // The first year is only a start, so it needs no more than what the others ask for.
    // Each of the first two years counts for half. More of them are not announced: the last then takes longer.
    const announce = round < 2 && onProgress && (({ mode, completed, total: all }: Progress) => onProgress({ mode, completed: Math.floor((round * all + completed) / 2), total: all }))
    const wanted: Asked = { ...(round === 0 ? { indicators: modes.map(mode => mode === 'dh' ? 'dh' : 'finalEnergy') } : { ...recorded, indicators }), ...(announce && { onProgress: announce }) }
    const reports = await yearOfAll(zone, wanted, i => ({ ...season.of(i), plant: plants[i]! }))
    const now: readonly Told[] = plants.map(({ dh, thc }, i) => ({ dh: dh.own, thc: thc.own, season: season.own[i]!, uses: [] })), before = told
    if (now.some(year => modes.some(mode => year[mode].length !== 8760))) return round > 0 ? reports : yearOfAll(zone, asked, i => ({ ...season.of(i), plant: plants[i]! }))
    if (round > 0 && sameYears(now.map((year, i) => ({ now: year, before: before[i]!, beside: besides(i, now) })), modes, forHours && round < ROUNDS_FOR_HOURS ? undefined : limitsWh)) return reports
    told = now
  }
  throw new Error('The groups on one plant do not settle: each year of one group changes that of the others.')
}

function reportsOf(zone: ZoneOfGroups, asked: Asked, settle: SettleOption['settle']): Promise<Report[]> {
  const { studies, declared, homes } = zone, count = total(homes)
  if (studies.length === 1) return Promise.all(studies.map(study => simulateBeside(study, asked)))
  // For DH alone each study may still describe the part of the plant that serves its own homes (AMB-231).
  const whole = declared.every(study => homesOnPlant(study) === count) && haveOnePlant(declared)
  const { seasons, plant } = needsYear(asked.indicators) || whole ? sharedBy(declared, count) : { seasons: declared.map(() => []), plant: false }
  if (plant) return yearsOnPlant(zone, seasons, asked, settle)
  return yearOfAll(zone, asked, seasonsTogether(seasons).of)
}

/**
 * Calculate the thermal groups of a zone of homes, from one study for each group: the summer comfort of each, and the consumption of all together. Air passes
 * between them in every hour, through the hall (Annexe III pp. 133 and 134). Each study declares its group as the only one of the zone, with its own
 * homes and the equipment of its mean home. Without `indicators`, only DH is calculated. Bbio is that of the whole zone, in a study of its own.
 */
export async function simulateGroups(studies: readonly Study[], { hall, houses, settle, ...options }: GroupsOptions = {}): Promise<GroupsReport> {
  const { indicators = ['dh'] } = options
  check(Array.isArray(indicators) && indicators.length > 0 && new Set(indicators).size === indicators.length && indicators.every(key => calculated.includes(key)), 'indicators',
    'Select from dh, finalEnergy, cep and cepNr. Bbio is that of the whole zone. Take it from the study of the envelope, which holds all its groups.')
  checkSettle(settle)
  const declared = declarationsOf(studies), ids = declared.map(study => groupOf(study).id), homes = homesOf(declared, houses)
  check(hall === undefined || (studies.length > 1 && ids.includes(hall.groupId)), 'hall.groupId', 'The hall is one of at least two groups of the zone.')
  const areas = declared.map((study, i) => groupOf(study).area as number * (houses === undefined ? 1 : homes[i]!)), parts = areas.map(area => area / total(areas))
  const zone: ZoneOfGroups = { studies, declared, ids, homes, areas, ...(hall && { hallGroupId: hall.groupId }) }, groups = await reportsOf(zone, { ...options, indicators }, settle)
  // The final energy of a group is that of its mean home (AMB-180). Cep is an amount for each m² (Annexe III Eqs. 2412 to 2426).
  const whole = { finalEnergy: together(groups.map(group => group.finalEnergy), homes), cep: together(groups.map(group => group.cep), parts), cepNr: together(groups.map(group => group.cepNr), parts) }
  return { version, climate: groups[0]!.climate, areaM2: total(areas), homes: total(homes), groups: groups.map(onlyDhLimit), ...Object.fromEntries(Object.entries(whole).filter(([, measure]) => measure !== undefined)) }
}
