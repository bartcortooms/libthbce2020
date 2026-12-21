/**
 * Regulatory constants from Annexe R.172-4, Chapters I–III,
 * as amended by décret n° 2024-1258.
 *
 * Parameter source legend:
 * ✅ = Authoritative source (regulatory text)
 * 📋 = Q&A clarification
 * 🔧 = Engineering assumption
 */

import { BuildingUsage, ClimateZone, AltitudeBand } from './types.js';

/**
 * Bbio base values (Chapter III.I)
 * @source ✅ Annexe R172-4, Chapitre III.I - Valeurs Bbiomax_moyen
 * @units points (Bbio)
 */
export const BBIO_MAX_MOYEN: Record<BuildingUsage, number> = {
  [BuildingUsage.MAISON_INDIVIDUELLE]: 63, // points
  [BuildingUsage.LOGEMENT_COLLECTIF]: 65, // points
  [BuildingUsage.BUREAUX]: 95, // points
  [BuildingUsage.ENSEIGNEMENT_PRIMAIRE]: 68, // points
  [BuildingUsage.ENSEIGNEMENT_SECONDAIRE]: 68, // points
};

/**
 * Cep base values - non-renewable (Chapter III.II)
 * @source ✅ Annexe R172-4, Chapitre III.II - Valeurs Cep,nr_max_moyen
 * @units kWhep/(m².an) - primary energy per floor area per year
 */
export const CEP_NR_MAX_MOYEN: Record<BuildingUsage, number> = {
  [BuildingUsage.MAISON_INDIVIDUELLE]: 55, // kWhep/(m².an)
  [BuildingUsage.LOGEMENT_COLLECTIF]: 70, // kWhep/(m².an)
  [BuildingUsage.BUREAUX]: 75, // kWhep/(m².an)
  [BuildingUsage.ENSEIGNEMENT_PRIMAIRE]: 65, // kWhep/(m².an)
  [BuildingUsage.ENSEIGNEMENT_SECONDAIRE]: 63, // kWhep/(m².an)
};

/**
 * Cep base values - total primary energy (Chapter III.II)
 * @source ✅ Annexe R172-4, Chapitre III.II - Valeurs Cep_max_moyen
 * @units kWhep/(m².an) - primary energy per floor area per year
 */
export const CEP_MAX_MOYEN: Record<BuildingUsage, number> = {
  [BuildingUsage.MAISON_INDIVIDUELLE]: 75, // kWhep/(m².an)
  [BuildingUsage.LOGEMENT_COLLECTIF]: 85, // kWhep/(m².an)
  [BuildingUsage.BUREAUX]: 85, // kWhep/(m².an)
  [BuildingUsage.ENSEIGNEMENT_PRIMAIRE]: 72, // kWhep/(m².an)
  [BuildingUsage.ENSEIGNEMENT_SECONDAIRE]: 72, // kWhep/(m².an)
};

// Geographic modulation for Bbio (Mbgéo)
type GeographicTable = Record<AltitudeBand, Record<ClimateZone, number>>;

/**
 * Geographic modulation factors for Bbio - Individual houses
 * @source ✅ Annexe R172-4, Chapitre III.I, Tableau 16 - Modulation géographique Mbgéo pour maisons individuelles
 * @units dimensionless (multiplicative factor)
 */
export const MBGEO_MAISON: GeographicTable = {
  '<400m': {
    [ClimateZone.H1a]: 0.15,
    [ClimateZone.H1b]: 0.2,
    [ClimateZone.H1c]: 0.2,
    [ClimateZone.H2a]: -0.05,
    [ClimateZone.H2b]: 0,
    [ClimateZone.H2c]: -0.1,
    [ClimateZone.H2d]: 0.05,
    [ClimateZone.H3]: -0.1,
  },
  '400-800m': {
    [ClimateZone.H1a]: 0.4,
    [ClimateZone.H1b]: 0.5,
    [ClimateZone.H1c]: 0.45,
    [ClimateZone.H2a]: 0.15,
    [ClimateZone.H2b]: 0.3,
    [ClimateZone.H2c]: 0.05,
    [ClimateZone.H2d]: 0.1,
    [ClimateZone.H3]: -0.05,
  },
  '>800m': {
    [ClimateZone.H1a]: 0.75,
    [ClimateZone.H1b]: 0.85,
    [ClimateZone.H1c]: 0.75,
    [ClimateZone.H2a]: 0.55,
    [ClimateZone.H2b]: 0.65,
    [ClimateZone.H2c]: 0.35,
    [ClimateZone.H2d]: 0.25,
    [ClimateZone.H3]: 0.1,
  },
};

