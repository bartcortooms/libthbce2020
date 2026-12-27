/**
 * REQ-024 / AMB-026: the factors of a window with a Venetian blind, Annexe III §5.10.3.6.2. Slats at 45° belong to a blind worked by hand
 * and to an automatic one that only goes up and down. Slats that follow the sun belong to an automatic blind (AMB-212).
 */
import { validateSwComponents, type SwComponents } from './sw-components.js';
import type { WithPmLightTransmissions } from '../lighting/index.js';

/** ✅ Annexe IV Tables27/42: the six supplied profile samples at fixed45° blades. */
export type VenetianSix<T> = readonly [T, T, T, T, T, T];
export interface VenetianLightPair {
  /** @source ✅ Annexe IV Table42: global transmission. */
  readonly global: number;
  /** @source ✅ Annexe IV Table42: direct incident light transmitted diffusely. */
  readonly diffuse: number;
}
export interface VenetianDirectSample { readonly solar: SwComponents; readonly light: VenetianLightPair }
export interface VenetianAssembledCoefficients {
  /** @source ✅ Annexe IV Tables27/42, direct c-condition products at0/15/30/45/60/75°. */
  readonly direct: VenetianSix<VenetianDirectSample>;
  /** @source ✅ Annexe IV Formulas182/185: assembled diffuse solar triple. */
  readonly diffuseSolar: SwComponents;
  /** @source ✅ Annexe IV Formulas183/186: assembled reflected solar triple. */
  readonly reflectedSolar: SwComponents;
  /** @source ✅ Annexe IV Formula215: integrated diffuse luminous transmission. */
  readonly diffuseLight: number;
  /** @source ✅ Annexe IV Formula215: integrated reflected global/diffused light. */
  readonly reflectedLight: VenetianLightPair;
}
/** Products and completed bay outputs are different physical source levels. */
export type ManualVenetianOptics = {
  readonly kind: 'ASSEMBLED_BAY'; readonly coefficients: VenetianAssembledCoefficients;
  /** @source ✅ Annexe IV §§3.3.2.3.2/3.3.3.2.2: explicit contour owner. */
  readonly contourIntegration: 'INCLUDED' | 'SEPARATE_HOURLY';
  readonly source: string; readonly basis: string;
} | {
  readonly kind: 'INTRINSIC_PRODUCT';
  /** @source ✅ Annexe IV §§3.3.2.3.2/3.3.3.2.2: explicit contour owner. */
  readonly contourIntegration: 'INCLUDED' | 'SEPARATE_HOURLY';
  /** @source ✅ Annexe IV Tables27/42: six intrinsic45°-blade direct samples. */
  readonly direct: VenetianSix<VenetianDirectSample>;
  /** @source ✅ Annexe IV Formula182: intrinsic diffuse Sw1. */
  readonly diffuseSw1: number;
  /** @source ✅ Annexe IV Formula183: intrinsic reflected Sw1. */
  readonly reflectedSw1: number;
  /** @source ✅ Annexe IV Formula215: intrinsic diffuse luminous transmission. */
  readonly diffuseLight: number;
  /** @source ✅ Annexe IV Formula215: intrinsic reflected global/diffused light. */
  readonly reflectedLight: VenetianLightPair;
  /** Actual Th-Bat integration/incidence factors; no geometry or factors are inferred. */
  readonly corrections: {
    readonly solar: {
      /** @source ✅ Annexe IV §3.3.2.3.2: actual direct Fbâti solar correction. */
      readonly integrationDirect: number;
      /** @source ✅ Annexe IV §3.3.2.3.3 Table39: actual direct Fiv solar correction. */
      readonly incidenceDirect: number;
      /** @source ✅ Annexe IV §3.3.2.3.2: actual diffuse Fbâti solar correction. */
      readonly integrationDiffuse: number;
      /** @source ✅ Annexe IV §3.3.2.3.3 Table39: actual diffuse Fiv solar correction. */
      readonly incidenceDiffuse: number;
    };
    readonly light: {
      /** @source ✅ Annexe IV §3.3.3.2.2: actual direct Fbâti luminous correction. */
      readonly integrationDirect: number;
      /** @source ✅ Annexe IV §3.3.3.2.3 Table52: actual direct Friv luminous correction. */
      readonly incidenceDirect: number;
      /** @source ✅ Annexe IV §3.3.3.2.2: actual diffuse Fbâti luminous correction. */
      readonly integrationDiffuse: number;
      /** @source ✅ Annexe IV §3.3.3.2.3 Table52: actual diffuse Friv luminous correction. */
      readonly incidenceDiffuse: number;
    };
  };
  readonly source: string; readonly basis: string;
};

