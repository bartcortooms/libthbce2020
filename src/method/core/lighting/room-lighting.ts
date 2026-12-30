/**
 * Explicit normal-volume office lighting locals, Annexe III §7.1.
 *
 * The project integration ratios in §7.1.2 / §7.1.3.3 are distinct from
 * ch.15's conventional occupant/equipment scenario shares (REQ-039).
 * The input explicitly distinguishes complete group-area authoring from a
 * source-attributed declared collection. Neither fills or renormalises area;
 * the latter does not certify the physical coverage of the whole group.
 */
import { c2Generic, computeC2AePae, ctrlEclEinat } from './einat.js';
import type { OfficeLamps } from './office-lamps.js';

export type RoomLightingLocalType = 'OFFICE' | 'MEETING_ROOM' | 'CIRCULATION' | 'SANITARY';

export interface RoomLightingLocal {
  readonly id: string;
  readonly type: RoomLightingLocalType;
  /** A_local / A_group, §7.1.3.6 Eq.787. */
  readonly areaRatio: number;
  /** Ratio_ecl_nat,l, §7.1.3.6.5; no conventional office value. */
  readonly daylightAccessRatio: number;
  /** The installed lamps. Summer comfort needs them. The Bbio takes conventional lamps and does not read them. */
  readonly lamps?: OfficeLamps;
}

/**
 * REQ-039: the area scope travels with the locals through every consumer.
 * Chapter 7 sums declared local contributions; it does not prescribe a
 * complement or normalization when their fractions total less than one.
 */
export type RoomLightingInput =
  | { readonly kind: 'COMPLETE_GROUP_AREA'; readonly locals: readonly RoomLightingLocal[] }
  | {
      readonly kind: 'DECLARED_LOCAL_COLLECTION';
      readonly locals: readonly RoomLightingLocal[];
      /** Attributable source for the complete declared list, not physical-area certification. */
      readonly evidenceRef: string;
    };

/**
 * @source ✅ Pre-2026 Annexe III §7.1.3.6.3 Table78, Bureaux local rows,
 * Eiref and Gest_ecl=2 C1. Same edition/values as REQ-039; this does not
 * adjudicate the later consolidated meeting-room Eiref50/500 difference.
 */
export const BUREAUX_LIGHTING_PARAMETERS = {
  OFFICE: { eiRefLux: 500, c1: 0.85 },
  MEETING_ROOM: { eiRefLux: 500, c1: 0.65 },
  CIRCULATION: { eiRefLux: 100, c1: 0.75 },
  SANITARY: { eiRefLux: 200, c1: 0.65 },
} as const satisfies Record<RoomLightingLocalType, { eiRefLux: number; c1: number }>;

/** AMB-362. How far the shares of a declared collection may add up above the whole floor, because each was rounded where it was written down. */
export const lightShareSlack = 0.005;

function validateRoom(local: RoomLightingLocal, ids: Set<string>, context: string): void {
  if (local === null || typeof local !== 'object' || typeof local.id !== 'string' || local.id.trim() === '' || ids.has(local.id)) {
    throw new Error(`${context}: each lighting local requires a unique nonempty id.`);
  }
  ids.add(local.id);
  if (typeof local.type !== 'string' || !Object.prototype.hasOwnProperty.call(BUREAUX_LIGHTING_PARAMETERS, local.type)) {
    throw new Error(`${context}, local '${local.id}': unsupported office lighting type ${String(local.type)}.`);
  }
  for (const [name, value] of [['areaRatio', local.areaRatio], ['daylightAccessRatio', local.daylightAccessRatio]] as const) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`${context}, local '${local.id}': ${name} must be explicitly finite in [0,1]; received ${String(value)}.`);
    }
  }
}

