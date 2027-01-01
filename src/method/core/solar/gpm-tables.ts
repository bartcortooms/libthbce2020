export type SaisonKey = 'winter' | 'mid' | 'summer_below' | 'summer_above';

/** A night cell that differs by season, as Figure 39 prints them. The day before never matters at night. */
export type NightBySeason = Readonly<Record<'winter' | 'mid' | 'summer', number>>;

export interface OccManualMatrix<Night = number> {
  Rprot0: Record<SaisonKey, number>; // fraction 0..1
  Eclman: Record<SaisonKey, number>; // lux
  RprotWithPm2: Record<SaisonKey, number>; // day Rprot when PM2 branch applies (fraction 0..1)
  nightRprot: Night; // fraction 0..1
  Ecl2?: Partial<Record<SaisonKey, number>>; // lux (optional)
}

interface InoccManualMatrix<Night = number> {
  RprotDay: Record<SaisonKey, number>; // fraction 0..1
  nightRprot: Night; // fraction 0..1
}

export interface ManualVoletMatrices<Night = number> {
  nonMotorized: { occ: OccManualMatrix<Night>; inocc: InoccManualMatrix<Night> };
  motorized: { occ: OccManualMatrix<Night>; inocc: InoccManualMatrix<Night> };
}

// Annex III – 5.9.3.3.1 "Cas de la gestion manuelle" – Figure 35 (Habitation, hôtellerie et hébergement)
// Transcribed values: percentages converted to fractions, lux thresholds as-is.
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.3.3.1, Figure 35 (A6242–6259): habitation manual nonmotorized/motorized occupied and unoccupied volet rows.
 * Printed closure percentages become dimensionless fractions; Ecl1/Ecl2 retain lux. English keys represent source rows, not prescribed identifiers.
 * These conventional cells do not admit unsupported PM2/control paths or alter the separate Th-D §5.9.3.6 overlay.
 */
export const VOLET_MANUAL_HAB: ManualVoletMatrices = {
  nonMotorized: {
    occ: {
      Rprot0: { winter: 0.15, mid: 0.15, summer_below: 0.20, summer_above: 0.25 },
      Eclman: { winter: 100000, mid: 100000, summer_below: 80000, summer_above: 60000 },
      RprotWithPm2: { winter: 0.15, mid: 0.15, summer_below: 0.20, summer_above: 0.40 },
      nightRprot: 0.80,
      Ecl2: { winter: 100000, mid: 80000, summer_below: 30000 },
    },
    inocc: {
      RprotDay: { winter: 0.20, mid: 0.20, summer_below: 0.20, summer_above: 0.40 },
      nightRprot: 0.70,
    },
  },
  motorized: {
    occ: {
      Rprot0: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.30 },
      Eclman: { winter: 100000, mid: 100000, summer_below: 60000, summer_above: 40000 },
      RprotWithPm2: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.40 },
      nightRprot: 0.90,
      Ecl2: { winter: 100000, mid: 60000, summer_below: 20000 },
    },
    inocc: {
      RprotDay: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.50 },
      nightRprot: 0.80,
    },
  },
};

/**
 * REQ-024: "gestion automatique / occupation / dérogation manuelle" rows of
 * the conventional matrices — the occupied-share law under AUTOMATIC
 * management (type-GPM=1, §5.9.3.4.1.1/§5.9.3.4.2.1): Rprot1_partGPM,b is
 * "déterminé en gestion manuelle par dérogation". Selected by Detec_pres
 * (type-GPM-manu=1 avec détecteur / 2 sans détecteur, §5.9.3.2.5).
 * Derogation applies in occupation only (part_GPM = 0 in inoccupation,
 * Eq. 179), so only the occupation block exists.
 */
export interface DerogationMatrices<Night = number> {
  sansDetecteur: OccManualMatrix<Night>;
  avecDetecteur: OccManualMatrix<Night>;
}

