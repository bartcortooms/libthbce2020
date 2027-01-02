/**
 * REQ-083: one heating-only, non-ducted « PAC air extérieur / air recyclé »
 * (Sys_Thermo_Ch = 2, Id_FouGen_Mod = 1) serving one group through its indoor units.
 *
 * ✅ Annexe III §8.23.3.2 Tableau 145 « Generateur_Thermodynamique_Elec_NonReversible …
 * Id_FouGen_Mod = 1 … 2 : PAC air extérieur / air recyclé ». A reversible machine is
 * `Sys_Thermo_Rev = 2` and requires a cooled installation. The air/air and
 * air/water models share the part-load calculation of §8.23.3.7.4. Figure 118
 * gives the air/air matrix, pivot, coefficients and temperatures.
 */
import { inTimeLeft, timeLeftForRooms } from './one-machine-for-rooms-and-water.js';
import { type Celsius, type Watts, type WattHours, hours, wattHours, watts } from '../../utils/units.js';
import {
  type HeatingMatrixSpec, type IdleRatioInput, type CompressorControl, type MeasuredPerformanceStatus,
  type PerformanceCellProvenance, type ConventionalHeatingPerformance, type MeasuredHeatingCells, type SmallHeatPumpInFrost, matrixInFrost, prepareHeatingMatrix,
  prepareHeatingControl, validateOperatingLimits, calculateHeatingHourCore, pivotCell,
} from './heating-thermodynamic-matrix.js';

/**
 * @source 🔧 Engineering diagnostic label for the admitted outdoor-air/recycled-air heating family.
 * Unitless error text; it does not supply a product, a numeric performance or a regulatory identifier.
 */
const LABEL = 'Air/air heat pump';
const preparedBrand: unique symbol = Symbol('prepared-air-to-air-heat-pump');

/**
 * ✅ Annexe III §8.23.3.3.2 (A 27380–27497; J 31438–31554): « IdFluide_aval = 2: air ;
 * IdFluide_amont = 2: air ; Val_Util_Max = 3,5 »; Figure 118 outdoor air −15/−7/2/7/20 °C by
 * indoor air 5/10/15/20/25 °C; « La valeur 'pivot' à fournir systématiquement est la valeur
 * pour θamont = 7 ; θaval = 20 », at « (4,4) » (§8.23.3.3.2.2), zero-based (3,3). Default
 * pivot COP « 0,8 × Val_util_max » = 2,8 (Eq1238 relocated to (4,4)). Tableau 154 below
 * 100 kW: Cnnav_cop(5,20) = 1.3, (10,20) = 1.20, (15,20) = 1.10, (25,20) = 0.9;
 * Cnnam_cop(−7,7) = 0.50, (2,7) = 0.80, (20,7) = 1.25, (−15,−7) = 0.80 (chained from −7).
 * Tableau 155 « indépendants de la puissance thermique maximale »: Cnnav_Pabs(5,20) = 1.15,
 * (10,20) = 1.10, (15,20) = 1.05, (25,20) = 0.95; Cnnam_Pabs(−7,7) = 0.86, (2,7) = 0.95,
 * (20,7) = 1.13, (−15,−7) = 0.92. Eqs1241–1242 (A Eq1242 garbled; J Eqs1295–1296 clean) fill
 * the pivot column from Cnnav first and then every row from Cnnam: the equations govern,
 * not the swapped prose order (A 27455).
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.3.2, Figure118 / Tableau153 (A27380–27426): upstream
 * [-15,-7,2,7,20]°C, downstream[5,10,15,20,25]°C, pivot7/20°C at printed(4,4), zero-based(3,3).
 * Val_Util_Max=3.5; Eq1238 gives the derived source-default COP pivot0.8×3.5=2.8, dimensionless.
 * Tableau154 supplies below-100kW COP ratios; Tableau155 supplies separate dimensionless Pabs ratios.
 * Eqs1241–1242 (J1295–1296) retain the pivot-column pass then row pass, including -15°C chaining from -7°C.
 */