/** All factors of the window for one position of the slats and one height of the sun. */
export interface VenetianPosition {
  /** @source ✅ Annexe III §5.10.3.6.2.3 Eq213: E90° direct solar triple. */
  readonly directSolar: SwComponents;
  /** @source ✅ Annexe III Eq213: E90° diffuse solar triple. */
  readonly diffuseSolar: SwComponents;
  /** @source ✅ Annexe III Eq213: E90° reflected solar triple. */
  readonly reflectedSolar: SwComponents;
  /** @source ✅ Annexe III Eq213/227: E90° direct luminous global/diffused pair. */
  readonly directLight: VenetianLightPair;
  /** @source ✅ Annexe III Eq213: E90° diffuse luminous transmission. */
  readonly diffuseLight: number;
  /** @source ✅ Annexe III Eq213/229: E90° reflected luminous global/diffused pair. */
  readonly reflectedLight: VenetianLightPair;
}

/** Actual completed e-condition bay at source-fixed90° blades; no C45° reuse. */
export interface ManualVenetianThDOptics extends VenetianPosition {
  readonly kind: 'ASSEMBLED_BAY';
  /** @source ✅ Annexe IV §§3.3.2.3.2/3.3.3.2.2: explicit contour owner. */
  readonly contourIntegration: 'INCLUDED' | 'SEPARATE_HOURLY';
  readonly source: string;
  readonly basis: string;
}

/**
 * ✅ Annexe III §5.10.3.6.2, p. 234: slats that follow the sun stand at 90° minus its corrected height. So each of the heights 0, 15, 30,
 * 45, 60 and 75° has its own position of the slats, 90, 75, 60, 45, 30 and 15°, also for diffuse and reflected light. Conditions c.
 */
export interface SunTrackingVenetianOptics {
  readonly kind: 'SUN_TRACKING_BAY';
  readonly heights: VenetianSix<VenetianPosition>;
  readonly contourIntegration: 'INCLUDED' | 'SEPARATE_HOURLY';
  readonly source: string;
  readonly basis: string;
}
export type VenetianOptics = ManualVenetianOptics | SunTrackingVenetianOptics;

const positionFields = ['directSolar', 'diffuseSolar', 'reflectedSolar', 'directLight', 'diffuseLight', 'reflectedLight'] as const;
function checkedPosition(input: VenetianPosition, name: string): ReturnType<typeof resolveManualVenetianOptics> {
  for (const [stream, components] of [['direct', input.directSolar], ['diffuse', input.diffuseSolar], ['reflected', input.reflectedSolar]] as const) {
    fields(components, ['sw1', 'sw2', 'sw3'], `${name} ${stream} solar`);
    validateSwComponents(components, `Manual Venetian ${name} ${stream} solar`);
  }
  const direct = light(input.directLight, `${name} direct light`);
  const reflected = light(input.reflectedLight, `${name} reflected light`);
  return { directSolar: { ...input.directSolar }, diffuseSolar: { ...input.diffuseSolar }, reflectedSolar: { ...input.reflectedSolar },
    // ✅ JORF Eqs227/229: global equals direct-direct plus direct-diffuse.
    light: { tliiApDir: direct.global - direct.diffuse, tlidApDir: direct.diffuse,
      tldApDif: fraction(input.diffuseLight, `${name} diffuse light`),
      tliiApRef: reflected.global - reflected.diffuse, tlidApRef: reflected.diffuse } };
}

/** ✅ Annexe III Eq213: completed E90° products are profile-independent. */
export function prepareManualVenetianThDOptics(input: ManualVenetianThDOptics): ReturnType<typeof resolveManualVenetianOptics> {
  if (!input || typeof input !== 'object' || input.kind !== 'ASSEMBLED_BAY' ||
      typeof input.source !== 'string' || !input.source.trim() || typeof input.basis !== 'string' || !input.basis.trim()) {
    throw new Error('Manual Venetian Th-D requires actual assembled E90° products with source and basis.');
  }
  fields(input, ['kind', ...positionFields, 'contourIntegration', 'source', 'basis'], 'Th-D E90° declaration');
  if (input.contourIntegration !== 'INCLUDED' && input.contourIntegration !== 'SEPARATE_HOURLY') {
    throw new Error('Manual Venetian Th-D requires explicit contourIntegration ownership.');
  }
  return checkedPosition(input, 'Th-D');
}