// Annex III – §5.9.3.3.1 Figure 35 (Habitation, volets) — derogation rows.
// ✅ Convert percentages to fractions and retain illuminance values in lux.
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.3.3.1, Figure 35 (A6234–6241): habitation occupied automatic-management manual-derogation volet rows, with/without presence detector.
 * Printed closure percentages become dimensionless fractions; Ecl1/Ecl2 retain lux. English keys represent source rows, not prescribed identifiers.
 * These conventional cells do not admit unsupported PM2/control paths or alter the separate Th-D §5.9.3.6 overlay.
 */
export const VOLET_DEROGATION_HAB: DerogationMatrices = {
  sansDetecteur: {
    Rprot0: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.30 },
    Eclman: { winter: 100000, mid: 100000, summer_below: 60000, summer_above: 40000 },
    RprotWithPm2: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.50 },
    nightRprot: 0.80,
    Ecl2: { winter: 100000, mid: 60000, summer_below: 30000 },
  },
  avecDetecteur: {
    Rprot0: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.30 },
    Eclman: { winter: 100000, mid: 100000, summer_below: 50000, summer_above: 30000 },
    RprotWithPm2: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.50 },
    nightRprot: 0.90,
    // "idem avec ou sans détecteur de présence"
    Ecl2: { winter: 100000, mid: 60000, summer_below: 30000 },
  },
};

// Annex III – §5.9.3.3.1 Figure 38 (Habitation, stores enroulables) —
// derogation rows. ✅
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.3.3.1, Figure 38 (A6332–6340): habitation occupied automatic-management manual-derogation roller rows, with/without presence detector.
 * Printed closure percentages become dimensionless fractions; Ecl1/Ecl2 retain lux. English keys represent source rows, not prescribed identifiers.
 * These conventional cells do not admit unsupported PM2/control paths or alter the separate Th-D §5.9.3.6 overlay.
 */
export const STORE_ENROULABLE_DEROGATION_HAB: DerogationMatrices = {
  sansDetecteur: {
    Rprot0: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.30 },
    Eclman: { winter: 100000, mid: 60000, summer_below: 50000, summer_above: 30000 },
    RprotWithPm2: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.50 },
    nightRprot: 0.10,
    Ecl2: { winter: 100000, mid: 60000, summer_below: 30000 },
  },
  avecDetecteur: {
    Rprot0: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.30 },
    Eclman: { winter: 60000, mid: 60000, summer_below: 40000, summer_above: 30000 },
    RprotWithPm2: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.50 },
    nightRprot: 0.10,
    // "idem avec ou sans détecteur de présence"
    Ecl2: { winter: 100000, mid: 60000, summer_below: 30000 },
  },
};

// Annex III – 5.9.3.4.2 (Habitation) – Store enroulable (manual)
// Transcribed from conventional matrix (percentages to fractions, lux as-is).
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.3.3.1, Figure 38 (A6341–6358): habitation manual nonmotorized/motorized occupied and unoccupied roller rows.
 * Printed closure percentages become dimensionless fractions; Ecl1/Ecl2 retain lux. English keys represent source rows, not prescribed identifiers.
 * These conventional cells do not admit unsupported PM2/control paths or alter the separate Th-D §5.9.3.6 overlay.
 */
export const STORE_ENROULABLE_MANUAL_HAB: ManualVoletMatrices = {
  nonMotorized: {
    occ: {
      Rprot0: { winter: 0.10, mid: 0.10, summer_below: 0.15, summer_above: 0.20 },
      Eclman: { winter: 100000, mid: 80000, summer_below: 60000, summer_above: 40000 },
      RprotWithPm2: { winter: 0.10, mid: 0.10, summer_below: 0.15, summer_above: 0.40 },
      nightRprot: 0.10,
      Ecl2: { winter: 100000, mid: 80000, summer_below: 30000 },
    },
    inocc: {
      RprotDay: { winter: 0.10, mid: 0.20, summer_below: 0.30, summer_above: 0.40 },
      nightRprot: 0.20,
    },
  },
  motorized: {
    occ: {
      Rprot0: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.30 },
      Eclman: { winter: 100000, mid: 60000, summer_below: 50000, summer_above: 30000 },
      RprotWithPm2: { winter: 0.10, mid: 0.10, summer_below: 0.20, summer_above: 0.50 },
      nightRprot: 0.10,
      Ecl2: { winter: 100000, mid: 60000, summer_below: 20000 },
    },
    inocc: {
      RprotDay: { winter: 0.10, mid: 0.20, summer_below: 0.30, summer_above: 0.60 },
      nightRprot: 0.10,
    },
  },
};

