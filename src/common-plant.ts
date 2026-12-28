// A boiler or heat pump that several zones of a building or groups of a zone share: what they must declare alike (AMB-220, AMB-233).
import { HouseInputError } from './input.js'
import type { StudyDeclaration } from './house.js'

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
const WOOD = 'WOOD_BOILER'
const SUBSTATION = 'HEAT_NETWORK_SUBSTATION'
const PUMP = 'SHARED_AIR_WATER_HEAT_PUMP'
type Component = StudyDeclaration['installation']['components'][number]
type Boiler = Extract<Component, { kind: typeof BOILER | typeof WOOD | typeof SUBSTATION }>
type Pump = Extract<Component, { kind: typeof PUMP }>
/** What can heat the rooms and the water of several zones or groups. */
type Plant = Boiler | Pump
const isPump = (plant: Plant): plant is Pump => plant.kind === PUMP
/** Whether a component of this kind can be a common plant. */
export const isPlantKind = (kind: string | undefined) => kind === BOILER || kind === WOOD || kind === SUBSTATION || kind === PUMP
const isPlant = (component: Component): component is Plant => isPlantKind(component.kind)
const NAMES = { [BOILER]: 'boiler', [WOOD]: 'boiler', [SUBSTATION]: 'substation', [PUMP]: 'heat pump' } as const
const plantOf = ({ installation }: StudyDeclaration) => installation.components.findIndex(isPlant)
const generationOf = (plant: Plant) => isPump(plant) ? plant.system.heatPump.generationId : plant.installation.generator.generationId

/** What all of them say in the same words about their boiler or substation. The circuits and the radiators in the flats are their own. */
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
const sharedPartsOf = (plant: Plant) => !isPump(plant)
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
/** The homes that the plant of a study says it serves, if it says so. */
export function homesOnPlant({ installation }: StudyDeclaration): number | undefined {
  const plant = installation.components.find(isPlant)
  return plant && sharedPartsOf(plant).homes[1]
}

/** Checks a boiler or a heat pump that serves all of them, with `homes` homes together. */
export function checkPlant(declarations: readonly StudyDeclaration[], homes: number, { pathOf, all, together, buildings }: Sharers): void {
  const at = declarations.map(plantOf), plants = declarations.map(({ installation }, i) => installation.components[at[i]!] as Plant), name = NAMES[plants[0]!.kind]
  const [first, ...others] = plants.map(sharedPartsOf) as [ReturnType<typeof sharedPartsOf>], where = (i: number) => `${pathOf(i)}.installation.components[${at[i]}]`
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
  return plant !== undefined && (plant.kind === PUMP ? plant.system.storage.position.kind === 'HEATED_VOLUME' : plant.installation.generator.location === 'HEATED_VOLUME')
}

export interface SettleOption {
  /** Has no effect any more. Until version 0.11.0 the years of zones or groups on one plant were repeated, and this said until when. They now run side by side, and every hour is exact. */
  readonly settle?: 'FIGURES' | 'HOURS'
}
export function checkSettle(settle: SettleOption['settle']): void {
  if (settle !== undefined && settle !== 'FIGURES' && settle !== 'HOURS') throw new TypeError('settle must be FIGURES or HOURS.')
}
