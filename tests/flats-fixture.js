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
