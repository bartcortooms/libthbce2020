import { applyNearMaskFactors, calculateNearMaskFactors, validateNearMasks, type NearMask } from './near-mask.js';
import { validateAzimuthalMasks, calculateAzimuthalMaskDirectFactor, applyAzimuthalMaskDirectFactor, type AzimuthalMask } from './azimuthal-mask.js';
import { repositoryRadiansToAnnexRadians, type AnnexAzimuthDegrees } from './orientation-conventions.js';
import type { LinearThermalBridge } from '../building/types.js';
import type { WeatherData as WeatherHour } from '../climate/types.js';
import { calculateColdSkyFluxDensity } from '../climate/cold-sky-radiation.js';
import type { WeatherSolarAngles } from '../climate/weather-solar-angles.js';
import { fixedSurface, fixedSurfaceIrradiance, type FixedSurface } from './surface-irradiance.js';
import { degrees, meters, radians, watts, wattsPerSquareMeterKelvin } from '../../utils/units.js';
import type { Degrees, Hours, Meters, Watts } from '../../utils/units.js';
import { calculateThroughSoilSolarFactor, type ThroughSoilSolarInput } from './through-soil-solar.js';
import { calculatePlanarBridgeSolarFactor, type PlanarBridgeSolarInput } from './planar-bridge-solar.js';

/**
 * Source-level description (Annexe III §5.18.3), independent of XML flags.
 * Sf is in METRES: Annexe IV §5.2.4 explicitly says «s'exprime en mètres».
 * Table 50's m^-1 annotation is inconsistent with that text and Eq. 300.
 * REQ-032 / REQ-036
 */
type DeclaredBridgeSolarFactors = {
  sfC: Meters;
  /** Optional in Th-B; required for declared factors during Th-D adaptive comfort. */
  sfE?: Meters;
  throughSoil?: never;
  planarSurface?: never;
};

type DetailedBridgeRadiationGeometry = {
  mode: 'DETAILED';
  /** Annexe III §3.2.2 south-origin clockwise alpha, within [0°, 360°]. */
  annexAzimuth: AnnexAzimuthDegrees;
  /** Beta: upward 0°, vertical 90°, downward 180°. */
  inclination: Degrees;
  masks: 'NONE' | { kind: 'AZIMUTHAL'; azimuthalMasks: readonly AzimuthalMask[] }
    | { kind: 'NEAR_AND_AZIMUTHAL'; azimuthalMasks: readonly AzimuthalMask[];
        nearMasks: readonly NearMask[];
        /** Physical bridge profile, independent from the exposed surface's beta. */
        profile: 'VERTICAL' | 'NON_VERTICAL' };
  exposure:
    | { kind: 'EXTERIOR' }
    | { kind: 'NON_SOLAR_BUFFER'; bufferId: string; bEtNs: number }
    | { kind: 'SOLARIZED_BUFFER'; bufferId: string; bSolar: number };
};

export type ThermalBridgeRadiation =
  | DeclaredBridgeSolarFactors & ({ mode: 'SIMPLIFIED' } | DetailedBridgeRadiationGeometry)
  | ({ mode: 'SIMPLIFIED' } | DetailedBridgeRadiationGeometry) & {
      /** Actual planar junction; intrinsic factor and integration geometry are independent. */
      planarSurface: PlanarBridgeSolarInput;
      throughSoil?: never;
      sfC?: never;
      sfE?: never;
    }
  | DetailedBridgeRadiationGeometry & {
      /** Receiving external soil surface for the same represented portion. */
      exposure: { kind: 'EXTERIOR' };
      throughSoil: ThroughSoilSolarInput;
      planarSurface?: never;
      sfC?: never;
      sfE?: never;
    };

export class MissingThermalBridgeRadiationInputError extends Error {
  readonly code = 'MISSING_THERMAL_BRIDGE_RADIATION_INPUTS' as const;
  constructor(bridgeId: string) {
    super(
      `Linear bridge ${bridgeId} radiation requires an explicit source-level SIMPLIFIED or DETAILED declaration with Sf-c, planar or through-soil factor source; missing radiation inputs are unsupported (REQ-032/REQ-036).`
    );
    this.name = 'MissingThermalBridgeRadiationInputError';
  }
}

