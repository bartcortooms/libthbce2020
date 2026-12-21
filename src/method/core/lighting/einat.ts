/**
 * REQ-028: Conventional natural-illuminance chain (Einat → C2) for lighting.
 *
 * Annexe III arrêté du 4 août 2021 (Th-BCE 2020):
 * - §5.10.3.8.1/§5.10.3.8.2  luminous transmission rates + fluxes FIt1/2/3
 *   (Eq. 225–234)
 * - §7.1.3.3                 Aeclnat (group surface with daylight access)
 * - §7.1.3.4                 Einat and the K1vn/K2vn/K3vn constants (Eq. 785)
 * - §7.1.3.5                 autonomie en lumière naturelle (Eq. 786)
 * - §7.1.3.6.2               residential procedure + residential C2 curve
 *                            (Tableau 80 as instantiated, Figure 86)
 * - §7.1.3.6.4               CTRLecl_einat
 * - §7.1.3.6.6               C2ae/C2pae algorithm + generic Tableau 80
 * - §7.1.1.3.5 + §7.1.2      conventional values (RgrA,At, reflectances,
 *                            form factors, Seuil_auto_lumi)
 *
 * AMB-011. The bay fluxes and conventional coefficients above determine the
 * residential daylight response. A window-to-floor ratio alone is insufficient.
 */

import {
  RESIDENTIAL_LIGHTING_MATRIX,
  getDayType,
  isVacationDay,
} from '../internal-gains/schedule-matrices.js';

// ---------------------------------------------------------------------------
// Conventional values
// ---------------------------------------------------------------------------

/**
 * ✅ §7.1.1.3.5 "Valeurs conventionnelles": ratio de la surface totale des
 * parois du groupe à la surface utile du groupe RgrA,At, fixé à 4,5.
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.1.3, Valeurs conventionnelles.
 * RgrA,At=4.5, dimensionless total-wall/useful-area ratio for the daylight calculation.
 */
export const RGR_A_AT = 4.5;

/**
 * ✅ §7.1.2 nomenclature — coefficients de réflexion lumineuse des parois,
 * locaux de volume normal (indice _pv, "petit volume"):
 *   Roplafond_pv = 0,7 ; Romurs_pv = 0,5 ; Rosol_pv = 0,2 ;
 *   Rmursol_pv (ratio surface des murs / surface du sol) = 2,5
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.2: normal-volume luminous coefficients.
 * Rosol_pv=.2, Romurs_pv=.5, Roplafond_pv=.7, Rmursol_pv=2.5; dimensionless, not heat emissivities.
 */
export const REFLECTANCES_PV = {
  rosol: 0.2,
  romurs: 0.5,
  roplafond: 0.7,
  rmursol: 2.5,
} as const;

/**
 * ✅ §7.1.2 nomenclature — locaux de grand volume (indice _gv):
 *   Roplafond_gv = 0,5 ; Romurs_gv = 0,5 ; Rosol_gv = 0,2 ; Rmursol_gv = 0,5
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.2: grand-volume luminous coefficients.
 * Rosol_gv=.2, Romurs_gv=.5, Roplafond_gv=.5, Rmursol_gv=.5; dimensionless, not heat emissivities.
 */
export const REFLECTANCES_GV = {
  rosol: 0.2,
  romurs: 0.5,
  roplafond: 0.5,
  rmursol: 0.5,
} as const;

/**
 * ✅ §7.1.2 nomenclature — facteurs de forme:
 *   FFbpu   = 0,8 (baie ↔ plan utile, éclairants de toiture uniformes)
 *   FFplpu  = 0,9 (plafond ↔ plan utile, éclairants de toiture uniformes)
 *   FFbpu_h = 0,4 (baie ↔ plan utile, éclairants verticaux/horizontaux)
 *   FFplpu_h = 0,8 (plafond ↔ plan utile, éclairants verticaux/horizontaux)
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.2: dimensionless luminous form factors.
 * Type_baie1: FFbpu=.8, FFplpu=.9; other types0/2: FFbpu_h=.4, FFplpu_h=.8.
 */
export const FORM_FACTORS = {
  ffbpu: 0.8,
  ffplpu: 0.9,
  ffbpuH: 0.4,
  ffplpuH: 0.8,
} as const;

/** ✅ §7.1.2 nomenclature — Seuil_auto_lumi, conventional value 300 lux. */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.2: Seuil_auto_lumi=300 lux.
 * Daylight-autonomy reporting threshold (§7.1.3.5), distinct from C2 control points.
 */
export const SEUIL_AUTO_LUMI_LUX = 300;

/**
 * ✅ §5.10.3.8.2 Eq. 234 — second (anti-glare) protection mobile,
 * conventional luminous transmissions:
 *   Tli2,b = 0,1 ; Tlid2,b = 0,1
 * The §5.10.2 nomenclature gives Tlii2,b = 0 ("le rayonnement direct est
 * transmis à travers la seconde protection mobile uniquement sous forme
 * diffuse"), consistent with Tlii2 = Tli2 − Tlid2 = 0 (Eq. 230).
 */
