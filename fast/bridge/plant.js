// The heaters, the hot water and the extracted air of a prepared study as the numbers that `engine/src/flat_plant.rs` reads, in the same order.
import * as lib from './library.js'
import { farMasksOf, list, raw } from './layout.js'
import { refuse } from './refusal.js'

const KELVIN = 273.15, WATER = 1.163
const PROGRAMMING = ['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY']

/** m³/h that the system takes out of the rooms, negative, and the power of its fans in W. */
function extractOf(system) {
  const units = lib.calculateExtractionUnits(system)
  return [0, -units.reduce((sum, unit) => sum + unit.extractMouth.groupFlow, 0), units.reduce((sum, unit) => sum + unit.extractFanW, 0)]
}

const UNIT = new Set(['kind', 'systemId', 'groupId', 'usage', 'supply', 'extract', 'ductAmbientReductionFactor', 'fans', 'exchanger', 'extras'])
/** A unit that also blows air in, with a heat exchanger. The library works out an hour of it, and most of that is the same in every hour. */
function balancedOf(system, density) {
  for (const name of Object.keys(system)) refuse(!UNIT.has(name), 'UNKNOWN_FIELD', 'ventilation: ' + name)
  refuse(system.exchanger.frostProtection !== 'NONE' || system.extras.preheating !== 'NONE', 'VENTILATION', 'a coil in balanced ventilation')
  const { exchanger, groupId, ductAmbientReductionFactor } = system, { bypass } = exchanger
  const { supplyMouth, extractMouth, diagnostics } = lib.calculateDhDoubleFlowHour({ ...system, exchanger: { ...exchanger, bypass: { kind: 'NONE' } } }, {
    hour: 1, groupId, heatingAuthorized: true,
    externalAir: lib.createWeatherExternalAirState({ hour: 1, temperature: 7, humidityRatio: 0.005 }),
    previousGroup: { endHour: 0, air: lib.createInternalAirState(19, 0.006) },
    previousSupply: { endHour: 0, densityConvention: 'annex-iii-6.3-dry-20c', density }, runsInFrost: true
  })
  return [1, supplyMouth.groupFlow, supplyMouth.fanFlow, -extractMouth.groupFlow, -extractMouth.fanFlow, diagnostics.supplyConductanceWPerK, diagnostics.extractConductanceWPerK,
    diagnostics.supplyFanW, diagnostics.extractFanW, diagnostics.efficiency, exchanger.electricalPowerW, exchanger.exhaustFrostLimit, ductAmbientReductionFactor, density,
    ...(bypass.kind === 'NONE' ? [0]
      : [1, bypass.heatingOutdoorThreshold, bypass.heatingIndoorThreshold, bypass.otherOutdoorThreshold, bypass.otherIndoorThreshold])]
}

/** What the fans move. `density` is that of the air blown in during the hour before the year. */
function airOf(system, density = 1.2) {
  if (['FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION'].includes(system?.kind)) return extractOf(system)
  refuse(system?.kind !== 'FIXED_RESIDENTIAL_DOUBLE_FLOW', 'VENTILATION', system?.kind)
  refuse(system.besideExtraction !== undefined, 'VENTILATION', 'extraction beside a balanced unit')
  return balancedOf(system, density)
}

/** Place of a tank: in the heated rooms, or the share of the outdoor temperature around it. */
const placeOf = location => location === 'HEATED_VOLUME' ? [1, 0] : [0, location === 'OUTDOORS' ? 1 : location.bufferThermalCoefficient]

/** W/K. Several draws in an hour each leave the pipe full of hot water (Table 279): three in homes. */
const pipeLoss = (length, diameter, draws = 3) => length * Math.PI * diameter ** 2 / 4 * 1000 * WATER * draws
/** Equal machines share the demand (Eqs. 1295, 1327 and 1329), and all their energies grow with their power. So they are one machine with their power together. */
const kilowatts = (table, machines = 1) => table.flat().map(watts => machines * watts / 1000)

/** Hot water of offices or teaching: one of several tanks that are the same, with its part of the taps and pipes. */
export function tankOfOffices(tanks, { usage, area }) {
  // Heaters without a tank lose nothing, so it does not matter where they stand.
  if (tanks.kind === 'ELECTRIC_WITHOUT_TANK') return [...tapsOfOffices(tanks, { usage, area }), 1, 0, 5, tanks.nominalPowerW]
  const { outsideBufferFactor: b, controller, pipes } = tanks
  const storage = lib.prepareDhDirectJouleStorage(lib.storageOfOffices(tanks, { groupId: 'g', generationId: 'g', tankId: 't' }))
  return [...tapsOfOffices(tanks, { usage, area }), ...(b === undefined ? [1, 0] : [0, b]), 0,
    ...tankOf({ volume: tanks.volumeL, maximumTemperature: tanks.maximumTemperatureC + KELVIN }, raw(storage.effectiveLossCoefficient), controller, controller.sensorZone, pipes.temperatureC), tanks.nominalPowerW]
}
/** Litres a week, the temperature of the water and what its pipes lose inside and outside, for one of `count` equal tanks. */
export function tapsOfOffices({ count = 1, pipes, taps, needAreaM2 }, { usage, area }) {
  const { emitter, network: { coldPlugsPerHour = 2 } } = lib.waterOfUse(usage), KIND = 'OFFICE_ECS_EMITTER'
  const demand = lib.prepareOfficeEcsDemand({ kind: KIND, emitterId: 'taps', groupId: 'g', generationId: 'g', secondaryNetworkId: 'n', servedArea: (needAreaM2 ?? area) / count, ...taps, ...emitter })
  const loss = length => pipeLoss(length / count, pipes.internalDiameterM, coldPlugsPerHour), length = pipes.lengthM === 'DEFAULT' ? lib.pipeMPerM2(usage) * area : pipes.lengthM
  return [demand.correctedWeeklyMixed40Litres, demand.nominalWeeklyMixed40Litres, pipes.temperatureC, loss(length), loss(pipes.outside?.lengthM ?? 0), pipes.outside?.bufferFactor ?? 0]
}
/** The tank that a machine for the rooms of offices also warms, as a generation has it, and the taps behind it. */
export function tankOfMachine(tank, heating, { usage, area }, frost) {
  const { count = 1 } = tank, { tank: declared, machine } = lib.machineWithTank(tank, heating, 'g', frost)
  // Equal tanks are one large one here, so the taps are those of all.
  return { taps: tapsOfOffices({ ...tank, count: 1 }, { usage, area }), water: [2, ...warmedTank(declared, lib.prepareIndirectHpStorage(declared), machine, tank.pipes.temperatureC, count)], pump: machine }
}

/** Litres a week, the pipes to the taps and where the tank stands: the same for every tank. */
export function waterOf({ emitter, secondary, location, servesOutlets }, context) {
  refuse(secondary.primaryNetwork !== undefined && secondary.primaryNetwork !== 'NONE', 'EQUIPMENT', 'hot water that runs round')
  const demand = lib.prepareDhMiEcsDemand(emitter, servesOutlets)
  const { secondary: { heatedPipeLength, pipeInternalDiameter } } = lib.resolveEcsHeatedPipeLength({ ...secondary, outsidePipe: 'NONE' }, context, emitter)
  const place = placeOf(location)
  const loss = length => pipeLoss(length, pipeInternalDiameter)
  const outside = place[0] || secondary.outsidePipe === 'NONE' ? 0 : secondary.outsidePipe.length
  return [demand.correctedWeeklyMixed40Litres, demand.nominalWeeklyMixed40Litres, secondary.distributionTemperature, loss(heatedPipeLength), loss(outside), place[1], ...place]
}

