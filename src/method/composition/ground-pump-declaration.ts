/** Checks of a ground-source machine in the declaration of a whole study, where it stands in the place of one on outdoor air. */
import { GROUND_TABLES, GroundPerformanceInputError, prepareGroundTables } from '../core/generation/ground-heat-pump-tables.js';
import { validateGroundCooling } from '../core/generation/ground-cooling.js';
import type { SharedHpGroupHydraulicCircuitDeclaration } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { GroundSourceInputError, validateGroundSource } from '../core/generation/ground-source.js';
import type { SharedHeatPumpDeclaration } from '../core/generation/shared-ground-heat-pump.js';
import { NOT_COOLED_BESIDE_RADIATORS } from '../authoring/floor-and-radiators.js';
import { requireInput } from './consumer-input.js';

export function requireGroundPump(heatPump: SharedHeatPumpDeclaration, path: string, reversible: boolean, circuit?: SharedHpGroupHydraulicCircuitDeclaration): void {
  if (heatPump.kind !== 'SHARED_GROUND_WATER') {
    requireInput(!Object.hasOwn(heatPump, 'groundSource'), 'INVALID_DECLARATION', [`${path}.groundSource`],
      'Pipes in the ground belong to a heat pump of the kind SHARED_GROUND_WATER.');
    requireInput(!Object.hasOwn(heatPump, 'groundCooling'), 'INVALID_DECLARATION', [`${path}.groundCooling`],
      'Only a heat pump on the ground can cool the floor with the ground.');
    return;
  }
  requireInput(!reversible, 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.kind`], 'A ground-source heat pump that also cools is not calculated.');
  const { groundCooling } = heatPump;
  requireInput(groundCooling === undefined || (circuit !== undefined && !('network' in circuit)), 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.groundCooling`],
    'Only a heated floor can be cooled with the ground. Radiators are not calculated with cold water.');
  requireInput(groundCooling === undefined || circuit === undefined || 'network' in circuit || circuit.radiators === undefined, 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.groundCooling`], NOT_COOLED_BESIDE_RADIATORS);
  let field = 'groundSource';
  try {
    validateGroundSource(heatPump.groundSource);
    const tables = GROUND_TABLES[heatPump.groundSource.kind];
    field = 'heating.performance';
    prepareGroundTables(tables.heating, heatPump.heating.performance);
    field = 'ecs.performance';
    prepareGroundTables(tables.ecs, heatPump.ecs?.performance);
    if (groundCooling === undefined || circuit === undefined || 'network' in circuit) return;
    field = 'groundCooling';
    validateGroundCooling(groundCooling, heatPump.groundSource.kind,
      { lengthM: circuit.feeder?.heatedLengthM, linearUWattsPerMK: circuit.feeder?.heatedLinearUWattsPerMK });
  } catch (error) {
    if (!(error instanceof GroundSourceInputError || error instanceof GroundPerformanceInputError)) throw error;
    requireInput(false, 'INVALID_DECLARATION', [`${path}.${field}${error.field === '' ? '' : `.${error.field}`}`], error.message);
  }
}