/** The six positions of slats that follow the sun, checked. */
export function prepareSunTrackingOptics(input: SunTrackingVenetianOptics): VenetianSix<ReturnType<typeof resolveManualVenetianOptics>> {
  fields(input, ['kind', 'heights', 'contourIntegration', 'source', 'basis'], 'sun-tracking declaration');
  if (!input.source?.trim() || !input.basis?.trim()) throw new Error('Manual Venetian requires explicit source and basis.');
  if (input.contourIntegration !== 'INCLUDED' && input.contourIntegration !== 'SEPARATE_HOURLY') throw new Error('Manual Venetian requires explicit contourIntegration ownership.');
  if (!Array.isArray(input.heights) || input.heights.length !== 6) throw new Error('Slats that follow the sun require the factors at six heights: 0, 15, 30, 45, 60 and 75°.');
  return [0, 1, 2, 3, 4, 5].map(index => {
    const position = input.heights[index]!;
    fields(position, positionFields, `position ${index}`);
    return checkedPosition(position, `position ${index}`);
  }) as unknown as ReturnType<typeof prepareSunTrackingOptics>;
}

/** The two of the six heights around a profile angle, and the weight of the upper one. */
function between(profileDegrees: number): { index: number; next: number; weight: number } {
  if (!Number.isFinite(profileDegrees) || profileDegrees < 0 || profileDegrees > 90) throw new Error('Active manual Venetian direct incidence requires actual profile within0..90°; geometry is never clamped.');
  const index = profileDegrees >= 75 ? 5 : Math.floor(profileDegrees / 15);
  return { index, next: Math.min(index + 1, 5), weight: index === 5 ? 0 : (profileDegrees - index * 15) / 15 };
}

/** 🔧 AMB-212. A straight line between two heights, for every factor because the slats turn. From 75° up the slats stay at 15°. */
export function resolveSunTrackingOptics(heights: ReturnType<typeof prepareSunTrackingOptics>, profileDegrees: number): ReturnType<typeof resolveManualVenetianOptics> {
  const { index, next, weight } = between(profileDegrees), lower = heights[index]!, upper = heights[next]!;
  const mix = <T extends object>(a: T, b: T) => Object.fromEntries(Object.entries(a).map(([key, value]) =>
    [key, (1 - weight) * value + weight * (b as Record<string, number>)[key]!])) as T;
  return { directSolar: mix(lower.directSolar, upper.directSolar), diffuseSolar: mix(lower.diffuseSolar, upper.diffuseSolar),
    reflectedSolar: mix(lower.reflectedSolar, upper.reflectedSolar), light: mix(lower.light, upper.light) };
}

/**
 * The corrected height of the sun that sets slats which follow it, in degrees (Eqs. 4 to 6, p. 40). It counts without direct sunlight too.
 * 🔧 AMB-212: 90° when the sun is behind the window, and 0° when it is below the horizon.
 */
export function slatProfileDegrees(solarHeight: number, solarAzimuth: number, bayAzimuth: number): number {
  if (Math.cos(solarAzimuth - bayAzimuth) <= 0) return 90;
  return Math.max(0, manualVenetianProfileDegrees(solarHeight, solarAzimuth, bayAzimuth));
}

