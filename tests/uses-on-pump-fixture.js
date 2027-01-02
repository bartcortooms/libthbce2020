// Homes with a school on one heat pump (AMB-677), for the tests. All values are invented.
import { compile, compileBioclimatic, compileDeclaration, declaration, exampleFloorCet, exampleHouse, siteOf, teachingClimate } from '../dist/index.js'
import { addBoilerBehind, flatsOf, heatingPumpIn, pumpIn } from './flats-fixture.js'
import { part } from './part-of-offices.js'
import { tank, use } from './uses-on-plant-fixture.js'

export const climate = teachingClimate(siteOf(exampleHouse('air-water')))
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
export const machineIn = study => pumpIn(study)?.system ?? heatingPumpIn(study).installation
const connect = (study, { connection = 'ISOLATABLE', profile }) => {
  study.installation.house.thc.seasonalNetworkConnections.connection = connection
  if (profile) Object.entries({ dh: 'comfortProfile', thc: 'comparisonProfile' }).forEach(([key, name]) => { study.installation.house[key][name] = profile })
  return study
}
/** So many homes on a machine that also warms a tank: one house, or flats with two tanks. */
export function homesWithTank({ count = 1, edit = () => {}, ...how } = {}) {
  const house = declaration(compile(exampleHouse('air-water'), climate)), study = count === 1 ? house : flatsOf(house, count), pump = pumpIn(study), { system } = pump, { storage } = system
  Object.assign(system, { homes: count, tanks: count === 1 ? 1 : 2, servesOtherUses: true })
  Object.assign(storage, without(tank, 'count', 'tankId'))
  Object.assign(system.heatPump.heating, { identicalMachines: 2 })
  system.secondary.distributionTemperature = 53
  delete pump.start.thc.connected.storage
  edit(study)
  return connect(study, how)
}
/** Flats with water heaters of their own, and heated floors on a machine for the rooms. */
export const homesWithFloors = how => onMachinesForRooms(exampleFloorCet(), how)
/** The same with radiators, and an electric tank in each flat. */
export const homesWithRadiators = how => onMachinesForRooms(radiatorsBesideTank(), how)
function radiatorsBesideTank() {
  const house = exampleHouse('air-water'), { domesticHotWater } = exampleHouse('electric').installation, { operatingWaterC, ...start } = house.initial, recoveredHydraulicHeatWh = { convective: 0, radiative: 0 }, source = 'test'
  const { hp, radiatorEmitter, hydraulic, generationControl, heatingProgramming, unheatedBufferFactor, ecsEmitter } = house.installation
  Object.assign(house.scenario.actualEquipment, { heating: 'AIR_WATER_HEATING', domesticHotWater: 'DIRECT_JOULE_STORAGE' })
  return { ...house, initial: { ...start, heating: { thC: { remainingEnergyWh: 0, undersizedHours: 0, operatingWaterC, recoveredHydraulicHeatWh, source }, thD: { recoveredHydraulicHeatWh, source } } },
    installation: { kind: 'HEATING_ONLY_AIR_WATER_HP_RADIATORS_SEPARATE_ELECTRIC_STORAGE', basis: 'REFERENCE_EQUIPMENT', source, heatingGenerator: { ...hp.heating, source: hp.source, basis: 'REFERENCE_EQUIPMENT' }, radiatorEmitter, hydraulic, generationControl,
      heatingProgramming, unheatedBufferFactor, ecsEmitter, domesticHotWater } }
}
function onMachinesForRooms(house, { count = 3, edit = () => {}, ...how } = {}) {
  const study = flatsOf(declaration(compile(house, climate)), count), { installation } = heatingPumpIn(study)
  Object.assign(installation, { homes: count, servesOtherUses: true })
  installation.generator.identicalMachines = 3
  edit(study)
  return connect(study, how)
}

