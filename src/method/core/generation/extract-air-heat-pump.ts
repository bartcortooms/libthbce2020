/**
 * One heat pump in a home that takes its heat from the air of the ventilation, for the rooms and the hot water (Annexe III §§16.6 and 16.7).
 *
 * It has tables of performance and a source of its own, and other rules for what is entered. The hour is that of any machine for two services:
 * Eqs. 2583 to 2603 repeat §8.23. A machine that adds outdoor air has two tables for each service, and the outdoor temperature of the hour chooses.
 */
import type { Celsius, Watts } from '../../utils/units.js';
import type { ExtractedAirHour, ExtractedAirSource } from '../ventilation/extracted-air.js';
import { assembleHydronicHeatPump, type AirWaterHeatPumpProduct, type HeatingOperatingLimits } from './air-water-heat-pump.js';
import { GroundPerformanceInputError, HEATING_WATER, HOT_WATER, prepareGroundTables, table, type GroundHeatPumpPerformance, type GroundTable, type GroundTables } from './ground-heat-pump-tables.js';
import type { MeasuredPerformanceStatus } from './heating-thermodynamic-matrix.js';
import { assembleSharedHeatPump, type PreparedSharedAirWaterHeatPump } from './shared-air-water-heat-pump.js';
import type { EcsOperatingLimits } from './air-water-ecs-matrix.js';

/** Performance of one service with one sort of air. */
export type ExtractAirPerformance =
  /** Nothing is known. The method has a COP and a power for it. */
  | { readonly kind: 'SOURCE_DEFAULT' }
  /** The maker states a COP without a test: 0.8 of it counts, up to the largest value of the method. */
  | { readonly kind: 'DECLARED_COP'; readonly declaredCopPivot: number; readonly absorbedPowerPivotW: number }
  /**
   * Tested values, at 20 °C for extracted air alone and at 15 °C for the mixture. The first is at 32.5 °C of water for heating and at 45 °C for hot
   * water. More follow in the order of the method. The temperatures are written from cold to warm.
   */
  | { readonly kind: 'MEASURED'; readonly waterTemperaturesC: readonly number[]; readonly cop: readonly number[]; readonly absorbedPowerW: readonly number[];
    readonly performanceStatus: readonly MeasuredPerformanceStatus[] };

/** `Lim_θ` (p. 1450): below this temperature of the air at the machine, above this one of the water, one of the two or both. */
export type ExtractAirLimits =
  | { readonly selector: 'NONE' }
  | { readonly selector: 'EITHER' | 'BOTH'; readonly minimumSourceC: number; readonly maximumWaterC: number };

interface Service {
  /** With extracted air alone. */
  readonly performance: ExtractAirPerformance;
  /** With extracted and outdoor air. Only for a machine that adds outdoor air. */
  readonly performanceOfMixture?: ExtractAirPerformance;
  readonly limits: ExtractAirLimits;
}
type Proof = 'CERTIFIED' | 'JUSTIFIED' | 'DECLARED';
export interface ExtractAirHeatingMode extends Service {
  readonly kind: 'EXTRACTED_AIR_WATER_HEATING';
  readonly identicalMachines: number;
  /** Power at rest, as a share of the power absorbed at the reference point of the heating. */
  readonly idleRatio: { readonly status: Proof; readonly ratio: number } | { readonly status: 'SOURCE_DEFAULT' };
  /** Always of variable speed (p. 1467). The emitters have no part in it: every water circuit has the same class (Table 379). */
  readonly compressor: { readonly kind: 'VARIABLE';
    readonly continuous: { readonly status: Proof; readonly minimumLoadingRatio: number; readonly copRatioAtMinimum: number } | { readonly status: 'SOURCE_DEFAULT' } };
}
export interface ExtractAirHotWaterMode extends Service {
  readonly kind: 'EXTRACTED_AIR_WATER_ECS';
  readonly service: 'ECS';
}
/** The way of the air from the rooms to the machine. The machine has no lowest temperature of its own for it (AMB-375). */
export type AirOfExtractHeatPump = Omit<ExtractedAirSource, 'lowestOutletC'> & {
  /** Whether the machine adds outdoor air when it is between -5 and 10 °C outside. */
  readonly addsOutdoorAir: boolean;
};
export interface SharedExtractAirHeatPumpDeclaration {
  readonly kind: 'SHARED_EXTRACTED_AIR_WATER';
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly heating: ExtractAirHeatingMode & { readonly generatorId: string; readonly generationId: string; readonly groupId: string; readonly service: 'HEATING' };
  readonly ecs: ExtractAirHotWaterMode;
  readonly extractedAir: AirOfExtractHeatPump;
}

