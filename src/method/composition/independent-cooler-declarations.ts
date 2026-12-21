/**
 * Check the independent air/air cooler and its Th-D link before simulation (REQ-088/089).
 */
import { assessAirToAirCoolingDeclaration } from '../core/generation/air-to-air-cooling.js';
import type { AirToAirGroup } from './air-to-air-declarations.js';
import { requireInput } from './consumer-input.js';

/** REQ-050/089: the keys of the Th-D cooling-only link besides its product (system, zone, group and dependencies). */
export const INDEPENDENT_COOLING_LINK_KEYS = ['kind', 'systemId', 'zoneId', 'groupId', 'dependencies'] as const;
const INDEPENDENT_COOLING_DEPENDENCY_KEYS = ['heating', 'ventilation', 'recirculation', 'dehumidification', 'recoveredHeat'] as const;

/**
 * REQ-088/089: the mono-service product (its REQ-088 admission at `<paths.generator>…`), the cooling-only Th-D link naming the
 * evaluated zone and group, and no live dependency outside the disabled cooling (AMB-064: dehumidification stops with it).
 * The generator may be embedded in the link or declared separately. A separate declaration
 * excludes a generator key on the link. Report ownership conflicts at paths.mismatch.
 */
export function requireIndependentCoolerDeclaration(value: object, generator: unknown, group: AirToAirGroup,
  paths: { readonly link: string; readonly generator: string; readonly mismatch: readonly string[] }, embedded: boolean): void {
  const link = value as Record<string, unknown> & { readonly dependencies?: unknown };
  const allowed: readonly string[] = embedded ? [...INDEPENDENT_COOLING_LINK_KEYS, 'generator'] : INDEPENDENT_COOLING_LINK_KEYS;
  const extra = Object.keys(link).filter(key => !allowed.includes(key));
  requireInput(extra.length === 0, 'INVALID_DECLARATION', extra.map(key => `${paths.link}.${key}`), 'Independent cooling declaration is closed.');
  const issues = assessAirToAirCoolingDeclaration(generator);
  requireInput(issues.length === 0, 'INVALID_DECLARATION', issues.map(issue => `${paths.generator}${issue.inputPath}`),
    issues.map(issue => issue.message).join('; '));
  const product = generator as { readonly kind?: unknown; readonly groupId?: unknown };
  requireInput(product.kind === 'AIR_OUTDOOR_RECYCLED_AIR_COOLING' && product.groupId === group.groupId &&
    link.zoneId === group.zoneId && link.groupId === group.groupId && typeof link.systemId === 'string' && link.systemId.trim().length > 0,
  'EQUIPMENT_SCENARIO_MISMATCH', [...paths.mismatch], 'Declare the distinct mono-service cooler belonging to the actual house.');
  const dependencies = link.dependencies as Record<string, unknown> | null | undefined;
  requireInput(dependencies !== null && typeof dependencies === 'object' && !Array.isArray(dependencies) && Object.keys(dependencies).length === 5 &&
    INDEPENDENT_COOLING_DEPENDENCY_KEYS.every(key => dependencies[key] === 'NONE'),
  'INVALID_DECLARATION', [`${paths.link}.dependencies`], 'Independent cooling has no live dependencies outside disabled cooling.');
}

/**
 * REQ-088: the mono-service product alone, as the component's mode-independent check: its REQ-088 admission at
 * `<path>…`, then its kind and group. The link is checked with the Th-D declarations (`requireIndependentCoolerDeclaration`).
 */
export function requireIndependentCoolerProduct(generator: unknown, group: AirToAirGroup, path: string): void {
  const issues = assessAirToAirCoolingDeclaration(generator);
  requireInput(issues.length === 0, 'INVALID_DECLARATION', issues.map(issue => `${path}${issue.inputPath}`),
    issues.map(issue => issue.message).join('; '));
  const product = generator as { readonly kind?: unknown; readonly groupId?: unknown };
  requireInput(product.kind === 'AIR_OUTDOOR_RECYCLED_AIR_COOLING' && product.groupId === group.groupId, 'EQUIPMENT_SCENARIO_MISMATCH',
    [path], 'Declare the distinct mono-service cooler (AIR_OUTDOOR_RECYCLED_AIR_COOLING) belonging to the actual house; a reversible machine is not substituted.');
}
