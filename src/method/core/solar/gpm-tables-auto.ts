/**
 * REQ-024. Annexe III §5.9.3.3.2, automatic residential control matrices.
 * Figure 44 supplies the shutter and roller-blind ratios. Section 5.9.2
 * gives no conventional device thresholds for Eclim_auto, Toph-1limh/b or
 * Vventlim, so callers must supply them. Figure 46 has those of Venetian blinds,
 * which look at the light but not at the temperature.
 *
 * 'high' = the "Toph-1limh_auto < θop,fin(h−1)" column;
 * 'low'  = the "θop,fin(h−1) < Toph-1limb_auto" column.
 * Note the occupied-summer-NIGHT asymmetry (high 0.50 / low 0.90) is in the
 * source: a warm evening keeps the shutters half-open for free cooling.
 */
export type Season = 'winter' | 'mid' | 'summer';

export interface AutoCell {
  day: {
    etpBelow: { high: number; low: number }; // fractions 0..1
    etpAbove: { high: number; low: number };
  };
  night: { high: number; low: number };
}

export interface AutoMatrix {
  occ: Record<Season, AutoCell>;
  inocc: Record<Season, AutoCell>;
}

// Annex III 5.9.3.3.2 – Figure 44 (Habitation, volets/stores enroulables)
// ✅ Values transcribed from Annex III §5.9.3.3.2 (Habitation). Fractions are in [0,1].
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.3.3.2, Figure 44 (A6482–6494; J10530–10542): residential volet/roller closure table.
 * Printed percentages divided by 100 give dimensionless fractions. high/low map the printed operative high/low columns; API season/occupancy keys are representation.
 * Summer occupied night remains 0.50/0.90. Device thresholds and unresolved automatic history stay explicit under REQ-024.
 */
export const AUTO_RES_VOLET_STORE: AutoMatrix = {
  occ: {
    winter: {
      day: { etpBelow: { high: 0, low: 0 }, etpAbove: { high: 0, low: 0 } },
      night: { high: 1, low: 1 },
    },
    mid: {
      day: { etpBelow: { high: 0, low: 0 }, etpAbove: { high: 0.5, low: 0 } },
      night: { high: 1, low: 1 },
    },
    summer: {
      day: { etpBelow: { high: 0.5, low: 0 }, etpAbove: { high: 1, low: 0.75 } },
      night: { high: 0.5, low: 0.9 },
    },
  },
  inocc: {
    winter: {
      day: { etpBelow: { high: 0, low: 0 }, etpAbove: { high: 0, low: 0 } },
      night: { high: 1, low: 1 },
    },
    mid: {
      day: { etpBelow: { high: 0, low: 0 }, etpAbove: { high: 0.5, low: 0 } },
      night: { high: 1, low: 1 },
    },
    summer: {
      day: { etpBelow: { high: 1, low: 0.75 }, etpAbove: { high: 1, low: 0.75 } },
      night: { high: 0.5, low: 0.5 },
    },
  },
};

// Annex III 5.9.3.3.2 – Figure 46 (Habitation, stores vénitiens)
// ✅ Values transcribed from Annex III §5.9.3.3.2 (Habitation). Fractions are in [0,1].
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.3.3.2, Figure 46 (A6510–6521; J10558–10569): residential Venetian closure table.
 * Printed percentages divided by 100 give dimensionless fractions. The table has no high/low thermal split: duplicate equal keys are engineering container representation.
 * Consumer: computeAutoVenetianRprot (AMB-212).
 */
export const AUTO_RES_VENITIEN: AutoMatrix = {
  occ: {
    winter: {
      day: { etpBelow: { high: 0, low: 0 }, etpAbove: { high: 0, low: 0 } },
      night: { high: 1, low: 1 },
    },
    mid: {
      day: { etpBelow: { high: 0, low: 0 }, etpAbove: { high: 0.5, low: 0.5 } },
      night: { high: 1, low: 1 },
    },
    summer: {
      day: { etpBelow: { high: 1, low: 1 }, etpAbove: { high: 1, low: 1 } },
      night: { high: 0.5, low: 0.5 },
    },
  },
  inocc: {
    winter: {
      day: { etpBelow: { high: 0, low: 0 }, etpAbove: { high: 0, low: 0 } },
      night: { high: 1, low: 1 },
    },
    mid: {
      day: { etpBelow: { high: 0, low: 0 }, etpAbove: { high: 0.5, low: 0.5 } },
      night: { high: 1, low: 1 },
    },
    summer: {
      day: { etpBelow: { high: 1, low: 1 }, etpAbove: { high: 1, low: 1 } },
      night: { high: 0.5, low: 0.5 },
    },
  },
};

/** The two families of §5.9.3.3.2 differ in one place alone: in a summer night the automatic control opens everything outside homes. */
const openInSummerNights = ({ occ, inocc }: AutoMatrix): AutoMatrix => {
  const night = { high: 0, low: 0 };
  return { occ: { ...occ, summer: { ...occ.summer, night } }, inocc: { ...inocc, summer: { ...inocc.summer, night } } };
};
/** @source ✅ Annexe III §5.9.3.3.2, Figure 45 (p. 205): shutters and roller blinds of every use but homes, hotels and other lodging. */
export const AUTO_TERTIAIRE_VOLET_STORE: AutoMatrix = openInSummerNights(AUTO_RES_VOLET_STORE);
/** @source ✅ Annexe III §5.9.3.3.2, Figure 47 (p. 206): their Venetian blinds. */
export const AUTO_TERTIAIRE_VENITIEN: AutoMatrix = openInSummerNights(AUTO_RES_VENITIEN);

// Basic validation to ensure matrices remain within [0,1]
function validateAutoMatrix(name: string, m: AutoMatrix): void {
  const seasons: Season[] = ['winter','mid','summer'];
  for (const occKey of ['occ','inocc'] as const) {
    for (const s of seasons) {
      const cell = m[occKey][s];
      const fields = [
        cell.day.etpBelow.high,
        cell.day.etpBelow.low,
        cell.day.etpAbove.high,
        cell.day.etpAbove.low,
        cell.night.high,
        cell.night.low,
      ];
      for (const v of fields) {
        if (!isFinite(v) || v < 0 || v > 1) {
          throw new Error(`AUTO matrix ${name} has out-of-range value ${v} for ${occKey}/${s}`);
        }
      }
    }
  }
}

validateAutoMatrix('AUTO_RES_VOLET_STORE', AUTO_RES_VOLET_STORE);
validateAutoMatrix('AUTO_RES_VENITIEN', AUTO_RES_VENITIEN);
validateAutoMatrix('AUTO_TERTIAIRE_VOLET_STORE', AUTO_TERTIAIRE_VOLET_STORE);
validateAutoMatrix('AUTO_TERTIAIRE_VENITIEN', AUTO_TERTIAIRE_VENITIEN);