/** ✅ Tables 364, 370, 372 and 378 (pp. 1458 to 1467). Only the column of the pivot is entered (AMB-374). */
const EXTRACTED_AIR = { upstreamC: [5, 10, 15, 20, 25, 30], columnOrder: [20], pivotColumn: 3,
  copUpstream: [0.8, 0.84, 0.86, 1, 1, 1], powerUpstream: [0.67, 0.78, 0.89, 1, 1.11, 1.22] };
/** ✅ Tables 363, 367, 371 and 375. */
const MIXTURE = { upstreamC: [0, 5, 10, 15, 20, 25, 30], columnOrder: [15], pivotColumn: 3,
  copUpstream: [0.9, 0.93, 0.97, 1, 1.03, 1.06, 1.09], powerUpstream: [0.3, 0.53, 0.77, 1, 1.22, 1.44, 1.66] };
type Air = typeof EXTRACTED_AIR;
/** The tables for heating end at 25 °C. */
const forHeating = ({ upstreamC, copUpstream, powerUpstream, ...columns }: Air): Air =>
  ({ ...columns, upstreamC: upstreamC.slice(0, -1), copUpstream: copUpstream.slice(0, -1), powerUpstream: powerUpstream.slice(0, -1) });

interface ExtractAirTable { readonly spec: GroundTable; /** `Pabs_pivot` when nothing is known, W. */ readonly defaultPowerW: number }
export type ExtractAirMatrix = 'extract' | 'mixed';
export const EXTRACT_AIR_TABLES: Readonly<Record<ExtractAirMatrix, { readonly heating: ExtractAirTable; readonly ecs: ExtractAirTable }>> = Object.freeze({
  extract: {
    heating: { spec: table('Extracted-air heat pump, heating', 'Table 364', 'Table 369', 3.1, HEATING_WATER, forHeating(EXTRACTED_AIR)), defaultPowerW: 900 },
    ecs: { spec: table('Extracted-air heat pump, hot water', 'Table 372', 'Table 377', 2.64, HOT_WATER, EXTRACTED_AIR), defaultPowerW: 730 }
  },
  mixed: {
    heating: { spec: table('Heat pump on extracted and outdoor air, heating', 'Table 363', 'Table 366', 2.8, HEATING_WATER, forHeating(MIXTURE)), defaultPowerW: 1300 },
    ecs: { spec: table('Heat pump on extracted and outdoor air, hot water', 'Table 371', 'Table 374', 2.46, HOT_WATER, MIXTURE), defaultPowerW: 600 }
  }
});

/** The same values as a table with one column, or with the default power of the method. */
function asEntered({ spec, defaultPowerW }: ExtractAirTable, performance: ExtractAirPerformance): GroundHeatPumpPerformance {
  if (performance?.kind === 'SOURCE_DEFAULT') return { ...performance, kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: defaultPowerW };
  if (performance?.kind !== 'MEASURED') return performance;
  if (Object.hasOwn(performance, 'sourceTemperaturesC')) throw new GroundPerformanceInputError('sourceTemperaturesC', 'unknown field. The temperature of the air is that of the reference point.');
  const { cop, absorbedPowerW, performanceStatus, ...rest } = performance;
  const column = <T>(field: string, values: readonly T[]) => {
    if (!Array.isArray(values)) throw new GroundPerformanceInputError(field, 'enter one value for each temperature of the water.');
    return values.map((value: T) => [value]);
  };
  return { ...rest, sourceTemperaturesC: spec.columnOrder, cop: column('cop', cop), absorbedPowerW: column('absorbedPowerW', absorbedPowerW), performanceStatus: column('performanceStatus', performanceStatus) };
}

/** ✅ §§16.6.4.3 and 16.6.4.5: the whole table of one service from what was entered. Refuses with the address of the field. */
export function prepareExtractAirTables(of: ExtractAirTable, performance: ExtractAirPerformance): GroundTables {
  if (performance === null || typeof performance !== 'object' || !['SOURCE_DEFAULT', 'DECLARED_COP', 'MEASURED'].includes(performance.kind)) {
    throw new GroundPerformanceInputError('kind', 'choose SOURCE_DEFAULT, DECLARED_COP or MEASURED.');
  }
  return prepareGroundTables(of.spec, asEntered(of, performance));
}