export const TLI2 = 0.1;
export const TLID2 = 0.1;
export const TLII2 = TLI2 - TLID2; // = 0

/**
 * ✅ §7.1.3.6.2 — residential (habitation) conventional lighting parameters:
 *   Pecl_tot = 1 W/m² (also Eq. 781 for Th-B, REQ-008); Pecl_aux = 0 W/m²;
 *   Ratio_ecl_nat = 1; Gest_ecl = 1; C1 = 0,9 (interrupteur seul);
 *   Grad_ecl = 1; fr_Grad_Ecl = 0 (§7.1.3.1).
 * §7.1.1 explicitly covers B, C and D; the residential §7.1.3.6.2 repeats
 * the 1 W/m² rule independently of the Th-B power subsection.
 */
export const RESIDENTIAL_PECL_TOT_W_PER_M2 = 1;
export const RESIDENTIAL_PECL_AUX_W_PER_M2 = 0;
export const RESIDENTIAL_C1 = 0.9;
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.3.6.2: habitation Ratio_ecl_nat=1.
 * Dimensionless conventional daylight-access fraction, not a geometry inference.
 */
export const RESIDENTIAL_RATIO_ECL_NAT = 1;
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.3.1 and §7.1.2: habitation fr_Grad_Ecl=0.
 * Dimensionless code0 denotes residential non-fractioned management; not fractioned code2.
 */
export const RESIDENTIAL_FR_GRAD_ECL = 0;

/**
 * ✅ §7.1.3.7 — apports récupérables dus à l'éclairage:
 *   Crec_ecl_conv = 0,5 ; Crec_ecl_rad = 0,5 ; Crec_ecl_non_emis = 0
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.3.7: Crec_ecl_conv=0.5.
 * Dimensionless convective recovery fraction of group lighting consumption, not a luminous reflectance.
 */
export const CREC_ECL_CONV = 0.5;
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.3.7: Crec_ecl_rad=0.5.
 * Dimensionless radiative recovery fraction of group lighting consumption, not a luminous reflectance.
 */
export const CREC_ECL_RAD = 0.5;
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.3.7: Crec_ecl_non_emis=0.
 * Dimensionless unrecovered lighting-energy fraction; no additional recovery post.
 */
export const CREC_ECL_NON_EMIS = 0;

/** ✅ §7.1.3.6.6 conventions: Ei_min = 100; Part_resid_grad = 0,15. */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.3.6.6: Ei_min=100 lux.
 * Minimum natural illuminance convention in the generic C2 reference-point construction.
 */
export const EI_MIN_LUX = 100;
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §7.1.3.6.6: Part_resid_grad=0.15.
 * Dimensionless residual lighting fraction under automatic constant-illuminance dimming.
 */
export const PART_RESID_GRAD = 0.15;

// ---------------------------------------------------------------------------
// K constants (§7.1.3.4)
// ---------------------------------------------------------------------------

export interface KConstants {
  k1: number;
  k2: number;
  k3: number;
}

/**
 * ✅ §7.1.3.4 — K-constant expressions (identical structure for vn/gv/gvu,
 * differing only in reflectance set and form factors). Transcription for
 * the type-2 (VN) case:
 *
 *   Romoyen = (Rosol_pv + Rmursol_pv·Romurs_pv + Roplafond_pv) / (2 + Rmursol_pv)
 *   K1vn = Rosol_pv/RgrA,At · Romoyen/(1−Romoyen)
 *   K2vn = FFbpu_h + 1/RgrA,At · Romoyen/(1−Romoyen)
 *   K3vn = Roplafond_pv·FFplpu_h + Roplafond_pv/RgrA,At · Romoyen/(1−Romoyen)
 */
export function computeKConstants(params: {
  rosol: number;
  romurs: number;
  roplafond: number;
  rmursol: number;
  /** Form factor baie ↔ plan utile (FFbpu_h for VN/GV; FFbpu for GVU) */
  ffBaiePlanUtile: number;
  /** Form factor plafond ↔ plan utile (FFplpu_h for VN/GV; FFplpu for GVU) */
  ffPlafondPlanUtile: number;
  rgrAAt: number;
}): KConstants {
  const { rosol, romurs, roplafond, rmursol, ffBaiePlanUtile, ffPlafondPlanUtile, rgrAAt } = params;
  const romoyen = (rosol + rmursol * romurs + roplafond) / (2 + rmursol);
  const inter = (romoyen / (1 - romoyen)) / rgrAAt;
  return {
    k1: rosol * inter,
    k2: ffBaiePlanUtile + inter,
    k3: roplafond * ffPlafondPlanUtile + roplafond * inter,
  };
}

/**
 * K1vn/K2vn/K3vn — normal-volume locals, Type_baie = 2 (the only case for
 * residential). ✅ derived from ✅ inputs:
 *   Romoyen = 2,15/4,5 = 0,47778; Romoyen/(1−Romoyen)/4,5 = 0,20331
 *   K1vn ≈ 0,04066; K2vn ≈ 0,60331; K3vn ≈ 0,70232
 */
