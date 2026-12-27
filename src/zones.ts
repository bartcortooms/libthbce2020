import { simulateBeside, version, type OtherZone, type SimulationOptions } from './simulate.js'
import { declaration, planOf, type Study } from './study.js'
import { HouseInputError } from './input.js'
import type { StudyDeclaration } from './house.js'
import type { Indicator, Measure, Report } from './report.js'
import type { SharedGenerationSeason } from './method/simulation/thc-hourly-controls.js'
import type { ZoneOnPlant, ZoneOnPlantHour } from './method/core/thermal-model/zones-on-one-plant.js'
import type { ZoneOnPanels } from './method/simulation/photovoltaic-self-consumption.js'

/** A result of the building. How it comes about is in the reports of the zones. */
export type BuildingMeasure<Unit extends string> = Exclude<Measure<unknown, Unit>, { status: 'computed' }> | { readonly status: 'computed', readonly value: number, readonly unit: Unit }

/** A building of flats in two zones (AMB-206). DH has no value for the building: each zone has its own. */
export interface ZonesReport extends Pick<Report, 'version' | 'climate'> {
  /** The living area of the building in m², and its number of flats. */
  readonly areaM2: number
  readonly flats: number
  /** The whole report of each zone, in the order in which they were given. */
  readonly zones: readonly Report[]
  readonly bbio?: BuildingMeasure<'points'>
  readonly finalEnergy?: BuildingMeasure<'kWh/year'>
  readonly cep?: BuildingMeasure<'kWhep/m²/year'>
  readonly cepNr?: BuildingMeasure<'kWhep/m²/year'>
  /** Only with electric heaters or a plant of one generation that is always connected: the days on which each zone alone is in its heating season, and those on which one of them is. */
  readonly sharedHeatingDays?: { readonly zones: readonly number[], readonly together: number }
}

export interface ZonesOptions extends Omit<SimulationOptions, 'onIndicator'> {
  /**
   * How long the zones take turns when one boiler or heat pump serves both: until no printed figure can change, or until no hour does. Without this,
   * `HOURS` when hours are asked for, and `FIGURES` otherwise. It has no effect on other buildings.
   */
  readonly settle?: 'FIGURES' | 'HOURS'
}

function check(condition: unknown, path: string, message: string): asserts condition {
  if (!condition) throw new HouseInputError([{ code: 'INVALID_DECLARATION', path, message }])
}