/** 🔧 AMB-377: a share at rest with less proof counts for more. The page prints 0.9 and 0.8. */
const IDLE_FACTOR = { CERTIFIED: 1, JUSTIFIED: 1.1, DECLARED: 1.2 } as const;
const proven = (status: unknown): status is Proof => typeof status === 'string' && Object.hasOwn(IDLE_FACTOR, status);
const within = (value: unknown, most: number): value is number => typeof value === 'number' && value > 0 && value <= most;

export class ExtractAirInputError extends Error {
  constructor(readonly field: string, message: string) { super(`${field}: ${message}`); this.name = 'ExtractAirInputError'; }
}
function requireField(ok: boolean, field: string, message: string): asserts ok { if (!ok) throw new ExtractAirInputError(field, message); }

/** ✅ Pp. 1470 and 1471. What counts of the values for part load. 🔧 AMB-376: 0.05 more and 0.9 times, whatever the proof. Table 379: 6 minutes for a water circuit. */
export function partLoadOfExtractAir({ idleRatio, compressor }: Pick<ExtractAirHeatingMode, 'idleRatio' | 'compressor'>): Pick<AirWaterHeatPumpProduct, 'idleRatio' | 'compressor'> {
  requireField(idleRatio?.status === 'SOURCE_DEFAULT' || (proven(idleRatio?.status) && typeof idleRatio.ratio === 'number' && idleRatio.ratio >= 0 && idleRatio.ratio <= 1), 'idleRatio',
    'choose SOURCE_DEFAULT, or CERTIFIED, JUSTIFIED or DECLARED with a ratio from 0 to 1.');
  const point = compressor?.continuous;
  requireField(compressor?.kind === 'VARIABLE' && point !== undefined, 'compressor', 'this machine has a compressor of variable speed. Give its lowest continuous load, or SOURCE_DEFAULT.');
  requireField(point.status === 'SOURCE_DEFAULT' || (proven(point.status) && within(point.minimumLoadingRatio, 0.95) && within(point.copRatioAtMinimum, 2)), 'compressor.continuous',
    'choose SOURCE_DEFAULT, or CERTIFIED, JUSTIFIED or DECLARED with a lowest load up to 0.95 and a COP ratio up to 2.');
  return {
    idleRatio: idleRatio.status === 'SOURCE_DEFAULT' ? idleRatio : { status: 'CERTIFIED', ratio: IDLE_FACTOR[idleRatio.status] * idleRatio.ratio },
    compressor: { kind: 'VARIABLE', emitterTypology: 3, continuous: point.status === 'SOURCE_DEFAULT' ? point
      : { status: 'CERTIFIED', minimumLoadingRatio: point.minimumLoadingRatio + 0.05, copRatioAtMinimum: 0.9 * point.copRatioAtMinimum } }
  };
}

const TOTAL_M3_PER_HOUR = 350, MIXES_FROM_C = -5, MIXES_TO_C = 10;
/** The air of the ventilation in one hour, with the density of the rooms at the end of the hour before (Eq. 132). */
export interface AirAtExtractHeatPump extends ExtractedAirHour { readonly roomDensityKgPerM3: number }
export interface ExtractedAirSourceHour {
  /** The air of the ventilation behind its fan. */
  readonly extractedC: number;
  /** The air at the machine (`θamont`), with which the tables are read. */
  readonly sourceC: number;
  /** The part of outdoor air in it, 0 to 1. */
  readonly outdoorShare: number;
}
/** The air of the hour, and the table which holds. */
export interface SourceOfExtractHeatPump extends ExtractedAirSourceHour { readonly sourceC: Celsius; readonly matrix: ExtractAirMatrix }

/** ✅ §16.7.3.3.1, Eqs. 2608 and 2609 with the formulas on p. 1479. 🔧 AMB-378: both limits belong to the mixture, and no outdoor air is added to more than 350 m³/h. */
export function sourceOfExtractHeatPump(addsOutdoorAir: boolean, { temperatureC, massFlowKgPerS, roomDensityKgPerM3 }: AirAtExtractHeatPump, outdoorC: number): SourceOfExtractHeatPump {
  if (![temperatureC, massFlowKgPerS, roomDensityKgPerM3, outdoorC].every(Number.isFinite) || massFlowKgPerS < 0 || roomDensityKgPerM3 <= 0) throw new Error('A heat pump on extracted air needs a temperature, a flow and a density.');
  if (!addsOutdoorAir || outdoorC < MIXES_FROM_C || outdoorC > MIXES_TO_C) return { sourceC: temperatureC as Celsius, matrix: 'extract', extractedC: temperatureC, outdoorShare: 0 };
  const outdoor = Math.max(0, TOTAL_M3_PER_HOUR / 3600 * roomDensityKgPerM3 - massFlowKgPerS), outdoorShare = outdoor / (outdoor + massFlowKgPerS);
  return { sourceC: (temperatureC + outdoorShare * (outdoorC - temperatureC)) as Celsius, matrix: 'mixed', extractedC: temperatureC, outdoorShare };
}

