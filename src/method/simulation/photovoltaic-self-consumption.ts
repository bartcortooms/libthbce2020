/**
 * REQ-087: hourly building-level self-consumption of local photovoltaic production
 * (Annexe III §13.4.3.3–13.4.3.5, Eqs2518–2538, A 51303–51457) over the Th-C per-post ledger,
 * with household appliances (§4.7 Eq93) taking their share of the hourly minimum.
 *
 * - Eq2519: W_tous_usages(h) = W_hors_mobilier(h) + W_cef_mobilier(h).
 * - Eq2527: E_AC(h) = MIN(E_prod_tot(h); W_tous_usages(h)).
 * - Eqs2528/2529: TAC = E_AC/E_prod_tot (« dans le cas où E_elec_prod_tot(h) est nul, TAC(h) est pris
 *   égal à 0 », A 51414); TAP = E_AC/W_tous_usages.
 * - Eq2535: each post's imported = consumed × (1 − TAP(h)); the household-appliance post too.
 * - Eq2469: export = production − self-consumed; it is reported, never credited (Art. 9, J 159).
 * TAP's W_tous_usages = 0 case has no printed ratio rule. Eq2527 fixes E_AC = 0; every
 * nonnegative post is then zero. The explicit REQ-087 zero-allocation extension below
 * makes Eq2535 finite without assigning any imported or self-consumed energy.
 */
import { wattHours, type WattHours } from '../utils/units.js';
import { THC_ELECTRICITY_USES, type ThCElectricityUses } from './annual-thc.js';

export interface PhotovoltaicBalanceHour {
  /** E_elec_prod_PV(h) = Σ Pond over building fields (Eq2524), Wh. */
  readonly production: WattHours;
  /** W_cef_mobilier(h), Eq93 (Wh); used only for the rates (J 1965), never in Cef/Cep (Eq2478). */
  readonly householdAppliances: WattHours;
  /** W_elec_hors_mobilier(h), Eq2518. */
  readonly regulatoryConsumption: WattHours;
  /** W_elec_tous_usages(h), Eq2519. */
  readonly allUsesConsumption: WattHours;
  /** E_elec_prod_AC(h), Eq2527. */
  readonly selfConsumed: WattHours;
  /** Production − self-consumed (Eq2469 at hourly resolution). */
  readonly exported: WattHours;
  /** Eq2528 (0 when production is 0). */
  readonly selfConsumptionRate: number;
  /** Eq2529. */
  readonly selfProductionRate: number;
  /** Eq2535 per regulatory post. */
  readonly imported: ThCElectricityUses;
  /** Eq2535 on the household-appliance post. */
  readonly importedHouseholdAppliances: WattHours;
  /** Σ consumed × TAP over the regulatory posts: the share that lowers Cef/Cep. */
  readonly selfConsumedByRegulatoryPosts: WattHours;
  /** Household-appliance consumption × TAP: absorbs PV but never enters Cef/Cep. */
  readonly selfConsumedByHouseholdAppliances: WattHours;
}

