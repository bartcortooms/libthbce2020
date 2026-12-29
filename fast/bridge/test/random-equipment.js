// Heaters, hot water and ventilation at random for a random house, in the full declaration of an example of the library.
import { dice } from './random-house.js'

/** The declaration of an example with all its names those of another, so that parts of the two fit together. */
export const renamed = (declaration, from, to) => JSON.parse(JSON.stringify(declaration).replaceAll(from, to))
const component = (declaration, id) => declaration.installation.components.find(each => each.id === id)

/** Water at 50 °C in a tank with other litres or losses gives another heat to the rooms of the first hour: the library works its start out anew. */
function forget(start) {
  for (const name of ['thermodynamicWaterHeater', 'directJouleTank']) if (start?.thc?.[name]) delete start.thc[name]
}

function tankAt({ chance, between, one, whole }, system) {
  const { tank, secondary, emitter } = system, electric = system.kind.includes('DIRECT_JOULE')
  tank.volume = between(100, 300)
  tank.maximumTemperature = 273.15 + between(60, 95)
  const loss = chance(0.5) ? undefined : one(['CERTIFIED', 'JUSTIFIED'])
  if (electric) {
    tank.lossStatus = loss ?? 'SOURCE_DEFAULT_TABLE_283_JOULE'
    if (loss) { tank.lossCoefficient = between(0.8, 3); delete tank.orientation } else tank.orientation = one(['HORIZONTAL', 'VERTICAL'])
    system.controller = { sensorZone: whole(1, 4), programming: one(['PERMANENT', 'PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY']), hysteresis: chance(0.5) ? { status: 'SOURCE_DEFAULT_2K' } : { status: 'DECLARED', kelvin: between(0, 8) } }
    system.generator.nominalPower = between(1800, 3000)
  } else {
    if (loss) { tank.standingLossStatus = loss; tank.standingLossCoefficient = between(0.8, 3) }
    tank.controller = { baseSensorZone: whole(1, 4), programming: 'PERMANENT', hysteresis: chance(0.5) ? { status: 'SOURCE_DEFAULT_2K' } : { status: 'ENTERED', kelvin: between(0, 8) } }
    tank.condenser.relativeHeight = one([0, between(0, 1)])
    system.generator.ecs.performance.absorbedPowerPivotW = between(350, 900)
    if (chance(0.3)) system.generator.ecs.limits = { selector: one(['EITHER', 'BOTH']), minimumOutdoorAirC: between(-15, -5), maximumDownstreamWaterC: between(60, 70) }
    system.condenserCorrection = chance(0.7) ? { kind: 'AMB_063_CONVENTIONAL_UAHX' } : { kind: 'DECLARED_PRODUCT_UA', status: 'JUSTIFIED', transferCoefficient: between(300, 2000), source: 'at random' }
  }
  if (chance(0.35)) {
    const b = between(0.3, 1)
    system.location = chance(0.3) ? 'OUTDOORS' : { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: b, source: 'at random' }
    if (!electric) tank.position = system.location === 'OUTDOORS' ? { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 1 } : { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: b }
    secondary.outsidePipe = { length: between(0, 5) }
  }
  secondary.heatedPipeLength = chance(0.3) ? { kind: 'SOURCE_EQ1730' } : between(0, 15)
  secondary.pipeInternalDiameter = between(0.01, 0.02)
  secondary.distributionTemperature = between(45, 54.5)
  const ordinary = one([0, 1, 0.5])
  emitter.mixingShares = { ordinary, economic: 1 - ordinary, timed: 0 }
}

