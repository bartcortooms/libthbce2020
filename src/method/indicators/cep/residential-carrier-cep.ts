/**
 * Convert energy imports to Cep for an individual house, by installed carrier.
 * ✅ Annexe II, arrêté du 4 août 2021, §5.2.2 Eqs127–128 and Table11 (A-II 3083, 3106–3115):
 * imported energy × its own carrier factor, summed once. ✅ Annexe III §13.2.3 (posts) and §13.3.3
 * (annual uncooled forfait to electricity; none when Groupe_is_climatisé = 1, A 50971).
 * REQ-087: PV lowers imported electricity only.
 *
 * The caller declares cooling, hydraulic distribution and the end uses
 * supplied by each fuel. Sum electricity in ELECTRIC_POSTS order starting
 * at zero, then each fuel's declared posts in order. The carrier order is
 * electricity, natural gas, wood, heat from a network.
 */
import { captureOwnData } from '../../core/own-data.js';
import { ClimateZone } from '../../core/climate/types.js';
import type { RegulatoryReferenceSurface } from '../../core/building/types.js';
import type { ThCElectricityUses, ThCPeriodEnergy } from '../../simulation/annual-thc.js';
import type { PhotovoltaicPeriod } from '../../simulation/photovoltaic-self-consumption.js';
import type { WattHours } from '../../utils/units.js';

export const ELECTRIC_POSTS = ['heating', 'cooling', 'ecs', 'lighting', 'ventilationAuxiliary',
  'distributionAuxiliary', 'occupantMobility'] as const satisfies readonly (keyof ThCElectricityUses)[];
export type ElectricPost = typeof ELECTRIC_POSTS[number];
export type ElectricPostValues = Record<ElectricPost, number>;

/** ✅ Annexe II §5.2.2 Table11 (A-II 3111); Annexe III §13.2.3.1 conversion table (Table 333, p. 1371). */
export const ELECTRIC_PRIMARY_FACTOR = 2.3;
export const ELECTRIC_NONRENEWABLE_FACTOR = 2.3;
/** ✅ Annexe II §5.2.2 Table11 (A-II 3108): « Gaz naturel | 1 | 1 ». */
export const NATURAL_GAS_PRIMARY_FACTOR = 1;
export const NATURAL_GAS_NONRENEWABLE_FACTOR = 1;
/** ✅ Annexe II §5.2.2 Table11 (A-II 3110): « Bois | 1 | 0 » (CoefEP, CoefEPnr). */
export const WOOD_PRIMARY_FACTOR = 1;
export const WOOD_NONRENEWABLE_FACTOR = 0;
/** ✅ Annexe III Table 333 (p. 1371): a heating network counts as 1, and as 1 − RatENR_rdch for Cep,nr, for the rooms and for hot water. */
export const NETWORK_HEAT_PRIMARY_FACTOR = 1;

/** ✅ Annexe III §13.3.3.1 Eq2493/Tables334–336; admitted MI category1 R172-4 III-IV. */
export const LOW_DH = 350;
const HIGH_DH = 1250;
const MI_PRIMARY_PER_DH = .011;
const modulation: Record<ClimateZone, readonly [number, number, number]> = {
  [ClimateZone.H1a]: [.8, .6, .4], [ClimateZone.H1b]: [1, .8, .6],
  [ClimateZone.H1c]: [1, .8, .6], [ClimateZone.H2a]: [.7, .5, .3],
  [ClimateZone.H2b]: [1, .8, .6], [ClimateZone.H2c]: [1.1, .9, .7],
  [ClimateZone.H2d]: [1.2, 1, .8], [ClimateZone.H3]: [1.2, 1, .8],
};

/** The cooling-forfait refusal (REQ-064, AMB-057), shared by every converter. */
export class ResidentialElectricCepInputError extends Error {
  constructor(readonly code: 'CEP_SOURCE_BOUNDARY_UNRESOLVED' | 'CEP_INPUT_MISMATCH',
    readonly inputPaths: string[], message: string) { super(message); this.name = 'ResidentialElectricCepInputError'; }
}
function requireForfait(condition: boolean, paths: string[], message: string): asserts condition {
  if (!condition) throw new ResidentialElectricCepInputError('CEP_INPUT_MISMATCH', paths, message);
}

