// Turns a declared house into flats of the same size, for the tests. All values are invented.
import { UsageType } from '../dist/method/core/building/types.js'
import { createStandardCollectiveDwellingInfo } from '../dist/method/core/internal-gains/collective-scenario.js'

const multiply = (owner, factor, ...keys) => { for (const key of keys) if (owner?.[key] !== undefined) owner[key] *= factor }

/** Every area, volume, length and flow of the building times a factor. The equipment stays. */
export function resize (study, factor) {
  const { building } = study, { envelope } = building, group = building.zones[0].groups[0]
  const slabs = (study.cep?.thermalInputRoute?.groundFloorUe ?? []).map(floor => floor.slab)
  multiply(group, factor, 'area', 'volume')
  multiply(group.regulatoryReferenceSurface, factor, 'value')
  multiply(building.regulatoryReferenceSurface, factor, 'value')
  for (const system of group.residentialBbioVentilationSystems) multiply(system, factor, 'hygieneFlow')
  for (const surface of [...envelope.walls, ...envelope.roofs, ...envelope.floors, ...envelope.windows, ...slabs]) {
    multiply(surface, factor, 'area', 'grossArea', 'perimeter')
  }
  for (const bridge of envelope.linearThermalBridges) multiply(bridge, factor, 'length')
}

/** The labels and the ducts which a house and a flat declare in another way. */
function relabel (node) {
  if (node === null || typeof node !== 'object') return
  for (const [key, value] of Object.entries(node)) {
    if (value === 'INDIVIDUAL_HOUSE') node[key] = 'COLLECTIVE_HOUSING'
    else if (key === 'usage' && value === UsageType.SINGLE_FAMILY_HOUSE) node[key] = UsageType.COLLECTIVE_HOUSING
    else relabel(value)
  }
  if (node.ducts?.kind === 'CONVENTIONAL_SINGLE_MOUTH') {
    node.ducts = node.systemKind === 'DOUBLE_FLOW'
      ? { kind: 'DECLARED', area: 2, heatedVolumeLeakageFraction: 0.5 }
      : { kind: 'CONVENTIONAL_COLLECTIVE_SINGLE_FLOW' }
  }
}

/** A building of `count` flats, each of them with the size, the envelope and the equipment of the declared house. */
export function flatsOf (house, count) {
  const study = globalThis.structuredClone(house), [zone] = study.building.zones, [group] = zone.groups
  resize(study, count)
  zone.usage = UsageType.COLLECTIVE_HOUSING
  group.surventilationTraversant = true
  zone.dwellingInfo = { ...zone.dwellingInfo, ...createStandardCollectiveDwellingInfo(group.area, count) }
  relabel(study.installation)
  study.installation.house.thc.installedUses.commonAreaLighting = 'HALLS_AND_STAIRS'
  delete study.limits
  return study
}

export const boilerIn = ({ installation }) => installation.components.find(({ kind }) => kind === 'NATURAL_GAS_CONDENSING_COMBI_BOILER')
export const pumpIn = ({ installation }) => installation.components.find(({ kind }) => kind === 'SHARED_AIR_WATER_HEAT_PUMP')

const certified = valuePercentPCS => ({ status: 'CERTIFIED', valuePercentPCS, source: 'test' }), measured = value => ({ status: 'MEASURED', value, source: 'test' })
/** A gas boiler of 20 kW, or `count` of them, behind the heat pump: it warms the upper half of the tank, and the rooms. */
export function addBoilerBehind (pump, count = 1) {
  const { generationId, groupId } = pump.system.heatPump, storage = { ...pump.system.storage }, generatorId = 'boiler', source = 'test', basis = 'REFERENCE_EQUIPMENT'
  delete storage.source
  delete storage.basis
  const location = storage.position.kind === 'HEATED_VOLUME' ? 'HEATED_VOLUME' : 'UNHEATED'
  pump.system.boilerBackup = { heatingPriority: { heatPump: 1, backup: 2 }, generator: { kind: 'NATURAL_GAS_CONDENSING_BOILER', technology: 'CONDENSING', fuel: 'NATURAL_GAS',
    service: 'HEATING_AND_ECS', count, location, wallLossCategory: 2, generatorId, generationId, groupId, productId: 'test', source, basis, nominalPower: 20000, intermediatePower: 6000,
    nominalEfficiency: certified(87), intermediateEfficiency: certified(95), standbyLoss: measured(200), standbyAuxiliary: measured(10), intermediateAuxiliary: measured(40), nominalAuxiliary: measured(90) } }
  pump.system.storage = { ...storage, kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_BOILER_BACKUP', productionType: 1, backup: { kind: 'TANK_BACKUP_BY_BOILER', generatorId, zone: 3, sensorZone: 4,
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 }, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' }, heatedFraction: { status: 'SOURCE_DEFAULT_HALF' }, source, basis } }
}