/** Radiators or a floor on their pipes, with a law for the temperature of the water. */
export function pipesAt({ chance, between, one }, { emitter, hydraulic, generationControl }, floor, least) {
  const drop = between(3, 10), warm = Math.max(least + drop, between(floor ? 28 : 35, floor ? 40 : 55))
  hydraulic.nominalEmitterDropK = drop
  hydraulic.nominalFlowM3PerHour = between(0.4, 1.5)
  hydraulic.flowControl = one(['CONSTANT_CONTINUOUS', 'CONSTANT_INTERMITTENT', 'VARIABLE'])
  if (hydraulic.flowControl === 'VARIABLE') hydraulic.residualFlowM3PerHour = one([0, 0.1])
  hydraulic.pumpControl = hydraulic.flowControl === 'VARIABLE' ? one(['CONSTANT_SPEED', 'VARIABLE_CONSTANT_PRESSURE', 'VARIABLE_REDUCED_PRESSURE']) : 'CONSTANT_SPEED'
  hydraulic.groupPumpPowerW = between(5, 60)
  hydraulic.temperatureControl = one([{ kind: 'CONSTANT_RETURN', designReturnC: warm - drop }, { kind: 'CONSTANT_DEPARTURE', designDepartureC: warm },
    { kind: 'OUTDOOR_MODULATED', designDepartureC: warm, minimumDepartureC: Math.max(least, between(20, 26)), baseOutdoorC: between(-15, -5), limitOutdoorC: between(12, 18) }])
  const lengths = { heatedLengthM: between(0, 40), heatedLinearUWattsPerMK: between(0.1, 0.4), unheatedLengthM: chance(0.5) ? 0 : between(1, 10), unheatedLinearUWattsPerMK: between(0.1, 0.4) }
  if (floor) { delete hydraulic.network; hydraulic.feeder = lengths } else Object.assign(hydraulic.network, lengths)
  const generatorMaximumC = least > 0 ? 100 : 65, { temperatureControl: law } = hydraulic, distributionMaximumC = law.kind === 'CONSTANT_RETURN' ? law.designReturnC + drop / 2 : law.designDepartureC - drop / 2
  for (const key of Object.keys(generationControl)) delete generationControl[key]
  Object.assign(generationControl, chance(0.5) ? { kind: 'NETWORK_FOLLOWING', distributionMaximumC, generatorMaximumC } : { kind: 'CONSTANT', constantWaterC: distributionMaximumC + between(0, 5), distributionMaximumC, generatorMaximumC })
  emitter.ceilingBand = 'BELOW_4'
  emitter.spatialClass = one(['B3', 'C'])
  if (floor) {
    delete emitter.spatialClass
    Object.assign(emitter, { kind: 'SINGLE_HYDRONIC_UNDERFLOOR', floorInertia: 'LOW_INERTIA', backLoss: { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW: between(0.05, 0.2), equivalentFloorUValueWPerM2K: between(0.1, 0.4) } })
  }
}

function sharedPumpAt(random, component, floor) {
  const { chance, between, whole } = random, { system } = component, { storage, heatPump } = system
  storage.volume = between(150, 300)
  storage.chargeExchanger = { ...storage.chargeExchanger, relativeHeight: between(0, 0.6), transferCoefficient: between(300, 2000) }
  storage.controller = { baseSensorZone: whole(1, 4), programming: 'PERMANENT', hysteresis: chance(0.5) ? { status: 'SOURCE_DEFAULT_2K' } : { status: 'ENTERED', kelvin: between(0, 8) } }
  if (chance(0.3)) storage.position = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: between(0.3, 1) }
  heatPump.heating.performance.absorbedPowerPivotW = between(1000, 3500)
  heatPump.heating.performance.nominalHeatingPowerAt7W = heatPump.heating.performance.absorbedPowerPivotW * 2.8
  heatPump.ecs.performance.absorbedPowerPivotW = between(800, 2000)
  if (floor) { heatPump.heating.compressor.emitterTypology = 3; component.distribution = 'DECLARED_TYPE1_UNDERFLOOR_HYDRAULIC' }
  component.unheatedBufferFactor = between(0, 1)
  system.secondary.heatedPipeLength = between(0, 15)
  system.secondary.distributionTemperature = between(45, 54.5)
}

function boilerAt({ between, one, whole }, { installation }) {
  const { generator } = installation
  generator.nominalPower = between(8000, 25000)
  generator.intermediatePower = generator.nominalPower * 0.3
  generator.wallLossCategory = whole(1, 2)
  generator.location = one(['HEATED_VOLUME', 'UNHEATED'])
  installation.unheatedBufferFactor = between(0, 1)
}

