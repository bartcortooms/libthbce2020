import type { AirWaterHeatPumpInput, CompressorControl } from './air-water-heat-pump.js';
import { resolveDhSingleHeatingEmitter, type DhSharedHpHydronicEmitterInput } from '../thermal-model/dh-heating-emission.js';
import { requireSharedHpHydronicPairing, type SharedHpGroupHydraulicCircuit } from '../thermal-model/underfloor-hydraulic-hour.js';

/** Explicitly derive typology from the installed heating emitter. */
export interface SourceHeatingEmitterTypology { readonly kind: 'SOURCE_HEATING_EMITTER_TYPOLOGY' }
type DeclaredCompressor<T> = T extends CompressorControl
  ? Omit<T, 'emitterTypology'> & { readonly emitterTypology: T['emitterTypology'] | SourceHeatingEmitterTypology } : never;
type DeclaredHeating<T> = T extends AirWaterHeatPumpInput
  ? Omit<T, 'compressor'> & { readonly compressor: DeclaredCompressor<T['compressor']> } : never;
export type HydronicHeatingHeatPumpDeclaration = DeclaredHeating<AirWaterHeatPumpInput>;
/** The part of a machine for water heating that decides its emitter class, whatever its source. */
export interface HydronicHeatingMode {
  readonly kind: 'AIR_OUTDOOR_WATER_HEATING' | 'GROUND_SOURCE_WATER_HEATING';
  readonly service: 'HEATING';
  readonly groupId: string;
  readonly generationId: string;
  readonly compressor: HydronicHeatingHeatPumpDeclaration['compressor'];
}
/** The actual installed container owns its emitter; the emitter has no separate group identity. */
export interface HeatingEmitterTypologyContext {
  readonly groupId: string;
  readonly generationId: string;
  readonly emitter: DhSharedHpHydronicEmitterInput;
  readonly hydraulic: SharedHpGroupHydraulicCircuit;
}
export interface HeatingEmitterTypologyProvenance {
  readonly kind: 'SOURCE_HEATING_EMITTER_TYPOLOGY';
  readonly groupId: string;
  readonly generationId: string;
  readonly emitterClass: 'BUILDING_INTEGRATED_STRONG' | 'LOW_INERTIA' | 'RADIATOR';
  readonly emitterTypology: 1 | 2 | 3;
  readonly dfou0Minutes: 32 | 19 | 6;
  readonly source: 'Annexe III §8.23.2; §8.23.3.6.2 Table 217';
}
export class HeatingEmitterTypologyInputError extends Error {
  constructor(readonly code: 'MISSING_INPUT' | 'INVALID_DECLARATION', readonly operand: string, message: string) {
    super(message); this.name = 'HeatingEmitterTypologyInputError';
  }
}
/** Exact own-key choice, suitable for the raw JSON declaration boundary. */
export function isSourceHeatingEmitterTypology(value: unknown): value is SourceHeatingEmitterTypology {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Reflect.ownKeys(value).length === 1 && Object.hasOwn(value, 'kind') &&
    'kind' in value && value.kind === 'SOURCE_HEATING_EMITTER_TYPOLOGY';
}
/**
 * REQ-066/096/098: resolve once before numeric product preparation.
 * ✅ Annexe III §8.23.2 A27003/J30990 identifies the actual emitter classes;
 * §8.23.3.6.2 A29520–29537/J33653–33675 Table217 supplies 32/19/6 min.
 * « Elle dépend de l'inertie de la distribution de fluide côté aval ».
 * No classification from RC mass, screed thickness or a product label.
 */
export function resolveHeatingEmitterTypology(input: HydronicHeatingHeatPumpDeclaration, context?: HeatingEmitterTypologyContext): {
  readonly product: AirWaterHeatPumpInput; readonly provenance?: HeatingEmitterTypologyProvenance };
export function resolveHeatingEmitterTypology(input: HydronicHeatingMode, context?: HeatingEmitterTypologyContext): {
  readonly product: { readonly compressor: CompressorControl }; readonly provenance?: HeatingEmitterTypologyProvenance };