/** @internal Every generation of an installation, with the kind of the component that has it. */
export function generationsOf({ installation }: StudyDeclaration): ReadonlyMap<string, string> {
  const found = new Map<string, string>()
  const visit = (value: unknown, kind: string) => {
    if (value === null || typeof value !== 'object') return
    for (const [key, item] of Object.entries(value)) {
      if (key === 'generationId' && typeof item === 'string') found.set(item, kind)
      else visit(item, kind)
    }
  }
  for (const component of installation.components) visit(component, component.kind)
  return found
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const crossed = ({ building }: StudyDeclaration) => building.zones[0]!.infiltrationGeometry?.winterTraversant === true
const flatsOf = ({ building }: StudyDeclaration) => building.zones[0]!.dwellingInfo!.numberOfDwellings
const areaOf = ({ building }: StudyDeclaration) => building.zones[0]!.groups[0]!.area as number
/** @internal What a study uses beside its rooms and water, for its consumption. */
export const usesOf = ({ installation }: StudyDeclaration) => (installation.house as { thc?: { installedUses?: { lifts?: unknown, carParks?: unknown }, seasonalNetworkConnections?: { connection?: string } } }).thc

const BOILER = 'NATURAL_GAS_CONDENSING_COMBI_BOILER'
const PUMP = 'SHARED_AIR_WATER_HEAT_PUMP'
type Component = StudyDeclaration['installation']['components'][number]
type Boiler = Extract<Component, { kind: typeof BOILER }>
type Pump = Extract<Component, { kind: typeof PUMP }>
/** What can heat the rooms and the water of both zones. */
type Plant = Boiler | Pump
const isPlant = (component: Component): component is Plant => component.kind === BOILER || component.kind === PUMP
const plantOf = ({ installation }: StudyDeclaration) => installation.components.findIndex(isPlant)
const generationOf = (plant: Plant) => plant.kind === BOILER ? plant.installation.generator.generationId : plant.system.heatPump.generationId

/** What both zones say in the same words about their boiler. The circuits and the radiators in the flats are their own. */
function boilerWords(boiler: Boiler) {
  const { generator, homes, tank, ecsOperatingWaterC, unheatedBufferFactor, generationControl } = boiler.installation
  return { 'installation.generator': { ...generator, groupId: undefined }, 'installation.homes': homes, 'installation.tank': tank, 'installation.ecsOperatingWaterC': ecsOperatingWaterC,
    'installation.unheatedBufferFactor': unheatedBufferFactor, 'installation.generationControl': { ...generationControl, distributionMaximumC: undefined } }
}

/** The same for a heat pump (AMB-226). */
function pumpWords({ system: { heatPump, storage, heatingBackup, boilerBackup, homes, tanks, secondary } }: Pump) {
  const { heating, ecs, ...machine } = heatPump
  return { 'system.heatPump': { ...machine, groupId: undefined, heating: { ...heating, groupId: undefined }, ecs }, 'system.storage': { ...storage, groupId: undefined }, 'system.homes': homes,
    'system.tanks': tanks, 'system.heatingBackup': heatingBackup && { ...heatingBackup, groupId: undefined }, 
    'system.boilerBackup': boilerBackup && { ...boilerBackup, generator: { ...boilerBackup.generator, groupId: undefined } },
    'system.secondary.distributionTemperature': secondary.distributionTemperature }
}
/** The words, the homes, the heating pipes and the loop of a common plant. */
const sharedPartsOf = (plant: Plant) => plant.kind === BOILER
  ? { words: boilerWords(plant), homes: ['installation.homes', plant.installation.homes], pipes: ['installation.hydraulic.intergroup', plant.installation.hydraulic.intergroup],
    loop: ['hotWater.declaration.primaryNetwork', plant.hotWater.declaration.primaryNetwork] } as const
  : { words: pumpWords(plant), homes: ['system.homes', plant.system.homes], pipes: ['hydraulic.intergroup', plant.hydraulic.intergroup],
    loop: ['system.secondary.primaryNetwork', plant.system.secondary.primaryNetwork] } as const

/** The pipes behind the plant: those of both zones, or of each zone alone. */
function pipesAreShared(homesTogether: number, field: string, networks: readonly unknown[]): void {
  const ofBoth = networks.map(network => (network as { homes?: number } | undefined)?.homes === homesTogether)
  check(ofBoth[0] === ofBoth[1] && (!ofBoth[0] || same(networks[0], networks[1])), field, 'Pipes that both zones share are declared whole and in the same words in each.')
}

/** Checks a boiler or a heat pump that serves both zones (AMB-220). */
function checkPlant(declarations: readonly [StudyDeclaration, StudyDeclaration]): void {
  const at = declarations.map(plantOf), plants = declarations.map(({ installation }, i) => installation.components[at[i]!] as Plant), name = plants[0]!.kind === BOILER ? 'boiler' : 'heat pump'
  const path = `zones[1].installation.components[${at[1]}]`, [one, other] = plants.map(sharedPartsOf) as [ReturnType<typeof sharedPartsOf>, ReturnType<typeof sharedPartsOf>]
  const homes = declarations.reduce((sum, study) => sum + flatsOf(study), 0), words: Record<string, unknown> = other.words
  for (const [field, value] of Object.entries(one.words)) check(same(value, words[field]), `${path}.${field}`, `Both zones describe their common ${name} in the same words.`)
  check(one.homes[1] === homes, `zones[0].installation.components[${at[0]}].${one.homes[0]}`, `Both zones together have ${homes} flats. Give this number for their common ${name}.`)
  for (const key of ['pipes', 'loop'] as const) pipesAreShared(homes, `${path}.${one[key][0]}`, [one[key][1], other[key][1]])
}
/** Whether both zones name the generation of one boiler or heat pump. */
function haveOnePlant(declarations: readonly [StudyDeclaration, StudyDeclaration]): boolean {
  const [one, other] = declarations.map(study => study.installation.components.find(isPlant))
  return one !== undefined && other !== undefined && one.kind === other.kind && generationOf(one) === generationOf(other)
}

const panelsIn = ({ installation }: StudyDeclaration) => installation.components.find(component => component.kind === 'BUILDING_PHOTOVOLTAIC')?.installation
/** Checks the solar panels of the building (AMB-224). Those that no service names are refused with their zone. */
function panelsOfBoth(declarations: readonly [StudyDeclaration, StudyDeclaration]): boolean {
  const [one, other] = declarations.map(panelsIn), homes = flatsOf(declarations[0]) + flatsOf(declarations[1]), at = 'installation.services.LOCAL_PRODUCTION'
  if (!one && !other) return false
  check(one && other && same(one, other), `zones[1].${at}`, 'The solar panels serve the whole building, so both zones describe them in the same words.')
  check(one.homes === homes, `zones[0].${at}`, `Both zones together have ${homes} flats. Give this number as homes of the solar panels.`)
  return true
}

interface Shared { readonly season: boolean, readonly plant: boolean, readonly panels: boolean }
/** Whether both zones have one boiler or heat pump, the same panels and the same heating season (Annexe III §8.4), after checking what they share. */
function sharedBy([first, second]: readonly [StudyDeclaration, StudyDeclaration]): Shared {
  const own = generationsOf(first), shared = [...generationsOf(second)].filter(([id]) => own.has(id)), [one, other] = [first, second].map(usesOf)
  const plant = haveOnePlant([first, second])
  check(shared.every(([id, kind]) => (kind === 'DIRECT_JOULE_HEATING' || (plant && (kind === BOILER || kind === PUMP))) && own.get(id) === kind), 'zones[1].installation.components',
    'Two zones can share electric heaters, or one gas boiler or heat pump on outdoor air that heats the rooms and the water. Other common plants are not calculated yet (AMB-206).')
  if (plant) checkPlant([first, second])
  const panels = panelsOfBoth([first, second])
  if (!one || !other) return { season: false, plant, panels }
  const connections = [one, other].map(uses => uses.seasonalNetworkConnections?.connection)
  check(!shared.length || connections[0] === connections[1], 'zones[1].installation.house.thc.seasonalNetworkConnections', 'A generation that serves both zones has one connection to its networks.')
  check(same(one.installedUses?.carParks, other.installedUses?.carParks), 'zones[1].installation.house.thc.installedUses.carParks', 'Both zones name the same car parks. Each carries its part by floor area.')
  const [lifts, others] = [one, other].map(uses => uses.installedUses?.lifts)
  check(!lifts || !others || same(lifts, others), 'zones[1].installation.house.thc.installedUses.lifts', 'Both zones name all lifts of the building. Each carries its part.')
  return { season: shared.length > 0 && connections[0] === 'PERMANENT', plant, panels }
}

/** The two zones of one building of flats, each declared as the only zone of its study. */
function declarationsOf(studies: readonly Study[]): readonly [StudyDeclaration, StudyDeclaration] {
  check(Array.isArray(studies) && studies.length === 2, 'zones', 'Give the study of each of the two zones.')
  studies.forEach((study, i) => check(planOf(study).kind === 'house', `zones[${i}]`, 'Each zone needs its installed equipment.'))
  const [first, second] = studies.map(declaration) as [StudyDeclaration, StudyDeclaration], both = [first, second]
  both.forEach(({ building }, i) => {
    check(building.zones[0]!.usage === 2 && building.zones[0]!.dwellingInfo, `zones[${i}].building.zones[0].usage`, 'Only a building of flats has two zones here (Annexe III p. 143).')
    check(!building.solarizedBuffers?.length, `zones[${i}].building.solarizedBuffers`, 'A sunlit space can touch both zones. It is not calculated with two.')
  })
  check(first.building.id === second.building.id && same(first.building.location, second.building.location) && studies[0]!.climate === studies[1]!.climate,
    'zones[1].building', 'Both zones belong to one building, with one place and one climate.')
  check(first.building.zones[0]!.id !== second.building.zones[0]!.id, 'zones[1].building.zones[0].id', 'Give each zone its own id.')
  check(crossed(first) !== crossed(second), 'zones[1].building.zones[0].infiltrationGeometry.winterTraversant',
    'Flats are in two zones only when air can cross those of one and not those of the other in winter. Otherwise they are one zone, and share its air (Annexe III pp. 69 and 143).')
  check(same([first.permitDepositDate, first.cep?.edition], [second.permitDepositDate, second.cep?.edition]), 'zones[1].permitDepositDate', 'Both zones have one permit and one edition of the regulation.')
  return [first, second]
}

const days = Array.from({ length: 365 }, (_, day) => day), isIn = (season: readonly boolean[]) => (day: number) => season[day] === true

/** The panels of a zone beside the electricity that the other uses in each hour, or nothing (AMB-224). */
type PanelsOf = (i: number, uses: readonly number[]) => { readonly panels?: ZoneOnPanels }
function panelsBeside(declarations: readonly StudyDeclaration[], shared: boolean): PanelsOf {
  const homes = declarations.map(flatsOf), areas = declarations.map(areaOf)
  return (i, other) => shared ? { panels: { homes: homes[i]!, homesTogether: homes[0]! + homes[1]!, areaShare: areas[i]! / (areas[0]! + areas[1]!), other, own: [] } } : {}
}
/** Two zones with their own plants. The panels cover the same share of every use, so each zone needs what the other uses (Eqs. 2519 and 2536). */
async function yearsBeside(studies: readonly Study[], options: SimulationOptions, seasons: readonly (readonly boolean[])[] | undefined, panels: PanelsOf): Promise<Report[]> {
  const uses: (readonly number[])[] = studies.map(() => [])
  const year = async (i: number, asked: SimulationOptions) => {
    const beside = panels(i, uses[1 - i]!)
    const report = await simulateBeside(studies[i]!, asked, { ...(seasons && { season: { others: isIn(seasons[1 - i]!), own: [] } }), ...beside })
    uses[i] = beside.panels?.own ?? []
    return report
  }
  // What a zone uses does not depend on the panels, so one year of the second zone is enough to start with.
  if (panels(1, []).panels && needsYear(options.indicators)) await year(1, { indicators: ['finalEnergy'] })
  return [await year(0, options), await year(1, options)]
}

/**
 * The own heating season of each zone, when each is also heated while the other is in season. A zone runs again only when the other
 * changes a day of its year. The days before that day keep, so every round settles at least one more day.
 */
async function ownSeasons(studies: readonly Study[], panels: PanelsOf): Promise<readonly (readonly boolean[])[] | undefined> {
  const own: (readonly boolean[])[] = studies.map(() => []), heated: (readonly boolean[])[] = studies.map(() => [])
  for (let still = true; still;) {
    still = false
    for (const [i, study] of studies.entries()) {
      const others = own[1 - i]!, together = days.map(day => own[i]![day] === true || others[day] === true)
      if (heated[i]!.length && same(together, heated[i])) continue
      const season: SharedGenerationSeason = { others: isIn(others), own: [] }, { finalEnergy } = await simulateBeside(study, { indicators: ['finalEnergy'] }, { season, ...panels(i, []) })
      // The refusal comes back with the full run.
      if (finalEnergy?.status !== 'computed') return undefined
      own[i] = season.own
      heated[i] = days.map(day => season.own[day] === true || others[day] === true)
      still = true
    }
  }
  return own
}

const MODES = ['dh', 'thc'] as const
type Mode = typeof MODES[number]
/** What one zone tells the other about a year: its hours on the boiler, its own heating season, and the electricity it uses if both have panels. */
interface Told { readonly dh: readonly ZoneOnPlantHour[], readonly thc: readonly ZoneOnPlantHour[], readonly season: readonly boolean[], readonly uses: readonly number[] }
/** 0.001 Wh in an hour, or 0.001 K, for a zone with all its flats. */
const SAME_HOUR = 1e-3
/**
 * What a year of one zone may differ from the one before, when only the figures count (AMB-220).
 * Consumption: 1 Wh that a zone asks changes at most about 2 Wh of the energy of the other. So 5 Wh for each m² of the smaller zone is 0.01 kWh/m² of Cep.
 * DH: at most about 15 % of it changes the heat among the rooms, shared by area. Rooms that lose 0.5 W/K for each m² are then 0.15 °C·h warmer with 0.5 Wh/m² of the building.
 */
const figureLimitsWh = (areas: readonly number[]): Record<Mode, number> => ({ thc: 5 * Math.min(...areas), dh: 0.5 * areas.reduce((sum, area) => sum + area, 0) })
/** Years of one zone or the other: after so many the figures are enough for the hours too, and after so many it is an error. */
const RUNS_FOR_HOURS = 16, RUNS = 40
const nearly = (one: unknown, other: unknown): boolean => typeof one === 'number' && typeof other === 'number' ? Math.abs(one - other) <= SAME_HOUR
  : one !== null && typeof one === 'object' ? Object.entries(one).every(([key, value]) => nearly(value, (other as Record<string, unknown> | undefined)?.[key])) : one === other

/**
 * How far apart two hours of a zone are for the plant, in Wh. A kelvin of its water changes what it uses by less than 1 % of its heat.
 * `beside` is the heat that the other zone asks in the hour: it goes through the same water.
 */
function apartWh(one: ZoneOnPlantHour, other: ZoneOnPlantHour, beside: ZoneOnPlantHour | undefined): number {
  const heatWh = Math.max(one.heatingWh, other.heatingWh) + (beside?.heatingWh ?? 0)
  const between = (of: (hour: ZoneOnPlantHour) => number) => Math.abs(of(one) - of(other))
  const kelvins = Math.max(between(hour => hour.circuit.departureC), between(hour => hour.circuit.returnC), between(hour => hour.networkMeanC), between(hour => hour.designMeanC))
  const switched = one.relaunch !== other.relaunch || one.heatingAuthorized !== other.heatingAuthorized
  // A plant that is ready to heat uses energy even when nobody asks for heat, so a switch counts for all that it gives in the hour.
  if (switched) return heatWh + Math.max(one.hotWaterWh, other.hotWaterWh) + (beside?.hotWaterWh ?? 0)
  // The circuits are a part of the heat asked, and the taps of the hot water.
  return Math.max(between(hour => hour.heatingWh), between(hour => hour.circuit.askedWh)) + Math.max(between(hour => hour.hotWaterWh), between(hour => hour.drawnWh))
    + heatWh * Math.min(1, 0.01 * kelvins)
}
/** The same for a year. In DH an hour in which the other zone heats does not count: more heat among its rooms only replaces that of its radiators. */
const yearApartWh = (mode: Mode, one: Told, other: Told, beside: Told): number => (mode === 'dh' ? 0 : one.uses.reduce((sum, wh, i) => sum + Math.abs(wh - other.uses[i]!), 0)) + one[mode].reduce((sum, hour, i) => {
  const next = beside[mode][i]
  return mode === 'dh' && next && next.heatingWh > 0 ? sum : sum + apartWh(hour, other[mode][i]!, next)
}, 0)
/** Whether a year of a zone is the one before it, for the figures or for every hour. */
function sameYear(one: Told, other: Told, beside: Told, modes: readonly Mode[], limitsWh?: Record<Mode, number>): boolean {
  if (!same(one.season, other.season) || one.uses.length !== other.uses.length) return false
  return modes.every(mode => one[mode].length === other[mode].length && (limitsWh === undefined ? one[mode].every((hour, i) => nearly(hour, other[mode][i])) && nearly(one.uses, other.uses)
    : yearApartWh(mode, one, other, beside) <= limitsWh[mode]))
}

/** Each year of the first four counts for half of the building. More of them are not announced: the last then takes longer. */
function progressOf(run: number, onProgress: SimulationOptions['onProgress']): SimulationOptions['onProgress'] {
  return onProgress && (({ mode, completed, total }) => {
    if (run < 4 && mode !== 'bbio') onProgress({ mode, completed: Math.floor(((run % 2) * total + completed) / 2), total })
    else if (run === 2 || run === 3) onProgress({ mode, completed, total })
  })
}

/**
 * Two zones on one boiler or heat pump (AMB-220). What a zone asks depends on the other only through the heat that pipes and boiler lose among the rooms,
 * so a few years are enough. The zones take turns, each beside the last year of the other. When a year of one is like its year before, the
 * last year of the other was calculated beside the right hours, and both are the result. If a zone cannot be calculated, its report says why.
 */
async function yearsOnPlant(studies: readonly Study[], declarations: readonly StudyDeclaration[], { settle, ...options }: ZonesOptions, season: boolean, panels: PanelsOf) {
  const homes = declarations.map(flatsOf), areas = declarations.map(areaOf), told: Told[] = studies.map(() => ({ dh: [], thc: [], season: [], uses: [] })), zones: Report[] = []
  const { indicators, onProgress } = options, modes = MODES.filter(mode => mode === 'dh' ? needsComfort(indicators) : needsYear(indicators))
  const besideOther = (i: number) => {
    const plant = (mode: Mode): ZoneOnPlant => ({ homes: homes[i]!, homesTogether: homes[0]! + homes[1]!, areaShare: areas[i]! / (areas[0]! + areas[1]!), other: told[1 - i]![mode], own: [] })
    return { ...(season && { season: { others: isIn(told[1 - i]!.season), own: [] } }), plant: { dh: plant('dh'), thc: plant('thc') }, ...panels(i, told[1 - i]!.uses) } satisfies OtherZone
  }
  const reportBoth = async () => {
    for (const [i, study] of studies.entries()) zones[i] = await simulateBeside(study, options, besideOther(i))
    return { zones, told }
  }
  if (modes.length === 0) return reportBoth()
  const forHours = (settle ?? (options.hours === undefined ? 'FIGURES' : 'HOURS')) === 'HOURS', limitsWh = figureLimitsWh(areas)
  const first: SimulationOptions = { indicators: modes.map(mode => mode === 'dh' ? 'dh' : 'finalEnergy') }
  for (let run = 0; run < RUNS; run++) {
    // The first year of each zone is only a start, so it needs no more than what the other zone asks for.
    const i = run % 2, beside = besideOther(i), observed = progressOf(run, onProgress)
    zones[i] = await simulateBeside(studies[i]!, { ...(run < 2 ? first : options), ...(observed && { onProgress: observed }) }, beside)
    const now: Told = { dh: beside.plant.dh.own, thc: beside.plant.thc.own, season: beside.season?.own ?? [], uses: beside.panels?.own ?? [] }
    if (modes.some(mode => now[mode].length !== 8760)) return reportBoth()
    const before = told[i]!
    told[i] = now
    if (run > 2 && sameYear(now, before, told[1 - i]!, modes, forHours && run < RUNS_FOR_HOURS ? undefined : limitsWh)) return { zones, told }
  }
  throw new Error('The two zones on one plant do not settle: each year of one zone changes that of the other.')
}

/** @internal Amounts of the zones over the area of the building (Annexe III Eqs. 2377, 2414 and 2415): the mean of the values per m², by area. */
export function together<Unit extends string>(measures: readonly (Measure<unknown, Unit> | undefined)[], parts: readonly number[]): BuildingMeasure<Unit> | undefined {
  const refused = measures.find(item => item !== undefined && item.status !== 'computed')
  if (refused) return refused as Exclude<Measure<unknown, Unit>, { status: 'computed' }>
  let value = 0, unit: Unit | undefined
  for (const [i, item] of measures.entries()) {
    if (item?.status !== 'computed') return undefined
    value += parts[i]! * item.value
    unit = item.unit
  }
  return { status: 'computed', value, unit: unit! }
}

const needsComfort = (indicators: readonly Indicator[] | undefined) => indicators === undefined || ['dh', 'cep', 'cepNr'].some(key => indicators.includes(key as Indicator))
/** @internal Whether the year of consumption is needed. */
export const needsYear = (indicators: readonly Indicator[] | undefined) => indicators === undefined || ['finalEnergy', 'cep', 'cepNr'].some(key => indicators.includes(key as Indicator))

/**
 * Calculate a building of flats in two zones, each with its equipment, from one study for each zone. Nothing in the method lets heat or air
 * pass between them. What the building has only once is shared out: its lifts, its car parks, the season of common electric heaters (AMB-206) and its solar panels (AMB-224).
 * One gas boiler or heat pump can serve both. It then works in each hour for what both ask (AMB-220).
 */
export async function simulateZones(studies: readonly Study[], options: ZonesOptions = {}): Promise<ZonesReport> {
  const { settle, ...each } = options
  if (settle !== undefined && settle !== 'FIGURES' && settle !== 'HOURS') throw new TypeError('settle must be FIGURES or HOURS.')
  const declarations = declarationsOf(studies), shared = sharedBy(declarations), season = shared.season && needsYear(options.indicators)
  const panels = panelsBeside(declarations, shared.panels), onPlant = shared.plant ? await yearsOnPlant(studies, declarations, options, season, panels) : undefined
  const own = !season ? undefined : onPlant ? onPlant.told.map(told => told.season) : await ownSeasons(studies, panels)
  const zones = onPlant?.zones ?? await yearsBeside(studies, each, own, panels)
  const areas = declarations.map(areaOf), flats = declarations.map(flatsOf)
  const areaM2 = areas.reduce((sum, area) => sum + area, 0), parts = areas.map(area => area / areaM2)
  // The final energy of a zone of flats is that of its mean flat (AMB-180).
  const whole = { bbio: together(zones.map(zone => zone.bbio), parts), finalEnergy: together(zones.map(zone => zone.finalEnergy), flats),
    cep: together(zones.map(zone => zone.cep), parts), cepNr: together(zones.map(zone => zone.cepNr), parts) }
  return { version, climate: zones[0]!.climate, areaM2, flats: flats.reduce((sum, count) => sum + count, 0), zones,
    ...Object.fromEntries(Object.entries(whole).filter(([, measure]) => measure !== undefined)),
    ...(own ? { sharedHeatingDays: { zones: own.map(season => days.filter(day => season[day]).length), together: days.filter(day => own.some(season => season[day])).length } } : {}) }
}