export interface CoolingForfait {
  readonly rawGroupDh: number;
  readonly cappedGroupDh: number;
  readonly lowerThreshold: 350;
  readonly upperThreshold: 1250;
  readonly primaryCoefficientPerDh: 0.011;
  readonly climateAltitudeModulation: number | 'NOT_REQUIRED_AT_OR_BELOW_350';
  readonly finalKwhPerM2: number;
  readonly source: 'ANNEXE_III_13_3_3_1_EQ2493';
}

/**
 * REQ-090: §13.3.1 (A 50918) launches the forfait only if « Au moins un des groupes du bâtiment est non
 * climatisé »; §13.3.3 (A 50971) « Si le groupe est déjà climatisé (Groupe_is_climatisé = 1): aucun forfait
 * de consommation de refroidissement n'est ajouté … La climatisation présente assure le confort. »
 */
export interface CoolingForfaitNotApplicable {
  readonly status: 'NOT_APPLICABLE_CLIMATISE';
  readonly rawGroupDh: number;
  readonly finalKwhPerM2: 0;
  readonly source: 'ANNEXE_III_13_3_1_AND_13_3_3_GROUPE_CLIMATISE';
}

/** Table 336, for every use. */
export function climateAltitudeFactor(climateZone: ClimateZone, altitude: number): number {
  // AMB-057: printed Table336 columns overlap exactly here; no applicable precedence is established.
  if (altitude === 400 || altitude === 800) throw new ResidentialElectricCepInputError(
    'CEP_SOURCE_BOUNDARY_UNRESOLVED', ['building.location.altitude'],
    'Annexe III §13.3 Table336 overlaps at exactly 400m and 800m; positive cooling forfait needs an applicable precedence rule.');
  const band = altitude < 400 ? 0 : altitude < 800 ? 1 : 2;
  return modulation[climateZone][band];
}

/** Positive-forfait exact 400/800m cases have overlapping printed Table336 columns. */
export function calculateResidentialCoolingForfait(dh: number, climateZone: ClimateZone, altitude: number): CoolingForfait {
  requireForfait(Number.isFinite(dh) && dh >= 0, ['dh.degreeHours'], 'Raw Th-D group DH must be nonnegative and finite.');
  requireForfait(Number.isFinite(altitude) && altitude >= 0, ['building.location.altitude'],
    'Project altitude must be finite and nonnegative.');
  requireForfait(Object.prototype.hasOwnProperty.call(modulation, climateZone), ['building.location.climateZone'],
    'Use an actual Th-BCE climate zone.');
  const cappedGroupDh = Math.min(dh, HIGH_DH);
  if (dh <= LOW_DH) return { rawGroupDh: dh, cappedGroupDh, lowerThreshold: LOW_DH,
    upperThreshold: HIGH_DH, primaryCoefficientPerDh: MI_PRIMARY_PER_DH,
    climateAltitudeModulation: 'NOT_REQUIRED_AT_OR_BELOW_350', finalKwhPerM2: 0,
    source: 'ANNEXE_III_13_3_3_1_EQ2493' };
  const climateAltitudeModulation = climateAltitudeFactor(climateZone, altitude);
  return { rawGroupDh: dh, cappedGroupDh, lowerThreshold: LOW_DH,
    upperThreshold: HIGH_DH, primaryCoefficientPerDh: MI_PRIMARY_PER_DH,
    climateAltitudeModulation,
    finalKwhPerM2: MI_PRIMARY_PER_DH * (cappedGroupDh - LOW_DH) * climateAltitudeModulation / ELECTRIC_PRIMARY_FACTOR,
    source: 'ANNEXE_III_13_3_3_1_EQ2493' };
}

/**
 * REQ-087: annual building PV balance, kWh/m² of SHAB. Self-consumption lowers the imported
 * posts before conversion; export carries no sign, factor or cap (Art. 9, J 159).
 */
export interface ElectricCepPhotovoltaic {
  readonly production: number;
  readonly selfConsumed: number;
  readonly exported: number;
  readonly selfConsumedByRegulatoryPosts: number;
  readonly selfConsumedByHouseholdAppliances: number;
  readonly householdAppliancesConsumed: number;
  readonly householdAppliancesImported: number;
  readonly exportTreatment: 'NOT_CREDITED_ARRETE_ART9_J159';
  readonly householdAppliancesInCep: 'EXCLUDED_EQ2478';
}
export type ResidentialElectricCepLocalProduction =
  | { readonly kind: 'NONE' }
  | { readonly kind: 'PHOTOVOLTAIC'; readonly annual: PhotovoltaicPeriod };