export const AIR_AIR_HEATING_MATRIX: HeatingMatrixSpec = Object.freeze({
  mode: 'HEATING', label: LABEL, figure: 'Figure 118', copTable: 'Table 154',
  upstreamC: Object.freeze([-15, -7, 2, 7, 20]), downstreamC: Object.freeze([5, 10, 15, 20, 25]),
  upstreamAxisKey: 'outdoorAirTemperaturesC', downstreamAxisKey: 'indoorAirTemperaturesC',
  pivotRow: 3, pivotColumn: 3, valUtilMax: 3.5, defaultPivotCop: 2.8, chained: Object.freeze({ column: 0, from: 1 }),
  // Tableau 153. The rows are 5 to 25 °C and the columns -15 to 20 °C, both from zero.
  selections: Object.freeze({ downstream: [[3], [2, 3], [2, 3, 4], [1, 2, 3, 4], [0, 1, 2, 3, 4]], upstream: [[3], [1, 3], [1, 2, 3], [1, 2, 3, 4], [0, 1, 2, 3, 4]] }),
  defaults: Object.freeze({
    copDownstream: Object.freeze([1.3, 1.20, 1.10, 1, .9]),
    copUpstream: Object.freeze([.50 * .80, .50, .80, 1, 1.25]),
    powerDownstream: Object.freeze([1.15, 1.10, 1.05, 1, .95]),
    powerUpstream: Object.freeze([.86 * .92, .86, .95, 1, 1.13]),
  }),
});

const FROST_MATRIX = matrixInFrost(AIR_AIR_HEATING_MATRIX);
/** The table of Figure 118, as printed or with our rule for small machines in frost. */
export const airAirHeatingMatrix = (frost?: SmallHeatPumpInFrost): HeatingMatrixSpec => frost === undefined ? AIR_AIR_HEATING_MATRIX : FROST_MATRIX;

/**
 * ✅ Tableau 216 « 4 : Systèmes à air | 2 » (A 29534, J 33666): Dfou0 is keyed on the
 * generator input Typo_emetteur_ch « 4 : très légère: systèmes à air » (A 27003).
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.2 (A27003): Typo_emetteur_ch/fr=4 for air systems, a dimensionless
 * integer category. §8.23.3.6.2 Tableau216 (A29534) assigns Dfou0=2 minutes to that category.
 * Declare this integer category separately from the duration.
 */
export const AIR_AIR_EMITTER_TYPOLOGY = 4;
/** AMB-278: a heating-only machine may also be entered with 3 « ventilo convecteurs », 6 minutes. Its indoor unit is a fan with a coil. */
const HEATING_ONLY_TYPOLOGIES: readonly unknown[] = [AIR_AIR_EMITTER_TYPOLOGY, 3];

/** §8.23.3.7.3 heating limits: Theta_min_am on outdoor air, Theta_max_av on printed θaval (AMB-059). */
export type AirToAirHeatingLimits =
  | { readonly selector: 'NONE' }
  | { readonly selector: 'EITHER' | 'BOTH'; readonly minimumOutdoorAirC: Celsius; readonly maximumIndoorAirC: Celsius };

interface AirToAirHeatPumpBase {
  readonly kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING';
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly service: 'HEATING';
  /**
   * ✅ Tableau 145: NON_REVERSIBLE_HEATING is Id_FouGen_Mod = 1 with Sys_Thermo_Ch = 2.
   * REVERSIBLE (Sys_Thermo_Rev = 2, A 27176) has no uncooled Th-C treatment and is refused.
   */
  readonly category: 'NON_REVERSIBLE_HEATING' | 'REVERSIBLE';
  /**
   * ✅ Sys_Thermo_Ch 2 « air extérieur / air recyclé »; 3 « PAC air extrait / air neuf »
   * (Figure 119, a ventilation-coupled unit) is refused.
   */
  readonly technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR' | 'EXTRACT_AIR_TO_SUPPLY_AIR';
  /**
   * ✅ §8.26.1: « Machines air / air — comprennent la puissance des ventilateurs des machines
   * non gainées »; Eq1442 « non gainés n'ont pas de consommations d'auxiliaires amont ».
   * Ducted units (Eq1443 P_vent_gainé) are refused.
   */
  readonly indoorUnits: 'NON_DUCTED' | 'DUCTED';
  readonly outdoorUnit: 'NON_DUCTED' | 'DUCTED';
  /** Rdim: identical machines; a multi-split is one machine with its indoor units. */
  readonly identicalMachines: number;
  readonly idleRatio: IdleRatioInput;
  /** Fonc_compr with Typo_emetteur_ch: 4 (air systems), or 3 (fan coils, AMB-278). */
  readonly compressor: CompressorControl;
  readonly limits: AirToAirHeatingLimits;
}
/** Statut_données_PC = 1 with all 25 Figure 118 cells certified or justified. */
export interface AirToAirHeatPumpMeasuredGenerator extends AirToAirHeatPumpBase {
  readonly outdoorAirTemperaturesC: readonly Celsius[];
  readonly indoorAirTemperaturesC: readonly Celsius[];
  /** Rows are indoor air (θaval), columns outdoor air (θamont). */
  readonly cop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly performanceStatus: readonly (readonly MeasuredPerformanceStatus[])[];
}
/** Statut_données_PC = 2: default or declared COP pivot with a real Pabs pivot at 7/20 °C. Or 1 with a part of the table (Tableau 153). */
export interface AirToAirHeatPumpConventionalGenerator extends AirToAirHeatPumpBase {
  readonly performance: ConventionalHeatingPerformance | MeasuredHeatingCells;
}
export type AirToAirHeatPumpGenerator = AirToAirHeatPumpMeasuredGenerator | AirToAirHeatPumpConventionalGenerator;

