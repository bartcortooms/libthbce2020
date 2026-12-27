// A boiler or heat pump that several zones of a building or groups of a zone share: what they must declare alike, and when their years agree (AMB-220, AMB-233).
import { HouseInputError } from './input.js'
import type { StudyDeclaration } from './house.js'
import { togetherOnPlant, type ZoneOnPlantHour } from './method/core/thermal-model/zones-on-one-plant.js'

export function check(condition: unknown, path: string, message: string): asserts condition {
  if (!condition) throw new HouseInputError([{ code: 'INVALID_DECLARATION', path, message }])
}
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Every generation of an installation, with the kind of the component that has it. */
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

const BOILER = 'NATURAL_GAS_CONDENSING_COMBI_BOILER'
const PUMP = 'SHARED_AIR_WATER_HEAT_PUMP'
type Component = StudyDeclaration['installation']['components'][number]
type Boiler = Extract<Component, { kind: typeof BOILER }>
type Pump = Extract<Component, { kind: typeof PUMP }>
/** What can heat the rooms and the water of several zones or groups. */
type Plant = Boiler | Pump
const isPlant = (component: Component): component is Plant => component.kind === BOILER || component.kind === PUMP
const plantOf = ({ installation }: StudyDeclaration) => installation.components.findIndex(isPlant)
const generationOf = (plant: Plant) => plant.kind === BOILER ? plant.installation.generator.generationId : plant.system.heatPump.generationId

/** What all of them say in the same words about their boiler. The circuits and the radiators in the flats are their own. */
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

/** Those that share a plant: the two zones of a building (AMB-220), or the groups of a zone (AMB-233). */
export interface Sharers { readonly path: 'zones' | 'groups', readonly all: string, readonly together: string }
export const ZONES: Sharers = { path: 'zones', all: 'Both zones', together: 'Both zones together' }
export const GROUPS: Sharers = { path: 'groups', all: 'All groups', together: 'All groups together' }

/** Whether all name the generation of one boiler or heat pump. */
export function haveOnePlant(declarations: readonly StudyDeclaration[]): boolean {
  const [first, ...others] = declarations.map(study => study.installation.components.find(isPlant))
  return first !== undefined && others.every(plant => plant !== undefined && plant.kind === first.kind && generationOf(plant) === generationOf(first))
}
/** The homes that the plant of a study says it serves, if it says so. */
export function homesOnPlant({ installation }: StudyDeclaration): number | undefined {
  const plant = installation.components.find(isPlant)
  return plant && sharedPartsOf(plant).homes[1]
}
/** Whether a generation of a plant that `haveOnePlant` found may have this kind. */
export const isPlantKind = (kind: string | undefined) => kind === BOILER || kind === PUMP

/** Checks a boiler or a heat pump that serves all of them, with `homes` homes together. */
export function checkPlant(declarations: readonly StudyDeclaration[], homes: number, { path, all, together }: Sharers): void {
  const at = declarations.map(plantOf), plants = declarations.map(({ installation }, i) => installation.components[at[i]!] as Plant), name = plants[0]!.kind === BOILER ? 'boiler' : 'heat pump'
  const [first, ...others] = plants.map(sharedPartsOf) as [ReturnType<typeof sharedPartsOf>], where = (i: number) => `${path}[${i}].installation.components[${at[i]}]`
  check(first.homes[1] === homes, `${where(0)}.${first.homes[0]}`, `${together} have ${homes} flats. Give this number for their common ${name}.`)
  others.forEach((other: ReturnType<typeof sharedPartsOf>, k) => {
    const words: Record<string, unknown> = other.words
    for (const [field, value] of Object.entries(first.words)) check(same(value, words[field]), `${where(k + 1)}.${field}`, `${all} describe their common ${name} in the same words.`)
    // The pipes behind the plant are those of all homes, or of each zone or group alone.
    for (const key of ['pipes', 'loop'] as const) {
      const [one, two] = [first[key][1], other[key][1]], ofAll = [one, two].map(network => (network as { homes?: number } | undefined)?.homes === homes)
      check(ofAll[0] === ofAll[1] && (!ofAll[0] || same(one, two)), `${where(k + 1)}.${other[key][0]}`, `Pipes that ${all.toLowerCase()} share are declared whole and in the same words in each.`)
    }
  })
}

