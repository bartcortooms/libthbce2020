// Boilers or a heat network for several uses of a building, such as homes above offices (AMB-462): what each use says of them, and the years of these uses side by side.
import { boilerIn, check, networksOfHomes } from './common-plant.js'
import { usesOf } from './zones.js'
import { ConsumerInputError } from './method/composition/consumer-input.js'
import type { BioclimaticDeclaration, StudyDeclaration } from './house.js'
import type { SharedHeatGeneratorDeclaration } from './method/core/generation/shared-heat-generator.js'
import { boilersIn, isOfBoiler, tankOfBoiler, type OfficeWaterOfBoiler } from './method/simulation/office-boiler.js'
import { canBeCommon, type CommonMachines } from './method/simulation/office-common-plant.js'
import type { OfficeEquipment } from './method/simulation/office-dh.js'
import { substationIn } from './method/simulation/office-heat-network.js'
import type { PanelsOfUses } from './method/simulation/photovoltaic-self-consumption.js'
import { runZonesOfGroups, type GroupInZone, type ZoneOfPlaces } from './method/simulation/shared-zone-dh.js'
import { floorTogether, type FloorOfNetworks } from './method/core/thermal-model/zones-on-one-plant.js'
import type { SharedGenerationSeason } from './method/simulation/thc-hourly-controls.js'

type Declared = StudyDeclaration | BioclimaticDeclaration
/** What one study says of boilers or a network that can serve other uses too. */
interface Said { readonly name: string, readonly path: string, readonly machines: CommonMachines, readonly connection: string | undefined, readonly constantWaterC: number | undefined,
  /** The field that says that other uses have it too, and whether it is there. */ readonly mark: string, readonly isMarked: boolean }

/** What the boilers of homes do for their hot water, which is always theirs. */
function ofHomes(study: StudyDeclaration): Said | undefined {
  const found = boilerIn(study)
  if (!found) return undefined
  const { path, boiler: { installation, hotWater } } = found, { generator, tank, ecsOperatingWaterC, unheatedBufferFactor, generationControl } = installation
  return { name: generator.generationId, path, mark: path + '.installation.servesOtherUses', isMarked: installation.servesOtherUses === true, connection: usesOf(study)?.seasonalNetworkConnections?.connection, constantWaterC: generationControl.kind === 'CONSTANT' ? generationControl.constantWaterC : undefined,
    machines: { generator: generator as unknown as SharedHeatGeneratorDeclaration, bufferFactor: unheatedBufferFactor,
      hotWater: { departureC: hotWater.declaration.distributionTemperature, ...(ecsOperatingWaterC !== undefined && { boilerWaterC: ecsOperatingWaterC }), ...(tank && { tank: tank as unknown as NonNullable<NonNullable<CommonMachines['hotWater']>['tank']> }) } } }
}
const waterOf = (water: OfficeWaterOfBoiler): NonNullable<CommonMachines['hotWater']> =>
  ({ departureC: water.pipes.temperatureC, ...(water.kind === 'FROM_THE_BOILER' ? { boilerWaterC: water.boilerWaterC } : { tank: tankOfBoiler(water) }) })
function ofRooms({ heating, hotWater }: OfficeEquipment): Said | undefined {
  if (!canBeCommon(heating) || heating.sharedAs === undefined) return undefined
  const owner = { generatorId: heating.sharedAs, generationId: heating.sharedAs }, groupId = 'group'
  return { name: heating.sharedAs, path: 'officeEquipment.heating', mark: 'officeEquipment.heating.sharedAs', isMarked: true, connection: heating.connection, constantWaterC: heating.kind === 'BOILER' ? heating.constantWaterC : undefined,
    machines: { generator: { ...(heating.kind === 'BOILER' ? boilersIn(heating, groupId) : substationIn(heating, groupId)), ...owner } as SharedHeatGeneratorDeclaration, bufferFactor: heating.bufferFactor ?? 1, ...(isOfBoiler(hotWater) && { hotWater: waterOf(hotWater) }) } }
}
const said = (study: Declared): Said | undefined => 'installation' in study ? ofHomes(study) : ofRooms((study.officeEquipment ?? {}) as unknown as OfficeEquipment)

/**
 * ✅ The m² that the networks of a study serve on a plant of several uses. That of the radiators and that of each unit for fresh air both count with the floor of the group
 * (Annexe III Eq. 943, p. 616, and Eq. 990, p. 666), so a group with both counts twice. Hot water counts where it comes from the plant (Eq. 992, p. 667).
 */