/**
 * Geographic modulation factors for Bbio - Collective housing
 * @source ✅ Annexe R172-4, Chapitre III.I, Tableau 17 - Modulation géographique Mbgéo pour logements collectifs
 * @units dimensionless (multiplicative factor)
 */
export const MBGEO_LOGEMENT_COLLECTIF: GeographicTable = {
  '<400m': {
    [ClimateZone.H1a]: 0.1,
    [ClimateZone.H1b]: 0.2,
    [ClimateZone.H1c]: 0.15,
    [ClimateZone.H2a]: -0.1,
    [ClimateZone.H2b]: 0,
    [ClimateZone.H2c]: -0.1,
    [ClimateZone.H2d]: 0,
    [ClimateZone.H3]: -0.1,
  },
  '400-800m': {
    [ClimateZone.H1a]: 0.4,
    [ClimateZone.H1b]: 0.5,
    [ClimateZone.H1c]: 0.45,
    [ClimateZone.H2a]: 0.2,
    [ClimateZone.H2b]: 0.3,
    [ClimateZone.H2c]: 0.1,
    [ClimateZone.H2d]: 0.2,
    [ClimateZone.H3]: -0.05,
  },
  '>800m': {
    [ClimateZone.H1a]: 0.8,
    [ClimateZone.H1b]: 0.85,
    [ClimateZone.H1c]: 0.75,
    [ClimateZone.H2a]: 0.6,
    [ClimateZone.H2b]: 0.65,
    [ClimateZone.H2c]: 0.4,
    [ClimateZone.H2d]: 0.4,
    [ClimateZone.H3]: 0.15,
  },
};

/**
 * Geographic modulation factors for Bbio - Office buildings
 * @source ✅ Annexe R172-4, Chapitre III.I, Tableau 18 - Modulation géographique Mbgéo pour bureaux
 * @units dimensionless (multiplicative factor)
 */
export const MBGEO_BUREAUX: GeographicTable = {
  '<400m': {
    [ClimateZone.H1a]: 0.05,
    [ClimateZone.H1b]: 0.1,
    [ClimateZone.H1c]: 0.2,
    [ClimateZone.H2a]: -0.05,
    [ClimateZone.H2b]: 0,
    [ClimateZone.H2c]: 0.1,
    [ClimateZone.H2d]: 0.3,
    [ClimateZone.H3]: 0.25,
  },
  '400-800m': {
    [ClimateZone.H1a]: 0.25,
    [ClimateZone.H1b]: 0.25,
    [ClimateZone.H1c]: 0.2,
    [ClimateZone.H2a]: 0.2,
    [ClimateZone.H2b]: 0.2,
    [ClimateZone.H2c]: 0.1,
    [ClimateZone.H2d]: 0.1,
    [ClimateZone.H3]: -0.05,
  },
  '>800m': {
    [ClimateZone.H1a]: 0.45,
    [ClimateZone.H1b]: 0.45,
    [ClimateZone.H1c]: 0.4,
    [ClimateZone.H2a]: 0.4,
    [ClimateZone.H2b]: 0.35,
    [ClimateZone.H2c]: 0.25,
    [ClimateZone.H2d]: 0.3,
    [ClimateZone.H3]: 0.1,
  },
};

/**
 * Geographic modulation factors for Bbio - Educational buildings
 * @source ✅ Annexe R172-4, Chapitre III.I, Tableau 19 - Modulation géographique Mbgéo pour enseignement
 * @units dimensionless (multiplicative factor)
 */