/** Carriers a component can declare; electricity is always present (lighting, ventilation). */
export type CepCarrier = 'ELECTRICITY' | 'NATURAL_GAS' | 'WOOD' | 'NETWORK_HEAT';
export type FuelCarrier = Exclude<CepCarrier, 'ELECTRICITY'>;
/** The name of each carrier in the results, in the order of the sum. */
export const FUELS = [['naturalGas', 'NATURAL_GAS'], ['wood', 'WOOD'], ['networkHeat', 'NETWORK_HEAT']] as const satisfies readonly (readonly [string, FuelCarrier])[];
export type FuelKey = typeof FUELS[number][0];
/** ✅ Annexe III §13.2.3: the Cep posts a non-electric carrier can book in the admitted MI scope. */
export const FUEL_POSTS = ['heating', 'ecs'] as const;
export type FuelPost = typeof FUEL_POSTS[number];
export type FuelPostValues = Readonly<Partial<Record<FuelPost, number>>>;
/** A carrier's declared posts: never empty, so a declaration cannot silently book nothing. */
export type DeclaredFuelPosts = readonly [FuelPost, ...FuelPost[]];
/** A producer's annual non-electric ledger, already evaluated in Wh, for the posts its components declare. */
export interface ResidentialFuelAnnualEnergy<C extends FuelCarrier, P extends FuelPost = FuelPost> {
  readonly carrier: C;
  readonly consumed: { readonly [K in P]: WattHours };
  readonly imported: { readonly [K in P]: WattHours };
  readonly totalConsumed: WattHours;
  readonly totalImported: WattHours;
}
/**
 * The posts the consuming components declare for one carrier, in summation order, with the executed
 * ledger. The ledger must own exactly the declared posts; the conversion refuses any other key set.
 */
export interface DeclaredFuel<C extends FuelCarrier> {
  readonly posts: DeclaredFuelPosts;
  readonly annual: { readonly carrier: C; readonly consumed: Readonly<Partial<Record<FuelPost, WattHours>>>;
    readonly imported: Readonly<Partial<Record<FuelPost, WattHours>>>; readonly totalConsumed: WattHours; readonly totalImported: WattHours };
}

export interface CarrierFinal<TPosts> {
  readonly consumedByPost: TPosts;
  readonly importedByPost: TPosts;
  readonly totalConsumed: number;
  readonly totalImported: number;
}
export interface CarrierFinalEnergy {
  readonly byCarrier: { readonly electricity: CarrierFinal<ElectricPostValues> } & FuelFinals;
  readonly totalConsumed: number;
  readonly totalImported: number;
}
interface PrimaryCarrier<Factor extends number, TPosts> {
  readonly factor: Factor;
  readonly byPost: TPosts;
  readonly total: number;
}
export interface CarrierPrimaryEnergy<WoodFactor extends 0 | 1 = 0 | 1> {
  readonly byCarrier: {
    readonly electricity: PrimaryCarrier<2.3, ElectricPostValues>;
    readonly naturalGas?: PrimaryCarrier<1, FuelPostValues>;
    readonly wood?: PrimaryCarrier<WoodFactor, FuelPostValues>;
    /** The factor of Cep,nr follows from the network itself. */
    readonly networkHeat?: PrimaryCarrier<number, FuelPostValues>;
  };
  readonly total: number;
}
export interface CarrierCepConversion {
  readonly referenceSurface: RegulatoryReferenceSurface;
  readonly photovoltaic?: ElectricCepPhotovoltaic;
  readonly physicalFinal: CarrierFinalEnergy;
  readonly coolingForfait: CoolingForfait | CoolingForfaitNotApplicable;
  readonly regulatoryFinal: CarrierFinalEnergy;
  readonly primary: { readonly cep: CarrierPrimaryEnergy<1>; readonly cepNr: CarrierPrimaryEnergy<0> };
}
export interface ResidentialCarrierCepInput {
  /** Union of every installed component's declared carriers. */
  readonly consumedCarriers: readonly CepCarrier[];
  readonly annualElectricity: ThCPeriodEnergy['electricity'];
  /** Present exactly when a component consumes natural gas. */
  readonly naturalGas?: DeclaredFuel<'NATURAL_GAS'>;
  /** Present exactly when a component consumes wood. */
  readonly wood?: DeclaredFuel<'WOOD'>;
  /** Present exactly when a component takes heat from a district heating network, with the renewable and recovered part of that heat (`RatENR_rdch`). */
  readonly networkHeat?: DeclaredFuel<'NETWORK_HEAT'> & { readonly renewableShare: number };
  /** Groupe_is_climatisé: an installed component serves the group's cooling. */
  readonly groupCooled: boolean;
  /** An installed component owns a real hydraulic network whose pump books distributionAuxiliary. */
  readonly hydraulicDistribution: boolean;
  /** The building has lifts, whose electricity is occupantMobility. */
  readonly lifts?: boolean;
  readonly referenceSurface: RegulatoryReferenceSurface;
  readonly rawGroupDh: number;
  readonly climateZone: ClimateZone;
  readonly altitude: number;
  readonly localElectricityProduction: ResidentialElectricCepLocalProduction;
}
export class ResidentialCarrierCepInputError extends Error {
  readonly code = 'CEP_INPUT_MISMATCH';
  constructor(readonly inputPaths: string[], message: string) {
    super(message);
    this.name = 'ResidentialCarrierCepInputError';
  }
}