export interface ThermalBridgeRadiationGains {
  solar: Watts;
  coldSky: Watts;
}

/** Our own hypothesis, for a Th-D comparison only. The published method uses Eq. 298. */
type SimplifiedBridgeHypothesis = 'OWN_HYPOTHESIS:BRIDGE_SUN';

/** @source ✅ Annexe III §5.19.2 Table 50: exterior total exchange h_e. */
const BRIDGE_EXTERNAL_EXCHANGE = wattsPerSquareMeterKelvin(25);
/** @source ✅ Annexe III §3.2.2: conventional ground reflection coefficient. */
const CONVENTIONAL_GROUND_REFLECTANCE = 0.2;
/** @source ✅ Annexe III §3.2.3 special bridge paragraph; REQ-041. */
const VERTICAL_BRIDGE_MASK_WIDTH = meters(0.30);

const HORIZONTAL_SURFACE = fixedSurface({ azimuth: 0, tilt: 0 });

function requireRange(value: number, name: string, max: number, context: string): void {
  if (!Number.isFinite(value) || value < 0 || value > max) {
    throw new Error(
      `${context}: ${name} must be finite and within [0, ${max}]; received ${String(value)}.`
    );
  }
}

/**
 * Eq. 298: simplified input becomes four vertical cardinal bridges of L/4.
 * Detailed descriptions retain explicit geometry, mask and exposure inputs.
 * Missing radiation is invalid even at night, zero L or zero psi.
 */