export function resolveHeatingEmitterTypology(input: HydronicHeatingMode, context?: HeatingEmitterTypologyContext): {
  readonly product: HydronicHeatingMode & { readonly compressor: CompressorControl }; readonly provenance?: HeatingEmitterTypologyProvenance } {
  const value = input?.compressor?.emitterTypology;
  if (typeof value === 'number' && context === undefined)
    return { product: { ...input, compressor: { ...input.compressor, emitterTypology: value } } };
  if (typeof value !== 'number' && !isSourceHeatingEmitterTypology(value)) {
    throw new HeatingEmitterTypologyInputError(value === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      'compressor.emitterTypology', 'Heating emitter typology requires an entered numeric code or exact SOURCE_HEATING_EMITTER_TYPOLOGY choice.');
  }
  if (!context) throw new HeatingEmitterTypologyInputError('MISSING_INPUT', 'emitter',
    'The source typology choice requires the actual installed heating emitter and circuit context.');
  if (!['AIR_OUTDOOR_WATER_HEATING', 'GROUND_SOURCE_WATER_HEATING'].includes(input.kind) || input.service !== 'HEATING' ||
      typeof context.groupId !== 'string' || !context.groupId.trim() ||
      typeof context.generationId !== 'string' || !context.generationId.trim() ||
      input.groupId !== context.groupId || input.generationId !== context.generationId ||
      context.hydraulic?.groupId !== context.groupId || context.hydraulic.generationId !== context.generationId) {
    throw new HeatingEmitterTypologyInputError('INVALID_DECLARATION', 'compressor.emitterTypology',
      'Heating typology requires the actual matching heating product, group and circuit generation owners.');
  }
  const circuit = context.hydraulic;
  if (!circuit || typeof circuit.groupCircuitId !== 'string' || !circuit.groupCircuitId.trim() ||
      typeof circuit.intergroupId !== 'string' || !circuit.intergroupId.trim() ||
      new Set([circuit.groupCircuitId, circuit.intergroupId, circuit.generationId]).size !== 3 ||
      circuit.groupType !== 1 || circuit.intergroupType !== 1 || circuit.function !== 'HEATING' ||
      ('network' in circuit && circuit.network?.kind !== 'WHOLE_RADIATOR_NETWORK')) {
    throw new HeatingEmitterTypologyInputError('INVALID_DECLARATION', 'hydraulic',
      'Heating typology requires actual distinct heating circuit/intergroup identities and its matching hydronic loss geometry.');
  }
  const emitter = context.emitter;
  if (!emitter || (emitter.kind !== 'SINGLE_HYDRONIC_RADIATOR' && emitter.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR')) {
    throw new HeatingEmitterTypologyInputError(emitter === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      'emitter', 'Heating typology requires an actual supported hydronic emitter.');
  }
  if (emitter.kind === 'SINGLE_HYDRONIC_UNDERFLOOR' &&
      emitter.floorInertia !== 'BUILDING_INTEGRATED_STRONG' && emitter.floorInertia !== 'LOW_INERTIA') {
    throw new HeatingEmitterTypologyInputError(emitter.floorInertia === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      'emitter.floorInertia', 'Declare the actual floor integration/inertia class before electing its source typology.');
  }
  let typology: 1 | 2 | 3;
  try { resolveDhSingleHeatingEmitter(emitter); typology = requireSharedHpHydronicPairing(emitter, context.hydraulic); }
  catch (error) { throw new HeatingEmitterTypologyInputError('INVALID_DECLARATION', 'emitter',
    error instanceof Error ? error.message : String(error)); }
  if (typeof value === 'number') {
    if (value !== typology) throw new HeatingEmitterTypologyInputError('INVALID_DECLARATION', 'compressor.emitterTypology',
      `Entered Table217 typology must match the actual installed hydronic emitter: expected ${typology}, received ${value}.`);
    return { product: { ...input, compressor: { ...input.compressor, emitterTypology: value } } };
  }
  const product = { ...input, compressor: { ...input.compressor, emitterTypology: typology } };
  return { product, provenance: Object.freeze({ kind: 'SOURCE_HEATING_EMITTER_TYPOLOGY',
    groupId: context.groupId, generationId: context.generationId,
    emitterClass: emitter.kind === 'SINGLE_HYDRONIC_RADIATOR' ? 'RADIATOR' : emitter.floorInertia,
    emitterTypology: typology, dfou0Minutes: typology === 1 ? 32 : typology === 2 ? 19 : 6,
    source: 'Annexe III §8.23.2; §8.23.3.6.2 Table 217' }) };
}
