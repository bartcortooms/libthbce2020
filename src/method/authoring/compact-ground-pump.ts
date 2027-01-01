/**
 * A house with a ground-source heat pump for heating and hot water. The heating circuit, the tank and the backups are those
 * of the house with a heat pump on outdoor air. Only the machine and its source differ, so this file checks those two and
 * hands the house to the same assembly.
 */
import { NO_FANS_WITH_GROUND_COOLING, validateGroundCooling, type GroundCoolingDeclaration } from '../core/generation/ground-cooling.js';
import { validateGroundSource, GroundSourceInputError, type GroundSourceDeclaration } from '../core/generation/ground-source.js';
import { GROUND_TABLES, GroundPerformanceInputError, prepareGroundTables, type GroundHeatPumpPerformance, type GroundTable } from '../core/generation/ground-heat-pump-tables.js';
import type { GroundHeatingMode, GroundHotWaterMode, SharedHeatPumpDeclaration } from '../core/generation/shared-ground-heat-pump.js';
import type { SharedAirWaterHeatPumpDeclaration } from '../core/generation/shared-air-water-heat-pump.js';
import { NOT_COOLED_BESIDE_RADIATORS } from './floor-and-radiators.js';
import { isRecord, named, type NeedWithExpertReason } from './compact-input.js';
import { extractAirPumpAssumptions, extractAirPumpDeclaration, isExtractAirPump, validateExtractAirPump, type CompactExtractAirHeatPump } from './compact-extract-air-pump.js';
import { productRecord, validateCompressorAndIdle } from './compact-pump.js';
import type { CompactAssembledInput, CompactAuthoringReason, CompactGeometry, CompactResidentialInput, CompactSharedHeatPumpInput, CompactSharedRadiatorInput,
  HpTechnical } from './compact-residential.js';

export interface CompactGroundHeatPump {
  readonly heating: GroundHeatingMode;
  readonly ecs: GroundHotWaterMode;
  /** The pipes in the ground. Separate from the machine, which only sees the temperature that comes out of them. */
  readonly groundSource: GroundSourceDeclaration;
  /** The water of the ground also cools the heated floor in summer, without the compressor. */
  readonly groundCooling?: GroundCoolingDeclaration;
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}

const RADIATORS = 'SHARED_GROUND_WATER_HP_RADIATOR_INDIRECT_TANK';
const FLOOR = 'SHARED_GROUND_WATER_HP_UNDERFLOOR_INDIRECT_TANK';
const EXTRACT_RADIATORS = 'SHARED_EXTRACTED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK';
const EXTRACT_FLOOR = 'SHARED_EXTRACTED_AIR_WATER_HP_UNDERFLOOR_INDIRECT_TANK';
const ON_RADIATORS = 'SHARED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK', ON_FLOOR = 'SHARED_AIR_WATER_HP_UNDERFLOOR_INDIRECT_TANK';
/** The same layout with a machine on outdoor air. */
const ON_AIR = { [RADIATORS]: ON_RADIATORS, [FLOOR]: ON_FLOOR, [EXTRACT_RADIATORS]: ON_RADIATORS, [EXTRACT_FLOOR]: ON_FLOOR } as const;
type Layout = keyof typeof ON_AIR;

type On<Pump, T extends { installation: object }, K extends Layout> = Omit<T, 'installation'> & {
  installation: Omit<T['installation'], 'kind' | 'hp'> & { kind: K; hp: Pump } };
type OnGround<T extends { installation: object }, K extends Layout> = On<CompactGroundHeatPump, T, K>;
/** Ground-source heat pump with radiators, an indirect hot-water tank and optional electric backups. */
export type CompactGroundRadiatorInput<G extends CompactGeometry = CompactGeometry> = OnGround<CompactSharedRadiatorInput<G>, typeof RADIATORS>;
/** The same with a heated floor. */
export type CompactGroundFloorInput<G extends CompactGeometry = CompactGeometry> = OnGround<CompactSharedHeatPumpInput<G>, typeof FLOOR>;
/** Heat pump on the air of the ventilation, with radiators or a heated floor and an indirect hot-water tank (§16.6). */
export type CompactExtractAirRadiatorInput<G extends CompactGeometry = CompactGeometry> = On<CompactExtractAirHeatPump, CompactSharedRadiatorInput<G>, typeof EXTRACT_RADIATORS>;
export type CompactExtractAirFloorInput<G extends CompactGeometry = CompactGeometry> = On<CompactExtractAirHeatPump, CompactSharedHeatPumpInput<G>, typeof EXTRACT_FLOOR>;
export type CompactGroundInput = CompactGroundRadiatorInput | CompactGroundFloorInput | CompactExtractAirRadiatorInput | CompactExtractAirFloorInput;

const isGroundPump = (hp: unknown): hp is CompactGroundHeatPump => isRecord(hp) && Object.hasOwn(hp, 'groundSource');

