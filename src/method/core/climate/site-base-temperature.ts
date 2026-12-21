import type { Location } from '../building/types.js';
import { calculateAltitudeCorrection } from './climate-data.js';
import { type Celsius, type Meters, celsius } from '../../utils/units.js';

/** Explicit API choice; no absent department, postcode or climate-zone inference. */
export type SiteExteriorBaseTemperatureDeclaration = Celsius | { readonly kind: 'SOURCE_DEPARTMENT_ALTITUDE' };
export type ExteriorBaseTemperatureSite = Pick<Location, 'department' | 'altitude'>;
export interface SiteExteriorBaseTemperatureProvenance {
  readonly choice: 'SOURCE_DEPARTMENT_ALTITUDE';
  readonly source: 'Annexe III §3.1.3 department table and altitude correction';
  readonly department: string;
  readonly altitudeM: number;
  readonly altitudeBandM: number;
  readonly departmentBaseC: number;
  readonly resolvedBaseC: number;
}

/** Source-choice boundary failures carry only their causal owned operand, not arbitrary core errors. */
export class SiteExteriorBaseTemperatureInputError extends Error {
  readonly code: 'MISSING_INPUT' | 'INVALID_DECLARATION';
  constructor(readonly operand: 'declaration' | 'department' | 'altitude' | 'siteAltitude',
    missing: boolean, message: string) {
    super(message); this.name = 'SiteExteriorBaseTemperatureInputError';
    this.code = missing ? 'MISSING_INPUT' : 'INVALID_DECLARATION';
  }
}

/** ✅ Annexe III §3.1.3, master955–993; original JORF4945–5008: complete printed memberships. */
const DEPARTMENT_BASE_ROWS = [
  { departments: ['01', '02', '03', '05', '08', '10', '14', '15', '19', '21', '23', '25', '27', '28', '38', '39', '42', '43', '45', '51', '52', '54', '55', '57', '58', '59', '60', '61', '62', '63', '67', '68', '69', '70', '71', '73', '74', '75', '76', '77', '78', '80', '87', '88', '89', '90', '91', '92', '93', '94', '95'], baseC: -9 },
  { departments: ['04', '07', '09', '12', '16', '17', '18', '22', '24', '26', '29', '31', '32', '33', '35', '36', '37', '40', '41', '44', '46', '47', '48', '49', '50', '53', '56', '64', '65', '72', '79', '82', '81', '84', '85', '86'], baseC: -6 },
  { departments: ['06', '11', '13', '2A', '2B', '30', '34', '66', '83'], baseC: -3 },
] as const;

/** ✅ §3.1.3: «La température de base est constante pour toute la simulation».
 * Resolve once from the actual owned location before numeric controllers; entered values remain entered.
 */
export function resolveSiteExteriorBaseTemperature(
  declaration: SiteExteriorBaseTemperatureDeclaration, site?: ExteriorBaseTemperatureSite, siteAltitude?: Meters,
): { readonly baseTemperature: Celsius; readonly provenance?: SiteExteriorBaseTemperatureProvenance } {
  if (typeof declaration === 'number') {
    if (!Number.isFinite(declaration)) throw new SiteExteriorBaseTemperatureInputError('declaration', false, 'Entered exterior base temperature must be finite.');
    return { baseTemperature: declaration };
  }
  if (!declaration || typeof declaration !== 'object' || Array.isArray(declaration) ||
      declaration.kind !== 'SOURCE_DEPARTMENT_ALTITUDE' || Reflect.ownKeys(declaration).length !== 1 ||
      !Object.hasOwn(declaration, 'kind')) {
    throw new SiteExteriorBaseTemperatureInputError('declaration', declaration === undefined || declaration === null, 'Exterior base temperature requires an entered number or exact SOURCE_DEPARTMENT_ALTITUDE election.');
  }
  if (!site || typeof site.department !== 'string' || !site.department.length) {
    throw new SiteExteriorBaseTemperatureInputError('department', site?.department === undefined || site?.department === null,
      'SOURCE_DEPARTMENT_ALTITUDE requires the actual building.location department.');
  }
  if (typeof site.altitude !== 'number' || !Number.isFinite(site.altitude) || site.altitude < 0) {
    throw new SiteExteriorBaseTemperatureInputError('altitude', site.altitude === undefined || site.altitude === null,
      'SOURCE_DEPARTMENT_ALTITUDE requires finite nonnegative actual building.location altitude.');
  }
  if (siteAltitude !== undefined && siteAltitude !== site.altitude) {
    throw new SiteExteriorBaseTemperatureInputError('siteAltitude', false, 'SOURCE_DEPARTMENT_ALTITUDE requires siteAltitude to match the actual building.location altitude.');
  }
  const row = DEPARTMENT_BASE_ROWS.find(candidate => (candidate.departments as readonly string[]).includes(site.department));
  if (row === undefined) throw new SiteExteriorBaseTemperatureInputError('department', false, `SOURCE_DEPARTMENT_ALTITUDE has no printed department row for '${site.department}'; no location inference is admitted.`);
  const correction = calculateAltitudeCorrection(site.altitude);
  const baseTemperature = celsius(row.baseC - correction.temperatureCorrection);
  return { baseTemperature, provenance: Object.freeze({ choice: 'SOURCE_DEPARTMENT_ALTITUDE',
    source: 'Annexe III §3.1.3 department table and altitude correction', department: site.department,
    altitudeM: site.altitude, altitudeBandM: correction.altitudeBand,
    departmentBaseC: row.baseC, resolvedBaseC: baseTemperature }) };
}
