// A boiler, a heat pump or the substation of a heat network that several homes share, as a generation of the building in the words of the engine. Each home has its own radiators and taps behind the common pipes.
import { boilerOf, heatingPumpOf, networkOf, PUMPS, sharedHeatPump, substationOf, tankWithExchanger, warmedTank, waterOf } from './plant.js'
import * as lib from './library.js'
import { refuse } from './refusal.js'

/** The part of a home in a common boiler or heat pump, or nothing: its circuit, its taps, and where the plant stands. */
export function plantIn(declared) {
  // The heat pump has another name in the Cep.
  const { sharedGasHeatingInstallation: boiler, sharedSystem, sharedHp: pump = sharedSystem } = declared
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
  refuse(circuit.homeFlows !== undefined, 'EQUIPMENT', 'homes with other flows on common heating pipes')
  return networkOf(circuit, unheatedBufferFactor).map((value, k) => OF_ONE_HOME.has(k) ? homes * value : value)
}
/** The litres of a week of all homes of a group, and the pipes to their taps. */
function tapsOfHomes({ emitter, secondary }, context, homes) {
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
const loopIn = ({ secondary: { primaryNetwork: loop } }) => loop === undefined || loop === 'NONE' ? undefined : loop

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
  refuse(tank.count !== 1, 'EQUIPMENT', 'several tanks behind a boiler or a substation')
  for (const name of ['heatPump', 'exchangerForHotWater']) refuse(tank[name] !== undefined, 'EQUIPMENT', `a tank behind a boiler or a substation with ${name}`)
  return [1, ...tankWithExchanger(tank, lib.prepareSharedBoilerTank(tank, generator, unheatedBufferFactor, generator.nominalPower * generator.count, homes).storage, distributionTemperature)]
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
  // With hot water in it the engine has one heater in the list, or heaters that start one after the other. Equal boilers of the library divide the work.
  refuse(generator.kind !== 'NATURAL_GAS_CONDENSING_BOILER' || generator.count !== 1, 'EQUIPMENT', 'a boiler of another kind, or several boilers')
  refuse(unlikeHomes !== undefined, 'EQUIPMENT', 'homes of another kind on one boiler')
  const [full, part, atFull, atPart, rest, idle, on, onAtPart, wall, , b] = boilerOf(boiler, true)
  return { b, water, heaters: [tank ? 1 : 0, 1, generator.nominalPower, 1, full, part, atFull, atPart, rest, idle, on, onAtPart, wall] }
}
/** A heat pump on outdoor air with a tank, and an electric heater for what it cannot give the rooms. */
function pumpParts({ pump, hydraulic }, { thc, group, frost, timePerMachine }) {
  const { heatPump, storage, heatingBackup: backup, tanks = 1 } = pump
  refuse(heatPump.kind !== 'SHARED_AIR_OUTDOOR_WATER', 'EQUIPMENT', 'a heat pump of several homes that does not use outdoor air')
  refuse(tanks !== 1, 'EQUIPMENT', 'several tanks behind a heat pump')
  refuse(storage.position.lossShare !== undefined, 'EQUIPMENT', 'a tank whose loss other homes share')
  refuse(backup !== undefined && (backup.kind !== 'DIRECT_JOULE_HEATING_BACKUP' || backup.identicalGenerators !== 1 || backup.generationManagement !== 'CASCADE'), 'EQUIPMENT', 'a second heater for the rooms')
  const machine = sharedHeatPump(pump, { groupId: group.id, generationId: hydraulic.generationId, emitter: thc.emitter, hydraulic }, frost, true)
  refuse(timePerMachine && machine.heating.identicalMachines > 1, 'RULE', 'HOT_WATER_TIME_PER_MACHINE beside several homes')
  const heaters = [[1, 2, ...heatingPumpOf(machine)], ...(backup ? [[backup.nominalPowerW, 0, backup.nominalPowerW]] : [])]
  return { b: storage.position.bufferThermalCoefficient, water: [2, ...warmedTank(storage, lib.prepareIndirectHpStorage(storage), machine, pump.secondary.distributionTemperature)], heaters: [1, heaters.length, ...heaters.flat()] }
}
/** The generation, or two when hot water has a substation of its own. `given`: the group that declares it, and the rules for its machine. The DH has no connection of the homes, because their seasons stay their own there. */
export function generationsOf(declared, groups, given) {
  const plant = plantIn(declared), { hydraulic: { intergroup }, generationControl: control } = plant, loop = loopIn(plant), served = [groups.length, ...groups]
  const { b, water, heaters, heatersOfWater } = plant.boiler ? boilerParts(plant) : pumpParts(plant, { ...given, thc: declared })
  const place = plant.inside ? [1, 0] : [0, b]
  const rooms = [1, ...served, ...metresOf(intergroup), ...pumpOf(intergroup), declared.seasonalNetworkConnections?.connection === 'PERMANENT' ? 1 : 0, ...(control.kind === 'CONSTANT' ? [0, control.constantWaterC] : [1, 0]), 0]
  const taps = [1, ...served, ...(loop ? [1, loop.linearLossWPerMK, loop.heatedLength, loop.outsideLength, loop.bufferThermalCoefficient, loop.pumpPowerW, 0, 0] : [0, 0, 0, 0, 1, 0, 0, 0]), ...water]
  return heatersOfWater ? [[...place, ...rooms, 0, ...heaters], [...place, 0, ...taps, ...heatersOfWater]] : [[...place, ...rooms, ...taps, ...heaters]]
}