const bySeason = (winter: number, mid: number, summer_below: number, summer_above: number): Record<SaisonKey, number> => ({ winter, mid, summer_below, summer_above });
/** Figures 36 and 39 print one Ecl2 for both summer rows. */
const secondBlind = (winter: number, mid: number, summer_below: number): Partial<Record<SaisonKey, number>> => ({ winter, mid, summer_below });
const nights = (winter: number, mid: number, summer: number): NightBySeason => ({ winter, mid, summer });

/** @source ✅ Annexe III §5.9.3.3.1, Figure 36 (p. 197): shutters of offices worked by hand, without and with a motor. */
export const VOLET_MANUAL_BUREAU: ManualVoletMatrices = {
  nonMotorized: {
    occ: {
      Rprot0: bySeason(0.10, 0.10, 0.10, 0.15), Eclman: bySeason(80000, 100000, 80000, 60000),
      RprotWithPm2: bySeason(0.10, 0.10, 0.20, 0.20), nightRprot: 0.30, Ecl2: secondBlind(60000, 80000, 40000),
    },
    inocc: { RprotDay: bySeason(0.10, 0.10, 0.20, 0.30), nightRprot: 0.30 },
  },
  motorized: {
    occ: {
      Rprot0: bySeason(0.05, 0.05, 0.15, 0.20), Eclman: bySeason(80000, 100000, 80000, 60000),
      RprotWithPm2: bySeason(0.05, 0.05, 0.30, 0.30), nightRprot: 0.70, Ecl2: secondBlind(60000, 80000, 30000),
    },
    inocc: { RprotDay: bySeason(0.10, 0.10, 0.30, 0.40), nightRprot: 0.70 },
  },
};

/** @source ✅ Annexe III §5.9.3.3.1, Figure 36 (p. 197): automatic shutters of offices, for people who overrule them. */
export const VOLET_DEROGATION_BUREAU: DerogationMatrices = {
  sansDetecteur: {
    Rprot0: bySeason(0.05, 0.05, 0.15, 0.20), Eclman: bySeason(80000, 100000, 80000, 60000),
    RprotWithPm2: bySeason(0.05, 0.05, 0.30, 0.30), nightRprot: 0.90, Ecl2: secondBlind(80000, 80000, 20000),
  },
  avecDetecteur: {
    Rprot0: bySeason(0.05, 0.05, 0.15, 0.20), Eclman: bySeason(80000, 100000, 70000, 50000),
    RprotWithPm2: bySeason(0.05, 0.05, 0.30, 0.30), nightRprot: 0.90, Ecl2: secondBlind(80000, 80000, 20000),
  },
};

/** @source ✅ Annexe III §5.9.3.3.1, Figure 39 (p. 200): roller blinds of offices worked by hand, without and with a motor. */
export const STORE_ENROULABLE_MANUAL_BUREAU: ManualVoletMatrices<number | NightBySeason> = {
  nonMotorized: {
    occ: {
      Rprot0: bySeason(0.15, 0.15, 0.20, 0.25), Eclman: bySeason(60000, 80000, 40000, 40000),
      RprotWithPm2: bySeason(0.10, 0.15, 0.35, 0.40), nightRprot: 0.10, Ecl2: secondBlind(60000, 80000, 40000),
    },
    inocc: { RprotDay: bySeason(0.15, 0.15, 0.25, 0.30), nightRprot: nights(0.15, 0.15, 0.20) },
  },
  motorized: {
    occ: {
      Rprot0: bySeason(0.10, 0.10, 0.25, 0.30), Eclman: bySeason(60000, 80000, 30000, 30000),
      RprotWithPm2: bySeason(0.10, 0.20, 0.45, 0.50), nightRprot: 0.10, Ecl2: secondBlind(60000, 80000, 30000),
    },
    inocc: { RprotDay: bySeason(0.10, 0.10, 0.30, 0.40), nightRprot: nights(0.10, 0.10, 0.15) },
  },
};

