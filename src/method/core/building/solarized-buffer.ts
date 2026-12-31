/**
 * REQ-101: Annexe III §§5.3–5.4, Eqs96–108/115–129.
 * AMB-072/073 retain elected controller and weighted-temperature corrections.
 * Actual runtime preparation owns complete physical interfaces separately.
 */
import type { Window } from './types.js';
import { joulesPerKelvin, wattsPerKelvin, watts, hours, hoursToSeconds, type JoulesPerKelvin, type WattsPerKelvin, type Watts } from '../../utils/units.js';

/** ✅ Annexe III Table19: source buffer capacity, air heat capacity, optics and wind/stack coefficients. */
const SOURCE_BUFFER = Object.freeze({ capacityKjPerM2K: 200, kJToWh: 1 / 3.6, airWhPerM3K: .34, solarRecovery: .8, solarFilter: .9, lightFilter: .9, windCoefficient: .001, stackCoefficient: .0035 });

export type SolarizedBufferMode = 'TH_B' | 'TH_C' | 'TH_D';
export interface SolarizedBufferPlane {
  readonly id: string;
  readonly areaM2: number;
  readonly uValueWPerM2K: number;
  readonly inclinationDegrees: number;
  readonly azimuthDegrees: number;
  readonly solarUnprotected: number;
  readonly solarProtected: number;
  readonly lightUnprotected: number;
  readonly lightProtected: number;
  readonly maximumOpeningRatio: number;
  /** Same actual environment geometry as ordinary bays; masks are not fitted scalars. */
  readonly environment: {
    readonly revealNearMask: NonNullable<Window['revealNearMask']>;
    readonly bareLight: NonNullable<Window['bareLight']>;
    readonly baySolar: NonNullable<Window['baySolar']>;
  };
}
export interface SolarizedBufferControllerStart {
  readonly origin: string;
  /** Caller-owned prior operative endpoints; Table19 supplies air19, not these values. */
  readonly previousGroupOperativeC: Readonly<Record<string, number>>;
  readonly previousReferenceC: number;
  readonly previousProtectionRatio: number;
  readonly previousRequestedOpeningRatio: number;
}
export interface SolarizedBufferDeclaration {
  readonly id: string;
  /** 0 when the space has no floor of its own. It then stores no heat (AMB-605). */
  readonly floorAreaM2: number;
  readonly floorUValueWPerM2K: number;
  readonly planes: readonly SolarizedBufferPlane[];
  readonly linkedGroupIds: readonly string[];
  readonly interfaceIds: readonly string[];
  readonly protection: { readonly location: 'NONE' | 'INTERIOR' | 'EXTERIOR'; readonly windLimitMetersPerSecond: number };
  readonly stackHeightM: number;
  readonly baseAirflow: { readonly kind: 'SOURCE_1_M3_PER_H_M2' } | { readonly kind: 'DECLARED'; readonly cubicMetersPerHour: number };
  /** Not used: all walls stay open at night as far as they were, as Eq. 105 prints it (AMB-072). */
  readonly nightEligibleOpeningFraction: number;
  readonly startupByMode: Readonly<Record<SolarizedBufferMode, SolarizedBufferControllerStart>>;
}
export interface SolarizedBufferCoupling {
  readonly groupId: string;
  /** Original Eq106/107 conductance, without buffer reduction, prepared once. */
  readonly wattsPerKelvin: number;
}
/** @internal A space that also touches groups of other studies (AMB-371). The declaration of a study has only its own surfaces around the space. */
export interface SolarizedBufferBesideOthers extends SolarizedBufferDeclaration {
  /** What the surfaces of the other groups conduct, in the same proportion as the space. */
  readonly beside?: readonly SolarizedBufferCoupling[];
}
export interface SolarizedBufferState {
  readonly bufferId: string;
  readonly mode: SolarizedBufferMode;
  readonly endHour: number;
  readonly airTemperatureC: number;
  readonly referenceTemperatureC: number;
  readonly protectionRatio: number;
  readonly requestedOpeningRatio: number;
  /** How far the walls really were open in the last hour in which people were awake. It stays through the night (AMB-072). */
  readonly keptOpeningRatio: number;
  /** Whether every group was empty in the hour before. */
  readonly wasEmpty: boolean;
  readonly origin: string;
}
export interface SolarizedBufferGroupHour {
  readonly groupId: string;
  readonly previousEndHour: number;
  readonly previousAirTemperatureC: number;
  readonly previousOperativeTemperatureC: number;
  readonly occupied: boolean;
  readonly residentialOrAccommodation: boolean;
  readonly heatingAuthorized: boolean;
  readonly coolingAuthorized: boolean;
}
export interface SolarizedBufferPlaneHour {
  readonly planeId: string;
  readonly directWattsPerM2: number;
  readonly diffuseWattsPerM2: number;
  readonly reflectedWattsPerM2: number;
  readonly illuminanceLux: number;
}
export interface SolarizedBufferHourInput {
  readonly endHour: number;
  /** Legal time at the start of the hour, 0 to 23. */
  readonly legalHour: number;
  readonly exteriorTemperatureC: number;
  readonly localWindMetersPerSecond: number;
  readonly groups: readonly SolarizedBufferGroupHour[];
  readonly planes: readonly SolarizedBufferPlaneHour[];
  readonly previous: SolarizedBufferState;
}
export interface SolarizedBufferHourResult {
  readonly bufferId: string;
  readonly endHour: number;
  readonly season: 'HEATING' | 'MID' | 'COOLING' | 'MIXED';
  readonly equivalentGroupAirC: number;
  readonly referenceTemperatureC: number;
  readonly sleeping: boolean;
  readonly openingAuthorized: boolean;
  readonly effectiveOpeningRatio: number;
  readonly solarGainWatts: Watts;
  /** Actual Eq121 opening flow, excluding the separately declared base flow. */
  readonly openingAirflowCubicMetersPerHour: number;
  readonly airflowCubicMetersPerHour: number;
  readonly conductanceWattsPerKelvin: WattsPerKelvin;
  readonly thermalFactor: number;
  readonly solarFactor: number;
  readonly lightFactor: number;
  readonly next: SolarizedBufferState;
}
export class SolarizedBufferInputError extends Error {
  constructor(message: string) { super(message); this.name = 'SolarizedBufferInputError'; }
}
export class SolarizedBufferUndefinedMethodError extends Error {
  constructor(message: string) { super(message); this.name = 'SolarizedBufferUndefinedMethodError'; }
}
/** Capture before dependent reads; no getter or nonfinite transport operand executes. */
export function captureSolarizedBufferData<T>(input: T, path: string): T {
  const ancestors = new Set<object>();
  const inspect = (value: unknown, name: string): void => {
    if (value === null || typeof value !== 'object') {
      if (!['string', 'number', 'boolean'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value))) {
        throw new SolarizedBufferInputError(`${name} requires finite JSON own data.`);
      }
      return;
    }
    if (ancestors.has(value) || (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value)))) {
      throw new SolarizedBufferInputError(`${name} requires acyclic plain own data.`);
    }
    ancestors.add(value);
    for (const key of Reflect.ownKeys(value)) {
      if (Array.isArray(value) && key === 'length') continue;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (typeof key !== 'string' || !descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) {
        throw new SolarizedBufferInputError(`${name} contains an accessor, symbolic or hidden operand.`);
      }
      inspect(descriptor.value, `${name}.${key}`);
    }
    ancestors.delete(value);
  };
  inspect(input, path);
  const result = globalThis.structuredClone<T>(input);
  const freeze = (value: unknown): void => { if (value !== null && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } };
  freeze(result); return result;
}
function fail(condition: boolean, message: string): asserts condition { if (!condition) throw new SolarizedBufferInputError(message); }
function nonnegative(value: number, name: string): void { fail(Number.isFinite(value) && value >= 0, `${name} requires a finite nonnegative value.`); }
function fraction(value: number, name: string): void { fail(Number.isFinite(value) && value >= 0 && value <= 1, `${name} requires a ratio in [0,1].`); }
function temperature(value: number, name: string): void { fail(Number.isFinite(value) && value >= -50 && value <= 100, `${name} requires a temperature in [-50,100]°C.`); }
/** Annexe III Eqs. 122–125 set no upper limit to the temperature of the space, and shut glass in full sun can pass 100 °C. */
function spaceTemperature(value: number, name: string): void { fail(Number.isFinite(value) && value >= -50, `${name} requires a finite temperature of at least -50°C.`); }
function identity(value: string, name: string): void { fail(typeof value === 'string' && value.trim().length > 0, `${name} requires explicit identity.`); }
function sameIds(actual: readonly string[], expected: readonly string[], name: string): void {
  fail(actual.length === expected.length && new Set(actual).size === actual.length && actual.every(id => expected.includes(id)), `${name} requires every actual owner exactly once.`);
}
export interface PreparedSolarizedBuffer {
  readonly declaration: SolarizedBufferDeclaration;
  readonly couplings: readonly SolarizedBufferCoupling[];
  readonly originalInteriorWattsPerKelvin: WattsPerKelvin;
  readonly exteriorWattsPerKelvin: WattsPerKelvin;
  readonly capacityWhPerKelvin: number;
  readonly capacityJoulesPerKelvin: JoulesPerKelvin;
  readonly exteriorAreaM2: number;
  readonly baseAirflowCubicMetersPerHour: number;
}
const preparedIdentities = new WeakSet<object>();
export function prepareSolarizedBuffer(raw: SolarizedBufferDeclaration, rawCouplings: readonly SolarizedBufferCoupling[]): PreparedSolarizedBuffer {
  const declaration = captureSolarizedBufferData(raw, 'solarizedBuffer');
  const couplings = captureSolarizedBufferData(rawCouplings, 'solarizedBuffer.couplings');
  fail(declaration !== null && typeof declaration === 'object', 'Solarized buffer requires an own-data declaration.');
  fail(Array.isArray(declaration.planes) && Array.isArray(declaration.linkedGroupIds) && Array.isArray(declaration.interfaceIds) && Array.isArray(couplings), 'Buffer planes, linked groups, interfaces and couplings must be explicit arrays.');
  fail(declaration.protection !== null && typeof declaration.protection === 'object' && declaration.baseAirflow !== null && typeof declaration.baseAirflow === 'object' && declaration.startupByMode !== null && typeof declaration.startupByMode === 'object', 'Buffer protection, base flow and mode startup must be explicit records.');
  identity(declaration.id, 'buffer.id');
  nonnegative(declaration.floorAreaM2, 'buffer.floorArea');
  nonnegative(declaration.floorUValueWPerM2K, 'buffer.floorU'); nonnegative(declaration.stackHeightM, 'buffer.stackHeight');
  fail(declaration.planes.length > 0 && declaration.linkedGroupIds.length > 0 && declaration.interfaceIds.length > 0, 'Buffer requires exterior planes, actual linked groups and interfaces.');
  for (const ids of [declaration.linkedGroupIds, declaration.interfaceIds, declaration.planes.map(p => p.id)]) {
    fail(new Set(ids).size === ids.length, 'Buffer owner IDs must be unique.'); ids.forEach(id => identity(id, 'buffer owner'));
  }
  sameIds(couplings.map(c => c.groupId), declaration.linkedGroupIds, 'Original coupling');
  let interior = 0; let exterior = declaration.floorAreaM2 * declaration.floorUValueWPerM2K; let area = 0;
  for (const coupling of couplings) { nonnegative(coupling.wattsPerKelvin, 'group coupling'); interior += coupling.wattsPerKelvin; }
  for (const plane of declaration.planes) {
    fail(plane !== null && typeof plane === 'object' && plane.environment !== null && typeof plane.environment === 'object', 'Each exterior plane requires explicit environment geometry.');
    nonnegative(plane.areaM2, 'plane.area'); nonnegative(plane.uValueWPerM2K, 'plane.U');
    fail(plane.inclinationDegrees >= 0 && plane.inclinationDegrees <= 180 && Number.isFinite(plane.inclinationDegrees), 'Plane inclination requires [0,180] degrees.');
    fail(Number.isFinite(plane.azimuthDegrees), 'Plane azimuth must be explicit finite degrees.');
    for (const key of ['solarUnprotected', 'solarProtected', 'lightUnprotected', 'lightProtected', 'maximumOpeningRatio'] as const) fraction(plane[key], `plane.${key}`);
    exterior += plane.areaM2 * plane.uValueWPerM2K; area += plane.areaM2;
  }
  fail(Number.isFinite(interior) && interior > 0 && Number.isFinite(exterior) && Number.isFinite(area) && area > 0, 'Buffer total original coupling and exterior area must be finite positive.');
  fail(['NONE', 'INTERIOR', 'EXTERIOR'].includes(declaration.protection.location), 'Buffer protection location must be explicit.');
  nonnegative(declaration.protection.windLimitMetersPerSecond, 'protection.windLimit'); fraction(declaration.nightEligibleOpeningFraction, 'nightEligibleOpeningFraction');
  let baseAirflow: number;
  if (declaration.baseAirflow.kind === 'SOURCE_1_M3_PER_H_M2') baseAirflow = declaration.floorAreaM2; // ✅ §5.4.3.3.1.4 explicit source election.
  else { fail(declaration.baseAirflow.kind === 'DECLARED', 'Buffer base-flow election is required.'); nonnegative(declaration.baseAirflow.cubicMetersPerHour, 'baseAirflow'); baseAirflow = declaration.baseAirflow.cubicMetersPerHour; }
  for (const mode of ['TH_B', 'TH_C', 'TH_D'] as const) {
    const start = declaration.startupByMode[mode]; fail(start !== null && typeof start === 'object', `${mode} controller startup must be explicit.`); identity(start.origin, `${mode}.origin`); temperature(start.previousReferenceC, `${mode}.previousReference`);
    fail(start.previousGroupOperativeC !== null && typeof start.previousGroupOperativeC === 'object', `${mode} requires every linked prior operative endpoint.`);
    sameIds(Object.keys(start.previousGroupOperativeC), declaration.linkedGroupIds, `${mode} operative startup`);
    Object.values(start.previousGroupOperativeC).forEach(value => temperature(value, `${mode}.previousOperative`));
    fraction(start.previousProtectionRatio, `${mode}.previousProtection`); fraction(start.previousRequestedOpeningRatio, `${mode}.previousRequestedOpening`);
  }
  // ✅ Table19/Eq116: 200kJ/(m²K), converted once to Wh/K.
  const capacity = SOURCE_BUFFER.capacityKjPerM2K * declaration.floorAreaM2 * SOURCE_BUFFER.kJToWh;
  const capacityJ = capacity * 3600;
  fail(Number.isFinite(capacity) && Number.isFinite(capacityJ) && Number.isFinite(baseAirflow), 'Buffer derived capacity in Wh/K and J/K and flow must be finite.');
  const result = Object.freeze({ declaration, couplings, originalInteriorWattsPerKelvin: wattsPerKelvin(interior), exteriorWattsPerKelvin: wattsPerKelvin(exterior),
    capacityWhPerKelvin: capacity, capacityJoulesPerKelvin: joulesPerKelvin(capacityJ), exteriorAreaM2: area, baseAirflowCubicMetersPerHour: baseAirflow });
  preparedIdentities.add(result); return result;
}
export function sourceSolarizedBufferStart(prepared: PreparedSolarizedBuffer, mode: SolarizedBufferMode): SolarizedBufferState {
  fail(preparedIdentities.has(prepared), 'Buffer preparation must be genuine.');
  const start = prepared.declaration.startupByMode[mode];
  return Object.freeze({ bufferId: prepared.declaration.id, mode, endHour: 0, airTemperatureC: 10,
    referenceTemperatureC: start.previousReferenceC, protectionRatio: start.previousProtectionRatio,
    requestedOpeningRatio: start.previousRequestedOpeningRatio, keptOpeningRatio: start.previousRequestedOpeningRatio, wasEmpty: false, origin: start.origin });
}
/** Eq. 104 and Figure 17 by day. The limits are those at which the walls are shut, begin to shut, begin to open and are open (Table 18). */
function wantedOpening(reference: number, { referenceTemperatureC: before, requestedOpeningRatio: wanted, wasEmpty }: SolarizedBufferState, [shut, shuts, opens, open]: readonly [number, number, number, number]): number {
  if (reference <= shut) return 0;
  if (reference >= open) return 1;
  if (before <= reference) return reference <= opens ? wanted : Math.max(reference - opens, wanted);
  if (reference < shuts) return Math.min(reference - shut, wanted);
  return wasEmpty ? 0.5 : wanted; // AMB-072: the printed 0.5 belongs to an hour after an absence.
}

