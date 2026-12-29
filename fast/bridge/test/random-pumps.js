// More heat pumps at random for a random house: one on the pipes of the rooms alone, beside another heater for the water, and an electric element in a tank.
import { dice } from './random-house.js'
import { pipesAt, renamed } from './random-equipment.js'

const MORE = 400_000

/** An element in the tank of a heat pump, in one of the zones and with a programme of its own. */
function elementIn({ chance, between, one, whole }, tank, kind, owner = {}) {
  const zone = whole(2, 4)
  const backup = { kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: 'random-element', identicalGenerators: 1, nominalPowerW: between(600, 2400), zone, sensorZone: whole(1, 4), relativeHeight: 0.25,
    programming: one(['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY']), hysteresis: chance(0.5) ? { status: 'SOURCE_DEFAULT_2K' } : { status: 'ENTERED', kelvin: between(0, 8) },
    heatedFraction: { status: 'SOURCE_DEFAULT_HALF' }, source: 'at random', basis: 'REFERENCE_EQUIPMENT' }
  Object.assign(tank, { kind, productionType: 1, backup })
  if (owner.kind) owner.backup = backup
}

/** @param declaration what `withEquipment` made. @param examples full declarations, with `floor` (a heat pump for a heated floor alone) and `air-water` among them. */
export function withPumps(seed, declaration, { floor, 'air-water': airWater }) {
  const random = dice(seed + MORE), { chance, between } = random, { installation } = declaration
  const at = installation.components.findIndex(({ id }) => id === installation.services.HEATING), heating = installation.components[at]
  const water = installation.components.find(({ id }) => id === installation.services.DOMESTIC_HOT_WATER)
  if (heating.kind === 'DIRECT_JOULE_HEATING') {
    const pump = renamed(floor, 'lesson-heated-floor-pv', 'lesson-electric').installation.components.find(({ kind }) => kind === 'HEATING_ONLY_AIR_WATER_HEAT_PUMP')
    const own = pump.installation, under = water.kind === 'THERMODYNAMIC_WATER_HEATER' && chance(0.5)
    if (!under) {
      const { emitter, hydraulic, generationControl } = structuredClone(airWater.installation.components.find(({ kind }) => kind === 'SHARED_AIR_WATER_HEAT_PUMP'))
      const { groupId, generationId, groupCircuitId, intergroupId } = own.hydraulic
      Object.assign(own, { emitter, generationControl, hydraulic: { ...hydraulic, groupId, generationId, groupCircuitId, intergroupId } })
      pump.distribution = 'REAL_RADIATOR_HYDRAULIC_TYPE_1'
    }
    pipesAt(random, own, under, 0)
    const absorbedPowerPivotW = between(700, 3000)
    Object.assign(own.generator, { compressor: { kind: 'ON_OFF', emitterTypology: under ? 3 : 2 }, performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW, nominalHeatingPowerAt7W: absorbedPowerPivotW * 2.8 } })
    own.unheatedBufferFactor = between(0, 1)
    installation.components[at] = { ...pump, id: heating.id }
    for (const list of [declaration.actualEquipment, declaration.scenario.equipment]) list.heating = floor.actualEquipment.heating
  }
  if (water.kind === 'THERMODYNAMIC_WATER_HEATER') elementIn(random, water.system.tank, 'THERMODYNAMIC_WATER_HEATER_TANK_WITH_INTEGRATED_JOULE', water.system)
  else if (water.kind === 'SHARED_AIR_WATER_HEAT_PUMP') {
    elementIn(random, water.system.storage, 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE')
    for (const name of ['source', 'basis']) delete water.system.storage[name]
    delete water.start.thc.connected.storage
  }
  return declaration
}
