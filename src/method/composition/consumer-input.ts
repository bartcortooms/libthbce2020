/** Shared admission errors and declaration checks for residential components. */
import type { Building } from '../core/building/types.js';
import { resolveSiteExteriorBaseTemperature, SiteExteriorBaseTemperatureInputError, type SiteExteriorBaseTemperatureDeclaration } from '../core/climate/site-base-temperature.js';
import { assertHeatingTable96Applicability, HeatingOutdoorLawInputError } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { Meters } from '../utils/units.js';
import type { ResidentialUnsupportedReason } from '../authoring/residential-evaluation-types.js';

export class ConsumerInputError extends Error {
  /** Every refusal of one failing declaration, one per input path (e.g. each stray key). */
  readonly reasons: readonly ResidentialUnsupportedReason[];
  constructor(reason: ResidentialUnsupportedReason, ...more: ResidentialUnsupportedReason[]) {
    super(reason.message);
    this.reasons = [reason, ...more];
  }
}
export function requireInput(condition: boolean, code: ResidentialUnsupportedReason['code'], inputPaths: string[], message: string): asserts condition {
  if (!condition) throw new ConsumerInputError({ code, inputPaths, message });
}

/** Map only the elected temperature boundary's own failures; unrelated core errors remain execution_error. */
export function requireSiteBaseTemperatureOperand(declaration: SiteExteriorBaseTemperatureDeclaration,
  site: Building['location'], siteAltitude: Meters, declarationPath: string, siteAltitudePath: string): void {
  try { resolveSiteExteriorBaseTemperature(declaration, site, siteAltitude); }
  catch (error) {
    if (!(error instanceof SiteExteriorBaseTemperatureInputError)) throw error;
    const inputPath = error.operand === 'declaration' ? declarationPath
      : error.operand === 'siteAltitude' ? siteAltitudePath : `building.location.${error.operand}`;
    throw new ConsumerInputError({ code: error.code, inputPaths: [inputPath], message: error.message });
  }
}

/** Reject only named Table95 choices at an actual incompatible carrier before mode-specific bypass. */
export function requireTable96Applicability(control: unknown, eligible: boolean, path: string): void {
  try { assertHeatingTable96Applicability(control, eligible); }
  catch (error) {
    if (!(error instanceof HeatingOutdoorLawInputError)) throw error;
    throw new ConsumerInputError({ code: error.code, inputPaths: [`${path}.${error.operand}`], message: error.message });
  }
}
/** Compare the caller's shared plain equipment declarations without depending on property order. */
export function sameDeclaration(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (typeof left !== 'object' || left === null || typeof right !== 'object' || right === null) return false;
  if (Array.isArray(left) || Array.isArray(right)) return Array.isArray(left) && Array.isArray(right) &&
    left.length === right.length && left.every((value, index) => sameDeclaration(value, right[index]));
  const a = left as Record<string, unknown>; const b = right as Record<string, unknown>;
  const keys = Object.keys(a).sort(); const other = Object.keys(b).sort();
  return keys.length === other.length && keys.every((key, index) => key === other[index] && sameDeclaration(a[key], b[key]));
}
