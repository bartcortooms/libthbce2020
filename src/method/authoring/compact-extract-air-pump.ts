/**
 * A house with a heat pump on its extracted air, for heating and hot water (Annexe III §16.6). The heating circuit, the tank and the backups are
 * those of the house with a heat pump on outdoor air, so this file has only the machine and its air.
 */
import type { AirOfExtractHeatPump, ExtractAirHeatingMode, ExtractAirHotWaterMode } from '../core/generation/extract-air-heat-pump.js';
import type { SharedAirWaterHeatPumpDeclaration } from '../core/generation/shared-air-water-heat-pump.js';
import type { SharedHeatPumpDeclaration } from '../core/generation/shared-ground-heat-pump.js';
import { requireExtractAirPump } from '../composition/extract-air-pump-declaration.js';
import { ConsumerInputError } from '../composition/consumer-input.js';
import { isRecord, named, type NeedWithExpertReason } from './compact-input.js';
import { productRecord } from './compact-pump.js';

export interface CompactExtractAirHeatPump {
  readonly heating: ExtractAirHeatingMode;
  readonly ecs: ExtractAirHotWaterMode;
  /** The way of the air of the ventilation to the machine. Its flow and its fan are those of `ventilation`. */
  readonly extractedAir: AirOfExtractHeatPump & { readonly source: string };
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
type Owner = Pick<SharedAirWaterHeatPumpDeclaration, 'groupId' | 'generationId' | 'generatorId'>;

/** @internal */
export const isExtractAirPump = (hp: unknown): hp is CompactExtractAirHeatPump => isRecord(hp) && Object.hasOwn(hp, 'extractedAir');

/** @internal Give the machine its names in the study. */
export function extractAirPumpDeclaration({ heating, ecs, extractedAir: { source: _source, ...extractedAir } }: CompactExtractAirHeatPump, owner: Owner): SharedHeatPumpDeclaration {
  void _source;
  return { kind: 'SHARED_EXTRACTED_AIR_WATER', ...owner, heating: { ...heating, ...owner, service: 'HEATING' }, ecs, extractedAir };
}

/** @internal Check the machine and its air. Returns false for any other heat pump. The area of the house and its backup are checked with the whole study. */
export function validateExtractAirPump(value: unknown, need: NeedWithExpertReason): boolean {
  if (!isExtractAirPump(value)) return false;
  const path = 'installation.hp', closed = productRecord(need), hp = closed(value, path, ['heating', 'ecs', 'extractedAir', 'source', 'basis']);
  if (hp === undefined) return true;
  need(named(hp.source), `${path}.source`, 'Attribute the declared heat pump.');
  need(hp.basis === 'ACTUAL_DECLARATION' || hp.basis === 'REFERENCE_EQUIPMENT', `${path}.basis`, 'Declare actual or reference equipment.');
  const heating = closed(hp.heating, `${path}.heating`, ['kind', 'identicalMachines', 'performance', 'idleRatio', 'compressor', 'limits'], ['performanceOfMixture']);
  const ecs = closed(hp.ecs, `${path}.ecs`, ['kind', 'service', 'performance', 'limits'], ['performanceOfMixture']);
  const air = closed(hp.extractedAir, `${path}.extractedAir`, ['addsOutdoorAir', 'outsideDuctResistanceM2KPerW', 'ductAmbientReductionFactor', 'source'], ['systemId', 'ownUnit', 'timesMeanHome']);
  if (heating === undefined || ecs === undefined || air === undefined) return true;
  need(named(air.source), `${path}.extractedAir.source`, 'Say where the ducts come from.');
  need(heating.kind === 'EXTRACTED_AIR_WATER_HEATING', `${path}.heating.kind`, 'A heat pump on extracted air has EXTRACTED_AIR_WATER_HEATING.');
  need(ecs.kind === 'EXTRACTED_AIR_WATER_ECS' && ecs.service === 'ECS', `${path}.ecs.kind`, 'A heat pump on extracted air has EXTRACTED_AIR_WATER_ECS with the service ECS.');
  for (const [mode, of] of [['heating', heating], ['ecs', ecs]] as const) {
    const { limits } = of, active = isRecord(limits) && limits.selector !== 'NONE';
    closed(limits, `${path}.${mode}.limits`, active ? ['selector', 'minimumSourceC', 'maximumWaterC'] : ['selector']);
  }
  try {
    const owner = { groupId: 'compact', generationId: 'compact', generatorId: 'compact' };
    requireExtractAirPump(extractAirPumpDeclaration(value, owner), path, { reversible: false, homeAreaM2: 0, hasBackup: false });
  } catch (error) {
    if (!(error instanceof ConsumerInputError)) throw error;
    for (const { inputPaths, message } of error.reasons) need(false, inputPaths[0]!, message);
  }
  return true;
}

/** @internal What the report says of the machine and of what is left out. */
export const extractAirPumpAssumptions = ({ extractedAir }: CompactExtractAirHeatPump, systemPath: string): readonly (readonly [string, string, string])[] => [
  [`${systemPath}.heatPump.extractedAir`, extractedAir.source, 'Insulation of the ducts outside the heated volume and the space around them, as declared.'],
  [`${systemPath}.heatPump`, 'docs/extract-heat-pump.md', 'The method has no lowest temperature for the air behind this machine, so its heat is not limited by the airflow (AMB-375).']
];
