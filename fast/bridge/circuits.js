// Offices with machines on outdoor air whose water heats, and may cool, one circuit of emitters: a generation of the building in the words of the engine.
import * as lib from './library.js'
import { list } from './layout.js'
import { CLOCKS, coldEmitterNumbers, emitterOf, FLOWS, heatingPumpOf, networkOf, PUMPS, waterCoolingOf } from './plant.js'
import { refuse } from './refusal.js'

/** The cold water of the circuit. Differences of temperature are below 0 in the library. */
function coldPipesOf({ flowControl, temperatureControl: control, nominalDifferenceK, nominalFlowM3PerHour, residualFlowM3PerHour, pumpControl, pumpPowerW, ...pipes }, bufferFactor) {
  const departs = control.kind === 'CONSTANT_DEPARTURE', departure = departs ? control.departureC : control.returnC + nominalDifferenceK
  return [FLOWS.indexOf(flowControl), departs ? 0 : 1, PUMPS.indexOf(pumpControl), departure, departure - nominalDifferenceK, -nominalDifferenceK, nominalFlowM3PerHour, residualFlowM3PerHour, pumpPowerW,
    pipes.heatedLengthM, pipes.heatedLinearUWattsPerMK, pipes.unheatedLengthM, pipes.unheatedLinearUWattsPerMK, bufferFactor]
}
/** The pipes between the circuit and the machines, or none. */
const commonOf = (id, all = [], bufferFactor) => {
  const pipes = id === undefined ? undefined : all.find(one => one.id === id)
  return pipes === undefined ? [0, 0, 0, 0, 1, 0, 0] : [pipes.heatedLengthM, pipes.heatedLinearUWattsPerMK, pipes.unheatedLengthM, pipes.unheatedLinearUWattsPerMK, bufferFactor, PUMPS.indexOf(pipes.pumpControl), pipes.pumpPowerW]
}

const IDS = { generatorId: 'machine', generationId: 'heating', groupId: 'g' }
/** What `buildingOf` needs for one group on such machines. `fanOf`: the fans of an emitter as numbers. */
export function circuitsOf(heating, { location, standby, fanOf }) {
  const { emitters, commonPipes = {}, bufferFactor = 1, airUnit, machine, cooling } = heating, [emitter] = emitters
  refuse(airUnit !== undefined, 'EQUIPMENT', 'warm or cold water for a ventilation unit')
  refuse(emitters.length !== 1, 'EQUIPMENT', 'emitters of several sorts, or on several circuits, in offices')
  const warm = emitter.kind === 'FAN_COIL' ? emitter.heating : emitter, cold = emitter.cooling
  refuse(warm === undefined, 'EQUIPMENT', 'fan coils that only cool')
  const { pipes = lib.NO_PIPES, ...water } = warm.circuit, circuit = lib.waterCircuitOf(water, 'g', 'emitter-1', pipes, undefined, location)
  const pump = lib.prepareAirWaterHeatPump({ kind: 'AIR_OUTDOOR_WATER_HEATING', ...IDS, service: 'HEATING', ...machine }), oneGroup = list([[0]])
  // It stands in the space of its pipes, and the temperature of its water follows them. All its machines are one heater here, so its part of the nominal power is 1 of 1 W.
  const generation = [0, bufferFactor, 1, ...oneGroup, ...commonOf(warm.commonPipes, commonPipes.warm, bufferFactor), 0, 1, 0, 0, 0, 0, 1, 1, 2, ...heatingPumpOf({ heating: pump })]
  const base = { emitter: emitterOf({ emitter: lib.emittersOfCircuits(heating) }), pipes: networkOf(circuit, bufferFactor), generations: [generation],
    unitFans: emitter.kind === 'FAN_COIL' ? [fanOf(emitter.fans, cold !== undefined)] : [] }
  if (cooling === undefined) return base
  refuse(cold === undefined, 'EQUIPMENT', 'machines that cool without fan coils that do')
  const both = lib.prepareReversibleWaterMachine(pump, cooling.machine, standby)
  // The engine has one power at rest for a machine that heats and cools.
  refuse(both.control.idlePowerPerMachine !== pump.idlePowerPerMachine, 'RULE', 'STANDBY_OF_COOLING_MODE for a machine on water')
  return { ...base, cooledBy: [3, ...coldEmitterNumbers(lib.coldEmitterOf([emitter])), CLOCKS.indexOf(cooling.restart), 2, ...coldPipesOf(cold.circuit, bufferFactor)],
    coolers: [[0, 1, 0, 0, ...waterCoolingOf(both)]], roomsCooled: [[0, ...oneGroup, ...commonOf(cold.commonPipes, commonPipes.cold, bufferFactor), 0, 1, 0]] }
}
