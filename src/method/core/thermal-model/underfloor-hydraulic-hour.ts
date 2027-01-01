/** REQ-066: one actual floor feeder, with or without pipes that homes share (AMB-218); REQ-096: or a whole radiator network. */
import { resolveSiteExteriorBaseTemperature, type ExteriorBaseTemperatureSite,
  type SiteExteriorBaseTemperatureDeclaration, type SiteExteriorBaseTemperatureProvenance } from '../climate/site-base-temperature.js';
import type { Meters } from '../../utils/units.js';
import { type Celsius, type CubicMetersPerHour, type Length, type WattHours, type Watts,
  celsius, wattHours } from '../../utils/units.js';
import type { DhSharedHpHydronicEmitterInput } from './dh-heating-emission.js';
import { RECOVERED_OF_SHARED_PIPES, requireSharedHeatingPipes, sharedHeatingPipesHour, WATER_AT_REST_C,
  type NoSharedHeatingPipes, type SharedHeatingPipes } from './shared-heating-pipes.js';
import { circuitsTogether, requireOneHome, type CircuitOfRadiatorsBesideFloor, type TwoCircuits } from './circuits-of-floor-and-radiators.js';
import { besideOnPipes, pipesOfTwoZonesHour, type PlantBeside, type ZoneCircuitHour } from './zones-on-one-plant.js';

export type HeatingFlowControl = 'CONSTANT_CONTINUOUS' | 'CONSTANT_INTERMITTENT' | 'VARIABLE';
export type HeatingTemperatureControl =
  | { readonly kind: 'CONSTANT_DEPARTURE'; readonly designDepartureC: Celsius }
  | { readonly kind: 'CONSTANT_RETURN'; readonly designReturnC: Celsius }
  | { readonly kind: 'OUTDOOR_MODULATED'; readonly designDepartureC: Celsius;
      readonly minimumDepartureC: Celsius; readonly baseOutdoorC: Celsius; readonly limitOutdoorC: Celsius };
export type HeatingPumpControl = 'NO_PUMP' | 'CONSTANT_SPEED' | 'VARIABLE_CONSTANT_PRESSURE' | 'VARIABLE_REDUCED_PRESSURE';

export interface UnderfloorHydraulicCircuit {
  readonly groupId: string;
  readonly groupCircuitId: string;
  readonly intergroupId: string;
  readonly generationId: string;
  readonly groupType: 1;
  readonly intergroupType: 1;
  readonly function: 'HEATING';
  readonly flowControl: HeatingFlowControl;
  readonly temperatureControl: HeatingTemperatureControl;
  readonly nominalEmitterDropK: number;
  readonly nominalFlowM3PerHour: CubicMetersPerHour;
  /** ✅ Table 95 and Eq855. The minimum may be explicitly zero. Only variable flow uses it. */
  readonly residualFlowM3PerHour?: CubicMetersPerHour;
  readonly pumpControl: HeatingPumpControl;
  readonly groupPumpPowerW: Watts;
  /** Actual non-emitting supply/return feeders, excluding active floor loops. */
  readonly feeder: { readonly heatedLengthM: Length; readonly heatedLinearUWattsPerMK: number;
    readonly unheatedLengthM: Length; readonly unheatedLinearUWattsPerMK: number };
  /** The pipes between a shared plant and the homes (AMB-218), or their explicit absence (Table 100). */
  readonly intergroup: NoSharedHeatingPipes | SharedHeatingPipes;
  /**
   * For the mean home of homes that have the same circuit and emitters for unequal parts of the floor (AMB-208): the heat that each
   * asks of its water, as a ratio to that of the mean home. Only the pump of variable speed depends on it (Eq. 862).
   */
  readonly homeFlows?: readonly number[];
  /** AMB-635: radiators in the other rooms, on a circuit of their own. The emitter then has `radiators` too. */
  readonly radiators?: CircuitOfRadiatorsBesideFloor;
}

export interface UnderfloorHydraulicHourInput {
  readonly groupId: string;
  readonly emitterWaterRequest: WattHours;
  /** AMB-161: the mean over the hour, also where Eq861 in mild weather and Eq876 print θi(h). */
  readonly meanIndoorAirC: Celsius;
  readonly outdoorAirC: Celsius;
  readonly unheatedBufferFactor: number;
  readonly relaunch: boolean;
  /** AMB-220: the other zone on the same plant. */
  readonly beside?: PlantBeside | undefined;
  /** AMB-635: the part of `emitterWaterRequest` that radiators on the second circuit ask. */
  readonly ofRadiators?: number;
}

const WATER_HEAT_CAPACITY_WH_PER_M3_K = 998 * 1.163; // ✅ Annexe III §8.7 Table95.
function finite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new Error(`Hydraulic ${name} must be explicit finite.`);
}
function temperature(value: number, name: string): Celsius {
  finite(value, name); return celsius(value);
}
/**
 * ✅ Annexe III §8.7.3.3.2.3, Eqs. 855–857 divide a positive request by
 * ρeau·Cp_eau·q (and, where applicable, Δθ). Section 8.7.3.3.2.7, Eq. 862
 * raises q_eff/q_nom > 0 to a power. Positive finite operands give positive
 * finite capacities and quotients in exact arithmetic. Reject binary64
 * overflow or underflow to zero in these quantities.
 */