/** @param full declarations of the examples, with `electric` and `air-air` among them. @param house what `randomHouse` made. */
export function withEquipment(seed, { electric, 'air-air': airAir, 'air-water': airWater, gas }, { building }) {
  const random = dice(seed + 100_000), { chance, between, one, whole } = random
  const source = one([electric, electric, airWater, gas]), shared = source === airWater, name = shared ? 'lesson-air-water' : 'lesson-gas'
  const declaration = source === electric ? structuredClone(electric) : renamed(source, name + '-part', 'lesson-electric-part'), { installation } = declaration
  const [zone] = building.zones, [group] = zone.groups, bays = building.envelope.windows
  declaration.building = building
  zone.isCooled = false
  // High up the correction for altitude makes the outdoor air drier than dry in some hours, and the library stops there.
  building.location.altitude = Math.min(building.location.altitude, 390)
  if (!shared && chance(0.4)) {
    const at = installation.components.findIndex(each => each.id === 'hot-water')
    installation.components[at] = component(renamed(airAir, 'lesson-air-air', 'lesson-electric'), 'hot-water')
    for (const list of [declaration.actualEquipment, declaration.scenario.equipment]) list.domesticHotWater = airAir.actualEquipment.domesticHotWater
  }
  const air = component(declaration, 'ventilation'), heating = component(declaration, declaration.installation.services.HEATING), water = component(declaration, declaration.installation.services.DOMESTIC_HOT_WATER)
  water.system.emitter.groupArea = group.area
  if (!shared) tankAt(random, water.system)
  forget(water.start)
  if (source !== electric) {
    const floor = shared && chance(0.5)
    pipesAt(random, shared ? heating : heating.installation, floor, shared ? 0 : 31)
    if (shared) sharedPumpAt(random, heating, floor)
    else boilerAt(random, heating)
  } else {
    const { emitter } = heating
    emitter.convectionCategory = one(['AIR_HEATING', 'WALL_RADIANT', 'FLOOR_OR_LOW_TEMPERATURE_RADIANT'])
    emitter.spatialClass = one(['A', 'B1', 'B2', 'B3', 'C'])
    emitter.ceilingBand = group.height < 4 ? 'BELOW_4' : one(['BELOW_4', 'FROM_4_TO_BELOW_6'])
    emitter.temporalControl = one(['TOTAL_SHUTOFF', 'NO_TOTAL_SHUTOFF'])
  }

  const { extract } = air.system
  extract.baseFlow = between(60, 160)
  extract.peakFlow = extract.baseFlow
  extract.leakageClass = one(['A', 'B', 'C'])
  extract.ducts.area = between(0, 20)
  air.system.fans.peakHoursPerWeek = between(7, 28)
  const inlets = { usage: 'INDIVIDUAL_HOUSE', groupId: group.id, module: between(20, 200), reverseFlowFactor: one([0, 0.25, 1]) }
  air.airInlets = chance(0.1) ? 'NONE' : chance(0.5) ? { kind: 'fixed-exterior', ...inlets }
    : { kind: 'pressure-regulating-exterior', ...inlets, highPressureModule: inlets.module * between(0.9, 1.3), lowerThresholdPa: 20, upperThresholdPa: 100 }

  const { dh, thc } = installation.house
  dh.inertia = { daily: { inertiaClass: group.inertiaClass, ...(group.customInertia ? { customInertia: group.customInertia } : {}) },
    sequential: { type: whole(1, 5) }, annual: { type: 1 }, sequentialExchangeAreaRatio: between(1.5, 2.5), annualExchangeAreaRatio: between(1.2, 2.5), area: group.area }
  const { altitude } = building.location, opened = bays.filter(bay => bay.aouvMaxFraction > 0).map(bay => bay.id)
  for (const place of [dh, thc]) {
    place.siteAltitude = altitude
    place.bayOpenings = opened.length === 0 ? 'NONE' : { kind: bays.some(bay => opened.includes(bay.id) && bay.pmType) ? 'MANUAL_WITH_PM1' : 'MANUAL_UNPROTECTED', groupId: group.id, bayIds: opened, hygienicWindowAeration: 'NONE' }
  }
  if (dh.bayOpenings !== 'NONE') dh.bayOpenings.initialTemperatureOnlyRatios = opened.map(bayId => ({ bayId, ratio: 0 }))
  return declaration
}