function requireInput(condition: boolean, paths: string[], message: string): asserts condition {
  if (!condition) throw new ResidentialCarrierCepInputError(paths, message);
}
function finiteEnergy(value: number | undefined, path: string): void {
  requireInput(value !== undefined && Number.isFinite(value) && value >= 0, [path], 'Energy must be finite and nonnegative.');
}
function sumElectric(values: ElectricPostValues): number {
  return ELECTRIC_POSTS.reduce((sum, post) => sum + values[post], 0);
}
/** Fuel posts sum from the first declared post, so a one-post carrier keeps its post value exactly. */
function sumFuel(values: FuelPostValues, posts: readonly FuelPost[]): number {
  return posts.slice(1).reduce((sum, post) => sum + (values[post] as number), values[posts[0]] as number);
}
function normalizeElectric(values: ThCPeriodEnergy['electricity']['consumed'], denominator: number,
  branch: 'consumed' | 'imported'): ElectricPostValues {
  const output = {} as ElectricPostValues;
  for (const post of ELECTRIC_POSTS) {
    const path = `physical.annual.electricity.${branch}.${post}`;
    finiteEnergy(values?.[post], path);
    output[post] = values[post] / denominator;
    finiteEnergy(output[post], path);
  }
  return output;
}
function assertTotal(total: number, byPost: number, path: string): void {
  finiteEnergy(total, path);
  finiteEnergy(byPost, path);
  // Finding F5: one rule for every carrier, relative on raw Wh before normalization.
  requireInput(Math.abs(total - byPost) <= 1e-9 * Math.max(1, total, byPost), [path],
    'The annual carrier total must reconcile with its named posts.');
}
/** REQ-087: sum hourly PV balances with the carrier ledger's raw Wh roundoff allowance. */
function assertPhotovoltaicBalance(total: number, partsTotal: number, paths: string[], balance: string): void {
  requireInput(Number.isFinite(partsTotal), paths, `${balance} must have a finite sum in Wh.`);
  requireInput(Math.abs(total - partsTotal) <= 1e-9 * Math.max(1, total, partsTotal), paths,
    `${balance} must reconcile in annual Wh; received ${total} and ${partsTotal}.`);
}
function carrierFinal<TPosts>(consumedByPost: TPosts, importedByPost: TPosts,
  totalConsumed: number, totalImported: number): CarrierFinal<TPosts> {
  finiteEnergy(totalConsumed, 'conversion.totalConsumed');
  finiteEnergy(totalImported, 'conversion.totalImported');
  return { consumedByPost, importedByPost, totalConsumed, totalImported };
}
type FuelFinals = { readonly [fuel in FuelKey]?: CarrierFinal<FuelPostValues> };
function combineFinal(electricity: CarrierFinal<ElectricPostValues>, fuels: FuelFinals): CarrierFinalEnergy {
  let totalConsumed = electricity.totalConsumed;
  let totalImported = electricity.totalImported;
  for (const [key] of FUELS) {
    const fuel = fuels[key];
    if (fuel === undefined) continue;
    totalConsumed = totalConsumed + fuel.totalConsumed;
    totalImported = totalImported + fuel.totalImported;
  }
  finiteEnergy(totalConsumed, 'conversion.totalConsumed');
  finiteEnergy(totalImported, 'conversion.totalImported');
  return { byCarrier: { electricity, ...fuels }, totalConsumed, totalImported };
}
function primaryFuel<Factor extends number>(final: CarrierFinal<FuelPostValues> | undefined, posts: readonly FuelPost[] | undefined,
  factor: Factor): PrimaryCarrier<Factor, FuelPostValues> | undefined {
  if (final === undefined || posts === undefined) return undefined;
  const byPost: Partial<Record<FuelPost, number>> = {};
  for (const post of posts) byPost[post] = (final.importedByPost[post] as number) * factor;
  return { factor, byPost, total: sumFuel(byPost, posts) };
}
function primary<WoodFactor extends 0 | 1>(final: CarrierFinalEnergy, fuelPosts: { readonly [fuel in FuelKey]?: readonly FuelPost[] },
  factors: { electricity: 2.3; naturalGas: 1; wood: WoodFactor; networkHeat: number }): CarrierPrimaryEnergy<WoodFactor> {
  const electricityPosts = {} as ElectricPostValues;
  for (const post of ELECTRIC_POSTS) {
    electricityPosts[post] = final.byCarrier.electricity.importedByPost[post] * factors.electricity;
    finiteEnergy(electricityPosts[post], `conversion.primary.electricity.${post}`);
  }
  const electricity = { factor: factors.electricity, byPost: electricityPosts, total: sumElectric(electricityPosts) };
  const naturalGas = primaryFuel(final.byCarrier.naturalGas, fuelPosts.naturalGas, factors.naturalGas);
  const wood = primaryFuel(final.byCarrier.wood, fuelPosts.wood, factors.wood), networkHeat = primaryFuel(final.byCarrier.networkHeat, fuelPosts.networkHeat, factors.networkHeat);
  let total = electricity.total;
  for (const fuel of [naturalGas, wood, networkHeat]) if (fuel !== undefined) total = total + fuel.total;
  finiteEnergy(total, 'conversion.primary.total');
  return { byCarrier: { electricity, ...(naturalGas === undefined ? {} : { naturalGas }), ...(wood === undefined ? {} : { wood }), ...(networkHeat === undefined ? {} : { networkHeat }) }, total };
}