/** @source ✅ Annexe III §5.9.3.3.1, Figure 39 (p. 200): automatic roller blinds of offices, for people who overrule them. */
export const STORE_ENROULABLE_DEROGATION_BUREAU: DerogationMatrices<NightBySeason> = {
  sansDetecteur: {
    Rprot0: bySeason(0.10, 0.10, 0.25, 0.30), Eclman: bySeason(60000, 80000, 30000, 30000),
    RprotWithPm2: bySeason(0.10, 0.20, 0.45, 0.50), nightRprot: nights(0.15, 0.15, 0.20), Ecl2: secondBlind(80000, 80000, 20000),
  },
  avecDetecteur: {
    Rprot0: bySeason(0.10, 0.10, 0.25, 0.30), Eclman: bySeason(60000, 80000, 20000, 20000),
    RprotWithPm2: bySeason(0.10, 0.20, 0.45, 0.50), nightRprot: nights(0.10, 0.10, 0.15), Ecl2: secondBlind(80000, 80000, 20000),
  },
};

/** How far people lower a Venetian blind: by day below and from Eclim_manu_sv, at night, and in empty rooms by day and at night. */
export type VenetianRows = Readonly<Record<'winter' | 'mid' | 'summer',
  Readonly<Record<'dayBelow' | 'dayAtOrAbove' | 'night' | 'inoccDay' | 'inoccNight', number>>>>;

/** @source ✅ Annexe III §5.9.3.3.1, Figure 41 (p. 203): Venetian blinds of homes. */
export const VENITIEN_MANUAL_HAB: VenetianRows = {
  winter: { dayBelow: 0.2, dayAtOrAbove: 0.6, night: 0.8, inoccDay: 0.4, inoccNight: 0.7 },
  mid: { dayBelow: 0.1, dayAtOrAbove: 0.4, night: 0.8, inoccDay: 0.2, inoccNight: 0.7 },
  summer: { dayBelow: 0.2, dayAtOrAbove: 0.7, night: 0.8, inoccDay: 0.4, inoccNight: 0.7 },
};

/** @source ✅ Annexe III §5.9.3.3.1, Figure 42 (p. 203): Venetian blinds of offices. */
export const VENITIEN_MANUAL_BUREAU: VenetianRows = {
  winter: { dayBelow: 0.2, dayAtOrAbove: 0.6, night: 0.2, inoccDay: 0.4, inoccNight: 0.4 },
  mid: { dayBelow: 0.1, dayAtOrAbove: 0.4, night: 0.1, inoccDay: 0.2, inoccNight: 0.2 },
  summer: { dayBelow: 0.2, dayAtOrAbove: 0.7, night: 0.2, inoccDay: 0.4, inoccNight: 0.4 },
};

/*
 * Teaching (uses 4 to 7): Figures 37 (p. 198), 40 (p. 201) and 43 (p. 203) print by day what those of offices print. They differ at night, so
 * only the nights stand here.
 */
