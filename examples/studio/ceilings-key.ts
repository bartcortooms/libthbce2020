// The ceilings of a house follow from its place, its area, its permit and whether it is cooled. Most settings touch none
// of these, so houses that differ in nothing else share them.
import type { Declared } from './types.ts'

/** What says nothing of the ceilings in a house declared by its shape: what it is made of and what stands in it. */
const apart = new Set(
  ['id', 'envelope', 'q4PaSurf', 'inertia', 'ventilation', 'initial', 'installation', 'photovoltaic'].concat([
    'ceilingFanEnsemble',
    'bbioHumidity',
    'seasonalNetworkConnections',
    'scenario'
  ])
)
/** Houses with the same key have the same ceilings. Whatever is not known to leave them alone is part of it. */
export function ceilingsKey(house: Declared) {
  const own = house as unknown as Record<string, unknown>
  // Only a described shape says its areas outside its envelope.
  if (!own.shape) return JSON.stringify(own)
  const { actualEquipment } = own.scenario as { actualEquipment: { cooling: string } }
  return JSON.stringify([actualEquipment.cooling, Object.entries(own).filter(([key]) => !apart.has(key))])
}