function derived(value: number, name: string, operands: Readonly<Record<string, number>>,
  required: 'POSITIVE' | 'FINITE'): number {
  if (!Number.isFinite(value) || (required === 'POSITIVE' && value <= 0)) {
    const from = Object.entries(operands).map(([key, operand]) => `${key}=${operand}`).join(', ');
    const domain = required === 'POSITIVE' ? 'positive finite' : 'finite';
    throw new Error(`Hydraulic derived ${name} = ${value} from ${from} is not a representable ${domain} ` +
      'binary64 intermediate (Annexe III §8.7.3.3.2); binary64 overflow/underflow is refused, not used.');
  }
  return value;
}

/**
 * REQ-096: the whole physical network of a radiator group, supply and return, heated and unheated
 * parts. ✅ §8.8 Table 97 (A 20242–20243): « Lvc | Longueur de réseau de distribution situé en
 * volume chauffé … Conv. - » and « Lhvc | … hors volume chauffé … - »; Umoyen_vc/hvc likewise
 * carry no conventional value (A 20251–20252). None is defaulted: the four operands are declared
 * and `declarationReference` names where they come from (drawing, take-off, study).
 */
export interface RadiatorGroupNetwork {
  readonly kind: 'WHOLE_RADIATOR_NETWORK';
  readonly heatedLengthM: Length;
  readonly heatedLinearUWattsPerMK: number;
  readonly unheatedLengthM: Length;
  readonly unheatedLinearUWattsPerMK: number;
  readonly declarationReference: string;
}

/**
 * REQ-096: the type-1 group network of hot-water radiators. It shares every §8.7/§8.8 operand of
 * the floor circuit (flow and temperature law, circulator, zero-branch intergroup node); only the
 * loss geometry is the whole radiator network instead of the floor's feeders.
 */
export interface HydronicRadiatorHydraulicCircuit extends Omit<UnderfloorHydraulicCircuit, 'feeder' | 'radiators'> {
  readonly network: RadiatorGroupNetwork;
}
/** The type-1 group circuit of the shared air/water heat pump: floor feeders or a radiator network. */
export type SharedHpGroupHydraulicCircuit = UnderfloorHydraulicCircuit | HydronicRadiatorHydraulicCircuit;

/** ✅ Annexe III §8.7 Table95 (A19809–19810/J23728–23752): independently elected heating conventions.
 * The 96 in the two kinds is the number of an older edition. They keep their names. */
export type HeatingMinimumDepartureDeclaration = Celsius | { readonly kind: 'SOURCE_TABLE96_HEATING_MINIMUM_DEPARTURE' };
export type HeatingOutdoorLimitDeclaration = Celsius | { readonly kind: 'SOURCE_TABLE96_HEATING_OUTDOOR_LIMIT' };
export interface HeatingOutdoorLawConventionalProvenance {
  readonly minimumDepartureC?: { readonly choice: 'SOURCE_TABLE96_HEATING_MINIMUM_DEPARTURE'; readonly resolvedC: 20; readonly source: 'Annexe III §8.7 Table95' };
  readonly limitOutdoorC?: { readonly choice: 'SOURCE_TABLE96_HEATING_OUTDOOR_LIMIT'; readonly resolvedC: 15; readonly source: 'Annexe III §8.7 Table95' };
}
/** 🔧 Identify the declared hydraulic operand that violated a boundary condition. */
export class HeatingOutdoorLawInputError extends Error {
  readonly code: 'MISSING_INPUT' | 'INVALID_DECLARATION';
  constructor(readonly operand: 'minimumDepartureC' | 'limitOutdoorC' | 'designDepartureC' | 'designReturnC' | 'baseOutdoorC', missing: boolean, message: string) {
    super(message); this.name = 'HeatingOutdoorLawInputError'; this.code = missing ? 'MISSING_INPUT' : 'INVALID_DECLARATION';
  }
}
/** ✅ §8.7 heating modulation only: reject named Table95 choices (kinds SOURCE_TABLE96_…) in other modes or slots.
 * 🔧 Shallow check of the five actual temperature-law fields, not a recursive stray-key framework.
 */
