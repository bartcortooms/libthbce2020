// A boiler, a heat pump or the substation of a heat network that several homes share, as a generation of the building in the words of the engine. Each home has its own radiators and taps behind the common pipes.
import { coldPipesOf, commonOf } from './circuits.js'
import { besideWater, boilerOf, CLOCKS, coldEmitterNumbers, heatingPumpOf, networkOf, PUMPS, sharedHeatPump, ownHeatPump, plantForRooms, substationOf, tankWithExchanger, warmedTank, waterCoolingOf, waterOf } from './plant.js'
import * as lib from './library.js'
import { refuse } from './refusal.js'

/** The part of a home in a common boiler or heat pump, or nothing: its circuit, its taps, and where the plant stands. A heat pump for the rooms alone has no taps: the homes have water heaters of their own. */
export function plantIn(declared) {
  // The heat pump has another name in the Cep.
  const { sharedGasHeatingInstallation: boiler, sharedSystem, sharedHp: pump = sharedSystem, heatingInstallation: rooms } = declared
  if (plantForRooms(declared)) return { rooms, hydraulic: rooms.hydraulic, generationControl: rooms.generationControl, unheatedBufferFactor: rooms.unheatedBufferFactor, inside: false }
  if (boiler?.homes > 1) {
    const { hydraulic, generationControl, unheatedBufferFactor, generator: { location } } = boiler
    return { boiler, hydraulic, generationControl, unheatedBufferFactor, inside: location === 'HEATED_VOLUME', emitter: declared.ecsEmitter, secondary: declared.domesticHotWater }
  }
  if (!(pump?.homes > 1)) return undefined
  const { hydraulic, generationControl, unheatedBufferFactor } = declared
  return { pump, hydraulic, generationControl, unheatedBufferFactor, inside: pump.storage.position.kind === 'HEATED_VOLUME', emitter: pump.emitter, secondary: pump.secondary }
}

/** Numbers of `networkOf` that are those of one home: flow, lowest flow, the pump and the two lengths. */
const OF_ONE_HOME = new Set([9, 10, 11, 12, 14])
/** The heating pipes in all homes of a group. */
function pipesOfHomes({ hydraulic, unheatedBufferFactor }, { location, siteAltitude }, homes) {
  const { circuit } = lib.resolveSiteHeatingCircuit(hydraulic, location, siteAltitude)
  // They only matter for the power of a pump in the group (Eq. 890).
  refuse(circuit.homeFlows !== undefined && circuit.groupPumpPowerW > 0, 'EQUIPMENT', 'homes with other flows on common heating pipes')
  return networkOf(circuit, unheatedBufferFactor).map((value, k) => OF_ONE_HOME.has(k) ? homes * value : value)
}
/** The litres of a week of all homes of a group, and the pipes to their taps. */
function tapsOfHomes({ emitter, secondary }, context, homes) {
  if (secondary === undefined) return [0, 55, 0, 0, 1]
  const { outsidePipe } = secondary, b = outsidePipe === 'NONE' ? 0 : outsidePipe.bufferThermalCoefficient
  // With this place `waterOf` also counts the pipe outside.
  const [litres, , theta, inside, outside] = waterOf({ emitter, secondary: { ...secondary, primaryNetwork: 'NONE' }, location: { bufferThermalCoefficient: b } }, context)
  return [homes * litres, theta, homes * inside, homes * outside, b]
}
/** What one group has behind the plant: its pipes and its taps. */
export function behindPlant(declared, context, homes) {
  const plant = plantIn(declared)
  return { pipes: pipesOfHomes(plant, context, homes), taps: tapsOfHomes(plant, context, homes) }
}

const NO_PIPES = [0, 0, 0, 0, 1]
const metresOf = ({ kind, heatedLengthM, heatedLinearUWattsPerMK, unheatedLengthM, unheatedLinearUWattsPerMK, bufferThermalCoefficient }) => kind === 'SHARED_PIPES'
  ? [heatedLengthM, heatedLinearUWattsPerMK, unheatedLengthM, unheatedLinearUWattsPerMK, bufferThermalCoefficient] : NO_PIPES
const pumpOf = ({ kind, pumpControl, pumpPowerW }) => kind === 'SHARED_PIPES' ? [PUMPS.indexOf(pumpControl), pumpPowerW] : [0, 0]
const loopIn = ({ secondary: { primaryNetwork: loop } = {} }) => loop === undefined || loop === 'NONE' ? undefined : loop

/** For the DH: the common pipes alone, because no heat of a plant outside reaches the rooms, or the whole generation where it stands inside. `groups` are the places of the groups behind it. */
export function plantInSummer(declared, groups, given) {
  return plantIn(declared).inside ? { heating: [], water: [], generations: generationsOf(declared, groups, given) } : { ...commonPipesInSummer(declared, groups), generations: [] }
}
function commonPipesInSummer(declared, groups) {
  const plant = plantIn(declared), { hydraulic: { intergroup } } = plant, loop = loopIn(plant)
  return { heating: intergroup.kind === 'SHARED_PIPES' ? [[groups.length, ...groups, ...metresOf(intergroup)]] : [],
    water: loop ? [[groups.length, ...groups, 0, loop.linearLossWPerMK, loop.heatedLength]] : [] }
}