/** The layout under the name that the shared assembly knows. A house on air passes unchanged. */
export function layoutOfSharedPump(input: CompactResidentialInput): { readonly input: CompactAssembledInput } | { readonly reason: CompactAuthoringReason } {
  // The caller has checked that the installation is a record of its own. Its fields are not checked yet.
  const installation = Object.getOwnPropertyDescriptor(input, 'installation')!.value as object;
  const read = (name: string): unknown => Object.getOwnPropertyDescriptor(installation, name)?.value;
  const kind = read('kind'), onGround = kind === RADIATORS || kind === FLOOR, onExtract = kind === EXTRACT_RADIATORS || kind === EXTRACT_FLOOR;
  const hasGround = isGroundPump(read('hp')), hasExtract = isExtractAirPump(read('hp'));
  if (onExtract !== hasExtract) return { reason: onExtract ? { inputPath: 'installation.hp.extractedAir', code: 'MISSING_FACT', message: 'Describe the way of the extracted air to this heat pump.' }
    : { inputPath: 'installation.hp.extractedAir', code: 'CONFLICTING_DECLARATION', message: `This kind of installation has no heat pump on extracted air. Choose ${EXTRACT_RADIATORS} or ${EXTRACT_FLOOR}.` } };
  if (onGround && !hasGround) return { reason: { inputPath: 'installation.hp.groundSource', code: 'MISSING_FACT',
    message: 'Declare the pipes in the ground from which this heat pump takes its heat.' } };
  if (!onGround && hasGround) return { reason: { inputPath: 'installation.hp.groundSource', code: 'CONFLICTING_DECLARATION',
    message: `This kind of installation has no heat pump on the ground. Choose ${RADIATORS} or ${FLOOR}.` } };
  if (!onGround && !onExtract) return { input: input as CompactAssembledInput };
  const renamed = Object.create(Object.getPrototypeOf(installation) as object | null, { ...Object.getOwnPropertyDescriptors(installation),
    kind: { value: ON_AIR[kind as Layout], enumerable: true, writable: true, configurable: true } }) as object;
  return { input: Object.create(Object.getPrototypeOf(input) as object | null, { ...Object.getOwnPropertyDescriptors(input),
    installation: { value: renamed, enumerable: true, writable: true, configurable: true } }) as CompactAssembledInput };
}

function validateLimits(limits: unknown, path: string, need: NeedWithExpertReason): void {
  const active = isRecord(limits) && limits.selector !== 'NONE';
  const record = productRecord(need)(limits, path, active ? ['selector', 'minimumSourceC', 'maximumWaterC'] : ['selector']);
  if (record === undefined || !active) return;
  need(record.selector === 'EITHER' || record.selector === 'BOTH', `${path}.selector`, 'Choose NONE, EITHER or BOTH.');
  for (const field of ['minimumSourceC', 'maximumWaterC']) {
    const value = record[field];
    need(typeof value === 'number' && value >= -50 && value <= 100, `${path}.${field}`, 'Declare a temperature from -50 to 100 °C.');
  }
}

/** Turn a refusal of the calculation into one at the address of the field. */
function check(need: NeedWithExpertReason, path: string, run: () => void): void {
  try { run(); } catch (error) {
    if (!(error instanceof GroundSourceInputError || error instanceof GroundPerformanceInputError)) throw error;
    need(false, error.field === '' ? path : `${path}.${error.field}`, error.message);
  }
}

/** Check the machine and its source. The same for one on extracted air. Returns false for a heat pump on outdoor air, which has checks of its own. */
export function validateGroundPump(value: unknown, need: NeedWithExpertReason): boolean {
  if (!isGroundPump(value)) return validateExtractAirPump(value, need);
  const path = 'installation.hp', closed = productRecord(need);
  const hp = closed(value, path, ['heating', 'ecs', 'groundSource', 'source', 'basis'], ['groundCooling']);
  if (hp === undefined) return true;
  need(named(hp.source), `${path}.source`, 'Attribute the declared heat pump.');
  need(hp.basis === 'ACTUAL_DECLARATION' || hp.basis === 'REFERENCE_EQUIPMENT', `${path}.basis`, 'Declare actual or reference equipment.');
  check(need, `${path}.groundSource`, () => validateGroundSource(value.groundSource));
  const kind = isRecord(value.groundSource) ? value.groundSource.kind : undefined;
  const tables = kind !== undefined && Object.hasOwn(GROUND_TABLES, kind) ? GROUND_TABLES[kind] : undefined;
  const performance = (table: GroundTable | undefined, entered: unknown, mode: string) => {
    if (table !== undefined) check(need, `${path}.${mode}.performance`, () => { prepareGroundTables(table, entered as GroundHeatPumpPerformance); });
  };
  const heating = closed(hp.heating, `${path}.heating`, ['kind', 'identicalMachines', 'performance', 'idleRatio', 'compressor', 'limits']);
  if (heating !== undefined) {
    need(heating.kind === 'GROUND_SOURCE_WATER_HEATING', `${path}.heating.kind`, 'A heat pump on the ground has GROUND_SOURCE_WATER_HEATING.');
    performance(tables?.heating, heating.performance, 'heating');
    validateLimits(heating.limits, `${path}.heating.limits`, need);
    validateCompressorAndIdle(heating, `${path}.heating`, need);
  }
  const ecs = closed(hp.ecs, `${path}.ecs`, ['kind', 'service', 'performance', 'limits']);
  if (ecs !== undefined) {
    need(ecs.kind === 'GROUND_SOURCE_WATER_ECS' && ecs.service === 'ECS', `${path}.ecs.kind`, 'A heat pump on the ground has GROUND_SOURCE_WATER_ECS with the service ECS.');
    performance(tables?.ecs, ecs.performance, 'ecs');
    validateLimits(ecs.limits, `${path}.ecs.limits`, need);
  }
  return true;
}