/**
 * @source ✅ Evaluated Arrêté du 4 août 2021, Annexe III §7.1.3.4, K1vn/K2vn/K3vn expressions.
 * Dimensionless Type_baie2 coefficients from REFLECTANCES_PV, FFbpu_h/FFplpu_h and RgrA,At; no fitted values.
 */
export const K_VN: KConstants = computeKConstants({
  ...REFLECTANCES_PV,
  ffBaiePlanUtile: FORM_FACTORS.ffbpuH,
  ffPlafondPlanUtile: FORM_FACTORS.ffplpuH,
  rgrAAt: RGR_A_AT,
});

/** K1gv/K2gv/K3gv — grand volume, Type_baie = 0 (uses FFbpu_h/FFplpu_h). */
/**
 * @source ✅ Evaluated Arrêté du 4 août 2021, Annexe III §7.1.3.4, K1gv/K2gv/K3gv expressions.
 * Dimensionless Type_baie0 coefficients from REFLECTANCES_GV, FFbpu_h/FFplpu_h and RgrA,At; no fitted values.
 */
export const K_GV: KConstants = computeKConstants({
  ...REFLECTANCES_GV,
  ffBaiePlanUtile: FORM_FACTORS.ffbpuH,
  ffPlafondPlanUtile: FORM_FACTORS.ffplpuH,
  rgrAAt: RGR_A_AT,
});

/** K1gvu/K2gvu/K3gvu — grand volume uniforme, Type_baie = 1 (FFbpu/FFplpu). */
/**
 * @source ✅ Evaluated Arrêté du 4 août 2021, Annexe III §7.1.3.4, K1gvu/K2gvu/K3gvu expressions.
 * Dimensionless Type_baie1 coefficients from REFLECTANCES_GV, FFbpu/FFplpu and RgrA,At; no fitted values.
 */
export const K_GVU: KConstants = computeKConstants({
  ...REFLECTANCES_GV,
  ffBaiePlanUtile: FORM_FACTORS.ffbpu,
  ffPlafondPlanUtile: FORM_FACTORS.ffplpu,
  rgrAAt: RGR_A_AT,
});

// ---------------------------------------------------------------------------
// Luminous fluxes per baie (§5.10.3.8, Eq. 225–234)
// ---------------------------------------------------------------------------

/**
 * Luminous transmission rates of the bare baie (sans protection mobile).
 * ✅ §5.10.3.8.1:
 *   Tl_sp,b  = Tlii_sp,b + Tlid_sp,b     (Eq. 225)
 *   Tld_sp,b = Tli_sp,b                  (Eq. 226 — diffuse incident)
 * For a non-diffusing baie ("baie n'est pas diffusante", §5.10.3.8.2 note),
 * Tlid_sp,b = 0, hence Tlii_sp,b = Tl_sp,b.
 */
export interface BareLightTransmissions {
  /** Tlii_sp,b — direct incident transmitted as direct */
  tliiSp: number;
  /** Tlid_sp,b — direct incident transmitted as diffuse (0 if non-diffusing) */
  tlidSp: number;
  /** Tld_sp,b — diffuse incident transmission (= Tli_sp,b, Eq. 226) */
  tldSp: number;
}

/**
 * Luminous transmission rates with the (first) protection mobile in place.
 * ✅ §5.10.3.8.1 Eq. 227–229. These are PRODUCT data (no conventional value
 * in the §5.10.2 nomenclature) — callers must fail fast when a deployed
 * protection has no declared values (see integration layer).
 */
export interface WithPmLightTransmissions {
  /** Tlii_ap_dir,b — direct incident transmitted as direct */
  tliiApDir: number;
  /** Tlid_ap_dir,b — direct incident transmitted as diffuse */
  tlidApDir: number;
  /** Tld_ap_dif,b — diffuse incident transmission */
  tldApDif: number;
  /** Tlii_ap_ref,b — ground-reflected incident transmitted as direct */
  tliiApRef: number;
  /** Tlid_ap_ref,b — ground-reflected incident transmitted as diffuse */
  tlidApRef: number;
}

/** Assembled bay Tli_ap,b / Tlid_ap,b input for a non-venetian PM1. */
export interface NonVenetianProtectedLightTransmission {
  readonly global: number;
  readonly diffuse: number;
}

/**
 * §5.10.3.6.3 Eq. 214's luminous counterpart, read against the retained
 * JOE text where the Annexe III extraction is damaged. Given (Tli_ap,Tlid_ap)
 * it supplies (Tlii_dir,Tlid_dir,Tld_dif,Tlii_ref,Tlid_ref).
 */
export function resolveNonVenetianProtectedLightTransmissions(
  input: NonVenetianProtectedLightTransmission,
  context: string
): WithPmLightTransmissions {
  if (!Number.isFinite(input.global) || input.global < 0 || input.global > 1) {
    throw new Error(`${context}: protected Tli_ap must be finite and within [0, 1]; received ${String(input.global)}.`);
  }
  if (!Number.isFinite(input.diffuse) || input.diffuse < 0 || input.diffuse > input.global) {
    throw new Error(`${context}: protected Tlid_ap must be finite, within [0, Tli_ap]; received ${String(input.diffuse)}.`);
  }
  return {
    tliiApDir: input.global - input.diffuse,
    tlidApDir: input.diffuse,
    tldApDif: input.global,
    tliiApRef: input.global - input.diffuse,
    tlidApRef: input.diffuse,
  };
}