/** The tank that a boiler or a substation warms. */
function tankBehind({ tank, generator, unheatedBufferFactor, homes }, { distributionTemperature }) {
  for (const name of ['heatPump', 'exchangerForHotWater']) refuse(tank[name] !== undefined, 'EQUIPMENT', `a tank behind a boiler or a substation with ${name}`)
  return [1, ...tankWithExchanger(tank, lib.prepareSharedBoilerTank(tank, generator, unheatedBufferFactor, generator.nominalPower * generator.count, homes).storage, distributionTemperature, tank.count)]
}
/** A boiler or the substation of a heat network: the space around it, what makes the hot water, and the list of heaters. */
function boilerParts({ boiler, secondary }) {
  const { generator, unlikeHomes, tank, ecsOperatingWaterC, unheatedBufferFactor } = boiler, water = tank ? tankBehind(boiler, secondary) : [4, ecsOperatingWaterC]
  // With a tank the engine wants heaters that start one after the other. For one of them it is the same.
  if (generator.kind === 'HEAT_NETWORK_SUBSTATION') {
    const { hotWaterSubstation: other } = generator, heatersOf = (one, first) => [first ? 1 : 0, 1, one.nominalPower * one.count, ...substationOf(one)]
    return other === undefined ? { b: unheatedBufferFactor, water, heaters: heatersOf(generator, tank) }
      : { b: unheatedBufferFactor, water, heaters: heatersOf(generator, false), heatersOfWater: heatersOf({ ...generator, ...other }, tank) }
  }
  refuse(generator.kind !== 'NATURAL_GAS_CONDENSING_BOILER', 'EQUIPMENT', 'a boiler of another kind')
  refuse(unlikeHomes !== undefined, 'EQUIPMENT', 'homes of another kind on one boiler')
  const [full, part, atFull, atPart, rest, idle, on, onAtPart, wall, , b] = boilerOf(boiler, true)
  // Equal boilers divide the work, so they are one boiler with the powers and the losses of all.
  const all = values => values.map(value => generator.count * value)
  return { b, water, heaters: [tank ? 1 : 0, 1, ...all([generator.nominalPower]), 1, ...all([full, part]), atFull, atPart, ...all([rest, idle, on, onAtPart]), wall] }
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
/** A heat pump on outdoor air with a tank, and an electric heater for what it cannot give the rooms. */
function pumpParts({ pump, hydraulic }, { thc, group, frost, timePerMachine }) {
  const { heatPump, storage, heatingBackup: backup, tanks = 1 } = pump
  refuse(heatPump.kind !== 'SHARED_AIR_OUTDOOR_WATER', 'EQUIPMENT', 'a heat pump of several homes that does not use outdoor air')
  refuse(storage.position.lossShare !== undefined, 'EQUIPMENT', 'a tank whose loss other homes share')
  const machine = sharedHeatPump(pump, { groupId: group.id, generationId: hydraulic.generationId, emitter: besideWater(thc.emitter) ? lib.hydronicMember(thc.emitter) : thc.emitter, hydraulic }, frost, true)
  refuse(timePerMachine && machine.heating.identicalMachines > 1, 'RULE', 'HOT_WATER_TIME_PER_MACHINE beside several homes')
  const heaters = [[1, 2, ...heatingPumpOf(machine)], ...backupOf(backup)]
  return { b: storage.position.bufferThermalCoefficient, water: [2, ...warmedTank(storage, lib.prepareIndirectHpStorage(storage), machine, pump.secondary.distributionTemperature, tanks)], heaters: [1, heaters.length, ...heaters.flat()] }
}
/** The generation, or two when hot water has a substation of its own. `given`: the group that declares it, and the rules for its machine. The DH has no connection of the homes, because their seasons stay their own there. */
export function generationsOf(declared, groups, given) {
  const plant = plantIn(declared), { hydraulic: { intergroup }, generationControl: control } = plant, loop = loopIn(plant), served = [groups.length, ...groups]
  const { b, water, heaters, heatersOfWater } = plant.boiler ? boilerParts(plant) : (plant.rooms ? roomPumpParts : pumpParts)(plant, { ...given, thc: declared })
  const place = plant.inside ? [1, 0] : [0, b]
  const rooms = [1, ...served, ...metresOf(intergroup), ...pumpOf(intergroup), declared.seasonalNetworkConnections?.connection === 'PERMANENT' ? 1 : 0, ...(control.kind === 'CONSTANT' ? [0, control.constantWaterC] : [1, 0]), 0]
  if (plant.rooms) return [[...place, ...rooms, 0, ...heaters]]
  const taps = [1, ...served, ...(loop ? [1, loop.linearLossWPerMK, loop.heatedLength, loop.outsideLength, loop.bufferThermalCoefficient, loop.pumpPowerW, 0, 0] : [0, 0, 0, 0, 1, 0, 0, 0]), ...water]
  return heatersOfWater ? [[...place, ...rooms, 0, ...heaters], [...place, 0, ...taps, ...heatersOfWater]] : [[...place, ...rooms, ...taps, ...heaters]]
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
  // The engine has one power at rest for a machine that heats and cools.
  refuse(both.control.idlePowerPerMachine !== pump.idlePowerPerMachine, 'RULE', 'STANDBY_OF_COOLING_MODE for a machine on water')
  return { machine: [0, ...(cooling.constantWaterC === undefined ? [1, 0] : [0, cooling.constantWaterC]), 0, ...waterCoolingOf(both)],
    rooms: [at, groups.length, ...groups, ...commonOf(cooling.commonPipes, cooling.commonPipes?.bufferFactor ?? 1), connection === 'PERMANENT' ? 1 : 0, 1, place] }
}
