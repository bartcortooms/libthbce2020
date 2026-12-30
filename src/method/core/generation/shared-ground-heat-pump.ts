/**
 * One heat pump that takes its heat from the ground and serves heating and hot water.
 *
 * After its tables of performance, a machine on the ground is calculated like one on outdoor air: part load, switching on
 * and off, power at rest, limits and the hour shared by two services are the same text (Annexe III §§8.23.3.6 and 8.23.3.7).
 * So this file only reads the declaration, completes the tables and hands them to that calculation. There, the
 * temperature with which a table is read is called that of the outdoor air. For this machine it is `θamont` of its
 * source, and its lowest limit is one on that source.
 */
import type { Celsius } from '../../utils/units.js';
import { assembleHydronicHeatPump, type AirWaterHeatPumpProduct, type HeatingOperatingLimits, type SmallHeatPumpInFrost } from './air-water-heat-pump.js';
import { resolveHeatingEmitterTypology, type HeatingEmitterTypologyContext, type HeatingEmitterTypologyProvenance,
  type HydronicHeatingHeatPumpDeclaration } from './heating-emitter-typology.js';
import { assembleSharedHeatPump, prepareSharedAirWaterHeatPump, resolveSharedHeatingEmitterTypology,
  type PreparedSharedAirWaterHeatPump, type SharedAirWaterHeatPumpDeclaration } from './shared-air-water-heat-pump.js';
import { GROUND_TABLES, prepareGroundTables, type GroundHeatPumpPerformance } from './ground-heat-pump-tables.js';
import { GROUND_WATER_WARMING_K, initialGroundCooling, validateGroundCooling, type GroundCoolingDeclaration } from './ground-cooling.js';
import { prepareExtractAirMachine, type AirOfExtractHeatPump, type SharedExtractAirHeatPumpDeclaration } from './extract-air-heat-pump.js';
import { prepareGroundSource, type GroundSource, type GroundSourceDeclaration } from './ground-source.js';

/** Table 216 and the rest of the compressor are those of any machine that heats water. */
type Compressor = HydronicHeatingHeatPumpDeclaration['compressor'];

/** `Lim_Theta` (p. 814): below this source temperature, above this water temperature, one of the two or both. */
export type GroundHeatPumpLimits =
  | { readonly selector: 'NONE' }
  | { readonly selector: 'EITHER' | 'BOTH'; readonly minimumSourceC: number; readonly maximumWaterC: number };

export interface GroundHeatingMode {
  readonly kind: 'GROUND_SOURCE_WATER_HEATING';
  readonly identicalMachines: number;
  readonly performance: GroundHeatPumpPerformance;
  readonly idleRatio: AirWaterHeatPumpProduct['idleRatio'];
  readonly compressor: Compressor;
  readonly limits: GroundHeatPumpLimits;
}
export interface GroundHotWaterMode {
  readonly kind: 'GROUND_SOURCE_WATER_ECS';
  readonly service: 'ECS';
  readonly performance: GroundHeatPumpPerformance;
  readonly limits: GroundHeatPumpLimits;
}

export interface SharedGroundHeatPumpDeclaration {
  readonly kind: 'SHARED_GROUND_WATER';
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly heating: GroundHeatingMode & { readonly generatorId: string; readonly generationId: string; readonly groupId: string; readonly service: 'HEATING' };
  readonly ecs: GroundHotWaterMode;
  readonly groundSource: GroundSourceDeclaration;
  /** The same water cools the heated floor in summer, without the compressor. */
  readonly groundCooling?: GroundCoolingDeclaration;
}
export type SharedHeatPumpDeclaration = SharedAirWaterHeatPumpDeclaration | SharedGroundHeatPumpDeclaration | SharedExtractAirHeatPumpDeclaration;

export interface PreparedSharedHeatPump {
  readonly machine: PreparedSharedAirWaterHeatPump;
  /** Absent for a machine on outdoor air. */
  readonly ground?: GroundSource;
  readonly cooling?: GroundCoolingDeclaration;
  /** Only for a machine on extracted air. */
  readonly extractedAir?: AirOfExtractHeatPump;
  /** The same machine with its tables for extracted and outdoor air together. */
  readonly mixture?: PreparedSharedAirWaterHeatPump;
  readonly typology?: HeatingEmitterTypologyProvenance;
}

/** @internal */
export function hotWaterLimits(limits: GroundHeatPumpLimits) {
  return limits.selector === 'NONE' ? { selector: 'NONE' as const } : { selector: limits.selector,
    minimumOutdoorAirC: limits.minimumSourceC as Celsius, maximumDownstreamWaterC: limits.maximumWaterC as Celsius };
}
/** @internal */
export function heatingLimits(limits: GroundHeatPumpLimits): HeatingOperatingLimits {
  return limits.selector === 'NONE' ? { selector: 'NONE' } : { selector: limits.selector,
    minimumOutdoorAirC: limits.minimumSourceC as Celsius, maximumDepartureWaterC: limits.maximumWaterC as Celsius };
}
/** @internal */
export function requireLimits(limits: GroundHeatPumpLimits, mode: string, machine = 'Ground-source'): void {
  const ok = limits !== null && typeof limits === 'object' && (limits.selector === 'NONE' ||
    (['EITHER', 'BOTH'].includes(limits.selector) && [limits.minimumSourceC, limits.maximumWaterC]
      .every(value => Number.isFinite(value) && value >= -50 && value <= 100)));
  if (!ok) throw new Error(`${machine} heat pump ${mode}.limits: choose NONE, or EITHER or BOTH with minimumSourceC and maximumWaterC in °C.`);
}