const hysteresisOf = value => value.status === 'SOURCE_DEFAULT_2K' ? 2 : value.kelvin
/** The kind of a second heater in a tank: `half` if it warms half of it, which is the default, and else `other` with the part that it warms (Table 290). */
const kindByPart = ({ heatedFraction: { status, fraction } }, half, other) => status === 'SOURCE_DEFAULT_HALF' || fraction === 0.5 ? [half] : [other, fraction]
/** The second heater of a tank, or nothing: an element or a boiler in its upper part, or a boiler in a second tank. All of it grows with the number of tanks, `size`. */
function secondHeaterOf(backup, volume, size) {
  if (backup === 'NONE') return [0]
  const control = () => [PROGRAMMING.indexOf(backup.programming), hysteresisOf(backup.hysteresis), backup.sensorZone, backup.zone]
  if (backup.kind === 'INTEGRATED_TANK_JOULE_BACKUP') {
    refuse(backup.identicalGenerators !== 1, 'EQUIPMENT', 'a tank with more than one electric element')
    return [...kindByPart(backup, 1, 5), ...control(), size * backup.nominalPowerW]
  }
  const apart = backup.kind === 'SECOND_TANK_WITH_BOILER'
  refuse(!apart && backup.kind !== 'TANK_BACKUP_BY_BOILER', 'EQUIPMENT', 'a tank with ' + backup.kind)
  const { relativeHeight, effectiveUa } = lib.resolveSharedChargeExchanger(backup.chargeExchanger, apart ? backup.volume : volume)
  const second = () => [size * backup.volume, size * lib.resolveIndirectHpStandingLoss(backup, 'second tank').effectiveUa, backup.maximumTemperature - KELVIN, 55]
  return [...(apart ? [4, ...second()] : kindByPart(backup, 2, 6)), ...control(), relativeHeight, size * effectiveUa]
}
/** `size` equal tanks as one: everything in them grows with their number, so `size` need not be whole, as with seven tanks for eight homes. */
const tankOf = ({ volume, maximumTemperature, backup = 'NONE' }, loss, { programming, hysteresis }, sensor, departure, size = 1, setpoint = 55) =>
  [size * volume, size * loss, PROGRAMMING.indexOf(programming), hysteresisOf(hysteresis), sensor, maximumTemperature - KELVIN, setpoint, departure, ...secondHeaterOf(backup, volume, size)]

/** A solar water heater that was tested as a whole. Its collectors turn to the west with a rising angle, as walls do. */
function solarTank(system, context) {
  const { tank, controller, generator, kit, collectors } = system
  const { farMasks: masks } = collectors, far = masks.kind === 'NO_FAR_MASK' ? [] : masks.azimuthalMasks
  refuse(masks.verticalPlanes?.length > 0, 'EQUIPMENT', 'solar collectors behind a wall at a distance')
  return [...waterOf(system, context), 6, kit.tankVolumeLitres, kit.tankLossWPerK, kit.backupShare, tank.exchangerHeightShare, hysteresisOf(controller.hysteresis),
    raw(generator.nominalPower), tank.maximumTemperature - KELVIN, system.secondary.distributionTemperature, PROGRAMMING.indexOf(controller.programming),
    ...(kit.collectorAreaM2 === 0 ? [0] : [far.length ? 2 : 1, kit.collectorAreaM2, kit.equivalentAreaM2, kit.equivalentLossWPerM2K, kit.pumpPowerW, collectors.azimuthDeg % 360, collectors.tiltDeg, ...(far.length ? farMasksOf(far, 'Solar collectors') : [])])]
}

function electricTank(system, context) {
  if (system.kind === 'SINGLE_HOUSE_SOLAR_TANK') return solarTank(system, context)
  refuse(system.kind !== 'SINGLE_HOUSE_ECS_ONLY_DIRECT_JOULE_TANK', 'EQUIPMENT', system.kind)
  const { tank, controller, generator } = system
  return [...waterOf(system, context), 0,
    ...tankOf(tank, raw(lib.prepareDhDirectJouleStorage(tank).effectiveLossCoefficient), controller, controller.sensorZone, system.secondary.distributionTemperature),
    raw(generator.nominalPower)]
}

/** Outdoor and water temperatures beyond which a heat pump gives nothing. A limit that is not there never counts. */
const limitsOf = ({ selector, minimumOutdoorAirC = -50, maximumDownstreamWaterC = 100 }) => kindOf(selector, [minimumOutdoorAirC, maximumDownstreamWaterC])
const kindOf = (selector, two) => {
  const kind = ['NONE', 'EITHER', 'BOTH'].indexOf(selector)
  return kind === 0 ? [0, 0, 0] : [kind, ...two]
}
/** The air that the ventilation throws out, for a heat pump that takes its heat from it (AMB-171, AMB-213). */
function staleAirOf({ upstreamSource, extractedAir: source }, system, size) {
  if (upstreamSource === 'EXTERIOR_AIR') return [0]
  const { roomsM3PerHour, fanM3PerHour, outsideDuctAreaM2, fanW } = source.ownUnit ?? lib.extractionPathOf(system, source), { timesMeanHome: times = 1 } = source
  // The text gives −99 °C to a machine without a limit (p. 1708).
  // Every tank gets all the air (AMB-213), so `size` tanks as one get it as many times.
  return [1, ...[roomsM3PerHour, fanM3PerHour, outsideDuctAreaM2, fanW].map(of => size * times * of), source.outsideDuctResistanceM2KPerW, source.ductAmbientReductionFactor,
    source.lowestOutletC === 'NONE' ? -99 : source.lowestOutletC]
}
/** Each sort of water heater of a home, with its own part of the taps and the number of its tanks for a home (AMB-193). */
const sortsOf = system => lib.eachWaterHeater(system).map((heater, i) => {
  const { tanksPerHome: tanks = 1, servesOutlets } = i === 0 ? system : system.others[i - 1]
  return { ...heater, tanks, servesOutlets }
})
/** Whether the machine that heats the air of the rooms also heats this tank (AMB-300). */
export const onRoomMachine = system => system?.generator?.idleRatio?.status === 'THAT_OF_THE_ROOM_MACHINE'
/** A tank with a heat pump of its own, on the outdoor air or on that of the ventilation, or with an electric element alone. */
function heatPumpTank(system, context) {
  const { tank, generator, tanks: size } = system
  if (generator.kind === 'DIRECT_JOULE') {
    // In the DH the library also has this rule for an element alone among heat pumps. The engine has it there for heat pumps only.
    refuse(context.coolTankRoom && system.location === 'HEATED_VOLUME', 'RULE', 'TANK_ROOM_20C for a tank that an electric element alone heats')
    const { standingLoss } = lib.prepareThermodynamicWaterHeaterStorage(tank)
    return [...waterOf(system, context), 0, ...tankOf(tank, raw(standingLoss.effectiveUa), tank.controller, tank.controller.baseSensorZone, system.secondary.distributionTemperature, size), size * raw(generator.nominalPower)]
  }
  refuse(!['EXTERIOR_AIR', 'EXTRACT_AIR'].includes(generator.upstreamSource) || generator.ducting !== 'NON_DUCTED', 'EQUIPMENT', 'a heat pump water heater with ducts or on the air of a room')
  const { matrix, idlePowerPerMachine, lowestLoad: least } = lib.prepareThermodynamicWaterHeaterGenerator(generator)
  const { standingLoss } = lib.prepareThermodynamicWaterHeaterStorage(tank)
  const { transferCoefficient } = lib.resolveThermodynamicWaterHeaterCondenser(system)
  const warmed = [...tankOf(tank, raw(standingLoss.effectiveUa), tank.controller, tank.controller.baseSensorZone, system.secondary.distributionTemperature, size),
    1, tank.condenser.relativeHeight, size * raw(transferCoefficient)]
  if (onRoomMachine(system)) {
    refuse(generator.upstreamSource !== 'EXTERIOR_AIR' || size !== 1, 'EQUIPMENT', 'one machine for the rooms and more or fewer tanks than homes')
    return [...waterOf(system, context), 2, ...warmed, ...matrix.usefulEcsCop.flat(), ...kilowatts(matrix.absorbedPowerW, size), ...limitsOf(matrix.limits), 1]
  }
  return [...waterOf(system, context), 1, ...warmed, ...staleAirOf(generator, context.system, size),
    ...matrix.usefulEcsCop.flat(), ...kilowatts(matrix.absorbedPowerW, size), size * raw(idlePowerPerMachine), 26,
    least?.continuousMinimumLoadingRatio ?? 1, least?.continuousCopRatioAtMinimum ?? 1, ...limitsOf(matrix.limits)]
}