export function describeThermalBridgeRadiation(bridge: LinearThermalBridge): {
  radiation: ThermalBridgeRadiation;
  sfC: Meters;
  surfaces: Array<FixedSurface & { length: Meters }>;
  bSolar: number;
  bSky: number;
} {
  const context = `Linear bridge ${bridge.id} radiation`;
  const radiation = bridge.radiation;
  if (radiation === undefined) {
    throw new MissingThermalBridgeRadiationInputError(bridge.id);
  }
  if (typeof radiation !== 'object' || radiation === null || Array.isArray(radiation)) {
    throw new Error(`${context}: radiation declaration must be an object.`);
  }
  requireRange(bridge.length, 'length L', Infinity, context);
  requireRange(bridge.psiValue, 'psi', Infinity, context);
  let sfC: Meters;
  if ('planarSurface' in radiation) {
    if ('sfC' in radiation || 'sfE' in radiation || 'throughSoil' in radiation) {
      throw new Error(`${context}: planar, through-soil and declared Sf factor sources are mutually exclusive.`);
    }
    if (radiation.planarSurface === undefined) {
      throw new Error(`${context}: planar factor source must be explicit.`);
    }
    sfC = calculatePlanarBridgeSolarFactor(radiation.planarSurface, context);
  } else if ('throughSoil' in radiation) {
    if (radiation.throughSoil === undefined) {
      throw new Error(`${context}: through-soil factor source must be explicit.`);
    }
    if ('sfC' in radiation || 'sfE' in radiation) {
      throw new Error(`${context}: through-soil authoring and declared Sf factors are mutually exclusive.`);
    }
    if (radiation.mode !== 'DETAILED' || radiation.exposure?.kind !== 'EXTERIOR') {
      throw new Error(`${context}: through-soil solar requires explicit DETAILED receiving-soil EXTERIOR geometry.`);
    }
    sfC = calculateThroughSoilSolarFactor(radiation.throughSoil, context);
  } else {
    if (radiation.sfC === undefined) {
      throw new Error(`${context}: an explicit declared Sf-c, planar or through-soil factor source is required.`);
    }
    requireRange(radiation.sfC, 'Sf-c (m)', 1, context);
    sfC = radiation.sfC;
  }
  // Eq. 301 fixes f_ce=1 in Th-B: Eq. 303 needs no Sf-e input or fallback.
  if (radiation.sfE !== undefined) {
    requireRange(radiation.sfE, 'Sf-e (m)', 1, context);
  }
  if (radiation.mode === 'SIMPLIFIED') {
    if (bridge.bFactor !== 1) {
      throw new Error(`${context}: simplified Eq. 298 has no buffer and requires b_therm=1.`);
    }
    // Reject contradictory extra fields from untyped intake rather than drop them.
    if (
      'exposure' in radiation ||
      'inclination' in radiation ||
      'annexAzimuth' in radiation ||
      'masks' in radiation
    ) {
      throw new Error(
        `${context}: simplified Eq. 298 has no authored orientation, masks or buffer exposure.`
      );
    }
    return {
      radiation,
      sfC,
      surfaces: [0, 90, 180, 270].map((alpha) => ({
        length: meters(bridge.length / 4),
        ...fixedSurface({ azimuth: (((alpha + 180) % 360) * Math.PI) / 180, tilt: Math.PI / 2 }),
      })),
      bSolar: 1,
      bSky: 1,
    };
  }
  if (radiation.mode !== 'DETAILED') {
    throw new Error(
      `${context}: unsupported source description mode ${String((radiation as { mode: unknown }).mode)}; XML Is_Detail_Calcul must not be inferred.`
    );
  }
  if (radiation.masks !== 'NONE') {
    if (typeof radiation.masks !== 'object' || radiation.masks === null || (radiation.masks.kind !== 'AZIMUTHAL' && radiation.masks.kind !== 'NEAR_AND_AZIMUTHAL')) {
      throw new Error(`${context}: declare masks='NONE', AZIMUTHAL or NEAR_AND_AZIMUTHAL with explicit geometry.`);
    }
    validateAzimuthalMasks(radiation.masks.azimuthalMasks, context);
    if (radiation.masks.kind === 'AZIMUTHAL' && ('nearMasks' in radiation.masks || 'profile' in radiation.masks)) {
      throw new Error(`${context}: AZIMUTHAL-only declaration cannot carry near-mask geometry or profile.`);
    }
    if (radiation.masks.kind === 'NEAR_AND_AZIMUTHAL') {
      validateNearMasks(radiation.masks.nearMasks, context);
      if (radiation.masks.profile !== 'VERTICAL' && radiation.masks.profile !== 'NON_VERTICAL') {
        throw new Error(`${context}: near masks require an explicit VERTICAL or NON_VERTICAL bridge profile.`);
      }
      if (radiation.masks.profile === 'VERTICAL') {
        if (radiation.inclination !== 90) {
          throw new Error(`${context}: a near-masked vertical bridge must declare its equivalent vertical surface inclination=90 degrees.`);
        }
        for (const mask of radiation.masks.nearMasks) {
          if (mask.width !== VERTICAL_BRIDGE_MASK_WIDTH) {
            throw new Error(`${context}: vertical bridge near masks require the conventional component width0.30m, received ${typeof mask.width === 'number' ? `${mask.width}m` : `'${mask.width}'`}.`);
          }
        }
      }
    }
  }
  requireRange(radiation.annexAzimuth, 'annexAzimuth', 360, context);
  requireRange(radiation.inclination, 'inclination beta (degrees)', 180, context);
  const exposure = radiation.exposure;
  if (exposure === undefined || exposure === null) {
    throw new Error(`${context}: an explicit EXTERIOR or NON_SOLAR_BUFFER exposure is required.`);
  }
  let bSolar: number;
  let bSky: number;
  if (exposure.kind === 'EXTERIOR') {
    if (bridge.bFactor !== 1) {
      throw new Error(`${context}: exterior Eq. 305 requires b_therm=1.`);
    }
    bSolar = 1;
    bSky = 1;
  } else if (exposure.kind === 'SOLARIZED_BUFFER') {
    // REQ-101: current-hour Eq127 filter; §5.19 buffer sky exchange is zero.
    if (typeof exposure.bufferId !== 'string' || exposure.bufferId.trim().length === 0 ||
        !Number.isFinite(exposure.bSolar) || exposure.bSolar < 0 || exposure.bSolar > 1 ||
        !Number.isFinite(bridge.bFactor) || bridge.bFactor < -15 || bridge.bFactor > 1) {
      throw new Error(`${context}: solarized bridge requires complete finite current-hour buffer factors.`);
    }
    bSolar = exposure.bSolar; bSky = 0;
  } else if (exposure.kind === 'NON_SOLAR_BUFFER') {
    if (typeof exposure.bufferId !== 'string' || exposure.bufferId.trim().length === 0) {
      throw new Error(`${context}: non-solar buffer requires an explicit bufferId.`);
    }
    // ✅ Annexe III §5.4.2 Table 19: b_et_ns has domain [-5, 1].
    if (!Number.isFinite(exposure.bEtNs) || exposure.bEtNs < -5 || exposure.bEtNs > 1) {
      throw new Error(
        `${context}: non-solar buffer b_et_ns must be finite and within [-5, 1]; received ${String(exposure.bEtNs)}.`
      );
    }
    // Th-B has no DHW rejection generator in the Eq. 109 sum (§5.7.3):
    // C_corr_therm=1 (Eq. 110), so b_therm=b_et_ns (Eq. 111).
    if (bridge.bFactor !== exposure.bEtNs) {
      throw new Error(
        `${context}: Th-B non-solar buffer b_therm must equal authored b_et_ns=${exposure.bEtNs}.`
      );
    }
    bSolar = 0; // ✅ §5.4.3.2.2 Eq. 112.
    bSky = 0; // ✅ §5.19.3.2: buffer blocks exchanges with the sky.
  } else {
    throw new Error(
      `${context}: unsupported exposure ${String((exposure as { kind: unknown }).kind)}.`
    );
  }
  return {
    radiation,
    sfC,
    surfaces: [
      {
        length: bridge.length,
        ...fixedSurface({ azimuth: (((radiation.annexAzimuth + 180) % 360) * Math.PI) / 180, tilt: (radiation.inclination * Math.PI) / 180 }),
      },
    ],
    bSolar,
    bSky,
  };
}