/**
 * 🔧 Opaque protection mobile (volet roulant): all with-protection luminous
 * transmissions are 0. The §5.10.2 nomenclature defines these as product
 * inputs with no conventional value; an opaque shutter physically transmits
 * no light (REQ-028).
 */
/**
 * @source 🔧 Engineering idealization: a fully opaque shutter has five zero dimensionless luminous transmissions.
 * Annexe III §5.10.2 defines the protected transmission inputs without conventional values (REQ-028).
 * This object is not a regulatory product default or certification; admitted protected Th-B inputs remain explicit.
 */
export const OPAQUE_PM_LIGHT_TRANSMISSIONS: WithPmLightTransmissions = {
  tliiApDir: 0,
  tlidApDir: 0,
  tldApDif: 0,
  tliiApRef: 0,
  tlidApRef: 0,
};

export interface LuminousFluxes {
  /** FIt1,b — flux transmitted in direct form (lumen) */
  fit1: number;
  /** FIt2,b — flux transmitted in diffuse form (lumen) */
  fit2: number;
  /** FIt3,b — flux transmitted in reflected form, toward ceiling (lumen) */
  fit3: number;
}

/**
 * Luminous fluxes transmitted to the group by baie b (unit: lumen).
 *
 * ✅ §5.10.3.8.2, sans 2ème protection mobile (Eq. 231–233):
 *   FIt1,b = A_b·b_ecl,b·[Rprot,b·Tlii_ap_dir,b + (1−Rprot,b)·Tlii_sp,b]·Erp*
 *   FIt2,b = A_b·b_ecl,b·[ [Rprot,b·Tlid_ap_dir,b + (1−Rprot,b)·Tlid_sp,b]·Erp*
 *                        + [Rprot,b·Tld_ap_dif,b + (1−Rprot,b)·Tld_sp,b]·Efp*
 *                        + [Rprot,b·Tlid_ap_ref,b + (1−Rprot,b)·Tlid_sp,b]·ERrp* ]
 *   FIt3,b = A_b·b_ecl,b·[Rprot,b·Tlii_ap_ref,b + (1−Rprot,b)·Tlii_sp,b]·ERrp*
 *
 * ✅ §5.10.3.8.2, en présence d'une 2ème protection mobile (Eq. 234 with
 * Tli2 = Tlid2 = 0,1; Tlii2 = 0): the general expressions carry a part_GPM
 * split (part with/without the first protection deployed). This function
 * takes a single (Rprot, Rprot2) pair — exact for manual management
 * (part_GPM = 1). A caller with a two-share PM1 (automatic management:
 * derogation share = part_GPM with closure R1_derog, automatic share with
 * closure R1_auto) passes the aggregate Rprot together with the equivalent
 *   Rprot2_eff = part_GPM·(1 − R1_derog)·Rprot2 / (1 − Rprot)
 * which reproduces the Eq. 234 two-share weights exactly (the 2nd
 * protection acts only on the part_GPM share, per the fiche). Under
 * part_GPM = 1 the weights reduce to:
 *   direct-as-direct : Rprot·Tlii_ap_dir + (1−Rprot)(1−Rprot2)·Tlii_sp
 *                      (+ (1−Rprot)·Rprot2·Tlii2 = 0 since Tlii2 = 0)
 *   direct-as-diffuse: Rprot·Tlid_ap_dir + (1−Rprot)·Rprot2·Tlid2
 *                      + (1−Rprot)(1−Rprot2)·Tlid_sp
 *   diffuse          : Rprot·Tld_ap_dif + (1−Rprot)·Rprot2·Tli2
 *                      + (1−Rprot)(1−Rprot2)·Tld_sp
 *   reflected rows analogous with the _ref transmissions.
 * With rprot2 = 0 these reduce exactly to Eq. 231–233.
 *
 * @param areaM2 A_b — baie area (m²)
 * @param becl b_ecl,b — buffer-space reduction (1 without espace tampon ✅)
 * @param rprot Rprot,b — closure ratio of the first protection (GPM output)
 * @param rprot2 Rprot2,b — closure ratio of the 2nd (anti-glare) protection
 *               over the unshaded part of PM1 (0 when absent)
 * @param erp Erp* — direct illuminance on the baie plane (lux)
 * @param efp Efp* — diffuse illuminance on the baie plane (lux)
 * @param errp ERrp* — ground-reflected illuminance on the baie plane (lux)
 */
