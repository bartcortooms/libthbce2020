// Offices whose emitters get their water from machines on outdoor air, which may cool them too, from boilers or from a heat network, and electric heaters and a tank for several groups:
// each is a generation of the building in the words of the engine.
import * as lib from './library.js'
import { list } from './layout.js'
import { boilerIn, CLOCKS, coldEmitterNumbers, emitterOf, FLOWS, heatingPumpOf, networkOf, PUMPS, substationOf, tankBehind, tankOfMachine, tapsOfOffices, waterCoolingOf } from './plant.js'
import { refuse } from './refusal.js'

/** The cold water of the circuit. Differences of temperature are below 0 in the library. */
export function coldPipesOf({ flowControl, temperatureControl: control, nominalDifferenceK, nominalFlowM3PerHour, residualFlowM3PerHour, pumpControl, pumpPowerW, ...pipes }, bufferFactor) {
  const departs = control.kind === 'CONSTANT_DEPARTURE', departure = departs ? control.departureC : control.returnC + nominalDifferenceK
  return [FLOWS.indexOf(flowControl), departs ? 0 : 1, PUMPS.indexOf(pumpControl), departure, departure - nominalDifferenceK, -nominalDifferenceK, nominalFlowM3PerHour, residualFlowM3PerHour, pumpPowerW,
    pipes.heatedLengthM, pipes.heatedLinearUWattsPerMK, pipes.unheatedLengthM, pipes.unheatedLinearUWattsPerMK, bufferFactor]
}
/** The pipes between the circuit and what heats or cools its water, or none. */
export const commonOf = (pipes, bufferFactor) => pipes === undefined ? [0, 0, 0, 0, 1, 0, 0]
  : [pipes.heatedLengthM, pipes.heatedLinearUWattsPerMK, pipes.unheatedLengthM, pipes.unheatedLinearUWattsPerMK, bufferFactor, PUMPS.indexOf(pipes.pumpControl), pipes.pumpPowerW]

const IDS = { generatorId: 'machine', generationId: 'heating', groupId: 'g' }
const isPartly = ({ kind }) => kind === 'FAN_COIL' || kind === 'SUPPLIED_AIR', ofUnit = ({ kind }) => kind === 'SUPPLIED_AIR'
const warms = one => !isPartly(one) || one.heating !== undefined, cools = ({ cooling }) => cooling !== undefined
/** The circuits by the common pipes that they hang on, as in the library: those without any are alone. */
const networksOf = (circuits, all = []) => [...all.map(pipes => ({ pipes, circuits: circuits.filter(({ link }) => link === pipes.id) })), ...circuits.filter(({ link }) => link === undefined).map(one => ({ pipes: undefined, circuits: [one] }))]
  .filter(network => network.circuits.length > 0)
/** The engine counts the first circuit of a group as the group itself, and the others behind all groups of the building. Beside the air of a ventilation unit, which is then the group itself, all circuits are others. */
const numbered = (circuits, { place, next, byUnit }) => circuits.map((one, k) => ({ ...one, number: byUnit ? next + k : k === 0 ? place : next + k - 1 }))
const groupsOf = ({ circuits }) => list(circuits.map(({ number }) => [number]))
/** The networks of a generation that heats, as in `numbersOfGeneration`. Where the machines warm the air of a unit alone, one without a group stands for them. */
const networksInGeneration = (all, bufferFactor) => (all.length ? all : [{ circuits: [] }]).map(({ circuits, pipes }) => { const metres = commonOf(pipes, bufferFactor); return { places: circuits.map(({ number }) => number), metres: metres.slice(0, 5), rest: metres.slice(5) } })

/** The circuits from the plant to the coils of the ventilation units: `warm`, `cold` and the place of the unit among those of the group (AMB-573). */
export function circuitsToUnits({ heating, ventilation }) {
  const all = lib.unitsOf(ventilation), onWater = lib.unitsOnWater(ventilation, heating)
  let unit = -1
  // Each search begins after the last, because two equal units may be one object.
  return lib.circuitsOfUnits(heating).flatMap((circuits, i) => onWater[i] === undefined ? [] : [{ ...circuits, unit: unit = all.indexOf(onWater[i], unit + 1) }])
}

