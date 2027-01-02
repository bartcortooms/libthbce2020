// A boiler, a heat pump or the substation of a heat network that several homes share, as a generation of the building in the words of the engine. Each home has its own radiators and taps behind the common pipes.
import { coldPipesOf, commonOf } from './circuits.js'
import { besideWater, boilerIn, bufferOf, burnsWood, CLOCKS, coldEmitterNumbers, emitterOf, hasCoils, heatingPumpOf, networkOf, PUMPS, sharedHeatPump, sharedHeatPumps, ownHeatPump, plantForRooms, plateOf, substationOf, tankBehind, warmedTank, waterCoolingOf, waterOf, waterPumpOf } from './plant.js'
import { list } from './layout.js'
import * as lib from './library.js'
import { refuse } from './refusal.js'
import { systemsOfFlats } from './systems.js'

/** The part of a home in a common boiler or heat pump, or nothing: its circuit, its taps, and where the plant stands. A heat pump for the rooms alone has no taps: the homes have water heaters of their own. */
export function plantIn(declared) {
  // The heat pump has another name in the Cep.
  const { sharedGasHeatingInstallation: boiler, sharedSystem, sharedHp: pump = sharedSystem, heatingInstallation: rooms } = declared
  if (plantForRooms(declared)) return { rooms, hydraulic: rooms.hydraulic, generationControl: rooms.generationControl, unheatedBufferFactor: rooms.unheatedBufferFactor, inside: false }
  if (boiler?.homes > 1 || boiler?.servesOtherUses) {
    const { hydraulic, generationControl, unheatedBufferFactor, generator: { location } } = boiler
    return { boiler, hydraulic, generationControl, unheatedBufferFactor, inside: location === 'HEATED_VOLUME', emitter: declared.ecsEmitter, secondary: declared.domesticHotWater }
  }
  // One on extracted air is a generation too, also where each home has its own: only these have a source in the engine.
  if (!(pump?.homes > 1) && !pump?.servesOtherUses && !onExtractedAir(pump)) return undefined
  const { hydraulic, generationControl, unheatedBufferFactor } = declared
  return { pump, hydraulic, generationControl, unheatedBufferFactor, inside: pump.storage.position.kind === 'HEATED_VOLUME', emitter: pump.emitter, secondary: pump.secondary, servesOutlets: declared.servesOutlets ?? pump.unlikeHomes?.servesOutlets }
}
const onExtractedAir = pump => pump?.heatPump.kind === 'SHARED_EXTRACTED_AIR_WATER'
/** The homes of a group with another sort of heat pump, as if each sort were declared for itself (AMB-431). */
const otherSorts = ({ sharedSystem, sharedHp = sharedSystem }) => sharedHp?.unlikeHomes?.heatPumps.map(({ system, ...own }) => ({ ...own, sharedHp: system })) ?? []