function fraction(value: number, name: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`Manual Venetian ${name} requires an explicit finite fraction within[0,1].`);
  return value;
}
function fields(value: object, allowed: readonly string[], name: string): void {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !allowed.includes(key))) {
    throw new Error(`Manual Venetian ${name} contains missing or unsupported fields.`);
  }
}
function light(value: VenetianLightPair, name: string): VenetianLightPair {
  if (!value || typeof value !== 'object') throw new Error(`Manual Venetian ${name} requires global and diffused transmission.`);
  fields(value, ['global', 'diffuse'], name);
  const global = fraction(value.global, `${name}.global`), diffuse = fraction(value.diffuse, `${name}.diffuse`);
  if (diffuse > global) throw new Error(`Manual Venetian ${name}: diffused transmission cannot exceed global transmission.`);
  return { global, diffuse };
}
function directSamples(value: VenetianSix<VenetianDirectSample>): VenetianSix<VenetianDirectSample> {
  if (!Array.isArray(value) || value.length !== 6) throw new Error('Manual Venetian requires exactly six actual0/15/30/45/60/75° direct samples.');
  for (let index = 0; index < 6; index++) {
    if (!Object.hasOwn(value, index)) throw new Error(`Manual Venetian sample${index} is missing.`);
  }
  return value.map((sample, index) => {
    if (!sample || typeof sample !== 'object') throw new Error(`Manual Venetian sample${index} is missing.`);
    fields(sample, ['solar', 'light'], `sample${index}`);
    fields(sample.solar, ['sw1', 'sw2', 'sw3'], `sample${index}.solar`);
    return { solar: validateSwComponents(sample.solar, `Manual Venetian sample${index}`), light: light(sample.light, `sample${index}.light`) };
  }) as unknown as VenetianSix<VenetianDirectSample>;
}
function scaledSolar(value: SwComponents, factor: number): SwComponents {
  return { sw1: value.sw1 * factor, sw2: value.sw2 * factor, sw3: value.sw3 * factor };
}
function scaledLight(value: VenetianLightPair, factor: number): VenetianLightPair {
  return { global: value.global * factor, diffuse: value.diffuse * factor };
}

/** ✅ Annexe IV Formulas181–186/214–215. Assembly is applied once, before hourly lookup. */
export function prepareManualVenetianOptics(input: ManualVenetianOptics): VenetianAssembledCoefficients {
  if (!input || typeof input !== 'object' || typeof input.source !== 'string' || !input.source.trim() ||
      typeof input.basis !== 'string' || !input.basis.trim()) throw new Error('Manual Venetian requires explicit source and basis.');
  if (input.contourIntegration !== 'INCLUDED' && input.contourIntegration !== 'SEPARATE_HOURLY') throw new Error('Manual Venetian requires explicit contourIntegration ownership.');
  let assembled: VenetianAssembledCoefficients;
  if (input.kind === 'ASSEMBLED_BAY') {
    fields(input, ['kind', 'coefficients', 'contourIntegration', 'source', 'basis'], 'assembled declaration');
    assembled = input.coefficients;
  } else if (input.kind === 'INTRINSIC_PRODUCT') {
    fields(input, ['kind', 'contourIntegration', 'direct', 'diffuseSw1', 'reflectedSw1', 'diffuseLight', 'reflectedLight', 'corrections', 'source', 'basis'], 'intrinsic declaration');
    const samples = directSamples(input.direct);
    if (!input.corrections?.solar || !input.corrections?.light) throw new Error('Manual Venetian intrinsic products require actual solar and luminous integration/incidence corrections.');
    fields(input.corrections, ['solar', 'light'], 'corrections');
    for (const [name, correction] of Object.entries(input.corrections)) {
      fields(correction, ['integrationDirect', 'integrationDiffuse', 'incidenceDirect', 'incidenceDiffuse'], `${name} corrections`);
      if (input.contourIntegration === 'SEPARATE_HOURLY' && (correction.integrationDirect !== 1 || correction.integrationDiffuse !== 1)) {
        throw new Error('Manual Venetian SEPARATE_HOURLY contour requires explicitly entered neutral integration factors1 (Annexe IV §§3.3.2.3.2/3.3.3.2.2).');
      }
    }
    const corrections = (values: typeof input.corrections.solar, direction: 'Direct' | 'Diffuse', name: string) =>
      fraction(values[`integration${direction}`], `${name}.integration${direction}`) *
      fraction(values[`incidence${direction}`], `${name}.incidence${direction}`);
    const solarDirect = corrections(input.corrections.solar, 'Direct', 'solar');
    const solarDiffuse = corrections(input.corrections.solar, 'Diffuse', 'solar');
    const lightDirect = corrections(input.corrections.light, 'Direct', 'light');
    const lightDiffuse = corrections(input.corrections.light, 'Diffuse', 'light');
    // ✅ Formulas185/186 average INTRINSIC Sw2/Sw3, then apply diffuse corrections.
    const meanSw2 = samples.reduce((sum, sample) => sum + sample.solar.sw2, 0) / 6;
    const meanSw3 = samples.reduce((sum, sample) => sum + sample.solar.sw3, 0) / 6;
    assembled = {
      direct: samples.map(sample => ({ solar: scaledSolar(sample.solar, solarDirect), light: scaledLight(sample.light, lightDirect) })) as unknown as VenetianSix<VenetianDirectSample>,
      diffuseSolar: { sw1: fraction(input.diffuseSw1, 'diffuseSw1') * solarDiffuse, sw2: meanSw2 * solarDiffuse, sw3: meanSw3 * solarDiffuse },
      reflectedSolar: { sw1: fraction(input.reflectedSw1, 'reflectedSw1') * solarDiffuse, sw2: meanSw2 * solarDiffuse, sw3: meanSw3 * solarDiffuse },
      diffuseLight: fraction(input.diffuseLight, 'diffuseLight') * lightDiffuse,
      reflectedLight: scaledLight(light(input.reflectedLight, 'reflectedLight'), lightDiffuse),
    };
  } else throw new Error('Manual Venetian optics require INTRINSIC_PRODUCT or ASSEMBLED_BAY source level.');
  if (!assembled || typeof assembled !== 'object') throw new Error('Manual Venetian assembled coefficients are missing.');
  fields(assembled, ['direct', 'diffuseSolar', 'reflectedSolar', 'diffuseLight', 'reflectedLight'], 'assembled coefficients');
  fields(assembled.diffuseSolar, ['sw1', 'sw2', 'sw3'], 'diffuse solar');
  fields(assembled.reflectedSolar, ['sw1', 'sw2', 'sw3'], 'reflected solar');
  return {
    direct: directSamples(assembled.direct),
    diffuseSolar: validateSwComponents(assembled.diffuseSolar, 'Manual Venetian diffuse solar'),
    reflectedSolar: validateSwComponents(assembled.reflectedSolar, 'Manual Venetian reflected solar'),
    diffuseLight: fraction(assembled.diffuseLight, 'assembled diffuse light'),
    reflectedLight: light(assembled.reflectedLight, 'assembled reflected light'),
  };
}

