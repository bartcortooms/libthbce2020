import { requireResidentialEvaluationCall } from './residential-evaluation-house.js';
import { evaluateComposedResidential } from './residential-composed-evaluation.js';
import type { ResidentialComposedEvaluationRequest, ResidentialEngineIdentity, ResidentialEvaluationResult,
  ResidentialEvaluationWeather } from './residential-evaluation-types.js';
export { authorResidentialBuilding } from './residential-evaluation-house.js';

/** One-off evaluation for a caller who already has the compiled installation declaration. */
export async function evaluateResidential(request: ResidentialComposedEvaluationRequest,
  weather: ResidentialEvaluationWeather, engine: ResidentialEngineIdentity): Promise<ResidentialEvaluationResult> {
  requireResidentialEvaluationCall(request, engine);
  return evaluateComposedResidential(request, weather, engine);
}