export function assertHeatingTable96Applicability(control: unknown, eligible: boolean): void {
  if (control === null || typeof control !== 'object') return;
  for (const operand of ['minimumDepartureC', 'limitOutdoorC', 'designDepartureC', 'designReturnC', 'baseOutdoorC'] as const) {
    if (!(operand in control)) continue;
    const value: unknown = Reflect.get(control, operand);
    if (value === null || typeof value !== 'object' || !('kind' in value) ||
        (value.kind !== 'SOURCE_TABLE96_HEATING_MINIMUM_DEPARTURE' && value.kind !== 'SOURCE_TABLE96_HEATING_OUTDOOR_LIMIT')) continue;
    const correctSlot = (operand === 'minimumDepartureC' && value.kind === 'SOURCE_TABLE96_HEATING_MINIMUM_DEPARTURE') ||
      (operand === 'limitOutdoorC' && value.kind === 'SOURCE_TABLE96_HEATING_OUTDOOR_LIMIT');
    if (!eligible || !correctSlot) throw new HeatingOutdoorLawInputError(operand, false,
      `Table95 heating choice at ${operand} requires its corresponding OUTDOOR_MODULATED type1 heating field.`);
  }
}
/** Resolve only these two printed choices; no missing or malformed value elects a convention. */
export function resolveHeatingOutdoorLawSettings(control: Pick<Extract<HeatingTemperatureControlDeclaration, { readonly kind: 'OUTDOOR_MODULATED' }>, 'minimumDepartureC' | 'limitOutdoorC'>): {
  readonly minimumDepartureC: Celsius; readonly limitOutdoorC: Celsius; readonly provenance?: HeatingOutdoorLawConventionalProvenance;
} {
  function resolve(value: HeatingMinimumDepartureDeclaration | HeatingOutdoorLimitDeclaration, operand: 'minimumDepartureC' | 'limitOutdoorC', kind: string, conventional: number): Celsius {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (value === undefined || value === null) throw new HeatingOutdoorLawInputError(operand, true, `Hydraulic ${operand} requires an entered temperature or its explicit Table95 choice.`);
    if (typeof value !== 'object' || Array.isArray(value) || Reflect.ownKeys(value).length !== 1 ||
        !Object.hasOwn(value, 'kind') || value.kind !== kind) {
      throw new HeatingOutdoorLawInputError(operand, false, `Hydraulic ${operand} requires a finite entered temperature or exactly { kind: '${kind}' }.`);
    }
    return celsius(conventional);
  }
  const minimumDepartureC = resolve(control.minimumDepartureC, 'minimumDepartureC', 'SOURCE_TABLE96_HEATING_MINIMUM_DEPARTURE', 20);
  const limitOutdoorC = resolve(control.limitOutdoorC, 'limitOutdoorC', 'SOURCE_TABLE96_HEATING_OUTDOOR_LIMIT', 15);
  const minimumElected = typeof control.minimumDepartureC === 'object';
  const limitElected = typeof control.limitOutdoorC === 'object';
  return { minimumDepartureC, limitOutdoorC, ...(minimumElected || limitElected ? { provenance: Object.freeze({
    ...(minimumElected ? { minimumDepartureC: Object.freeze({ choice: 'SOURCE_TABLE96_HEATING_MINIMUM_DEPARTURE' as const, resolvedC: 20 as const, source: 'Annexe III §8.7 Table95' as const }) } : {}),
    ...(limitElected ? { limitOutdoorC: Object.freeze({ choice: 'SOURCE_TABLE96_HEATING_OUTDOOR_LIMIT' as const, resolvedC: 15 as const, source: 'Annexe III §8.7 Table95' as const }) } : {}),
  }) } : {}) };
}

/** REQ-096: explicit site election at declarations; all hourly hydraulic contracts remain numeric. */
export type HeatingTemperatureControlDeclaration = Exclude<HeatingTemperatureControl, { readonly kind: 'OUTDOOR_MODULATED' }> |
  (Omit<Extract<HeatingTemperatureControl, { readonly kind: 'OUTDOOR_MODULATED' }>, 'baseOutdoorC' | 'minimumDepartureC' | 'limitOutdoorC'> & {
    readonly baseOutdoorC: SiteExteriorBaseTemperatureDeclaration;
    readonly minimumDepartureC: HeatingMinimumDepartureDeclaration;
    readonly limitOutdoorC: HeatingOutdoorLimitDeclaration;
  });
export type HydraulicCircuitDeclaration<T extends SharedHpGroupHydraulicCircuit> = T extends unknown ? WithDeclaredLaw<T> : never;
type WithDeclaredLaw<T> = Omit<T, 'temperatureControl'> & { readonly temperatureControl: HeatingTemperatureControlDeclaration };
export type RadiatorsBesideFloorCircuitDeclaration = WithDeclaredLaw<CircuitOfRadiatorsBesideFloor>;
export type UnderfloorHydraulicCircuitDeclaration = Omit<WithDeclaredLaw<UnderfloorHydraulicCircuit>, 'radiators'> & { readonly radiators?: RadiatorsBesideFloorCircuitDeclaration };
export type HydronicRadiatorHydraulicCircuitDeclaration = HydraulicCircuitDeclaration<HydronicRadiatorHydraulicCircuit>;
export type SharedHpGroupHydraulicCircuitDeclaration = UnderfloorHydraulicCircuitDeclaration | HydronicRadiatorHydraulicCircuitDeclaration;

/** ✅ §3.1.3 and §8.7 Table95: resolve the site's base once before numeric hydraulic validation. */
export function resolveSiteHeatingCircuit(
  declaration: SharedHpGroupHydraulicCircuitDeclaration, site?: ExteriorBaseTemperatureSite, siteAltitude?: Meters,
): { readonly circuit: SharedHpGroupHydraulicCircuit; readonly provenance?: SiteExteriorBaseTemperatureProvenance; readonly outdoorLawConventionalProvenance?: HeatingOutdoorLawConventionalProvenance } {
  if (!declaration || !declaration.temperatureControl) throw new Error('Hydraulic circuit requires an explicit temperature law.');
  const { temperatureControl, ...origin } = resolveLaw(declaration.temperatureControl, declaration.function === 'HEATING' && declaration.groupType === 1, site, siteAltitude);
  if ('network' in declaration) return { circuit: Object.freeze({ ...declaration, temperatureControl }), ...origin };
  const { radiators, ...floor } = declaration;
  return { circuit: Object.freeze({ ...floor, temperatureControl,
    ...(radiators === undefined ? {} : { radiators: { ...radiators, temperatureControl: resolveLaw(radiators.temperatureControl, true, site, siteAltitude).temperatureControl } }) }), ...origin };
}
function resolveLaw(control: HeatingTemperatureControlDeclaration, eligible: boolean, site: ExteriorBaseTemperatureSite | undefined, siteAltitude: Meters | undefined): { readonly temperatureControl: HeatingTemperatureControl;
  readonly provenance?: SiteExteriorBaseTemperatureProvenance; readonly outdoorLawConventionalProvenance?: HeatingOutdoorLawConventionalProvenance } {
  assertHeatingTable96Applicability(control, control?.kind === 'OUTDOOR_MODULATED' && eligible);
  if (control.kind !== 'OUTDOOR_MODULATED') return { temperatureControl: control };
  const resolved = resolveSiteExteriorBaseTemperature(control.baseOutdoorC, site, siteAltitude);
  const settings = resolveHeatingOutdoorLawSettings(control);
  return { temperatureControl: Object.freeze({ ...control, baseOutdoorC: resolved.baseTemperature, minimumDepartureC: settings.minimumDepartureC, limitOutdoorC: settings.limitOutdoorC }),
    provenance: resolved.provenance, outdoorLawConventionalProvenance: settings.provenance };
}