export function networksIn(study: Declared, areaM2: number): FloorOfNetworks {
  if ('installation' in study) return networksOfHomes(study, areaM2)
  const { heating, hotWater } = (study.officeEquipment ?? {}) as unknown as OfficeEquipment
  const coils = canBeCommon(heating) ? (heating.airUnit ? 1 : 0) + (heating.otherAirUnits?.length ?? 0) : 0
  return { heatingM2: areaM2 * (1 + coils), hotWaterM2: isOfBoiler(hotWater) ? areaM2 : 0 }
}

/** Names of the owner and where a value comes from. They do not change the machine. */
const LABELS = new Set(['service', 'generatorId', 'generationId', 'groupId', 'productId', 'tankId', 'source', 'basis', 'declarationReference'])
/** The same words for the same machine, in whatever order they are given. */
const wordsOf = (value: unknown): string => JSON.stringify(value, (key, item: unknown) => LABELS.has(key) ? undefined : item !== null && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : 1)) : item)
const alike = (a: unknown, b: unknown) => wordsOf(a) === wordsOf(b)

/** One study of a use, and where it stands. */
export interface StudyOfUse { readonly use: number, readonly path: string, readonly study: Declared }
/** Boilers or a network, and the uses that they serve. */
export interface PlantOfUses { readonly name: string, readonly uses: readonly number[], readonly machines: CommonMachines, readonly isAlwaysConnected: boolean }

const isOfHomes = ({ study }: StudyOfUse) => 'installation' in study
/** What is calculated for one use alone. */
function checkMachines({ hotWater }: CommonMachines, at: string) {
  check(!hotWater?.tank?.heatPump && !hotWater?.tank?.exchangerForHotWater, at + '.installation.tank', 'A tank of heating water, or one that heat pumps warm first, is calculated for one use alone (AMB-462).')
}
/** Checks what the studies say of the plants that they share by name, and gives these plants. `profileOf`: how each use calculates. */
export function plantsOfUses(placed: readonly StudyOfUse[], profileOf: (study: Declared) => unknown): readonly PlantOfUses[] {
  const all = placed.flatMap(one => { const own = said(one.study); return own ? [{ ...one, said: own }] : [] }), names = new Set(all.filter(one => all.some(other => other.use !== one.use && other.said.name === one.said.name)).map(one => one.said.name))
  for (const { path, said: { name, mark, isMarked } } of all) {
    check(!isMarked || names.has(name), `${path}.${mark}`, 'No other use of the building has equipment with this name.')
    check(isMarked || !names.has(name), `${path}.${mark}`, 'Give servesOtherUses: true for homes whose boilers or heat network also serve another use, so that nobody calculates them without it.')
  }
  return [...names].map(name => {
    const on = all.filter(one => one.said.name === name), [first] = on as [typeof on[number]], uses = [...new Set(on.map(({ use }) => use))], at = (one: typeof first) => `${one.path}.${one.said.path}`
    check(placed.every(one => !uses.includes(one.use) || on.some(other => other.study === one.study)), at(first), 'Boilers or a heat network for several uses serve all groups of each of them.')
    check(new Set(on.filter(isOfHomes).map(({ use }) => use)).size < 2, at(first), 'Houses and flats behind one plant are not calculated. Of the uses that share boilers or a heat network, one can be homes.')
    const waters = on.flatMap(one => one.said.machines.hotWater ? [{ one, water: one.said.machines.hotWater }] : []), water = waters[0]?.water
    for (const one of on) {
      const { machines: { generator, bufferFactor }, connection, constantWaterC } = one.said
      check(alike(generator, first.said.machines.generator) && (generator.location === 'HEATED_VOLUME' || bufferFactor === first.said.machines.bufferFactor), at(one), 'All uses describe their common boilers or substations, and the space around them, in the same words.')
      check(connection === first.said.connection && connection !== undefined, at(one), 'Say in every use whether the networks of the common generation can be closed off: PERMANENT or ISOLATABLE, the same in all (Annexe III Eqs. 839 and 840).')
      check(constantWaterC === first.said.constantWaterC, at(one), 'The common generation has one temperature of its water, or follows what all circuits need.')
      check(alike(profileOf(one.study), profileOf(first.study)), at(one), 'All uses on a common plant take the same rules, so that each sees the same plant.')
    }
    for (const { one, water: own } of waters) check(alike(own, water), one.path, 'The uses that have their hot water from the common generation describe the same tank, or the same water in the boilers, and it leaves for the taps equally warm.')
    checkMachines(first.said.machines, at(first))
    return { name, uses, isAlwaysConnected: first.said.connection === 'PERMANENT', machines: { ...first.said.machines, ...(water && { hotWater: water }) } }
  })
}

