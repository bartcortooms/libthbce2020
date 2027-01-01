import { UsageType } from '../building/types.js';

// ✅ Arrêté du 4 août 2021, Annexe III §§5.9.2 and 5.9.3.6.
// The manual summer threshold Topj-1_lim_manu is 26.5 °C.
export const TOPJ1_LIM_MANU_C = 26.5;

// REQ-024 ✅ Annexe III §5.9.2 nomenclature: wind-speed limits above which
// EXTERNAL protections are raised (Rprot=0) in manual management.
// Table 33 gives 10 m/s for roller and Venetian blinds. It specifies no limit for shutters.
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.2, Tableau 33 (A5718): manual exterior roller blind wind threshold 10 m/s.
 * Applies to corrected local wind in its existing source-gated branch; no volet wind threshold is inferred.
 */
export const VVENTLIM_MANU_SE_MS = 10;
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.2, Tableau 33 (A5735): manual exterior Venetian blind wind threshold 10 m/s.
 * Applies to corrected local wind in its existing source-gated branch; no volet wind threshold is inferred.
 */
export const VVENTLIM_MANU_SV_MS = 10;

/**
 * REQ-024 / AMB-026. Manual Venetian blind threshold of 15,000 lux.
 * @source ✅ Annexe III Table 33, JORF p. 291 (printed p. 173),
 * ministry edition p. 182.
 */
export const ECLIM_MANU_SV_LUX = 15000;

// REQ-024 ✅ Annexe III §5.9.3.3.1 Figure 34: Pocc[z] — share of bays in
// occupied rooms on which an occupant can act manually, per zone usage.
// Maison individuelle/accolée: 0.5; logement collectif: 0.7.
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.3.3.1, Figure 34 (A6217): Pocc=0.5 for individual/attached house.
 * Dimensionless spatial bay share; occupation and manual/derogation routing still follow Eqs 178–179, not a dwelling multiplier.
 */
export const POCC_MAISON_INDIVIDUELLE = 0.5;
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.3.3.1, Figure 34 (A6218): Pocc=0.7 for collective housing.
 * Dimensionless spatial bay share; occupation and manual/derogation routing still follow Eqs 178–179, not a dwelling multiplier.
 */
export const POCC_LOGEMENT_COLLECTIF = 0.7;

/**
 * REQ-024 ✅ Annexe III §5.9.3.3.1 Figure 34 («Regroupement d'usages et
 * valeurs des paramètres Pocc et Pderog pour chaque usage»), rows for the
 * usages this engine models:
 *   1  maison individuelle et accolée   Pocc 0,5  Pderog 0,25
 *   2  logement collectif               Pocc 0,7  Pderog 0,25
 *   4  enseignement primaire            Pocc 0.7  Pderog 0,4
 *   5  enseignement secondaire (jour)   Pocc 0,7  Pderog 0.4
 *   7  enseignement universitaire       Pocc 0,7  Pderog 0,4
 *   3  bureaux                          Pocc 0,5  Pderog 0.25
 *  13 à 16  restaurants              Pocc 0,9  Pderog 0,1
 *  25  établissement sportif municipal ou scolaire  Pocc 0,9  Pderog 0
 *  28  établissement sportif privé  Pocc 0,9  Pderog 0
 *   6  médiathèques                  Pocc 0,7  Pderog 0,4
 *  12  petite enfance                Pocc 0,7  Pderog 0,4
 *  18  vestiaires seuls              Pocc 0,9  Pderog 0
 *   8 et 9  hôtels, partie nuit     Pocc 0,8  Pderog 0,25
 *  19 et 20  santé, avec des lits   Pocc 0,8  Pderog 0,25
 *  10 et 11  hôtels, partie jour    Pocc 0,8  Pderog 0,25
 *  21  santé, partie jour            Pocc 0,5  Pderog 0,25
 *  22  aérogares                     Pocc 0,9  Pderog 0
 *  23 et 24  industrie ou artisanat Pocc 0,7  Pderog 0,1
 *  17  commerces                     Pocc 0,7  Pderog 0,1
 *  26  restaurant scolaire, 1 repas     Pocc 0,9  Pderog 0,1
 *  27  restaurant scolaire, 3 repas     Pocc 0,9  Pderog 0,1
 * Any other usage fails fast: the table has 34 rows and none may be
 * inferred from a neighbouring family (NO SILENT DEFAULTS).
 */