/** The cold side: what the group has for it, the machine, and each network. Every set of fan coils that cools dries the air of its own rooms. */
function coldOf({ emitters, commonPipes = {}, bufferFactor = 1, cooling, connection }, pump, { standby, toUnits, at }) {
  const coolers = emitters.filter(cools), area = coolers.reduce((sum, { cooling: { servedAreaRatio } }) => sum + servedAreaRatio, 0), fanned = emitters.filter(({ kind }) => kind === 'FAN_COIL')
  const byUnit = coolers.some(ofUnit), circuits = numbered(coolers.filter(one => !ofUnit(one)).map(emitter => ({ emitter, share: emitter.cooling.servedAreaRatio / area, link: emitter.cooling.commonPipes, pipes: coldPipesOf(emitter.cooling.circuit, bufferFactor) })), { place: at.place, next: at.coldParts, byUnit }), [first, ...others] = byUnit ? [undefined, ...circuits] : circuits
  const toCold = toUnits.flatMap(({ cold, unit }) => cold ? [[at.units[unit], ...coldPipesOf(cold, bufferFactor)]] : []), emitter = coldEmitterNumbers(lib.coldEmitterOf(coolers))
  const beside = list(others.map(({ share, pipes }) => [share, share * emitter.at(-1), 2, ...pipes])), networks = networksOf(circuits, commonPipes.cold)
  return { cooledBy: [byUnit ? others.length ? 6 : 1 : others.length ? 5 : 3, ...emitter, CLOCKS.indexOf(cooling.restart), ...(others.length ? beside : []), ...(byUnit ? [] : [2, ...first.pipes])],
    coldParts: others, byNeed: others.length ? circuits.map(({ emitter: own }, k) => [at.place, byUnit ? k + 1 : k, ...list([fanned.indexOf(own)])]) : [],
    coolers: [{ units: toCold, machine: [1, 0, 0, ...waterCoolingOf(lib.prepareReversibleWaterMachine(pump, cooling.machine, standby))] }],
    // A machine whose cold goes to the coil of the unit alone stands here without a group, so that it is the machine that heats.
    roomsCooled: networks.length ? networks.map(network => [at.coolers, ...groupsOf(network), ...commonOf(network.pipes, bufferFactor), connection === 'PERMANENT' ? 1 : 0, 1, at.generations]) : [[at.coolers, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, at.generations]] }
}

/** The library counts the floor of the networks as it is declared, and Eq. 797 (p. 520) divides it by the sum of all emitters. That is the same where every room has one. */
function requireWholeFloor(parts) {
  refuse(parts.length > 0 && Math.abs(parts.reduce((sum, { servedAreaRatio }) => sum + servedAreaRatio, 0) - 1) > 1e-9, 'EQUIPMENT', 'emitters for a part of the floor only, on a heat pump of several uses')
}

/** The parts of the floor that the water of each circuit heats. Behind a plant of several uses they say who pays for it at rest (Eqs. 797 and 890), and not the heat that they get. */
function floorsOnPlant(circuits, heaters, coolers) {
  requireWholeFloor(heaters)
  requireWholeFloor(coolers.map(({ cooling }) => cooling))
  const ofFloor = heaters.reduce((sum, { servedAreaRatio }) => sum + servedAreaRatio, 0)
  return circuits.map(({ number, servedAreaRatio }) => [number, servedAreaRatio / ofFloor])
}