export const MBGEO_ENSEIGNEMENT: GeographicTable = {
  '<400m': {
    [ClimateZone.H1a]: 0.1,
    [ClimateZone.H1b]: 0.2,
    [ClimateZone.H1c]: 0.25,
    [ClimateZone.H2a]: -0.1,
    [ClimateZone.H2b]: 0,
    [ClimateZone.H2c]: 0.05,
    [ClimateZone.H2d]: 0.5,
    [ClimateZone.H3]: 0.5,
  },
  '400-800m': {
    [ClimateZone.H1a]: 0.25,
    [ClimateZone.H1b]: 0.3,
    [ClimateZone.H1c]: 0.25,
    [ClimateZone.H2a]: 0.05,
    [ClimateZone.H2b]: 0.1,
    [ClimateZone.H2c]: 0,
    [ClimateZone.H2d]: 0.35,
    [ClimateZone.H3]: 0.25,
  },
  '>800m': {
    [ClimateZone.H1a]: 0.45,
    [ClimateZone.H1b]: 0.45,
    [ClimateZone.H1c]: 0.4,
    [ClimateZone.H2a]: 0.3,
    [ClimateZone.H2b]: 0.35,
    [ClimateZone.H2c]: 0.2,
    [ClimateZone.H2d]: 0.3,
    [ClimateZone.H3]: 0.2,
  },
};

// Geographic modulation for Cep (Mcgéo)
/**
 * Geographic modulation factors for Cep - Individual houses
 * @source ✅ Annexe R172-4, Chapitre III.II, Tableau 20 - Modulation géographique Mcgéo pour maisons individuelles
 * @units dimensionless (multiplicative factor)
 */
export const MCGEO_MAISON: GeographicTable = {
  '<400m': {
    [ClimateZone.H1a]: 0.1,
    [ClimateZone.H1b]: 0.15,
    [ClimateZone.H1c]: 0.1,
    [ClimateZone.H2a]: -0.05,
    [ClimateZone.H2b]: 0,
    [ClimateZone.H2c]: -0.1,
    [ClimateZone.H2d]: -0.1,
    [ClimateZone.H3]: -0.15,
  },
  '400-800m': {
    [ClimateZone.H1a]: 0.4,
    [ClimateZone.H1b]: 0.5,
    [ClimateZone.H1c]: 0.4,
    [ClimateZone.H2a]: 0.15,
    [ClimateZone.H2b]: 0.3,
    [ClimateZone.H2c]: 0.05,
    [ClimateZone.H2d]: 0,
    [ClimateZone.H3]: -0.1,
  },
  '>800m': {
    [ClimateZone.H1a]: 0.75,
    [ClimateZone.H1b]: 0.85,
    [ClimateZone.H1c]: 0.75,
    [ClimateZone.H2a]: 0.55,
    [ClimateZone.H2b]: 0.6,
    [ClimateZone.H2c]: 0.35,
    [ClimateZone.H2d]: 0.25,
    [ClimateZone.H3]: 0.15,
  },
};

/**
 * Geographic modulation factors for Cep - Collective housing
 * @source ✅ Annexe R172-4, Chapitre III.II, Tableau 21 - Modulation géographique Mcgéo pour logements collectifs
 * @units dimensionless (multiplicative factor)
 */
export const MCGEO_LOGEMENT_COLLECTIF: GeographicTable = {
  '<400m': {
    [ClimateZone.H1a]: 0.05,
    [ClimateZone.H1b]: 0.05,
    [ClimateZone.H1c]: 0.05,
    [ClimateZone.H2a]: -0.1,
    [ClimateZone.H2b]: 0,
    [ClimateZone.H2c]: -0.15,
    [ClimateZone.H2d]: -0.1,
    [ClimateZone.H3]: -0.15,
  },
  '400-800m': {
    [ClimateZone.H1a]: 0.35,
    [ClimateZone.H1b]: 0.4,
    [ClimateZone.H1c]: 0.35,
    [ClimateZone.H2a]: 0.2,
    [ClimateZone.H2b]: 0.2,
    [ClimateZone.H2c]: 0.05,
    [ClimateZone.H2d]: 0.05,
    [ClimateZone.H3]: -0.1,
  },
  '>800m': {
    [ClimateZone.H1a]: 0.55,
    [ClimateZone.H1b]: 0.65,
    [ClimateZone.H1c]: 0.55,
    [ClimateZone.H2a]: 0.45,
    [ClimateZone.H2b]: 0.5,
    [ClimateZone.H2c]: 0.3,
    [ClimateZone.H2d]: 0.3,
    [ClimateZone.H3]: 0.15,
  },
};

/**
 * Geographic modulation factors for Cep - Office buildings
 * @source ✅ Annexe R172-4, Chapitre III.II, Tableau 22 - Modulation géographique Mcgéo pour bureaux
 * @units dimensionless (multiplicative factor)
 */
