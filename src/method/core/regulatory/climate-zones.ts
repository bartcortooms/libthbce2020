/**
 * Climate zone mapping for French departments
 * Based on RE2020 regulatory zones
 */

import { ClimateZone, AltitudeBand } from './types.js';
import { ValidationError } from '../../utils/error-builder.js';

/**
 * Overseas départements (DOM) where RE2020 — and therefore Th-BCE 2020 —
 * does NOT apply. Requesting a climate zone for these codes is an error,
 * not a lookup miss: no regulatory climate zone exists for them.
 *
 * @source ✅ Arrêté du 4 août 2021 (JO du 15 août 2021, texte 23),
 *   Titre Ier, Chapitre Ier "Domaine d'application", Art. 1er:
 *   "Elles ne s'appliquent pas aux bâtiments situés en Guadeloupe, en
 *   Guyane, en Martinique, à La Réunion et à Mayotte."
 * @source ✅ Guide RE2020 (édition mai 2025), §3.1 "Champ d'application":
 *   "La RE 2020 ne s'applique pas aux bâtiments situés dans les
 *   départements d'outre-mer"
 */
export const RE2020_EXCLUDED_DEPARTMENTS: ReadonlyMap<string, string> = new Map([
  ['971', 'Guadeloupe'],
  ['972', 'Martinique'],
  ['973', 'Guyane'],
  ['974', 'La Réunion'],
  ['976', 'Mayotte'],
]);

/**
 * @source 🔧 The département table in Annexe R.172-4, Chapter IV has no zone
 * for Saint-Barthélemy or Saint-Martin (INSEE 977/978). The library leaves
 * these collectivities unsupported. Article 1 of the arrêté du 4 août 2021
 * and the Guide RE2020 (May 2025, §3.1) give no specific disposition for them.
 */
export const UNSUPPORTED_OVERSEAS_COLLECTIVITIES: ReadonlyMap<string, string> = new Map([
  ['977', 'Saint-Barthélemy'],
  ['978', 'Saint-Martin'],
]);

/**
 * Department to climate zone mapping
 * @source ✅ Décret n°2021-1004 du 29 juillet 2021, annexe R172-4,
 *   Chapitre IV — Définition des zones climatiques (96-department table).
 * @units N/A - mapping of department codes to climate zones
 */
export const DEPARTMENT_CLIMATE_ZONES: Record<string, ClimateZone> = {
  '01': ClimateZone.H1c, // Ain
  '02': ClimateZone.H1a, // Aisne
  '03': ClimateZone.H1c, // Allier
  '04': ClimateZone.H2d, // Alpes-de-Haute-Provence
  '05': ClimateZone.H1c, // Hautes-Alpes
  '06': ClimateZone.H3, // Alpes-Maritimes
  '07': ClimateZone.H2d, // Ardèche
  '08': ClimateZone.H1b, // Ardennes
  '09': ClimateZone.H2c, // Ariège
  '10': ClimateZone.H1b, // Aube
  '11': ClimateZone.H3, // Aude
  '12': ClimateZone.H2c, // Aveyron
  '13': ClimateZone.H3, // Bouches-du-Rhône
  '14': ClimateZone.H1a, // Calvados
  '15': ClimateZone.H1c, // Cantal
  '16': ClimateZone.H2b, // Charente
  '17': ClimateZone.H2b, // Charente-Maritime
  '18': ClimateZone.H2b, // Cher
  '19': ClimateZone.H1c, // Corrèze
  '2A': ClimateZone.H3, // Corse-du-Sud
  '2B': ClimateZone.H3, // Haute-Corse
  '21': ClimateZone.H1c, // Côte-d'Or
  '22': ClimateZone.H2a, // Côtes-d'Armor
  '23': ClimateZone.H1c, // Creuse
  '24': ClimateZone.H2c, // Dordogne
  '25': ClimateZone.H1c, // Doubs
  '26': ClimateZone.H2d, // Drôme
  '27': ClimateZone.H1a, // Eure
  '28': ClimateZone.H1a, // Eure-et-Loir
  '29': ClimateZone.H2a, // Finistère
  '30': ClimateZone.H3, // Gard
  '31': ClimateZone.H2c, // Haute-Garonne
  '32': ClimateZone.H2c, // Gers
  '33': ClimateZone.H2c, // Gironde
  '34': ClimateZone.H3, // Hérault
  '35': ClimateZone.H2a, // Ille-et-Vilaine
  '36': ClimateZone.H2b, // Indre
  '37': ClimateZone.H2b, // Indre-et-Loire
  '38': ClimateZone.H1c, // Isère
  '39': ClimateZone.H1c, // Jura
  '40': ClimateZone.H2c, // Landes
  '41': ClimateZone.H2b, // Loir-et-Cher
  '42': ClimateZone.H1c, // Loire
  '43': ClimateZone.H1c, // Haute-Loire
  '44': ClimateZone.H2b, // Loire-Atlantique
  '45': ClimateZone.H1b, // Loiret
  '46': ClimateZone.H2c, // Lot
  '47': ClimateZone.H2c, // Lot-et-Garonne
  '48': ClimateZone.H2d, // Lozère
  '49': ClimateZone.H2b, // Maine-et-Loire
  '50': ClimateZone.H2a, // Manche
  '51': ClimateZone.H1b, // Marne
  '52': ClimateZone.H1b, // Haute-Marne
  '53': ClimateZone.H2b, // Mayenne
  '54': ClimateZone.H1b, // Meurthe-et-Moselle
  '55': ClimateZone.H1b, // Meuse
  '56': ClimateZone.H2a, // Morbihan
  '57': ClimateZone.H1b, // Moselle
  '58': ClimateZone.H1b, // Nièvre
  '59': ClimateZone.H1a, // Nord
  '60': ClimateZone.H1a, // Oise
  '61': ClimateZone.H1a, // Orne
  '62': ClimateZone.H1a, // Pas-de-Calais
  '63': ClimateZone.H1c, // Puy-de-Dôme
  '64': ClimateZone.H2c, // Pyrénées-Atlantiques
  '65': ClimateZone.H2c, // Hautes-Pyrénées
  '66': ClimateZone.H3, // Pyrénées-Orientales
  '67': ClimateZone.H1b, // Bas-Rhin
  '68': ClimateZone.H1b, // Haut-Rhin
  '69': ClimateZone.H1c, // Rhône
  '70': ClimateZone.H1b, // Haute-Saône
  '71': ClimateZone.H1c, // Saône-et-Loire
  '72': ClimateZone.H2b, // Sarthe
  '73': ClimateZone.H1c, // Savoie
  '74': ClimateZone.H1c, // Haute-Savoie
  '75': ClimateZone.H1a, // Paris
  '76': ClimateZone.H1a, // Seine-Maritime
  '77': ClimateZone.H1a, // Seine-et-Marne
  '78': ClimateZone.H1a, // Yvelines
  '79': ClimateZone.H2b, // Deux-Sèvres
  '80': ClimateZone.H1a, // Somme
  '81': ClimateZone.H2c, // Tarn
  '82': ClimateZone.H2c, // Tarn-et-Garonne
  '83': ClimateZone.H3, // Var
  '84': ClimateZone.H2d, // Vaucluse
  '85': ClimateZone.H2b, // Vendée
  '86': ClimateZone.H2b, // Vienne
  '87': ClimateZone.H1c, // Haute-Vienne
  '88': ClimateZone.H1b, // Vosges
  '89': ClimateZone.H1b, // Yonne
  '90': ClimateZone.H1b, // Territoire de Belfort
  '91': ClimateZone.H1a, // Essonne
  '92': ClimateZone.H1a, // Hauts-de-Seine
  '93': ClimateZone.H1a, // Seine-Saint-Denis
  '94': ClimateZone.H1a, // Val-de-Marne
  '95': ClimateZone.H1a, // Val-d'Oise

  // Overseas departments are absent; the distinct applicability guards remain below.
};

