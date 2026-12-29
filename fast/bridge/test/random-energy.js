// What only the energy use reads, at random, for a random house that has its equipment: powers, the clock of the heating, solar panels and the start of the year.
import { dice } from './random-house.js'
import { resolveThCHeatingProgramming } from '../../../dist/fast-inputs.js'
import { prepareDirectJouleTankHour } from '../../../dist/method/simulation/dh-direct-joule-tank-hour.js'
import { prepareThermodynamicWaterHeaterHour } from '../../../dist/method/simulation/thermodynamic-water-heater-tank-hour.js'

/** Electric heaters give way to a heat pump that blows warm air and does not cool. */
function airPumpAt({ between, one }, declaration, heating, airAir, area) {
  const { generator, emitter } = structuredClone(airAir.installation.components[0]), { generatorId, generationId, groupId } = heating.generator
  const power = between(400, 1800), units = Math.ceil(area / 100)
  const { heating: { performance, compressor, limits }, technology, indoorUnits, outdoorUnit, identicalMachines, idleRatio } = generator
  Object.assign(heating, { kind: 'AIR_TO_AIR_HEAT_PUMP', emitter: { ...emitter, spatialClass: one(['B2', 'C']), servedAreasM2: Array(units).fill(area / units) },
    generator: { kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING', generatorId, generationId, groupId, service: 'HEATING', category: 'NON_REVERSIBLE_HEATING', technology, indoorUnits, outdoorUnit,
      identicalMachines, idleRatio, performance: { ...performance, absorbedPowerPivotW: power, nominalHeatingPowerAt7W: power * 3.2 }, compressor, limits } })
  for (const list of [declaration.actualEquipment, declaration.scenario.equipment]) list.heating = airAir.actualEquipment.heating
}

function panelsAt({ between, whole, one }, declaration, withPanels) {
  const panels = structuredClone(withPanels.installation.components.find(({ kind }) => kind === 'BUILDING_PHOTOVOLTAIC')), [field] = panels.installation.fields
  Object.assign(field, { moduleCount: whole(4, 20), technology: one(['MONOCRYSTALLINE_SILICON', 'MULTICRYSTALLINE_SILICON', 'CDTE']), tiltDeg: between(0, 60), azimuthDeg: between(0, 360),
    rearConfinement: one(['FREE_BACK', field.rearConfinement]) })
  declaration.installation.components.push(panels)
  declaration.installation.services.LOCAL_PRODUCTION = panels.id
}

/** @param declaration what `withEquipment` made. @param examples full declarations of the library's examples, with `air-air` and `electric-pv` among them. */
export function withEnergy(seed, declaration, { 'air-air': airAir, 'electric-pv': withPanels }) {
  const random = dice(seed + 200_000), { chance, between, one } = random
  // For permits from May 2026 the library also asks where every value of the envelope comes from.
  declaration.permitDepositDate = '2025-09-10'
  declaration.cep.edition = 'RETEX_2024'
  delete declaration.cep.thermalInputRoute
  const { installation } = declaration, { zones: [{ usage, groups: [group] }] } = declaration.building
  const component = service => installation.components.find(({ id }) => id === installation.services[service])
  const heating = component('HEATING'), water = component('DOMESTIC_HOT_WATER'), { thc } = installation.house
  thc.heatingProgramming.kind = one(['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER'])
  const control = (heating.hydraulic ?? heating.installation?.hydraulic)?.temperatureControl
  if (control?.kind === 'OUTDOOR_MODULATED') {
    control.baseOutdoorC = resolveThCHeatingProgramming(thc.heatingProgramming, declaration.building.location, thc.siteAltitude).programming.exteriorBaseTemperature
  }
  if (heating.kind === 'DIRECT_JOULE_HEATING') {
    if (chance(0.4)) airPumpAt(random, declaration, heating, airAir, group.area)
    else heating.generator.nominalPower = between(1500, 6000)
  }
  if (chance(0.35)) panelsAt(random, declaration, withPanels)

  // The start of the year, which the library compares with the equipment.
  const { state } = thc.initialCheckpoint
  state.openingStates = thc.bayOpenings === 'NONE' ? [] : thc.bayOpenings.bayIds.map(bayId => ({ groupId: group.id, bayId, endHour: 0, interval: { lower: 0, upper: 0 } }))
  for (const { generator, start } of [heating, { generator: water.system?.generator, start: water.start }]) if (start?.thc?.carry && generator) {
    const { generatorId, generationId } = generator
    start.thc.carry = { ...(generator.kind === 'DIRECT_JOULE' ? generator : { generatorId, generationId }), remainingEnergy: 0 }
  }
  if (water.kind === 'DIRECT_JOULE_TANK_HOT_WATER') {
    const tank = prepareDirectJouleTankHour(water.system, 'TH_C', { group, usage }).initialCheckpoint()
    water.start.thc.directJouleTank = tank
    state.recoveredWaterHeat = tank.tankRecoveredForNextHour
  } else if (water.kind === 'THERMODYNAMIC_WATER_HEATER') {
    const tank = prepareThermodynamicWaterHeaterHour(water.system, 'TH_C', { group, usage }).initialCheckpoint()
    water.start.thc.thermodynamicWaterHeater = tank
    state.recoveredWaterHeat = tank.recoveredForNextHour
  } else if (heating.start.thc.connected) delete heating.start.thc.connected.storage
  // A boiler that makes the hot water as it is drawn left nothing in the rooms yet.
  else state.recoveredWaterHeat = { convective: 0, radiative: 0 }
  return declaration
}