/** A year gives one that keeps the description of each bridge, which is the same every hour. */
export type DescribeBridge = typeof describeThermalBridgeRadiation;

/** REQ-032 / REQ-036: Eqs. 299–301/303/306, preserving signed cold sky. */
export function calculateThermalBridgeRadiation(
  bridge: LinearThermalBridge,
  weather: WeatherHour,
  solarAngles: WeatherSolarAngles,
  simulationTime: Hours,
  onHeadClearanceAssumption?: (bridgeId: string) => void
): ThermalBridgeRadiationGains {
  return calculateBridgeRadiationForCondition(bridge, weather, solarAngles, simulationTime, 'c', onHeadClearanceAssumption);
}

function calculateBridgeRadiationForCondition(
  bridge: LinearThermalBridge,
  weather: WeatherHour,
  solarAngles: WeatherSolarAngles,
  simulationTime: Hours,
  condition: 'c' | 'e',
  onHeadClearanceAssumption: ((bridgeId: string) => void) | undefined,
  simplifiedBridgeHypothesis?: SimplifiedBridgeHypothesis,
  describe = describeThermalBridgeRadiation
): ThermalBridgeRadiationGains {
  const { radiation, sfC, surfaces, bSolar, bSky } = describe(bridge);
  let surfaceFactor = sfC;
  if (condition === 'e') {
    if ('planarSurface' in radiation || 'throughSoil' in radiation) {
      // ✅ Annexe IV §5.2.4 Formulas274–277/Table79: the permitted Eq.275
      // estimate has equal internal films and Rse-C=Rse-E=.04 here, hence
      // Psi-E=Psi-C and Sf-E=Sf-C. Opaque Table67's .07 does NOT apply.
      surfaceFactor = sfC;
    } else {
      if (radiation.sfE === undefined) {
        throw new Error(`Linear bridge ${bridge.id} requires explicit Sf-e for Th-D adaptive comfort.`);
      }
      surfaceFactor = radiation.sfE;
    }
  }
  // The comparison changes shortwave reception only, after validating the active
  // factor (including declared Sf-e during adaptive comfort).
  const horizontalHypothesis = simplifiedBridgeHypothesis === 'OWN_HYPOTHESIS:BRIDGE_SUN'
    && radiation.mode === 'SIMPLIFIED';
  const solarSurfaces = horizontalHypothesis
    ? [{ length: bridge.length, ...HORIZONTAL_SURFACE }]
    : surfaces;
  let solar = 0;
  let coldSky = 0;
  // Explicit non-solar-buffer zeros are source routing, not missing-data defaults.
  if (bSolar === 0 && bSky === 0) return { solar: watts(0), coldSky: watts(0) };
  for (const surface of solarSurfaces) {
    const unmaskedIrradiance = fixedSurfaceIrradiance(
      weather.directNormalRadiation,
      weather.diffuseHorizontalRadiation,
      solarAngles,
      surface,
      CONVENTIONAL_GROUND_REFLECTANCE
    );
    const horizonMaskedIrradiance = radiation.mode === 'DETAILED' && radiation.masks !== 'NONE'
      ? applyAzimuthalMaskDirectFactor(unmaskedIrradiance, calculateAzimuthalMaskDirectFactor({
          masks: radiation.masks.azimuthalMasks,
          relativeSolarAzimuth: radians(solarAngles.psi - repositoryRadiansToAnnexRadians(surface.azimuth)),
          solarHeight: solarAngles.gamma,
          simulationTime,
          context: `Linear bridge ${bridge.id}`,
        }), `Linear bridge ${bridge.id}`)
      : unmaskedIrradiance;
    // ✅ §3.2.3 special bridge rule: near masks concern vertical profiles only.
    const irradiance = radiation.mode === 'DETAILED' && radiation.masks !== 'NONE'
      && radiation.masks.kind === 'NEAR_AND_AZIMUTHAL' && radiation.masks.profile === 'VERTICAL'
      ? applyNearMaskFactors(horizonMaskedIrradiance, calculateNearMaskFactors({
          masks: radiation.masks.nearMasks,
          inclination: degrees(90),
          solarHeight: solarAngles.gamma,
          onEngineeringAssumption: () => onHeadClearanceAssumption?.(bridge.id),
          relativeSolarAzimuth: radians(solarAngles.psi - repositoryRadiansToAnnexRadians(surface.azimuth)),
          context: `Linear bridge ${bridge.id}`,
        }), `Linear bridge ${bridge.id}`)
      : horizonMaskedIrradiance;
    // Keep the simplified bridge vertical for Eq. 17. This validates the
    // weather and gives exact zero sky exchange even under the hypothesis.
    const qer = calculateColdSkyFluxDensity({
      skyTemperature: weather.skyTemperature,
      exteriorTemperature: weather.temperature,
      inclination: radians(horizontalHypothesis ? Math.PI / 2 : surface.tilt),
      context: `linear bridge ${bridge.id}`,
    });
    solar += surface.length * surfaceFactor * irradiance.total * bSolar;
    coldSky += (surface.length * bSky * qer * bridge.psiValue) / BRIDGE_EXTERNAL_EXCHANGE;
  }
  if (!Number.isFinite(solar) || !Number.isFinite(coldSky)) {
    throw new Error(`Linear bridge ${bridge.id}: non-finite Eq. 300/306 radiation result.`);
  }
  return { solar: watts(solar), coldSky: watts(coldSky) };
}