export interface PreparedAirToAirHeatPump {
  readonly [preparedBrand]: true;
  readonly declaration: AirToAirHeatPumpGenerator;
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly identicalMachines: number;
  readonly cop: readonly (readonly number[])[];
  readonly usefulCop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly cellProvenance: readonly (readonly PerformanceCellProvenance[])[];
  readonly inputPerformanceKind: 'FULL_MEASURED' | 'SOURCE_DEFAULT_COP' | 'DECLARED_COP' | 'MEASURED_CELLS';
  readonly compressor: CompressorControl;
  readonly limits: AirToAirHeatingLimits;
  /** ✅ §8.23.3.6.1 Waux,0 = Taux × Pabs(4,4) (7/20 °C). */
  readonly idlePowerPerMachine: Watts;
  readonly continuousMinimumLoadingRatio: number | null;
  readonly continuousCopRatioAtMinimum: number | null;
}

export interface AirToAirHeatPumpHourRequest {
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly endHour: number;
  /** Fresh fictitious-network demand plus the generator's own carry (Eq872). */
  readonly requestedEnergyIncludingCarry: WattHours;
  /** ✅ Eq1405 θamont(h) = θext(h). */
  readonly outdoorAirC: Celsius;
  /** ✅ Eqs1012/898: θaval(h) = area-weighted θi,moy of the served groups (one group here). */
  readonly meanIndoorAirC: Celsius;
  /** ✅ §8.17 Aut_ch: the generation heating authorisation of this hour. */
  readonly heatingAuthorized: boolean;
  /** AMB-300: the part of this hour in which the same machine makes hot water, which comes first. None if absent. */
  readonly hotWaterTime?: number;
}

/** Typed refusal naming the exact declaration path. */
export class AirToAirHeatPumpDeclarationError extends Error {
  constructor(readonly inputPath: string, readonly kind: 'MISSING_INPUT' | 'UNSUPPORTED_SCOPE' | 'INVALID_DECLARATION',
    message: string) {
    super(`${LABEL} ${inputPath}: ${message}`);
    this.name = 'AirToAirHeatPumpDeclarationError';
  }
}

const baseKeys = ['kind', 'generatorId', 'generationId', 'groupId', 'service', 'category', 'technology',
  'indoorUnits', 'outdoorUnit', 'identicalMachines', 'idleRatio', 'compressor', 'limits'] as const;
const measuredKeys = ['outdoorAirTemperaturesC', 'indoorAirTemperaturesC', 'cop', 'absorbedPowerW', 'performanceStatus'] as const;

/**
 * The closed key set of every nested declaration branch, selected by its own discriminant.
 * Every listed key is required; any other key is refused at its own path, so no operand of
 * another branch (a declared pivot beside SOURCE_DEFAULT_COP, a ratio beside a default idle
 * status, thresholds beside NONE limits, a continuous block on an on/off compressor) is
 * silently ignored.
 */