/** REQ-096: the closed key sets of the radiator circuit and its network. */
/**
 * @source 🔧 REQ-066/096. Annexe III §§8.7–8.8 govern the hydraulic controls,
 * flow, temperature drop, pump and intergroup parameters. A radiator circuit
 * declares the whole radiator network in place of individual floor feeders.
 */
export const HYDRONIC_RADIATOR_CIRCUIT_KEYS: readonly (keyof HydronicRadiatorHydraulicCircuit)[] = Object.freeze([
  'groupId', 'groupCircuitId', 'intergroupId', 'generationId', 'groupType', 'intergroupType', 'function',
  'flowControl', 'temperatureControl', 'nominalEmitterDropK', 'nominalFlowM3PerHour', 'residualFlowM3PerHour',
  'pumpControl', 'groupPumpPowerW', 'network', 'intergroup', 'homeFlows']);
/**
 * @source 🔧 Engineering closed six-key whole-network declaration (REQ-096). Annexe III §8.8 Table97
 * (A20242–20243, A20251–20252) names heated/unheated lengths and linear loss coefficients with no
 * conventional value. The kind and declarationReference keys identify this API variant and caller
 * evidence; neither supplies missing physical geometry.
 */
export const RADIATOR_GROUP_NETWORK_KEYS: readonly (keyof RadiatorGroupNetwork)[] = Object.freeze([
  'kind', 'heatedLengthM', 'heatedLinearUWattsPerMK', 'unheatedLengthM', 'unheatedLinearUWattsPerMK',
  'declarationReference']);

/** Relative paths of every undeclared key of a radiator circuit (`key` or `network.key`). */
export function hydronicRadiatorCircuitStrayKeys(input: unknown): string[] {
  if (input === null || typeof input !== 'object') return [];
  const record = input as Record<string, unknown>;
  const stray = Object.keys(record).filter(key => !(HYDRONIC_RADIATOR_CIRCUIT_KEYS as readonly string[]).includes(key));
  const network = record.network;
  if (network !== null && typeof network === 'object') {
    stray.push(...Object.keys(network).filter(key => !(RADIATOR_GROUP_NETWORK_KEYS as readonly string[]).includes(key))
      .map(key => `network.${key}`));
  }
  return stray;
}

/**
 * REQ-096: the radiator hour is the same §8.7/§8.8 group-network calculation as the floor's
 * (Eqs 851/854–862/871/874–880); the four declared whole-network operands take the place of the
 * floor feeders in Eqs 875–876. Refuses stray keys, a missing reference and any missing operand.
 */
export function calculateHydronicRadiatorHydraulicHour(circuit: HydronicRadiatorHydraulicCircuit,
  hour: UnderfloorHydraulicHourInput) {
  const stray = hydronicRadiatorCircuitStrayKeys(circuit);
  if (stray.length > 0) throw new Error(`Radiator circuit carries undeclared key(s) ${stray.join(', ')}; none is ignored.`);
  const network = circuit?.network;
  if (network?.kind !== 'WHOLE_RADIATOR_NETWORK' || typeof network.declarationReference !== 'string' ||
      !network.declarationReference.trim()) {
    throw new Error('Radiator circuit requires its WHOLE_RADIATOR_NETWORK with a declaration reference (§8.8 prints no default length).');
  }
  const operands = { heatedLengthM: network.heatedLengthM, heatedLinearUWattsPerMK: network.heatedLinearUWattsPerMK,
    unheatedLengthM: network.unheatedLengthM, unheatedLinearUWattsPerMK: network.unheatedLinearUWattsPerMK };
  for (const [name, value] of Object.entries(operands)) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new Error(`Radiator network ${name} must be declared finite and nonnegative (§8.8 Table 97 prints no default).`);
    }
  }
  const { network: _network, homeFlows, ...shared } = circuit;
  return calculateUnderfloorHydraulicHour({ ...shared, feeder: operands }, hour, homeFlows);
}

/** The class of a heated floor in Table 216. P. 752: it is that of the main emitter. We take the one that heats the larger part, and the floor when both heat as much (AMB-635). */
export const classOfFloor = ({ radiators, floorInertia }: Extract<DhSharedHpHydronicEmitterInput, { readonly kind: 'SINGLE_HYDRONIC_UNDERFLOOR' }>): 1 | 2 | 3 =>
  radiators !== undefined && radiators.servedAreaRatio > 0.5 ? 2 : floorInertia === 'BUILDING_INTEGRATED_STRONG' ? 1 : 3;