/** ✅ Annexe III §3.2.3.1 Eqs5–6; angles are actual Annex radians, without sign changes. */
export function manualVenetianProfileDegrees(solarHeight: number, solarAzimuth: number, bayAzimuth: number): number {
  if (![solarHeight, solarAzimuth, bayAzimuth].every(Number.isFinite)) throw new Error('Manual Venetian profile requires finite actual solar and bay angles.');
  return 180 / Math.PI * Math.atan(Math.tan(solarHeight) / Math.cos(solarAzimuth - bayAzimuth));
}

/**
 * 🔧 Interpolate linearly between six samples. For angles from 75° through
 * 90°, use the final sample. This applies the Th-Bat correction tables’
 * no-extrapolation rule by analogy to Venetian blinds.
 */
export function resolveManualVenetianOptics(input: VenetianAssembledCoefficients, profileDegrees: number): {
  readonly directSolar: SwComponents; readonly diffuseSolar: SwComponents; readonly reflectedSolar: SwComponents;
  readonly light: WithPmLightTransmissions;
} {
  const { index, next, weight } = between(profileDegrees);
  const lower = input.direct[index], upper = input.direct[next];
  const blend = (a: number, b: number) => (1 - weight) * a + weight * b;
  const global = blend(lower.light.global, upper.light.global), diffuse = blend(lower.light.diffuse, upper.light.diffuse);
  // ✅ Original JORF Eqs227/229: global = direct-direct + direct-diffuse.
  // The supplied diffused part is subtracted once to obtain the direct-direct part.
  return {
    directSolar: { sw1: blend(lower.solar.sw1, upper.solar.sw1), sw2: blend(lower.solar.sw2, upper.solar.sw2), sw3: blend(lower.solar.sw3, upper.solar.sw3) },
    diffuseSolar: input.diffuseSolar, reflectedSolar: input.reflectedSolar,
    light: { tliiApDir: global - diffuse, tlidApDir: diffuse, tldApDif: input.diffuseLight,
      tliiApRef: input.reflectedLight.global - input.reflectedLight.diffuse, tlidApRef: input.reflectedLight.diffuse },
  };
}
