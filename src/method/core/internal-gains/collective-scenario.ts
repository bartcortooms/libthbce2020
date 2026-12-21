import type { Zone } from '../building/types.js';
import type { SquareMeters } from '../../utils/units.js';

export class CollectiveScenarioInputError extends Error {
  readonly name = 'CollectiveScenarioInputError';
}

/**
 * ✅ Arrêté 6 April 2022 Article4 XIII, adopted AnnexIV scenario tables,
 * collective Logement local, PDF9: default local/group area ratio .9.
 * An explicitly selected standard convention, never a missing-input fallback.
 * REQ-007; AMB-006 (source-derived collective input construction).
 */
export const STANDARD_COLLECTIVE_DWELLING_AREA_FRACTION = 0.9;

/**
 * ✅ Original Article2/AnnexI and AnnexeIII §4.1, Eqs28/33/34:
 * supply Az=sum(authored residential group SHAB); derive the conventional
 * dwelling-local average without changing SHAB or reconstructing circulation.
 * The caller selects collective usage; a count of one retains this convention.
 */
export function createStandardCollectiveDwellingInfo(
  zoneArea: SquareMeters, numberOfDwellings: number,
): NonNullable<Zone['dwellingInfo']> {
  if (!Number.isFinite(zoneArea) || zoneArea <= 0 ||
      !Number.isSafeInteger(numberOfDwellings) || numberOfDwellings <= 0) {
    throw new CollectiveScenarioInputError('Standard collective scenario requires positive finite summed group SHAB and a positive integer dwelling count.');
  }
  const dwellingInfo = {
    dwellingAreaFraction: STANDARD_COLLECTIVE_DWELLING_AREA_FRACTION,
    averageDwellingArea: STANDARD_COLLECTIVE_DWELLING_AREA_FRACTION * zoneArea / numberOfDwellings,
    numberOfDwellings,
  };
  requireCollectiveDwellingAreaFraction({ id: 'standard collective scenario', area: zoneArea, dwellingInfo });
  return dwellingInfo;
}

/**
 * Require the concrete collective dwelling/circulation partition.
 *
 * ✅ Annexe III §4.1.3.3 Eqs.27–29, §4.1.3.6.3.1 Eqs.33–34:
 * A_hab = Rat_hab × A_z; A_lgt = A_hab / Nb_lgt.
 * Concrete operands may come from the standard source-derived constructor
 * above or a separately justified scenario. Validation does not select one.
 * The positive-dwelling path requires positive area and count; an empty
 * dwelling local has no supported Eq.34 occupancy contract here.
 */
export function requireCollectiveDwellingAreaFraction(
  zone: Pick<Zone, 'id' | 'area' | 'dwellingInfo'>
): number {
  const context = `Collective zone '${zone.id}'`;
  const info = zone.dwellingInfo;
  if (info === undefined || info.dwellingAreaFraction === undefined) {
    throw new CollectiveScenarioInputError(`${context}: require dwellingInfo with explicit dwellingAreaFraction (Rat_hab), averageDwellingArea and numberOfDwellings; no circulation-area default is inferred.`);
  }
  const { dwellingAreaFraction, averageDwellingArea, numberOfDwellings } = info;
  if (!Number.isFinite(zone.area) || zone.area <= 0 ||
      !Number.isFinite(dwellingAreaFraction) || dwellingAreaFraction <= 0 || dwellingAreaFraction > 1 ||
      !Number.isFinite(averageDwellingArea) || averageDwellingArea <= 0 ||
      !Number.isSafeInteger(numberOfDwellings) || numberOfDwellings <= 0) {
    throw new CollectiveScenarioInputError(`${context}: require positive finite useful area A_z and average dwelling area, dwellingAreaFraction in (0,1], and a positive integer dwelling count.`);
  }
  const localArea = dwellingAreaFraction * zone.area;
  const dwellingArea = averageDwellingArea * numberOfDwellings;
  // 🔧 Binary64 allowance for the two products and a caller's Eq.34 division;
  // no physical-area tolerance or adjustment of either authored input.
  const scale = Math.max(localArea, dwellingArea);
  if (!Number.isFinite(dwellingArea) || scale - Math.min(localArea, dwellingArea) > 4 * Number.EPSILON * scale) {
    throw new CollectiveScenarioInputError(`${context}: Eq.34 requires averageDwellingArea × numberOfDwellings (${dwellingArea} m²) = dwellingAreaFraction × A_z (${localArea} m²).`);
  }
  return dwellingAreaFraction;
}
