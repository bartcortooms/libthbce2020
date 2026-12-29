// An electric heater without a tank for the hot water of a random house.
import { dice } from './random-house.js'

/** The example with electric heaters, with a heater without a tank in place of its tank. */
export function instantHouse(house) {
  const { installation, scenario } = house, { generator, secondary: { kind: _, ...pipes } } = installation.domesticHotWater
  installation.domesticHotWater = { kind: 'INSTANTANEOUS', generator, distribution: { ...pipes, storage: 'NONE' } }
  scenario.actualEquipment.domesticHotWater = 'INSTANTANEOUS_JOULE'
  return house
}

/** @param declaration what `withEquipment` made. A heat pump that also makes the hot water stays. @param examples full declarations, with `instant` among them. */
export function withoutTank(seed, declaration, { instant }) {
  const { between } = dice(seed + 600_000), { installation } = declaration, { components, services } = installation
  const at = components.findIndex(({ id }) => id === services.DOMESTIC_HOT_WATER), water = components[at]
  if (services.HEATING === services.DOMESTIC_HOT_WATER) return declaration
  const one = structuredClone(instant.installation.components.find(({ kind }) => kind === 'INSTANTANEOUS_JOULE_HOT_WATER'))
  // Sometimes too weak for the hour, so that hot water waits.
  one.generator.nominalPower = between(1500, 9000)
  Object.assign(one.declaration, { heatedPipeLength: between(2, 15), pipeInternalDiameter: between(0.008, 0.018) })
  const { emitterId, groupId, generationId, secondaryNetworkId } = one.emitter
  Object.assign(one.emitter, { ...water.system.emitter, emitterId, groupId, generationId, secondaryNetworkId })
  components[at] = one
  services.DOMESTIC_HOT_WATER = one.id
  for (const list of [declaration.actualEquipment, declaration.scenario.equipment]) list.domesticHotWater = instant.actualEquipment.domesticHotWater
  return declaration
}
