/**
 * REQ-024: Annexe III C_BAT_Gestion_protections_mobiles — manual management law.
 *
 * Pure computation of the closure ratio Rprot,b for the FIRST protection
 * mobile (PM1) under MANUAL management (type-GPM=2 non-motorized / 3 motorized)
 * for the "Habitation, hôtellerie et hébergement" usage family.
 *
 * Arrêté du 4 août 2021, Annexe III.
 * - §5.9.3.2.3 Eq. (177): illuminance-proportional law
 *   (Etp** ≥ Eclman → Rprot=1; else Rprot = Rprot0 + (1−Rprot0)·Etp** / Eclman)
 * - §5.9.3.2.4 Eq. (178)/(179): part_GPM = Pocc[z] in occupation, 0 otherwise
 * - §5.9.3.2.7.1 Eq. (183): Jour from i_occ_gpm and Etp**
 *   (occupied: Jour ⇔ Etp** ≠ 0; i_occ_gpm=0 → Jour=true; i_occ_gpm=−1 → Jour=false)
 * - §5.9.3.3.1 Figures 34/35/38: Pocc values and conventional matrices
 * - §5.9.3.4.1.2 / §5.9.3.4.2.2: occupied share follows the occupation matrix,
 *   the (1−part_GPM) share follows the inoccupation matrix; in zone
 *   inoccupation the whole bay follows the inoccupation matrix (Eq. (187))
 * - §5.9.2 nomenclature: Vventlim_manu_se = 10 m/s (conv.), Vventlim_manu_sv =
 *   10 m/s (conv.) — external roller blinds / venetians are raised (Rprot=0)
 *   at or above the wind limit. No wind limit applies to volets.
 */

import {
  VOLET_MANUAL_HAB,
  STORE_ENROULABLE_MANUAL_HAB,
  VOLET_DEROGATION_HAB,
  STORE_ENROULABLE_DEROGATION_HAB,
  SaisonKey,
} from './gpm-tables.js';
import { AUTO_RES_VENITIEN, AUTO_RES_VOLET_STORE } from './gpm-tables-auto.js';
import { TOPJ1_LIM_MANU_C, VVENTLIM_MANU_SE_MS, VVENTLIM_MANU_SV_MS,
  ECLIM_MANU_SV_LUX, figure34UsageParameters } from './gpm-constants.js';
import { UsageType } from '../building/types.js';
import { CalculationMode } from '../../utils/constants.js';

/** Saison_GPM per §5.9.3.2.6 (1=hiver, 2=mi-saison, 3=été in spec numbering). */
export type SaisonGpm = 'winter' | 'mid' | 'summer';

/** Type-PM per §5.9.2: 1=volet, 2=store enroulable, 3=store vénitien. */
export type PmType = 'volet' | 'store_enroulable' | 'store_venitien';

/** GPM control mode. Manual per §5.9.3.4.x.2; automatic per §5.9.3.4.x.1. */
export type GpmControlMode = 'manual' | 'auto';

/**
 * i_occ_gpm per §5.9.2 nomenclature:
 *  1 = zone occupied, 0 = daytime inoccupation, −1 = night/vacation inoccupation.
 * Derived from the conventional occupancy scenarios.
 */
export type IoccGpm = -1 | 0 | 1;

export interface ManualVoletStoreInputs {
  pmType: 'volet' | 'store_enroulable';
  /** type-GPM: manual motorized (3) vs manual non-motorized (2) — §5.9.3.2.5 */
  motorized: boolean;
  /** PM2 present (anti-glare second protection) — selects the fixed-Rprot column */
  hasSecondPM: boolean;
  /** Etp** in lux (Eq. (176): becl,b × Etp*; becl,b = 1 without buffer space) */
  etpLux: number;
  ioccGpm: IoccGpm;
  saisonGpm: SaisonGpm;
  /**
   * Topj-1_max (°C): previous-day maximum operative temperature for the
   * summer daytime matrix selection vs TOPJ1_LIM_MANU_C. Required and finite
   * only when that selection is consumed, not at night or under the occupied
   * exterior-store wind cutout. Inactive in winter/mid-season. The caller owns the
   * first-year-day zero prescribed by §5.9.3.2.1 Eq. (175); this helper
   * cannot infer that exception from missing history.
   */
  prevDayMaxOperativeC?: number;
  /**
   * CORRECTED wind speed Vvent,c (m/s) for the wind-limit rule (stores only).
   * Per §3.2.3.8 the caller must pass Vvent,c = Cvent × Vent (Cvent = 0.9
   * conventional, CVENT_LOCAL_WIND_CORRECTION) — not the raw weather wind.
   */
  windSpeedMs?: number;
  /** Prot_ext; required for stores because their manual wind limb is exterior-only. */
  storeIsExterior?: boolean;
  /** Pocc[z] — share of bays in occupied rooms (Figure 34) */
  poccZ: number;
}

/** REQ-024 / AMB-026: published Figure41 Th-BC manual control; separate annual products. */
interface ManualVenetianCommonInputs {
  pmType: 'store_venitien';
  /** Figure34 supplies Pocc; callers cannot override the regulatory share. */
  usage: UsageType.SINGLE_FAMILY_HOUSE | UsageType.COLLECTIVE_HOUSING;
  /** Only PM1 is supported for this control. */
  hasSecondPM: false;
  /** Eq176: illuminance AFTER any buffer reduction, in lux. */
  etpLux: number;
  ioccGpm: IoccGpm;
  saisonGpm: SaisonGpm;
  /** Prot_ext: active only in zone occupation (ioccGpm=1). */
  storeIsExterior?: boolean;
  /** Corrected Vvent,c in m/s; active only in occupied exterior branch. */
  windSpeedMs?: number;
}

