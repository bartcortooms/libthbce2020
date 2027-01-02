// A boiler or heat pump that several zones of a building or groups of a zone share: what they must declare alike (AMB-220, AMB-233).
import { HouseInputError } from './input.js'
import type { StudyDeclaration } from './house.js'
import type { FloorOfNetworks } from './method/core/thermal-model/zones-on-one-plant.js'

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

/** The generations that cool the rooms of a study. None cools a group that is not cooled (`i_clim` in Annexe III Eq. 839). */
function coolingGenerationsOf({ building, installation }: StudyDeclaration): readonly string[] {
  if (!building.zones.some(({ isCooled }) => isCooled)) return []
  return installation.components.flatMap(component => component.kind === COOLING_PUMP ? [component.installation.generator.generationId]
    : component.kind === AIR ? [component.generator, ...(component.generator.otherGenerations ?? [])].map(({ generationId }) => generationId) : [])
}
/** Of those that share a season with each, the ones that the same generation cools. They share the season of the cooling too (Eqs. 839 and 840). */
export function cooledWith(declarations: readonly StudyDeclaration[], seasons: readonly (readonly number[])[]): readonly (readonly number[])[] {
  const cooling = declarations.map(coolingGenerationsOf)
  return seasons.map((others, i) => others.filter(k => cooling[k]!.some(id => cooling[i]!.includes(id))))
}

/** The generations of electric heaters that warm the rooms, also of those beside a heat pump. Each consumes what it supplies (Annexe III Eqs. 1065 to 1070). */
export function heaterGenerationsOf({ installation }: StudyDeclaration): ReadonlySet<string> {
  const found = new Set<string>()
  const visit = (value: unknown) => {
    if (value === null || typeof value !== 'object') return
    const { kind, service, generationId } = value as Record<string, unknown>
    if (kind === 'DIRECT_JOULE' && service === 'HEATING' && typeof generationId === 'string') found.add(generationId)
    Object.values(value).forEach(visit)
  }
  installation.components.forEach(visit)
  return found
}

const BOILER = 'NATURAL_GAS_CONDENSING_COMBI_BOILER'
const WOOD = 'WOOD_BOILER'
const SUBSTATION = 'HEAT_NETWORK_SUBSTATION'
const PUMP = 'SHARED_AIR_WATER_HEAT_PUMP'
const HEATING_PUMP = 'HEATING_ONLY_AIR_WATER_HEAT_PUMP'
const COOLING_PUMP = 'REVERSIBLE_AIR_WATER_HEAT_PUMP'
type Component = StudyDeclaration['installation']['components'][number]
type Boiler = Extract<Component, { kind: typeof BOILER | typeof WOOD | typeof SUBSTATION }>
type Pump = Extract<Component, { kind: typeof PUMP }>
/** It heats the rooms alone (AMB-348), or heats and cools them (AMB-351). */
type HeatingPump = Extract<Component, { kind: typeof HEATING_PUMP | typeof COOLING_PUMP }>
/** What can heat the rooms, or the rooms and the water, of several zones or groups. */
type Plant = Boiler | Pump | HeatingPump
const isPump = (plant: Plant): plant is Pump => plant.kind === PUMP
const isHeatingPump = (plant: Plant): plant is HeatingPump => plant.kind === HEATING_PUMP || plant.kind === COOLING_PUMP
/** Whether a component of this kind can be a common plant. */
export const isPlantKind = (kind: string | undefined) => kind === BOILER || kind === WOOD || kind === SUBSTATION || kind === PUMP || kind === HEATING_PUMP || kind === COOLING_PUMP
const isPlant = (component: Component): component is Plant => isPlantKind(component.kind)
const NAMES = { [BOILER]: 'boiler', [WOOD]: 'boiler', [SUBSTATION]: 'substation', [PUMP]: 'heat pump', [HEATING_PUMP]: 'heat pump', [COOLING_PUMP]: 'heat pump' } as const
const plantOf = ({ installation }: StudyDeclaration) => installation.components.findIndex(isPlant)
/** The part of the floor that electric heaters beside the radiators or the heated floor of a plant heat, such as towel rails. */
function besideWater(plant: Plant): number {
  if (isHeatingPump(plant)) return plant.installation.electricEmitter?.servedAreaRatio ?? 0
  return isPump(plant) && 'electric' in plant.emitter ? plant.emitter.electric.servedAreaRatio : 0
}
/** What the networks of homes serve: the rooms that are not left to electric heaters (Annexe III Eq. 890, p. 593), the taps, and the rooms that the plant cools. */
export function networksOfHomes(study: StudyDeclaration, areaM2: number): FloorOfNetworks {
  const plant = study.installation.components.find(isPlant)
  return { heatingM2: areaM2 * (1 - (plant ? besideWater(plant) : 0)), hotWaterM2: areaM2, ...(plant?.kind === COOLING_PUMP && coolingGenerationsOf(study).length > 0 && { coolingM2: areaM2 }) }
}
const generationOf = (plant: Plant) => isPump(plant) ? plant.system.heatPump.generationId : plant.installation.generator.generationId