/** The place of one use on a common plant, in one calculation of all of them. */
export interface PlaceOnPlant {
  readonly machines: CommonMachines
  /** The floor area of all uses on it: SHAB of homes and SU of the others. */
  readonly areaM2: number
  /** What the networks of all uses on it serve. */
  readonly networks: FloorOfNetworks
  /** The season of one more group on it. Undefined when the networks can be closed off. */
  readonly season: () => SharedGenerationSeason | undefined
  /** Runs the years of this use beside those of the others, hour by hour. */
  readonly run: <Result>(year: string, members: readonly GroupInZone<Result>[], zones: readonly ZoneOfPlaces[]) => Promise<Result[]>
}
/** What a use shares with the others of its building: solar panels (AMB-652), and what heats it (AMB-462). */
export interface SharedByUses { readonly panels?: PanelsOfUses, readonly plant?: PlaceOnPlant }

interface Waiting { readonly members: readonly GroupInZone<unknown>[], readonly zones: readonly ZoneOfPlaces[], readonly resolve: (results: unknown[]) => void, readonly reject: (error: unknown) => void }
const anotherFailed = () => new ConsumerInputError({ code: 'UNSUPPORTED_RESIDENTIAL_SCOPE', inputPaths: ['uses'], message: 'Another use of this building cannot be calculated. They share what heats them, so none of them has a result.' })

/** Where the uses on one plant wait for each other, once for each year that they calculate. `uses`: the floor of each, and what its networks serve. */
export function usesTogether({ machines, isAlwaysConnected }: PlantOfUses, uses: readonly { readonly areaM2: number, readonly networks: FloorOfNetworks }[]) {
  const count = uses.length, areaM2 = uses.reduce((sum, use) => sum + use.areaM2, 0), networks = floorTogether(uses.map(use => use.networks))
  const years = new Map<string, Map<number, Waiting>>(), gone = new Map<number, Set<string>>(), seasons: boolean[][] = []
  const go = (name: string) => {
    const here = years.get(name)
    if (!here) return
    if ([...gone.values()].some(came => !came.has(name))) {
      for (const { reject } of here.values()) reject(anotherFailed())
      return
    }
    if (here.size < count) return
    let failed: number | undefined
    const all = [...here].sort(([a], [b]) => a - b), members: GroupInZone<unknown>[] = [], zones: ZoneOfPlaces[] = [], from: number[] = []
    for (const [use, own] of all) {
      const start = members.length
      from.push(start)
      zones.push(...own.zones.map(zone => ({ ...zone, places: zone.places.map(i => start + i) })))
      // The number of the use is that of a building of its own: nothing passes between them but what they ask of the plant.
      members.push(...own.members.map(member => ({ ...member, building: use, within: <T>(body: () => T): T => { try { return member.within(body) } catch (error) { failed = use; throw error } } })))
    }
    try {
      const results = runZonesOfGroups(members, zones, [members.map((_, i) => i)])
      all.forEach(([, { members: own, resolve }], k) => { resolve(results.slice(from[k]!, from[k]! + own.length)) })
    } catch (error) {
      for (const [use, { reject }] of all) reject(failed === undefined || failed === use ? error : anotherFailed())
    }
  }
  const season = (): SharedGenerationSeason | undefined => {
    if (!isAlwaysConnected) return undefined
    const own: boolean[] = []
    seasons.push(own)
    return { own, others: hour => seasons.some(other => other !== own && other[hour] === true) }
  }
  return {
    place: (use: number): PlaceOnPlant => ({ machines, areaM2, networks, season,
      run: <Result>(year: string, members: readonly GroupInZone<Result>[], zones: readonly ZoneOfPlaces[]) => new Promise<Result[]>((resolve, reject) => {
        const here = years.get(year) ?? new Map<number, Waiting>()
        years.set(year, here.set(use, { members: members as readonly GroupInZone<unknown>[], zones, resolve: resolve as Waiting['resolve'], reject }))
        go(year)
      }) }),
    /** A use has ended. The others do not wait for a year of it that never came. */
    left(use: number) {
      gone.set(use, new Set([...years].flatMap(([name, here]) => here.has(use) ? [name] : [])))
      for (const name of years.keys()) go(name)
    }
  }
}
