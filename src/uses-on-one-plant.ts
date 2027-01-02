// Boilers, a heat network or heat pumps for several uses of a building, such as homes above offices (AMB-462 and AMB-677): what each use says of them, and the years of these uses side by side.
import { boilerIn, check, networksOfHomes, pumpIn } from './common-plant.js'
import { usesOf } from './zones.js'
import { ConsumerInputError } from './method/composition/consumer-input.js'
import type { BioclimaticDeclaration, StudyDeclaration } from './house.js'
import type { IndirectHpStorageSystem } from './method/core/thermal-model/dh-indirect-hp-storage.js'
import { classOfFloor } from './method/core/thermal-model/underfloor-hydraulic-hour.js'
import type { SharedHeatGeneratorDeclaration } from './method/core/generation/shared-heat-generator.js'
import { boilersIn, isOfBoiler, tankOfBoiler, type OfficeWaterOfBoiler } from './method/simulation/office-boiler.js'
import { canBeCommon, type CommonBoilers, type CommonHeating, type CommonMachines } from './method/simulation/office-common-plant.js'
import type { OfficeAirWaterCircuits } from './method/simulation/office-circuits.js'
import type { BoilerBehindHeatPump } from './method/simulation/boiler-behind-heat-pump.js'
import type { CommonPumps } from './method/simulation/office-common-pumps.js'
import type { OfficeEquipment } from './method/simulation/office-dh.js'
import { substationIn } from './method/simulation/office-heat-network.js'
import type { HeatingBufferTank } from './method/core/thermal-model/heating-buffer-tank.js'
import { bufferTankOf } from './method/simulation/office-circuits.js'
import { tankOfMachine } from './method/simulation/office-one-machine.js'
import type { PanelsOfUses } from './method/simulation/photovoltaic-self-consumption.js'
import { runZonesOfGroups, type GroupInZone, type ZoneOfPlaces } from './method/simulation/shared-zone-dh.js'
import { floorTogether, type CoolingOfPlant, type FloorOfNetworks } from './method/core/thermal-model/zones-on-one-plant.js'
import type { SharedGenerationSeason } from './method/simulation/thc-hourly-controls.js'

type Declared = StudyDeclaration | BioclimaticDeclaration
/** The emitter class of radiators in Table 216 (§8.23.3.6.2). */
const RADIATORS = 2
/** What one study says of boilers, a network or heat pumps that can serve other uses too. */
interface Said { readonly name: string, readonly path: string, readonly machines: CommonMachines, readonly connection: string | undefined, readonly constantWaterC: number | undefined,
  /** The field that says that other uses have it too, and whether it is there. */ readonly mark: string, readonly isMarked: boolean,
  /** Why it cannot serve other uses, with the field. */ readonly refused?: { readonly at: string, readonly message: string } }