/** Hot water from an electric heater without a tank. The DH does not count its energy, so nothing of the heater is asked there. */
function instantWater(secondary, emitter, heater, context) {
  refuse(heater !== undefined && heater.kind !== 'DIRECT_JOULE', 'EQUIPMENT', 'hot water')
  refuse(secondary.outsidePipe !== 'NONE' || secondary.identicalNetworks !== 1, 'EQUIPMENT', 'hot water without a tank through more than one pipe')
  return [...waterOf({ emitter, secondary, location: 'HEATED_VOLUME' }, context), 4, heater === undefined ? 1e9 : raw(heater.nominalPower)]
}

/** Hot water from a gas heater without a tank that stands alone. Its losses warm the rooms, so it counts for the DH too. */
function gasWater({ generator, operatingWaterC, generationAmbient: { unheatedBufferFactor: factor } }, secondary, emitter, context) {
  refuse(secondary.outsidePipe !== 'NONE' || secondary.identicalNetworks !== 1, 'EQUIPMENT', 'hot water without a tank through more than one pipe')
  const inside = generator.location === 'HEATED_VOLUME'
  refuse(!inside && factor.kind !== 'CONSTANT', 'EQUIPMENT', 'a gas water heater in a space whose factor changes in the year')
  const of = lib.prepareInstantaneousNaturalGasWaterHeater(generator, context.defaultLoss)
  const location = inside ? 'HEATED_VOLUME' : { bufferThermalCoefficient: factor.value }
  return [...waterOf({ emitter, secondary, location }, context), 5, raw(of.maximumPower), of.nominalEfficiencyPercentPCI, raw(of.standbyLossAt30), raw(of.nominalAuxiliary),
    raw(of.standbyAuxiliary), Math.max(operatingWaterC, of.minimumWaterTemperatureC), generator.connection === 'PERMANENT' ? 1 : 0, generator.wallLossCategory - 1]
}

/** Hot water from the boiler of the rooms: warmed while it is drawn, or in a tank. */
function boilerWater(boiler, secondary, emitter, context) {
  const { generator, tank, homes = 1, servesOutlets, ecsOperatingWaterC, unheatedBufferFactor } = boiler
  refuse(!['NATURAL_GAS_CONDENSING_BOILER', 'WOOD_BOILER'].includes(generator.kind) || homes !== 1, 'EQUIPMENT', 'a boiler of another kind, or for several homes')
  refuse(servesOutlets !== undefined && (tank !== undefined || burnsWood(boiler)), 'EQUIPMENT', 'homes with other equipment beside a wood boiler or a boiler with a tank')
  refuse(secondary.outsidePipe !== 'NONE', 'EQUIPMENT', 'a pipe outside behind a boiler')
  if (tank === undefined) return [...waterOf({ emitter, secondary, servesOutlets, location: 'HEATED_VOLUME' }, context), 3, ecsOperatingWaterC]
  // The tank stands where the boiler does.
  const place = generator.location === 'HEATED_VOLUME' ? 'HEATED_VOLUME' : { bufferThermalCoefficient: unheatedBufferFactor }
  return [...waterOf({ emitter, secondary, location: place }, context), 7, ...tankBehind(boiler, secondary)]
}
/** The exchanger that makes the hot water beside a tank of heating water, or nothing. */
const plateBeside = ({ exchangerForHotWater: plate, count, volume }, homes) => {
  // Boilers warm equal tanks as one large one, and the draws of each exchanger are not those of all.
  refuse(plate !== undefined && count !== 1, 'EQUIPMENT', 'an exchanger for hot water beside each of several tanks')
  return plate && lib.preparePlateExchanger(plate, lib.drawersOf(homes, volume))
}
/** The tank that a boiler or a substation warms. */
export function tankBehind({ tank, generator, unheatedBufferFactor, homes }, { distributionTemperature }) {
  const { heatPump } = tank, { storage } = lib.prepareSharedBoilerTank(tank, generator, unheatedBufferFactor, generator.nominalPower * generator.count, homes)
  return tankWithExchanger({ ...tank, ...(heatPump && { backup: heatPump.backup }) }, storage, distributionTemperature, tank.count, plateBeside(tank, homes)?.setpointC)
}
const SPEEDS = ['CONSTANT', 'VARIABLE']
/** The exchanger beside each tank of heating water, or nothing: a mark and its numbers, in front of what makes the hot water (AMB-499). The water of the loop comes back at the bottom. */
export function plateOf(tank, homes) {
  const plate = plateBeside(tank, homes)
  if (plate === undefined) return []
  const { nominalPowerW, nominalFlowM3PerHour, setpointC, pump, pumpPowerW, loopPumpPowerW } = plate
  return [10, nominalPowerW / 1000, nominalFlowM3PerHour, setpointC === 60 ? 1 : 0, SPEEDS.indexOf(pump.speed), pump.minimumFlow ?? 0.3, pumpPowerW, 0, loopPumpPowerW]
}
/** A heat pump that only makes hot water, on the source with this number, as a heater of a generation: what stands in front of its tank, and its own numbers. All equal machines are one. */
export function waterPumpOf({ generator }, source) {
  refuse(generator.ducting !== 'NON_DUCTED' || onRoomMachine({ generator }), 'EQUIPMENT', 'a heat pump for hot water with ducts or on that of the rooms')
  const { matrix, idlePowerPerMachine, lowestLoad: least } = lib.prepareThermodynamicWaterHeaterGenerator(generator), { identicalMachines: machines } = generator, kilowatt = kilowatts(matrix.absorbedPowerW, machines)
  return { before: source === undefined ? [3] : [7, source, 5, machines * 1000 * Math.max(...kilowatt)],
    machine: [...matrix.usefulEcsCop.flat(), ...kilowatt, machines * raw(idlePowerPerMachine), 26, least?.continuousMinimumLoadingRatio ?? 1, least?.continuousCopRatioAtMinimum ?? 1, ...limitsOf(matrix.limits)] }
}