/** Numbers of `networkOf` that are those of one home: flow, lowest flow, the pump and the two lengths. */
const OF_ONE_HOME = new Set([9, 10, 11, 12, 14])
/** The heating pipes in all homes of a group. */
function pipesOfHomes({ hydraulic, unheatedBufferFactor }, { location, siteAltitude }, homes) {
  // Radiators beside a floor have a place of their own, `radiatorsBehind`.
  const circuit = { ...lib.resolveSiteHeatingCircuit(hydraulic, location, siteAltitude).circuit, radiators: undefined }
  // They only matter for the power of a pump in the group (Eq. 890).
  refuse(circuit.homeFlows !== undefined && circuit.groupPumpPowerW > 0, 'EQUIPMENT', 'homes with other flows on common heating pipes')
  return networkOf(circuit, unheatedBufferFactor).map((value, k) => OF_ONE_HOME.has(k) ? homes * value : value)
}
/** The litres of a week of all homes of a group, and the pipes to their taps. */
function tapsOfHomes({ emitter, secondary, servesOutlets }, context, homes) {
  if (secondary === undefined) return [0, 55, 0, 0, 1]
  const { outsidePipe } = secondary, b = outsidePipe === 'NONE' ? 0 : outsidePipe.bufferThermalCoefficient
  // With this place `waterOf` also counts the pipe outside.
  const [litres, , theta, inside, outside] = waterOf({ emitter, secondary: { ...secondary, primaryNetwork: 'NONE' }, location: { bufferThermalCoefficient: b }, servesOutlets }, context)
  return [homes * litres, theta, homes * inside, homes * outside, b]
}
/** Whether a home has radiators on a circuit of their own beside a heated floor. The engine then wants them as a part of the group with a place of its own among the groups of the generation. */
const hasTwoCircuits = ({ hydraulic }) => hydraulic.radiators !== undefined
/** The circuit of those radiators, as `beside::links` in the engine reads it: its part of the heat asked for each W to the rooms, its pipes, and no hot water. */
function radiatorsBehind(declared, { hydraulic, unheatedBufferFactor }, { location, siteAltitude }, homes) {
  refuse(homes !== 1, 'EQUIPMENT', 'a heated floor and radiators on two circuits, in several homes')
  const { circuit: { radiators } } = lib.resolveSiteHeatingCircuit(hydraulic, location, siteAltitude)
  return [lib.partOfRadiators(declared.emitter).ofRadiators * emitterOf(declared).at(-1), ...networkOf(radiators, unheatedBufferFactor), 0]
}
/** What one group has behind the plant: its pipes and its taps. `links`: the parts of the group on other generations, in front of them. */
export function behindPlant(declared, context, homes) {
  const plant = plantIn(declared), others = otherSorts(declared)
  const links = others.map(other => { const { pipes, taps } = behindPlant(other, context, homes); return [other.servedAreaRatio, ...pipes, 1, ...taps] })
  if (hasTwoCircuits(plant)) links.push(radiatorsBehind(declared, plant, context, homes))
  return { pipes: pipesOfHomes(plant, context, homes), taps: tapsOfHomes(plant, context, homes), links: links.length ? [4, ...list(links)] : [] }
}

const NO_PIPES = [0, 0, 0, 0, 1]
const metresOf = ({ kind, heatedLengthM, heatedLinearUWattsPerMK, unheatedLengthM, unheatedLinearUWattsPerMK, bufferThermalCoefficient }) => kind === 'SHARED_PIPES'
  ? [heatedLengthM, heatedLinearUWattsPerMK, unheatedLengthM, unheatedLinearUWattsPerMK, bufferThermalCoefficient] : NO_PIPES
const pumpOf = ({ kind, pumpControl, pumpPowerW }) => kind === 'SHARED_PIPES' ? [PUMPS.indexOf(pumpControl), pumpPowerW] : [0, 0]
const loopIn = ({ secondary: { primaryNetwork: loop } = {} }) => loop === undefined || loop === 'NONE' ? undefined : loop

/**
 * The networks of a plant, each with the places of its groups and the pipes as one of them declares them. Every study has the whole of the pipes that it hangs on, and their homes say whose they are:
 * all on the plant, one building or the group alone. `members`: the declaration, the place, the homes and the building of each. Heating pipes without a common branch are a branch for each (AMB-623).
 */
function networksOf(members, pipesOf) {
  const sum = all => all.reduce((total, { homes }) => total + homes, 0), found = new Map()
  for (const member of members) {
    const pipes = pipesOf(plantIn(member.declared)), building = members.filter(other => member.building !== undefined && other.building === member.building)
    const whose = pipes === undefined || pipes.homes === sum(members) ? 'all' : pipes.homes !== undefined && pipes.homes === sum(building) ? `building ${member.building}` : `group ${member.place}`
    found.set(whose, { pipes, places: [...found.get(whose)?.places ?? [], member.place] })
  }
  return [...found.values()]
}
/** Several networks beside each other in the words of the engine: behind the groups and the metres of the first a mark, the others, and the rest of the first. */
const besideEachOther = ([first, ...others], mark) => [first.places.length, ...first.places, ...first.metres, ...(others.length ? [mark, others.length, ...others.flatMap(({ places, metres, rest }) => [places.length, ...places, ...metres, ...rest])] : []), ...first.rest]
const heatingNetworks = members => networksOf(members, ({ hydraulic }) => hydraulic.intergroup)
const loopsOf = members => networksOf(members, loopIn)