/** What the boilers of homes do for their hot water, which is always theirs. */
function boilersOfHomes(study: StudyDeclaration): Said | undefined {
  const found = boilerIn(study)
  if (!found) return undefined
  const { path, boiler: { installation, hotWater } } = found, { generator, tank, ecsOperatingWaterC, unheatedBufferFactor, generationControl } = installation
  return { name: generator.generationId, path, mark: path + '.installation.servesOtherUses', isMarked: installation.servesOtherUses === true, connection: usesOf(study)?.seasonalNetworkConnections?.connection, constantWaterC: generationControl.kind === 'CONSTANT' ? generationControl.constantWaterC : undefined,
    machines: { generator: generator as unknown as SharedHeatGeneratorDeclaration, bufferFactor: unheatedBufferFactor,
      hotWater: { departureC: hotWater.declaration.distributionTemperature, ...(ecsOperatingWaterC !== undefined && { boilerWaterC: ecsOperatingWaterC }), ...(tank && { tank: tank as unknown as NonNullable<NonNullable<CommonBoilers['hotWater']>['tank']> }) } } }
}
type PumpOfHomes = NonNullable<ReturnType<typeof pumpIn>>['pump']
/** One heat pump in few words, the same for homes and for rooms. `emitterClass` counts when the machine takes its class in Table 216 from the emitters. */
function pumpOf({ identicalMachines = 1, idleRatio, compressor, limits, performance }: CommonPumps['pumps'], emitterClass: number): CommonPumps['pumps'] {
  const { emitterTypology } = compressor as { readonly emitterTypology: unknown }
  return { identicalMachines, idleRatio, compressor: typeof emitterTypology === 'object' ? { ...compressor, emitterTypology: emitterClass } : compressor, limits, performance } as CommonPumps['pumps']
}
/** Equipment of homes on a heat pump that other uses cannot have too yet. */
function refusedOf(pump: PumpOfHomes): Said['refused'] {
  const only = 'Heat pumps on outdoor air that heat, cool and warm tanks are calculated for several uses, and electric heaters, gas boilers or a buffer tank behind them (AMB-677, AMB-683 and AMB-690 to AMB-692).', no = (at: string, what: string) => ({ at, message: `${what} is calculated for homes alone. ${only}` })
  if (pump.kind !== 'SHARED_AIR_WATER_HEAT_PUMP') return pump.installation.homes === undefined ? { at: 'installation.homes', message: 'Give the number of homes that the heat pump heats, also when it is 1.' } : undefined
  const { heatPump, unlikeHomes } = pump.system
  return heatPump.kind !== 'SHARED_AIR_OUTDOOR_WATER' ? no('system.heatPump.kind', 'A common heat pump on the ground or on the air of the ventilation')
    : unlikeHomes ? no('system.unlikeHomes', 'A group of homes with different heat pumps') : undefined
}
/** The tank of homes, in the words that the other uses have for it. */
function tankIn(storage: IndirectHpStorageSystem): IndirectHpStorageSystem {
  const { backup } = storage
  return (backup !== 'NONE' && 'heatedFraction' in backup && backup.heatedFraction.status === 'SOURCE_DEFAULT_HALF' ? { ...storage, backup: { ...backup, heatedFraction: { status: 'ENTERED', fraction: 0.5 } } } : storage) as IndirectHpStorageSystem
}
/** AMB-690 and AMB-691: what stands behind the heat pump of homes, in the words that the other uses have for it. */
function heatersBehind(pump: PumpOfHomes): Pick<CommonPumps, 'backup'> {
  if (pump.kind === 'SHARED_AIR_WATER_HEAT_PUMP' && pump.system.boilerBackup) return { backup: { boiler: pump.system.boilerBackup.generator as unknown as BoilerBehindHeatPump['generator'] } }
  const heaters = pump.kind === 'SHARED_AIR_WATER_HEAT_PUMP' ? pump.system.heatingBackup : 'heatingBackup' in pump ? pump.heatingBackup : undefined
  return heaters ? { backup: { nominalPowerW: Number(heaters.nominalPowerW) } } : {}
}
/** The heat pump of homes, with or without their hot water. */
function pumpOfHomes(study: StudyDeclaration): Said | undefined {
  const found = pumpIn(study)
  if (!found) return undefined
  const { path, pump } = found, refused = refusedOf(pump), { owner, heating, emitter, generationControl } = pump.kind === 'SHARED_AIR_WATER_HEAT_PUMP'
    ? { owner: pump.system, heating: pump.system.heatPump, emitter: pump.emitter, generationControl: pump.generationControl } : { owner: pump.installation, heating: pump.installation.generator, emitter: pump.installation.emitter, generationControl: pump.installation.generationControl }
  const mode = ('heating' in heating ? heating.heating : heating) as unknown as CommonPumps['pumps'], ecs = 'ecs' in heating ? heating.ecs as unknown as NonNullable<CommonPumps['hotWater']>['mode'] : undefined
  return { name: heating.generationId, path, mark: `${path}.${pump.kind === 'SHARED_AIR_WATER_HEAT_PUMP' ? 'system' : 'installation'}.servesOtherUses`, isMarked: owner.servesOtherUses === true, connection: usesOf(study)?.seasonalNetworkConnections?.connection,
    constantWaterC: generationControl.kind === 'CONSTANT' ? generationControl.constantWaterC : undefined, ...(refused && { refused }),
    machines: { pumps: pumpOf(mode, emitter.kind === 'SINGLE_HYDRONIC_UNDERFLOOR' ? classOfFloor(emitter as unknown as Parameters<typeof classOfFloor>[0]) : RADIATORS), ...heatersBehind(pump), ...(pump.kind === 'SHARED_AIR_WATER_HEAT_PUMP' && pump.system.bufferTank && { bufferTank: pump.system.bufferTank as unknown as HeatingBufferTank }), ...(pump.kind === 'REVERSIBLE_AIR_WATER_HEAT_PUMP' && { cooling: { machine: pump.installation.cooling.machine as unknown as CoolingOfPlant['machine'], ...(pump.installation.cooling.constantWaterC !== undefined && { constantWaterC: pump.installation.cooling.constantWaterC }) } }), ...(pump.kind === 'SHARED_AIR_WATER_HEAT_PUMP' && ecs && { hotWater: { mode: { limits: ecs.limits, performance: ecs.performance }, tank: tankIn(pump.system.storage as unknown as IndirectHpStorageSystem), tanks: pump.system.tanks ?? 1,
      departureC: pump.system.secondary.distributionTemperature } }) } }
}
const ofHomes = (study: StudyDeclaration) => boilersOfHomes(study) ?? pumpOfHomes(study)
const waterOf = (water: OfficeWaterOfBoiler): NonNullable<CommonBoilers['hotWater']> =>
  ({ departureC: water.pipes.temperatureC, ...(water.kind === 'FROM_THE_BOILER' ? { boilerWaterC: water.boilerWaterC } : { tank: tankOfBoiler(water) }) })
