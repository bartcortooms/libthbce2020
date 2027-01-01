// Offices whose emitters get their water from machines on outdoor air, which may cool them too, or from a heat network, and electric heaters and a tank for several groups:
// each is a generation of the building in the words of the engine.
import * as lib from './library.js'
import { list } from './layout.js'
import { CLOCKS, coldEmitterNumbers, emitterOf, FLOWS, heatingPumpOf, networkOf, PUMPS, substationOf, tankOfMachine, waterCoolingOf } from './plant.js'
import { refuse } from './refusal.js'

/** The cold water of the circuit. Differences of temperature are below 0 in the library. */
export function coldPipesOf({ flowControl, temperatureControl: control, nominalDifferenceK, nominalFlowM3PerHour, residualFlowM3PerHour, pumpControl, pumpPowerW, ...pipes }, bufferFactor) {
  const departs = control.kind === 'CONSTANT_DEPARTURE', departure = departs ? control.departureC : control.returnC + nominalDifferenceK
  return [FLOWS.indexOf(flowControl), departs ? 0 : 1, PUMPS.indexOf(pumpControl), departure, departure - nominalDifferenceK, -nominalDifferenceK, nominalFlowM3PerHour, residualFlowM3PerHour, pumpPowerW,
    pipes.heatedLengthM, pipes.heatedLinearUWattsPerMK, pipes.unheatedLengthM, pipes.unheatedLinearUWattsPerMK, bufferFactor]
}
const named = (id, all = []) => id === undefined ? undefined : all.find(one => one.id === id)
/** The pipes between the circuit and what heats or cools its water, or none. */
export const commonOf = (pipes, bufferFactor) => pipes === undefined ? [0, 0, 0, 0, 1, 0, 0]
  : [pipes.heatedLengthM, pipes.heatedLinearUWattsPerMK, pipes.unheatedLengthM, pipes.unheatedLinearUWattsPerMK, bufferFactor, PUMPS.indexOf(pipes.pumpControl), pipes.pumpPowerW]

const IDS = { generatorId: 'machine', generationId: 'heating', groupId: 'g' }
/** What a group on such machines adds to the building. `unit`: as in `networkOfOffices`. `fanOf`: the fans of an emitter as numbers. `at`: the place of the group, and the places of its ventilation units, and how many generations and cooling machines stand before its own. */
export function circuitsOf(heating, { location, standby, fanOf, unit, at }) {
  const { emitters, commonPipes = {}, bufferFactor = 1, airUnit, machine, cooling } = heating, [emitter] = emitters
  refuse(emitters.length !== 1, 'EQUIPMENT', 'emitters of several sorts, or on several circuits, in offices')
  const warm = emitter.kind === 'FAN_COIL' ? emitter.heating : emitter, cold = emitter.cooling
  refuse(warm === undefined, 'EQUIPMENT', 'fan coils that only cool')
  const circuitOf = ({ pipes = lib.NO_PIPES, ...water }, name) => networkOf(lib.waterCircuitOf(water, 'g', name, pipes, undefined, location), bufferFactor)
  // One circuit for the coil that warms the fresh air and the one against frost, and one for the coil that cools the air.
  const toWarm = airUnit?.warm === undefined ? [] : [[at.units[unit], ...circuitOf(airUnit.warm, 'air-unit')]], toCold = airUnit?.cold === undefined ? [] : [[at.units[unit], ...coldPipesOf(airUnit.cold, bufferFactor)]]
  const pump = lib.prepareAirWaterHeatPump({ kind: 'AIR_OUTDOOR_WATER_HEATING', ...IDS, service: 'HEATING', ...machine }), oneGroup = list([[at.place]])
  // It stands in the space of its pipes, and the temperature of its water follows them. All its machines are one heater here, so its part of the nominal power is 1 of 1 W.
  const generation = [0, bufferFactor, 1, ...oneGroup, ...commonOf(named(warm.commonPipes, commonPipes.warm), bufferFactor), 0, 1, 0, ...list(toWarm), 0, 0, 1, 1, 2, ...heatingPumpOf({ heating: pump })]
  const base = { emitter: emitterOf({ emitter: lib.emittersOfCircuits(heating) }), pipes: circuitOf(warm.circuit, 'emitter-1'), generations: [generation],
    unitFans: emitter.kind === 'FAN_COIL' ? [fanOf(emitter.fans, cold !== undefined)] : [] }
  if (cooling === undefined) return base
  refuse(cold === undefined, 'EQUIPMENT', 'machines that cool without fan coils that do')
  const both = lib.prepareReversibleWaterMachine(pump, cooling.machine, standby)
  return { ...base, cooledBy: [3, ...coldEmitterNumbers(lib.coldEmitterOf([emitter])), CLOCKS.indexOf(cooling.restart), 2, ...coldPipesOf(cold.circuit, bufferFactor)],
    coolers: [[...list(toCold), 1, 0, 0, ...waterCoolingOf(both)]], roomsCooled: [[at.coolers, ...oneGroup, ...commonOf(named(cold.commonPipes, commonPipes.cold), bufferFactor), 0, 1, at.generations]] }
}