const LEDGERS: Readonly<Record<FuelCarrier, string>> = { NATURAL_GAS: 'gas', WOOD: 'wood', NETWORK_HEAT: 'networkHeat' };
/** One non-electric ledger: exactly the declared posts, consumed equal to imported, totals reconciled. */
function fuelFinal(fuel: DeclaredFuel<FuelCarrier>, carrier: FuelCarrier, denominator: number): CarrierFinal<FuelPostValues> {
  const ledger = LEDGERS[carrier];
  const posts: readonly FuelPost[] = fuel.posts;
  requireInput(Array.isArray(fuel.posts as unknown) && posts.length > 0 && new Set(posts).size === posts.length &&
    posts.every(post => (FUEL_POSTS as readonly string[]).includes(post)), ['installation.components'],
  `Every ${carrier} component declares its distinct Cep posts (${FUEL_POSTS.join(', ')}).`);
  const annual = fuel.annual;
  requireInput(annual?.carrier === carrier, [`physical.annual.${ledger}.carrier`], `The ${ledger} annual ledger must name ${carrier}.`);
  for (const branch of ['consumed', 'imported'] as const) {
    const values = annual[branch];
    requireInput(values !== null && typeof values === 'object' && Object.keys(values).length === posts.length &&
      posts.every(post => Object.hasOwn(values, post)), [`physical.annual.${ledger}.${branch}`],
    `The ${ledger} ledger owns exactly its declared posts (${posts.join(', ')}); extra or missing posts are unsupported.`);
  }
  const rawConsumed: FuelPostValues = annual.consumed;
  const rawImported: FuelPostValues = annual.imported;
  for (const post of posts) {
    finiteEnergy(rawConsumed[post], `physical.annual.${ledger}.consumed.${post}`);
    finiteEnergy(rawImported[post], `physical.annual.${ledger}.imported.${post}`);
    requireInput(rawConsumed[post] === rawImported[post], [`physical.annual.${ledger}`, `physical.annual.${ledger}.${post}`],
      `Without local ${ledger} production consumed and imported ${ledger} must agree.`);
  }
  assertTotal(annual.totalConsumed, sumFuel(rawConsumed, posts), `physical.annual.${ledger}.totalConsumed`);
  assertTotal(annual.totalImported, sumFuel(rawImported, posts), `physical.annual.${ledger}.totalImported`);
  const consumed: Partial<Record<FuelPost, number>> = {};
  const imported: Partial<Record<FuelPost, number>> = {};
  for (const post of posts) {
    consumed[post] = (rawConsumed[post] as number) / denominator;
    imported[post] = (rawImported[post] as number) / denominator;
  }
  return carrierFinal(consumed, imported, sumFuel(consumed, posts), sumFuel(imported, posts));
}

