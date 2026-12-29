// An air conditioner at random for a random house: one that also heats, or one of its own beside electric heaters, a heat pump, a boiler or a heated floor.
import { dice } from './random-house.js'

const MORE = 300_000
/** @param declaration what `withEnergy` made. @param examples full declarations of the library's examples, with `air-air` among them. */
export function withCooling(seed, declaration, { 'air-air': example }) {
  const { chance, between, one } = dice(seed + MORE), { installation, building: { zones: [zone] } } = declaration, [group] = zone.groups
  const both = JSON.parse(JSON.stringify(example.installation.components.find(({ kind }) => kind === 'REVERSIBLE_AIR_TO_AIR_HEAT_PUMP')).replaceAll('lesson-air-air', 'lesson-electric'))
  const at = installation.components.findIndex(({ id }) => id === installation.services.HEATING), heating = installation.components[at]
  const units = Math.ceil(group.area / 100), servedAreasM2 = Array(units).fill(group.area / units), { generator, cooling, coolingLink, emitter } = both
  const compressor = chance(0.5) ? { kind: 'ON_OFF', emitterTypology: 4 }
    : { kind: 'VARIABLE', emitterTypology: 4, continuous: one([{ status: 'SOURCE_DEFAULT' }, { status: 'CERTIFIED', minimumLoadingRatio: between(0.2, 0.6), copRatioAtMinimum: between(0.9, 1.3) }]) }
  generator.idleRatio = one([{ status: 'SOURCE_DEFAULT' }, { status: 'JUSTIFIED', ratio: between(0.002, 0.03) }])
  // Small machines too, which cannot keep up on a hot day.
  const absorbedPowerPivotW = between(250, 1500)
  Object.assign(generator.cooling, { compressor, nominalCoolingPowerW: absorbedPowerPivotW * 2.5,
    performance: one([{ kind: 'SOURCE_DEFAULT_EER', absorbedPowerPivotW }, { kind: 'DECLARED_EER', declaredEerPivot: between(1.8, 4), absorbedPowerPivotW }]),
    limits: chance(0.6) ? { selector: 'NONE' } : { selector: one(['EITHER', 'BOTH']), maximumOutdoorAirC: between(24, 36), minimumIndoorAirC: between(18, 25) } })
  Object.assign(cooling.emitter, { servedAreasM2, temporalControl: one([{ status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }, { status: 'SOURCE_DEFAULT', shutoff: 'NO_TOTAL_SHUTOFF' },
    { status: 'CERTIFIED', variationK: -between(0.4, 1) }, { status: 'JUSTIFIED', measuredVariationK: -between(0, 1) }]) })
  cooling.programming.kind = one(['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'NO_CLOCK'])
  zone.isCooled = true
  let kind = 'INDEPENDENT_COOLING_ONLY'
  if (['DIRECT_JOULE_HEATING', 'AIR_TO_AIR_HEAT_PUMP'].includes(heating.kind) && chance(0.6)) {
    kind = 'REVERSIBLE_AIR_TO_AIR_HP_COOLING'
    const power = between(400, 1800)
    Object.assign(generator.heating, { compressor, performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: power, nominalHeatingPowerAt7W: power * 3.2 },
      limits: chance(0.7) ? { selector: 'NONE' } : { selector: 'EITHER', minimumOutdoorAirC: between(-10, 0), maximumIndoorAirC: 30 } })
    installation.components[at] = { ...both, id: heating.id, emitter: { ...emitter, servedAreasM2, spatialClass: one(['B2', 'C']) } }
    installation.services.COOLING = heating.id
    for (const list of [declaration.actualEquipment, declaration.scenario.equipment]) list.heating = example.actualEquipment.heating
  } else {
    const { generationId } = heating.generator ?? {}, owner = { generatorId: 'random-cooler', generationId: 'random-cooling-generation' }
    const { groupId, technology, indoorUnits, outdoorUnit, identicalMachines, idleRatio } = generator, { systemId: _, generatorId: __, generationId: ___, ...link } = coolingLink
    if (generationId === owner.generationId) throw new Error('The cooler needs a generation of its own.')
    installation.components.push({ id: 'cooler', kind: 'INDEPENDENT_AIR_TO_AIR_COOLER', cooling,
      generator: { kind: 'AIR_OUTDOOR_RECYCLED_AIR_COOLING', service: 'COOLING', category: 'NON_REVERSIBLE_COOLING', groupId, technology, indoorUnits, outdoorUnit, identicalMachines, idleRatio, ...owner, ...generator.cooling },
      coolingLink: { ...link, kind, systemId: 'random-cooling', dependencies: { ...link.dependencies, heating: 'NONE' } },
      start: { thc: { cooling: { ...both.start.thc.cooling, carry: { ...owner, remainingEnergy: 0 } } } } })
    installation.services.COOLING = 'cooler'
  }
  for (const list of [declaration.actualEquipment, declaration.scenario.equipment]) list.cooling = kind
  return declaration
}