/** ✅ §5.9.3.4 Th-BC baseline, or §5.9.3.6 Eq205/Table34 explicit Th-D season flag. */
export type ManualVenetianInputs = ManualVenetianCommonInputs & (
  { readonly mode: CalculationMode.TH_B | CalculationMode.TH_C } |
  { readonly mode: CalculationMode.TH_D;
    /** @source ✅ §5.9.3.6 Eq205: actual adaptive-comfort flag; no Type-PM3 hot predicate. */
    readonly adaptiveComfortPeriod: boolean });

export type ManualGpmInputs = ManualVoletStoreInputs | ManualVenetianInputs;

export interface ManualGpmResult {
  /** Jour parameter per Eq. (183) */
  jour: boolean;
  /** Rprot1_partGPM,b — the occupied-rooms share (occupation matrix) */
  rprotOccupiedShare: number;
  /** Rprot1_1−partGPM,b — the unoccupied-rooms share (inoccupation matrix) */
  rprotUnoccupiedShare: number;
  /** part_GPM per Eq. (178): Pocc[z] in occupation, 0 in inoccupation */
  partGpm: number;
  /** Aggregated Rprot,b = part_GPM·occShare + (1−part_GPM)·inoccShare */
  rprot: number;
}

/**
 * Jour per §5.9.3.2.7.1 Eq. (183) — manual management, PM1 types 1/2.
 * The day/night distinction is driven by incident illuminance in occupation,
 * and fixed by the scenario indicator during inoccupation.
 */
export function computeJourManual(ioccGpm: IoccGpm, etpLux: number): boolean {
  if (ioccGpm === 1) return etpLux > 0;
  if (ioccGpm === 0) return true;
  return false;
}

/** Summer limb selection per §5.9.3.4.1.2 (Topj-1_max vs Topj-1_lim_manu = 26.5°C). */
export function resolveSaisonKey(
  saisonGpm: SaisonGpm,
  prevDayMaxOperativeC: number | undefined
): SaisonKey {
  if (saisonGpm !== 'summer') return saisonGpm;
  if (typeof prevDayMaxOperativeC !== 'number' || !Number.isFinite(prevDayMaxOperativeC)) {
    throw new Error('GPM summer limb requires finite Topj-1_max (previous-day maximum operative temperature).');
  }
  return prevDayMaxOperativeC >= TOPJ1_LIM_MANU_C ? 'summer_above' : 'summer_below';
}

/**
 * Map Saison^gr(j) (SeasonType 1..4 from the §4.6 season determination sheet)
 * to Saison_GPM per §5.9.3.2.6:
 *   Saison=3 (heating) → hiver; Saison=2 or 4 (mid/mixed) → mi-saison;
 *   Saison=1 (cooling) → été.
 */
export function saisonGpmFromSeasonType(seasonType: 1 | 2 | 3 | 4): SaisonGpm {
  switch (seasonType) {
    case 3:
      return 'winter';
    case 1:
      return 'summer';
    case 2:
    case 4:
      return 'mid';
    default: {
      const exhaustive: never = seasonType;
      throw new Error(`Invalid SeasonType for Saison_GPM mapping: ${exhaustive}`);
    }
  }
}