function ofRooms({ heating, hotWater }: OfficeEquipment): Said | undefined {
  if (!canBeCommon(heating) || heating.sharedAs === undefined) return undefined
  return { name: heating.sharedAs, path: 'officeEquipment.heating', mark: 'officeEquipment.heating.sharedAs', isMarked: true, connection: heating.connection, constantWaterC: heating.kind === 'HEAT_NETWORK' ? undefined : heating.constantWaterC,
    machines: heating.kind === 'AIR_TO_WATER_CIRCUITS' ? pumpsOfRooms(heating, hotWater) : boilersOfRooms(heating, heating.sharedAs, hotWater) }
}
function pumpsOfRooms(heating: OfficeAirWaterCircuits, water: OfficeEquipment['hotWater']): CommonPumps {
  const { machine, cooling, backup, bufferTank } = heating, { hotWater: mode } = machine
  return { pumps: pumpOf(machine, RADIATORS), ...(bufferTank && { bufferTank: bufferTankOf(bufferTank, heating) }), ...(backup && { backup: 'boiler' in backup ? { boiler: boilersIn(backup, 'group') as BoilerBehindHeatPump['generator'] } : backup }), ...(cooling && { cooling: { machine: cooling.machine } }), ...(mode && water?.kind === 'TANK_OF_THE_MACHINE' && { hotWater: { mode, tank: tankOfMachine(water, heating, 'group'), tanks: water.count ?? 1, departureC: water.pipes.temperatureC } }) }
}
function boilersOfRooms(heating: Exclude<CommonHeating, OfficeAirWaterCircuits>, name: string, hotWater: OfficeEquipment['hotWater']): CommonBoilers {
  const owner = { generatorId: name, generationId: name }, groupId = 'group'
  return { generator: { ...(heating.kind === 'BOILER' ? boilersIn(heating, groupId) : substationIn(heating, groupId)), ...owner } as SharedHeatGeneratorDeclaration, bufferFactor: heating.bufferFactor ?? 1, ...(isOfBoiler(hotWater) && { hotWater: waterOf(hotWater) }) }
}
const said = (study: Declared): Said | undefined => 'installation' in study ? ofHomes(study) : ofRooms((study.officeEquipment ?? {}) as unknown as OfficeEquipment)

/** The part of the floor that an emitter warms or cools, as it is declared (`Rat`). */
const servedBy = (emitter: OfficeAirWaterCircuits['emitters'][number], service: 'heating' | 'cooling') => 'servedAreaRatio' in emitter ? service === 'heating' ? emitter.servedAreaRatio : 0 : emitter[service]?.servedAreaRatio ?? 0
/**
 * ✅ The part of the floor that the emitters with water of their own circuit have, among all that warm or cool the group (`Rat_eff`, Annexe III Eqs. 797 and 890, pp. 520 and 593).
 * Supplied air gets its water at the coil of its unit, and an electric heater gets none.
 */
function partOnWater(emitters: OfficeAirWaterCircuits['emitters'], service: 'heating' | 'cooling') {
  const sum = (some: OfficeAirWaterCircuits['emitters']) => some.reduce((m2, emitter) => m2 + servedBy(emitter, service), 0), all = sum(emitters)
  return all > 0 ? sum(emitters.filter(({ kind }) => kind !== 'SUPPLIED_AIR' && kind !== 'ELECTRIC')) / all : 0
}
/**
 * ✅ The m² that the networks of a study serve on a plant of several uses. That of the radiators and that of each unit for fresh air both count with the floor of the group
 * (Annexe III Eq. 943, p. 616, and Eq. 990, p. 666), so a group with both counts twice. Cold counts in the same way (Eq. 991, p. 667), and hot water where it comes from the plant (Eq. 992).
 */