export function luminousFluxes(params: {
  areaM2: number;
  becl: number;
  rprot: number;
  rprot2?: number;
  bare: BareLightTransmissions;
  /** Required when rprot > 0 (product data; no conventional value). */
  withPm?: WithPmLightTransmissions;
  erp: number;
  efp: number;
  errp: number;
}): LuminousFluxes {
  const { areaM2, becl, rprot, bare, erp, efp, errp } = params;
  const rprot2 = params.rprot2 ?? 0;

  if (rprot < 0 || rprot > 1 || !isFinite(rprot)) {
    throw new Error(`Invalid Rprot=${rprot}: closure ratio must be within [0, 1] (REQ-028).`);
  }
  if (rprot2 < 0 || rprot2 > 1 || !isFinite(rprot2)) {
    throw new Error(`Invalid Rprot2=${rprot2}: closure ratio must be within [0, 1] (REQ-028).`);
  }
  if (rprot > 0 && params.withPm === undefined) {
    throw new Error(
      `luminousFluxes: Rprot=${rprot} > 0 but no with-protection luminous ` +
        `transmissions provided. Tl*_ap_* are product inputs with no ` +
        `conventional value (§5.10.2 nomenclature; REQ-028).`
    );
  }
  const withPm = params.withPm ?? OPAQUE_PM_LIGHT_TRANSMISSIONS; // unused when rprot = 0

  const ab = areaM2 * becl;
  // Shares of the flux path (part_GPM = 1 reduction of Eq. 234; see JSDoc):
  const sp = (1 - rprot) * (1 - rprot2); // bare-baie share
  const pm2 = (1 - rprot) * rprot2; // share behind the 2nd protection

  // FIt1 (Eq. 231; + pm2·TLII2 term = 0 per Eq. 230/234)
  const fit1 = ab * (rprot * withPm.tliiApDir + pm2 * TLII2 + sp * bare.tliiSp) * erp;

  // FIt2 (Eq. 232)
  const fit2 =
    ab *
    ((rprot * withPm.tlidApDir + pm2 * TLID2 + sp * bare.tlidSp) * erp +
      (rprot * withPm.tldApDif + pm2 * TLI2 + sp * bare.tldSp) * efp +
      (rprot * withPm.tlidApRef + pm2 * TLID2 + sp * bare.tlidSp) * errp);

  // FIt3 (Eq. 233; + pm2·TLII2 term = 0)
  const fit3 = ab * (rprot * withPm.tliiApRef + pm2 * TLII2 + sp * bare.tliiSp) * errp;

  return { fit1, fit2, fit3 };
}

// ---------------------------------------------------------------------------
// Einat (§7.1.3.4, Eq. 785) and Aeclnat (§7.1.3.3)
// ---------------------------------------------------------------------------

/**
 * ✅ §7.1.3.4 — natural illuminance in the parts with daylight access,
 * normal-volume locals (Type_baie = 2):
 *
 *   Einat(2) = 1/Aeclnat2 · [K1vn·FIt1(2) + K2vn·FIt2(2) + K3vn·FIt3(2)]
 *
 * Note (§7.1.3.4): "Pour les groupes dont tous les locaux ont un accès
 * impossible à la lumière naturelle (Aeclnat = 0), on prendra Einat = 0."
 *
 * The same expression serves Einat(0)/Einat(1) with K_GV/K_GVU and
 * Aeclnat01 (grand volume) — pass the matching constants.
 */
export function einatFromFluxes(fluxes: LuminousFluxes, aeclnatM2: number, k: KConstants): number {
  if (aeclnatM2 < 0 || !isFinite(aeclnatM2)) {
    throw new Error(`Invalid Aeclnat=${aeclnatM2} m²: must be a finite value ≥ 0 (§7.1.3.3).`);
  }
  if (aeclnatM2 === 0) {
    return 0; // ✅ §7.1.3.4 note — no daylight access
  }
  return (k.k1 * fluxes.fit1 + k.k2 * fluxes.fit2 + k.k3 * fluxes.fit3) / aeclnatM2;
}

// ---------------------------------------------------------------------------
// C2 curves (Tableau 80)
// ---------------------------------------------------------------------------

type CurvePoint = readonly [einat: number, c2: number];

/**
 * Piecewise-linear interpolation over ordered reference points; beyond the
 * last point the value is `beyond`. ✅ §7.1.3.6.6: "Les valeurs de C2 sont
 * obtenues par interpolation linéaire entre ces points de référence."
 * Vertical segments (duplicate x) follow the figures: the curve value holds
 * up to and including the drop abscissa, and the "pour Einat > x" clause
 * applies strictly beyond it.
 */