/** Eqs. 308/309: each bridge contributes to its sole owning group once. */
export function calculateThermalBridgeRadiationByGroup(
  bridges: readonly LinearThermalBridge[],
  groupIds: ReadonlySet<string>,
  weather: WeatherHour,
  solarAngles: WeatherSolarAngles,
  simulationTime: Hours,
  onHeadClearanceAssumption?: (bridgeId: string) => void,
  simplifiedBridgeHypothesis?: SimplifiedBridgeHypothesis,
  describe?: DescribeBridge
): Map<string, ThermalBridgeRadiationGains> {
  return calculateBridgeRadiationByGroupForCondition(bridges, groupIds, weather, solarAngles, simulationTime, 'c',
    onHeadClearanceAssumption, simplifiedBridgeHypothesis, describe);
}

/**
 * REQ-032: Eqs.302/303 select e inside the genuine adaptive period, c outside.
 * Our optional hypothesis uses Sf-c and full-length
 * global horizontal irradiance for simplified bridges in both periods.
 */
export function calculateDhThermalBridgeRadiationByGroup(
  bridges: readonly LinearThermalBridge[],
  groupIds: ReadonlySet<string>,
  weather: WeatherHour,
  solarAngles: WeatherSolarAngles,
  simulationTime: Hours,
  adaptiveComfortPeriod: boolean,
  onHeadClearanceAssumption?: (bridgeId: string) => void,
  simplifiedBridgeHypothesis?: SimplifiedBridgeHypothesis,
  describe?: DescribeBridge
): Map<string, ThermalBridgeRadiationGains> {
  if (typeof adaptiveComfortPeriod !== 'boolean') throw new Error('Bridge radiation requires an explicit DH adaptive-comfort flag.');
  if (simplifiedBridgeHypothesis !== undefined && simplifiedBridgeHypothesis !== 'OWN_HYPOTHESIS:BRIDGE_SUN') {
    throw new Error('Unsupported Th-D simplified bridge hypothesis. Expected OWN_HYPOTHESIS:BRIDGE_SUN.');
  }
  return calculateBridgeRadiationByGroupForCondition(bridges, groupIds, weather, solarAngles, simulationTime,
    adaptiveComfortPeriod ? 'e' : 'c', onHeadClearanceAssumption, simplifiedBridgeHypothesis, describe);
}

