/** REQ-032: caller-owned planar association; native Formula274 remains the physical producer. */
import { calculatePlanarBridgeSolarFactor, type PlanarBridgeSolarInput } from '../core/solar/planar-bridge-solar.js';
import { wattsPerMeterKelvin } from '../utils/units.js';

export const PLANAR_JUNCTION_ASSOCIATION = 'ACTUAL_NON_INTEGRATED_ORDINARY_EXTERIOR_WALL_JUNCTION' as const;
export type CompactPlanarBridgeFactor =
  | { kind: 'CALCULATED'; psiC: number; psiCSource: string; absorptivity: number; absorptivitySource: string }
  | { kind: 'SMALL_JUNCTION_NEGLECTED'; psiC: number; psiCSource: string };
export type CompactPlanarBridge = {
  psiValue: number; lengthM: number; source: string;
  solar: { kind: 'PLANAR_JUNCTION'; integration: 'SIMPLIFIED'; planeFacade: 'NORTH' | 'EAST' | 'SOUTH' | 'WEST';
    association: typeof PLANAR_JUNCTION_ASSOCIATION; associationSource: string; lengthSource: string;
    factor: CompactPlanarBridgeFactor };
};
export interface PlanarBridgeJunctionAssociation {
  bridgeId: string; bridgePath: string; opaquePlaneId: string; opaquePlanePath: string; groupId: string;
  association: typeof PLANAR_JUNCTION_ASSOCIATION;
  lengthBasis: 'ACTUAL_JUNCTION_LENGTH'; integration: 'SIMPLIFIED';
}
export class PlanarBridgeAuthoringError extends Error {
  constructor(readonly inputPath: string, message: string) {
    super(`${inputPath}: ${message}`); this.name = 'PlanarBridgeAuthoringError';
  }
}
/** Selected planar records only: capture data before classification; getters are never executed. */
export function capturePlanarRecord(value: unknown, path: string, keys: readonly string[]): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    throw new PlanarBridgeAuthoringError(path, 'An own-data planar declaration record is required.');
  const result: Record<string, unknown> = {};
  for (const key of Reflect.ownKeys(value)) {
    const field = typeof key === 'string' ? `${path}.${key}` : path;
    if (typeof key !== 'string' || !keys.includes(key))
      throw new PlanarBridgeAuthoringError(field, 'Unknown or inactive planar declaration field.');
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable || !('value' in descriptor))
      throw new PlanarBridgeAuthoringError(field, 'An own enumerable data operand is required; accessors are unsupported.');
    result[key] = descriptor.value;
  }
  for (const key of keys) if (!Object.hasOwn(result, key))
    throw new PlanarBridgeAuthoringError(`${path}.${key}`, 'The selected planar declaration requires this own data operand.');
  return result;
}
export function planarDataOperand(value: object, key: string, path: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if (!descriptor?.enumerable || !('value' in descriptor))
    throw new PlanarBridgeAuthoringError(path, 'An own enumerable data operand is required; accessors are unsupported.');
  return descriptor.value;
}
export function planarSource(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new PlanarBridgeAuthoringError(path, 'An attributable source is required.');
  return value;
}
/** Prepare the declared factor for the shared planar bridge calculation. */
export function capturePlanarFactor(value: unknown, path: string): PlanarBridgeSolarInput {
  if (typeof value !== 'object' || value === null) throw new PlanarBridgeAuthoringError(path, 'A planar factor record is required.');
  const kind = planarDataOperand(value, 'kind', `${path}.kind`);
  if (kind !== 'CALCULATED' && kind !== 'SMALL_JUNCTION_NEGLECTED')
    throw new PlanarBridgeAuthoringError(`${path}.kind`, 'This ordinary-wall consumer admits CALCULATED or SMALL_JUNCTION_NEGLECTED only.');
  const keys = kind === 'CALCULATED' ? ['kind', 'psiC', 'absorptivity'] : ['kind', 'psiC'];
  const data = capturePlanarRecord(value, path, keys);
  if (typeof data.psiC !== 'number' || !Number.isFinite(data.psiC))
    throw new PlanarBridgeAuthoringError(`${path}.psiC`, 'An independently established finite C-condition coefficient is required.');
  if (kind === 'SMALL_JUNCTION_NEGLECTED' && data.psiC > .08)
    throw new PlanarBridgeAuthoringError(`${path}.psiC`, 'Optional small-junction neglect requires Psi-C <=0.08 W/(m K).');
  if (kind === 'CALCULATED' && (typeof data.absorptivity !== 'number' || !Number.isFinite(data.absorptivity) ||
      data.absorptivity < 0 || data.absorptivity > 1))
    throw new PlanarBridgeAuthoringError(`${path}.absorptivity`, 'Actual plane absorptivity must be finite within [0,1].');
  const factor: PlanarBridgeSolarInput = kind === 'CALCULATED'
    ? { kind, psiC: wattsPerMeterKelvin(data.psiC), absorptivity: data.absorptivity as number }
    : { kind, psiC: wattsPerMeterKelvin(data.psiC) };
  try { calculatePlanarBridgeSolarFactor(factor, path); }
  catch (error) { throw new PlanarBridgeAuthoringError(path, String(error)); }
  return factor;
}
export function captureCompactPlanarBridge(value: unknown, path: string): CompactPlanarBridge {
  const bridge = capturePlanarRecord(value, path, ['psiValue', 'lengthM', 'source', 'solar']);
  const solarPath = `${path}.solar`;
  const solar = capturePlanarRecord(bridge.solar, solarPath,
    ['kind', 'integration', 'planeFacade', 'association', 'associationSource', 'lengthSource', 'factor']);
  if (solar.kind !== 'PLANAR_JUNCTION') throw new PlanarBridgeAuthoringError(`${solarPath}.kind`, 'Select PLANAR_JUNCTION.');
  if (solar.integration !== 'SIMPLIFIED') throw new PlanarBridgeAuthoringError(`${solarPath}.integration`, 'This consumer arm uses the source-level unmasked SIMPLIFIED integration.');
  if (solar.association !== PLANAR_JUNCTION_ASSOCIATION)
    throw new PlanarBridgeAuthoringError(`${solarPath}.association`, 'Declare the actual non-integrated ordinary exterior wall junction, not an integrated or duplicate contribution.');
  const facade = solar.planeFacade;
  if (facade !== 'NORTH' && facade !== 'EAST' && facade !== 'SOUTH' && facade !== 'WEST')
    throw new PlanarBridgeAuthoringError(`${solarPath}.planeFacade`, 'Identify one actual exterior wall facade.');
  for (const key of ['psiValue', 'lengthM']) if (typeof bridge[key] !== 'number' || !Number.isFinite(bridge[key]) ||
      (key === 'lengthM' ? (bridge[key] as number) <= 0 : (bridge[key] as number) < 0))
    throw new PlanarBridgeAuthoringError(`${path}.${key}`, 'Explicit ordinary nonnegative Psi and positive actual junction length are required.');
  const factorPath = `${solarPath}.factor`;
  if (typeof solar.factor !== 'object' || solar.factor === null) throw new PlanarBridgeAuthoringError(factorPath, 'A sourced factor record is required.');
  const kind = planarDataOperand(solar.factor, 'kind', `${factorPath}.kind`);
  if (kind !== 'CALCULATED' && kind !== 'SMALL_JUNCTION_NEGLECTED')
    throw new PlanarBridgeAuthoringError(`${factorPath}.kind`, 'This ordinary-wall consumer admits CALCULATED or SMALL_JUNCTION_NEGLECTED only.');
  const raw = capturePlanarRecord(solar.factor, factorPath, kind === 'CALCULATED'
    ? ['kind', 'psiC', 'psiCSource', 'absorptivity', 'absorptivitySource'] : ['kind', 'psiC', 'psiCSource']);
  const factor = capturePlanarFactor({ kind: raw.kind, psiC: raw.psiC,
    ...(kind === 'CALCULATED' ? { absorptivity: raw.absorptivity } : {}) }, factorPath);
  if (factor.kind !== 'CALCULATED' && factor.kind !== 'SMALL_JUNCTION_NEGLECTED')
    throw new PlanarBridgeAuthoringError(factorPath, 'An ordinary-wall planar factor is required.');
  const attributed: CompactPlanarBridgeFactor = factor.kind === 'CALCULATED'
    ? { kind: factor.kind, psiC: factor.psiC, absorptivity: factor.absorptivity,
      psiCSource: planarSource(raw.psiCSource, `${factorPath}.psiCSource`),
      absorptivitySource: planarSource(raw.absorptivitySource, `${factorPath}.absorptivitySource`) }
    : { kind: factor.kind, psiC: factor.psiC, psiCSource: planarSource(raw.psiCSource, `${factorPath}.psiCSource`) };
  return { psiValue: bridge.psiValue as number, lengthM: bridge.lengthM as number,
    source: planarSource(bridge.source, `${path}.source`), solar: { kind: 'PLANAR_JUNCTION', integration: 'SIMPLIFIED',
      planeFacade: facade, association: PLANAR_JUNCTION_ASSOCIATION,
      associationSource: planarSource(solar.associationSource, `${solarPath}.associationSource`),
      lengthSource: planarSource(solar.lengthSource, `${solarPath}.lengthSource`), factor: attributed } };
}
