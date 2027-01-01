// A buffer tank for the heating, and radiators on a circuit of their own beside a heated floor, at random for a random house.
import { dice } from './random-house.js'

/** Behind a heat pump that also makes the hot water and has no second heater for the rooms. */
export function withBuffer(seed, declaration) {
  const { chance, between, one, whole } = dice(seed + 900_000)
  for (const { kind, system, hydraulic, start } of declaration.installation.components) {
    if (kind !== 'SHARED_AIR_WATER_HEAT_PUMP' || system.heatingBackup || system.boilerBackup) continue
    const { temperatureControl: control, nominalEmitterDropK: drop } = hydraulic, warmest = control.designDepartureC ?? control.designReturnC + drop, volume = between(50, 800)
    system.bufferTank = { kind: 'HEATING_BUFFER_TANK_ON_PIPES', volume, setpointC: warmest + (chance(0.1) ? 0 : between(0.5, 15)), maximumTemperature: 273.15 + between(80, 95),
      ...(chance(0.5) ? { standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK' } : { standingLossStatus: 'CERTIFIED', standingLossCoefficient: between(0.5, 4) }),
      controller: { baseSensorZone: whole(1, 4), programming: one(['PERMANENT', 'PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY']), hysteresis: chance(0.5) ? { status: 'SOURCE_DEFAULT_2K' } : { status: 'ENTERED', kelvin: between(0, 10) } },
      position: structuredClone(system.storage.position), source: 'at random' }
    delete start.thc.connected.storage
  }
  return declaration
}

/** In a home whose heat pump for the rooms alone warms a floor. */
export function withCircuits(seed, declaration) {
  const { chance, between, one } = dice(seed + 950_000)
  for (const { kind, installation } of declaration.installation.components) {
    if (kind !== 'HEATING_ONLY_AIR_WATER_HEAT_PUMP' || installation.emitter.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR') continue
    const flow = one(['CONSTANT_CONTINUOUS', 'CONSTANT_INTERMITTENT', 'VARIABLE']), nominal = between(0.2, 0.8), departure = between(40, 55), drop = between(4, 10)
    installation.emitter.radiators = { servedAreaRatio: between(0.1, 0.9), spatialClass: one(['B3', 'C']), ceilingBand: 'BELOW_4', temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' } }
    installation.hydraulic.radiators = { flowControl: flow, nominalEmitterDropK: drop, nominalFlowM3PerHour: nominal, ...(flow === 'VARIABLE' ? { residualFlowM3PerHour: nominal * between(0, 0.3) } : {}),
      temperatureControl: one([{ kind: 'CONSTANT_DEPARTURE', designDepartureC: departure }, { kind: 'CONSTANT_RETURN', designReturnC: departure - drop },
        { kind: 'OUTDOOR_MODULATED', designDepartureC: departure, minimumDepartureC: 20, limitOutdoorC: 15, baseOutdoorC: { status: 'SOURCE_DEPARTMENT_ALTITUDE' } }]),
      pumpControl: flow === 'VARIABLE' ? one(['CONSTANT_SPEED', 'VARIABLE_CONSTANT_PRESSURE', 'VARIABLE_REDUCED_PRESSURE']) : 'CONSTANT_SPEED', groupPumpPowerW: between(5, 60),
      network: { kind: 'WHOLE_RADIATOR_NETWORK', heatedLengthM: between(5, 60), heatedLinearUWattsPerMK: between(0.1, 0.4), unheatedLengthM: chance(0.5) ? between(1, 10) : 0, unheatedLinearUWattsPerMK: between(0.1, 0.4), declarationReference: 'at random' } }
    installation.generator.compressor.emitterTypology = installation.emitter.radiators.servedAreaRatio > 0.5 ? 2 : installation.generator.compressor.emitterTypology
  }
  return declaration
}
