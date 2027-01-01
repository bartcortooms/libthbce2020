/**
 * ✅ Annexe III §5.9.3.3, Figure 34 (pp. 195 and 196, AMB-475 for teaching, AMB-483 for school canteens, AMB-500 for sports halls, AMB-662 for restaurants and private sports buildings): the uses are sorted into families, and each family has its own tables for shutters and
 * blinds. The library has those of homes, hotels at night and care homes, hospitals at night, offices, teaching, restaurants and « autres usages ». Any other use is refused, not given the tables of a neighbour.
 */
import { UsageType } from '../building/types.js';
import { STORE_ENROULABLE_DEROGATION_BUREAU, STORE_ENROULABLE_DEROGATION_HAB, STORE_ENROULABLE_DEROGATION_OTHERS, STORE_ENROULABLE_DEROGATION_TEACHING, STORE_ENROULABLE_MANUAL_BUREAU,
  STORE_ENROULABLE_MANUAL_HAB, STORE_ENROULABLE_MANUAL_OTHERS, STORE_ENROULABLE_MANUAL_RESTAURANT, STORE_ENROULABLE_MANUAL_TEACHING, VENITIEN_MANUAL_BUREAU, VENITIEN_MANUAL_HAB, VENITIEN_MANUAL_TEACHING,
  VOLET_DEROGATION_BUREAU, VOLET_DEROGATION_HAB, VOLET_DEROGATION_HOSPITAL, VOLET_DEROGATION_OTHERS, VOLET_DEROGATION_RESTAURANT, VOLET_DEROGATION_TEACHING, VOLET_MANUAL_BUREAU, VOLET_MANUAL_HAB, VOLET_MANUAL_HOSPITAL, VOLET_MANUAL_OTHERS, VOLET_MANUAL_RESTAURANT, VOLET_MANUAL_TEACHING,
  type DerogationMatrices, type ManualVoletMatrices, type NightBySeason, type SaisonKey, type VenetianRows } from './gpm-tables.js';
import { AUTO_RES_VENITIEN, AUTO_RES_VOLET_STORE, AUTO_TERTIAIRE_VENITIEN, AUTO_TERTIAIRE_VOLET_STORE, type AutoMatrix } from './gpm-tables-auto.js';

type Night = number | NightBySeason;
interface ProtectionTables { readonly manual: ManualVoletMatrices<Night>; readonly derogation: DerogationMatrices<Night> }
export interface BlindFamily {
  readonly volet: ProtectionTables;
  readonly store_enroulable: ProtectionTables;
  readonly venetian: VenetianRows;
  readonly automatic: AutoMatrix;
  readonly automaticVenetian: AutoMatrix;
}

const homes: BlindFamily = {
  volet: { manual: VOLET_MANUAL_HAB, derogation: VOLET_DEROGATION_HAB },
  store_enroulable: { manual: STORE_ENROULABLE_MANUAL_HAB, derogation: STORE_ENROULABLE_DEROGATION_HAB },
  venetian: VENITIEN_MANUAL_HAB, automatic: AUTO_RES_VOLET_STORE, automaticVenetian: AUTO_RES_VENITIEN
};
const offices: BlindFamily = {
  volet: { manual: VOLET_MANUAL_BUREAU, derogation: VOLET_DEROGATION_BUREAU },
  store_enroulable: { manual: STORE_ENROULABLE_MANUAL_BUREAU, derogation: STORE_ENROULABLE_DEROGATION_BUREAU },
  venetian: VENITIEN_MANUAL_BUREAU, automatic: AUTO_TERTIAIRE_VOLET_STORE, automaticVenetian: AUTO_TERTIAIRE_VENITIEN
};
/** Figures 45 and 47 hold for every building that is not of homes, hotels or lodgings. */
const teaching: BlindFamily = {
  ...offices, volet: { manual: VOLET_MANUAL_TEACHING, derogation: VOLET_DEROGATION_TEACHING },
  store_enroulable: { manual: STORE_ENROULABLE_MANUAL_TEACHING, derogation: STORE_ENROULABLE_DEROGATION_TEACHING }, venetian: VENITIEN_MANUAL_TEACHING
};
/** Automatic roller blinds and Venetian blinds are those of offices in every cell (Figures 40-1 and 43-1). */
const restaurants: BlindFamily = {
  ...offices, volet: { manual: VOLET_MANUAL_RESTAURANT, derogation: VOLET_DEROGATION_RESTAURANT },
  store_enroulable: { manual: STORE_ENROULABLE_MANUAL_RESTAURANT, derogation: STORE_ENROULABLE_DEROGATION_BUREAU }
};
/** « Hôpitaux nuit »: shutters of its own, roller blinds of offices in every cell (Figure 40-2) and Venetian blinds of homes (Figure 43-2). */
const hospital: BlindFamily = { ...offices, volet: { manual: VOLET_MANUAL_HOSPITAL, derogation: VOLET_DEROGATION_HOSPITAL }, venetian: VENITIEN_MANUAL_HAB };
/** « Autres usages »: Venetian blinds are those of offices (Figure 43-3), but for the limit of the second protection. */
const others: BlindFamily = {
  ...offices, volet: { manual: VOLET_MANUAL_OTHERS, derogation: VOLET_DEROGATION_OTHERS },
  store_enroulable: { manual: STORE_ENROULABLE_MANUAL_OTHERS, derogation: STORE_ENROULABLE_DEROGATION_OTHERS }
};