/** Electric heaters behind the machine of homes for everybody on it (AMB-690). Where a school says the same, it has `heating.backup`. */
export function addHeaters(study, nominalPowerW) {
  const pump = pumpIn(study) ?? heatingPumpIn(study), { heating: { generationId, groupId } } = pump.system?.heatPump ?? { heating: pump.installation.generator }
  Object.assign(pump.system ?? pump, { heatingBackup: { kind: 'DIRECT_JOULE_HEATING_BACKUP', generatorId: 'heaters', generationId, groupId, service: 'HEATING', nominalPowerW, identicalGenerators: 1, generationManagement: 'CASCADE', heatingPriority: { heatPump: 1, backup: 2 }, source: 'test', basis: 'REFERENCE_EQUIPMENT' } })
}
const around = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.8 }, ownTank = { volumeL: 300, maximumTemperatureC: 90, loss: { status: 'CERTIFIED', wattsPerKelvin: 1.8 } }
/** Two gas boilers behind the machines of homes for everybody on them (AMB-691), which warm the same tanks or, with `apart`, tanks of their own. `outside`: all of it stands in an unheated room. */
export function addBoilers(study, { apart = false, outside = false } = {}) {
  const pump = pumpIn(study)
  if (outside) pump.system.storage.position = around
  addBoilerBehind(pump, 2)
  const { storage } = pump.system, { loss: { status: standingLossStatus, wattsPerKelvin: standingLossCoefficient } } = ownTank
  if (apart) Object.assign(storage, { kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_SECOND_TANK', productionType: 2,
    backup: { ...without(storage.backup, 'heatedFraction'), kind: 'SECOND_TANK_WITH_BOILER', volume: ownTank.volumeL, maximumTemperature: ownTank.maximumTemperatureC + 273.15, standingLossStatus, standingLossCoefficient } })
}
/** The same in the words of a school on those machines. */
export function sayBoilers(of, { apart = false, outside = false } = {}) {
  return ({ officeEquipment: { heating, hotWater } }) => {
    heating.backup = { boiler: without(pumpIn(of).system.boilerBackup.generator, 'service', 'generatorId', 'generationId', 'groupId', 'productId', 'source', 'basis') }
    if (outside) Object.assign(heating, { location: 'UNHEATED', bufferFactor: around.bufferThermalCoefficient })
    hotWater.boiler = { zone: 3, sensorZone: 4, exchangerHeight: 0, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' }, ...(apart ? { ownTank } : { heatedFraction: 0.5 }) }
  }
}
const thermostat = { programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } }
/** A buffer tank between the machines and the circuits of everybody on them (AMB-692), and the same in the words of a school. */
export function addBufferTank(study, { volumeL = 800, setpointC = 60 } = {}) {
  const { system } = pumpIn(study)
  system.bufferTank = { kind: 'HEATING_BUFFER_TANK_ON_PIPES', volume: volumeL, setpointC, maximumTemperature: 363.15, controller: { baseSensorZone: 2, ...thermostat }, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 3, position: system.storage.position, source: 'test' }
}
export const sayBufferTank = ({ volumeL = 800, setpointC = 60 } = {}) => ({ officeEquipment: { heating } }) => {
  heating.bufferTank = { volumeL, setpointC, maximumTemperatureC: 90, loss: { status: 'CERTIFIED', wattsPerKelvin: 3 }, controller: { sensorZone: 2, ...thermostat } }
}
/** A machine that is too small for the coldest hours. */
export function weaken(study, factor = 0.3) {
  const pump = pumpIn(study) ?? heatingPumpIn(study), { heating } = pump.system?.heatPump ?? { heating: pump.installation.generator }, { absorbedPowerPivotW, nominalHeatingPowerAt7W } = heating.performance
  heating.performance = { ...heating.performance, absorbedPowerPivotW: factor * absorbedPowerPivotW, nominalHeatingPowerAt7W: factor * nominalHeatingPowerAt7W }
}

