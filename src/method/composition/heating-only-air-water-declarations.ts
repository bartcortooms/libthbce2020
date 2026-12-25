/**
 * Check the heating-only air/water heat pump and optional radiator backup (REQ-098/096/093).
 * The composer separately checks that their owners are distinct from those of the water heater.
 */
import type { Building } from '../core/building/types.js';
import { assessSharedHpJouleHeatingBackup, type SharedHpCascadeHeatPumpOwner } from '../core/generation/shared-hp-joule-heating-backup.js';
import { prepareHeatingOnlyAirWaterInstallation, resolveHeatingOnlyAirWaterInstallation,
  type HeatingOnlyAirWaterHydronicInstallationDeclaration } from '../simulation/heating-only-air-water-thd-floor-demand-hour.js';
import { HeatingOnlyRadiatorBackupInputError } from '../simulation/heating-only-radiator-backup.js';
import type { Meters } from '../utils/units.js';
import { ConsumerInputError, requireInput } from './consumer-input.js';
import type { ResidentialUnsupportedReason } from '../authoring/residential-evaluation-types.js';

/**
 * REQ-098/096: the complete installed machine, emitter, circuit and control resolve on this mode's site (§3.1.3 base
 * temperature, Table95, Table216 typology) and prepare for the evaluated group. Refused at `path`.
 */
export function requireHeatingOnlyAirWaterInstallation(installation: HeatingOnlyAirWaterHydronicInstallationDeclaration,
  site: Building['location'], siteAltitude: Meters | undefined, groupId: string, path: string): void {
  try { prepareHeatingOnlyAirWaterInstallation(resolveHeatingOnlyAirWaterInstallation(installation, site, siteAltitude).installation, groupId); }
  catch (error) { requireInput(false, 'INVALID_DECLARATION', [path], error instanceof Error ? error.message : String(error)); }
}

/** Identify the path and reason for rejecting a backup. */
export function heatingOnlyBackupReason(error: HeatingOnlyRadiatorBackupInputError): ResidentialUnsupportedReason {
  return { code: error.kind === 'UNSUPPORTED_SCOPE' ? 'UNSUPPORTED_RESIDENTIAL_SCOPE' : error.kind, inputPaths: [error.inputPath],
    message: error.message };
}

/**
 * REQ-093/098: a heating backup is admitted beside radiators only (underfloor heating excludes backup), and is one complete same-generation
 * Joule declaration of the heating machine (`assessSharedHpJouleHeatingBackup`). Refused at `path` and its operand paths.
 */
export function requireHeatingOnlyBackupAdmission(backup: unknown, heating: SharedHpCascadeHeatPumpOwner, radiator: boolean,
  path: string): void {
  if (backup === undefined) return;
  let refused: HeatingOnlyRadiatorBackupInputError | undefined;
  if (!radiator) {
    refused = new HeatingOnlyRadiatorBackupInputError(path, 'UNSUPPORTED_SCOPE',
      'The heating backup is admitted only beside heating-only radiators and independently owned stored ECS.');
  } else {
    const issue = assessSharedHpJouleHeatingBackup(backup, heating)[0];
    if (issue !== undefined) refused = new HeatingOnlyRadiatorBackupInputError(`${path}${issue.inputPath}`, issue.kind, issue.message);
  }
  if (refused !== undefined) throw new ConsumerInputError(heatingOnlyBackupReason(refused));
}
