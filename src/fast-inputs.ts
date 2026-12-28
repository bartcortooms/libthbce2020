/**
 * @internal What the fast calculation (`fast/`, docs/fast.md) takes from inside the library, and nothing else does. Each function is the one that
 * the library itself calculates with, so a house has no second reading. `index.ts` does not export these names.
 */
export { planOf } from './study.js'
export { rulesOfProfile } from './method/simulation/official-differences.js'
export { opaqueUValueAtRealInclination, buildGroupEnvelopeTransmission } from './method/core/thermal-model/envelope-transmission-adapter.js'
export { calculateOpaqueSurfaceSolarGain, calculateOpaqueSurfaceColdSkyGain, resolveDeclaredEffectiveOpaqueBoundary } from './method/core/solar/opaque-surface-solar.js'
export { describeThermalBridgeRadiation } from './method/core/solar/thermal-bridge-radiation.js'
export { equivalentContourMasks } from './method/core/solar/reveal-near-mask.js'
export { orientationToRepositoryAzimuth } from './method/core/solar/orientation-conventions.js'
export { classifyGroupLossSurfaces, classifyLossSurface } from './method/core/ventilation/infiltration-calculator.js'
export { resolveOpeningStackHeight } from './method/core/ventilation/opening-stack-height.js'
export { resolveBayOpeningNoiseExposure } from './method/core/ventilation/bay-noise-exposure.js'
export { resolveAuthoredResidentialBbioVentilationFlows } from './method/core/ventilation/residential-bbio-ventilation.js'
export { resolveGroupDailyInertia } from './method/core/building/thermal-inertia.js'
export { resolveWindowBareLightTransmissions } from './method/core/lighting/bare-bay-light-transmission.js'
export { OccupancyCalculator } from './method/core/internal-gains/occupancy-calculator.js'