export interface PreparedExtractAirHeatPump {
  readonly machine: PreparedSharedAirWaterHeatPump;
  /** The same machine with the tables for the mixture, when it adds outdoor air. */
  readonly mixture?: PreparedSharedAirWaterHeatPump;
}
/** The limits of both services, in the form that the calculation of the hour takes. */
export interface LimitsOfHour { readonly heating: HeatingOperatingLimits; readonly ecs: EcsOperatingLimits }

/** One machine with the tables of one sort of air. */
function withTables(product: SharedExtractAirHeatPumpDeclaration, matrix: ExtractAirMatrix, limits: LimitsOfHour): PreparedSharedAirWaterHeatPump {
  const { heating, ecs, kind, generatorId, generationId, groupId } = product, tables = EXTRACT_AIR_TABLES[matrix], mixes = matrix === 'mixed';
  const of = (service: Service): ExtractAirPerformance => mixes ? service.performanceOfMixture! : service.performance;
  const kindOf = ({ kind: entered }: ExtractAirPerformance) => entered === 'MEASURED' ? 'FULL_MEASURED' as const : entered === 'SOURCE_DEFAULT' ? 'SOURCE_DEFAULT_COP' as const : entered;
  const mode = assembleHydronicHeatPump({ kind: heating.kind, generatorId, generationId, groupId, service: heating.service, identicalMachines: heating.identicalMachines, ...partLoadOfExtractAir(heating), limits: limits.heating },
    tables.heating.spec, () => ({ ...prepareExtractAirTables(tables.heating, of(heating)), inputPerformanceKind: kindOf(of(heating)) }));
  const { cop, usefulCop, absorbedPowerW, cellProvenance } = prepareExtractAirTables(tables.ecs, of(ecs));
  return assembleSharedHeatPump({ kind, generatorId, generationId, groupId, ecs: { kind: ecs.kind, service: ecs.service } }, mode, tables.ecs.spec.upstreamC,
    { cop, usefulEcsCop: usefulCop, absorbedPowerW, cellProvenance, inputPerformanceKind: kindOf(of(ecs)), limits: limits.ecs });
}

/** 🔧 AMB-377: the power at rest is one number. For a machine that adds outdoor air it refers to the table for the mixture, which holds for most of the heating season. */
const atRest = (machine: PreparedSharedAirWaterHeatPump, idlePowerPerMachine: Watts): PreparedSharedAirWaterHeatPump =>
  Object.freeze({ ...machine, heating: Object.freeze({ ...machine.heating, idlePowerPerMachine }) });

/** Prepare the machine once for a year. */
export function prepareExtractAirMachine(product: SharedExtractAirHeatPumpDeclaration, limits: LimitsOfHour): PreparedExtractAirHeatPump {
  const { heating, ecs, extractedAir, generatorId, generationId, groupId } = product;
  if (heating?.kind !== 'EXTRACTED_AIR_WATER_HEATING' || heating.service !== 'HEATING' || ecs?.kind !== 'EXTRACTED_AIR_WATER_ECS' || ecs.service !== 'ECS') {
    throw new Error('A heat pump on extracted air needs a heating mode and a hot-water mode that both draw on that air.');
  }
  if (heating.generatorId !== generatorId || heating.generationId !== generationId || heating.groupId !== groupId) throw new Error('The heating mode of a heat pump on extracted air must belong to the same machine.');
  requireField(typeof extractedAir?.addsOutdoorAir === 'boolean', 'extractedAir.addsOutdoorAir', 'say whether the machine adds outdoor air.');
  for (const [name, mode] of [['heating', heating], ['ecs', ecs]] as const) {
    requireField((mode.performanceOfMixture !== undefined) === extractedAir.addsOutdoorAir, `${name}.performanceOfMixture`,
      extractedAir.addsOutdoorAir ? 'a machine that adds outdoor air has a table of its own for the mixture. Choose SOURCE_DEFAULT if nothing is known.' : 'this machine adds no outdoor air. Leave it out.');
  }
  const machine = withTables(product, 'extract', limits);
  if (!extractedAir.addsOutdoorAir) return { machine };
  const mixture = withTables(product, 'mixed', limits);
  return { machine: atRest(machine, mixture.heating.idlePowerPerMachine), mixture };
}