function requireEnergy(value: number, name: string, hour: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Self-consumption hour ${hour}: ${name} must be finite nonnegative Wh; received ${value}.`);
  }
}

/**
 * 🔧 REQ-087: Eq2529 (A 51410–51414, J Eq2584, 55757) leaves 0/0 undefined.
 * Eq2527 forces zero self-consumption at zero all-uses load, and all nonnegative posts
 * are zero; use a zero allocation rate for this branch only. This is an engineering
 * extension of the ratio, not a printed regulatory value or a missing-input fallback.
 */
const ZERO_ALL_USES_SELF_PRODUCTION_RATE = 0;

/** One hour of the building balance. */
export function calculateBuildingSelfConsumptionHour(input: { readonly endHour: number; readonly consumed: ThCElectricityUses;
  readonly householdAppliances: WattHours; readonly production: WattHours }): PhotovoltaicBalanceHour {
  const { endHour, consumed, householdAppliances, production } = input;
  // Read inside the function: annual-thc imports this module, so the list is resolved at call time.
  const posts = THC_ELECTRICITY_USES;
  for (const post of posts) requireEnergy(consumed[post], `consumed ${post}`, endHour);
  requireEnergy(householdAppliances, 'household appliances', endHour);
  requireEnergy(production, 'photovoltaic production', endHour);
  const regulatoryConsumption = posts.reduce((sum, post) => sum + consumed[post], 0);
  const allUsesConsumption = regulatoryConsumption + householdAppliances;
  const selfConsumed = Math.min(production, allUsesConsumption);
  const selfConsumptionRate = production === 0 ? 0 : selfConsumed / production;
  const selfProductionRate = allUsesConsumption === 0
    ? ZERO_ALL_USES_SELF_PRODUCTION_RATE : selfConsumed / allUsesConsumption;
  // Exhaustive by construction: ThCElectricityUses is keyed by exactly THC_ELECTRICITY_USES.
  const imported = Object.fromEntries(posts.map(post => [post, wattHours(consumed[post] * (1 - selfProductionRate))])) as
    ThCElectricityUses;
  return { production, householdAppliances, regulatoryConsumption: wattHours(regulatoryConsumption),
    allUsesConsumption: wattHours(allUsesConsumption), selfConsumed: wattHours(selfConsumed),
    exported: wattHours(production - selfConsumed), selfConsumptionRate, selfProductionRate, imported,
    importedHouseholdAppliances: wattHours(householdAppliances * (1 - selfProductionRate)),
    selfConsumedByRegulatoryPosts: wattHours(regulatoryConsumption * selfProductionRate),
    selfConsumedByHouseholdAppliances: wattHours(householdAppliances * selfProductionRate) };
}

/** Monthly or annual sums (Eqs2465/2467/2469 and 2479/2481/2483 before division by SREF). */
export interface PhotovoltaicPeriod {
  production: WattHours;
  selfConsumed: WattHours;
  exported: WattHours;
  householdAppliancesConsumed: WattHours;
  householdAppliancesImported: WattHours;
  selfConsumedByRegulatoryPosts: WattHours;
  selfConsumedByHouseholdAppliances: WattHours;
  /** Σ W_elec_tous_usages (Eq2519). */
  allUsesConsumption: WattHours;
  /** Hours with positive production. */
  producingHours: number;
}
export function beginPhotovoltaicPeriod(): PhotovoltaicPeriod {
  return { production: wattHours(0), selfConsumed: wattHours(0), exported: wattHours(0),
    householdAppliancesConsumed: wattHours(0), householdAppliancesImported: wattHours(0),
    selfConsumedByRegulatoryPosts: wattHours(0), selfConsumedByHouseholdAppliances: wattHours(0), allUsesConsumption: wattHours(0), producingHours: 0 };
}
export function accumulatePhotovoltaicPeriod(period: PhotovoltaicPeriod, hour: PhotovoltaicBalanceHour): void {
  period.production = wattHours(period.production + hour.production);
  period.selfConsumed = wattHours(period.selfConsumed + hour.selfConsumed);
  period.exported = wattHours(period.exported + hour.exported);
  period.householdAppliancesConsumed = wattHours(period.householdAppliancesConsumed + hour.householdAppliances);
  period.householdAppliancesImported = wattHours(period.householdAppliancesImported + hour.importedHouseholdAppliances);
  period.selfConsumedByRegulatoryPosts = wattHours(period.selfConsumedByRegulatoryPosts + hour.selfConsumedByRegulatoryPosts);
  period.selfConsumedByHouseholdAppliances = wattHours(period.selfConsumedByHouseholdAppliances +
    hour.selfConsumedByHouseholdAppliances);
  period.allUsesConsumption = wattHours(period.allUsesConsumption + hour.allUsesConsumption);
  if (hour.production > 0) period.producingHours++;
}
/**
 * ✅ Eq2485 O_TAC_elec_PV_annuel = 100 × ΣE_AC/ΣE_prod (Annexe II §3.7.2 Eq (2), J 2061–2065).
 * ✅ Annexe II §3.7.2 Eq (3) TAP_elec^bat = E_elec_prod_AC_annuel / W_elec_annuel_tous_usages
 * (A2 1377–1381; J 2069–2075), reported ×100. The hourly per-post split stays hourly (J 2038).
 * The TAC rate is null only for a year without production, where Eq2485 is undefined.
 */
export function photovoltaicAnnualRates(period: PhotovoltaicPeriod) {
  return {
    selfConsumptionRatePercent: period.production > 0 ? 100 * period.selfConsumed / period.production : null,
    selfConsumptionRateSource: 'ANNEXE_III_EQ2485' as const,
    selfProductionSharePercent: 100 * period.selfConsumed / period.allUsesConsumption,
    selfProductionShareSource: 'ANNEXE_II_3_7_2_EQ3' as const,
  };
}
