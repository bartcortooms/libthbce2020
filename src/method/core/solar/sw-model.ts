import { watts, Watts } from '../../utils/units.js';

/**
 * Spec scaffolding for Sw-based solar split (Annex III Eqs. 219–221).
 * Activated only when Sw datasets are present and feature flag enabled.
 */

export interface SwDirectional {
  // Optional dataset kind indicator per Annex III mode mapping
  // 'e' = Th‑D (été), 'c' = Th‑B/Th‑C (conso). Required to apply Bbio mapping.
  kind?: 'e' | 'c';
  // PM type for directional equalization (volet/store enroulable allow Swap fallback)
  pmType?: string;

  // Shortwave component (1): direct, diffuse, reflected
  Sw1sp?: number; // without PM (sp)
  Sw1ap?: number; // with PM (ap), global - for Type-PM 1/2 fallback per Eq. 214/217
  Sw1ap_dir?: number; // with PM (ap), direct
  Sw1ap_dif?: number; // with PM, diffuse
  Sw1ap_ref?: number; // with PM, reflected

  // Longwave+convective component (2)
  Sw2sp?: number;
  Sw2ap?: number; // with PM (ap), global - for Type-PM 1/2 fallback
  Sw2ap_dir?: number;
  Sw2ap_dif?: number;
  Sw2ap_ref?: number;

  // Ventilated layer component (3)
  Sw3sp?: number;
  Sw3ap?: number; // often zero for many glazing types
}

export function computeFsFromSw(
  incident: { direct: number; diffuse: number; reflected?: number; total: number },
  area: number,
  sw: SwDirectional,
  rprot: number,
  bsolaire: number = 1, // Per Annex III Eq. 219-221, defaults to 1 if not specified
  flf: number = 0 // Per specification, flf is conventionally 0
): { Fs1: Watts; Fs2: Watts; Fs3: Watts; total: Watts } | undefined {
  if (!isFinite(area) || area <= 0) return undefined;
  if (!isFinite(incident.total) || incident.total < 0) return undefined;
  if (!isFinite(rprot) || rprot < 0 || rprot > 1) return undefined;
  if (!isFinite(bsolaire) || bsolaire < 0 || bsolaire > 1) return undefined;
  if (!isFinite(flf) || flf < 0 || flf > 1) return undefined;

  // Without PM (sp)
  const Sw1sp = sw.Sw1sp;
  const Sw2sp = sw.Sw2sp;
  const Sw3sp = sw.Sw3sp;

  // With PM (ap), directional - with Type-PM 1/2 equalization fallback
  let Sw1ap_dir = sw.Sw1ap_dir;
  let Sw1ap_dif = sw.Sw1ap_dif;
  let Sw1ap_ref = sw.Sw1ap_ref;
  let Sw2ap_dir = sw.Sw2ap_dir;
  let Sw2ap_dif = sw.Sw2ap_dif;
  let Sw2ap_ref = sw.Sw2ap_ref;
  const Sw3ap = sw.Sw3ap;

  // For Type-PM 1/2 (volets/stores enroulables), apply Eq. 214/217 equalization
  // when directional components are missing but global Swap is provided
  const pmType = sw.pmType?.toLowerCase() || '';
  const isTypePM12 = pmType.includes('volet') || (pmType.includes('store') && !pmType.includes('venitien'));

  if (isTypePM12) {
    // Eq. 217: For Type-PM 1/2, ap_dir = ap_dif = ap_ref = Swap
    if (sw.Sw1ap !== undefined && (Sw1ap_dir === undefined || Sw1ap_dif === undefined || Sw1ap_ref === undefined)) {
      Sw1ap_dir = sw.Sw1ap;
      Sw1ap_dif = sw.Sw1ap;
      Sw1ap_ref = sw.Sw1ap;
    }
    if (sw.Sw2ap !== undefined && (Sw2ap_dir === undefined || Sw2ap_dif === undefined || Sw2ap_ref === undefined)) {
      Sw2ap_dir = sw.Sw2ap;
      Sw2ap_dif = sw.Sw2ap;
      Sw2ap_ref = sw.Sw2ap;
    }
  }

  // Guard: require at least Sw1sp and ap components to compute Fs1
  if (
    Sw1sp === undefined ||
    Sw1ap_dir === undefined ||
    Sw1ap_dif === undefined ||
    Sw1ap_ref === undefined
  )
    return undefined;

  // Spec convex blend per Eq. 219 for component 1
  // Fs1,b = Ab * bsolaire,b * (1 - flf,b) * [(1 - Rprot) * ... + Rprot * ...]
  const Isr = incident.direct; // direct
  const Idif = incident.diffuse; // diffuse
  const Iref = incident.reflected ?? 0; // reflected (optional)
  const base1 = Sw1sp * incident.total;
  const with1 = Sw1ap_dir * Isr + Sw1ap_dif * Idif + Sw1ap_ref * Iref;
  const Fs1w = area * bsolaire * (1 - flf) * ((1 - rprot) * base1 + rprot * with1);

  // Component 2 (Eq. 220) – require Sw2sp and ap terms
  // Fs2,b = Ab * bsolaire,b * (1 - flf,b) * [(1 - Rprot) * ... + Rprot * ...]
  if (Sw2sp === undefined || Sw2ap_dir === undefined || Sw2ap_dif === undefined || Sw2ap_ref === undefined)
    return undefined;
  const base2 = Sw2sp * incident.total;
  const with2 = Sw2ap_dir * Isr + Sw2ap_dif * Idif + Sw2ap_ref * Iref;
  const Fs2w = area * bsolaire * (1 - flf) * ((1 - rprot) * base2 + rprot * with2);

  // Component 3 (Eq. 221) – ventilated layer – often zero; require both sp/ap if used
  // Fs3,b = Ab * bsolaire,b * (1 - flf,b) * [(1 - Rprot) * ... + Rprot * ...]
  if (Sw3sp === undefined || Sw3ap === undefined) return undefined;
  const base3 = Sw3sp * incident.total;
  const with3 = Sw3ap * incident.total;
  const Fs3w = area * bsolaire * (1 - flf) * ((1 - rprot) * base3 + rprot * with3);

  return {
    Fs1: watts(Fs1w),
    Fs2: watts(Fs2w),
    Fs3: watts(Fs3w),
    total: watts(Fs1w + Fs2w + Fs3w),
  };
}