/** The class of the emitter is that of the installed one, as for a machine on air (§8.23.3.6.2, Table 216). */
export function resolveSharedHeatPump(input: SharedHeatPumpDeclaration, context?: HeatingEmitterTypologyContext): {
  readonly product: SharedHeatPumpDeclaration; readonly provenance?: HeatingEmitterTypologyProvenance } {
  if (input?.kind === 'SHARED_EXTRACTED_AIR_WATER') return { product: input };
  if (input?.kind !== 'SHARED_GROUND_WATER') return resolveSharedHeatingEmitterTypology(input, context);
  const { product: { compressor }, provenance } = resolveHeatingEmitterTypology(input.heating, context);
  return { product: { ...input, heating: { ...input.heating, compressor } }, ...(provenance === undefined ? {} : { provenance }) };
}

function prepareGroundMachine(product: SharedGroundHeatPumpDeclaration, compressor: AirWaterHeatPumpProduct['compressor']): PreparedSharedAirWaterHeatPump {
  const { heating, ecs, groundSource, kind, generatorId, generationId, groupId } = product;
  if (heating.kind !== 'GROUND_SOURCE_WATER_HEATING' || heating.service !== 'HEATING' || ecs?.kind !== 'GROUND_SOURCE_WATER_ECS' || ecs.service !== 'ECS') {
    throw new Error('A ground-source heat pump needs a heating mode and a hot-water mode that both draw on the ground.');
  }
  if (heating.generatorId !== generatorId || heating.generationId !== generationId || heating.groupId !== groupId) {
    throw new Error('The heating mode of a ground-source heat pump must belong to the same machine.');
  }
  requireLimits(heating.limits, 'heating');
  requireLimits(ecs.limits, 'ecs');
  const tables = GROUND_TABLES[groundSource.kind];
  const { performance: heatingPerformance, limits, ...parts } = heating;
  const mode = assembleHydronicHeatPump({ ...parts, compressor, limits: heatingLimits(limits) }, tables.heating,
    () => ({ ...prepareGroundTables(tables.heating, heatingPerformance), inputPerformanceKind: kindOf(heatingPerformance) }));
  const hotWater = prepareGroundTables(tables.ecs, ecs.performance);
  return assembleSharedHeatPump({ kind, generatorId, generationId, groupId, ecs: { kind: ecs.kind, service: ecs.service } }, mode, tables.ecs.upstreamC, {
    cop: hotWater.cop, usefulEcsCop: hotWater.usefulCop, absorbedPowerW: hotWater.absorbedPowerW, cellProvenance: hotWater.cellProvenance,
    inputPerformanceKind: kindOf(ecs.performance), limits: hotWaterLimits(ecs.limits)
  });
}
const kindOf = ({ kind }: GroundHeatPumpPerformance) => kind === 'MEASURED' ? 'FULL_MEASURED' : kind;

/** 🔧 AMB-139: the source takes the difference of the exchanger, so that the exchanger gets water as warm as it leaves the ground. */
function withCooling(source: GroundSourceDeclaration, cooling: GroundCoolingDeclaration): GroundSource {
  const ground = prepareGroundSource(source, GROUND_WATER_WARMING_K);
  return Object.freeze({ ...ground, initialState: Object.freeze({ ...ground.initialState, cooling: initialGroundCooling(cooling) }) });
}

function prepareOnExtractedAir(input: SharedExtractAirHeatPumpDeclaration): PreparedSharedHeatPump {
  requireLimits(input.heating?.limits, 'heating', 'Extracted-air');
  requireLimits(input.ecs?.limits, 'ecs', 'Extracted-air');
  const limits = { heating: heatingLimits(input.heating.limits), ecs: hotWaterLimits(input.ecs.limits) };
  return { ...prepareExtractAirMachine(input, limits), extractedAir: input.extractedAir };
}

/** Prepare the machine once, and its source when that is the ground. */
export function prepareSharedHeatPump(input: SharedHeatPumpDeclaration, context?: HeatingEmitterTypologyContext, hypothesis?: SmallHeatPumpInFrost): PreparedSharedHeatPump {
  if (input?.kind === 'SHARED_EXTRACTED_AIR_WATER') return prepareOnExtractedAir(input);
  if (input?.kind !== 'SHARED_GROUND_WATER') {
    const { product, provenance } = resolveSharedHeatingEmitterTypology(input, context);
    return { machine: prepareSharedAirWaterHeatPump(product, hypothesis), ...(provenance === undefined ? {} : { typology: provenance }) };
  }
  const { groundCooling } = input;
  if (groundCooling !== undefined) validateGroundCooling(groundCooling, input.groundSource?.kind);
  const ground = groundCooling === undefined ? prepareGroundSource(input.groundSource) : withCooling(input.groundSource, groundCooling);
  const { product: { compressor }, provenance } = resolveHeatingEmitterTypology(input.heating, context);
  return { machine: prepareGroundMachine(input, compressor), ground, ...(groundCooling === undefined ? {} : { cooling: groundCooling }), ...(provenance === undefined ? {} : { typology: provenance }) };
}