/** What a group on such machines adds to the building, with its tank if they warm one. `size`: as in `oneMachineOf`. `toUnits`: as in `networkOfOffices`. `fanOf`: the fans of an emitter as numbers. `at`: the place of the group, and the places of its ventilation units, also as the pipes with warm water name them (`onWater`), and how many generations, cooling machines and parts of groups stand before its own. */
export function circuitsOf({ heating, hotWater }, size, { location, standby, fanOf, toUnits, at }) {
  const warming = heating.emitters.filter(warms), byUnit = warming.some(ofUnit)
  const { emitters, commonPipes = {}, bufferFactor = 1, machine, cooling, sharedAs, connection, backup } = heating, emission = lib.emittersOfCircuits(heating), { ofRequest } = lib.resolveEmittersOfParts(emission), emitter = emitterOf({ emitter: emission }), asked = emitter.at(-1)
  const circuitOf = ({ pipes = lib.NO_PIPES, ...water }, name) => networkOf(lib.waterCircuitOf(water, 'g', name, pipes, undefined, location), bufferFactor)
  const heaters = warming.map((one, k) => ({ ...(isPartly(one) ? one.heating : one), kind: one.kind, asked: asked * ofRequest[k], name: 'emitter-' + (k + 1) }))
  const circuits = numbered(heaters.filter(({ kind }) => kind !== 'ELECTRIC' && kind !== 'SUPPLIED_AIR').map(({ circuit, commonPipes: link, asked: part, servedAreaRatio, name }) => ({ asked: part, link, servedAreaRatio, pipes: circuitOf(circuit, name) })), { place: at.place, next: at.warmParts, byUnit }), [first, ...others] = byUnit ? [undefined, ...circuits] : circuits
  const floors = sharedAs === undefined ? [] : floorsOnPlant(circuits, heaters, cooling ? emitters.filter(cools) : [])
  // For each unit one circuit for the coil that warms the fresh air and the one against frost, and one for the coil that cools the air.
  const toWarm = toUnits.flatMap(({ warm, unit }) => warm ? [[at.onWater[unit], ...circuitOf(warm, 'air-unit')]] : [])
  const { taps, water, pump } = machine.hotWater ? tankOfMachine(hotWater, heating, size) : { pump: { heating: lib.prepareAirWaterHeatPump({ kind: 'AIR_OUTDOOR_WATER_HEATING', ...IDS, service: 'HEATING', ...machine }) } }
  // The numbers of machines and of tanks count only closest to official results (HOT_WATER_TIME_PER_MACHINE).
  const makes = water && [9, machine.identicalMachines, hotWater.count ?? 1, ...water]
  // It stands in the space of its pipes or among the rooms, and the temperature of its water follows them or is always the same. All its machines are one heater here, so its part of the nominal power is 1 of 1 W. Electric heaters behind it give what it cannot (AMB-680).
  const generation = { isCommon: sharedAs !== undefined, place: [heating.location === 'HEATED_VOLUME' ? 1 : 0, bufferFactor], networks: networksInGeneration(networksOf(circuits, commonPipes.warm), bufferFactor), isPermanent: connection === 'PERMANENT',
    control: heating.constantWaterC === undefined ? [1, 0] : [0, heating.constantWaterC], units: toWarm, loops: water ? [{ places: [at.place], metres: [], rest: NO_LOOP }] : [], source: makes, heaters: [water || backup ? 1 : 0, backup ? 2 : 1, 1, 2, ...heatingPumpOf(pump), ...(backup ? [backup.nominalPowerW, 0, backup.nominalPowerW] : [])] }
  const coldArea = emitters.filter(cools).reduce((sum, one) => sum + one.cooling.servedAreaRatio, 0)
  const base = { emitter, pipes: first?.pipes ?? [], ...(taps && { taps: tapsBehind(taps, 1) }), byUnit, floors, warmParts: others.map(({ asked: part, pipes }) => [part, ...pipes, 0]), generations: [generation], electric: heaters.filter(({ kind }) => kind === 'ELECTRIC').map(({ asked: part, nominalPowerW }) => [part, nominalPowerW]),
    unitFans: emitters.filter(({ kind }) => kind === 'FAN_COIL').map(one => fanOf(one.fans, cools(one) ? one.cooling.servedAreaRatio / coldArea : 0, warms(one))) }
  if (cooling === undefined) return base
  refuse(coldArea === 0, 'EQUIPMENT', 'machines that cool without fan coils that do')
  return { ...base, ...coldOf(heating, pump.heating, { standby, toUnits, at }) }
}