/** The boiler or substation of a study of homes, with its path. One with other homes that have boilers of their own (`unlikeHomes`) serves nobody else. */
export function boilerIn(study: StudyDeclaration): { readonly path: string, readonly boiler: Boiler } | undefined {
  const at = plantOf(study), plant = study.installation.components[at]
  return plant && isPlant(plant) && !isPump(plant) && !isHeatingPump(plant) && plant.installation.unlikeHomes === undefined ? { path: `installation.components[${at}]`, boiler: plant } : undefined
}

/** The heat pump of a study of homes, with its path. */
export function pumpIn(study: StudyDeclaration): { readonly path: string, readonly pump: Pump | HeatingPump } | undefined {
  const at = plantOf(study), plant = study.installation.components[at]
  return plant && isPlant(plant) && (isPump(plant) || isHeatingPump(plant)) ? { path: `installation.components[${at}]`, pump: plant } : undefined
}

/** What all of them say in the same words about their boiler or substation. The circuits and the radiators in the flats are their own. */
function boilerWords(boiler: Boiler) {
  const { generator, homes, servesOtherUses, tank, ecsOperatingWaterC, unheatedBufferFactor, generationControl } = boiler.installation
  return { 'installation.generator': { ...generator, groupId: undefined }, 'installation.homes': homes, 'installation.servesOtherUses': servesOtherUses, 'installation.tank': tank, 'installation.ecsOperatingWaterC': ecsOperatingWaterC,
    'installation.unheatedBufferFactor': unheatedBufferFactor, 'installation.generationControl': { ...generationControl, distributionMaximumC: undefined } }
}