/** Cooling with the ground needs a floor, and a house without air conditioning or ceiling fans (AMB-140). */
export function validateGroundCoolingOfHouse({ installation }: CompactSharedHeatPumpInput | CompactSharedRadiatorInput, fans: boolean, need: NeedWithExpertReason): void {
  const hp: unknown = installation?.hp;
  if (!isGroundPump(hp) || hp.groundCooling === undefined) return;
  const path = 'installation.hp.groundCooling', circuit: unknown = installation.hydraulic, feeder = isRecord(circuit) ? circuit.feeder : undefined;
  need('floorEmitter' in installation, path, 'Only a heated floor can be cooled with the ground. Radiators are not calculated with cold water.');
  need(!isRecord(circuit) || circuit.radiators === undefined, path, NOT_COOLED_BESIDE_RADIATORS);
  need(installation.cooling === undefined, path, 'The method cools with the ground alone in a house without air conditioning (Annexe III §8.31). Leave out one of the two.');
  need(!fans, path, NO_FANS_WITH_GROUND_COOLING);
  const pipes = isRecord(feeder) && typeof feeder.heatedLengthM === 'number' && typeof feeder.heatedLinearUWattsPerMK === 'number'
    ? { lengthM: feeder.heatedLengthM, linearUWattsPerMK: feeder.heatedLinearUWattsPerMK } : undefined;
  check(need, path, () => validateGroundCooling(hp.groundCooling!, isRecord(hp.groundSource) ? hp.groundSource.kind : undefined, pipes));
}

/** Give the machine its names in the study. */
export function sharedPumpDeclaration(hp: HpTechnical | CompactGroundHeatPump | CompactExtractAirHeatPump,
  owner: Pick<SharedAirWaterHeatPumpDeclaration, 'groupId' | 'generationId' | 'generatorId'>): SharedHeatPumpDeclaration {
  if (isExtractAirPump(hp)) return extractAirPumpDeclaration(hp, owner);
  return isGroundPump(hp)
    ? { kind: 'SHARED_GROUND_WATER', ...owner, heating: { ...hp.heating, ...owner, service: 'HEATING' }, ecs: hp.ecs, groundSource: hp.groundSource,
      ...(hp.groundCooling === undefined ? {} : { groundCooling: hp.groundCooling }) }
    : { kind: 'SHARED_AIR_OUTDOOR_WATER', ...owner, heating: { ...hp.heating, ...owner, service: 'HEATING' }, ecs: hp.ecs };
}

/** What the report says about the ground or the extracted air and about what is left out. Nothing for a heat pump on outdoor air. */
export function groundPumpAssumptions(hp: HpTechnical | CompactGroundHeatPump | CompactExtractAirHeatPump, systemPath: string, hasBufferTank: boolean): readonly (readonly [string, string, string])[] {
  if (isExtractAirPump(hp)) return extractAirPumpAssumptions(hp, systemPath);
  if (!isGroundPump(hp)) return [];
  const path = `${systemPath}.heatPump`;
  return [
    [`${path}.groundSource`, hp.groundSource.source, 'Temperatures, resistance and length of the pipes in the ground, as declared. The method has no default for them.'],
    ...(hp.groundCooling === undefined ? [] : [
      [`${path}.groundCooling`, hp.groundCooling.source, 'Size of the cooled floor and of the exchanger, flows, water temperatures and pump, as declared. The method has no default for them.'] as const,
      [`${path}.groundCooling`, 'docs/ground-heat-pump.md', 'The pipes to the floor are those of the heating circuit in heated rooms (AMB-138). Condensation on the floor is not calculated (AMB-140).'] as const]),
    ...(hasBufferTank ? [] : [[path, 'docs/buffer-tank.md', 'No buffer tank for heating is declared. If the house has one, its heat losses are missing (AMB-137).'] as const])
  ];
}