function requireNetwork({ consumedCarriers, networkHeat }: ResidentialCarrierCepInput): void {
  requireInput(consumedCarriers.includes('NETWORK_HEAT') === (networkHeat !== undefined), ['physical.annual.networkHeat', 'installation.components'],
    'An account of heat from a network exists exactly when an installed component takes it.');
  const share = networkHeat?.renewableShare ?? 0;
  requireInput(Number.isFinite(share) && share >= 0 && share <= 1, ['networkHeat.renewableShare'], 'Give the renewable part of the heat of the network, from 0 to 1.');
}

/** Wh for 1 kWh/m² of the building. A Cep needs the living area of the whole building, with its source. */
export function cepDenominator(surface: RegulatoryReferenceSurface): number {
  requireInput(Number.isFinite(surface?.value) && surface.value > 0 && surface.basis === 'SHAB' &&
    surface.scope?.kind === 'whole-building' && typeof surface.provenance?.source === 'string' &&
    surface.provenance.source.trim().length > 0 && typeof surface.provenance.sourceField === 'string' &&
    surface.provenance.sourceField.trim().length > 0, ['building.regulatoryReferenceSurface'],
  'Cep requires positive authored whole-building SHAB with source and field provenance.');
  const denominator = 1000 * surface.value;
  requireInput(Number.isFinite(denominator) && denominator > 0, ['building.regulatoryReferenceSurface'],
    'SHAB must give a finite, positive Wh-to-kWh/m² denominator.');
  return denominator;
}