/** For the DH: the common pipes alone, because no heat of a plant outside reaches the rooms, or the whole generation where it stands inside. `members` are the groups behind it, as for `networksOf`. */
export function plantInSummer(members, given) {
  return given.withUses || plantIn(members[0].declared).inside ? { heating: [], water: [], generations: generationsOf(members, given) } : { ...commonPipesInSummer(members), generations: [] }
}
const commonPipesInSummer = members => ({
  heating: heatingNetworks(members).flatMap(({ pipes, places }) => pipes.kind === 'SHARED_PIPES' ? [[places.length, ...places, ...metresOf(pipes)]] : []),
  water: loopsOf(members).flatMap(({ pipes: loop, places }) => loop ? [[places.length, ...places, 0, loop.linearLossWPerMK, loop.heatedLength]] : [])
})

/** The tank that a boiler or a substation warms, alone or behind heat pumps for hot water alone (AMB-498), with the exchanger beside it if it holds heating water. */
function waterOfTank(boiler, secondary, { sources, place }) {
  const { tank } = boiler, { heatPump, count } = tank, front = plateOf(tank, boiler.homes), stored = tankBehind(boiler, secondary)
  if (heatPump === undefined) return [...front, 1, ...stored]
  refuse(count !== 1, 'EQUIPMENT', 'heat pumps before a boiler for more than one tank')
  const { extractedAir } = heatPump.generator, { before, machine } = waterPumpOf(heatPump, extractedAir && sources.numberOf({ extractedAir, limited: true, sets: 1 }, place))
  return [...front, ...before, ...stored, ...machine]
}
/** A boiler or the substation of a heat network: the space around it, what makes the hot water, and the list of heaters. */
function boilerParts({ boiler, secondary }, rules) {
  const { generator, unlikeHomes, tank, ecsOperatingWaterC, unheatedBufferFactor } = boiler, water = tank ? waterOfTank(boiler, secondary, rules) : [4, ecsOperatingWaterC]
  // With a tank the engine wants heaters that start one after the other. For one of them it is the same.
  if (generator.kind === 'HEAT_NETWORK_SUBSTATION') {
    const { hotWaterSubstation: other } = generator, heatersOf = (one, first) => [first ? 1 : 0, 1, one.nominalPower * one.count, ...substationOf(one)]
    return other === undefined ? { b: unheatedBufferFactor, water, heaters: heatersOf(generator, tank) }
      : { b: unheatedBufferFactor, water, heaters: heatersOf(generator, false), heatersOfWater: heatersOf({ ...generator, ...other }, tank) }
  }
  refuse(generator.kind !== 'NATURAL_GAS_CONDENSING_BOILER' && !burnsWood(boiler), 'EQUIPMENT', 'a boiler of another kind')
  refuse(unlikeHomes !== undefined, 'EQUIPMENT', 'homes of another kind on one boiler')
  return { b: unheatedBufferFactor, water, heaters: [tank ? 1 : 0, 1, ...boilerIn(boiler, rules)] }
}
const backupOf = backup => {
  refuse(backup !== undefined && (backup.kind !== 'DIRECT_JOULE_HEATING_BACKUP' || backup.identicalGenerators !== 1 || backup.generationManagement !== 'CASCADE'), 'EQUIPMENT', 'a second heater for the rooms')
  return backup ? [[backup.nominalPowerW, 0, backup.nominalPowerW]] : []
}
/** A heat pump on outdoor air for the rooms alone. */
function roomPumpParts({ rooms, unheatedBufferFactor }, { thc: { heatingBackup }, ...given }) {
  const heaters = [[1, 2, ...heatingPumpOf({ heating: ownHeatPump(rooms, given) })], ...backupOf(heatingBackup)]
  return { b: unheatedBufferFactor, heaters: [heaters.length > 1 ? 1 : 0, heaters.length, ...heaters.flat()] }
}
/** The heat pumps of a group on the air that its ventilation draws out, each with a tank: one for each home, or those of one sort of homes. */
function extractedAirParts({ pump, hydraulic }, { thc, group, sources, place, homes, ...rules }) {
  const { heatPump, storage, heatingBackup, boilerBackup, tanks = 1 } = pump, { extractedAir } = heatPump, sets = pump.homes === undefined ? homes : 1
  refuse(boilerBackup !== undefined, 'EQUIPMENT', 'a boiler behind a heat pump on extracted air')
  refuse(storage.position.lossShare !== undefined && place === undefined, 'EQUIPMENT', 'a tank whose loss other homes share, behind a heat pump of several groups')
  const { machine: { heating, ...machine }, mixture } = sharedHeatPumps(pump, { groupId: group.id, generationId: hydraulic.generationId, emitter: thc.emitter, hydraulic }, rules, true), family = mixture ? 7 : 6
  // The flow of 350 m³/h in the text is that of one machine (p. 1479).
  refuse(mixture && sets * heating.identicalMachines !== 1, 'EQUIPMENT', 'heat pumps of several homes that mix extracted and outdoor air')
  // All equal machines and their tanks are one.
  const all = { ...machine, heating: { ...heating, identicalMachines: sets * heating.identicalMachines } }, source = sources.numberOf({ extractedAir, limited: false, sets }, place)
  const heaters = [[1, 4, source, family, ...heatingPumpOf(all, mixture)], ...backupOf(heatingBackup && { ...heatingBackup, nominalPowerW: sets * heatingBackup.nominalPowerW })]
  return { b: storage.position.bufferThermalCoefficient, water: [6, family, ...warmedTank(storage, lib.prepareIndirectHpStorage(storage), all, pump.secondary.distributionTemperature, sets * tanks, mixture)],
    heaters: [1, heaters.length, ...heaters.flat()], buffer: bufferIn(pump, homes) }
}
/** The buffer tank between this heat pump and its pipes, which stands where the heat pump does, or nothing. */
function bufferIn({ bufferTank }, homes) {
  refuse(bufferTank !== undefined && homes !== 1, 'EQUIPMENT', 'a buffer tank for heating in several homes')
  return bufferTank && bufferOf(bufferTank)
}
/** A heat pump on outdoor air with a tank, and an electric heater or a boiler for what it cannot give. */
function pumpParts({ pump, hydraulic }, { thc, group, timePerMachine, withUses, ...rules }) {
  const { heatPump, storage, heatingBackup: backup, boilerBackup: boiler, tanks = 1 } = pump
  refuse(heatPump.kind !== 'SHARED_AIR_OUTDOOR_WATER', 'EQUIPMENT', 'a heat pump of several homes that does not use outdoor air')
  refuse(storage.position.lossShare !== undefined, 'EQUIPMENT', 'a tank whose loss other homes share')
  const machine = sharedHeatPump(pump, { groupId: group.id, generationId: hydraulic.generationId, emitter: besideWater(thc.emitter) ? lib.hydronicMember(thc.emitter) : thc.emitter, hydraulic }, rules, true)
  // Each of the equal tanks has machines of its own, and only those count together.
  const perTank = timePerMachine ? [9, machine.heating.identicalMachines, tanks] : []
  const heaters = [[1, 2, ...heatingPumpOf(machine)], ...(boiler ? [boilerIn(boiler, rules)] : backupOf(backup))]
  return { b: storage.position.bufferThermalCoefficient, water: [...perTank, 2, ...warmedTank(storage, lib.prepareIndirectHpStorage(storage), machine, pump.secondary.distributionTemperature, tanks)], heaters: [1, heaters.length, ...heaters.flat()],
    // For the water of all uses it is one tank (AMB-692). Several homes alone have none in the library.
    buffer: bufferIn(pump, withUses ? 1 : 2) }
}
/**
 * The numbers of a generation, which is a list of them already or what `generationOf` gives: `networks` with the heating pipes, each with its groups, or none; how its water is controlled; the pipes to ventilation units;
 * `loops` for the hot water, or none, and `source`, what makes it.
 */
