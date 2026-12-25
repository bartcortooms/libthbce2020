// The packages of equipment of earlier versions, as the separate settings that give the same declaration. Links and files
// written before the settings were separate still name them.
import type { Equipment } from './types.ts'

const equipped = (
  heat: Equipment['heat'],
  water: Equipment['water'],
  vent: Equipment['vent'] = 'fixed',
  more: Partial<Equipment> = {}
): Equipment => ({ heat, water, vent, cooling: false, fans: 'none', solar: false, ...more })
export const packages: Readonly<Record<string, Equipment>> = {
  typical: equipped('pump', 'same', 'hygro'),
  hygro: equipped('panels', 'tank', 'hygro'),
  electric: equipped('panels', 'tank'),
  'electric-pv': equipped('panels', 'tank', 'fixed', { solar: true }),
  'double-flow': equipped('panels', 'tank', 'recovery'),
  'air-air': equipped('air', 'heat-pump', 'fixed', { cooling: true }),
  'air-water': equipped('pump-default', 'same'),
  'variable-flow': equipped('pump-reset', 'same'),
  'floor-cooling': equipped('floor-default', 'same', 'fixed', { cooling: true }),
  'floor-cet': equipped('floor-default', 'heat-pump-only'),
  'floor-pv': equipped('floor-default', 'heat-pump', 'fixed', { solar: true }),
  gas: equipped('gas', 'tank'),
  combi: equipped('gas', 'same'),
  'gas-water': equipped('panels', 'gas'),
  logs: equipped('logs', 'tank'),
  pellet: equipped('pellet', 'tank')
}