/**
 * Get climate zone from department code
 * @param department Department code (e.g., "75", "2A")
 * @returns Climate zone
 * @throws ValidationError if RE2020 does not apply in the département
 *   (overseas départements 971-974, 976 — Arrêté du 4 août 2021, Art. 1er)
 * @throws ValidationError for overseas collectivities 977/978
 *   (Saint-Barthélemy/Saint-Martin): captured sources are silent on them,
 *   so the engine does not support them (distinct from the Art. 1er path)
 * @throws Error if department is unknown
 */
export function getClimateZone(department: string): ClimateZone {
  const collectivityName = UNSUPPORTED_OVERSEAS_COLLECTIVITIES.get(department);
  if (collectivityName) {
    throw new ValidationError(
      `RE2020/Th-BCE 2020 applicability is not established for ${collectivityName} ` +
        `(collectivité d'outre-mer ${department}) — unsupported by this engine`
    )
      .withContext(
        'Regulatory scope',
        `${collectivityName} is a collectivité d'outre-mer, not one of the five ` +
          "départements named by Art. 1er of the Arrêté du 4 août 2021, and the " +
          'captured sources do not establish whether RE2020 applies there'
      )
      .withSuggestion(
        'This engine only covers the RE2020 application domain (metropolitan France); ' +
          `no Th-BCE 2020 climate zone exists for ${collectivityName}`
      )
      .build();
  }

  const excludedName = RE2020_EXCLUDED_DEPARTMENTS.get(department);
  if (excludedName) {
    throw new ValidationError(
      `RE2020/Th-BCE 2020 does not apply in département ${department} (${excludedName})`
    )
      .withContext(
        'Regulatory scope',
        'Arrêté du 4 août 2021, Art. 1er: "Elles ne s\'appliquent pas aux bâtiments ' +
          'situés en Guadeloupe, en Guyane, en Martinique, à La Réunion et à Mayotte."'
      )
      .withSuggestion(
        'This engine only covers the RE2020 application domain (metropolitan France); ' +
          'no Th-BCE 2020 climate zone exists for overseas départements'
      )
      .build();
  }

  const zone = DEPARTMENT_CLIMATE_ZONES[department];
  if (!zone) {
    throw new Error(`Unknown department code: ${department}`);
  }
  return zone;
}

/**
 * Get altitude band from altitude in meters
 * @param altitude Altitude in meters
 * @returns Altitude band for regulatory calculations
 */
export function getAltitudeBand(altitude: number): AltitudeBand {
  if (altitude < 400) return '<400m';
  if (altitude <= 800) return '400-800m';
  return '>800m';
}

/**
 * Get year period for regulatory thresholds
 * @param year Year of building permit application
 * @returns Period string for threshold lookup
 */
export function getYearPeriod(year: number): string {
  if (year <= 2024) return '2022-2024';
  if (year <= 2027) return '2025-2027';
  if (year <= 2030) return '2028-2030';
  return '2031+';
}