export const MCGEO_BUREAUX: GeographicTable = {
  '<400m': {
    [ClimateZone.H1a]: 0.05,
    [ClimateZone.H1b]: 0.1,
    [ClimateZone.H1c]: 0.1,
    [ClimateZone.H2a]: 0,
    [ClimateZone.H2b]: 0,
    [ClimateZone.H2c]: 0,
    [ClimateZone.H2d]: 0.15,
    [ClimateZone.H3]: 0.15,
  },
  '400-800m': {
    [ClimateZone.H1a]: 0.2,
    [ClimateZone.H1b]: 0.25,
    [ClimateZone.H1c]: 0.2,
    [ClimateZone.H2a]: 0.15,
    [ClimateZone.H2b]: 0.15,
    [ClimateZone.H2c]: 0.05,
    [ClimateZone.H2d]: 0.1,
    [ClimateZone.H3]: -0.05,
  },
  '>800m': {
    [ClimateZone.H1a]: 0.35,
    [ClimateZone.H1b]: 0.4,
    [ClimateZone.H1c]: 0.35,
    [ClimateZone.H2a]: 0.35,
    [ClimateZone.H2b]: 0.3,
    [ClimateZone.H2c]: 0.2,
    [ClimateZone.H2d]: 0.25,
    [ClimateZone.H3]: 0.1,
  },
};

/**
 * Geographic modulation factors for Cep - Educational buildings
 * @source ✅ Annexe R172-4, Chapitre III.II, Tableau 23 - Modulation géographique Mcgéo pour enseignement
 * @units dimensionless (multiplicative factor)
 */
export const MCGEO_ENSEIGNEMENT: GeographicTable = {
  '<400m': {
    [ClimateZone.H1a]: 0.05,
    [ClimateZone.H1b]: 0.15,
    [ClimateZone.H1c]: 0.1,
    [ClimateZone.H2a]: -0.05,
    [ClimateZone.H2b]: 0,
    [ClimateZone.H2c]: -0.05,
    [ClimateZone.H2d]: 0.4,
    [ClimateZone.H3]: 0.3,
  },
  '400-800m': {
    [ClimateZone.H1a]: 0.3,
    [ClimateZone.H1b]: 0.3,
    [ClimateZone.H1c]: 0.3,
    [ClimateZone.H2a]: 0.15,
    [ClimateZone.H2b]: 0.2,
    [ClimateZone.H2c]: 0.1,
    [ClimateZone.H2d]: 0.3,
    [ClimateZone.H3]: 0.1,
  },
  '>800m': {
    [ClimateZone.H1a]: 0.6,
    [ClimateZone.H1b]: 0.6,
    [ClimateZone.H1c]: 0.6,
    [ClimateZone.H2a]: 0.45,
    [ClimateZone.H2b]: 0.5,
    [ClimateZone.H2c]: 0.35,
    [ClimateZone.H2d]: 0.35,
    [ClimateZone.H3]: 0.15,
  },
};

// Icconstruction base values by year and usage (Chapter III.III)
/**
 * Construction carbon impact base values by year and usage
 * @source ✅ Annexe R172-4, Chapitre III.III - Valeurs Icconstruction_max_moyen
 * @units kg CO2/m² - carbon emissions per floor area
 */
export const IC_CONSTRUCTION_MAX_MOYEN: Record<BuildingUsage, Record<string, number>> = {
  [BuildingUsage.MAISON_INDIVIDUELLE]: {
    '2022-2024': 640, // kg CO2/m²
    '2025-2027': 530,
    '2028-2030': 475,
    '2031+': 415,
  },
  [BuildingUsage.LOGEMENT_COLLECTIF]: {
    '2022-2024': 740,
    '2025-2027': 650,
    '2028-2030': 580,
    '2031+': 490,
  },
  [BuildingUsage.BUREAUX]: {
    '2022-2024': 980,
    '2025-2027': 810,
    '2028-2030': 710,
    '2031+': 600,
  },
  [BuildingUsage.ENSEIGNEMENT_PRIMAIRE]: {
    '2022-2024': 900,
    '2025-2027': 770,
    '2028-2030': 680,
    '2031+': 590,
  },
  [BuildingUsage.ENSEIGNEMENT_SECONDAIRE]: {
    '2022-2024': 900,
    '2025-2027': 770,
    '2028-2030': 680,
    '2031+': 590,
  },
};