/** The same for a heat pump (AMB-226). */
function pumpWords({ system: { heatPump, storage, heatingBackup, boilerBackup, homes, servesOtherUses, tanks, secondary } }: Pump) {
  const { heating, ecs, ...machine } = heatPump
  return { 'system.heatPump': { ...machine, groupId: undefined, heating: { ...heating, groupId: undefined }, ecs }, 'system.storage': { ...storage, groupId: undefined }, 'system.homes': homes, 'system.servesOtherUses': servesOtherUses,
    'system.tanks': tanks, 'system.heatingBackup': heatingBackup && { ...heatingBackup, groupId: undefined }, 
    'system.boilerBackup': boilerBackup && { ...boilerBackup, generator: { ...boilerBackup.generator, groupId: undefined } },
    'system.secondary.distributionTemperature': secondary.distributionTemperature }
}
/** The same for a heat pump that heats the rooms alone. */
function heatingPumpWords({ installation: { generator, homes, servesOtherUses, unheatedBufferFactor, generationControl, cooling }, ...pump }: HeatingPump) {
  const heatingBackup = 'heatingBackup' in pump ? pump.heatingBackup : undefined
  return { 'installation.generator': { ...generator, groupId: undefined }, 'installation.homes': homes, 'installation.servesOtherUses': servesOtherUses, 'installation.unheatedBufferFactor': unheatedBufferFactor,
    'installation.generationControl': { ...generationControl, distributionMaximumC: undefined }, heatingBackup: heatingBackup && { ...heatingBackup, groupId: undefined },
    ...(cooling && { 'installation.cooling.machine': cooling.machine, 'installation.cooling.commonPipes': cooling.commonPipes, 'installation.cooling.constantWaterC': cooling.constantWaterC }) }
}
/** The words, the homes, the heating pipes and the loop of a common plant. */
const sharedPartsOf = (plant: Plant) => isHeatingPump(plant)
  ? { words: heatingPumpWords(plant), homes: ['installation.homes', plant.installation.homes], pipes: ['installation.hydraulic.intergroup', plant.installation.hydraulic.intergroup], loop: ['', undefined] } as const
  : !isPump(plant)
  ? { words: boilerWords(plant), homes: ['installation.homes', plant.installation.homes], pipes: ['installation.hydraulic.intergroup', plant.installation.hydraulic.intergroup],
    loop: ['hotWater.declaration.primaryNetwork', plant.hotWater.declaration.primaryNetwork] } as const
  : { words: pumpWords(plant), homes: ['system.homes', plant.system.homes], pipes: ['hydraulic.intergroup', plant.hydraulic.intergroup],
    loop: ['system.secondary.primaryNetwork', plant.system.secondary.primaryNetwork] } as const

/** Those that share a plant: the two zones of a building (AMB-220), the groups of a zone (AMB-233), or the zones of several buildings (AMB-256). */
export interface Sharers { readonly all: string, readonly together: string, readonly pathOf: (i: number) => string
  /** The number of the building of each, where there are several, and the homes of each building. */
  readonly buildings?: { readonly of: readonly number[], readonly homes: readonly number[] } }
export const ZONES: Sharers = { pathOf: i => `zones[${i}]`, all: 'Both zones', together: 'Both zones together' }
export const GROUPS: Sharers = { pathOf: i => `groups[${i}]`, all: 'All groups', together: 'All groups together' }

/** Whether all name the generation of one boiler or heat pump. */
export function haveOnePlant(declarations: readonly StudyDeclaration[]): boolean {
  const [first, ...others] = declarations.map(study => study.installation.components.find(isPlant))
  return first !== undefined && others.every(plant => plant !== undefined && plant.kind === first.kind && generationOf(plant) === generationOf(first))
}
/** The generation of the common plant of a study, if it has a machine that can be one. */
export function plantGenerationOf({ installation }: StudyDeclaration): string | undefined {
  const plant = installation.components.find(isPlant)
  return plant && generationOf(plant)
}
/** The homes that the plant of a study says it serves, if it says so. */
export function homesOnPlant({ installation }: StudyDeclaration): number | undefined {
  const plant = installation.components.find(isPlant)
  return plant && sharedPartsOf(plant).homes[1]
}

/** Checks a boiler or a heat pump that serves all of them, with `homes` homes together. */
export function checkPlant(declarations: readonly StudyDeclaration[], homes: number, { pathOf, all, together, buildings }: Sharers): void {
  const at = declarations.map(plantOf), plants = declarations.map(({ installation }, i) => installation.components[at[i]!] as Plant), name = NAMES[plants[0]!.kind]
  const [first, ...others] = plants.map(sharedPartsOf) as [ReturnType<typeof sharedPartsOf>], where = (i: number) => `${pathOf(i)}.installation.components[${at[i]}]`
  plants.forEach((plant, i) => check(!isPump(plant) || plant.system.bufferTank === undefined || plants.length === 1, `${where(i)}.system.bufferTank`, 'A buffer tank for heating is calculated for the heat pump of one house, not for a common one.'))
  check(first.homes[1] === homes, `${where(0)}.${first.homes[0]}`, `${together} have ${homes} flats. Give this number for their common ${name}.`)
  others.forEach((other: ReturnType<typeof sharedPartsOf>, k) => {
    const words: Record<string, unknown> = other.words
    for (const [field, value] of Object.entries(first.words)) check(same(value, words[field]), `${where(k + 1)}.${field}`, `${all} describe their common ${name} in the same words.`)
  })
  const parts = [first, ...others], homesOf = (network: unknown) => (network as { homes?: number } | undefined)?.homes
  // The pipes behind the plant are those of all homes, of one building, or of each zone or group alone.
  const alike = (members: readonly number[], served: number, whose: string) => {
    const [one, ...more] = members as [number]
    for (const key of ['pipes', 'loop'] as const) for (const i of more) {
      const [mine, theirs] = [parts[one]![key][1], parts[i]![key][1]], common = [mine, theirs].map(network => homesOf(network) === served)
      check(common[0] === common[1] && (!common[0] || same(mine, theirs)), `${where(i)}.${parts[i]![key][0]}`, `Pipes that ${whose.toLowerCase()} share are declared whole and in the same words in each.`)
    }
  }
  alike(parts.map((_, i) => i), homes, all)
  buildings?.homes.forEach((served, b) => { alike(parts.flatMap((_, i) => buildings.of[i] === b ? [i] : []), served, ZONES.all) })
}