/** The family of each use in Figure 34. */
const FAMILIES = {
  [UsageType.SINGLE_FAMILY_HOUSE]: homes, [UsageType.COLLECTIVE_HOUSING]: homes, [UsageType.HOTEL_NIGHT]: homes, [UsageType.LARGE_HOTEL_NIGHT]: homes, [UsageType.CARE_HOME]: homes, [UsageType.HEALTH_NIGHT]: hospital,
  [UsageType.OFFICE]: offices, [UsageType.LIBRARY]: offices, [UsageType.HOTEL_DAY]: offices, [UsageType.LARGE_HOTEL_DAY]: offices, [UsageType.HEALTH_DAY]: offices,
  [UsageType.PRIMARY_EDUCATION]: teaching, [UsageType.SECONDARY_EDUCATION_DAY]: teaching, [UsageType.HIGHER_EDUCATION]: teaching, [UsageType.DAY_NURSERY]: teaching,
  [UsageType.RESTAURANT_ALL_DAY]: restaurants, [UsageType.RESTAURANT_ONE_MEAL]: restaurants, [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: restaurants, [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: restaurants, [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: restaurants, [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: restaurants,
  [UsageType.SPORTS_FACILITY]: others, [UsageType.PRIVATE_SPORTS_FACILITY]: others, [UsageType.SHOP]: others, [UsageType.CHANGING_ROOMS]: others, [UsageType.AIRPORT]: others, [UsageType.INDUSTRY_THREE_SHIFTS]: others, [UsageType.INDUSTRY_DAY]: others,
} satisfies Partial<Record<UsageType, BlindFamily>>;
/** The uses whose family is transcribed. */
export type UsageWithBlinds = keyof typeof FAMILIES;
const hasFamily = (usage: UsageType): usage is UsageWithBlinds => Object.hasOwn(FAMILIES, usage);

/** « Habitation, hôtellerie et hébergement » of Figure 34. */
export const hasBlindsOfHomes = (usage: UsageType): boolean => blindFamilyOf(usage) === homes;
/** « Hôpitaux nuit » of Figure 34. */
export const isHospital = (usage: UsageType): boolean => blindFamilyOf(usage) === hospital;
/** « Autres usages » of Figure 34. */
export const isOtherUse = (usage: UsageType): boolean => blindFamilyOf(usage) === others;
export const isRestaurant = (usage: UsageType): boolean => blindFamilyOf(usage) === restaurants;
export function blindFamilyOf(usage: UsageType): BlindFamily {
  if (!hasFamily(usage)) throw new Error(`Shutters and blinds: usage ${String(usage)} needs the tables of its family (Annexe III Figures 34 to 47) first (REQ-024).`);
  return FAMILIES[usage];
}

/** The ratio of a night cell in this season. */
export const atNight = (cell: Night, season: 'winter' | 'mid' | 'summer'): number => typeof cell === 'number' ? cell : cell[season];

/** Ecl2 of the second protection, against glare, for the row that applies. ✅ Figures 35 to 43-3 (pp. 197 to 204): behind a Venetian blind it is always that of a shutter worked by hand. */
export function secondBlindLimit(usage: UsageType, bay: { readonly pmType?: string, readonly gpmControl?: string, readonly pmDetecPres?: boolean, readonly pmMotorized?: boolean },
  season: SaisonKey): number | undefined {
  if (bay.pmType === 'store_venitien') return blindFamilyOf(usage).volet.manual.nonMotorized.occ.Ecl2?.[season];
  if (bay.pmType !== 'volet' && bay.pmType !== 'store_enroulable') return undefined;
  const { manual, derogation } = blindFamilyOf(usage)[bay.pmType];
  const rows = bay.gpmControl === 'auto' ? bay.pmDetecPres === true ? derogation.avecDetecteur : derogation.sansDetecteur
    : bay.pmMotorized ? manual.motorized.occ : manual.nonMotorized.occ;
  return rows.Ecl2?.[season];
}
