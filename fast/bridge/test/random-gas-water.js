// A gas water heater that stands alone, in a random house with electric heaters.
import { dice } from './random-house.js'

/** @param declaration what `withEquipment` made. Another heater than electric ones stays. @param examples full declarations, with `gasWater` among them. */
export function withGasWater(seed, declaration, { gasWater }) {
  const { between, chance, one } = dice(seed + 1_100_000), { installation } = declaration, { components, services } = installation
  const at = components.findIndex(({ id }) => id === services.DOMESTIC_HOT_WATER), water = components[at]
  if (components.find(({ id }) => id === services.HEATING).kind !== 'DIRECT_JOULE_HEATING') return declaration
  const { groups: [{ id: groupId }] } = declaration.building.zones[0], { groups: [{ id: itsGroup }] } = gasWater.building.zones[0]
  const heater = JSON.parse(JSON.stringify(gasWater.installation.components.find(({ id }) => id === gasWater.installation.services.DOMESTIC_HOT_WATER)).replaceAll(`"${itsGroup}"`, `"${groupId}"`))
  const { generator, generationAmbient } = heater.installation, source = 'at random', actual = powerW => ({ status: 'ACTUAL', powerW, source })
  // Sometimes too weak for the hour, so that hot water waits.
  const nominalPowerKW = between(2, 28)
  Object.assign(generator, { nominalPowerKW, connection: one(['PERMANENT', 'ISOLATED']), wallLossCategory: one([1, 2, 3]), standbyAuxiliaryPowerW: between(0, 10), nominalAuxiliary: actual(between(0, 60)) })
  if (chance(0.5)) generator.nominalEfficiency = { status: 'CERTIFIED', percentPCI: between(75, 108), source }
  if (chance(0.5)) generator.standbyLossAt30 = actual(between(0, 400))
  if (chance(0.4)) {
    generator.location = 'UNHEATED'
    generationAmbient.unheatedBufferFactor = { kind: 'CONSTANT', value: between(0, 1), source }
  }
  heater.installation.operatingWaterC = between(40, 65)
  Object.assign(heater.emitter, { ...water.system.emitter, emitterId: heater.emitter.emitterId, generationId: heater.emitter.generationId, secondaryNetworkId: heater.emitter.secondaryNetworkId })
  components[at] = heater
  services.DOMESTIC_HOT_WATER = heater.id
  for (const list of [declaration.actualEquipment, declaration.scenario.equipment]) list.domesticHotWater = gasWater.actualEquipment.domesticHotWater
  return declaration
}