/** The same for one machine that warms and may cool a floor, and warms a tank. `size`: the use and the m² of the group, for its hot water. */
export function oneMachineOf({ heating, heatingEmitter, hotWater }, size, { location, standby, at }) {
  const { floor: { pipes = lib.NO_PIPES, ...water }, bufferFactor = 1, cooling } = heating, { taps, water: tank, pump } = tankOfMachine(hotWater, heating, size), oneGroup = list([[at.place]]), emission = lib.emitterOfOffices(heatingEmitter)
  const base = { emitter: emitterOf({ emitter: emission }), pipes: networkOf(lib.waterCircuitOf(water, 'g', 'floor', pipes, undefined, location), bufferFactor), taps: tapsBehind(taps, 1), generations: [machineOf(heating, at.place, tank, pump)] }
  if (cooling === undefined) return base
  const emitter = { kind: 'COOLED_FLOOR', ceilingBand: heatingEmitter.ceilingBand, temporalControl: cooling.temporalControl, backLossFraction: heatingEmitter.backLossFraction }
  return { ...base, cooledBy: [3, ...coldEmitterNumbers(emitter), CLOCKS.indexOf(cooling.restart), 0, ...coldPipesOf(cooling.circuit, bufferFactor)],
    coolers: [[0, 1, 0, 0, ...waterCoolingOf(lib.prepareReversibleWaterMachine(pump.heating, cooling.machine, standby))]], roomsCooled: [[at.coolers, ...oneGroup, ...commonOf(), 0, 1, at.generations]] }
}
/** That machine as a generation for the rooms and the taps of the group. The engine wants the heater that warms a tank to be the first of a row (1), also where it is alone. */
const machineOf = ({ location, bufferFactor = 1 }, place, tank, pump) =>
  [...(location === 'HEATED_VOLUME' ? [1, 0] : [0, bufferFactor]), 1, 1, place, ...commonOf(), 0, 1, 0, 0, 1, 1, place, ...NO_LOOP, ...tank, 1, 1, 1, 2, ...heatingPumpOf(pump)]
/** That machine in the DH, for its tank. The DH of offices has no heat from the pipes of the heating, so the rooms get theirs through `WIRES`. */
export function machineInSummer({ heating, hotWater }, size, place) {
  const { taps, water, pump } = tankOfMachine(hotWater, heating, size)
  return { own: [0, ...tapsBehind(taps, 1), 1, ...WIRES], common: [], machines: [machineOf(heating, place, water, pump)] }
}

/** The same for one group whose radiators are on a heat network. `unit`: the place among its own of the ventilation unit whose air the network warms too, or nothing. */
export function networkOfOffices({ substation, radiators: { pipes = lib.NO_PIPES, ...water }, sharedPipes, airUnit, bufferFactor = 1 }, heatingEmitter, { location, unit, at }) {
  const circuitOf = (circuit, name, own) => networkOf(lib.waterCircuitOf(circuit, 'g', name, own, undefined, location), bufferFactor)
  // The library has no pipes with losses to the unit.
  const toUnit = airUnit === undefined ? [] : [[at.units[unit], ...circuitOf(airUnit, 'air-unit', lib.NO_PIPES)]]
  return { emitter: emitterOf({ emitter: lib.emitterOfOffices(heatingEmitter) }), pipes: circuitOf(water, 'radiators', pipes),
    generations: [[substation.location === 'HEATED_VOLUME' ? 1 : 0, bufferFactor, 1, ...list([[at.place]]), ...commonOf(sharedPipes, sharedPipes?.bufferThermalCoefficient), 0, 1, 0, ...list(toUnit), 0, 0, 1, 1, ...substationOf({ ...substation, nominalPower: substation.nominalPowerW })]] }
}

/** Electric heaters have no pipes, but behind a generation the engine wants them: without length or pump they lose nothing. So much water runs through them that its temperature says nothing, whatever the rooms ask. */
export const WIRES = [0, 0, 0, 40, 30, 10, 0, 1, 0, 1e5, 0, 0, 0, 0, 0, 0, 1]
/** Common electric heaters, with the power of all of them. Each group keeps its own season (AMB-492). */
export function electricHeaters({ places, watts }) {
  refuse(places.length === 1, 'EQUIPMENT', 'heaters for several groups of offices, in a study of one')
  return [1, 0, 1, ...list(places.map(place => [place])), ...commonOf(), 0, 0, 20, 0, 0, 0, 1, watts, 0, watts]
}
/** No loop and no heating wire between the groups. */
const NO_LOOP = [0, 0, 0, 0, 1, 0, 0, 0]
/** One electric tank for several groups, or `count` equal ones. `numbers` are those of `tankOfOffices`: the taps, where the tank stands, and the tank. */
export const commonTank = ({ places, numbers, count }) => [...numbers.slice(6, 8), 0, 1, ...list(places.map(place => [place])), ...NO_LOOP, ...(count > 1 ? [8, count] : []), 0, ...numbers.slice(9), 0, 0]
/** What one group has behind them: litres a week, the temperature of the water, and what its pipes lose. `numbers` has the part of one tank. */
export const tapsBehind = ([litres, , temperature, inside, outside, buffer], count) => [count * litres, temperature, count * inside, count * outside, buffer]
/** The same common equipment from each of its groups, by name. */
export function gather(members) {
  const all = new Map()
  for (const { name, place, ...equipment } of members) if (all.has(name)) all.get(name).places.push(place); else all.set(name, { places: [place], ...equipment })
  return [...all.values()]
}