export function numbersOfGeneration(generation) {
  if (Array.isArray(generation)) return generation
  const { place, buffer, networks, isPermanent, control, units = [], loops, source, heaters } = generation
  return [...place, ...(networks.length ? [...(buffer ? [2, ...buffer] : [1]), ...besideEachOther(networks, 4), isPermanent ? 1 : 0, ...control, ...list(units)] : [0]), ...(loops.length ? [1, ...besideEachOther(loops, 3), ...source] : [0]), ...heaters]
}
/** The generations of several uses, with the one that they have in common (`isCommon`) once: each use says the same of its machines, and adds its own pipes (AMB-462). That of homes comes first, and the plant follows their rules. */
export function onOnePlant(generations) {
  const common = generations.filter(({ isCommon }) => isCommon), [first] = common, of = name => common.flatMap(own => own[name] ?? [])
  // One whose water only warms the air of a unit has a network without a group, which stands for nobody beside those of other uses.
  const ofRooms = of('networks').filter(({ places }) => places.length > 0)
  // Without homes a use may have its hot water from it, and the one before not.
  const { source, heaters } = common.find(({ loops }) => loops.length) ?? first, merged = { ...first, source, heaters, networks: ofRooms.length ? ofRooms : first.networks, units: of('units'), loops: of('loops') }
  return generations.flatMap(own => own === first ? [merged] : own.isCommon ? [] : [own])
}
/** The generation, or two when hot water has a substation of its own. `given`: the group that declares it, and the rules for its machine. `withUses`: it serves other uses too. The DH has no connection of the homes, because their seasons stay their own there. */
export function generationsOf(members, given) {
  const sorts = members.flatMap(({ declared, homes }) => otherSorts(declared).map(other => [{ declared: other, homes, place: given.nextLink() }]))
  const [own, ...others] = generationOf(members, given)
  return [given.withUses ? { ...own, isCommon: true } : own, ...others, ...sorts.flatMap(sort => generationOf(sort, given))]
}
/** What the losses of the tanks of these generations count for in the only group, as `lossSharesOf` in `plant.js` has those of its own equipment (AMB-367). `before`: how many generations stand in the building already. */
export function lossSharesOfGenerations(members, before) {
  return members.flatMap(({ declared, place }) => [declared, ...otherSorts(declared)].flatMap((sort, k) => {
    const { pump } = plantIn(sort), share = onExtractedAir(pump) ? pump.storage.position.lossShare : undefined
    return share === undefined ? [] : [[place, GENERATION + before + k, share]]
  }))
}
/** From this number on the list of shares names a generation, and not the equipment of the group. */
const GENERATION = 1000
function generationOf(members, given) {
  const [{ declared }] = members, plant = plantIn(declared), { generationControl: control } = plant
  const { b, water, heaters, heatersOfWater, buffer } = plant.boiler ? boilerParts(plant, given) : (plant.rooms ? roomPumpParts : onExtractedAir(plant.pump) ? extractedAirParts : pumpParts)(plant, { ...given, thc: declared })
  const place = plant.inside ? [1, 0] : [0, b]
  if (hasTwoCircuits(plant)) refuse(members.length !== 1, 'EQUIPMENT', 'a heated floor and radiators on two circuits, in several groups')
  const circuits = hasTwoCircuits(plant) ? [given.nextLink()] : []
  const rooms = { place, buffer, networks: heatingNetworks(members).map(({ pipes, places }) => ({ places: [...places, ...circuits], metres: metresOf(pipes), rest: pumpOf(pipes) })), isPermanent: declared.seasonalNetworkConnections?.connection === 'PERMANENT',
    control: control.kind === 'CONSTANT' ? [0, control.constantWaterC] : [1, 0], loops: [], heaters }
  if (plant.rooms) return [rooms]
  const loop = of => of ? [1, of.linearLossWPerMK, of.heatedLength, of.outsideLength, of.bufferThermalCoefficient, of.pumpPowerW, 0, 0] : [0, 0, 0, 0, 1, 0, 0, 0]
  const taps = { loops: loopsOf(members).map(({ pipes, places }) => ({ places, metres: [], rest: loop(pipes) })), source: water }
  return heatersOfWater ? [rooms, { place, networks: [], ...taps, heaters: heatersOfWater }] : [{ ...rooms, ...taps }]
}