const withNights = <A, B>({ nonMotorized, motorized }: ManualVoletMatrices<A>, byHand: readonly [B, B], withMotor: readonly [B, B]): ManualVoletMatrices<B> => ({
  nonMotorized: { occ: { ...nonMotorized.occ, nightRprot: byHand[0] }, inocc: { ...nonMotorized.inocc, nightRprot: byHand[1] } },
  motorized: { occ: { ...motorized.occ, nightRprot: withMotor[0] }, inocc: { ...motorized.inocc, nightRprot: withMotor[1] } },
});
const overruledAtNight = <A>({ sansDetecteur, avecDetecteur }: DerogationMatrices<A>, without: number, withDetector: number): DerogationMatrices => ({
  sansDetecteur: { ...sansDetecteur, nightRprot: without }, avecDetecteur: { ...avecDetecteur, nightRprot: withDetector },
});

/** @source ✅ Annexe III §5.9.3.3.1, Figure 37 (p. 198): shutters of teaching. Night with people and without, by hand and with a motor. */
export const VOLET_MANUAL_TEACHING: ManualVoletMatrices = withNights(VOLET_MANUAL_BUREAU, [0.90, 0.60], [0.90, 0.90]);
export const VOLET_DEROGATION_TEACHING: DerogationMatrices = overruledAtNight(VOLET_DEROGATION_BUREAU, 0.20, 0.20);
/** @source ✅ Annexe III §5.9.3.3.1, Figure 40 (p. 201): roller blinds of teaching. */
export const STORE_ENROULABLE_MANUAL_TEACHING: ManualVoletMatrices = withNights(STORE_ENROULABLE_MANUAL_BUREAU, [0.10, 0.10], [0.10, 0.10]);
export const STORE_ENROULABLE_DEROGATION_TEACHING: DerogationMatrices = overruledAtNight(STORE_ENROULABLE_DEROGATION_BUREAU, 0.15, 0.10);
/** @source ✅ Annexe III §5.9.3.3.1, Figure 43 (p. 203): Venetian blinds of teaching. */
export const VENITIEN_MANUAL_TEACHING: VenetianRows = {
  winter: { ...VENITIEN_MANUAL_BUREAU.winter, inoccNight: 0.9 }, mid: { ...VENITIEN_MANUAL_BUREAU.mid, inoccNight: 0.9 }, summer: { ...VENITIEN_MANUAL_BUREAU.summer, inoccNight: 0.9 },
};

/*
 * Restaurants (uses 13 to 16, 26 and 27): Figures 37-1 (p. 198), 40-1 (p. 201) and 43-1 (p. 204), new in the edition of 2026. They print what
 * those of offices print, except the nights of shutters and of roller blinds by hand, the 150 000 lux of shutters and shutters in empty rooms.
 */
const at150000lux = { Eclman: bySeason(150000, 150000, 150000, 150000), nightRprot: 0.10 };
/** @source ✅ Annexe III §5.9.3.3.1, Figure 37-1 (p. 198): shutters of restaurants. */
export const VOLET_MANUAL_RESTAURANT: ManualVoletMatrices = {
  nonMotorized: { occ: { ...VOLET_MANUAL_BUREAU.nonMotorized.occ, ...at150000lux }, inocc: { RprotDay: bySeason(0.05, 0.10, 0.20, 0.40), nightRprot: 0.90 } },
  motorized: { occ: { ...VOLET_MANUAL_BUREAU.motorized.occ, ...at150000lux }, inocc: { RprotDay: bySeason(0.05, 0.10, 0.20, 0.50), nightRprot: 0.90 } },
};
export const VOLET_DEROGATION_RESTAURANT: DerogationMatrices = {
  sansDetecteur: { ...VOLET_DEROGATION_BUREAU.sansDetecteur, ...at150000lux }, avecDetecteur: { ...VOLET_DEROGATION_BUREAU.avecDetecteur, ...at150000lux },
};
/** @source ✅ Annexe III §5.9.3.3.1, Figure 40-1 (p. 201): roller blinds of restaurants worked by hand. Night with people and without. */
export const STORE_ENROULABLE_MANUAL_RESTAURANT: ManualVoletMatrices = withNights(STORE_ENROULABLE_MANUAL_BUREAU, [0.10, 0.80], [0.10, 0.90]);