/**
 * @source 🔧 Engineering branch-specific closed input-key contract for the heating declaration. Unitless API labels.
 * Annexe III §8.23.3.1 supplies performance statuses; §§8.23.3.6.1–.3 supply idle/compressor/continuous alternatives;
 * §8.23.3.7.3 supplies limit selectors. Physical operands retain explicit W/°C/ratio units.
 * AMB-059 identifies the comparison operands for the operating limits.
 */
const BRANCH_KEYS = {
  performance: { SOURCE_DEFAULT_COP: ['kind', 'absorbedPowerPivotW', 'nominalHeatingPowerAt7W'],
    DECLARED_COP: ['kind', 'declaredCopPivot', 'absorbedPowerPivotW', 'nominalHeatingPowerAt7W'],
    MEASURED_CELLS: ['kind', ...measuredKeys, 'nominalHeatingPowerAt7W'] },
  idleRatio: { SOURCE_DEFAULT: ['status'], CERTIFIED: ['status', 'ratio'], JUSTIFIED: ['status', 'ratio'] },
  compressor: { ON_OFF: ['kind', 'emitterTypology'], VARIABLE: ['kind', 'emitterTypology', 'continuous'] },
  continuous: { SOURCE_DEFAULT: ['status'], CERTIFIED: ['status', 'minimumLoadingRatio', 'copRatioAtMinimum'],
    JUSTIFIED: ['status', 'minimumLoadingRatio', 'copRatioAtMinimum'] },
  limits: { NONE: ['selector'], EITHER: ['selector', 'minimumOutdoorAirC', 'maximumIndoorAirC'],
    BOTH: ['selector', 'minimumOutdoorAirC', 'maximumIndoorAirC'] },
} as const satisfies Record<string, Record<string, readonly string[]>>;

type Refusal = AirToAirHeatPumpDeclarationError;
const refuse = (path: string, kind: Refusal['kind'], message: string) => new AirToAirHeatPumpDeclarationError(path, kind, message);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** One nested branch: its discriminant, then every stray and every missing key at its own path. */
function branchIssues(path: string, value: unknown, discriminant: string,
  branches: Readonly<Record<string, readonly string[]>>): { stray: Refusal[]; other: Refusal[] } {
  if (!isRecord(value)) {
    return { stray: [], other: [value === undefined
      ? refuse(path, 'MISSING_INPUT', 'Supply this declaration explicitly; it has no conventional value.')
      : refuse(path, 'INVALID_DECLARATION', 'This declaration must be an object.')] };
  }
  const selected = value[discriminant];
  const allowed = typeof selected === 'string' && Object.hasOwn(branches, selected) ? branches[selected] : undefined;
  if (allowed === undefined) {
    return { stray: [], other: [refuse(`${path}.${discriminant}`, selected === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      `Declare ${discriminant} explicitly as one of ${Object.keys(branches).join(', ')}.`)] };
  }
  return {
    stray: Object.keys(value).filter(key => !allowed.includes(key)).map(key => refuse(`${path}.${key}`, 'INVALID_DECLARATION',
      `undeclared key for ${discriminant} ${String(selected)}; no operand of another branch is ignored.`)),
    other: allowed.filter(key => value[key] === undefined).map(key => refuse(`${path}.${key}`, 'MISSING_INPUT',
      `${discriminant} ${String(selected)} requires ${key}; it has no conventional value.`)),
  };
}

/**
 * Structural family admission, before any matrix arithmetic: every stray key at every level,
 * then the first scope refusal, then every missing required key. Nothing is defaulted.
 */