/** The same for one machine that warms and may cool a floor, and warms a tank. `size`: the use and the m² of the group, for its hot water. */
export function oneMachineOf({ heating, heatingEmitter, hotWater }, size, { location, standby, at }) {
  const { floor: { pipes = lib.NO_PIPES, ...water }, bufferFactor = 1, cooling } = heating, { taps, water: tank, pump } = tankOfMachine(hotWater, heating, size), oneGroup = list([[at.place]]), emission = lib.emitterOfOffices(heatingEmitter)
  const base = { emitter: emitterOf({ emitter: emission }), pipes: networkOf(lib.waterCircuitOf(water, 'g', 'floor', pipes, undefined, location), bufferFactor), taps: tapsBehind(taps, 1), generations: [machineOf(heating, at.place, tank, pump)] }
  if (cooling === undefined) return base
  const emitter = { kind: 'COOLED_FLOOR', ceilingBand: heatingEmitter.ceilingBand, temporalControl: cooling.temporalControl, backLossFraction: heatingEmitter.backLossFraction }
  return { ...base, cooledBy: [3, ...coldEmitterNumbers(emitter), CLOCKS.indexOf(cooling.restart), 0, ...coldPipesOf(cooling.circuit, bufferFactor)],
    coolers: [{ units: [], machine: [1, 0, 0, ...waterCoolingOf(lib.prepareReversibleWaterMachine(pump.heating, cooling.machine, standby))] }], roomsCooled: [[at.coolers, ...oneGroup, ...commonOf(), 0, 1, at.generations]] }
}
/** That machine as a generation for the rooms and the taps of the group. The engine wants the heater that warms a tank to be the first of a row (1), also where it is alone. */
const machineOf = ({ location, bufferFactor = 1 }, place, tank, pump) =>
  [...(location === 'HEATED_VOLUME' ? [1, 0] : [0, bufferFactor]), 1, 1, place, ...commonOf(), 0, 1, 0, 0, 1, 1, place, ...NO_LOOP, ...tank, 1, 1, 1, 2, ...heatingPumpOf(pump)]
/** The same for one group whose radiators are on a heat network. `toUnits`: the circuits of the ventilation units whose air the network warms too, from `circuitsToUnits`. */
export function networkOfOffices({ substation, ...heating }, heatingEmitter, given) {
  return onWarmWater(heating, heatingEmitter, { ...given, inside: substation.location === 'HEATED_VOLUME', rest: [1, 0], heaters: [0, 1, 1, ...substationOf({ ...substation, nominalPower: substation.nominalPowerW })] })
}
/** The same for gas or wood boilers, which may make the hot water too. `size`: as in `oneMachineOf`. `lossOf2012`: the rule WOOD_BOILER_LOSS_OF_2012. */
export function boilersOfOffices({ heating, heatingEmitter, hotWater }, size, { lossOf2012 = false, ...given }) {
  const { boiler: { location }, constantWaterC, bufferFactor = 1 } = heating, generator = lib.boilersIn(heating, 'g'), makes = lib.isOfBoiler(hotWater), stored = hotWater?.kind === 'TANK_OF_THE_BOILER'
  const source = stored ? [1, ...tankBehind({ tank: lib.tankOfBoiler(hotWater), generator, unheatedBufferFactor: bufferFactor, homes: 1 }, { distributionTemperature: hotWater.pipes.temperatureC })] : [4, hotWater?.boilerWaterC]
  // Equal tanks are one large one here, so the taps are those of all. With a tank the engine wants heaters that start one after the other: for one of them it is the same.
  return { ...(makes ? { taps: tapsBehind(tapsOfOffices({ ...hotWater, count: 1 }, size), 1) } : {}),
    ...onWarmWater(heating, heatingEmitter, { ...given, inside: location === 'HEATED_VOLUME', rest: constantWaterC === undefined ? [1, 0] : [0, constantWaterC],
      source: makes ? source : undefined, heaters: [stored ? 1 : 0, 1, ...boilerIn({ generator }, { lossOf2012 })] }) }
}
/** Radiators, and the coils of ventilation units, on one generation. `inside`: whether it stands in the heated rooms. `rest`: how warm its water is. `source`: what makes the hot water, if it does. `heaters`: its last numbers. The result is that of `generationOf` in `common-plant.js`. */
function onWarmWater({ sharedAs, connection, radiators: { pipes = lib.NO_PIPES, ...radiators }, sharedPipes, bufferFactor = 1 }, heatingEmitter, { location, toUnits, at, inside, rest, source, heaters }) {
  const circuitOf = (circuit, name, own) => networkOf(lib.waterCircuitOf(circuit, 'g', name, own, undefined, location), bufferFactor)
  // The library has no pipes with losses to the units.
  const toWarm = toUnits.flatMap(({ warm, unit }) => warm ? [[at.onWater[unit], ...circuitOf(warm, 'air-unit', lib.NO_PIPES)]] : [])
  const shared = commonOf(sharedPipes, sharedPipes?.bufferThermalCoefficient), places = [at.place]
  return { emitter: emitterOf({ emitter: lib.emitterOfOffices(heatingEmitter) }), pipes: circuitOf(radiators, 'radiators', pipes),
    generations: [{ isCommon: sharedAs !== undefined, place: [inside ? 1 : 0, bufferFactor], networks: [{ places, metres: shared.slice(0, 5), rest: shared.slice(5) }], isPermanent: connection === 'PERMANENT', control: rest, units: toWarm,
      loops: source ? [{ places, metres: [], rest: NO_LOOP }] : [], source, heaters }] }
}