export function figure34UsageParameters(usage: UsageType): { pocc: number; pderog: number } {
  // Inside the function, because the numbers of homes stand below it.
  const rows: Partial<Record<UsageType, readonly [pocc: number, pderog: number]>> = {
    [UsageType.SINGLE_FAMILY_HOUSE]: [POCC_MAISON_INDIVIDUELLE, PDEROG_MAISON_INDIVIDUELLE],
    [UsageType.COLLECTIVE_HOUSING]: [POCC_LOGEMENT_COLLECTIF, PDEROG_LOGEMENT_COLLECTIF],
    [UsageType.PRIMARY_EDUCATION]: [0.7, 0.4], [UsageType.SECONDARY_EDUCATION_DAY]: [0.7, 0.4], [UsageType.HIGHER_EDUCATION]: [0.7, 0.4], [UsageType.LIBRARY]: [0.7, 0.4], [UsageType.DAY_NURSERY]: [0.7, 0.4],
    [UsageType.RESTAURANT_ALL_DAY]: [0.9, 0.1], [UsageType.RESTAURANT_ONE_MEAL]: [0.9, 0.1], [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: [0.9, 0.1], [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: [0.9, 0.1], [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: [0.9, 0.1], [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: [0.9, 0.1],
    [UsageType.SPORTS_FACILITY]: [0.9, 0], [UsageType.PRIVATE_SPORTS_FACILITY]: [0.9, 0], [UsageType.CHANGING_ROOMS]: [0.9, 0], [UsageType.AIRPORT]: [0.9, 0],
    [UsageType.SHOP]: [0.7, 0.1], [UsageType.INDUSTRY_THREE_SHIFTS]: [0.7, 0.1], [UsageType.INDUSTRY_DAY]: [0.7, 0.1],
    [UsageType.OFFICE]: [0.5, 0.25], [UsageType.HEALTH_DAY]: [0.5, 0.25],
    [UsageType.HOTEL_DAY]: [0.8, 0.25], [UsageType.LARGE_HOTEL_DAY]: [0.8, 0.25], [UsageType.HOTEL_NIGHT]: [0.8, 0.25], [UsageType.LARGE_HOTEL_NIGHT]: [0.8, 0.25], [UsageType.CARE_HOME]: [0.8, 0.25], [UsageType.HEALTH_NIGHT]: [0.8, 0.25],
  };
  const row = rows[usage];
  if (row === undefined) {
    throw new Error(
      `Figure 34 (Annexe III §5.9.3.3.1) carries no Pocc/Pderog row for usage ${String(usage)} in this engine; ` +
        'add the row from the source table before simulating this usage.'
    );
  }
  return { pocc: row[0], pderog: row[1] };
}

// REQ-024 ✅ Annexe III §5.9.3.3.1 Figure 34: Pderog[z] — share of bays in
// occupied rooms whose protections are in MANUAL DEROGATION of automatic
// management (Eq. 179: part_GPM = Pocc[z]·Pderog[z] in occupation).
// Maison individuelle/accolée: 0.25; logement collectif: 0.25.
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.3.3.1, Figure 34 (A6217): Pderog=0.25 for individual/attached house.
 * Dimensionless spatial bay share; occupation and manual/derogation routing still follow Eqs 178–179, not a dwelling multiplier.
 */
export const PDEROG_MAISON_INDIVIDUELLE = 0.25;
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.3.3.1, Figure 34 (A6218): Pderog=0.25 for collective housing.
 * Dimensionless spatial bay share; occupation and manual/derogation routing still follow Eqs 178–179, not a dwelling multiplier.
 */
export const PDEROG_LOGEMENT_COLLECTIF = 0.25;

// REQ-024 ✅ Annexe III §3.2.3.8: local wind-speed correction at 10 m,
// Vvent,c = Cvent × Vent with Cvent = 0,9 conventionally. The GPM wind-limit
// rule (Eq. 192) conditions on Vvent,c, not the raw weather-file wind.
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §3.2.3.8 (A1393–1396): Ventc=Vent.Cvent with conventional Cvent=0.9.
 * Dimensionless factor on wind in m/s; it does not supply a missing weather wind measurement.
 */
export const CVENT_LOCAL_WIND_CORRECTION = 0.9;

// REQ-024 ✅ Annexe III Eq. (176): Etp** = becl,b × Etp*. becl,b is the
// illuminance reduction coefficient of a buffer space (espace tampon,
// §5.4 Eq. (129)). This constant is only the exterior-bay identity;
// explicit non-solarized buffer bays separately consume Eq.113's zero.
/**
 * @source 🔧 Engineering multiplicative identity 1 for an exterior bay without an intervening buffer-space filter.
 * Annexe III §5.9.3.2.2 Eq 176 (A5913–5918) applies becl,b to incident illuminance; this identity does not prescribe a buffer-space default.
 * Actual non-solarized buffer bays separately use §5.4 Eq 113 zero; other buffer declarations remain explicit.
 */
export const BECL_B_NO_BUFFER_SPACE = 1;


/**
 * REQ-024 ✅ Annexe III §5.9.3.2.1, note after Eq. 175: the previous
 * day's maximum is unavailable on the first calendar day; use zero there.
 * This does not initialize Figure 31's separate hourly thermal branch.
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §5.9.3.2.1, note after Eq 175 (A5903): first calendar-day previous maximum is zero.
 * Celsius conventional prior-day maximum only; this does not initialize the separate hourly automatic thermal branch.
 */
export const GPM_FIRST_DAY_PREVIOUS_MAX_C = 0;