/** ✅ §5.2.2 Table11; §13.2.3.5; §13.3.3. One conversion whatever the installed combination. */
export function convertResidentialCarrierCep(input: ResidentialCarrierCepInput): CarrierCepConversion {
  // Read only own data fields from carrier ledgers. Reference surface
  // metadata has its own validation and stays separate from those ledgers.
  if (input !== undefined && input !== null) {
    const captured = { ...Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(input)).map(([key, descriptor]) => {
      requireInput(Object.hasOwn(descriptor, 'value'), [key], `Carrier conversion ${key} contains an accessor operand.`);
      return [key, descriptor.value];
    })) } as unknown as ResidentialCarrierCepInput;
    for (const key of ['annualElectricity', 'naturalGas', 'wood', 'networkHeat', 'localElectricityProduction'] as const) {
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      requireInput(descriptor !== undefined || !(key in input), [key], `Carrier conversion ${key} must be own data.`);
      if (descriptor?.value === undefined) continue;
      try { Object.defineProperty(captured, key, { value: captureOwnData(descriptor.value, `conversion.${key}`), enumerable: true }); }
      catch (error) { throw new ResidentialCarrierCepInputError([key], error instanceof Error ? error.message : String(error)); }
    }
    input = captured;
  }
  requireInput(input !== undefined && input !== null && Array.isArray(input.consumedCarriers) &&
    input.consumedCarriers.every(carrier => carrier === 'ELECTRICITY' || Object.hasOwn(LEDGERS, carrier)),
  ['installation.components'], 'Every installed component must declare its consumed carriers.');
  requireInput(typeof input.groupCooled === 'boolean', ['groupCooled'], 'Declare whether the group is cooled explicitly.');
  requireInput(typeof input.hydraulicDistribution === 'boolean', ['hydraulicDistribution'],
    'Declare whether an installed component owns a real hydraulic network explicitly.');
  requireInput(input.consumedCarriers.includes('NATURAL_GAS') === (input.naturalGas !== undefined),
    ['physical.annual.gas', 'installation.components'],
    'A natural-gas ledger exists exactly when an installed component consumes natural gas.');
  requireInput(input.consumedCarriers.includes('WOOD') === (input.wood !== undefined),
    ['physical.annual.wood', 'installation.components'], 'A wood ledger exists exactly when an installed component consumes wood.');
  requireNetwork(input);
  const production = input.localElectricityProduction;
  requireInput(production?.kind === 'NONE' || production?.kind === 'PHOTOVOLTAIC',
    ['installedUses.localElectricityProduction'], 'Declare absent local production or the executed building photovoltaic balance.');
  const surface = input.referenceSurface;
  const denominator = cepDenominator(surface);
  const electric = input.annualElectricity;
  requireInput(electric?.carrier === 'ELECTRICITY', ['physical.annual.electricity.carrier'],
    'The electric annual ledger must name ELECTRICITY.');
  const electricConsumed = normalizeElectric(electric.consumed, denominator, 'consumed');
  const electricImported = normalizeElectric(electric.imported, denominator, 'imported');
  let photovoltaic: ElectricCepPhotovoltaic | undefined;
  if (production.kind === 'NONE') {
    for (const post of ELECTRIC_POSTS) requireInput(electric.consumed[post] === electric.imported[post],
      [`physical.annual.electricity.${post}`], 'Without local production consumed and imported electricity must agree.');
  } else {
    // REQ-087 Eq2535: every post imports consumed × (1 − TAP(h)) summed hourly.
    for (const post of ELECTRIC_POSTS) requireInput(electricImported[post] <= electricConsumed[post],
      [`physical.annual.electricity.${post}`], 'Photovoltaic imported electricity cannot exceed its consumed post.');
    const annual = production.annual;
    for (const key of ['production', 'selfConsumed', 'exported', 'selfConsumedByRegulatoryPosts',
      'selfConsumedByHouseholdAppliances', 'householdAppliancesConsumed', 'householdAppliancesImported', 'allUsesConsumption'] as const)
      finiteEnergy(annual?.[key], `physical.annual.photovoltaic.${key}`);
    // REQ-087: Eqs2469/2483, 2519, 2529/2535 imply these sums, never an annual MIN or annual TAP split.
    const pvPath = 'physical.annual.photovoltaic';
    assertPhotovoltaicBalance(annual.production, annual.selfConsumed + annual.exported,
      [`${pvPath}.production`, `${pvPath}.selfConsumed`, `${pvPath}.exported`],
      'PV production = self-consumption + export');
    assertPhotovoltaicBalance(annual.selfConsumed, annual.selfConsumedByRegulatoryPosts + annual.selfConsumedByHouseholdAppliances,
      [`${pvPath}.selfConsumed`, `${pvPath}.selfConsumedByRegulatoryPosts`, `${pvPath}.selfConsumedByHouseholdAppliances`],
      'PV self-consumption = regulatory share + household share');
    assertPhotovoltaicBalance(annual.householdAppliancesConsumed,
      annual.householdAppliancesImported + annual.selfConsumedByHouseholdAppliances,
      [`${pvPath}.householdAppliancesConsumed`, `${pvPath}.householdAppliancesImported`, `${pvPath}.selfConsumedByHouseholdAppliances`],
      'Household consumption = imported electricity + self-consumed share');
    assertPhotovoltaicBalance(annual.allUsesConsumption, sumElectric(electric.consumed) + annual.householdAppliancesConsumed,
      [`${pvPath}.allUsesConsumption`, 'physical.annual.electricity.consumed', `${pvPath}.householdAppliancesConsumed`],
      'All-use electricity = regulatory consumption + household consumption');
    photovoltaic = { production: annual.production / denominator, selfConsumed: annual.selfConsumed / denominator,
      exported: annual.exported / denominator,
      selfConsumedByRegulatoryPosts: annual.selfConsumedByRegulatoryPosts / denominator,
      selfConsumedByHouseholdAppliances: annual.selfConsumedByHouseholdAppliances / denominator,
      householdAppliancesConsumed: annual.householdAppliancesConsumed / denominator,
      householdAppliancesImported: annual.householdAppliancesImported / denominator,
      exportTreatment: 'NOT_CREDITED_ARRETE_ART9_J159', householdAppliancesInCep: 'EXCLUDED_EQ2478' };
    for (const key of ['production', 'selfConsumed', 'exported', 'selfConsumedByRegulatoryPosts',
      'selfConsumedByHouseholdAppliances', 'householdAppliancesConsumed', 'householdAppliancesImported'] as const)
      finiteEnergy(photovoltaic[key], `conversion.photovoltaic.${key}`);
    requireInput(Math.abs(sumElectric(electricImported) + photovoltaic.selfConsumedByRegulatoryPosts -
      sumElectric(electricConsumed)) <= 1e-9 * Math.max(1, sumElectric(electricConsumed)),
    ['physical.annual.electricity', 'physical.annual.photovoltaic'],
    'Imported posts plus the regulatory self-consumed share must reconcile with consumption.');
  }
  // REQ-090: only a cooled group books a physical cooling post, and only lifts book mobility.
  requireInput((input.groupCooled || (electricConsumed.cooling === 0 && electricImported.cooling === 0)) &&
    (input.lifts === true || (electricConsumed.occupantMobility === 0 && electricImported.occupantMobility === 0)),
  ['physical.annual.electricity'], 'Only a cooled group books physical cooling, and only lifts book occupant mobility.');
  // REQ-098: a pump post exists only where a component owns a real hydraulic network (Eqs873/920 fictitious network otherwise).
  requireInput(input.hydraulicDistribution || (electricConsumed.distributionAuxiliary === 0 && electricImported.distributionAuxiliary === 0),
    ['physical.annual.electricity.distributionAuxiliary'], 'Without a real hydraulic network the distribution auxiliary is zero.');
  assertTotal(electric.totalConsumed, ELECTRIC_POSTS.reduce((sum, post) => sum + electric.consumed[post], 0),
    'physical.annual.electricity.totalConsumed');
  assertTotal(electric.totalImported, ELECTRIC_POSTS.reduce((sum, post) => sum + electric.imported[post], 0),
    'physical.annual.electricity.totalImported');
  const fuels: FuelFinals = {
    ...(input.naturalGas === undefined ? {} : { naturalGas: fuelFinal(input.naturalGas, 'NATURAL_GAS', denominator) }),
    ...(input.wood === undefined ? {} : { wood: fuelFinal(input.wood, 'WOOD', denominator) }),
    ...(input.networkHeat === undefined ? {} : { networkHeat: fuelFinal(input.networkHeat, 'NETWORK_HEAT', denominator) }),
  };
  const electricity = carrierFinal(electricConsumed, electricImported, sumElectric(electricConsumed), sumElectric(electricImported));
  const physicalFinal = combineFinal(electricity, fuels);
  // REQ-090 §13.3.3 (A 50971): a cooled group gets no forfait, so no Table336 band (AMB-057) is read.
  // An uncooled group's DH is checked by the forfait itself, under its own refusal.
  if (input.groupCooled) requireInput(Number.isFinite(input.rawGroupDh) && input.rawGroupDh >= 0, ['dh.degreeHours'],
    'Raw Th-D group degree-hours must be finite and nonnegative.');
  const coolingForfait: CoolingForfait | CoolingForfaitNotApplicable = input.groupCooled
    ? { status: 'NOT_APPLICABLE_CLIMATISE', rawGroupDh: input.rawGroupDh, finalKwhPerM2: 0,
      source: 'ANNEXE_III_13_3_1_AND_13_3_3_GROUPE_CLIMATISE' }
    : calculateResidentialCoolingForfait(input.rawGroupDh, input.climateZone, input.altitude);
  // ✅ §13.3.3.2 (A 51013, 51045): the annual forfait is added after the hourly balance, to imported and consumed alike.
  const regulatoryConsumed = { ...electricConsumed, cooling: electricConsumed.cooling + coolingForfait.finalKwhPerM2 };
  const regulatoryImported = { ...electricImported, cooling: electricImported.cooling + coolingForfait.finalKwhPerM2 };
  const regulatoryFinal = combineFinal(carrierFinal(regulatoryConsumed, regulatoryImported,
    sumElectric(regulatoryConsumed), sumElectric(regulatoryImported)), fuels);
  const fuelPosts = { naturalGas: input.naturalGas?.posts, wood: input.wood?.posts, networkHeat: input.networkHeat?.posts };
  return { referenceSurface: surface, physicalFinal, coolingForfait, regulatoryFinal,
    primary: {
      cep: primary(regulatoryFinal, fuelPosts, { electricity: ELECTRIC_PRIMARY_FACTOR, naturalGas: NATURAL_GAS_PRIMARY_FACTOR, wood: WOOD_PRIMARY_FACTOR, networkHeat: NETWORK_HEAT_PRIMARY_FACTOR }),
      cepNr: primary(regulatoryFinal, fuelPosts,
        { electricity: ELECTRIC_NONRENEWABLE_FACTOR, naturalGas: NATURAL_GAS_NONRENEWABLE_FACTOR, wood: WOOD_NONRENEWABLE_FACTOR, networkHeat: 1 - (input.networkHeat?.renewableShare ?? 0) }) },
    ...(photovoltaic === undefined ? {} : { photovoltaic }) };
}