/**
 * The emitter/network pairing of the shared air/water heat pump's group and the Typo_emetteur_ch it
 * requires of the heat pump. ✅ Table 216 (A 29529–29535, J 33664): « 1 : Plancher et plafond
 * chauffant ou rafraîchissants intégrés au bâti d'inertie forte | 32 », « 2 : Radiateurs; plafonds
 * chauffants ou rafraîchissants d'inertie moyenne | 19 », « 3 : Ventilo convecteurs; valeur par
 * défaut pour la distribution à eau; plafonds chauffants ou rafraichissant d'inertie faible | 6 ».
 * The floor keeps its REQ-066 reading (1 when building-integrated strong, else 3); radiators are 2
 * (REQ-096). A floor emitter on a radiator network, or radiators on floor feeders, is refused.
 */
export function requireSharedHpHydronicPairing(emitter: DhSharedHpHydronicEmitterInput,
  circuit: SharedHpGroupHydraulicCircuit): 1 | 2 | 3 {
  const radiatorNetwork = circuit !== null && typeof circuit === 'object' && 'network' in circuit;
  if (emitter?.kind === 'SINGLE_HYDRONIC_RADIATOR' && radiatorNetwork) return 2;
  if (emitter?.kind === 'SINGLE_HYDRONIC_UNDERFLOOR' && !radiatorNetwork) {
    if ((emitter.radiators === undefined) !== (circuit?.radiators === undefined)) throw new Error('Radiators beside a heated floor have a part of the floor area and a circuit of their own. Declare both.');
    return classOfFloor(emitter);
  }
  throw new Error('Shared HP group requires radiators on a WHOLE_RADIATOR_NETWORK circuit or a floor on its feeder circuit.');
}

/** Dispatches the shared-HP group circuit on its declared loss geometry: floor feeders or radiator network. */
export function calculateSharedHpGroupHydraulicHour(circuit: SharedHpGroupHydraulicCircuit, hour: UnderfloorHydraulicHourInput): ReturnType<typeof calculateUnderfloorHydraulicHour> & { readonly circuits?: TwoCircuits } {
  if (circuit !== null && typeof circuit === 'object' && 'network' in circuit) {
    return calculateHydronicRadiatorHydraulicHour(circuit, hour);
  }
  const { homeFlows, radiators, ...floor } = circuit as UnderfloorHydraulicCircuit;
  if (radiators === undefined) return calculateUnderfloorHydraulicHour(floor, hour, homeFlows);
  requireOneHome(floor.intergroup, { homeFlows, beside: hour.beside });
  const { ofRadiators: part, ...rest } = hour;
  if (part === undefined || !(part > 0 && part < 1)) throw new Error('Two circuits need the part of the heat that the radiators ask, above 0 and below 1.');
  const ofHour = (share: number) => ({ ...rest, emitterWaterRequest: wattHours(share * hour.emitterWaterRequest) });
  const { groupId, intergroupId, generationId, groupType, intergroupType, function: use, intergroup } = floor;
  return circuitsTogether(calculateUnderfloorHydraulicHour(floor, ofHour(1 - part)), calculateHydronicRadiatorHydraulicHour({ ...radiators, groupId, intergroupId, generationId, groupType, intergroupType,
    function: use, intergroup, groupCircuitId: floor.groupCircuitId + '-radiators' }, ofHour(part)));
}

/** ✅ §8.9.3.5.2.1 Eq900: intergroup design maximum is the group's mean design water, not departure. */
export function deriveUnderfloorIntergroupMaximum(circuit: Pick<SharedHpGroupHydraulicCircuit,
  'groupType' | 'intergroupType' | 'nominalEmitterDropK' | 'temperatureControl'> & Pick<UnderfloorHydraulicCircuit, 'radiators'>): Celsius {
  if (circuit?.radiators !== undefined) { // Eq. 900: the highest of both networks.
    const { radiators, ...floor } = circuit, { groupType, intergroupType } = floor;
    return celsius(Math.max(deriveUnderfloorIntergroupMaximum(floor), deriveUnderfloorIntergroupMaximum({ ...radiators, groupType, intergroupType })));
  }
  if (!circuit || circuit.groupType !== 1 || circuit.intergroupType !== 1 ||
      !Number.isFinite(circuit.nominalEmitterDropK) || circuit.nominalEmitterDropK <= 0) {
    throw new Error('Eq900 requires a type1 hydraulic group and positive nominal emitter drop.');
  }
  const control = circuit.temperatureControl;
  if (control?.kind === 'CONSTANT_RETURN') {
    temperature(control.designReturnC, 'Eq900 design return');
    return celsius(control.designReturnC + circuit.nominalEmitterDropK / 2);
  }
  if (control?.kind === 'CONSTANT_DEPARTURE' || control?.kind === 'OUTDOOR_MODULATED') {
    temperature(control.designDepartureC, 'Eq900 design departure');
    return celsius(control.designDepartureC - circuit.nominalEmitterDropK / 2);
  }
  throw new Error('Eq900 requires an explicit hydraulic temperature law.');
}

/** AMB-169. ✅ Table 95 and Eq855 allow zero. The physical circuit must still have a positive nominal flow. */
export function validResidualFlow(minimum: unknown, nominal: unknown): boolean {
  return typeof minimum === 'number' && Number.isFinite(minimum) && minimum >= 0 &&
    typeof nominal === 'number' && Number.isFinite(nominal) && nominal > 0 && minimum <= nominal;
}