export function networksIn(study: Declared, areaM2: number): FloorOfNetworks {
  if ('installation' in study) return networksOfHomes(study, areaM2)
  const { heating, hotWater } = (study.officeEquipment ?? {}) as unknown as OfficeEquipment
  const units = canBeCommon(heating) ? [...(heating.airUnit ? [heating.airUnit] : []), ...heating.otherAirUnits ?? []] : [], onPumps = heating?.kind === 'AIR_TO_WATER_CIRCUITS'
  // A heat pump may leave a part of the floor to the supplied air, and a unit may have a cold coil alone.
  const coils = units.filter(unit => !onPumps || 'warm' in unit).length, emitters = onPumps ? heating.emitters : [], ofRooms = onPumps ? partOnWater(emitters, 'heating') : 1
  const coolingM2 = onPumps && heating.cooling ? areaM2 * (partOnWater(emitters, 'cooling') + units.filter(unit => 'cold' in unit).length) : 0
  return { heatingM2: areaM2 * (ofRooms + coils), hotWaterM2: isOfBoiler(hotWater) || hotWater?.kind === 'TANK_OF_THE_MACHINE' ? areaM2 : 0, ...(coolingM2 > 0 && { coolingM2 }) }
}

/** Names of the owner and where a value comes from. They do not change the machine. */
const LABELS = new Set(['service', 'generatorId', 'generationId', 'groupId', 'productId', 'tankId', 'assemblyId', 'source', 'basis', 'declarationReference'])
/** The same words for the same machine, in whatever order they are given. */
const wordsOf = (value: unknown): string => JSON.stringify(value, (key, item: unknown) => LABELS.has(key) ? undefined : item !== null && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : 1)) : item)
const alike = (a: unknown, b: unknown) => wordsOf(a) === wordsOf(b)

/** One study of a use, and where it stands. */
export interface StudyOfUse { readonly use: number, readonly path: string, readonly study: Declared }
/** Boilers, a network or heat pumps, and the uses that they serve. */
export interface PlantOfUses { readonly name: string, readonly uses: readonly number[], readonly machines: CommonMachines, readonly isAlwaysConnected: boolean }