/**
 * Two zones of flats, from one house: air crosses the flats of the first and not those of the second. `sizes` makes the flats of a zone
 * larger, with the same radiators. `outletsOf` finds the hot water outlets, whose area then grows too. `change` gets the study and its number.
 */
function zonesOf (house, { counts = [2, 3], sizes = [1, 1] }, outletsOf, change) {
  return counts.map((count, i) => {
    const flat = globalThis.structuredClone(house)
    if (sizes[i] !== 1) {
      resize(flat, sizes[i])
      const { area } = flat.building.zones[0].groups[0]
      outletsOf(flat).groupArea = area
      flat.installation.house.dh.inertia.area = area
    }
    const own = flatsOf(flat, count), { id } = own.building.zones[0]
    const study = JSON.parse(JSON.stringify(own).replaceAll(`"${id}"`, `"zone-${i}"`))
    study.building.zones[0].infiltrationGeometry.winterTraversant = i === 0
    change(study, i, counts[0] + counts[1])
    return study
  })
}
/** The same on one boiler, from a house with a boiler. `change` gets the boiler, the number of the zone and its study. */
export const zonesOnOneBoiler = (house, { change = () => {}, ...sizes } = {}) => zonesOf(house, sizes, flat => boilerIn(flat).hotWater.emitter, (study, i, homes) => {
  const boiler = boilerIn(study)
  boiler.installation.homes = homes
  change(boiler, i, study)
})
/** The same on one heat pump, from a house with a heat pump on outdoor air. */
export const zonesOnOneHeatPump = (house, { change = () => {}, ...sizes } = {}) => zonesOf(house, sizes, flat => pumpIn(flat).system.emitter, (study, i, homes) => {
  const pump = pumpIn(study)
  pump.system.homes = homes
  delete pump.start.thc.connected.storage
  change(pump, i, study)
})

const NETWORK_KIND = 'HEAT_NETWORK_SUBSTATION'
/** Puts the substation of a heat network in the place of the boiler of a declared study. `change` gets the component. */
/** Two equal pellet boilers of 20 kW in the place of the gas boiler. */
export function onWood (study, change = () => {}) {
  const component = boilerIn(study), { installation } = component, { generatorId, generationId, groupId, location } = installation.generator
  const certified = valuePercentPCS => ({ status: 'CERTIFIED', valuePercentPCS, source: 'test' }), measured = value => ({ status: 'MEASURED', value, source: 'test' })
  component.kind = 'WOOD_BOILER'
  installation.generator = { kind: 'WOOD_BOILER', service: 'HEATING_AND_ECS', count: 2, nominalPower: 20000, intermediatePower: 6000, nominalEfficiency: certified(84), intermediateEfficiency: certified(82),
    standbyLoss: measured(190), standbyAuxiliary: measured(10), intermediateAuxiliary: measured(60), nominalAuxiliary: measured(150), wallLossCategory: 1,
    location, productId: 'pellets', generatorId, generationId, groupId, source: 'test', basis: 'REFERENCE_EQUIPMENT' }
  change(component)
  const equipment = { heating: 'WOOD_BOILER', domesticHotWater: installation.tank ? 'WOOD_BOILER_STORAGE' : 'INSTANTANEOUS_WOOD_BOILER' }
  Object.assign(study.scenario.equipment, equipment)
  Object.assign(study.actualEquipment, equipment)
  return study
}
export function onHeatNetwork (study, change = () => {}) {
  const component = boilerIn(study), { installation } = component, { generatorId, generationId, groupId, location } = installation.generator
  component.kind = NETWORK_KIND
  installation.generator = { kind: NETWORK_KIND, service: 'HEATING_AND_ECS', network: 'LOW_TEMPERATURE_WATER', insulationClass: 3, count: 1, nominalPower: 27000, renewableShare: 0.6,
    location, generatorId, generationId, groupId, source: 'test', basis: 'REFERENCE_EQUIPMENT' }
  change(component)
  const equipment = { heating: 'HEAT_NETWORK', domesticHotWater: installation.tank ? 'HEAT_NETWORK_STORAGE' : 'INSTANTANEOUS_HEAT_NETWORK' }
  Object.assign(study.scenario.equipment, equipment)
  Object.assign(study.actualEquipment, equipment)
  return study
}