/**
 * Bbio mapping (Annex III Eq. 215–216):
 * - From an 'e' dataset (Th‑D) to 'c' for Bbio: Swsp-c,b = Swsp-e,b − 0.1 (clamped to [0,1]); Swap unchanged.
 * - We distribute the −0.1 reduction proportionally across (Sw1sp, Sw2sp, Sw3sp) to preserve component shares.
 * - If inputs lack any sp component values, returns undefined (guard – no defaults).
 */
export function mapSwForBbio(sw: SwDirectional): SwDirectional | undefined {
  const kind = sw.kind;
  if (kind === 'c') return sw; // Already in consumption form
  if (kind !== 'e') return undefined; // Unknown kind – caller must decide fallback

  const s1 = sw.Sw1sp ?? undefined;
  const s2 = sw.Sw2sp ?? undefined;
  const s3 = sw.Sw3sp ?? undefined;
  if (s1 === undefined || s2 === undefined || s3 === undefined) return undefined;

  const total = s1 + s2 + s3;
  if (!isFinite(total) || total <= 0) return undefined;

  const target = Math.max(0, Math.min(1, total - 0.1));
  const factor = target / total;

  const mapped: SwDirectional = {
    ...sw,
    kind: 'c',
    Sw1sp: Math.max(0, s1 * factor),
    Sw2sp: Math.max(0, s2 * factor),
    Sw3sp: Math.max(0, s3 * factor),
    // ap directional components unchanged per Eq. 216
  };
  return mapped;
}