/** A tank, its exchanger and what the heat pump of the rooms gives it: a table and its limits. `mixture`: the same machine with outdoor air added to that of the rooms, whose table stands behind the first. */
export const warmedTank = (tank, storage, { ecs, usefulEcsCop, heating: { identicalMachines: machines } }, departure, size = 1, mixture = undefined) =>
  [...tankWithExchanger(tank, storage, departure, size), ...usefulEcsCop.flat(), ...kilowatts(ecs.absorbedPowerW, machines),
    ...(mixture ? [...mixture.usefulEcsCop.flat(), ...kilowatts(mixture.ecs.absorbedPowerW, machines)] : []), ...limitsOf(ecs.limits)]
/** `size` equal tanks as one, and the exchanger through which a generator warms it. */
export function tankWithExchanger(tank, { standingLoss, chargeExchanger }, departure, size = 1, setpoint = 55) {
  return [...tankOf(tank, raw(standingLoss.effectiveUa), tank.controller, tank.controller.baseSensorZone, departure, size, setpoint), 1, chargeExchanger.relativeHeight, size * raw(chargeExchanger.effectiveUa)]
}
/** The kinds of heat network in the order of the engine. */
const NETWORKS = ['LOW_TEMPERATURE_WATER', 'HIGH_TEMPERATURE_WATER', 'LOW_PRESSURE_STEAM', 'HIGH_PRESSURE_STEAM']
/** The substations of a heat network, with the number of their kind in front. */
export const substationOf = ({ network, insulationClass, count, nominalPower, renewableShare }) => [3, NETWORKS.indexOf(network), insulationClass, nominalPower / 1000, count, renewableShare]
/** The tank of a heat pump that also heats the rooms. */
function sharedTank(system, { storage: tank }, machine, unheatedBufferFactor, context) {
  refuse(tank.position.lossShare !== undefined, 'EQUIPMENT', 'a tank whose loss other homes share')
  const storage = lib.prepareIndirectHpStorage(tank)
  // The library gives the place of the tank itself in place of that of the assembly.
  const location = tank.position.kind === 'HEATED_VOLUME' ? 'HEATED_VOLUME' : { bufferThermalCoefficient: tank.position.bufferThermalCoefficient }
  const [litres, gross, theta, inside] = waterOf({ ...system, location }, context)
  const { outsidePipe } = system.secondary
  const outside = outsidePipe === 'NONE' ? [0, 0] : [pipeLoss(outsidePipe.length, system.secondary.pipeInternalDiameter), outsidePipe.bufferThermalCoefficient]
  return [litres, gross, theta, inside, ...outside, ...placeOf(location), 2, ...warmedTank(tank, storage, machine, system.secondary.distributionTemperature), context.timePerMachine ? machine.heating.identicalMachines : 1]
}

export const FLOWS = ['CONSTANT_CONTINUOUS', 'CONSTANT_INTERMITTENT', 'VARIABLE'], CONTROLS = ['CONSTANT_DEPARTURE', 'CONSTANT_RETURN', 'OUTDOOR_MODULATED'],
  PUMPS = ['NO_PUMP', 'CONSTANT_SPEED', 'VARIABLE_CONSTANT_PRESSURE', 'VARIABLE_REDUCED_PRESSURE']
const TWO_CIRCUITS = 'a heated floor and radiators on two circuits'
/** The pipes of radiators or of a heated floor, and how the temperature of their water is set. With radiators on a circuit of their own beside a floor, and with `severalOf`, these are a list, and each has its part of the heat. */
function pipesOf(declared, generationControl, unheatedBufferFactor, { location, siteAltitude }, severalOf) {
  const { circuit: { radiators, ...circuit } } = lib.resolveSiteHeatingCircuit(declared, location, siteAltitude)
  const { intergroup } = circuit
  refuse(intergroup.kind !== 'NO_PHYSICAL_BRANCH' || circuit.homeFlows !== undefined, 'EQUIPMENT', 'heating pipes shared by homes')
  const constant = generationControl.kind === 'CONSTANT'
  refuse(radiators !== undefined && severalOf?.ofRadiators === undefined, 'EQUIPMENT', TWO_CIRCUITS)
  const all = radiators === undefined ? [[1, circuit]] : [[1 - severalOf.ofRadiators, circuit], [severalOf.ofRadiators, radiators]], nets = all.map(([part, one]) => [part, ...networkOf(one, unheatedBufferFactor)])
  // The engine wants one coldest day for all circuits, also where only one of them follows the weather.
  const coldest = all.map(([, { temperatureControl: control }]) => control.baseOutdoorC).find(value => value !== undefined)
  if (coldest !== undefined) for (const [k, [, { temperatureControl: control }]] of all.entries()) if (control.baseOutdoorC === undefined) nets[k][1 + COLDEST] = coldest
  return [...(severalOf === undefined ? nets[0].slice(1) : list(nets)), constant ? 0 : 1, constant ? generationControl.constantWaterC : 0]
}
/** The place of the coldest day in the numbers of `networkOf`. */
const COLDEST = 8
/** The water and the pipes of a circuit whose temperatures are known. */
export function networkOf(circuit, unheatedBufferFactor) {
  refuse(circuit.radiators !== undefined, 'EQUIPMENT', TWO_CIRCUITS)
  const { temperatureControl: control, nominalEmitterDropK: drop } = circuit, pipes = circuit.network ?? circuit.feeder
  const departure = control.designDepartureC ?? control.designReturnC + drop
  const outdoor = control.kind === 'OUTDOOR_MODULATED' ? [control.minimumDepartureC, control.limitOutdoorC, control.baseOutdoorC] : [0, 1, 0]
  return [FLOWS.indexOf(circuit.flowControl), CONTROLS.indexOf(control.kind), PUMPS.indexOf(circuit.pumpControl), departure, control.designReturnC ?? departure - drop, drop, ...outdoor,
    circuit.nominalFlowM3PerHour, circuit.residualFlowM3PerHour ?? 0, circuit.groupPumpPowerW,
    pipes.heatedLengthM, pipes.heatedLinearUWattsPerMK, pipes.unheatedLengthM, pipes.unheatedLinearUWattsPerMK, unheatedBufferFactor]
}

