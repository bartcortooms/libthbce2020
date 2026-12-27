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
/**
 * Two zones of flats on one boiler, from a house with a boiler: air crosses the flats of the first and not those of the second. `sizes`
 * makes the flats of a zone larger, with the same radiators. `change` gets the boiler, the number of the zone and its study.
 */
export function zonesOnOneBoiler (house, { counts = [2, 3], sizes = [1, 1], change = () => {} } = {}) {
  return counts.map((count, i) => {
    const flat = globalThis.structuredClone(house)
    if (sizes[i] !== 1) {
      resize(flat, sizes[i])
      const { area } = flat.building.zones[0].groups[0]
      boilerIn(flat).hotWater.emitter.groupArea = area
      flat.installation.house.dh.inertia.area = area
    }
    const own = flatsOf(flat, count), { id } = own.building.zones[0]
    const study = JSON.parse(JSON.stringify(own).replaceAll(`"${id}"`, `"zone-${i}"`)), boiler = boilerIn(study)
    boiler.installation.homes = counts[0] + counts[1]
    study.building.zones[0].infiltrationGeometry.winterTraversant = i === 0
    change(boiler, i, study)
    return study
  })
}
