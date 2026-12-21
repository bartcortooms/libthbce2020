/** Native compact installation graph assembly and component-owned source claims. */
import type { ResidentialInstallationGraph, VentilationComponent, InstalledCeilingFanComponent } from '../composition/installation-graph.js';
import { type ComposedFamily, type ComposedRequestOutcome } from './compose-residential-request.js';
import { sameDeclaration } from './residential-evaluation-house.js';
import type { ResidentialAssumption, ResidentialComposedEvaluationRequest, ResidentialHouseRequest } from './residential-evaluation-types.js';

/**
 * Source claims a family authors on its own component paths, in authoring order; an identical claim is
 * kept once (a declaration placed in both modes is one graph path).
 */
export function componentClaims(description: string, componentId: string) {
  const claims: ResidentialAssumption[] = [];
  const claim = (inputPath: string, source: string) => {
    const entry: ResidentialAssumption = { inputPath, source, description, basis: 'SOURCE_DECLARATION', componentId };
    if (!claims.some(existing => existing.inputPath === inputPath && existing.source === source)) claims.push(entry);
  };
  const leaves = (value: unknown, path: string, source: string): void => {
    if (value !== null && typeof value === 'object') for (const [key, child] of Object.entries(value)) leaves(child, `${path}.${key}`, source);
    else claim(path, source);
  };
  return { claims, claim, leaves };
}

/** Assemble natively authored house and component owners, preserving source-claim order. */
export function authoredCompactGraph(houseRequest: ResidentialHouseRequest, family: ComposedFamily,
  equipment: Omit<ResidentialInstallationGraph, 'services'> & { readonly services: Omit<ResidentialInstallationGraph['services'], 'VENTILATION'> },
  ventilation: VentilationComponent, ceilingFan: InstalledCeilingFanComponent | undefined): ComposedRequestOutcome {
  const installation: ResidentialInstallationGraph = { house: equipment.house,
    components: [...equipment.components, ventilation, ...(ceilingFan === undefined ? [] : [ceilingFan])],
    services: { ...equipment.services, VENTILATION: ventilation.id,
      ...(ceilingFan === undefined ? {} : { CEILING_FANS: ceilingFan.id }) } };
  const assumptions: ResidentialAssumption[] = [];
  for (const claim of houseRequest.assumptions) if (!assumptions.some(existing => sameDeclaration(existing, claim))) assumptions.push(claim);
  const request = JSON.parse(JSON.stringify({ ...houseRequest, assumptions, installation })) as ResidentialComposedEvaluationRequest;
  return { status: 'composed', family, request };
}