function structuralIssues(value: unknown): readonly Refusal[] {
  if (!isRecord(value)) return [refuse('', 'MISSING_INPUT', 'Supply the installed heat pump declaration.')];
  const product = value;
  if (product.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_HEATING') {
    return [refuse('.kind', 'UNSUPPORTED_SCOPE', 'Only « PAC air extérieur / air recyclé » (Sys_Thermo_Ch = 2) heating is admitted.')];
  }
  const conventional = 'performance' in product;
  const allowed = new Set<string>([...baseKeys, ...(conventional ? ['performance'] : measuredKeys)]);
  const stray: Refusal[] = Object.keys(product).filter(key => !allowed.has(key)).map(key => refuse(`.${key}`,
    'INVALID_DECLARATION', 'undeclared key; no extra product, emitter or cooling operand is ignored.'));
  const nested = [
    ...(conventional ? [branchIssues('.performance', product.performance, 'kind', BRANCH_KEYS.performance)] : []),
    branchIssues('.idleRatio', product.idleRatio, 'status', BRANCH_KEYS.idleRatio),
    branchIssues('.compressor', product.compressor, 'kind', BRANCH_KEYS.compressor),
    branchIssues('.limits', product.limits, 'selector', BRANCH_KEYS.limits),
  ];
  const compressor = product.compressor;
  if (isRecord(compressor) && compressor.kind === 'VARIABLE' && compressor.continuous !== undefined) {
    nested.push(branchIssues('.compressor.continuous', compressor.continuous, 'status', BRANCH_KEYS.continuous));
  }
  stray.push(...nested.flatMap(issues => issues.stray));
  if (stray.length > 0) return stray;
  if (product.service !== 'HEATING') return [refuse('.service', 'UNSUPPORTED_SCOPE', 'The admitted machine is heating-only.')];
  if (product.category !== 'NON_REVERSIBLE_HEATING') {
    return [refuse('.category', product.category === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
      'Only a non-reversible heating-only machine (Id_FouGen_Mod = 1) is admitted; a reversible air/air machine (Sys_Thermo_Rev = 2) is a cooled installation outside this slice.')];
  }
  if (product.technology !== 'OUTDOOR_AIR_TO_RECYCLED_AIR') {
    return [refuse('.technology', product.technology === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
      'Only outdoor air / recycled indoor air (Sys_Thermo_Ch = 2) is admitted; extract-air / supply-air units (Sys_Thermo_Ch = 3) are outside this slice.')];
  }
  for (const key of ['indoorUnits', 'outdoorUnit'] as const) {
    if (product[key] !== 'NON_DUCTED') {
      return [refuse(`.${key}`, product[key] === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
        'Only non-ducted units are admitted; ducted fan power (Eq1443) is not modelled.')];
    }
  }
  if (isRecord(compressor) && compressor.kind !== 'ON_OFF' && compressor.kind !== 'VARIABLE') {
    return [refuse('.compressor.kind', compressor.kind === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      'Declare Fonc_compr explicitly (ON_OFF = 2 or VARIABLE = 1); it has no conventional value.')];
  }
  if (isRecord(compressor) && !HEATING_ONLY_TYPOLOGIES.includes(compressor.emitterTypology)) {
    return [refuse('.compressor.emitterTypology', compressor.emitterTypology === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      'Typo_emetteur_ch must be 4 « systèmes à air » for the declared air emitter (Table 216 Dfou0 = 2 min), or 3 « ventilo convecteurs » (6 min) when the product is entered so.')];
  }
  if (product.identicalMachines !== undefined &&
      (!Number.isSafeInteger(product.identicalMachines) || (product.identicalMachines as number) < 1)) {
    return [refuse('.identicalMachines', 'INVALID_DECLARATION', 'Rdim must be a positive safe integer.')];
  }
  const missing: Refusal[] = [...baseKeys, ...(conventional ? [] : measuredKeys)].filter(key => product[key] === undefined)
    .map(key => refuse(`.${key}`, 'MISSING_INPUT', `Supply ${key} explicitly; it has no conventional value.`));
  for (const issue of nested.flatMap(issues => issues.other)) {
    if (!missing.some(top => top.inputPath === issue.inputPath)) missing.push(issue);
  }
  return missing;
}

/**
 * Pure family admission, before any simulation. Returns every refusal of the first failing
 * stage (all stray keys; else the first scope refusal; else all missing keys; else the
 * value-level preparation failure — finiteness, the 100 kW class, the measured grid,
 * §8.23.3.6.4 coherence — at the product path), each at its own path. Empty admits.
 */
export function assessAirToAirHeatPumpDeclaration(value: unknown): readonly AirToAirHeatPumpDeclarationError[] {
  const structural = structuralIssues(value);
  if (structural.length > 0) return structural;
  try {
    prepareAdmitted(value as AirToAirHeatPumpGenerator);
    return [];
  } catch (error) {
    return [refuse('', 'INVALID_DECLARATION', error instanceof Error ? error.message : String(error))];
  }
}