export function calculateSolarizedBufferHour(prepared: PreparedSolarizedBuffer, raw: SolarizedBufferHourInput): SolarizedBufferHourResult {
  fail(preparedIdentities.has(prepared), 'Buffer preparation must be genuine.');
  const input = captureSolarizedBufferData(raw, 'solarizedBuffer.hour');
  fail(input !== null && typeof input === 'object' && Array.isArray(input.groups) && Array.isArray(input.planes) && input.previous !== null && typeof input.previous === 'object', 'Buffer hour requires explicit groups, planes and predecessor.');
  const d = prepared.declaration; const previous = input.previous;
  fail(Number.isSafeInteger(input.endHour) && input.endHour >= 1 && input.endHour <= 8760 && previous.endHour === input.endHour - 1 && previous.bufferId === d.id,
    'Buffer hour must immediately follow its own predecessor.');
  fail(['TH_B', 'TH_C', 'TH_D'].includes(previous.mode), 'Buffer mode must be explicit.'); identity(previous.origin, 'buffer.state.origin');
  spaceTemperature(previous.airTemperatureC, 'previous.bufferAir'); spaceTemperature(previous.referenceTemperatureC, 'previous.reference');
  fraction(previous.protectionRatio, 'previous.protection'); fraction(previous.requestedOpeningRatio, 'previous.requested'); fraction(previous.keptOpeningRatio, 'previous.kept');
  if (previous.endHour === 0) {
    const start = d.startupByMode[previous.mode];
    fail(previous.airTemperatureC === 10 && previous.referenceTemperatureC === start.previousReferenceC &&
      previous.protectionRatio === start.previousProtectionRatio && previous.requestedOpeningRatio === start.previousRequestedOpeningRatio && previous.origin === start.origin,
      'Buffer hour-zero predecessor must match source air10 and the selected mode controller seed/origin.');
  }
  fail(Number.isFinite(input.legalHour) && input.legalHour >= 0 && input.legalHour < 24, 'Buffer requires actual legal hour in [0,24).');
  temperature(input.exteriorTemperatureC, 'exteriorTemperature'); nonnegative(input.localWindMetersPerSecond, 'localWind');
  sameIds(input.groups.map(g => g.groupId), d.linkedGroupIds, 'Hourly groups'); sameIds(input.planes.map(p => p.planeId), d.planes.map(p => p.id), 'Hourly planes');
  let weightedAir = 0; let reference = previous.airTemperatureC; let heating = false; let cooling = false;
  for (const group of input.groups) {
    fail(group.previousEndHour === previous.endHour, 'Every group predecessor must belong to the same previous hour.');
    temperature(group.previousAirTemperatureC, 'previous.groupAir'); temperature(group.previousOperativeTemperatureC, 'previous.groupOperative');
    if (previous.endHour === 0) fail(group.previousOperativeTemperatureC === d.startupByMode[previous.mode].previousGroupOperativeC[group.groupId], 'Initial operative endpoint must match its own mode/group declared history.');
    for (const flag of [group.occupied, group.residentialOrAccommodation, group.heatingAuthorized, group.coolingAuthorized]) fail(typeof flag === 'boolean', 'Group indicators must be explicit booleans.');
    const coupling = prepared.couplings.find(c => c.groupId === group.groupId)!;
    // ✅ Table19 initial prior air19°C; this does not initialize actual RC nodes.
    weightedAir += coupling.wattsPerKelvin * (previous.endHour === 0 ? 19 : group.previousAirTemperatureC);
    reference = Math.max(reference, Number(group.occupied) * group.previousOperativeTemperatureC); // ✅ Eq98 preserves zero unoccupied operands.
    heating ||= group.heatingAuthorized; cooling ||= group.coolingAuthorized;
  }
  const equivalent = weightedAir / prepared.originalInteriorWattsPerKelvin; // AMB-073 explicit corrected Eq108.
  const season = heating ? cooling ? 'MIXED' : 'HEATING' : cooling ? 'COOLING' : 'MID';
  const protectionLow = season === 'HEATING' ? 28 : season === 'COOLING' ? 24 : 26;
  let daylight = 0;
  for (const plane of input.planes) { nonnegative(plane.illuminanceLux, 'plane.illuminance'); daylight += plane.illuminanceLux; }
  let protection = 0;
  if (d.protection.location !== 'NONE' && daylight > 0 && (d.protection.location === 'INTERIOR' || input.localWindMetersPerSecond <= d.protection.windLimitMetersPerSecond)) {
    protection = reference <= protectionLow ? 0 : reference >= protectionLow + 2 ? 1 : previous.protectionRatio;
  }
  const open1 = season === 'HEATING' ? 29 : season === 'COOLING' ? 25 : 27;
  const open2 = open1 + 1; const close1 = open1 - 2; const close2 = open1 - 3;
  const sleeping = input.groups.every(g => g.residentialOrAccommodation) && (input.legalHour >= 22 || input.legalHour < 7); // AMB-072: from 22 to 7 h, as p. 115 says.
  const requested = sleeping ? previous.requestedOpeningRatio : wantedOpening(reference, previous, [close2, close1, open1, open2]);
  const minimumExterior = season === 'HEATING' ? 12 : season === 'COOLING' ? 8 : 10;
  const authorized = input.exteriorTemperatureC >= minimumExterior && input.exteriorTemperatureC <= reference - (-6); // ✅ Eq102/Table17 printed -6.
  const effective = sleeping ? previous.keptOpeningRatio : Number(authorized) * requested; // Eq. 105 with the last state of p. 117 (AMB-072).
  let solar = 0; let solarArea = 0; let lightArea = 0; let openingArea = 0;
  for (const plane of d.planes) {
    const radiation = input.planes.find(p => p.planeId === plane.id)!;
    for (const power of [radiation.directWattsPerM2, radiation.diffuseWattsPerM2, radiation.reflectedWattsPerM2]) nonnegative(power, 'plane radiation');
    const sw = protection * plane.solarProtected + (1 - protection) * plane.solarUnprotected;
    const tl = protection * plane.lightProtected + (1 - protection) * plane.lightUnprotected;
    solar += SOURCE_BUFFER.solarRecovery * sw * plane.areaM2 * (radiation.directWattsPerM2 + radiation.diffuseWattsPerM2 + radiation.reflectedWattsPerM2);
    solarArea += sw * plane.areaM2; lightArea += tl * plane.areaM2; openingArea += plane.maximumOpeningRatio * plane.areaM2;
  }
  const openingFlow = 1800 * effective * openingArea * Math.sqrt(SOURCE_BUFFER.windCoefficient * input.localWindMetersPerSecond ** 2 + SOURCE_BUFFER.stackCoefficient * d.stackHeightM * Math.abs(input.exteriorTemperatureC - previous.airTemperatureC));
  const flow = prepared.baseAirflowCubicMetersPerHour + openingFlow;
  const exteriorH = prepared.exteriorWattsPerKelvin + SOURCE_BUFFER.airWhPerM3K * flow;
  const conductance = exteriorH + prepared.originalInteriorWattsPerKelvin;
  const equilibrium = (solar + exteriorH * input.exteriorTemperatureC + prepared.originalInteriorWattsPerKelvin * equivalent) / conductance;
  // AMB-605: without a floor the capacity is 0 and the last factor of Eq. 125 is its limit, exp(-∞) = 0. The space then has the temperature of the balance of this hour.
  const nextAir = equilibrium - (equilibrium - previous.airTemperatureC) * Math.exp(-wattsPerKelvin(conductance) * hoursToSeconds(hours(1)) / prepared.capacityJoulesPerKelvin); // ✅ Eq125 Wh/K, exactly1h.
  if (equivalent === input.exteriorTemperatureC) throw new SolarizedBufferUndefinedMethodError(`Eq126 undefined at buffer '${d.id}', hour ${input.endHour}: equivalent=${equivalent}°C, exterior=${input.exteriorTemperatureC}°C, buffer=${nextAir}°C.`);
  const thermalFactor = Math.max(-15, Math.min(1, (equivalent - nextAir) / (equivalent - input.exteriorTemperatureC)));
  const solarFactor = SOURCE_BUFFER.solarFilter * solarArea / prepared.exteriorAreaM2; const lightFactor = SOURCE_BUFFER.lightFilter * lightArea / prepared.exteriorAreaM2;
  for (const value of [reference, equivalent, solar, openingFlow, flow, conductance, equilibrium, nextAir, thermalFactor, solarFactor, lightFactor]) fail(Number.isFinite(value), 'Buffer source calculation overflowed a finite operand.');
  spaceTemperature(nextAir, 'calculated bufferAir'); spaceTemperature(reference, 'calculated reference');
  const next = Object.freeze({ ...previous, endHour: input.endHour, airTemperatureC: nextAir, referenceTemperatureC: reference,
    protectionRatio: protection, requestedOpeningRatio: requested, keptOpeningRatio: effective, wasEmpty: !input.groups.some(group => group.occupied) });
  return Object.freeze({ bufferId: d.id, endHour: input.endHour, season, equivalentGroupAirC: equivalent, referenceTemperatureC: reference,
    sleeping, openingAuthorized: authorized, effectiveOpeningRatio: effective, solarGainWatts: watts(solar),
    openingAirflowCubicMetersPerHour: openingFlow, airflowCubicMetersPerHour: flow, conductanceWattsPerKelvin: wattsPerKelvin(conductance), thermalFactor, solarFactor, lightFactor, next });
}