export const circuit = { flowControl: 'VARIABLE', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 45 }, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', designDropK: 5, nominalFlowM3PerHour: 2, residualFlowM3PerHour: 0, pumpPowerW: 40 }
export const radiators = { kind: 'RADIATORS', servedAreaRatio: 1, convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.4 }, circuit }
/** A school with radiators on the machine of these homes, and its taps on their tank if they have one. */
export function rooms(of, { edit = () => {}, sharedAs = true, hotWater = true } = {}) {
  const declared = part(5, { id: 'group-school' }), { officeEquipment: own } = declared, { heatPump, generator, tanks = 1, unheatedBufferFactor } = machineIn(of), heating = heatPump?.heating ?? generator, { ecs, generationId } = heatPump ?? generator
  const { pipes, taps } = own.hotWater, hasTank = hotWater && ecs !== undefined, { limits, performance } = ecs ?? {}
  delete own.heatingEmitter
  own.heating = { kind: 'AIR_TO_WATER_CIRCUITS', ...(sharedAs && { sharedAs: generationId, connection: of.installation.house.thc.seasonalNetworkConnections.connection }), restart: 'OPTIMIZER',
    machine: { identicalMachines: heating.identicalMachines, idleRatio: heating.idleRatio, compressor: heating.compressor, limits: heating.limits, performance: heating.performance, ...(hasTank && { hotWater: { limits, performance } }) },
    location: hasTank ? 'HEATED_VOLUME' : 'UNHEATED', bufferFactor: unheatedBufferFactor ?? 1, emitters: [radiators] }
  if (hasTank) own.hotWater = { kind: 'TANK_OF_THE_MACHINE', ...(tanks > 1 && { count: tanks }), volumeL: 500, maximumTemperatureC: 90, exchangerHeight: 0, loss: { status: 'CERTIFIED', wattsPerKelvin: 2.4 }, controller: { sensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } },
    pipes: { ...pipes, temperatureC: 53 }, taps }
  const profile = of.installation.house.dh.comfortProfile
  if (profile && profile !== 'published') Object.assign(own, { comfortProfile: profile, energyProfile: profile })
  delete own.start
  const [zone] = declared.building.zones
  zone.id = zone.groups[0].zoneId = 'zone-school'
  Object.assign(declared.building, { location: of.building.location })
  edit(declared)
  return declared
}
const control = { status: 'CERTIFIED', variationK: 0.4 }
/** A unit of a school whose flow follows the need of the rooms, its coil on the machines, and the rooms that it heats (AMB-658). */
export function heatsWithAir(declared, servedAreaRatio) {
  const own = declared.officeEquipment, side = id => ({ terminals: [{ id, flowInUse: 400, flowWhenEmpty: 40, freshFlowInUse: 160, control: 'NONE', excess: 1.15, extraFlow: 0 }], ducts: { leakageClass: 'B', areaM2: 20, shareInHeatedVolume: 0.75, resistanceM2KPerW: 0.6 } })
  const fan = { inUseW: 100, whenEmptyW: 10, extraW: 0, freshInUseW: 30 }
  own.ventilation = { ...own.ventilation, unit: { supply: side('supply'), extract: side('extract'), fans: { supply: fan, extract: fan }, ductAmbientReductionFactor: 1, exchanger: { efficiency: 0.8, efficiencyStatus: 'JUSTIFIED', electricalPowerW: 10, bypass: { heatingSeason: { outdoorAboveC: 14, indoorAboveC: 24 }, restOfYear: { outdoorAboveC: 12, indoorAboveC: 22 } } }, evaporativeCooling: 'NONE', extraVentilation: 'NONE', recirculation: { control: 'STANDARD', leastFreshAirUpToC: 12, allFreshAirAtC: 18, follows: 'FLOW', coils: { heating: { supplyC: 35 } } } } }
  own.heating.emitters.push({ kind: 'SUPPLIED_AIR', ceilingBand: 'BELOW_4', heating: { servedAreaRatio, spatialClass: 'B2', temporalControl: control } })
  own.heating.airUnit = { warm: { ...circuit, nominalFlowM3PerHour: 0.3, pumpPowerW: 25, pipes: { heatedLengthM: 4, heatedLinearUWattsPerMK: 0.25, unheatedLengthM: 6, unheatedLinearUWattsPerMK: 0.3 } } }
}
export const coldWater = { flowControl: 'VARIABLE', temperatureControl: { kind: 'CONSTANT_DEPARTURE', departureC: 9 }, nominalDifferenceK: -5, nominalFlowM3PerHour: 1.5, residualFlowM3PerHour: 0.1, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 50, heatedLengthM: 20, heatedLinearUWattsPerMK: 0.25, unheatedLengthM: 5, unheatedLinearUWattsPerMK: 0.3 }
export const fanCoil = { kind: 'FAN_COIL', ceilingBand: 'BELOW_4', fans: { control: 'STOPS_WITHOUT_NEED', highSpeedW: 120, middleSpeedW: 60, lowSpeedW: 25, highSpeedM3PerHour: 1800, middleSpeedM3PerHour: 1200, lowSpeedM3PerHour: 700 },
  heating: { servedAreaRatio: 0.5, spatialClass: 'B2', temporalControl: control, circuit }, cooling: { servedAreaRatio: 1, temporalControl: { status: 'CERTIFIED', variationK: -0.4 }, circuit: coldWater } }
export const warmCoil = without(fanCoil, 'cooling')
export const floorOfPart = { kind: 'HEATED_FLOOR', servedAreaRatio: 0.3, ceilingBand: 'BELOW_4', temporalControl: control, backLossFraction: 0.1, circuit }
export const electricOfPart = { kind: 'ELECTRIC', servedAreaRatio: 0.2, nominalPowerW: 2500, convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: control }
/** How a machine cools. */
export const coolingMode = { nominalCoolingPowerW: 7000, performance: { kind: 'DECLARED_EER', declaredEerPivot: 3, absorbedPowerPivotW: 2300 }, compressor: { kind: 'ON_OFF', emitterTypology: 1 }, limits: { selector: 'NONE' } }
/** Gives a school on a machine fan coils that also cool, and other emitters beside them. */
export function coolsSchool(declared, { emitters = [fanCoil, floorOfPart, electricOfPart], machine = coolingMode } = {}) {
  Object.assign(declared.officeEquipment.heating, { emitters, cooling: { restart: 'FIXED_CLOCK', machine } })
  declared.building.zones[0].isCooled = true
  return declared
}
export const together = (of, ...others) => [use('homes', compileDeclaration(of, climate)), ...others.map((own, i) => use('rooms-' + i, compileBioclimatic(own, climate)))]
