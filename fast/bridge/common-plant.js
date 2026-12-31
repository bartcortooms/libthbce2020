// A boiler or heat pump that several homes share, as a generation of the building in the words of the engine. The boiler, or the tank of the heat pump, stands outside
// the heated volume, because the engine has no summer comfort with one inside. Each home has its own radiators and taps behind the common pipes.
import { boilerOf, heatingPumpOf, networkOf, PUMPS, sharedHeatPump, warmedTank, waterOf } from './plant.js'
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

/** The common pipes for the DH, where the plant itself is left out: `groups` are the places of the groups behind it. */
export function commonPipesInSummer(declared, groups) {
  const plant = plantIn(declared), { hydraulic: { intergroup } } = plant, loop = loopIn(plant)
  refuse(plant.inside, 'EQUIPMENT', 'a boiler or tank of several homes inside the heated volume')
  return { heating: intergroup.kind === 'SHARED_PIPES' ? [[groups.length, ...groups, ...metresOf(intergroup)]] : [],
    water: loop ? [[groups.length, ...groups, 0, loop.linearLossWPerMK, loop.heatedLength]] : [] }
}

/** A boiler: the space around it, what makes the hot water, and the list of heaters. */
function boilerParts({ boiler }) {
  const { generator, unlikeHomes, tank, ecsOperatingWaterC } = boiler
  refuse(generator.kind !== 'NATURAL_GAS_CONDENSING_BOILER' || generator.count !== 1, 'EQUIPMENT', 'a boiler of another kind, or several boilers')
  refuse(tank !== undefined, 'EQUIPMENT', 'a tank behind a boiler')
  refuse(unlikeHomes !== undefined, 'EQUIPMENT', 'homes of another kind on one boiler')
  const [full, part, atFull, atPart, rest, idle, on, onAtPart, wall, , b] = boilerOf(boiler, true)
  return { b, water: [4, ecsOperatingWaterC], heaters: [0, 1, generator.nominalPower, 1, full, part, atFull, atPart, rest, idle, on, onAtPart, wall] }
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
/** The generation for the Cep. `given`: the group that declares it, and the rules for its machine. */
export function generationOf(declared, groups, given) {
  const plant = plantIn(declared), { hydraulic: { intergroup }, generationControl: control } = plant, loop = loopIn(plant), served = [groups.length, ...groups]
  refuse(plant.inside, 'EQUIPMENT', 'a boiler or tank of several homes inside the heated volume')
  const { b, water, heaters } = plant.boiler ? boilerParts(plant) : pumpParts(plant, { ...given, thc: declared })
  return [0, b, 1, ...served, ...metresOf(intergroup), ...pumpOf(intergroup), declared.seasonalNetworkConnections.connection === 'PERMANENT' ? 1 : 0, ...(control.kind === 'CONSTANT' ? [0, control.constantWaterC] : [1, 0]), 0,
    1, ...served, ...(loop ? [1, loop.linearLossWPerMK, loop.heatedLength, loop.outsideLength, loop.bufferThermalCoefficient, loop.pumpPowerW, 0, 0] : [0, 0, 0, 0, 1, 0, 0, 0]), ...water, ...heaters]
}