/** What warms a group with water, in the DH: its pipes and generation as in the Cep, but nothing that cools. `warmed`: the ventilation units whose air they warm too, as in `onWater`. Nothing for other heating. */
export function warmedInSummer({ heating, heatingEmitter, hotWater, ventilation }, size, { location, at }) {
  if (heating === undefined) return undefined
  const toUnits = circuitsToUnits({ heating, ventilation }).filter(({ warm }) => warm), given = { location, at, toUnits }, { cooling, ...others } = heating
  void cooling
  if (heating.kind === 'AIR_TO_WATER') return oneMachineOf({ heating: others, heatingEmitter, hotWater }, size, given)
  // The library refuses this too: the pipes of such a unit carry the heat for all of its groups (AMB-573).
  refuse(toUnits.some(({ unit }) => lib.unitsOf(ventilation)[unit].sharedAs !== undefined), 'VENTILATION', 'a coil with warm water in a unit for several groups')
  const warmed = toUnits.map(({ unit }) => at.onWater[unit])
  if (heating.kind === 'AIR_TO_WATER_CIRCUITS') return { ...circuitsOf({ heating: others, hotWater }, size, { ...given, fanOf: () => [] }), warmed }
  if (heating.kind === 'BOILER') return { ...boilersOfOffices({ heating, heatingEmitter, hotWater }, size, given), warmed }
  return heating.kind === 'HEAT_NETWORK' ? { ...networkOfOffices(heating, heatingEmitter, given), warmed } : undefined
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
/** One electric tank for several groups, or `count` equal ones, or electric heaters without a tank. `numbers` are those of `tankOfOffices`: the taps, where the tank stands, and the tank. */
export const commonTank = ({ places, numbers, count }) => [...numbers.slice(6, 8), 0, 1, ...list(places.map(place => [place])), ...NO_LOOP, ...(count > 1 ? [8, count] : []), ...numbers.slice(8), 0, 0]
/** What one group has behind them: litres a week, the temperature of the water, and what its pipes lose. `numbers` has the part of one tank. */
export const tapsBehind = ([litres, , temperature, inside, outside, buffer], count) => [count * litres, temperature, count * inside, count * outside, buffer]
/** The same common equipment from each of its groups, by name. */
export function gather(members) {
  const all = new Map()
  for (const { name, place, ...equipment } of members) if (all.has(name)) all.get(name).places.push(place); else all.set(name, { places: [place], ...equipment })
  return [...all.values()]
}