/** ✅ §8.7.3.3.2.7 Eq862 and its line for id_circ = 3: Mod_circ of a pump of variable speed, before Mod_pertes. */
function variablePumpModulation({ pumpControl, nominalFlowM3PerHour }: UnderfloorHydraulicCircuit, on: boolean, effectiveFlowM3PerHour: number, homeFlows: readonly number[]): number {
  const constantPressure = pumpControl === 'VARIABLE_CONSTANT_PRESSURE', law = constantPressure ? 'Eq862' : 'id_circ=3 reduced-pressure law';
  const each = homeFlows.map(size => {
    const ratio = size * effectiveFlowM3PerHour / nominalFlowM3PerHour, modulation = (constantPressure ? ratio : .5 * ratio + .5 * ratio * ratio) ** (2 / 3);
    if (on) {
      // An operating hour has q_eff > 0, so both are finite and > 0; an overflow/underflow would misstate pump energy.
      const operands = { effectiveFlowM3PerHour, nominalFlowM3PerHour, size };
      derived(ratio, `${law} circulator flow ratio q_eff/q_nom`, operands, 'POSITIVE');
      derived(modulation, `${law} circulator modulation Mod_circ`, operands, 'POSITIVE');
    }
    return modulation;
  });
  return each.reduce((sum, modulation) => sum + modulation, 0) / each.length;
}

const ONE_HOME: readonly number[] = Object.freeze([1]);
/** AMB-208: the water of each home as a ratio to that of the mean home. Its temperature is the same in every home only when the flow follows the demand all the way. */
function requireHomeFlows(circuit: UnderfloorHydraulicCircuit, homeFlows: readonly number[]): void {
  if (!Array.isArray(homeFlows) || !homeFlows.length || !homeFlows.every(size => Number.isFinite(size) && size > 0) ||
      Math.abs(homeFlows.reduce((sum, size) => sum + size, 0) / homeFlows.length - 1) > 1e-9) {
    throw new Error('homeFlows needs one positive ratio for each home, with a mean of 1.');
  }
  if (circuit.flowControl !== 'VARIABLE' || circuit.residualFlowM3PerHour !== 0) {
    throw new Error('homeFlows needs a variable flow without a residual flow (Eq. 855). Otherwise the water of the homes differs in temperature.');
  }
}

