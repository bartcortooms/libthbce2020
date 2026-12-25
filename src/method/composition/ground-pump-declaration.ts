/** Checks of a ground-source machine in the declaration of a whole study, where it stands in the place of one on outdoor air. */
import { GROUND_TABLES, GroundPerformanceInputError, prepareGroundTables } from '../core/generation/ground-heat-pump-tables.js';
import { GroundSourceInputError, validateGroundSource } from '../core/generation/ground-source.js';
import type { SharedHeatPumpDeclaration } from '../core/generation/shared-ground-heat-pump.js';
import { requireInput } from './consumer-input.js';

export function requireGroundPump(heatPump: SharedHeatPumpDeclaration, path: string, reversible: boolean): void {
  if (heatPump.kind !== 'SHARED_GROUND_WATER') {
    requireInput(!Object.hasOwn(heatPump, 'groundSource'), 'INVALID_DECLARATION', [`${path}.groundSource`],
      'Pipes in the ground belong to a heat pump of the kind SHARED_GROUND_WATER.');
    return;
  }
  requireInput(!reversible, 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.kind`], 'A ground-source heat pump that also cools is not calculated.');
  let field = 'groundSource';
  try {
    validateGroundSource(heatPump.groundSource);
    const tables = GROUND_TABLES[heatPump.groundSource.kind];
    field = 'heating.performance';
    prepareGroundTables(tables.heating, heatPump.heating.performance);
    field = 'ecs.performance';
    prepareGroundTables(tables.ecs, heatPump.ecs?.performance);
  } catch (error) {
    if (!(error instanceof GroundSourceInputError || error instanceof GroundPerformanceInputError)) throw error;
    requireInput(false, 'INVALID_DECLARATION', [`${path}.${field}${error.field === '' ? '' : `.${error.field}`}`], error.message);
  }
}
