// An electric heater behind the heat pump of a random house, which is made too weak, so that the heater works.
import { dice } from './random-house.js'

export function withBackup(seed, declaration) {
  const { between } = dice(seed + 700_000), { components, services } = declaration.installation
  const heating = components.find(({ id }) => id === services.HEATING), { system, installation } = heating
  // The library takes a second heater behind any heat pump with a tank, and behind one for the rooms alone only with radiators.
  const pump = system?.heatPump?.heating ?? (heating.distribution === 'REAL_RADIATOR_HYDRAULIC_TYPE_1' ? installation?.generator : undefined)
  if (!pump?.performance?.absorbedPowerPivotW) return declaration
  pump.performance.absorbedPowerPivotW *= 0.3
  pump.performance.nominalHeatingPowerAt7W *= 0.3
  const { generationId, groupId } = installation?.generator ?? system.heatPump
  const backup = { kind: 'DIRECT_JOULE_HEATING_BACKUP', generatorId: 'random-backup', generationId, groupId, service: 'HEATING', nominalPowerW: between(500, 4000), identicalGenerators: 1,
    generationManagement: 'CASCADE', heatingPriority: { heatPump: 1, backup: 2 }, source: 'at random', basis: 'REFERENCE_EQUIPMENT' }
  ;(system ?? heating).heatingBackup = backup
  return declaration
}