/** What of a home grows with their number in `coldPipesOf`: the flows, the pump and the two lengths. */
const COLD_OF_ONE_HOME = new Set([6, 7, 8, 9, 11])
/** The floors that this plant cools through the water of its pipes: what cools a group beside item 4 of the engine (AMB-351). */
export function cooledBy({ heatingInstallation: { cooling: { emitter, programming, circuit }, unheatedBufferFactor } }, homes) {
  return [3, ...coldEmitterNumbers(emitter), CLOCKS.indexOf(programming.kind), 0, ...coldPipesOf(circuit, unheatedBufferFactor).map((value, k) => COLD_OF_ONE_HOME.has(k) ? homes * value : value)]
}
/** The heat pump as a generation that cools, and its rooms. `place`: its number among those that heat, and `at` among those that cool. */
export function coolerOf(declared, groups, given, { place, at }) {
  const { heatingInstallation: installation, seasonalNetworkConnections: { connection } } = declared, { cooling } = installation, pump = ownHeatPump(installation, given), both = lib.prepareReversibleWaterMachine(pump, cooling.machine, given.standby)
  return { machine: { units: [], machine: [...(cooling.constantWaterC === undefined ? [1, 0] : [0, cooling.constantWaterC]), 0, ...waterCoolingOf(both)] },
    rooms: [at, groups.length, ...groups, ...commonOf(cooling.commonPipes, cooling.commonPipes?.bufferFactor ?? 1), connection === 'PERMANENT' ? 1 : 0, 1, place] }
}

