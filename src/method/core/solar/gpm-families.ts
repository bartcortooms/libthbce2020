/**
 * ✅ Annexe III §5.9.3.3, Figure 34 (pp. 195 and 196, AMB-475 for teaching, AMB-483 for school canteens, AMB-500 for sports halls, AMB-662 for restaurants and private sports buildings): the uses are sorted into families, and each family has its own tables for shutters and
 * blinds. The library has those of homes, offices, teaching, restaurants and « autres usages ». Any other use is refused, not given the tables of a neighbour.
 */
import { UsageType } from '../building/types.js';
import { STORE_ENROULABLE_DEROGATION_BUREAU, STORE_ENROULABLE_DEROGATION_HAB, STORE_ENROULABLE_DEROGATION_OTHERS, STORE_ENROULABLE_DEROGATION_TEACHING, STORE_ENROULABLE_MANUAL_BUREAU,
  STORE_ENROULABLE_MANUAL_HAB, STORE_ENROULABLE_MANUAL_OTHERS, STORE_ENROULABLE_MANUAL_RESTAURANT, STORE_ENROULABLE_MANUAL_TEACHING, VENITIEN_MANUAL_BUREAU, VENITIEN_MANUAL_HAB, VENITIEN_MANUAL_TEACHING,
  VOLET_DEROGATION_BUREAU, VOLET_DEROGATION_HAB, VOLET_DEROGATION_OTHERS, VOLET_DEROGATION_RESTAURANT, VOLET_DEROGATION_TEACHING, VOLET_MANUAL_BUREAU, VOLET_MANUAL_HAB, VOLET_MANUAL_OTHERS, VOLET_MANUAL_RESTAURANT, VOLET_MANUAL_TEACHING,
  type DerogationMatrices, type ManualVoletMatrices, type NightBySeason, type SaisonKey, type VenetianRows } from './gpm-tables.js';
import { AUTO_RES_VENITIEN, AUTO_RES_VOLET_STORE, AUTO_TERTIAIRE_VENITIEN, AUTO_TERTIAIRE_VOLET_STORE, type AutoMatrix } from './gpm-tables-auto.js';

type Teaching = UsageType.PRIMARY_EDUCATION | UsageType.SECONDARY_EDUCATION_DAY | UsageType.HIGHER_EDUCATION;
type Restaurant = UsageType.RESTAURANT_ALL_DAY | UsageType.RESTAURANT_ONE_MEAL | UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS | UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS;
type Canteen = UsageType.SCHOOL_CANTEEN_ONE_MEAL | UsageType.SCHOOL_CANTEEN_THREE_MEALS;
/** The uses whose family is transcribed. */
export type UsageWithBlinds = UsageType.SINGLE_FAMILY_HOUSE | UsageType.COLLECTIVE_HOUSING | UsageType.OFFICE | Teaching | Restaurant | Canteen | UsageType.SPORTS_FACILITY | UsageType.PRIVATE_SPORTS_FACILITY | UsageType.SHOP
  | UsageType.LIBRARY | UsageType.DAY_NURSERY | UsageType.CHANGING_ROOMS;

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
/** « Autres usages »: Venetian blinds are those of offices (Figure 43-3), but for the limit of the second protection. */
const others: BlindFamily = {
  ...offices, volet: { manual: VOLET_MANUAL_OTHERS, derogation: VOLET_DEROGATION_OTHERS },
  store_enroulable: { manual: STORE_ENROULABLE_MANUAL_OTHERS, derogation: STORE_ENROULABLE_DEROGATION_OTHERS }
};

/** « Autres usages » of Figure 34. */
export const isOtherUse = (usage: UsageType): boolean => blindFamilyOf(usage) === others;
export const isRestaurant = (usage: UsageType): boolean => blindFamilyOf(usage) === restaurants;
export function blindFamilyOf(usage: UsageType): BlindFamily {
  switch (usage) {
    case UsageType.SINGLE_FAMILY_HOUSE:
    case UsageType.COLLECTIVE_HOUSING:
      return homes;
    case UsageType.OFFICE:
    case UsageType.LIBRARY:
      return offices;
    case UsageType.PRIMARY_EDUCATION:
    case UsageType.SECONDARY_EDUCATION_DAY:
    case UsageType.HIGHER_EDUCATION:
    case UsageType.DAY_NURSERY:
      return teaching;
    case UsageType.RESTAURANT_ALL_DAY:
    case UsageType.RESTAURANT_ONE_MEAL:
    case UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS:
    case UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS:
    case UsageType.SCHOOL_CANTEEN_ONE_MEAL:
    case UsageType.SCHOOL_CANTEEN_THREE_MEALS:
      return restaurants;
    case UsageType.SPORTS_FACILITY:
    case UsageType.PRIVATE_SPORTS_FACILITY:
    case UsageType.SHOP:
    case UsageType.CHANGING_ROOMS:
      return others;
    default:
      throw new Error(`Shutters and blinds: usage ${String(usage)} needs the tables of its family (Annexe III Figures 34 to 47) first (REQ-024).`);
  }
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
