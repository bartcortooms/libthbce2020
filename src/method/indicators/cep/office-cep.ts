/**
 * Cep and Cep,nr of offices, teaching, restaurants, school canteens and sports halls: the energy of the regulated uses for each m² of useful area, in primary energy.
 * @source ✅ Annexe III §13.2.3.5 (Eqs. 2412 to 2491) and §13.3.3 (Eq. 2493 to 2496, Tables 334 to 336).
 */
import { UsageType } from '../../core/building/types.js';
import type { AnnexEdition } from '../../core/regulatory/annex-edition.js';
import type { UseWithSummer } from '../../core/internal-gains/use-scenarios.js';
import type { ClimateZone } from '../../core/regulatory/types.js';
import { climateAltitudeFactor, ELECTRIC_NONRENEWABLE_FACTOR, ELECTRIC_PRIMARY_FACTOR, LOW_DH, NATURAL_GAS_NONRENEWABLE_FACTOR, NATURAL_GAS_PRIMARY_FACTOR, NETWORK_HEAT_PRIMARY_FACTOR, WOOD_NONRENEWABLE_FACTOR, WOOD_PRIMARY_FACTOR } from './residential-carrier-cep.js';

/** ✅ Table 335, pp. 1383 and 1384: primary kWh/m² for each °C·h. The table without a number above it is struck out (AMB-489). */
const PRIMARY_PER_DEGREE_HOUR = { [UsageType.OFFICE]: 0.009, [UsageType.PRIMARY_EDUCATION]: 0.016, [UsageType.SECONDARY_EDUCATION_DAY]: 0.009, [UsageType.HIGHER_EDUCATION]: 0.009,
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: 0.009, [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: 0.009, [UsageType.SPORTS_FACILITY]: 0.009,
  [UsageType.RESTAURANT_ALL_DAY]: 0.009, [UsageType.RESTAURANT_ONE_MEAL]: 0.009, [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: 0.009, [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: 0.009, [UsageType.PRIVATE_SPORTS_FACILITY]: 0.009, [UsageType.SHOP]: 0.009, [UsageType.LIBRARY]: 0.009, [UsageType.DAY_NURSERY]: 0.009, [UsageType.CHANGING_ROOMS]: 0.009,
  [UsageType.HOTEL_DAY]: 0.009, [UsageType.LARGE_HOTEL_DAY]: 0.009, [UsageType.HEALTH_DAY]: 0.009, [UsageType.AIRPORT]: 0.009,
  [UsageType.INDUSTRY_THREE_SHIFTS]: 0.009, [UsageType.INDUSTRY_DAY]: 0.009,
  [UsageType.HOTEL_NIGHT]: 0.009, [UsageType.LARGE_HOTEL_NIGHT]: 0.009, [UsageType.CARE_HOME]: 0.009, [UsageType.HEALTH_NIGHT]: 0.009 } as const;
/** The table that is struck out held until May 2026, with 0.016 for secondary schools too. The other uses in it have the same number in both (AMB-491). */
const primaryPerDegreeHourOf = (usage: UseWithSummer, edition: AnnexEdition | undefined) => edition === 'BEFORE_MAY_2026' && usage === UsageType.SECONDARY_EDUCATION_DAY ? 0.016 : PRIMARY_PER_DEGREE_HOUR[usage];
/** ✅ Annexe R.172-4, Chapter III.IV: the highest DH in category 1, which stands for a study that declares none (AMB-399, AMB-489, AMB-646, AMB-643). */
export const HIGHEST_DH: Readonly<Record<UseWithSummer, number>> = { [UsageType.OFFICE]: 1150, [UsageType.PRIMARY_EDUCATION]: 900, [UsageType.SECONDARY_EDUCATION_DAY]: 900, [UsageType.HIGHER_EDUCATION]: 900,
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: 40, [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: 260, [UsageType.SPORTS_FACILITY]: 2000,
  [UsageType.RESTAURANT_ALL_DAY]: 2500, [UsageType.RESTAURANT_ONE_MEAL]: 250, [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: 1600, [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: 1250, [UsageType.PRIVATE_SPORTS_FACILITY]: 2000, [UsageType.SHOP]: 3300, [UsageType.LIBRARY]: 900, [UsageType.DAY_NURSERY]: 550, [UsageType.CHANGING_ROOMS]: 1000,
  [UsageType.HOTEL_DAY]: 1300, [UsageType.LARGE_HOTEL_DAY]: 1300, [UsageType.HEALTH_DAY]: 1250, [UsageType.AIRPORT]: 12100,
  [UsageType.INDUSTRY_THREE_SHIFTS]: 3200, [UsageType.INDUSTRY_DAY]: 900,
  [UsageType.HOTEL_NIGHT]: 300, [UsageType.LARGE_HOTEL_NIGHT]: 300, [UsageType.CARE_HOME]: 900, [UsageType.HEALTH_NIGHT]: 900 };

export const OFFICE_USES = ['heating', 'cooling', 'hotWater', 'lighting', 'ventilation', 'pumps', 'lifts'] as const;
export type OfficeUse = typeof OFFICE_USES[number];
export type OfficeUseValues = Readonly<Record<OfficeUse, number>>;

export type OfficeFuel = 'NATURAL_GAS' | 'WOOD';
const FUEL_FACTORS: Readonly<Record<OfficeFuel, { readonly cep: number; readonly cepNr: number }>> = { NATURAL_GAS: { cep: NATURAL_GAS_PRIMARY_FACTOR, cepNr: NATURAL_GAS_NONRENEWABLE_FACTOR }, WOOD: { cep: WOOD_PRIMARY_FACTOR, cepNr: WOOD_NONRENEWABLE_FACTOR } };

export interface OfficeCepInput {
  /** Omit for offices. */
  readonly usage?: UseWithSummer;
  /** The edition of the text that holds for the permit. Omit for that of 2026. */
  readonly edition?: AnnexEdition;
  /** Wh of electricity bought in the year. */
  readonly electricityWh: Omit<OfficeUseValues, 'lifts'> & { /** Omit in a building without lifts. */ readonly lifts?: number };
  /** Heat from a network for the rooms, with the losses of the substation, and the renewable and recovered part of it (Table 333). */
  readonly networkHeat?: { readonly boughtWh: number; readonly renewableShare: number };
  /** Gas or wood that boilers burn, Wh of final energy (Table 333). */
  readonly fuel?: { readonly carrier: OfficeFuel; readonly burntWh: number };
  /** SU in m² (Eqs. 2412 and 2413). */
  readonly usefulAreaM2: number;
  /** Offices with cooling of their own get no lump sum for it (p. 1383), so their DH has no effect. */
  readonly cooled?: boolean;
  readonly degreeHours: number;
  /** Above this DH the lump sum stays the same. Infinity where the regulation has no maximum. */
  readonly highestDegreeHours: number;
  readonly climateZone: ClimateZone;
  readonly altitude: number;
}

/** The cooling allowance (« forfait », §13.3.3, Eq. 2493): what people may use for a cooling that they install later. */
export interface OfficeCoolingLumpSum {
  readonly degreeHours: number;
  readonly from: number;
  readonly to: number;
  readonly primaryPerDegreeHour: number;
  /** Table 336. Undefined where the DH or the highest one is too low for it, and in cooled offices. */
  readonly climateAltitudeFactor?: number;
  /** kWh of electricity for each m². */
  readonly finalKWhPerM2: number;
}

export interface OfficeCep {
  readonly usefulAreaM2: number;
  /** kWh of electricity for each m², with the lump sum in the cooling. */
  readonly finalKWhPerM2: OfficeUseValues;
  readonly coolingLumpSum: OfficeCoolingLumpSum;
  /** kWh of heat from a network for each m². Absent without a network. */
  readonly networkHeatKWhPerM2?: number;
  /** kWh of gas or wood for each m². Absent without boilers. */
  readonly fuelKWhPerM2?: number;
  readonly cep: number;
  readonly cepNr: number;
}

function lumpSum({ usage = UsageType.OFFICE, edition, cooled = false, degreeHours, highestDegreeHours, climateZone, altitude }: OfficeCepInput): OfficeCoolingLumpSum {
  const primaryPerDegreeHour = primaryPerDegreeHourOf(usage, edition), found = { degreeHours, from: LOW_DH, to: highestDegreeHours, primaryPerDegreeHour };
  // The highest DH of most canteens is below the 350 °C·h from which the cooling allowance counts, and then Eq. 2493 gives them none (AMB-646).
  if (cooled || Math.min(degreeHours, highestDegreeHours) <= LOW_DH) return { ...found, finalKWhPerM2: 0 };
  const factor = climateAltitudeFactor(climateZone, altitude);
  return { ...found, climateAltitudeFactor: factor, finalKWhPerM2: primaryPerDegreeHour * (Math.min(degreeHours, highestDegreeHours) - LOW_DH) * factor / ELECTRIC_PRIMARY_FACTOR };
}

function requireCepInput({ usefulAreaM2, degreeHours, highestDegreeHours, networkHeat, fuel }: OfficeCepInput, electricityWh: OfficeUseValues): void {
  if (!(usefulAreaM2 > 0) || !Number.isFinite(usefulAreaM2)) throw new Error('The Cep of offices needs their useful area.');
  if (!(degreeHours >= 0) || !Number.isFinite(degreeHours) || !(highestDegreeHours > 0)) throw new Error('The Cep of offices needs their DH and the highest DH.');
  if (OFFICE_USES.some(use => !(electricityWh[use] >= 0) || !Number.isFinite(electricityWh[use]))) throw new Error('The energy of every use of offices must be finite and not negative.');
  if (networkHeat && (!(networkHeat.boughtWh >= 0) || !Number.isFinite(networkHeat.boughtWh) || !(networkHeat.renewableShare >= 0 && networkHeat.renewableShare <= 1))) throw new Error('The heat of a network needs its amount and its renewable share, from 0 to 1.');
  if (fuel && !(fuel.burntWh >= 0 && Number.isFinite(fuel.burntWh))) throw new Error('The fuel of the boilers must be finite and not negative.');
}

/** Cep and Cep,nr of offices. */
export function calculateOfficeCep(input: OfficeCepInput): OfficeCep {
  const { usefulAreaM2, networkHeat, fuel } = input, electricityWh: OfficeUseValues = { lifts: 0, ...input.electricityWh };
  requireCepInput(input, electricityWh);
  const coolingLumpSum = lumpSum(input), perM2 = (use: OfficeUse) => electricityWh[use] / 1000 / usefulAreaM2;
  const finalKWhPerM2 = { heating: perM2('heating'), cooling: perM2('cooling') + coolingLumpSum.finalKWhPerM2, hotWater: perM2('hotWater'), lighting: perM2('lighting'), ventilation: perM2('ventilation'), pumps: perM2('pumps'), lifts: perM2('lifts') };
  const total = OFFICE_USES.reduce((sum, use) => sum + finalKWhPerM2[use], 0);
  const networkHeatKWhPerM2 = networkHeat && networkHeat.boughtWh / 1000 / usefulAreaM2, heat = NETWORK_HEAT_PRIMARY_FACTOR * (networkHeatKWhPerM2 ?? 0);
  const fuelKWhPerM2 = fuel && fuel.burntWh / 1000 / usefulAreaM2, factors = FUEL_FACTORS[fuel?.carrier ?? 'NATURAL_GAS'], burnt = fuelKWhPerM2 ?? 0;
  return { usefulAreaM2, finalKWhPerM2, coolingLumpSum, ...(fuelKWhPerM2 !== undefined && { fuelKWhPerM2 }), ...(networkHeatKWhPerM2 !== undefined && { networkHeatKWhPerM2 }),
    cep: ELECTRIC_PRIMARY_FACTOR * total + heat + factors.cep * burnt, cepNr: ELECTRIC_NONRENEWABLE_FACTOR * total + heat * (1 - (networkHeat?.renewableShare ?? 0)) + factors.cepNr * burnt };
}