/** Eq. (177): illuminance-proportional closure for volets/stores in occupation+day. */
function proportionalLaw(etpLux: number, rprot0: number, eclmanLux: number): number {
  if (!isFinite(eclmanLux) || eclmanLux <= 0) {
    throw new Error(`GPM manual law: invalid Eclman=${eclmanLux} lux`);
  }
  if (etpLux >= eclmanLux) return 1;
  return rprot0 + (1 - rprot0) * (etpLux / eclmanLux);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * REQ-024: AUTOMATIC-management law (type-GPM=1) for PM1 of type volet or
 * store enroulable, habitation family — §5.9.3.4.1.1 (volets) and
 * §5.9.3.4.2.1 (stores enroulables):
 *
 * - The partGPM share ("dérogation manuelle") follows the MANUAL law with
 *   the DEROGATION rows of Figure 35/38 (avec/sans détecteur de présence,
 *   selected by Detec_pres — type-GPM-manu 1/2, §5.9.3.2.5).
 * - The (1−partGPM) share follows the automatic matrix M_Rprot1_auto
 *   (Figure 44), keyed on (Jour, Etp** vs Eclim_auto, θop,fin(h−1) vs the
 *   Toph-1limh/limb hysteresis limits, iocc_zone, saison_GPM).
 * - part_GPM = Pocc[z]·Pderog[z] in occupation, 0 in inoccupation (Eq. 179);
 *   in inoccupation the derogation share is 0 (Eq. 187/191) and the whole
 *   bay follows the automatic matrix.
 * - Jour per §5.9.3.2.7.1: type_horl=0 ⇒ Jour=true always; type_horl=1
 *   (crepuscular clock) ⇒ Jour ⇔ Etp** ≠ 0 (Eq. 182); type_horl=2
 *   (personalized) uses the authored M_horl_jour matrix; Hleg is the end of the hour (AMB-158).
 *   🔧 AMB-219: this clock is for the automatic share. The derogation share has day and night from the light, as Eq. 183.
 * - Wind (exterior stores enroulables only): the
 *   derogation share is raised at Vvent,c ≥ Vventlim_manu_se (10 m/s
 *   conventional, occupation branch); the automatic share is raised at
 *   Vvent,c ≥ Vventlim_auto in BOTH occupation and inoccupation
 *   (Eq. 190/191). Volets have no wind rule.
 *
 * Eclim_auto, Toph-1limh/b_auto and Vventlim_auto have NO conventional
 * values (§5.9.2 Conv. '-'): the caller must pass authored device settings.
 */
/** REQ-024: Figure 29 rows Hj_debut/Hj_fin, columns winter/mid/summer. */
export type GpmDaySchedule = Readonly<Record<SaisonGpm, {
  /** Table 33: finite hour in [1,24]; no integer constraint or rounding. */
  readonly startHour: number;
  readonly endHour: number;
}>>;

export interface AutoGpmInputs {
  pmType: PmType;
  /** Detec_pres — selects the derogation avec/sans détecteur rows (Figure 35/38) */
  detecPres: boolean;
  /** PM2 present — selects the fixed-Rprot column of the derogation rows */
  hasSecondPM: boolean;
  /** Type_horl (§5.9.2): 0 = always day, 1 = twilight, 2 = personalized. */
  typeHorl: 0 | 1 | 2;
  /** Required for clock2: explicit seasonal M_horl_jour. */
  daySchedule?: GpmDaySchedule;
  /** Required for clock2: legal time at the start of the step, integer 0–23 (REQ-037). Eq. 182 reads its end (AMB-158). */
  legalHour?: number;
  /** Etp** in lux (Eq. 176) */
  etpLux: number;
  /** iocc_zone — zone occupation indicator (vacation/night inoccupation ⇒ false) */
  ioccZone: boolean;
  saisonGpm: SaisonGpm;
  /** Topj-1_max (°C) for the derogation share's summer limb (manual law) */
  prevDayMaxOperativeC?: number;
  /**
   * AMB-159. θop,fin(h−1) (°C) — previous hour's final operative temperature for the
   * automatic matrix's hysteresis columns. Missing temperature can establish
   * only a flat row or a wind-forced result; startsYear alone gives an initial branch.
   */
  prevHourOperativeC?: number;
  /** CORRECTED wind speed Vvent,c (m/s) — see ManualGpmInputs.windSpeedMs */
  windSpeedMs?: number;
  /** Prot_ext: required for a store; its wind rule applies only outside. */
  storeIsExterior?: boolean;
  /** Pocc[z] (Figure 34) */
  poccZ: number;
  /** Pderog[z] (Figure 34) */
  pderogZ: number;
  /** Eclim_auto (lux) — authored, finite and nonnegative (Table 33). */
  eclimAutoLux: number;
  /** Toph-1limh_auto (°C) — authored device setting. */
  tophLimHighC: number;
  /** Toph-1limb_auto (°C) — authored device setting. */
  tophLimLowC: number;
  /** Vventlim_auto (m/s) — authored for exterior stores, may be zero. */
  vventlimAutoMs?: number;
  /** State from the immediately preceding successful hour for this bay. */
  previousThermalState?: AutoGpmThermalState;
  /** Our hypothesis ASSUMED_SHUTTER_LIMITS: between the limits the direction of the temperature decides. Absent in the published method. */
  switchesByDirection?: boolean;
  /** 🔧 AMB-086. First hour of the year: the room counts as cool until it gets warmer than the upper limit. */
  startsYear?: boolean;
  /** ✅ §5.9.3.6, Th-D only: Isconf_adapt of the hour. Absent in Th-B and Th-C. */
  adaptiveComfortPeriod?: boolean;
}

/**
 * AMB-083. Figure 31 memory: the limit which θop,fin(h−1) last lay strictly beyond, for
 * one bay and one set of controller settings. `situation` records the matrix
 * cell of the hour that returned it, for traces only.
 */
export interface AutoGpmThermalState {
  readonly situation: string;
  readonly controller: string;
  readonly limb: 'high' | 'low';
  /** With `switchesByDirection` alone: the operative temperatures, in °C, at the start of that hour and one hour earlier. */
  readonly lastC?: number;
  readonly beforeLastC?: number;
}

export interface AutoGpmResult {
  /** Jour per §5.9.3.2.7.1 (horloge), for the automatic share */
  jour: boolean;
  /** 🔧 AMB-219. Jour of the manual-derogation share: light on the window, Eqs. 183 and 185. That share exists in occupied hours only. */
  derogationJour: boolean;
  /** Rprot1_partGPM,b — the manual-derogation share */
  rprotDerogationShare: number;
  /** Rprot1_1−partGPM,b — the automatic-matrix share */
  rprotAutoShare: number;
  /** part_GPM per Eq. (179): Pocc[z]·Pderog[z] in occupation, 0 otherwise */
  partGpm: number;
  /** Aggregated Rprot,b = part·derog + (1−part)·auto (Eq. 209 block) */
  rprot: number;
  /** The Figure 31 branch after this hour; undefined while none is established. */
  thermalState: AutoGpmThermalState | undefined;
}

/** REQ-024: validate every authored Figure 29 cell, including inactive seasons. */
export function validateGpmDaySchedule(schedule: GpmDaySchedule | undefined): asserts schedule is GpmDaySchedule {
  if (schedule === undefined || schedule === null || typeof schedule !== 'object') {
    throw new Error('GPM automatic clock: type_horl=2 requires an explicit M_horl_jour schedule.');
  }
  for (const season of ['winter', 'mid', 'summer'] as const) {
    const period = schedule[season];
    if (period === undefined || period === null ||
      !Number.isFinite(period.startHour) || period.startHour < 1 || period.startHour > 24 ||
      !Number.isFinite(period.endHour) || period.endHour < 1 || period.endHour > 24) {
      throw new Error(`GPM automatic clock: M_horl_jour ${season} requires finite Hj_debut/Hj_fin within [1,24] (Table 33).`);
    }
  }
}

/** Jour per §5.9.3.2.7.1 — automatic management (type-GPM=1), volets/stores. */
export function computeJourAuto(typeHorl: 0 | 1 | 2, etpLux: number, personalized?: {
  daySchedule?: GpmDaySchedule;
  legalHour?: number;
  saisonGpm: SaisonGpm;
}): boolean {
  if (typeHorl === 0) return true;
  if (typeHorl === 1) return etpLux > 0; // Eq. (182): Jour ⇔ Etp** ≠ 0
  if (typeHorl !== 2) throw new Error(`GPM automatic clock: unknown Type_horl=${String(typeHorl)}.`);
  const schedule = personalized?.daySchedule;
  validateGpmDaySchedule(schedule);
  const legalHour = personalized?.legalHour;
  if (legalHour === undefined || !Number.isInteger(legalHour) || legalHour < 0 || legalHour > 23) {
    throw new Error('GPM automatic clock: personalized schedule requires the legal time at the start of the step, an integer in [0,23] (§3.1.3.3).');
  }
  const season = personalized?.saisonGpm;
  if (season !== 'winter' && season !== 'mid' && season !== 'summer') {
    throw new Error('GPM automatic clock: personalized schedule requires an explicit Saison_GPM.');
  }
  const period = schedule[season];
  // 🔧 AMB-158: Hleg names the hour by its end, 1 to 24 as Table 33 counts. The hour before midnight is 24, not 0.
  const hleg = legalHour + 1;
  // ✅ Eq. 182 has no branch for a day over midnight: equal or reversed times are always night.
  return period.startHour < hleg && hleg <= period.endHour;
}

/**
 * Hysteresis column of the automatic matrix (Figure 44 headers):
 * "Toph-1limh < θop,fin(h−1)" ⇒ high limb; "θop,fin(h−1) < Toph-1limb" ⇒
 * low limb. Both signs are strict, so between the limits and exactly at one
 * the established branch is kept (Figure 31, 🔧 AMB-083). The caller must
 * establish that history belongs to the same bay and controller settings.
 * Without an established branch it fails.
 */
export function resolveAutoLimb(
  prevHourOperativeC: number | undefined,
  tophLimHighC: number,
  tophLimLowC: number,
  previousLimb?: 'high' | 'low'
): 'high' | 'low' {
  if (!(Number.isFinite(tophLimHighC) && Number.isFinite(tophLimLowC)) || tophLimHighC < tophLimLowC) {
    throw new Error(
      `GPM automatic law: invalid hysteresis limits Toph-1limh=${tophLimHighC} / ` +
        `Toph-1limb=${tophLimLowC} (must be finite with limh ≥ limb)`
    );
  }
  if (prevHourOperativeC === undefined) {
    throw new Error('GPM automatic law: nonflat Figure 31 state requires θop,fin(h−1); no startup branch is defined.');
  }
  if (!Number.isFinite(prevHourOperativeC)) {
    // A DEFINED but non-finite operative temperature is upstream corruption,
    // not a startup state — fail loud (NaN must never steer a control law).
    throw new Error(
      `GPM automatic law: invalid θop,fin(h−1)=${prevHourOperativeC} °C (must be finite)`
    );
  }
  if (prevHourOperativeC > tophLimHighC) return 'high';
  if (prevHourOperativeC < tophLimLowC) return 'low';
  if (previousLimb !== 'high' && previousLimb !== 'low') {
    throw new Error('GPM automatic law: Figure 31 middle band requires a branch established by an earlier temperature outside the band, with the same controller settings.');
  }
  return previousLimb;
}

/**
 * Our hypothesis ASSUMED_SHUTTER_LIMITS (AMB-267), another reading of Figure 31. The control looks at the operative temperature of two hours
 * before. Between the limits a falling temperature has the warm column, and one that rises or stays has the cool one.
 */
function branchByDirection(last: AutoGpmThermalState | undefined, highC: number, lowC: number): 'high' | 'low' {
  const now = last?.lastC, before = last?.beforeLastC;
  if (now === undefined || now < lowC) return 'low';
  return now > highC || (before !== undefined && now < before) ? 'high' : 'low';
}

/**
 * ✅ §5.9.3.6, Table 34 (p. 218), homes: the values for Type_GPM ≠ 3, which an automatic control
 * (Type_GPM = 1) has. A day value is a minimum, a night value a maximum for shutters and fixed for blinds.
 * 🔧 AMB-087: they apply to the share that people operate. Table 34 names manual ratios only, so the
 * automatic share keeps Figure 44.
 */
const TABLE_34_AUTOMATIC = { day: 0.7, shutterNight: 0.7, blindNight: 0.5 } as const;

/** ✅ Eqs. 201–204: a day of the adaptive period after a day that reached Topj-1lim_manu. */
function isHotAdaptiveDay(adaptiveComfortPeriod: boolean | undefined, prevDayMaxOperativeC: number | undefined): boolean {
  if (adaptiveComfortPeriod !== true) return false;
  if (typeof prevDayMaxOperativeC !== 'number' || !Number.isFinite(prevDayMaxOperativeC)) {
    throw new Error('GPM automatic law: the adaptive comfort period requires finite Topj−1_max.');
  }
  return prevDayMaxOperativeC >= TOPJ1_LIM_MANU_C;
}

/**
 * Compute the automatic-management Rprot,b for a bay of the habitation
 * family (type-GPM=1, volets and stores enroulables).
 */
export function computeAutoRprot(inputs: AutoGpmInputs): AutoGpmResult {
  const {
    pmType,
    detecPres,
    hasSecondPM,
    typeHorl,
    daySchedule,
    legalHour,
    etpLux,
    ioccZone,
    saisonGpm,
    prevDayMaxOperativeC,
    prevHourOperativeC,
    windSpeedMs,
    storeIsExterior,
    poccZ,
    pderogZ,
    eclimAutoLux,
    tophLimHighC,
    tophLimLowC,
    vventlimAutoMs,
    previousThermalState,
    switchesByDirection,
    startsYear,
    adaptiveComfortPeriod,
  } = inputs;

  if (!Number.isFinite(etpLux) || etpLux < 0) {
    throw new Error(`GPM automatic law: invalid Etp**=${etpLux} lux (must be finite and ≥ 0)`);
  }
  if (!Number.isFinite(poccZ) || poccZ < 0 || poccZ > 1) {
    throw new Error(`GPM automatic law: invalid Pocc[z]=${poccZ} (must be in [0,1])`);
  }
  if (!Number.isFinite(pderogZ) || pderogZ < 0 || pderogZ > 1) {
    throw new Error(`GPM automatic law: invalid Pderog[z]=${pderogZ} (must be in [0,1])`);
  }
  if (!Number.isFinite(eclimAutoLux) || eclimAutoLux < 0) {
    throw new Error(`GPM automatic law: invalid Eclim_auto=${eclimAutoLux} lux`);
  }
  if (vventlimAutoMs !== undefined && (!Number.isFinite(vventlimAutoMs) || vventlimAutoMs < 0)) {
    throw new Error(`GPM automatic law: invalid Vventlim_auto=${vventlimAutoMs} m/s`);
  }
  if (!Number.isFinite(tophLimHighC) || !Number.isFinite(tophLimLowC) || tophLimHighC < tophLimLowC) {
    throw new Error('GPM automatic law: require finite hysteresis limits with limh ≥ limb.');
  }
  if (prevHourOperativeC !== undefined && !Number.isFinite(prevHourOperativeC)) {
    throw new Error('GPM automatic law: invalid θop,fin(h−1), must be finite.');
  }
  if (typeof detecPres !== 'boolean' || typeof hasSecondPM !== 'boolean' || typeof ioccZone !== 'boolean') {
    throw new Error('GPM automatic law: require explicit boolean detector, PM2 presence and zone occupancy.');
  }
  if (pmType === 'store_enroulable' && typeof storeIsExterior !== 'boolean') {
    throw new Error('GPM automatic law: a store requires explicit Prot_ext (storeIsExterior).');
  }
  const exteriorStore = pmType === 'store_enroulable' && storeIsExterior === true;
  if (exteriorStore && (windSpeedMs === undefined || !Number.isFinite(windSpeedMs) || windSpeedMs < 0 || vventlimAutoMs === undefined)) {
    throw new Error('GPM automatic law: an exterior store requires finite nonnegative corrected wind and authored Vventlim_auto.');
  }

  if (pmType === 'store_venitien') throw new Error('GPM automatic law: a Venetian blind has a law of its own, computeAutoVenetianRprot.');

  const jour = computeJourAuto(typeHorl, etpLux, { daySchedule, legalHour, saisonGpm });

  // ---- Automatic share: M_Rprot1_auto (Figure 44, habitation volet/store) ----
  const cell = AUTO_RES_VOLET_STORE[ioccZone ? 'occ' : 'inocc'][saisonGpm];
  const lightColumn = etpLux >= eclimAutoLux ? 'etpAbove' : 'etpBelow';
  const column = jour ? cell.day[lightColumn] : cell.night;
  const situation = `${ioccZone ? 'occ' : 'inocc'}/${saisonGpm}/${jour ? lightColumn : 'night'}`;
  const scheduleSettings = typeHorl === 2
    ? (['winter', 'mid', 'summer'] as const).map(season => [daySchedule![season].startHour, daySchedule![season].endHour])
    : undefined;
  const controller = JSON.stringify([pmType, typeHorl, eclimAutoLux, tophLimHighC, tophLimLowC, storeIsExterior, vventlimAutoMs, scheduleSettings]);
  let rprotAutoShare: number;
  let limb: 'high' | 'low' | undefined;
  // 🔧 AMB-083. §5.9.3.2.8 and Figure 31: the hysteresis is a function of θop,fin(h−1)
  // alone. Its axis carries no occupancy, season, clock or illuminance, so the
  // branch a temperature established outside the band is kept when the matrix
  // cell changes, through cells whose two limbs are equal and through the wind
  // override of Eqs. 190–191. Only x and y are read "dans une situation
  // donnée". A change of controller settings discards the branch.
  const remembered = previousThermalState?.controller === controller ? previousThermalState : undefined;
  const established = remembered ? remembered.limb : startsYear === true ? 'low' : undefined;
  const windForced = exteriorStore && windSpeedMs! >= vventlimAutoMs!;
  if (switchesByDirection) {
    limb = branchByDirection(remembered, tophLimHighC, tophLimLowC);
    rprotAutoShare = windForced ? 0 : column[limb];
  } else if (!windForced && column.high !== column.low) {
    limb = startsYear === true && prevHourOperativeC === undefined ? 'low'
      : resolveAutoLimb(prevHourOperativeC, tophLimHighC, tophLimLowC, established);
    rprotAutoShare = column[limb];
  } else {
    // The result does not depend on the branch here: follow the temperature
    // without requiring a branch.
    rprotAutoShare = windForced ? 0 : column.high;
    limb = prevHourOperativeC === undefined ? established
      : prevHourOperativeC > tophLimHighC ? 'high'
        : prevHourOperativeC < tophLimLowC ? 'low' : established;
  }
  const thermalState: AutoGpmThermalState | undefined = limb === undefined ? undefined : { situation, controller, limb,
    ...(switchesByDirection ? { lastC: prevHourOperativeC, beforeLastC: remembered?.lastC } : {}) };

  const hotDay = isHotAdaptiveDay(adaptiveComfortPeriod, prevDayMaxOperativeC);
  const derogationJour = computeJourManual(1, etpLux);
  // ---- Derogation share (occupation only): manual law, DEROGATION rows ----
  let rprotDerogationShare = 0;
  if (ioccZone) {
    const derogTables =
      pmType === 'volet' ? VOLET_DEROGATION_HAB : STORE_ENROULABLE_DEROGATION_HAB;
    const tables = detecPres ? derogTables.avecDetecteur : derogTables.sansDetecteur;

    // Wind rule for the derogation share (Eq. 190): stores, occupation
    // branch, CONVENTIONAL manual limit Vventlim_manu_se.
    const derogWindLimited =
      exteriorStore && windSpeedMs! >= VVENTLIM_MANU_SE_MS;

    if (derogWindLimited) {
      rprotDerogationShare = 0;
    } else if (derogationJour) {
      // The summer derogation row needs Topj−1_max. Figure 31's hourly
      // history cannot replace this separate daily input (§5.9.3.2.1).
      if (saisonGpm === 'summer' && !Number.isFinite(prevDayMaxOperativeC)) {
        throw new Error('GPM automatic law: summer daytime derogation requires finite Topj−1_max; only the first calendar day has a source-defined zero.');
      }
      const saisonKey = resolveSaisonKey(saisonGpm, prevDayMaxOperativeC);
      const rprot0 = tables.Rprot0[saisonKey];
      // ✅ Eq. 201: the second protection is out of use after a hot day of the adaptive period.
      rprotDerogationShare = hasSecondPM && !hotDay
        ? tables.RprotWithPm2[saisonKey]
        : proportionalLaw(etpLux, hotDay ? Math.max(TABLE_34_AUTOMATIC.day, rprot0) : rprot0, tables.Eclman[saisonKey]);
    } else {
      rprotDerogationShare = !hotDay ? tables.nightRprot : pmType === 'volet'
        ? Math.min(TABLE_34_AUTOMATIC.shutterNight, tables.nightRprot) : TABLE_34_AUTOMATIC.blindNight;
    }
  }

  const derogShare = clamp01(rprotDerogationShare);
  const autoShare = clamp01(rprotAutoShare);

  // Eq. (179): part_GPM = Pocc[z]·Pderog[z] in occupation, 0 in inoccupation.
  const partGpm = ioccZone ? poccZ * pderogZ : 0;
  const rprot = clamp01(partGpm * derogShare + (1 - partGpm) * autoShare);

  return {
    jour,
    derogationJour,
    rprotDerogationShare: derogShare,
    rprotAutoShare: autoShare,
    partGpm,
    rprot,
    thermalState,
  };
}

/**
 * @source ✅ Annexe III Figure41, residential manual Venetian rows (winter / mid-season / summer).
 * Original JORF physical306/printed188 and retained ministry PDF p203.
 * Private, immutable conventional data: §5.9.3.1 forbids caller modification.
 */
const VENETIAN_MANUAL_RESIDENTIAL = Object.freeze({
  winter: Object.freeze({ dayBelow: .2, dayAtOrAbove: .6, night: .8, inoccDay: .4, inoccNight: .7 }),
  mid: Object.freeze({ dayBelow: .1, dayAtOrAbove: .4, night: .8, inoccDay: .2, inoccNight: .7 }),
  summer: Object.freeze({ dayBelow: .2, dayAtOrAbove: .7, night: .8, inoccDay: .4, inoccNight: .7 }),
});

/**
 * @source ✅ Annexe III §5.9.3.6 Eq205/Table34, retained Ministry printed218:
 * Type-PM3 adaptive-period threshold cells at Etp**≥Eclim_manu_sv,
 * occupied90% and inoccupied70%; the specific branch repeats no hot-day predicate.
 */
const VENETIAN_D_ADAPTIVE_THRESHOLD = {
  /** @source ✅ Annexe III Eq205/Table34 (printed218): occupied threshold cell90%. */
  occupied: .9,
  /** @source ✅ Annexe III Eq205/Table34 (printed218): inoccupied threshold cell70%. */
  inoccupied: .7,
} as const;

/** Figure 41 with Table 34: how far people in the rooms lower the blinds they work, without the rule for the wind. */
function venetianShareOfPeople(season: SaisonGpm, jour: boolean, etpLux: number, adaptive: boolean): number {
  const row = VENETIAN_MANUAL_RESIDENTIAL[season];
  if (!jour) return row.night;
  if (etpLux < ECLIM_MANU_SV_LUX) return row.dayBelow;
  return adaptive ? VENETIAN_D_ADAPTIVE_THRESHOLD.occupied : row.dayAtOrAbove;
}

/** What an automatic Venetian blind in a home reads. It has no temperature limits and no presence detector. */
export interface AutoVenetianInputs {
  /** Type_horl: 0 = always day, 1 = twilight, 2 = set times. */
  readonly typeHorl: 0 | 1 | 2;
  readonly daySchedule?: GpmDaySchedule;
  /** Legal time at the start of the step, for set times (AMB-158). */
  readonly legalHour?: number;
  /** Etp** in lux (Eq. 176). */
  readonly etpLux: number;
  readonly ioccZone: boolean;
  readonly saisonGpm: SaisonGpm;
  /** Prot_ext. The wind raises a blind outside only. */
  readonly storeIsExterior: boolean;
  /** Vvent,c in m/s, needed for a blind outside. */
  readonly windSpeedMs?: number;
  readonly poccZ: number;
  readonly pderogZ: number;
  /** Eclim_auto_sv in lux. Table 33 gives no conventional value. */
  readonly eclimAutoLux: number;
  /** Vventlim_auto_sv in m/s, needed for a blind outside. Table 33 gives no conventional value. */
  readonly vventlimAutoMs?: number;
  /** Isconf_adapt of the hour in Th-D. Absent in Th-B and Th-C. */
  readonly adaptiveComfortPeriod?: boolean;
}

function requireAutoVenetianInputs(input: AutoVenetianInputs): void {
  const context = 'GPM automatic Venetian law';
  const nonnegative = (value: number | undefined) => value !== undefined && Number.isFinite(value) && value >= 0;
  if (!nonnegative(input.etpLux)) throw new Error(`${context}: Etp** must be finite nonnegative lux.`);
  if (!nonnegative(input.eclimAutoLux)) throw new Error(`${context}: Eclim_auto_sv must be declared, finite and nonnegative. Table 33 gives no conventional value.`);
  if (![input.poccZ, input.pderogZ].every(share => nonnegative(share) && share <= 1)) throw new Error(`${context}: Pocc[z] and Pderog[z] lie in [0,1].`);
  if (typeof input.ioccZone !== 'boolean' || typeof input.storeIsExterior !== 'boolean') throw new Error(`${context}: requires explicit zone occupancy and Prot_ext.`);
  if (input.storeIsExterior && !nonnegative(input.windSpeedMs)) throw new Error(`${context}: a blind outside requires the corrected wind speed.`);
  if (input.storeIsExterior && !nonnegative(input.vventlimAutoMs)) {
    throw new Error(`${context}: a blind outside requires Vventlim_auto_sv. Table 33 gives no conventional value.`);
  }
}

/**
 * ✅ §5.9.3.4.3.1, Eqs. 194 and 195 with Figure 46, homes: the automatic Venetian blind, slats that follow the sun or stand at 45° alike.
 * 🔧 AMB-212: the figure has its light limit in an empty zone too, the overruled share follows Figure 41,
 * and Table 34 changes that share alone. 🔧 AMB-219: day and night of that share come from the light, those of the rest from the clock.
 */
export function computeAutoVenetianRprot(input: AutoVenetianInputs): Omit<AutoGpmResult, 'thermalState'> {
  requireAutoVenetianInputs(input);
  const { etpLux, ioccZone, saisonGpm, storeIsExterior } = input;
  const jour = computeJourAuto(input.typeHorl, etpLux, input);
  const derogationJour = computeJourManual(1, etpLux);
  const cell = AUTO_RES_VENITIEN[ioccZone ? 'occ' : 'inocc'][saisonGpm];
  // Figure 46 does not look at the temperature: both columns of the container are equal.
  const { high } = jour ? cell.day[etpLux >= input.eclimAutoLux ? 'etpAbove' : 'etpBelow'] : cell.night;
  const raisedFrom = (limit: number) => storeIsExterior && input.windSpeedMs! >= limit;
  const rprotAutoShare = raisedFrom(input.vventlimAutoMs!) ? 0 : high;
  const rprotDerogationShare = !ioccZone || raisedFrom(VVENTLIM_MANU_SV_MS) ? 0
    : venetianShareOfPeople(saisonGpm, derogationJour, etpLux, input.adaptiveComfortPeriod === true);
  const partGpm = ioccZone ? input.poccZ * input.pderogZ : 0;
  return { jour, derogationJour, rprotDerogationShare, rprotAutoShare, partGpm, rprot: partGpm * rprotDerogationShare + (1 - partGpm) * rprotAutoShare };
}

/** REQ-024 / AMB-026. Manual Venetian blind closure under Annex III §5.9. */
function manualVenetianRprot(input: ManualVenetianInputs): ManualGpmResult {
  const context = 'GPM manual Venetian law';
  const allowed = ['pmType', 'mode', 'usage', 'hasSecondPM', 'etpLux', 'ioccGpm',
    'saisonGpm', 'storeIsExterior', 'windSpeedMs', ...(input.mode === CalculationMode.TH_D ? ['adaptiveComfortPeriod'] : [])];
  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) throw new Error(`${context}: ${key} is not an input to this conventional branch.`);
  }
  if (input.mode !== CalculationMode.TH_B && input.mode !== CalculationMode.TH_C && input.mode !== CalculationMode.TH_D) {
    throw new Error(`${context}: an explicit Th-B, Th-C or Th-D mode is required; automatic Venetian is not admitted.`);
  }
  if (input.mode === CalculationMode.TH_D && typeof input.adaptiveComfortPeriod !== 'boolean') {
    throw new Error(`${context}: Th-D requires an explicit adaptive-comfort flag.`);
  }
  if (input.usage !== UsageType.SINGLE_FAMILY_HOUSE && input.usage !== UsageType.COLLECTIVE_HOUSING) {
    throw new Error(`${context}: explicit residential usage 1 or 2 is required for Figure41.`);
  }
  if (input.hasSecondPM !== false) throw new Error(`${context}: requires explicit PM2=false; complete PM2 integration is not admitted.`);
  if (!Number.isFinite(input.etpLux) || input.etpLux < 0) throw new Error(`${context}: Etp** must be finite nonnegative lux.`);
  if (input.ioccGpm !== -1 && input.ioccGpm !== 0 && input.ioccGpm !== 1) throw new Error(`${context}: iocc_gpm must explicitly be -1, 0 or 1.`);
  if (input.saisonGpm !== 'winter' && input.saisonGpm !== 'mid' && input.saisonGpm !== 'summer') {
    throw new Error(`${context}: explicit winter, mid or summer Saison_GPM is required.`);
  }
  if (input.storeIsExterior !== undefined && typeof input.storeIsExterior !== 'boolean') {
    throw new Error(`${context}: supplied Prot_ext must be boolean.`);
  }
  if (input.windSpeedMs !== undefined && (!Number.isFinite(input.windSpeedMs) || input.windSpeedMs < 0)) {
    throw new Error(`${context}: supplied corrected Vvent,c must be finite nonnegative m/s.`);
  }
  const occupied = input.ioccGpm === 1;
  if (occupied && typeof input.storeIsExterior !== 'boolean') throw new Error(`${context}: occupied branch requires explicit Prot_ext.`);
  if (occupied && input.storeIsExterior && input.windSpeedMs === undefined) throw new Error(`${context}: occupied exterior branch requires corrected Vvent,c.`);

  // ✅ Eq185 has the same printed day/night predicate as Eq183.
  const jour = computeJourManual(input.ioccGpm, input.etpLux);
  const row = VENETIAN_MANUAL_RESIDENTIAL[input.saisonGpm];
  const partGpm = occupied ? figure34UsageParameters(input.usage).pocc : 0;
  // ✅ Eq196: wind cutout belongs only to the outer occupied branch.
  const windLimited = occupied && input.storeIsExterior === true && input.windSpeedMs! >= VVENTLIM_MANU_SV_MS;
  // ✅ Eq205/Table34 modifies Type-PM3 threshold cells in the actual adaptive
  // period without the hot predicate printed for Types1/2 (Eqs203/204).
  // The introduction mentions hot days generally. The specific Type 3 equation governs here.
  const adaptive = input.mode === CalculationMode.TH_D && input.adaptiveComfortPeriod === true;
  const adaptiveAbove = adaptive && jour && input.etpLux >= ECLIM_MANU_SV_LUX;
  const rprotOccupiedShare = !occupied || windLimited ? 0 : venetianShareOfPeople(input.saisonGpm, jour, input.etpLux, adaptive);
  // ✅ Eq197: in zone inoccupation the occupied share is zero; no wind clause.
  const rprotUnoccupiedShare = windLimited ? 0 : jour ? adaptiveAbove ? VENETIAN_D_ADAPTIVE_THRESHOLD.inoccupied : row.inoccDay : row.inoccNight;
  return { jour, rprotOccupiedShare, rprotUnoccupiedShare, partGpm,
    // ✅ Unnumbered protected-PM expression immediately after Eq209, §5.10.3.5.2.
    rprot: partGpm * rprotOccupiedShare + (1 - partGpm) * rprotUnoccupiedShare };
}