const SHARED = new Set(['kind', 'emitter', 'secondary', 'storage', 'heatPump', 'heatingBackup', 'boilerBackup', 'bufferTank'])
/** With these it is the heat pump of several homes, `common-plant.js`. */
const OF_SEVERAL = new Set(['servesOtherUses', 'homes', 'tanks', 'unlikeHomes'])
/** What gives the rooms what their heat pump could not: an electric heater, or the boiler that also warms the tank. */
function backupOf(backup, boiler, unheatedBufferFactor) {
  if (boiler !== undefined) return [2, ...boilerOf({ generator: boiler.generator, unheatedBufferFactor }, true)]
  if (backup === undefined) return [0]
  refuse(backup.kind !== 'DIRECT_JOULE_HEATING_BACKUP' || backup.identicalGenerators !== 1 || backup.generationManagement !== 'CASCADE', 'EQUIPMENT', 'a second heater for the rooms')
  return [1, backup.nominalPowerW]
}
/** The numbers of a tank of heating water between a heat pump and the rooms, as `engine/src/buffer.rs` reads them. It is connected by pipes at the bottom and the top, and has no second heater. */
export function bufferOf(tank) {
  refuse(tank.kind !== 'HEATING_BUFFER_TANK_ON_PIPES', 'EQUIPMENT', tank.kind)
  const { effectiveUa } = lib.resolveIndirectHpStandingLoss(tank, 'buffer tank'), { controller, setpointC } = tank
  return [...tankOf(tank, effectiveUa, controller, controller.baseSensorZone, 0, 1, setpointC), 4, 1, 0]
}
/** A heat pump on the water of the rooms: kind 1, or 7 with several circuits or a buffer tank. `pipes` gets the parts of these circuits, or nothing. */
function pumpOnWater({ machine, hydraulic, emitter, bufferTank, backup }, pipes) {
  const several = hydraulic.radiators !== undefined || bufferTank !== undefined
  return [several ? 7 : 1, ...pipes(several ? lib.partOfRadiators(emitter) : undefined), ...heatingPumpOf(machine), ...backup, ...(bufferTank ? [1, ...placeOf(bufferTank.position.kind === 'HEATED_VOLUME' ? 'HEATED_VOLUME' : bufferTank.position), ...bufferOf(bufferTank)] : several ? [0] : [])]
}
/** Minutes that a machine needs to start, by what it heats or cools. */
const startOf = ({ emitterTypology }) => [32, 19, 6, 2][emitterTypology - 1]
/** The heat pump as a heater of the rooms: a table, its use at part load and its limits. */
export function heatingPumpOf({ heating }, mixture) {
  const { compressor, limits, identicalMachines: machines } = heating, variable = compressor.kind !== 'ON_OFF'
  const range = limits.selector === 'NONE' ? limits : { selector: limits.selector, minimumOutdoorAirC: limits.minimumOutdoorAirC, maximumDownstreamWaterC: limits.maximumDepartureWaterC }
  return [...[heating, ...(mixture ? [mixture.heating] : [])].flatMap(({ usefulCop, absorbedPowerW }) => [...usefulCop.flat(), ...kilowatts(absorbedPowerW, machines)]), machines * heating.idlePowerPerMachine, startOf(compressor),
    variable ? heating.continuousMinimumLoadingRatio : 1, variable ? heating.continuousCopRatioAtMinimum : 1, ...limitsOf(range)]
}
const GROUND_PUMPS = ['PERMANENT', 'ON_DEMAND', 'ON_DEMAND_VARIABLE_SPEED']
/** A floor that the water from the ground cools through an exchanger. The cold water takes the pipes of the heating (AMB-138). */
function cooledFloorOf(cooling, { feeder }) {
  if (cooling === undefined) return [0]
  refuse(cooling.kind !== 'THROUGH_EXCHANGER', 'EQUIPMENT', 'a floor that the ground cools without an exchanger')
  const { floor, exchanger, pump } = cooling
  return [1, cooling.supplyWaterC, cooling.warmestGroundWaterC, floor.exchangeWPerK, floor.exchangeAtLowFlowWPerK, floor.nominalFlowM3PerHour, floor.shareFromBelow,
    exchanger.exchangeWPerK, exchanger.groundFlowM3PerHour, pump.powerW, feeder.heatedLengthM * feeder.heatedLinearUWattsPerMK / 2, PUMPS.indexOf(pump.control) - 1]
}
/** The ground below that heat pump, or nothing for one on outdoor air. */
function groundOf({ kind, groundSource: source, groundCooling }, hydraulic) {
  if (kind === 'SHARED_AIR_OUTDOOR_WATER') return [0]
  refuse(kind !== 'SHARED_GROUND_WATER', 'EQUIPMENT', kind)
  const pipes = [source.minimumGroundC, source.maximumGroundC, source.coldestMonth, source.thermalResistanceMKPerW, source.totalLengthM]
  if (source.kind === 'REFRIGERANT_PIPES_IN_GROUND') return [2, ...pipes]
  // Table 243: 5 K where nothing is declared.
  return [1, ...pipes, source.coolingOfWater.status === 'SOURCE_DEFAULT' ? 5 : source.coolingOfWater.kelvin, GROUND_PUMPS.indexOf(source.pump.control), source.pump.powerW, ...cooledFloorOf(groundCooling, hydraulic)]
}
const ON_WATER = new Set(['SINGLE_HYDRONIC_RADIATOR', 'SINGLE_HYDRONIC_UNDERFLOOR'])
export const sharedHeatPump = (...given) => sharedHeatPumps(...given).machine
/** The machine, and the same with its tables for air that is mixed with outdoor air if it does that. */
export function sharedHeatPumps(system, context, { frost }, several = false) {
  refuse(!ON_WATER.has(context.emitter?.kind), 'EQUIPMENT', context.emitter?.kind)
  refuse(system.kind !== 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE' || Object.keys(system).some(key => system[key] !== undefined && !SHARED.has(key) && !(several && OF_SEVERAL.has(key))), 'EQUIPMENT', 'a heat pump for several homes or with another heater')
  return lib.prepareSharedHeatPump(system.heatPump, context, frost)
}

/** A heat pump on the pipes of the rooms alone, beside another heater for the water. */
export function ownHeatPump(installation, { location, siteAltitude, group, frost }) {
  const { installation: found } = lib.resolveHeatingOnlyAirWaterInstallation(installation, location, siteAltitude)
  refuse(found.generator.kind !== 'AIR_OUTDOOR_WATER_HEATING', 'EQUIPMENT', found.generator.kind)
  return lib.prepareHeatingOnlyAirWaterInstallation(found, group.id, frost)
}

const FUELS = ['LOGS', 'PELLETS', 'CHIPS'], LOADINGS = ['MANUAL_NATURAL_DRAUGHT', 'MANUAL_FAN', 'AUTOMATIC_NATURAL_DRAUGHT', 'AUTOMATIC_FAN']
/** A wood boiler up to its flue. Where a value is a default the engine calculates it, but not for equal boilers together: the defaults of one large boiler are others. */
export function woodBoilerOf({ generator }, { lossOf2012 }) {
  // Equal boilers of one home are one large boiler for the engine, and this loss does not grow with the power.
  refuse(lossOf2012 && generator.count > 1 && generator.standbyLoss.status === 'SOURCE_DEFAULT', 'RULE', 'WOOD_BOILER_LOSS_OF_2012 for several boilers')
  const { fuel = 'PELLETS', loading: declared, wallLossCategory: wall, count } = generator, { machine } = lib.prepareWoodBoiler(generator), hasFan = wall === 2
  const loading = declared ?? (hasFan ? 'AUTOMATIC_FAN' : 'AUTOMATIC_NATURAL_DRAUGHT')
  refuse(LOADINGS.indexOf(loading) % 2 !== (hasFan ? 1 : 0), 'EQUIPMENT', 'a wood boiler with a fan by its loading alone, or by its losses alone')
  const value = (name, settled, times = 1) => count === 1 && generator[name].status === 'SOURCE_DEFAULT' ? -1 : times * settled
  return [FUELS.indexOf(fuel), LOADINGS.indexOf(loading), count * generator.nominalPower / 1000, count * generator.intermediatePower / 1000,
    value('nominalEfficiency', machine.nominalEfficiencyPercentPCS), value('intermediateEfficiency', machine.intermediateEfficiencyPercentPCS),
    ...['standbyLoss', 'standbyAuxiliary', 'nominalAuxiliary', 'intermediateAuxiliary'].map(name => value(name, machine[name], count)), wall - 1].map(raw)
}
/** A boiler as a heater of a generation: its power for the rooms, its kind and its numbers up to the flue. Equal boilers are one heater: their number, and the numbers of one of them. */
export function boilerIn(boiler, rules) {
  const { generator } = boiler, { count, nominalPower } = generator, one = { ...boiler, generator: { ...generator, count: 1 } }
  return [count * nominalPower, ...(count > 1 ? [6, count] : []), ...(burnsWood(boiler) ? [5, ...woodBoilerOf(one, rules)] : [1, ...gasBoiler(one, true)])]
}
/** A gas boiler for the rooms, and also for the hot water if it `makesWater`, with the place where it stands. */
export const boilerOf = (boiler, makesWater) => [...gasBoiler(boiler, makesWater), ...placeOfBoiler(boiler)]
/** The same up to its flue. With the lowest temperature of its water, which only a rule closest to official results uses, the flues are 3 to 5 and the temperature follows. */
export function gasBoiler({ generator, boilersPerHome = 1 }, makesWater) {
  const of = makesWater ? lib.prepareSharedNaturalGasCondensingBoiler(generator) : lib.prepareNaturalGasCondensingBoiler(generator)
  // Equal boilers divide the work, so they are one boiler with the powers and the losses of all.
  const { lowestWaterC, wallLossCategory } = generator, all = values => values.map(value => (generator.count ?? 1) * boilersPerHome * value)
  return [...all([generator.nominalPower / 1000, generator.intermediatePower / 1000]), of.nominalEfficiencyPercentPCS, of.intermediateEfficiencyPercentPCS,
    ...all([of.standbyLoss, of.standbyAuxiliary, of.nominalAuxiliary, of.intermediateAuxiliary]), ...(lowestWaterC === undefined ? [wallLossCategory - 1] : [wallLossCategory + 2, lowestWaterC])].map(raw)
}
const placeOfBoiler = ({ generator, unheatedBufferFactor }) => generator.location === 'HEATED_VOLUME' ? [1, 0] : [0, raw(unheatedBufferFactor)]
export const burnsWood = ({ generator } = {}) => generator?.kind === 'WOOD_BOILER'
/** Whether wood burns in the boilers that a prepared study declares, of homes or of another use. */
export const hasWoodBoiler = ({ thc, equipment }) => burnsWood(thc?.sharedGasHeatingInstallation) || (equipment?.heating?.kind === 'BOILER' && burnsWood({ generator: equipment.heating.boiler }))

const REVERSIBLE = 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE'
/** An air conditioner that also heats, as one machine for the whole house. */
function reversible(machine, rules) {
  // `air-machines.js` has those with more, for the Cep.
  for (const name of ['indoorFans', 'others', 'otherGenerations', 'share', 'homes']) refuse(machine[name] !== undefined, 'EQUIPMENT', 'an air conditioner with ' + name)
  return lib.prepareAirToAirReversible(machine, rules)
}
export const CLOCKS = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'NO_CLOCK']
/** What cools the rooms: nothing, a machine of its own, or the heat pump that also heats them, which may be `prepared` already. */
export function coolingOf({ cooling, coolingGenerator, generators }, rules, prepared = undefined) {
  if (cooling === undefined) return [0]
  const generator = coolingGenerator ?? generators?.cooling, both = generator?.kind === REVERSIBLE
  refuse(!both && generator?.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_COOLING', 'COOLING', generator?.kind)
  refuse(both && generators.heating.generatorId !== generator.generatorId, 'COOLING', 'an air conditioner that heats beside another heater')
  refuse(cooling.distribution !== 'FICTITIOUS_LOSSLESS_ID_TYPE_0', 'COOLING', 'pipes with cold water')
  const machine = prepared ? prepared : both ? reversible(generator, rules) : lib.prepareAirToAirCooling(generator)
  return [1, ...coldEmitterNumbers(cooling.emitter), CLOCKS.indexOf(cooling.programming.kind), both ? 1 : 0, ...coldMachineOf(machine)]
}
/** The machine that cools the air of the rooms. */
export function coldMachineOf({ cooling: of, identicalMachines }) {
  const { compressor, limits: { selector, maximumOutdoorAirC, minimumIndoorAirC } } = of, variable = compressor.kind !== 'ON_OFF'
  return [...of.usefulEer.flat(), ...kilowatts(of.absorbedPowerW, identicalMachines), identicalMachines * of.idlePowerPerMachine, startOf(compressor),
    variable ? of.continuousMinimumLoadingRatio : 1, variable ? of.continuousCopRatioAtMinimum : 1, ...kindOf(selector, [maximumOutdoorAirC, minimumIndoorAirC])]
}

export function coldEmitterNumbers(declared) {
  const emitter = lib.resolveThCCoolingEmitter(declared)
  return [emitter.convectiveFraction, emitter.sensorAirFraction, raw(emitter.spatialVariation), raw(emitter.temporalVariation), 0, 1 / (1 - emitter.backLossFraction)]
}
/** A machine on outdoor air that cools water, as the library has prepared it for heating and cooling. */
export function waterCoolingOf({ table, control, compressor, identicalMachines: machines, limits: { selector, maximumUpstreamC, minimumDownstreamC } }) {
  const variable = compressor.kind !== 'ON_OFF'
  return [...table.usefulEer.flat(), ...kilowatts(table.absorbedPowerW, machines), machines * control.idlePowerPerMachine, startOf(compressor),
    variable ? control.continuousMinimumLoadingRatio : 1, variable ? control.continuousCopRatioAtMinimum : 1, ...kindOf(selector, [maximumUpstreamC, minimumDownstreamC])]
}

/** What heats the rooms without water. For the DH its energy does not count, so nothing of the heater is asked there. */
export function dryHeaterOf(heater, frost) {
  if (heater === undefined) return [0]
  if (heater.computers !== undefined) return radiatorsWithComputers(heater)
  if (heater.kind === 'DIRECT_JOULE') return [3, raw(heater.nominalPower)]
  if (heater.kind === REVERSIBLE) return warmAirOf(reversible(heater, { frost }))
  refuse(heater.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_HEATING', 'EQUIPMENT', heater.kind)
  return [4, ...heatingPumpOf({ heating: lib.prepareAirToAirHeatPump(heater, frost) })]
}

/** A machine that warms and cools the air, as what heats the rooms. */
export const warmAirOf = machine => [4, ...heatingPumpOf({ heating: { ...machine, ...machine.heating } })]

/** Radiators with computers, and electric heaters on the rest of the floor (AMB-332 to AMB-335). The sorts share what is asked of them by their power. */
function radiatorsWithComputers(heater) {
  const { computers: { servedShare, radiators } } = heater, others = lib.powerBesideComputers(heater), powers = radiators.map(({ count, fullPower }) => count * fullPower), all = powers.reduce((sum, power) => sum + power, 0)
  // A mean home can have a part of a radiator and the engine wants whole ones, so those of a sort are one radiator with the power of all: nothing else depends on their number.
  const sorts = radiators.map(({ count, computerPower, standbyPower, supplyEfficiency }, k) => [servedShare * powers[k] / all, 3, 1, powers[k], count * computerPower, count * standbyPower, supplyEfficiency])
  return [5, sorts.length + (others > 0 ? 1 : 0), ...sorts.flat(), ...(others > 0 ? [1 - servedShare, 0, others] : [])]
}

/** The stoves and what gives the shares of each: one for pellets with a thermostat, and one for logs that is lit by hand. */
const STOVES = {
  PELLET_STOVE_B_ELECTRIC_BATH_ELECTRIC: ['PELLET_STOVE', lib.resolvePelletComplementaryEmission],
  MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_BATH_ELECTRIC: ['MANUAL_LOG_STOVE', lib.resolveManualLogComplementaryEmission]
}
/** A stove for a part of the house and electric heaters for the rest, each with its share of the heat (§8.2.4.1). Nothing is asked of them for the DH. */
function stoveOf({ emitter, generators }, forTheCep) {
  const [kind, emissionOf] = STOVES[emitter?.kind] ?? []
  refuse(kind === undefined || generators.stove?.kind !== kind, 'EQUIPMENT', 'a stove of another kind')
  if (!forTheCep) return [0]
  const { shares } = emissionOf(emitter), { stove, ...electric } = generators
  const watts = 1000 * raw(stove.nominalPowerKW)
  return [5, 1 + Object.keys(electric).length, shares.stove, 1, watts, 1 + (100 - raw(stove.efficiencyPercent)) / raw(stove.efficiencyPercent), raw(stove.auxiliaryPower),
    ...Object.entries(electric).flatMap(([role, heater]) => [shares[role], 0, raw(heater.nominalPower)])]
}
const OWN = new Set(['generator', 'emitter', 'hydraulic', 'generationControl', 'unheatedBufferFactor', 'homes', 'source', 'basis', 'electricEmitter'])
/** A heat pump that only heats the rooms of one house, without other heaters. A field that nobody told this about is refused. */
function requireOwnMachine(own) {
  refuse((own.homes ?? 1) !== 1 || Object.keys(own).some(key => own[key] !== undefined && !OWN.has(key)), 'EQUIPMENT', 'a heat pump that only heats, for several homes or with more')
}

/** A heat pump that blows warm air into some rooms, and electric heaters that do the rest or a part of it (§8.2.3, AMB-115). */
function unitAndHeaters(emitter, unit, frost) {
  const { shares } = lib.resolveAirUnitWithHeaters(emitter), heaters = lib.airUnitHeaters(emitter), [, ...pump] = dryHeaterOf(unit, frost)
  return [5, 1 + heaters.length, shares.unit, 2, ...pump, ...heaters.flatMap(([part, { generator }]) => [shares[part], 0, raw(generator.nominalPower)])]
}

/** Everything that `equipment` in the engine reads: the air and then `heatersOf`. */
export const equipmentOf = (declarations, given) => [...airOf(declarations.system, given.blownDensity), ...heatersOf(declarations, given)]

/** The boilers that some homes of a group have. All their values are those of the mean home of the group, so it has a part of a boiler (AMB-372). */
const ofSomeHomes = (installation, part) => part === undefined ? installation : { ...installation, unlikeHomes: undefined, boilersPerHome: part.boilersPerHome, servesOutlets: part.servesOutlets }
/** What the other homes have, each as equipment beside that of the group: boilers of another size, electric heaters and electric tanks. */
function besideBoiler({ sharedGasHeatingInstallation: { unlikeHomes } = {}, ecsEmitter: emitter }, context, { place, homes }) {
  if (unlikeHomes === undefined) return []
  const { boilers = [], heaters, tanks = [] } = unlikeHomes
  return [...boilers.map(({ servedAreaRatio, pipes, ...boiler }) => [place, servedAreaRatio, homes, ...heatersOf({ sharedGasHeatingInstallation: ofSomeHomes(boiler, boiler), domesticHotWater: { ...pipes, kind: 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS', groupId: context.group.id }, ecsEmitter: emitter }, context)]),
    ...(heaters ? [[place, heaters.servedAreaRatio, homes, 0, ...NO_WATER, 3, raw(heaters.generator.nominalPower)]] : []),
    ...tanks.map(({ tanksPerHome, ...tank }) => [place, 0, homes, 0, ...heatPumpTank({ ...tank, emitter, tanks: tanksPerHome }, context), 0])]
}

/** A boiler on the pipes of the rooms: the number of its kind, the pipes and the boiler. */
function boilerForRooms(boiler, makesWater, context) {
  const pipes = pipesOf(boiler.hydraulic, boiler.generationControl, boiler.unheatedBufferFactor, context)
  return burnsWood(boiler) ? [6, ...pipes, ...woodBoilerOf(boiler, context), ...placeOfBoiler(boiler)] : [2, ...pipes, ...boilerOf(boiler, makesWater)]
}
/** The hot water of a home whose heater for it is not the heat pump of the rooms. `both`: the boiler that also heats them. */
function waterOfOneHome({ directJouleTank, thermodynamicWaterHeater, standaloneGasHotWaterInstallation: gasHeater, domesticHotWater, ecsEmitter }, both, context) {
  if (both) return boilerWater(both, domesticHotWater, ecsEmitter, context)
  if (gasHeater) return gasWater(gasHeater, domesticHotWater, ecsEmitter, context)
  if (domesticHotWater?.kind === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE') return instantWater(domesticHotWater, ecsEmitter, context.waterHeater, context)
  return directJouleTank ? electricTank(directJouleTank, context) : heatPumpTank(sortsOf(thermodynamicWaterHeater)[0], context)
}

/**
 * What heats the rooms and the water, from the ground on. `context` is the group, the use of its zone and the site. For the Cep it is `forTheCep` and also has the `heater`
 * of rooms without water, or its numbers as `roomHeater`, `frost` for the rule SMALL_HEAT_PUMP_IN_FROST
 * and `defaultLoss` for GAS_HEATER_WITHOUT_DEFAULT_LOSS.
 */
export function heatersOf(declarations, given) {
  const context = { ...given, system: declarations.system }, { emitter, directJouleTank, thermodynamicWaterHeater, sharedHp, gasHeatingInstallation: gas, heatingInstallation: own, sharedGasHeatingInstallation: shared,
    pelletHeatingInstallation: pellets, manualLogHeatingInstallation: logs, standaloneGasHotWaterInstallation: gasHeater, heatingBackup, domesticHotWater, hydraulic, generationControl, unheatedBufferFactor } = declarations
  const both = ofSomeHomes(shared, shared?.unlikeHomes), stove = pellets ?? logs, instant = domesticHotWater?.kind === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE'
  refuse([directJouleTank, thermodynamicWaterHeater, sharedHp, both, instant, gasHeater].filter(Boolean).length !== 1, 'EQUIPMENT', 'hot water')
  refuse(!sharedHp && !gas && hydraulic !== undefined, 'EQUIPMENT', 'heating pipes without their heater')
  refuse(heatingBackup !== undefined && !own, 'EQUIPMENT', 'a second heater without its heat pump')
  if (own) requireOwnMachine(own)
  if (sharedHp) {
    const machine = sharedHeatPump(sharedHp, { groupId: context.group.id, generationId: hydraulic.generationId, emitter: besideWater(emitter) ? lib.hydronicMember(emitter) : emitter, hydraulic }, context)
    return [...groundOf(sharedHp.heatPump, hydraulic), ...sharedTank(sharedHp, sharedHp, machine, unheatedBufferFactor, context),
      ...pumpOnWater({ machine, hydraulic, emitter, bufferTank: sharedHp.bufferTank, backup: backupOf(sharedHp.heatingBackup, sharedHp.boilerBackup, sharedHp.storage.position.bufferThermalCoefficient) }, parts => pipesOf(hydraulic, generationControl, unheatedBufferFactor, context, parts))]
  }
  const boiler = gas ?? both
  return [0, ...waterOfOneHome(declarations, both, context), ...(own ? pumpOnWater({ machine: { heating: ownHeatPump(own, context) }, hydraulic: own.hydraulic, emitter: own.emitter ?? emitter, backup: backupOf(heatingBackup) }, parts => pipesOf(own.hydraulic, own.generationControl, own.unheatedBufferFactor, context, parts))
    : boiler ? boilerForRooms(boiler, both !== undefined, context) : stove ? stoveOf(stove, context.forTheCep) : context.roomHeater ?? (context.heater && lib.isAirUnitWithHeaters(emitter) ? unitAndHeaters(emitter, context.heater, context.frost) : dryHeaterOf(context.heater, context.frost)))]
}

/** A heat pump that only heats and cools rooms, for several homes, or for one whose floor it also cools: the engine cools rooms through pipes from a generation of the building alone. */
export const plantForRooms = ({ heatingInstallation: rooms } = {}) => rooms !== undefined && (rooms.homes > 1 || rooms.cooling !== undefined)
/** `heatersOf` for the hot water alone. */
export const waterHeaterOf = (declarations, given) => heatersOf({ ...declarations, heatingInstallation: undefined, heatingBackup: undefined }, { ...given, heater: undefined })

/** Electric heaters in some rooms beside radiators or a floor with warm water in the others (AMB-089, AMB-277, AMB-349). */
export const besideWater = emitter => emitter?.kind === 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER' || emitter?.kind === 'HYDRONIC_UNDERFLOOR_AND_ELECTRIC_EMITTER'
/** All emitters of a home. The Cep keeps the electric heaters beside a heat pump that only heats with that machine. */
const emitterIn = ({ emitter, heatingInstallation: own, sharedSystem, sharedHp = sharedSystem, sharedGasHeatingInstallation: boilers }) => sharedHp?.unlikeHomes ? lib.emittersOfPumps(sharedHp, emitter)
  : boilers?.unlikeHomes ? lib.emittersOfHomes(boilers, boilers.generator.groupId) : own?.electricEmitter === undefined || besideWater(emitter) ? emitter : lib.emittersOfInstallation(own, own.generator.groupId)
/** The part of the floor of a home that its water heats, the rest being left to electric heaters (`Rat_eff_ch`, Eqs. 797 and 890), or nothing without such heaters. */
export function floorOnWater(declared) {
  const emitter = emitterIn(declared)
  return besideWater(emitter) ? 1 - emitter.electric.servedAreaRatio : undefined
}
/** Whether the unit for the air of homes has an electric coil, against frost or behind the exchanger. Then it is calculated as a building of its own. */
export const hasCoils = system => system?.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW' && (system.exchanger.frostProtection !== 'NONE' || system.extras.preheating !== 'NONE')
/** Whether a home has equipment that only the list of a building has a place for. */
export const hasBeside = declarations => declarations?.thermodynamicWaterHeater?.others?.length > 0 || declarations?.sharedGasHeatingInstallation?.unlikeHomes !== undefined || (declarations !== undefined && besideWater(emitterIn(declarations)))
export const NO_WATER = [0, 0, 55, 0, 0, 0, 1, 0, 4, 1e9]
/** What stands beside the equipment of `heatersOf` in the only group, as `engine/src/beside.rs` reads it: other sorts of water heater, and electric heaters beside warm water. Each has its own generation. */
export function besideOf(declarations, given, { place, homes } = { place: 0, homes: 1 }) {
  const { thermodynamicWaterHeater } = declarations, emitter = emitterIn(declarations), context = { ...given, system: declarations.system }
  // In the DH a group on the pipes of a plant has no equipment of its own, so all its water heaters are here.
  const main = plantForRooms(declarations) && !given.forTheCep ? [[place, 0, homes, ...waterHeaterOf(declarations, given)]] : []
  const water = [...main, ...besideBoiler(declarations, context, { place, homes }), ...(thermodynamicWaterHeater ? sortsOf(thermodynamicWaterHeater).slice(1).map(sort => [place, 0, homes, 0, ...heatPumpTank(sort, context), 0]) : [])]
  return besideWater(emitter) ? [...water, [place, lib.resolveRadiatorsWithElectricEmission(emitter).shares.electric, homes, 0, ...NO_WATER, 3, raw(emitter.electric.generator.nominalPower)]] : water
}

/**
 * What the losses of each tank count for in the group, where tanks in several groups serve the homes of all (AMB-367): the group, the number of the equipment, 0 for the first and then that in `besideOf`, and the factor.
 * In the DH the first water heater of homes on the pipes of a plant stands in that list too.
 */
export function lossSharesOf({ thermodynamicWaterHeater: heater, ...declarations }, { forTheCep }, { place }) {
  if (heater === undefined) return []
  const before = plantForRooms(declarations) && !forTheCep ? 1 : 0
  return sortsOf(heater).flatMap(({ tank: { position: { lossShare } } }, i) => lossShare === undefined ? [] : [[place, i + before, lossShare]])
}

const EMITTERS = new Set(['EMITTERS_OF_UNLIKE_HOMES', 'CONVENTIONAL_SINGLE_JOULE', 'SINGLE_NON_DUCTED_AIR', 'SINGLE_HYDRONIC_RADIATOR', 'SINGLE_HYDRONIC_UNDERFLOOR', ...Object.keys(STOVES)])
/** What heats the rooms: shares of its heat, differences of temperature in K, and the heat asked for 1 W in the rooms. */
export function emitterOf(declarations) {
  const emitter = emitterIn(declarations), parts = emitter?.kind === 'EMITTERS_OF_PARTS'
  refuse(!parts && !besideWater(emitter) && !EMITTERS.has(emitter?.kind) && !lib.isAirUnitWithHeaters(emitter), 'EQUIPMENT', emitter?.kind)
  const of = parts ? lib.resolveEmittersOfParts(emitter).equivalent : lib.resolveDhSingleHeatingEmitter(emitter)
  return [of.convectiveFraction, of.sensorAirFraction, raw(of.spatialVariation), raw(of.temporalVariation), raw(of.presenceCorrection), 1 / (1 - of.backLossFraction)]
}
