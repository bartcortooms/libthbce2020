/** Checks of a heat pump on extracted air in the declaration of a whole study, where it stands in the place of one on outdoor air (Annexe III §16.6). */
import { EXTRACT_AIR_TABLES, ExtractAirInputError, partLoadOfExtractAir, prepareExtractAirTables, type ExtractAirPerformance } from '../core/generation/extract-air-heat-pump.js';
import { GroundPerformanceInputError } from '../core/generation/ground-heat-pump-tables.js';
import type { SharedHeatPumpDeclaration } from '../core/generation/shared-ground-heat-pump.js';
import type { HydronicHeatingMode } from '../core/generation/heating-emitter-typology.js';
import { requireInput } from './consumer-input.js';

const LARGEST_HOME_M2 = 200;
interface Around { readonly reversible: boolean; readonly homeAreaM2: number; /** An electric heater, a gas boiler or a second heater of the tank. */ readonly hasBackup: boolean }

export function requireExtractAirPump(heatPump: SharedHeatPumpDeclaration, path: string, { reversible, homeAreaM2, hasBackup }: Around): void {
  if (heatPump.kind !== 'SHARED_EXTRACTED_AIR_WATER') {
    requireInput(!Object.hasOwn(heatPump, 'extractedAir'), 'INVALID_DECLARATION', [`${path}.extractedAir`], 'The air of the ventilation belongs to a heat pump of the kind SHARED_EXTRACTED_AIR_WATER.');
    return;
  }
  requireInput(!reversible, 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.kind`], 'The method has no cooling for a heat pump on extracted air (Annexe III §16.6).');
  requireInput(homeAreaM2 <= LARGEST_HOME_M2 || hasBackup, 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.kind`],
    'In a home above 200 m² the method allows a heat pump on extracted air only with a second heater (Annexe III p. 1448).');
  const { extractedAir, heating, ecs } = heatPump;
  requireInput(extractedAir !== null && typeof extractedAir === 'object' && typeof extractedAir.addsOutdoorAir === 'boolean', 'MISSING_INPUT', [`${path}.extractedAir`],
    'Describe the way of the extracted air to the machine, and say whether it adds outdoor air.');
  const b = extractedAir.ductAmbientReductionFactor, resistance = extractedAir.outsideDuctResistanceM2KPerW;
  requireInput(Number.isFinite(resistance) && resistance >= 0, 'INVALID_DECLARATION', [`${path}.extractedAir.outsideDuctResistanceM2KPerW`], 'Give the thermal resistance of the ducts outside the heated volume in m²·K/W, from 0 up.');
  requireInput(Number.isFinite(b) && b >= 0 && b <= 1, 'INVALID_DECLARATION', [`${path}.extractedAir.ductAmbientReductionFactor`], 'The factor b of the space around the ducts lies in [0, 1].');
  let field = '';
  try {
    field = 'heating.';
    partLoadOfExtractAir(heating);
    for (const [mode, service] of [['heating', heating], ['ecs', ecs]] as const) {
      requireInput((service.performanceOfMixture !== undefined) === extractedAir.addsOutdoorAir, 'INVALID_DECLARATION', [`${path}.${mode}.performanceOfMixture`],
        extractedAir.addsOutdoorAir ? 'A machine that adds outdoor air has a table of its own for the mixture. Choose SOURCE_DEFAULT if nothing is known.' : 'This machine adds no outdoor air. Leave out its performance for the mixture.');
      const check = (name: string, matrix: 'extract' | 'mixed', performance: ExtractAirPerformance) => {
        field = `${mode}.${name}.`;
        prepareExtractAirTables(EXTRACT_AIR_TABLES[matrix][mode], performance);
      };
      check('performance', 'extract', service.performance);
      if (service.performanceOfMixture !== undefined) check('performanceOfMixture', 'mixed', service.performanceOfMixture);
    }
  } catch (error) {
    if (!(error instanceof ExtractAirInputError || error instanceof GroundPerformanceInputError)) throw error;
    requireInput(false, 'INVALID_DECLARATION', [`${path}.${field}${error.field}`], error.message);
  }
}

/** What the check of the emitters reads of the machine. Table 379 has one class for every water circuit, so the declaration has none. */
export const emittersOf = (heating: SharedHeatPumpDeclaration['heating']): HydronicHeatingMode =>
  heating.kind === 'EXTRACTED_AIR_WATER_HEATING' ? { kind: 'AIR_OUTDOOR_WATER_HEATING', service: heating.service, groupId: heating.groupId, generationId: heating.generationId,
    compressor: { kind: 'VARIABLE', emitterTypology: 3, continuous: { status: 'SOURCE_DEFAULT' } } } : heating;