export const heatingPumpIn = ({ installation }) => installation.components.find(({ kind }) => kind === 'HEATING_ONLY_AIR_WATER_HEAT_PUMP' || kind === 'REVERSIBLE_AIR_WATER_HEAT_PUMP')
export const heaterIn = ({ installation }) => installation.components.find(({ kind }) => kind === 'THERMODYNAMIC_WATER_HEATER')
/** Two zones on one heat pump that heats the rooms alone (AMB-348). The water heaters of a zone are its own. */
export const zonesOnOneHeatingPump = (house, { change = () => {}, ...sizes } = {}) => zonesOf(house, sizes, flat => heaterIn(flat).system.emitter, (study, i, homes) => {
  const at = study.installation.components.indexOf(heaterIn(study)), { generationId } = heaterIn(study).system.generator
  study.installation.components[at] = JSON.parse(JSON.stringify(heaterIn(study)).replaceAll(`"${generationId}"`, `"${generationId}-${i}"`))
  const pump = heatingPumpIn(study)
  pump.installation.homes = homes
  change(pump, i, study)
})

/** Makes the heat pump of a heated floor cool it too (AMB-351). All values are invented. `change` gets what is said about the cooling. */
export function coolsToo (study, change = () => {}) {
  const [zone] = study.building.zones, pump = heatingPumpIn(study), { generator } = pump.installation, { groupId, generatorId, generationId } = generator, none = 'NONE'
  zone.isCooled = true
  pump.kind = 'REVERSIBLE_AIR_WATER_HEAT_PUMP'
  pump.installation.cooling = {
    machine: { nominalCoolingPowerW: 5000, performance: { kind: 'DECLARED_EER', declaredEerPivot: 3, absorbedPowerPivotW: 1600 }, compressor: { kind: 'ON_OFF', emitterTypology: 1 }, limits: { selector: 'NONE' } },
    emitter: { kind: 'COOLED_FLOOR', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: -0.6 }, backLossFraction: 0.05 },
    programming: { kind: 'FIXED_CLOCK' },
    circuit: { flowControl: 'VARIABLE', temperatureControl: { kind: 'CONSTANT_RETURN', returnC: 23 }, nominalDifferenceK: -5, nominalFlowM3PerHour: 0.9, residualFlowM3PerHour: 0.1,
      pumpControl: 'VARIABLE_CONSTANT_PRESSURE', pumpPowerW: 40, heatedLengthM: 30, heatedLinearUWattsPerMK: 0.24, unheatedLengthM: 10, unheatedLinearUWattsPerMK: 0.3 }
  }
  pump.coolingLink = { kind: 'REVERSIBLE_AIR_WATER_HP_COOLING', systemId: 'floor-cooling', zoneId: zone.id, groupId, generatorId, generationId,
    dependencies: { heating: 'SAME_AIR_WATER_HEAT_PUMP', ventilation: none, recirculation: none, dehumidification: none, recoveredHeat: none } }
  pump.start.thc.cooling = { carry: { generatorId, generationId, remainingEnergy: 0 }, effective: { utcDay: 0, authorized: false }, restartTarget: 100, undersizedHours: 0 }
  study.installation.services.COOLING = pump.id
  for (const equipment of [study.scenario.equipment, study.actualEquipment]) equipment.cooling = 'REVERSIBLE_AIR_WATER_HP_COOLING'
  change(pump.installation.cooling, pump, study)
  return study
}

// Several buildings on one heat pump.
/** Pipes between buildings for the heating and for the hot water of so many homes. */
export const pipesFor = homes => ({ kind: 'SHARED_PIPES', homes, heatedLengthM: 100, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 30, unheatedLinearUWattsPerMK: 0.25,
  bufferThermalCoefficient: 0.8, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 80 })
export const loopFor = homes => ({ kind: 'LOOP', homes, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 })
/** Outdoors, with one machine and one tank or several, and pipes for so many homes. */
export function equip (pump, { count = 1, behind }) {
  pump.system.heatPump.heating.identicalMachines = count
  if (count > 1) pump.system.tanks = count
  Object.assign(pump.system.storage, { volume: 500, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4, position: { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 1 },
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 } })
  pump.system.secondary.primaryNetwork = loopFor(behind)
  pump.hydraulic.intergroup = pipesFor(behind)
}
/** A building with other names than the rest. */
export const named = (study, name) => JSON.parse(JSON.stringify(study).replaceAll(`"${study.building.id}"`, `"building-${name}"`).replaceAll(`"${study.building.zones[0].id}"`, `"zone-of-${name}"`))
/** One zone of `count` flats, `size` times as large as the house. */
export function blockOf (house, count, size, homes, name, change) {
  const flat = globalThis.structuredClone(house)
  resize(flat, size)
  const { area } = flat.building.zones[0].groups[0]
  pumpIn(flat).system.emitter.groupArea = area
  flat.installation.house.dh.inertia.area = area
  const study = flatsOf(flat, count), pump = pumpIn(study)
  pump.system.homes = homes
  delete pump.start.thc.connected.storage
  change(pump, study)
  return named(study, name)
}