/** How years that act on each other through a plant end. */
export interface SettleOption {
  /**
   * How long the years are repeated when one boiler or heat pump serves several zones or groups: until no printed figure can change, or until no hour does. Without this,
   * `HOURS` when hours are asked for, and `FIGURES` otherwise. It has no effect on other buildings.
   */
  readonly settle?: 'FIGURES' | 'HOURS'
}
export function checkSettle(settle: SettleOption['settle']): void {
  if (settle !== undefined && settle !== 'FIGURES' && settle !== 'HOURS') throw new TypeError('settle must be FIGURES or HOURS.')
}

export const MODES = ['dh', 'thc'] as const
export type Mode = typeof MODES[number]
/** What a zone or a group tells the others about a year: its hours on the plant, its own heating season, and the electricity it uses if both zones have panels. */
export interface Told { readonly dh: readonly ZoneOnPlantHour[], readonly thc: readonly ZoneOnPlantHour[], readonly season: readonly boolean[], readonly uses: readonly number[] }
/** 0.001 Wh in an hour, or 0.001 K, for a zone with all its flats. */
const SAME_HOUR = 1e-3
/**
 * What a year of one zone may differ from the one before, when only the figures count (AMB-220).
 * Consumption: 1 Wh that a zone asks changes at most about 2 Wh of the energy of the other. So 5 Wh for each m² of the smaller zone is 0.01 kWh/m² of Cep.
 * DH: at most about 15 % of it changes the heat among the rooms, shared by area. Rooms that lose 0.5 W/K for each m² are then 0.15 °C·h warmer with 0.5 Wh/m² of the building.
 */
export const figureLimitsWh = (areas: readonly number[]): Record<Mode, number> => ({ thc: 5 * Math.min(...areas), dh: 0.5 * areas.reduce((sum, area) => sum + area, 0) })
const nearly = (one: unknown, other: unknown): boolean => typeof one === 'number' && typeof other === 'number' ? Math.abs(one - other) <= SAME_HOUR
  : one !== null && typeof one === 'object' ? Object.entries(one).every(([key, value]) => nearly(value, (other as Record<string, unknown> | undefined)?.[key])) : one === other

/**
 * How far apart two hours of a zone are for the plant, in Wh. A kelvin of its water changes what it uses by less than 1 % of its heat.
 * `beside` is what the others ask in the hour: it goes through the same water.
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
/**
 * The same for a year, beside the years of the others. In DH an hour in which all others heat does not count: more heat among their rooms only replaces that of
 * their radiators.
 */
function yearApartWh(mode: Mode, one: Told, other: Told, beside: readonly Told[]): number {
  const others = togetherOnPlant(beside.map(told => told[mode])), used = mode === 'dh' ? 0 : one.uses.reduce((sum, wh, i) => sum + Math.abs(wh - other.uses[i]!), 0)
  return used + one[mode].reduce((sum, hour, i) => mode === 'dh' && beside.every(told => (told.dh[i]?.heatingWh ?? 0) > 0) ? sum : sum + apartWh(hour, other[mode][i]!, others[i]), 0)
}
/** How far apart two years of a zone or group are in each mode, against the limits for the figures. Without limits: whether every hour is the same. */
function partOfLimit(now: Told, before: Told, beside: readonly Told[], mode: Mode, limitsWh: Record<Mode, number> | undefined): number {
  if (now[mode].length !== before[mode].length) return Infinity
  if (limitsWh !== undefined) return yearApartWh(mode, now, before, beside) / limitsWh[mode]
  return now[mode].every((hour, i) => nearly(hour, before[mode][i])) && nearly(now.uses, before.uses) ? 0 : Infinity
}
/**
 * Whether the years of `changed` are those before them, for the figures or for every hour. Each is given with the years of the others on the plant.
 * What several of them change reaches the others together, so it is added up.
 */
export function sameYears(changed: readonly { readonly now: Told, readonly before: Told, readonly beside: readonly Told[] }[], modes: readonly Mode[], limitsWh?: Record<Mode, number>): boolean {
  if (!changed.every(({ now, before }) => same(now.season, before.season) && now.uses.length === before.uses.length)) return false
  return modes.every(mode => changed.reduce((sum, { now, before, beside }) => sum + partOfLimit(now, before, beside, mode, limitsWh), 0) <= 1)
}