function interpolateC2(points: readonly CurvePoint[], einat: number, beyond: number): number {
  if (!isFinite(einat) || einat < 0) {
    throw new Error(`Invalid Einat=${einat} lux: must be a finite value ≥ 0.`);
  }
  const last = points[points.length - 1];
  if (einat > last[0]) return beyond;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    if (einat <= x1) {
      if (x1 === x0) return y0; // vertical segment: hold the pre-drop value
      return y0 + ((einat - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return last[1];
}

/**
 * ✅ §7.1.3.6.2 (Tableau 80 as instantiated for residential, Figure 86) —
 * C2 by linear interpolation between:
 *   Point A (Einat = 0    ; C2 = 1)
 *   Point B (Einat = 100  ; C2 = 1)
 *   Point G (Einat = 200  ; C2 = 0,05)
 *   Point J (Einat = 2800 ; C2 = 0);  pour Einat > 2800, C2 = 0
 *
 * ⚠️ NOT the generic manual-switch curve of §7.1.3.6.6 (G at 700 / 0,3).
 */
export function c2Residential(einat: number): number {
  const points: readonly CurvePoint[] = [
    [0, 1],
    [100, 1],
    [200, 0.05],
    [2800, 0],
  ];
  return interpolateC2(points, einat, 0);
}

/** Modes de gestion de l'éclairage selon la lumière naturelle (Grad_ecl). */
export type GradEcl = 0 | 1 | 2 | 3 | 4;

/**
 * ✅ §7.1.3.6.6 Tableau 80 — generic C2 reference points per Grad_ecl
 * (conventions: Ei_min = 100; Ei_max_grad = 2·EiRef,l; Part_resid_grad = 0,15):
 *
 * - Grad_ecl 0 (pas de gestion, pas d'interrupteur): C2 = 1.
 * - Grad_ecl 1 (interrupteur manuel):
 *     A(0;1), B(100;1), G(700;0,3), J(2800;0); Einat > 2800 → 0.
 * - Grad_ecl 2 (gradation automatique à éclairement constant):
 *     A(0;1), B(100;1), E(EiRef,l;0,15), H(2·EiRef,l;0,15), I(2·EiRef,l;0);
 *     Einat > 2·EiRef,l → 0.
 * - Grad_ecl 3 (allumage + extinction crépusculaires):
 *     A(0;1), C(EiRef,l;1), F(EiRef,l;0); Einat > EiRef,l → 0
 *     (step function: C2 = 1 up to EiRef,l, 0 strictly beyond).
 * - Grad_ecl 4 (extinction automatique seule):
 *     A(0;1), B(100;1);
 *     si EiRef,l < 700 : D(EiRef,l; (1/6)·(6,7 − 7·EiRef,l/1000)),
 *                        F(EiRef,l;0); Einat > EiRef,l → 0.
 *     si EiRef,l ≥ 700 : G(700;0,3), D(EiRef,l; 0,4 − EiRef,l/7000),
 *                        F(EiRef,l;0); Einat > EiRef,l → 0.
 *
 * @param eiRef EiRef,l — éclairement à maintenir (Tableau 79), required for
 *              Grad_ecl 2/3/4.
 */
export function c2Generic(einat: number, gradEcl: GradEcl, eiRef?: number): number {
  switch (gradEcl) {
    case 0:
      return 1;
    case 1:
      return interpolateC2(
        [
          [0, 1],
          [100, 1],
          [700, 0.3],
          [2800, 0],
        ],
        einat,
        0
      );
    case 2:
    case 3:
    case 4: {
      if (eiRef === undefined || !isFinite(eiRef) || eiRef <= 0) {
        throw new Error(
          `c2Generic: Grad_ecl=${gradEcl} requires EiRef,l (Tableau 79); got ${eiRef}. ` +
            `EiRef has no conventional fallback (§7.1.3.6.6).`
        );
      }
      if (gradEcl !== 3 && eiRef < EI_MIN_LUX) {
        // Points B(Ei_min;1) and E/D(EiRef;·) would be unordered, breaking
        // the piecewise interpolation. Tableau 79 has no EiRef below the
        // Ei_min = 100 lux convention, so such an input is a caller bug.
        throw new Error(
          `c2Generic: Grad_ecl=${gradEcl} requires EiRef,l ≥ Ei_min (${EI_MIN_LUX} lux, ` +
            `§7.1.3.6.6 convention); got ${eiRef}. Tableau 79 defines no value below it.`
        );
      }
      if (gradEcl === 2) {
        return interpolateC2(
          [
            [0, 1],
            [100, 1],
            [eiRef, PART_RESID_GRAD],
            [2 * eiRef, PART_RESID_GRAD],
          ],
          einat,
          0
        );
      }
      if (gradEcl === 3) {
        return einat > eiRef ? 0 : 1;
      }
      // Grad_ecl = 4
      if (eiRef < 700) {
        const d = (1 / 6) * (6.7 - (7 * eiRef) / 1000);
        return interpolateC2(
          [
            [0, 1],
            [100, 1],
            [eiRef, d],
          ],
          einat,
          0
        );
      }
      const d = 0.4 - eiRef / 7000;
      return interpolateC2(
        [
          [0, 1],
          [100, 1],
          [700, 0.3],
          [eiRef, d],
        ],
        einat,
        0
      );
    }
  }
}

// ---------------------------------------------------------------------------
// CTRLecl_einat (§7.1.3.6.4) and C2ae/C2pae (§7.1.3.6.6)
// ---------------------------------------------------------------------------

/**
 * Fractionnement de la gestion de l'éclairage.
 * ✅ §7.1.2 nomenclature — Fr_Grad_ecl,l is THREE-valued:
 *   0 = gestion non fractionnée, indice spécifique à l'habitation
 *   1 = gestion non fractionnée de l'éclairage dans le local
 *   2 = gestion fractionnée de l'éclairage dans le local
 * §7.1.3.6.6 branches on "Si Fr_Grad_ecl,l = 1 (non fractionné) / Sinon
 * (fractionné)" — consistent for the values that reach the algorithm
 * ({1, 2}; habitation has its own §7.1.3.6.2 procedure). We treat {0, 1}
 * as non-fractionné and 2 as fractionné, so routing habitation (Ratio = 1)
 * through the general algorithm still yields C2ae = C2pae = C2(Einat)
 * in both branches (2,5·1 − 1,5 = 1).
 */
export type FrGradEcl = 0 | 1 | 2;

export interface C2AePae {
  c2ae: number;
  c2pae: number;
}

/**
 * ✅ §7.1.3.6.6 — C2ae/C2pae for locals lit by vertical baies (Type baie 2;
 * the grand-volume Type-0 branch is the same algorithm applied to Einat(0)
 * — pass that value). The two references to Table 76 are read as Table 80,
 * matching the other branches and Table 80’s caption.
 *
 *   Si Fr_Grad_ecl,l = 1 (non fractionné):
 *     si 1 ≥ Ratio > 0,7 : C2ae = C2pae = C2(Einat(2)·(2,5·Ratio − 1,5))
 *     si 0,7 ≥ Ratio > 0,2 : C2ae = C2pae = C2(Einat(2)·(0,5·Ratio − 0,1))
 *     si 0,2 ≥ Ratio : C2ae = C2pae = C2(Einat = 0)
 *   Sinon (fractionné):
 *     idem pour C2pae ; C2ae = C2(Einat(2))
 *   Si Ratioecl_nat,l = 0 : C2ae = C2pae = 1
 *
 * @param c2 the applicable Tableau-80 curve (e.g. `c2Residential`, or
 *           `(e) => c2Generic(e, gradEcl, eiRef)`)
 */
export function computeC2AePae(params: {
  einat: number;
  ratioEclNat: number;
  frGradEcl: FrGradEcl;
  c2: (einat: number) => number;
}): C2AePae {
  const { einat, ratioEclNat, frGradEcl, c2 } = params;
  if (ratioEclNat < 0 || ratioEclNat > 1 || !isFinite(ratioEclNat)) {
    throw new Error(
      `Invalid Ratioecl_nat=${ratioEclNat}: must be within [0, 1] (§7.1.3.6.5).`
    );
  }
  if (ratioEclNat === 0) {
    return { c2ae: 1, c2pae: 1 }; // ✅ tout le local n'a pas accès
  }
  const scaledEinat =
    ratioEclNat > 0.7
      ? einat * (2.5 * ratioEclNat - 1.5)
      : ratioEclNat > 0.2
        ? einat * (0.5 * ratioEclNat - 0.1)
        : 0;
  const c2pae = c2(scaledEinat);
  const c2ae = frGradEcl === 2 ? c2(einat) : c2pae;
  return { c2ae, c2pae };
}

/**
 * ✅ §7.1.3.6.4:
 *   CTRLecl_einat,l = Ratioecl_nat,l·C2ae,l + (1 − Ratioecl_nat,l)·C2pae,l
 */
export function ctrlEclEinat(ratioEclNat: number, c2AePae: C2AePae): number {
  return ratioEclNat * c2AePae.c2ae + (1 - ratioEclNat) * c2AePae.c2pae;
}

// ---------------------------------------------------------------------------
// Iecl — conventional lighting authorization scenario
// ---------------------------------------------------------------------------

/**
 * ✅ §4.1.3.6.13 Eq. 54: Iecl(m,s,j,h) = p_light_a(m,s) × p_light_s(j,h).
 * The weekly term p_light_s is `RESIDENTIAL_LIGHTING_MATRIX` (Annexe III
 * ch. 15 day rows: standard weekdays cells 7–9 and 18–22, Wednesday cells
 * 7–9 and 14–22, weekend cells 7–22 — 76 authorized hours per week); the
 * annual term p_light_a zeroes the December vacation week
 * (`isVacationDay`, days 358–364).
 *
 * Both arguments are the LEGAL-time coordinate of the UTC iteration
 * (`scenarioTime(iteration)`, §4.1.3.1 / REQ-037): `hourOfDay` is the ch. 15
 * cell index (cell − 1), never `iteration % 24`.
 *
 * @returns 0 or 1 (the residential matrix is binary)
 */
export function ieclResidential(dayOfYear: number, hourOfDay: number): number {
  if (isVacationDay(dayOfYear)) return 0;
  return RESIDENTIAL_LIGHTING_MATRIX[getDayType(dayOfYear)][hourOfDay];
}

// ---------------------------------------------------------------------------
// Autonomie en lumière naturelle (§7.1.3.5) — reporting only
// ---------------------------------------------------------------------------

export interface DaylightAutonomyCounters {
  /** Nbh_occ_nuit — lighting authorized, night hours */
  nbhOccNuit: number;
  /** Nbh_occ_Einat_sup — lighting authorized, day, Einat ≥ Seuil_auto_lumi */
  nbhOccEinatSup: number;
  /** Nbh_occ_Einat_inf — lighting authorized, day, Einat < Seuil_auto_lumi */
  nbhOccEinatInf: number;
  /** Nbh_ecl_non_aut — lighting not authorized */
  nbhEclNonAut: number;
}

export function createDaylightAutonomyCounters(): DaylightAutonomyCounters {
  return { nbhOccNuit: 0, nbhOccEinatSup: 0, nbhOccEinatInf: 0, nbhEclNonAut: 0 };
}

/**
 * ✅ §7.1.3.5 — hourly counter update (group level):
 *   lorsque Iecl = 1:
 *     Si Jour_astro = 0 : Nbh_occ_nuit += 1
 *     Sinon si Jour_astro > 0:
 *       Si (Einat(0) + Einat(1) + Einat(2)) ≥ Seuil_auto_lumi:
 *         Nbh_occ_Einat_sup += 1                                   (Eq. 786)
 *       sinon : Nbh_occ_Einat_inf += 1
 *   lorsque Iecl = 0 : Nbh_ecl_non_aut += 1
 *
 * @param einatTotal Einat(0) + Einat(1) + Einat(2) (lux)
 * @param jourAstro Jour_astro > 0 ⇔ astronomical day (sun above horizon)
 */
export function updateDaylightAutonomy(
  counters: DaylightAutonomyCounters,
  params: { iecl: number; jourAstro: boolean; einatTotal: number }
): void {
  if (params.iecl === 0) {
    counters.nbhEclNonAut += 1;
    return;
  }
  if (!params.jourAstro) {
    counters.nbhOccNuit += 1;
  } else if (params.einatTotal >= SEUIL_AUTO_LUMI_LUX) {
    counters.nbhOccEinatSup += 1;
  } else {
    counters.nbhOccEinatInf += 1;
  }
}

/**
 * ✅ §7.1.3.5:
 *   Taux_occ_einat_sup = 100·Nbh_occ_Einat_sup /
 *                        (Nbh_occ_Einat_sup + Nbh_occ_Einat_inf)
 * @returns undefined when no authorized daytime hour was counted (the spec
 *          ratio is undefined for a 0 denominator).
 */
export function tauxOccEinatSup(counters: DaylightAutonomyCounters): number | undefined {
  const denom = counters.nbhOccEinatSup + counters.nbhOccEinatInf;
  if (denom === 0) return undefined;
  return (100 * counters.nbhOccEinatSup) / denom;
}

export interface DaylightAccessRates {
  /** Taux_eclnat = (Aeclnat01 + Aeclnat0 + Aeclnat2)/A_gr */
  tauxEclnat: number;
  grpSansAcces: boolean;
  grpAccesMixte: boolean;
  grpAccesTotal: boolean;
  /** Taux_fond_local = Σ Ratio_local·(1 − Ratioecl_nat) over locals with Ratioecl_nat > 0 */
  tauxFondLocal: number;
  /** Taux_pas_eclnat = Σ Ratio_local over locals with Ratioecl_nat = 0 */
  tauxPasEclnat: number;
}

/**
 * ✅ §7.1.3.5 — group daylight-access surface rates:
 *   Taux_eclnat = (Aeclnat01 + Aeclnat0 + Aeclnat2) / A_gr
 *   (Aeclnat01 and Aeclnat0 are mutually exclusive per the fiche note)
 *   Taux_eclnat = 0 → Grp_sans_accès; 0 < · < 1 → Grp_accès_mixte;
 *   = 1 → Grp_accès_total.
 */
export function daylightAccessRates(params: {
  aeclnat01M2: number;
  aeclnat0M2: number;
  aeclnat2M2: number;
  aGrM2: number;
  locals: ReadonlyArray<{ ratioLocal: number; ratioEclNat: number }>;
}): DaylightAccessRates {
  const { aeclnat01M2, aeclnat0M2, aeclnat2M2, aGrM2, locals } = params;
  if (aeclnat01M2 > 0 && aeclnat0M2 > 0) {
    throw new Error(
      'Aeclnat01 and Aeclnat0 are mutually exclusive within a group (§7.1.3.5 note).'
    );
  }
  if (aGrM2 <= 0 || !isFinite(aGrM2)) {
    throw new Error(`Invalid A_gr=${aGrM2} m²: must be a finite value > 0.`);
  }
  const tauxEclnat = (aeclnat01M2 + aeclnat0M2 + aeclnat2M2) / aGrM2;
  let tauxFondLocal = 0;
  let tauxPasEclnat = 0;
  for (const l of locals) {
    if (l.ratioEclNat > 0) tauxFondLocal += l.ratioLocal * (1 - l.ratioEclNat);
    else tauxPasEclnat += l.ratioLocal;
  }
  return {
    tauxEclnat,
    grpSansAcces: tauxEclnat === 0,
    grpAccesMixte: tauxEclnat > 0 && tauxEclnat < 1,
    grpAccesTotal: tauxEclnat === 1,
    tauxFondLocal,
    tauxPasEclnat,
  };
}
