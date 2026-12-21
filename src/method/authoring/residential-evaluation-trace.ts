/** Trace only the caller assumptions and installed components used by each indicator. */
import type { ResidentialEvaluationDraft } from './residential-evaluation-house.js';
import type { ResidentialAssumption, ResidentialCombination, ResidentialEvaluationResult, ResidentialIndicator,
  ResidentialIndicatorOutcome, ResidentialOutcome } from './residential-evaluation-types.js';

/** Canonical signature: `SERVICE=kind` sorted by service, then `LINK=kind` sorted. */
export function combinationSignature(kinds: Readonly<Record<string, string>>, links: readonly string[]): string {
  return [...Object.keys(kinds).sort().map(service => `${service}=${kinds[service]}`),
    ...[...links].sort().map(link => `LINK=${link}`)].join(';');
}
export function residentialCombination(signature: string): ResidentialCombination {
  return { signature };
}

export interface ResidentialCombinations {
  readonly dh?: ResidentialCombination;
  readonly finalEnergy?: ResidentialCombination;
  readonly cep?: ResidentialCombination;
}

/** A component's request path and whether its declarations feed Th-D. */
export interface ComponentDependency {
  readonly path: string;
  readonly dh: boolean;
}

function within(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}.`) || path.startsWith(`${prefix}[`);
}
function dependsOn(path: string, mode: 'dh' | 'thc', components: readonly ComponentDependency[]): boolean {
  if (within(path, mode) || within(path, `installation.house.${mode}`) || within(path, `weather.${mode}`) ||
    within(path, 'installation.services')) return true;
  return components.some(component => within(path, component.path) && (mode === 'thc' || component.dh) &&
    !within(path, `${component.path}.start.${mode === 'dh' ? 'thc' : 'dh'}`));
}
/** The caller assumptions in one indicator's dependency set, in request order. */
export function residentialAssumptionsUsed(assumptions: readonly ResidentialAssumption[], indicator: ResidentialIndicator,
  components: readonly ComponentDependency[]): ResidentialAssumption[] {
  const everyIndicator = indicator === 'BBIO' ? ['building'] : ['building', 'actualEquipment', 'scenario'];
  return assumptions.filter(assumption => assumption.basis === 'CALLER_ASSUMPTION' &&
    (everyIndicator.some(prefix => within(assumption.inputPath, prefix)) ||
    (indicator === 'BBIO' && (within(assumption.inputPath, 'bbio') || within(assumption.inputPath, 'weather.bbio'))) ||
    ((indicator === 'DH' || indicator === 'CEP' || indicator === 'CEP_NR') && dependsOn(assumption.inputPath, 'dh', components)) ||
    ((indicator === 'FINAL_ENERGY' || indicator === 'CEP' || indicator === 'CEP_NR') && dependsOn(assumption.inputPath, 'thc', components)) ||
    ((indicator === 'CEP' || indicator === 'CEP_NR') && (within(assumption.inputPath, 'cep') ||
      within(assumption.inputPath, 'permitDepositDate')))))
    .map(assumption => globalThis.structuredClone(assumption));
}

function traced<T>(outcome: ResidentialOutcome<T> | undefined, indicator: ResidentialIndicator, assumptions: readonly ResidentialAssumption[],
  components: readonly ComponentDependency[], combination: ResidentialCombination | undefined): ResidentialIndicatorOutcome<T> | undefined {
  if (outcome?.status !== 'computed') return outcome;
  return { status: 'computed', value: outcome.value, assumptionsUsed: residentialAssumptionsUsed(assumptions, indicator, components),
    ...(combination === undefined ? {} : { combination: { ...combination } }) };
}

/** Attach each computed indicator's assumptions and combination; refusals are returned unchanged. */
export function traceResidentialResult(draft: ResidentialEvaluationDraft, assumptions: readonly ResidentialAssumption[],
  combinations: ResidentialCombinations, components: readonly ComponentDependency[]): ResidentialEvaluationResult {
  const { bbio, dh, finalEnergy, cep, cepNr, ...rest } = draft;
  const result: ResidentialEvaluationResult = { ...rest };
  const entries = [
    ['bbio', traced(bbio, 'BBIO', assumptions, components, undefined)],
    ['dh', traced(dh, 'DH', assumptions, components, combinations.dh)],
    ['finalEnergy', traced(finalEnergy, 'FINAL_ENERGY', assumptions, components, combinations.finalEnergy)],
    ['cep', traced(cep, 'CEP', assumptions, components, combinations.cep)],
    ['cepNr', traced(cepNr, 'CEP_NR', assumptions, components, combinations.cep)],
  ] as const;
  for (const [key, value] of entries) if (value !== undefined) Object.assign(result, { [key]: value });
  return result;
}