/** @source ✅ Annexe III §5.9.3.3.1, Figure 37-2 (p. 199): shutters of the night part of health establishments, new in the edition of 2026. */
export const VOLET_MANUAL_HOSPITAL: ManualVoletMatrices = {
  nonMotorized: {
    occ: {
      Rprot0: bySeason(0.15, 0.15, 0.20, 0.25), Eclman: bySeason(60000, 80000, 40000, 40000),
      RprotWithPm2: bySeason(0.15, 0.15, 0.20, 0.40), nightRprot: 0.80, Ecl2: secondBlind(60000, 80000, 40000),
    },
    inocc: { RprotDay: bySeason(0.20, 0.20, 0.20, 0.40), nightRprot: 0.70 },
  },
  motorized: {
    occ: {
      Rprot0: bySeason(0.10, 0.10, 0.20, 0.30), Eclman: bySeason(60000, 80000, 30000, 30000),
      RprotWithPm2: bySeason(0.10, 0.10, 0.20, 0.40), nightRprot: 0.90, Ecl2: secondBlind(60000, 80000, 30000),
    },
    inocc: { RprotDay: bySeason(0.10, 0.10, 0.20, 0.50), nightRprot: 0.80 },
  },
};
export const VOLET_DEROGATION_HOSPITAL: DerogationMatrices = {
  sansDetecteur: {
    Rprot0: bySeason(0.10, 0.10, 0.20, 0.30), Eclman: bySeason(60000, 80000, 30000, 30000),
    RprotWithPm2: bySeason(0.10, 0.10, 0.20, 0.50), nightRprot: 0.80, Ecl2: secondBlind(80000, 80000, 20000),
  },
  avecDetecteur: {
    Rprot0: bySeason(0.10, 0.10, 0.20, 0.30), Eclman: bySeason(60000, 80000, 20000, 20000),
    RprotWithPm2: bySeason(0.10, 0.10, 0.20, 0.50), nightRprot: 0.90, Ecl2: secondBlind(80000, 80000, 20000),
  },
};

/*
 * « Autres usages » (uses 17, 18, 22 to 25 and 28 of Figure 34): Figures 37-3 (p. 199) and 40-3 (p. 202), new in the edition of 2026. Every row
 * prints the same: 20 % closed by day whatever the season, 200 000 lux, and one ratio for all nights, 80 % for shutters and 20 % for roller blinds.
 */
const others = (nightRprot: number) => {
  const occ: OccManualMatrix = { Rprot0: bySeason(0.20, 0.20, 0.20, 0.20), Eclman: bySeason(200000, 200000, 200000, 200000),
    RprotWithPm2: bySeason(0.20, 0.20, 0.20, 0.20), nightRprot, Ecl2: secondBlind(200000, 200000, 200000) };
  const row = { occ, inocc: { RprotDay: bySeason(0.20, 0.20, 0.20, 0.20), nightRprot } };
  return { manual: { nonMotorized: row, motorized: row } satisfies ManualVoletMatrices, derogation: { sansDetecteur: occ, avecDetecteur: occ } satisfies DerogationMatrices };
};
const shuttersOfOthers = others(0.80), rollerBlindsOfOthers = others(0.20);
/** @source ✅ Annexe III §5.9.3.3.1, Figure 37-3 (p. 199): shutters of the other uses. */
export const VOLET_MANUAL_OTHERS: ManualVoletMatrices = shuttersOfOthers.manual;
export const VOLET_DEROGATION_OTHERS: DerogationMatrices = shuttersOfOthers.derogation;
/** @source ✅ Annexe III §5.9.3.3.1, Figure 40-3 (p. 202): roller blinds of the other uses. */
export const STORE_ENROULABLE_MANUAL_OTHERS: ManualVoletMatrices = rollerBlindsOfOthers.manual;
export const STORE_ENROULABLE_DEROGATION_OTHERS: DerogationMatrices = rollerBlindsOfOthers.derogation;