/** @source ✅ Annexe III §§8.7–8.9, Eqs851/854–862/871/874–880; Table100. */
export function calculateUnderfloorHydraulicHour(circuit: UnderfloorHydraulicCircuit, hour: UnderfloorHydraulicHourInput, homeFlows = ONE_HOME) {
  if (homeFlows !== ONE_HOME) requireHomeFlows(circuit, homeFlows);
  if (!circuit?.groupId?.trim() || !circuit.groupCircuitId?.trim() || !circuit.intergroupId?.trim() ||
      !circuit.generationId?.trim() || new Set([circuit.groupCircuitId, circuit.intergroupId, circuit.generationId]).size !== 3 ||
      circuit.groupType !== 1 || circuit.intergroupType !== 1 || circuit.function !== 'HEATING' ||
      circuit.groupId !== hour?.groupId) {
    throw new Error('Underfloor circuit requires one owned type1 heating group and a type1 intergroup node.');
  }
  requireSharedHeatingPipes(circuit.intergroup);
  finite(hour.emitterWaterRequest, 'emitter water request');
  if (hour.emitterWaterRequest < 0) throw new Error('Underfloor water request cannot be negative.');
  temperature(hour.meanIndoorAirC, 'mean indoor air');
  temperature(hour.outdoorAirC, 'outdoor air');
  finite(hour.unheatedBufferFactor, 'unheated buffer factor');
  if (hour.unheatedBufferFactor < 0 || hour.unheatedBufferFactor > 1 || typeof hour.relaunch !== 'boolean') {
    throw new Error('Hydraulic buffer factor must be [0,1] and relaunch explicit.');
  }
  for (const [name, value] of Object.entries(circuit.feeder ?? {})) {
    finite(value, name);
    if (value < 0) throw new Error(`Hydraulic feeder ${name} cannot be negative.`);
  }
  if (!circuit.feeder || Object.keys(circuit.feeder).length !== 4) throw new Error('Actual group feeder geometry is required.');
  finite(circuit.nominalEmitterDropK, 'nominal emitter drop');
  finite(circuit.nominalFlowM3PerHour, 'nominal flow');
  finite(circuit.groupPumpPowerW, 'group pump power');
  if (circuit.nominalEmitterDropK <= 0 || circuit.nominalFlowM3PerHour <= 0 || circuit.groupPumpPowerW < 0) {
    throw new Error('Hydraulic nominal flow/drop must be positive and pump power nonnegative.');
  }
  if (circuit.flowControl === 'VARIABLE') {
    finite(circuit.residualFlowM3PerHour as number, 'residual flow');
    if (!validResidualFlow(circuit.residualFlowM3PerHour, circuit.nominalFlowM3PerHour)) {
      throw new Error('Variable flow requires a nonnegative residual flow no greater than nominal flow.');
    }
  } else if (circuit.residualFlowM3PerHour !== undefined) {
    throw new Error('Residual flow belongs only to variable-flow control.');
  }
  const on = hour.emitterWaterRequest > 0;
  let requiredFlow = 0; let effectiveFlow = 0; let emitterDrop = 0; let lossModulation = 0;
  if (on) {
    const request = hour.emitterWaterRequest;
    switch (circuit.flowControl) {
      case 'VARIABLE': {
        const designCapacity = derived(WATER_HEAT_CAPACITY_WH_PER_M3_K * circuit.nominalEmitterDropK,
          'Eq855 design capacity ρCp·Δθem_dim (Wh/m³)', { nominalEmitterDropK: circuit.nominalEmitterDropK }, 'POSITIVE');
        // ✅ Annexe III §8.7 Table 95 and Eqs 854–855. Positive demand determines the
        // running flow even with no minimum bypass. A positive residual can still govern
        // a light load when its much smaller required flow underflows.
        requiredFlow = derived(request / designCapacity, 'Eq855 required flow q_req (m³/h)',
          { emitterWaterRequest: request, designCapacity }, circuit.residualFlowM3PerHour === 0 ? 'POSITIVE' : 'FINITE');
        effectiveFlow = Math.max(requiredFlow, circuit.residualFlowM3PerHour as number);
        const effectiveCapacity = derived(WATER_HEAT_CAPACITY_WH_PER_M3_K * effectiveFlow,
          'Eq855 effective-flow capacity ρCp·q_eff (W/K)', { effectiveFlowM3PerHour: effectiveFlow }, 'POSITIVE');
        emitterDrop = derived(request / effectiveCapacity, 'Eq855 emitter drop Δθem (K)',
          { emitterWaterRequest: request, effectiveCapacity }, 'POSITIVE');
        lossModulation = 1;
        break;
      }
      case 'CONSTANT_INTERMITTENT': {
        requiredFlow = effectiveFlow = circuit.nominalFlowM3PerHour;
        emitterDrop = circuit.nominalEmitterDropK;
        const nominalCapacity = derived(WATER_HEAT_CAPACITY_WH_PER_M3_K * effectiveFlow * emitterDrop,
          'Eq856 nominal network capacity ρCp·q_nom·Δθem (W)',
          { nominalFlowM3PerHour: effectiveFlow, nominalEmitterDropK: emitterDrop }, 'POSITIVE');
        // A quotient overflowing to Infinity is a true value above 1, which MIN(1; ·) caps exactly;
        // a quotient underflowing to 0 would report zero modulation for a positive request.
        lossModulation = derived(Math.min(1, request / nominalCapacity), 'Eq856 loss modulation Mod_pertes',
          { emitterWaterRequest: request, nominalCapacity }, 'POSITIVE');
        break;
      }
      case 'CONSTANT_CONTINUOUS': {
        requiredFlow = effectiveFlow = circuit.nominalFlowM3PerHour;
        const nominalCapacity = derived(WATER_HEAT_CAPACITY_WH_PER_M3_K * effectiveFlow,
          'Eq857 nominal flow capacity ρCp·q_nom (W/K)', { nominalFlowM3PerHour: effectiveFlow }, 'POSITIVE');
        emitterDrop = derived(request / nominalCapacity, 'Eq857 emitter drop Δθem (K)',
          { emitterWaterRequest: request, nominalCapacity }, 'POSITIVE');
        lossModulation = 1;
        break;
      }
      default: throw new Error('Hydraulic flow-control branch must be explicit.');
    }
  } else if (!['VARIABLE', 'CONSTANT_INTERMITTENT', 'CONSTANT_CONTINUOUS'].includes(circuit.flowControl)) {
    throw new Error('Hydraulic flow-control branch must be explicit.');
  }
  let departure: number;
  const control = circuit.temperatureControl;
  if (control?.kind === 'CONSTANT_DEPARTURE') {
    temperature(control.designDepartureC, 'design departure');
    departure = on ? control.designDepartureC : hour.meanIndoorAirC;
  } else if (control?.kind === 'CONSTANT_RETURN') {
    temperature(control.designReturnC, 'design return');
    departure = on ? control.designReturnC + emitterDrop : hour.meanIndoorAirC;
  } else if (control?.kind === 'OUTDOOR_MODULATED') {
    temperature(control.designDepartureC, 'design departure');
    temperature(control.minimumDepartureC, 'minimum departure');
    temperature(control.baseOutdoorC, 'base outdoor');
    temperature(control.limitOutdoorC, 'limit outdoor');
    if (control.limitOutdoorC <= control.baseOutdoorC || control.minimumDepartureC > control.designDepartureC) {
      throw new Error('Outdoor law needs increasing outdoor limits and minimum ≤ design departure.');
    }
    if (!on) departure = hour.meanIndoorAirC;
    else if (hour.outdoorAirC >= control.limitOutdoorC) {
      departure = Math.max(hour.meanIndoorAirC + emitterDrop, control.minimumDepartureC);
    } else if (hour.outdoorAirC <= control.baseOutdoorC) departure = control.designDepartureC;
    else departure = Math.max(hour.meanIndoorAirC + emitterDrop, control.designDepartureC +
      (control.minimumDepartureC - control.designDepartureC) *
      (hour.outdoorAirC - control.baseOutdoorC) / (control.limitOutdoorC - control.baseOutdoorC));
  } else throw new Error('Hydraulic temperature-control branch must be explicit.');
  const returnC = on ? departure - emitterDrop : departure;
  let pumpModulation: number;
  switch (circuit.pumpControl) {
    case 'NO_PUMP':
      if (circuit.groupPumpPowerW !== 0) throw new Error('No-pump circuit requires actual zero pump power.');
      pumpModulation = 0; break;
    case 'CONSTANT_SPEED': pumpModulation = lossModulation; break;
    case 'VARIABLE_CONSTANT_PRESSURE':
    case 'VARIABLE_REDUCED_PRESSURE':
      if (circuit.flowControl !== 'VARIABLE') throw new Error('Variable pump requires variable hydraulic flow.');
      pumpModulation = lossModulation * variablePumpModulation(circuit, on, effectiveFlow, homeFlows); break;
    default: throw new Error('Hydraulic pump-control branch must be explicit.');
  }
  const meanWaterC = (departure + returnC) / 2;
  const bufferAirC = hour.unheatedBufferFactor * hour.outdoorAirC +
    (1 - hour.unheatedBufferFactor) * hour.meanIndoorAirC;
  const heatedPipeLoss = lossModulation * circuit.feeder.heatedLinearUWattsPerMK *
    circuit.feeder.heatedLengthM * Math.max(0, meanWaterC - hour.meanIndoorAirC);
  const unheatedPipeLoss = lossModulation * circuit.feeder.unheatedLinearUWattsPerMK *
    circuit.feeder.unheatedLengthM * Math.max(0, meanWaterC - bufferAirC);
  const pumpElectricity = pumpModulation * circuit.groupPumpPowerW; // printed Eq878: Paux × 1h.
  const homes = hour.beside?.zone.homes ?? 1;
  /** The circuits of all homes of the zone. */
  const ofZone: ZoneCircuitHour = { askedWh: homes * (hour.emitterWaterRequest + heatedPipeLoss + unheatedPipeLoss), lossModulation, flowM3PerHour: homes * effectiveFlow,
    nominalFlowM3PerHour: homes * circuit.nominalFlowM3PerHour, residualFlowM3PerHour: homes * (circuit.residualFlowM3PerHour ?? 0), departureC: departure, returnC };
  const { intergroup } = circuit;
  const behind = hour.beside !== undefined && intergroup.kind === 'SHARED_PIPES' ? { pipes: intergroup, beside: besideOnPipes(intergroup.homes, hour.beside) } : undefined;
  const ofBoth = behind?.beside === undefined ? undefined : pipesOfTwoZonesHour(behind.pipes, ofZone, behind.beside, hour.outdoorAirC);
  // Eq. 918: behind one circuit, or equal ones, the water of the shared pipes is as warm as that of the circuit.
  const sharedPipes = ofBoth ?? sharedHeatingPipesHour(intergroup, { lossModulation, effectiveFlowM3PerHour: effectiveFlow,
    nominalFlowM3PerHour: circuit.nominalFlowM3PerHour, meanWaterC: meanWaterC as Celsius, outdoorAirC: hour.outdoorAirC });
  const { insideLossWh, outsideLossWh, pumpWh } = sharedPipes ?? { insideLossWh: 0, outsideLossWh: 0, pumpWh: 0 };
  const generationFreshRequest = hour.emitterWaterRequest + heatedPipeLoss + unheatedPipeLoss + insideLossWh + outsideLossWh; // Eqs. 880 and 928
  const recovered = heatedPipeLoss + .6 * .5 * pumpElectricity + RECOVERED_OF_SHARED_PIPES * (ofBoth?.warmingWh ?? insideLossWh);
  for (const [name, value] of Object.entries({ departure, returnC, meanWaterC, heatedPipeLoss,
    unheatedPipeLoss, pumpElectricity, pumpWh, generationFreshRequest })) finite(value, name);
  return { groupId: circuit.groupId, groupCircuitId: circuit.groupCircuitId,
    intergroupId: circuit.intergroupId, generationId: circuit.generationId,
    relaunch: hour.relaunch, operating: on, requiredFlowM3PerHour: requiredFlow,
    effectiveFlowM3PerHour: effectiveFlow, emitterDropK: emitterDrop,
    // AMB-419: a restart can ask a small constant flow for water above 100 °C. The method has no limit in the pipes, so the year goes on.
    lossModulation, pumpModulation, departureC: departure as Celsius, returnC: returnC as Celsius,
    meanWaterC: meanWaterC as Celsius, bufferAirC: celsius(bufferAirC),
    emitterWaterRequest: hour.emitterWaterRequest, heatedPipeLoss: wattHours(heatedPipeLoss),
    unheatedPipeLoss: wattHours(unheatedPipeLoss), groupPumpElectricity: wattHours(pumpElectricity),
    /** Of the circuits in the homes and of the shared pipes (Eq. 2505). */
    distributionElectricity: wattHours(pumpElectricity + pumpWh), ...(sharedPipes === undefined ? {} : { sharedPipes: { insideLossWh, outsideLossWh, pumpWh } }),
    ...(hour.beside === undefined ? {} : { ofZone }),
    /** ✅ Eq879: 50% of group-pump electricity is ambient heat before recovery attribution. */
    pumpAmbientHeat: wattHours(.5 * pumpElectricity),
    /** ✅ §11.1.3.1 Eq2358: 60% of Eq879 ambient pump heat is recovered. */
    recoveredPumpHeat: wattHours(.6 * .5 * pumpElectricity),
    /** ✅ Eqs2356/2358/2360/2364–2365: routed 50/50, and injected at h+1. */
    recoveredForNextHour: {
      convective: wattHours(.5 * recovered),
      radiative: wattHours(.5 * recovered),
    },
    generationFreshRequest: wattHours(generationFreshRequest),
    /** ✅ Table 99, p. 592: at rest the water of a network of the generation is at 20 °C, whatever the rooms are at. */
    generationNetworkMeanC: ofBoth?.meanWaterC ?? (on ? meanWaterC as Celsius : WATER_AT_REST_C),
  };
}