/** Whether the plant of a study stands among the rooms, which it then warms. */
export function warmsRooms({ installation }: StudyDeclaration): boolean {
  const plant = installation.components.find(isPlant)
  return plant !== undefined && !isHeatingPump(plant) && (plant.kind === PUMP ? plant.system.storage.position.kind === 'HEATED_VOLUME' : plant.installation.generator.location === 'HEATED_VOLUME')
}

export interface SettleOption {
  /** Has no effect any more. Until version 0.11.0 the years of zones or groups on one plant were repeated, and this said until when. They now run side by side, and every hour is exact. */
  readonly settle?: 'FIGURES' | 'HOURS'
}
export function checkSettle(settle: SettleOption['settle']): void {
  if (settle !== undefined && settle !== 'FIGURES' && settle !== 'HOURS') throw new TypeError('settle must be FIGURES or HOURS.')
}

const AIR = 'REVERSIBLE_AIR_TO_AIR_HEAT_PUMP'
/** Whether a component of this kind is a reversible air-to-air machine, whose generations can serve units of several groups (AMB-271). */
export const isAirMachines = (kind: string | undefined) => kind === AIR
/** The generations of the indoor units of a study, with their machines in words that do not name the group. */
function airGenerationsOf({ installation }: StudyDeclaration) {
  const at = installation.components.findIndex(({ kind }) => isAirMachines(kind)), component = installation.components[at]
  if (component?.kind !== AIR) return []
  const { generator } = component, path = `installation.components[${at}].generator`
  const all = [{ path, part: generator }, ...(generator.otherGenerations ?? []).map((part, i) => ({ path: `${path}.otherGenerations[${i}]`, part }))]
  return all.map(({ path: where, part: { generationId, homes, generatorId, identicalMachines, idleRatio, heating, cooling, others } }) =>
    ({ path: where, generationId, homes, words: { generatorId, identicalMachines, idleRatio, heating, cooling, others } }))
}
/** Checks every generation of indoor units that serves several groups, and says whether there is one (AMB-271). */
export function checkAirMachines(declarations: readonly StudyDeclaration[], homes: readonly number[], pathOf = GROUPS.pathOf): boolean {
  const all = declarations.flatMap((study, i) => airGenerationsOf(study).map(generation => ({ ...generation, i, where: `${pathOf(i)}.${generation.path}` })))
  for (const { generationId, homes: served, where, words } of all) {
    const members = all.filter(other => other.generationId === generationId), count = members.reduce((sum, { i }) => sum + homes[i]!, 0), [first] = members as [typeof all[number]]
    check(members.length === 1 ? served === undefined : served === count, `${where}.homes`, members.length === 1 ? 'This generation serves one group only. Leave out its homes.' : `The groups on this generation have ${count} homes. Give this number in each.`)
    check(same(words, first.words), where, 'The groups describe a generation that they share in the same words.')
  }
  return all.some(({ homes: served }) => served !== undefined)
}
