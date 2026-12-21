/** REQ-088/089/098: independently owned DX cooling beside heating-only radiators and separate stored ECS. */
import type { AirToAirCoolingGenerator } from '../core/generation/air-to-air-cooling.js';
import { captureGasOwnedField, captureGasOwnData } from './gas-radiator-heating.js';

/** Independent cooling transport inspects all technical data without reading class-backed building/weather. */
export function captureRadiatorIndependentMode<T extends object>(input: T,
  key: 'cooling' | 'installedCooling'): T {
  const descriptor = Object.getOwnPropertyDescriptor(input, key);
  if ((descriptor === undefined && key in input) || (descriptor !== undefined &&
      (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value'))))
    throw new Error(`${key} requires original enumerable own data, never an accessor or inherited operand.`);
  if (descriptor === undefined || descriptor.value === undefined) return input;
  if (![Object.prototype, null].includes(Object.getPrototypeOf(input))) throw new Error('Independent radiator mode requires plain own technical fields.');
  const fields: Record<string, PropertyDescriptor> = Object.getOwnPropertyDescriptors(input);
  const optional = ['assessedVentilationYear', 'comfortProfile', 'photovoltaic', 'ceilingFan', 'heatingBackup',
    'directJouleTank', 'thermodynamicWaterHeater', 'sharedHp', 'sharedSystem', 'airToAirHeatPump', 'gasHeatingInstallation',
    'sharedGasHeatingInstallation', 'standaloneGasHotWaterInstallation', 'pelletHeatingInstallation', 'pairedJouleHeating'];
  for (const field of Reflect.ownKeys(input)) {
    if (field === 'building' || field === 'weather') continue;
    const own = Object.getOwnPropertyDescriptor(input, field);
    if (typeof field !== 'string' || own === undefined || !own.enumerable || !Object.hasOwn(own, 'value'))
      throw new Error(`${String(field)} requires original own technical data, never an accessor.`);
    if (own.value === undefined && optional.includes(field)) { Reflect.deleteProperty(fields, field); continue; }
    fields[field] = { ...own, value: captureGasOwnData(own.value, field) };
  }
  return Object.create(Object.getPrototypeOf(input), fields) as T;
}

/** Capture an optional original service descriptor before spreads; underfloor remains outside this composition. */
export function captureRadiatorCoolingField<T>(owner: object, key: 'cooling' | 'installedCooling',
  radiator: boolean, path: string): T | undefined {
  const descriptor = Object.getOwnPropertyDescriptor(owner, key);
  if ((descriptor === undefined && key in owner) || (descriptor !== undefined &&
      (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value'))))
    throw new Error(`${path} requires original enumerable own data, never an accessor or inherited operand.`);
  if (descriptor === undefined || descriptor.value === undefined) return undefined;
  if (!radiator) throw new Error(`${path} is admitted only beside heating-only radiators and separate stored ECS.`);
  return captureGasOwnedField<T>(owner, key, path);
}

/** Each base owns a distinct generation; heating/ECS elements own real generator IDs only. */
export function requireRadiatorCoolerOwners(cooler: AirToAirCoolingGenerator,
  heating: { readonly generatorId: string; readonly generationId: string },
  heatingBackup: { readonly generatorId: string } | undefined,
  ecs: { readonly generator: { readonly generatorId: string; readonly generationId: string };
    readonly backup?: 'NONE' | { readonly generatorId: string } }, path: string): void {
  if (cooler.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_COOLING') throw new Error(`${path} requires a complete independent mono-service cooler.`);
  for (const owner of [heating, ecs.generator]) {
    if (cooler.generatorId === owner.generatorId || cooler.generationId === owner.generationId)
      throw new Error(`${path} requires generatorId and generationId distinct from heating and ECS bases.`);
  }
  if (cooler.generatorId === heatingBackup?.generatorId ||
      (ecs.backup !== undefined && ecs.backup !== 'NONE' && cooler.generatorId === ecs.backup.generatorId))
    throw new Error(`${path}.generatorId must differ from the actual heating backup and ECS element generatorId.`);
}