/** Published manual PM1 control; Venetian uses its separate explicit contract. */
export function computeManualRprot(inputs: ManualGpmInputs): ManualGpmResult {
  if (inputs.pmType === 'store_venitien') return manualVenetianRprot(inputs);
  const {
    pmType,
    motorized,
    hasSecondPM,
    etpLux,
    ioccGpm,
    saisonGpm,
    prevDayMaxOperativeC,
    windSpeedMs,
    storeIsExterior,
    poccZ,
  } = inputs;

  if (!isFinite(etpLux) || etpLux < 0) {
    throw new Error(`GPM manual law: invalid Etp**=${etpLux} lux (must be finite and ≥ 0)`);
  }
  if (!isFinite(poccZ) || poccZ < 0 || poccZ > 1) {
    throw new Error(`GPM manual law: invalid Pocc[z]=${poccZ} (must be in [0,1])`);
  }

  const matrices = pmType === 'volet' ? VOLET_MANUAL_HAB : STORE_ENROULABLE_MANUAL_HAB;
  const tables = motorized ? matrices.motorized : matrices.nonMotorized;

  const jour = computeJourManual(ioccGpm, etpLux);

  // Wind-limit rule (§5.9.3.4.2.2): external stores enroulables are raised
  // (both shares set to 0) at Vvent,c ≥ Vventlim_manu_se — but ONLY in the
  // occupation branch. The manual inoccupation branch has no wind clause
  // (nobody is present to raise the store; contrast the automatic law
  // Eq. (191), which repeats the clause in inoccupation). Volets have no
  // wind rule at all. Prot_ext is explicit; it is never inferred from a
  // PM family or product label.
  if (pmType === 'store_enroulable' && typeof storeIsExterior !== 'boolean') {
    throw new Error('GPM manual law: store enroulable requires explicit Prot_ext (storeIsExterior).');
  }
  const exteriorStoreWindBranch =
    ioccGpm === 1 && pmType === 'store_enroulable' && storeIsExterior === true;
  if (exteriorStoreWindBranch && (typeof windSpeedMs !== 'number' || !isFinite(windSpeedMs) || windSpeedMs < 0)) {
    throw new Error(`GPM manual law: exterior store requires finite non-negative Vvent,c; received ${String(windSpeedMs)} m/s.`);
  }
  const windLimited = exteriorStoreWindBranch && windSpeedMs! >= VVENTLIM_MANU_SE_MS;

  let rprotOccupiedShare: number;
  let rprotUnoccupiedShare: number;
  if (windLimited) {
    // Eq. (192) fixes both shares before its otherwise matrix branch.
    rprotOccupiedShare = 0;
    rprotUnoccupiedShare = 0;
  } else if (jour) {
    const saisonKey = resolveSaisonKey(saisonGpm, prevDayMaxOperativeC);
    rprotOccupiedShare = hasSecondPM
      ? tables.occ.RprotWithPm2[saisonKey]
      : proportionalLaw(etpLux, tables.occ.Rprot0[saisonKey], tables.occ.Eclman[saisonKey]);
    // Figure 35/38 inoccupation daytime values: "idem avec ou sans PM2".
    rprotUnoccupiedShare = tables.inocc.RprotDay[saisonKey];
  } else {
    // Figure 35/38 night cells do not consume the previous-day maximum.
    rprotOccupiedShare = tables.occ.nightRprot;
    rprotUnoccupiedShare = tables.inocc.nightRprot;
  }

  const occShare = clamp01(rprotOccupiedShare);
  const inoccShare = clamp01(rprotUnoccupiedShare);

  // Eq. (178): part_GPM = Pocc[z] in occupation, 0 in inoccupation. With
  // part_GPM = 0 the aggregate reduces to the inoccupation share (Eq. (187)).
  const partGpm = ioccGpm === 1 ? poccZ : 0;
  const rprot = clamp01(partGpm * occShare + (1 - partGpm) * inoccShare);

  return {
    jour,
    rprotOccupiedShare: occShare,
    rprotUnoccupiedShare: inoccShare,
    partGpm,
    rprot,
  };
}
