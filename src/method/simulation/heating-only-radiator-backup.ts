/**
 * REQ-093/098: the declared Joule belongs to the radiator heating generation,
 * independently of the separate water heater. Annexe III §8.17.3.7.2.2
 * A23828 gives each generator its own available hour; Eq1035 A23877–23881
 * carries only the last cascade remainder. This module validates ownership;
 * it supplies no product, performance, priority or initial-state operand.
 */
import { assessSharedHpJouleHeatingBackup, type SharedHpCascadeHeatPumpOwner,
  type SharedHpJouleHeatingBackupDeclaration } from '../core/generation/shared-hp-joule-heating-backup.js';
import { captureGasOwnedField } from './gas-radiator-heating.js';

/** Keeps the owning refusal path and source/scope classification at public admission. */
export class HeatingOnlyRadiatorBackupInputError extends Error {
  constructor(readonly inputPath: string,
    readonly kind: 'MISSING_INPUT' | 'INVALID_DECLARATION' | 'UNSUPPORTED_SCOPE', message: string) {
    super(`${inputPath}: ${message}`);
    this.name = 'HeatingOnlyRadiatorBackupInputError';
  }
}

/** Inspect original descriptors before any native or public declaration spread. */
export function captureHeatingOnlyRadiatorBackup(owner: object, radiator: boolean,
  path: string): SharedHpJouleHeatingBackupDeclaration | undefined {
  const descriptor = Object.getOwnPropertyDescriptor(owner, 'heatingBackup');
  if ((descriptor === undefined && 'heatingBackup' in owner) || (descriptor !== undefined &&
      (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')))) {
    throw new HeatingOnlyRadiatorBackupInputError(path, 'INVALID_DECLARATION',
      'Heating backup requires original enumerable own data; getters and inherited operands are refused.');
  }
  if (descriptor === undefined || descriptor.value === undefined) return undefined;
  if (!radiator) throw new HeatingOnlyRadiatorBackupInputError(path, 'UNSUPPORTED_SCOPE',
    'The heating backup is admitted only beside heating-only radiators and independently owned stored ECS.');
  try { return captureGasOwnedField<SharedHpJouleHeatingBackupDeclaration>(owner, 'heatingBackup', path); }
  catch (error) {
    throw new HeatingOnlyRadiatorBackupInputError(path, 'INVALID_DECLARATION',
      error instanceof Error ? error.message : String(error));
  }
}

/** Same heating generation, a distinct generator, and no collision with either ECS machine. */
export function requireHeatingOnlyRadiatorBackup(backup: SharedHpJouleHeatingBackupDeclaration | undefined,
  heating: SharedHpCascadeHeatPumpOwner, ecs: { readonly generator: SharedHpCascadeHeatPumpOwner;
    readonly backup?: 'NONE' | { readonly generatorId: string } }, path: string): void {
  if (backup === undefined) return;
  const refused = assessSharedHpJouleHeatingBackup(backup, heating)[0];
  if (refused !== undefined) throw new HeatingOnlyRadiatorBackupInputError(`${path}${refused.inputPath}`,
    refused.kind, refused.message);
  if (backup.generationId === ecs.generator.generationId) {
    throw new HeatingOnlyRadiatorBackupInputError(`${path}.generationId`, 'INVALID_DECLARATION',
      'The heating generation must be distinct from the independently owned ECS generation.');
  }
  if (backup.generatorId === ecs.generator.generatorId ||
      (ecs.backup !== undefined && ecs.backup !== 'NONE' && backup.generatorId === ecs.backup.generatorId)) {
    throw new HeatingOnlyRadiatorBackupInputError(`${path}.generatorId`, 'INVALID_DECLARATION',
      'The heating Joule backup must be distinct from the separate ECS base and tank element.');
  }
}