const areBoilers = (machines: CommonMachines): machines is CommonBoilers => !('pumps' in machines)
/** Whether two uses say the same of what heats them. The hot water is compared among those that have it. */
function areSame(one: CommonMachines, other: CommonMachines): boolean {
  if (!areBoilers(one)) return !areBoilers(other) && alike(one.pumps, other.pumps) && alike(one.backup, other.backup) && alike(one.bufferTank, other.bufferTank)
  return areBoilers(other) && alike(one.generator, other.generator) && (one.generator.location === 'HEATED_VOLUME' || one.bufferFactor === other.bufferFactor)
}
/** How the heat pumps cool, for the uses that have to follow it. */
export const coolsOf = (machines: CommonMachines): { readonly cools?: CoolingOfPlant } => !areBoilers(machines) && machines.cooling ? { cools: machines.cooling } : {}
const isOfHomes = ({ study }: StudyOfUse) => 'installation' in study
/** What is calculated for one use alone. */
function checkMachines(machines: CommonMachines, at: string) {
  if ('pumps' in machines) return
  const { hotWater } = machines
  check(!hotWater?.tank?.heatPump && !hotWater?.tank?.exchangerForHotWater, at + '.installation.tank', 'A tank of heating water, or one that heat pumps warm first, is calculated for one use alone (AMB-462).')
}
/** Checks what the studies say of the plants that they share by name, and gives these plants. `profileOf`: how each use calculates. */
export function plantsOfUses(placed: readonly StudyOfUse[], profileOf: (study: Declared) => unknown): readonly PlantOfUses[] {
  const all = placed.flatMap(one => { const own = said(one.study); return own ? [{ ...one, said: own }] : [] }), names = new Set(all.filter(one => all.some(other => other.use !== one.use && other.said.name === one.said.name)).map(one => one.said.name))
  for (const { path, said: { name, mark, isMarked } } of all) {
    check(!isMarked || names.has(name), `${path}.${mark}`, 'No other use of the building has equipment with this name.')
    check(isMarked || !names.has(name), `${path}.${mark}`, 'Give servesOtherUses: true for homes whose boilers, heat network or heat pump also serve another use, so that nobody calculates them without it.')
  }
  return [...names].map(name => {
    const on = all.filter(one => one.said.name === name), [first] = on as [typeof on[number]], uses = [...new Set(on.map(({ use }) => use))], at = (one: typeof first) => `${one.path}.${one.said.path}`
    check(placed.every(one => !uses.includes(one.use) || on.some(other => other.study === one.study)), at(first), 'Boilers, a heat network or heat pumps for several uses serve all groups of each of them.')
    check(new Set(on.filter(isOfHomes).map(({ use }) => use)).size < 2, at(first), 'Houses and flats behind one plant are not calculated. Of the uses that share what heats them, one can be homes.')
    const waters = on.flatMap(one => one.said.machines.hotWater ? [{ one, water: one.said.machines.hotWater }] : []), water = waters[0]?.water
    const colds = on.flatMap(one => { const { cools } = coolsOf(one.said.machines); return cools ? [{ one, cools }] : [] }), cooling = colds[0]?.cools
    for (const one of on) {
      const { machines, connection, constantWaterC, refused } = one.said
      check(!refused, `${at(one)}.${refused?.at}`, refused?.message ?? '')
      check(areSame(machines, first.said.machines), at(one), 'pumps' in machines ? 'All uses describe their common heat pumps in the same words: the number, the powers, the limits, the class of the emitters (Tableau 216), and the electric heaters, boilers or buffer tank behind them.' : 'All uses describe their common boilers or substations, and the space around them, in the same words.')
      check(connection === first.said.connection && connection !== undefined, at(one), 'Say in every use whether the networks of the common generation can be closed off: PERMANENT or ISOLATABLE, the same in all (Annexe III Eqs. 839 and 840).')
      check(constantWaterC === first.said.constantWaterC, at(one), 'The common generation has one temperature of its water, or follows what all circuits need.')
      check(alike(profileOf(one.study), profileOf(first.study)), at(one), 'All uses on a common plant take the same rules, so that each sees the same plant.')
    }
    for (const { one, cools } of colds) check(alike(cools, cooling), at(one), 'The uses that the common heat pumps cool describe their cooling in the same words, with the temperature of the cold water if it is constant.')
    for (const { one, water: own } of waters) check(alike(own, water), one.path, 'The uses that have their hot water from the common generation describe the same tank, or the same water in the boilers, and it leaves for the taps equally warm.')
    check(!water || on.every(({ study }) => !('installation' in study) || [undefined, 'SHARED_AIR_WATER_HEAT_PUMP'].includes(pumpIn(study)?.pump.kind)), at(first), 'The heat pump of these homes heats rooms alone, and another use has a tank on it. Describe it in the homes as a machine that also makes hot water, or give the tank a heater of its own.')
    checkMachines(first.said.machines, at(first))
    return { name, uses, isAlwaysConnected: first.said.connection === 'PERMANENT', machines: { ...first.said.machines, ...(water && { hotWater: water }), ...(cooling && { cooling }) } as CommonMachines }
  })
}

/** The place of one use on a common plant, in one calculation of all of them. */
export interface PlaceOnPlant {
  readonly machines: CommonMachines
  /** The floor area of all uses on it: SHAB of homes and SU of the others. */
  readonly areaM2: number
  /** What the networks of all uses on it serve. */
  readonly networks: FloorOfNetworks
  /** The season of one more group on it. Undefined when the networks can be closed off. `isCooled`: the plant cools this group, which then shares the season of the cooling too (AMB-683). */
  readonly season: (isCooled: boolean) => SharedGenerationSeason | undefined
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
  const years = new Map<string, Map<number, Waiting>>(), gone = new Map<number, Set<string>>(), seasons: boolean[][] = [], ofCooling: boolean[][] = []
  const among = (all: boolean[][]) => {
    const own: boolean[] = []
    all.push(own)
    return { own, others: (hour: number) => all.some(other => other !== own && other[hour] === true) }
  }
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
  const season = (isCooled: boolean): SharedGenerationSeason | undefined => isAlwaysConnected ? { ...among(seasons), ...(isCooled && { cooling: among(ofCooling) }) } : undefined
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