/** The numbers of a generation that only cools: its pipes to ventilation units, and its water and machine. */
export const numbersOfCooler = ({ units, machine }) => [...list(units), ...machine]
/**
 * The same of several uses, whose common heat pump stands in `generations`: the machine once, with the coils and the networks of all (AMB-683). `roomsCooled`: as in `numbersOfBuilding`.
 * A machine without rooms stands there without a group, so not beside networks.
 */
export function coldOnOnePlant(coolers, roomsCooled, generations) {
  if (coolers.length === 0) return {}
  const common = generations.findIndex(({ isCommon }) => isCommon), networks = roomsCooled.map(([, ...numbers]) => [0, ...numbers.slice(0, -1), common]), ofRooms = networks.filter(([, groups]) => groups > 0)
  return { coolers: [{ ...coolers[0], units: coolers.flatMap(({ units }) => units) }], roomsCooled: ofRooms.length ? ofRooms : networks.slice(0, 1) }
}

/** Uses whose networks cannot be closed off have one season. The engine gives it to the groups behind pipes, and Eqs. 839 and 840 (p. 554) also to those behind a ventilation unit alone. */
export function requireOneSeason({ generations, roomsCooled = [] }) {
  const common = generations.filter(({ isCommon }) => isCommon), byUnit = common.some(({ networks }) => networks.every(({ places }) => places.length === 0))
  refuse(common.some(({ isPermanent }) => isPermanent) && (common.length > 1 && byUnit || roomsCooled.length > 1 && roomsCooled.some(([, groups]) => groups === 0)), 'EQUIPMENT', 'a use with only a ventilation unit for its heat or its cold, on a heat pump of several uses that is always connected')
}

/** Electric heaters have no pipes, but behind a generation the engine wants them: without length or pump they lose nothing. The flow is large enough for any heaters. */
export const WIRES = [0, 0, 0, 40, 30, 10, 0, 1, 0, 1e5, 0, 0, 0, 0, 0, 0, 1]
/** More W than any coil asks for. */
const PLENTY = 1e6
/** A generation that gives heat to the coils of one ventilation unit and to nothing else. `place`: that of the unit among the systems, also with what the coils are (`servedBy`). */
export const heaterOfCoils = place => [1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 20, 1, place, ...WIRES, 0, 0, 1, PLENTY, 0, PLENTY]
/**
 * The electric coils in the units for the air of homes. In the engine the heat of a coil comes through pipes from a generation, so each unit gets one with an electric heater and wires.
 * `systems`: those of all groups in turn. The engine counts a unit and the extraction beside it as two.
 */
export function heatOfCoils(systems) {
  let next = 0
  return systems.flatMap(system => {
    const place = next
    next += systemsOfFlats(system).length
    return hasCoils(system) ? [heaterOfCoils(place)] : []
  })
}