function calculateBridgeRadiationByGroupForCondition(
  bridges: readonly LinearThermalBridge[],
  groupIds: ReadonlySet<string>,
  weather: WeatherHour,
  solarAngles: WeatherSolarAngles,
  simulationTime: Hours,
  condition: 'c' | 'e',
  onHeadClearanceAssumption: ((bridgeId: string) => void) | undefined,
  simplifiedBridgeHypothesis?: SimplifiedBridgeHypothesis,
  describe?: DescribeBridge
): Map<string, ThermalBridgeRadiationGains> {
  const result = new Map<string, ThermalBridgeRadiationGains>();
  for (const groupId of groupIds) result.set(groupId, { solar: watts(0), coldSky: watts(0) });
  const seen = new Set<string>();
  const bufferFactors = new Map<string, number>();
  for (const bridge of bridges) {
    if (seen.has(bridge.id))
      throw new Error(`Duplicate linear bridge ${bridge.id} would double-count radiation.`);
    seen.add(bridge.id);
    if (bridge.groupIds.length !== 1) {
      throw new Error(
        `Linear bridge ${bridge.id} requires exactly one owning thermal group for Eqs. 308/309.`
      );
    }
    const group = result.get(bridge.groupIds[0]);
    if (group === undefined) {
      throw new Error(
        `Linear bridge ${bridge.id} references unknown thermal group ${bridge.groupIds[0]} for Eqs. 308/309.`
      );
    }
    const gains = calculateBridgeRadiationForCondition(bridge, weather, solarAngles, simulationTime,
      condition, onHeadClearanceAssumption, simplifiedBridgeHypothesis, describe);
    const radiation = bridge.radiation;
    if (radiation?.mode === 'DETAILED' && radiation.exposure.kind === 'NON_SOLAR_BUFFER') {
      const { bufferId, bEtNs } = radiation.exposure;
      const previous = bufferFactors.get(bufferId);
      if (previous !== undefined && previous !== bEtNs) {
        throw new Error(
          `Non-solar buffer ${bufferId} has inconsistent authored b_et_ns across bridges.`
        );
      }
      bufferFactors.set(bufferId, bEtNs);
    }
    group.solar = watts(group.solar + gains.solar);
    group.coldSky = watts(group.coldSky + gains.coldSky);
    if (!Number.isFinite(group.solar) || !Number.isFinite(group.coldSky)) {
      throw new Error(
        `Group ${bridge.groupIds[0]} has non-finite Eq. 308/309 bridge radiation sums.`
      );
    }
  }
  return result;
}