export function validateRoomLighting(
  input: RoomLightingInput | undefined,
  context: string
): asserts input is RoomLightingInput {
  if (input === null || typeof input !== 'object' || !Array.isArray(input.locals) || input.locals.length === 0) {
    throw new Error(`${context}: roomLighting requires an explicit nonempty local collection and area scope (Annexe III §7.1).`);
  }
  if (input.kind !== 'COMPLETE_GROUP_AREA' && input.kind !== 'DECLARED_LOCAL_COLLECTION') {
    throw new Error(`${context}: roomLighting requires an explicit supported area scope.`);
  }
  if (input.kind === 'DECLARED_LOCAL_COLLECTION' &&
      (typeof input.evidenceRef !== 'string' || input.evidenceRef.trim() === '')) {
    throw new Error(`${context}: a declared lighting collection requires an attributable evidenceRef.`);
  }
  const locals = input.locals;
  const ids = new Set<string>();
  let areaRatioSum = 0;
  for (const local of locals) {
    validateRoom(local, ids, context);
    areaRatioSum += local.areaRatio;
  }
  // These aggregate limits define the supported input scopes, not an extra
  // chapter-7 equation. Positive total area keeps the power-weighted reporting
  // denominator defined; individual zero-area declarations remain intact.
  // Only summation roundoff is tolerated at the unit-area boundary, and the rounding of printed shares in a declared collection (AMB-362).
  const roundoff = Number.EPSILON * locals.length;
  const most = input.kind === 'DECLARED_LOCAL_COLLECTION' ? 1 + lightShareSlack : 1 + roundoff;
  if (areaRatioSum <= 0 || areaRatioSum > most) {
    throw new Error(`${context}: lighting areaRatio total ${areaRatioSum} is outside the supported positive, non-overlapping group-area scope (0,1].`);
  }
  if (input.kind === 'COMPLETE_GROUP_AREA' && areaRatioSum < 1 - roundoff) {
    throw new Error(`${context}: lighting areaRatio values sum to ${areaRatioSum}; COMPLETE_GROUP_AREA requires a partition of 1 without normalisation.`);
  }
}

export function daylitAreaRatio(input: RoomLightingInput, context: string): number {
  validateRoomLighting(input, context);
  return input.locals.reduce((sum, local) => sum + local.areaRatio * local.daylightAccessRatio, 0);
}

/** §7.1.3.1 Eq.782 and Table78 C1, before daylight/occupation control. */
export function roomLightingBaseWPerM2(input: RoomLightingInput, context: string): number {
  validateRoomLighting(input, context);
  return input.locals.reduce((sum, local) => {
    const parameters = BUREAUX_LIGHTING_PARAMETERS[local.type];
    return sum + local.areaRatio * (2 * parameters.eiRefLux / 100) * parameters.c1;
  }, 0);
}

/**
 * §7.1.3.6 Eqs786/787: sum the locally controlled powers. Normal-volume
 * Einat(2) is shared; each local retains its §7.1.3.6.6 ratio branch.
 * @source ✅ §7.1.3.1 « Sinon »: Grad_ecl=1, fr_Grad_Ecl=1, Pecl_aux=0.
 * The returned W/m² still needs ch.15 Iecl(h) and the owning group's area.
 */
export function roomLightingControlledWPerM2(
  input: RoomLightingInput, einat2: number, context: string
): number {
  validateRoomLighting(input, context);
  if (!Number.isFinite(einat2) || einat2 < 0) {
    throw new Error(`${context}: Einat(2) must be finite and nonnegative; received ${einat2}.`);
  }
  return input.locals.reduce((sum, local) => {
    const parameters = BUREAUX_LIGHTING_PARAMETERS[local.type];
    const c2Pair = computeC2AePae({
      einat: einat2,
      ratioEclNat: local.daylightAccessRatio,
      frGradEcl: 1,
      c2: (e) => c2Generic(e, 1),
    });
    const control = ctrlEclEinat(local.daylightAccessRatio, c2Pair);
    return sum + local.areaRatio * (2 * parameters.eiRefLux / 100) * parameters.c1 * control;
  }, 0);
}
