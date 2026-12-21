export type SaisonKey = 'winter' | 'mid' | 'summer_below' | 'summer_above';

export interface OccManualMatrix {
  Rprot0: Record<SaisonKey, number>; // fraction 0..1
  Eclman: Record<SaisonKey, number>; // lux
  RprotWithPm2: Record<SaisonKey, number>; // day Rprot when PM2 branch applies (fraction 0..1)
  nightRprot: number; // fraction 0..1
  Ecl2?: Partial<Record<SaisonKey, number>>; // lux (optional)
}

interface InoccManualMatrix {
  RprotDay: Record<SaisonKey, number>; // fraction 0..1
  nightRprot: number; // fraction 0..1
}

export interface ManualVoletMatrices {
  nonMotorized: { occ: OccManualMatrix; inocc: InoccManualMatrix };
  motorized: { occ: OccManualMatrix; inocc: InoccManualMatrix };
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
export interface DerogationMatrices {
  sansDetecteur: OccManualMatrix;
  avecDetecteur: OccManualMatrix;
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