function finite(name: string, value: number | undefined, minimum: number, maximum = Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${LABEL} ${name} must be finite in [${minimum}, ${maximum}]; received ${value}.`);
  }
  return value;
}

/** Value-level preparation of a structurally admitted product; throws plain errors. */
function prepareAdmitted(product: AirToAirHeatPumpGenerator, frost?: SmallHeatPumpInFrost): PreparedAirToAirHeatPump {
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (typeof product[key] !== 'string' || !product[key].trim()) throw new Error(`${LABEL} requires nonempty ${key}.`);
  }
  const matrix = prepareHeatingMatrix(airAirHeatingMatrix(frost), product);
  const control = prepareHeatingControl(LABEL, product.idleRatio, product.compressor,
    pivotCell(AIR_AIR_HEATING_MATRIX, matrix.absorbedPowerW));
  const limits = product.limits;
  validateOperatingLimits(LABEL, limits, limits?.selector === 'EITHER' || limits?.selector === 'BOTH' ? [
    ['limits.minimumOutdoorAirC', limits.minimumOutdoorAirC], ['limits.maximumIndoorAirC', limits.maximumIndoorAirC]] : []);
  const freeze = <T>(rows: readonly (readonly T[])[]) => Object.freeze(rows.map(row => Object.freeze([...row])));
  return Object.freeze({
    [preparedBrand]: true as const, declaration: globalThis.structuredClone(product),
    generatorId: product.generatorId, generationId: product.generationId, groupId: product.groupId,
    identicalMachines: product.identicalMachines,
    cop: freeze(matrix.cop), usefulCop: freeze(matrix.usefulCop), absorbedPowerW: freeze(matrix.absorbedPowerW),
    cellProvenance: freeze(matrix.cellProvenance), inputPerformanceKind: matrix.inputPerformanceKind,
    compressor: globalThis.structuredClone(product.compressor), limits: Object.freeze({ ...limits }),
    ...control,
  });
}

/**
 * REQ-083: validate the admitted family and preprocess the Figure 118 matrices once. A
 * structural refusal is thrown typed; value failures stay plain errors here (defence in
 * depth; `assessAirToAirHeatPumpDeclaration` already surfaces them at the product path).
 */
export function prepareAirToAirHeatPump(product: AirToAirHeatPumpGenerator, frost?: SmallHeatPumpInFrost): PreparedAirToAirHeatPump {
  const refused = structuralIssues(product);
  if (refused.length > 0) throw refused[0];
  return prepareAdmitted(product, frost);
}

/**
 * REQ-083. ✅ Annexe III §8.23.3.7, Eqs1283–1336, one heating hour:
 * 1. Eq1405 θamont = θext; Eqs1012/898 θaval = θi,moy of the single served group.
 * 2. Bilinear Figure 118 COP/Pabs, §8.23.3.7.3 limits at (θamont, θaval).
 * 3. Eq1295 Q/Rdim; Eqs1298–1304 (ON_OFF) or 1305–1318 (VARIABLE) with Deq = 0,5 min
 *    and Dfou0 = 2 min (Typo_emetteur_ch = 4), or 6 min for 3.
 * 4. Eq1324 Waux0 at zero load or outside limits, booked only while §8.17 Aut_ch authorises
 *    the heating-only generator (A 30021 « qu'au cours de la saison de chauffage si le
 *    générateur est mono-service chauffage »).
 * 5. Eq1442: no upstream auxiliary for non-ducted air units; fans are inside Pabs (§8.26.1).
 */
export function calculateAirToAirHeatPumpHour(product: PreparedAirToAirHeatPump, request: AirToAirHeatPumpHourRequest) {
  if (!product || product[preparedBrand] !== true || !request) throw new Error(`${LABEL} hour requires a prepared product and request.`);
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (request[key] !== product[key]) throw new Error(`${LABEL} hour ${key} does not match product ownership.`);
  }
  if (!Number.isSafeInteger(request.endHour) || request.endHour < 1) throw new Error(`${LABEL} endHour must be a positive safe integer.`);
  const requested = finite('requestedEnergyIncludingCarry', request.requestedEnergyIncludingCarry, 0);
  const outdoor = finite('outdoorAirC', request.outdoorAirC, -50, 100);
  const indoor = finite('meanIndoorAirC', request.meanIndoorAirC, -50, 100);
  if (typeof request.heatingAuthorized !== 'boolean') throw new Error(`${LABEL} heatingAuthorized must be an explicit boolean.`);
  const limits = product.limits;
  const core = inTimeLeft(calculateHeatingHourCore({ spec: AIR_AIR_HEATING_MATRIX, usefulCop: product.usefulCop,
    absorbedPowerW: product.absorbedPowerW, control: product, compressor: product.compressor,
    limits: limits.selector === 'NONE' ? { selector: 'NONE', minimumUpstreamC: undefined, maximumDownstreamC: undefined }
      : { selector: limits.selector, minimumUpstreamC: limits.minimumOutdoorAirC, maximumDownstreamC: limits.maximumIndoorAirC },
    identicalMachines: product.identicalMachines, requestedEnergyIncludingCarry: requested,
    upstreamC: outdoor, downstreamC: indoor,
    // The whole hour, or what the hot water has left of it (Eqs. 1293 and 1325).
    availableFraction: timeLeftForRooms(request.hotWaterTime).heating, authorized: request.heatingAuthorized }));
  const rdim = product.identicalMachines;
  const oneHour = hours(1);
  // ✅ Eqs1295/1298/1329–1330 and generation Eq1028: a request-selected MIN
  // fulfills the original group demand without a quotient round-trip remainder.
  const suppliedEnergy = wattHours((requested === 0 || core.availablePower > 0) && core.suppliedPerMachine === requested / rdim / oneHour
    ? requested : core.suppliedPerMachine * rdim * oneHour);
  const compressorEnergy = wattHours(core.compressorPerMachine * rdim * oneHour);
  const cyclingEnergy = wattHours(core.cyclingPerMachine * rdim * oneHour);
  const auxiliaryEnergy = wattHours(core.auxiliaryPerMachine * rdim * oneHour);
  const consumedEnergy = wattHours((core.compressorPerMachine + core.cyclingPerMachine + core.auxiliaryPerMachine) *
    rdim * oneHour); // ✅ Eq1327.
  // ✅ Eq1332: signed upstream exchange, capped at zero in heating; exterior air, diagnostic only.
  const sourceExchangeEnergy = wattHours(Math.min(0, core.compressorPerMachine + core.cyclingPerMachine -
    core.suppliedPerMachine) * rdim * oneHour);
  for (const value of [suppliedEnergy, consumedEnergy, auxiliaryEnergy, sourceExchangeEnergy]) {
    if (!Number.isFinite(value)) throw new Error(`${LABEL} hourly energy result is non-finite.`);
  }
  return Object.freeze({
    generatorId: product.generatorId, generationId: product.generationId, groupId: product.groupId,
    service: 'HEATING' as const, endHour: request.endHour, heatingAuthorized: request.heatingAuthorized,
    requestedEnergy: wattHours(requested), suppliedEnergy,
    remainingEnergy: wattHours(requested - suppliedEnergy), // ✅ Eq1330.
    consumedEnergy, compressorEnergy, cyclingEnergy, auxiliaryEnergy, sourceExchangeEnergy,
    idleOnly: request.heatingAuthorized && core.suppliedPerMachine === 0,
    upstreamAirC: outdoor as Celsius, downstreamAirC: indoor as Celsius,
    fullLoadCop: core.fullLoadCop, fullLoadAbsorbedPower: watts(core.fullLoadAbsorbedPower),
    fullLoadSuppliedPower: core.fullLoadSuppliedPower, availablePower: core.availablePower,
    outsideLimits: core.outsideLimits, loadingRatio: core.loadingRatio,
    compressorRuntimeFraction: core.compressorRuntimeFraction,
    effectiveCop: suppliedEnergy > 0 ? suppliedEnergy / consumedEnergy : null,
    // ✅ §8.18.3.4-style occupied cell: heating post (1) on electricity (50); no upstream auxiliary (Eq1442).
    electricity: Object.freeze({ endUse: 'HEATING' as const, sourceUse: 1 as const,
      carrier: 'ELECTRICITY' as const, sourceCarrier: 50 as const, energy: consumedEnergy }),
  });
}
