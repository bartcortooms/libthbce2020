/**
 * REQ-088: the cooling hour of a non-ducted outdoor-air / recycled-air machine, mono-service
 * cooling (« refroidisseur air extérieur / air recyclé », Id_FouGen_Mod = 2, Sys_Thermo_Fr = 2)
 * or reversible (Sys_Thermo_Rev = 2, which assigns Sys_Thermo_Ch = 2 and Sys_Thermo_Fr = 2),
 * serving one group through its indoor units.
 *
 * ✅ Annexe III §8.23.3.2 Tables 145–146. Section 8.23.3.5.2 defines the
 * cooling matrix. Section 8.23.3.7 uses EER_LR in place of COP_LR for cooling
 * (A 29899, A 29966). Reversible units use Figure 118 for heating (REQ-083).
 */
import { inTimeLeft, timeLeftForRooms } from './one-machine-for-rooms-and-water.js';
import { type Celsius, type Watts, type WattHours, hours, wattHours, watts } from '../../utils/units.js';
import {
  type CoolingMatrixSpec, type CoolingIdleRatioInput, type IdleRatioInput, type CompressorControl, type MeasuredPerformanceStatus,
  type PerformanceCellProvenance, type ConventionalCoolingPerformance, type ConventionalHeatingPerformance,
  type MeasuredCoolingCells, type MeasuredHeatingCells, type SmallHeatPumpInFrost,
  type CoolingLimitView, type HeatingLimitView, prepareCoolingMatrix, prepareHeatingMatrix, prepareCoolingIdlePower, prepareIdlePower,
  prepareContinuousControl, validateOperatingLimits, calculateThermodynamicHourCore, pivotCell,
} from './heating-thermodynamic-matrix.js';
import { AIR_AIR_HEATING_MATRIX, AIR_AIR_EMITTER_TYPOLOGY, airAirHeatingMatrix, type AirToAirHeatingLimits } from './air-to-air-heat-pump.js';

/**
 * @source 🔧 Engineering diagnostic label for the admitted outdoor-air/recycled-air cooling family.
 * Unitless text used in errors; no product performance, regulatory identifier or physical default is assigned.
 */
const LABEL = 'Air/air cooling generator';
const preparedCoolingBrand: unique symbol = Symbol('prepared-air-to-air-cooling');
const preparedReversibleBrand: unique symbol = Symbol('prepared-air-to-air-reversible');

/**
 * ✅ Tableau 199 (A 28920–28927, J 33030–33037) « refroidisseurs air extérieur / air recyclé,
 * coefficients Cnn pour l'EER »: « Cnnav_eer(22, 27) = 0.9 | Cnnam_eer(25, 35) = 1.2 »,
 * « Cnnav_eer (32,27) = 1.075 | Cnnam_EER(15, 35) = 1.4 », « Cnnav_eer(37, 27) = 1.15 |
 * Cnnam_eer(5, 35)=1.6 », « Cnnam_eer(45, 35)= 0.8 ».
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.5.2.3, Tableau199 (A28920–28927): dimensionless EER ratios.
 * Downstream22/32/37°C relative to27°C: 0.9/1.075/1.15; upstream5/15/25/45°C relative to35°C: 1.6/1.4/1.2/0.8.
 * No nominal-power class is printed for this table; English keys represent the indicated temperatures.
 */
export const AIR_AIR_COOLING_EER_CNN = Object.freeze({
  downstream22: 0.9, downstream32: 1.075, downstream37: 1.15,
  upstream5: 1.6, upstream15: 1.4, upstream25: 1.2, upstream45: 0.8,
});

/**
 * ✅ Tableau 200 (A 28962–28969, J 33072–33079) « refroidisseurs air extérieur / air recyclé,
 * coefficients Cnn pour Pabs »: « Cnnav_Pabs (22, 27) = 0.95 | Cnnam_Pabs (25, 35) = 1.1 »,
 * « Cnnav_Pabs (32, 27) = 1.05 | Cnnam_Pabs(15, 35) = 1.2 », « Cnnav_Pabs (37,27) = 1.1 |
 * Cnnam_Pabs(5, 35)=1.3 », « Cnnam_pabs (45,35) = 0.9 ».
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.5.2.3, Tableau200 (A28962–28969): dimensionless absorbed-power ratios.
 * Downstream22/32/37°C relative to27°C: 0.95/1.05/1.1; upstream5/15/25/45°C relative to35°C: 1.3/1.2/1.1/0.9.
 * Pabs is separate from EER; these ratios multiply an explicit power in watts.
 */
export const AIR_AIR_COOLING_PABS_CNN = Object.freeze({
  downstream22: 0.95, downstream32: 1.05, downstream37: 1.1,
  upstream5: 1.3, upstream15: 1.2, upstream25: 1.1, upstream45: 0.9,
});

/**
 * @source 🔧 Engineering local alias of AIR_AIR_COOLING_EER_CNN, the dimensionless Tableau199 ratio record.
 * This alias introduces no independent coefficient or source-default election.
 */
const E = AIR_AIR_COOLING_EER_CNN;
const P = AIR_AIR_COOLING_PABS_CNN;

/**
 * ✅ Annexe III §8.23.3.5.2 (A 28869–28965; J 32980–33079): « Val_Util_Max = 2,7 »; Figure 133
 * outdoor air 5/15/25/35/45 °C by indoor air 22/27/32/37 °C; « La valeur 'pivot' à fournir
 * systématiquement par l'utilisateur est la valeur pour θamont = 35°C ; θaval = 27°C » (A 28889, J 32999);
 * « On applique la procédure décrite au § 8.23.3.3.1.2 pour EER_util, à ceci près que les
 * indices de ligne et colonne de la valeur pivot sont (2,4) » (A 28914, J 33022–33024), zero-based (1,3);
 * default pivot 0,8 × 2,7 = 2,16.
 *
 * Defaults (Eqs1265–1266, « procédure identique » for Pabs): the pivot column from Cnnav first,
 * then each row i « {EER_util(i,j)} = {EER_util(i,4)} × Cnnam_EER(θj,35) », every upstream
 * ratio applied to the pivot-column cell (no chaining within a row). The equations govern,
 * not the swapped prose order (A 28928).
 *
 * REQ-088 erratum reading: Eq1265 prints « si {EER_util(4,3)} = 0 : {EER_util(4,3)} =
 * {EER_util(2,4)} × Cnnav_EER(32,27) » in both printings (A 28936–28937; J 33046–33047, J
 * Eq1318). Row 3 is the 32 °C row and column 4 the pivot column, so the cell is (3,4), as the
 * air/water analogue Eq1263 prints « {EER_util(3,4)} = {EER_util(2,4)} × Cnnav_EER(15,9.5) »
 * (A 28832–28833). Read literally, (3,4) stays zero and the whole 32 °C row chains from zero,
 * while the 32 °C ratio lands in (4,3) on the 37 °C row, where the « si … = 0 » guard then
 * keeps it; the literal grid is not a performance matrix. The same reading applies to the Pabs
 * matrix.
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.5.2, Figure133 / Tableau198 (A28869–28914): upstream
 * [5,15,25,35,45]°C, downstream[22,27,32,37]°C, pivot35/27°C at printed(2,4), zero-based(1,3).
 * Val_Util_Max=2.7; Eq1238 applied to EER gives the derived source-default pivot0.8×2.7=2.16, dimensionless.
 * Tableaux199/200 and Eqs1265–1266 supply separate dimensionless EER/Pabs factors, from the pivot column.
 * REQ-088 documents the (3,4) erratum interpretation. Matrix indices here start at zero.
 */
export const AIR_AIR_COOLING_MATRIX: CoolingMatrixSpec = Object.freeze({
  mode: 'COOLING', label: LABEL, figure: 'Figure 133', eerTable: 'Tableau 199', pabsTable: 'Tableau 200',
  upstreamC: Object.freeze([5, 15, 25, 35, 45]), downstreamC: Object.freeze([22, 27, 32, 37]),
  upstreamAxisKey: 'outdoorAirTemperaturesC', downstreamAxisKey: 'indoorAirTemperaturesC',
  pivotRow: 1, pivotColumn: 3, valUtilMax: 2.7, defaultPivotEer: 2.16,
  // Tableau 198. The rows are 22 to 37 °C and the columns 5 to 45 °C, both from zero.
  selections: Object.freeze({ downstream: [[1], [0, 1], [0, 1, 2], [0, 1, 2, 3]], upstream: [[3], [2, 3], [1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3, 4]] }),
  defaults: Object.freeze({
    eerDownstream: Object.freeze([E.downstream22, 1, E.downstream32, E.downstream37]),
    eerUpstream: Object.freeze([E.upstream5, E.upstream15, E.upstream25, 1, E.upstream45]),
    powerDownstream: Object.freeze([P.downstream22, 1, P.downstream32, P.downstream37]),
    powerUpstream: Object.freeze([P.upstream5, P.upstream15, P.upstream25, 1, P.upstream45]),
  }),
});

/**
 * The season type of the hour, coded as Saison(j) (A 2761: « 1: saison de refroidissement, 2:
 * mi-saison, 3: saison de chauffage, 4 : saison mixte »). The caller passes the EFFECTIVE season
 * pair, not the group's own Saison(j): « En calculs des consommations, les données relatives aux
 * saisons de fonctionnement sont les données effectives » (A 18373), i.e. (Aut_ch,eff, Aut_fr,eff)
 * of §8.4 Eqs839–841 (A 19364–19389) mapped through Tableau 11 (A 3242–3246: (0,1) → 1, (0,0) → 2,
 * (1,0) → 3, (1,1) → 4). This kernel never decides a season.
 */
export type ThermodynamicSeasonType = 'COOLING' | 'MID' | 'HEATING' | 'MIXED';
/**
 * @source 🔧 Engineering names for the four Saison(j) categories in Arrêté du 4 août 2021, Annexe III §4.6.2, Tableau8 (A2761):
 * cooling 1, mid-season 2, heating 3, mixed 4. Supply the effective season pair
 * defined by §8.1.3.6 (A18373). Group season alone is insufficient.
 */
const SEASON_TYPES: readonly ThermodynamicSeasonType[] = ['COOLING', 'MID', 'HEATING', 'MIXED'];

/**
 * §8.23.3.7.3 cooling limits (Lim_θ_fr): Theta_max_am on outdoor air, Theta_min_av on the printed
 * θaval (AMB-059 extended to cooling).
 */
export type AirToAirCoolingLimits =
  | { readonly selector: 'NONE' }
  | { readonly selector: 'EITHER' | 'BOTH'; readonly maximumOutdoorAirC: Celsius; readonly minimumIndoorAirC: Celsius };

/** Statut_données_PC = 1 in cooling: all 20 Figure 133 cells certified or justified. */
export interface AirToAirCoolingMeasuredMatrix {
  readonly outdoorAirTemperaturesC: readonly Celsius[];
  readonly indoorAirTemperaturesC: readonly Celsius[];
  /** Rows are indoor air (θaval), columns outdoor air (θamont). */
  readonly eer: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly performanceStatus: readonly (readonly MeasuredPerformanceStatus[])[];
}
/** Statut_données_PC = 2 in cooling: declared or default EER pivot with a real Pabs pivot at 35/27 °C. */
export interface AirToAirCoolingConventionalMatrix {
  readonly performance: ConventionalCoolingPerformance | MeasuredCoolingCells;
}

/** Figure 118 heating matrix of a reversible machine, measured or conventional (REQ-083 shape). */
export interface AirToAirHeatingMeasuredMatrix {
  readonly outdoorAirTemperaturesC: readonly Celsius[];
  readonly indoorAirTemperaturesC: readonly Celsius[];
  readonly cop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly performanceStatus: readonly (readonly MeasuredPerformanceStatus[])[];
}
export interface AirToAirHeatingConventionalMatrix {
  readonly performance: ConventionalHeatingPerformance | MeasuredHeatingCells;
}

interface AirToAirUnitIdentity {
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  /**
   * ✅ Sys_Thermo_Fr / Sys_Thermo_Rev 2 « air extérieur / air recyclé »; 3 « air extrait / air
   * neuf » (a ventilation-coupled unit with the Eq1292 source limit) is refused.
   */
  readonly technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR' | 'EXTRACT_AIR_TO_SUPPLY_AIR';
  /** ✅ §8.26.1: fans of non-ducted machines are inside Pabs. Ducted indoor units declare theirs in `indoorFans` (AMB-262). */
  readonly indoorUnits: 'NON_DUCTED' | 'DUCTED';
  readonly outdoorUnit: 'NON_DUCTED' | 'DUCTED';
  /** Rdim: identical machines (A 27004). */
  readonly identicalMachines: number;
  /** Statut_taux / Taux: one Waux,0 per machine (§8.23.3.6.1). A reversible machine gives that of its heating mode. */
  readonly idleRatio: IdleRatioInput;
}

interface AirToAirCoolingBase extends AirToAirUnitIdentity {
  readonly kind: 'AIR_OUTDOOR_RECYCLED_AIR_COOLING';
  readonly service: 'COOLING';
  /**
   * ✅ Tableau 145: NON_REVERSIBLE_COOLING is Id_FouGen_Mod = 2 with Sys_Thermo_Fr = 2. A
   * reversible machine is declared with kind AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE instead (any
   * other category is refused at `.category` by the admission).
   */
  readonly category: 'NON_REVERSIBLE_COOLING';
  /**
   * ✅ Annexe III §8.17.3.7.2, Eqs. 1017–1018 require declared nominal cooling
   * power Pngen_fr even when a single generator serves the whole group.
   */
  readonly nominalCoolingPowerW: Watts;
  /** Fonc_compr with Typo_emetteur_fr, which must be 4 (air systems, Table 216 Dfou0 = 2 min). */
  readonly compressor: CompressorControl;
  readonly limits: AirToAirCoolingLimits;
}
export type AirToAirCoolingGenerator =
  | (AirToAirCoolingBase & AirToAirCoolingMeasuredMatrix)
  | (AirToAirCoolingBase & AirToAirCoolingConventionalMatrix);

interface ReversibleHeatingModeBase {
  /** Fonc_compr (one per machine) with Typo_emetteur_ch = 4 and the heating LRcontmin/CcP. */
  readonly compressor: CompressorControl;
  readonly limits: AirToAirHeatingLimits;
}
interface ReversibleCoolingModeBase {
  /** ✅ A 23368 « deux puissances nominales différentes sont nécessaires »: Pngen_fr. */
  readonly nominalCoolingPowerW: Watts;
  /**
   * AMB-318: Statut_Taux_Fr and Taux_Fr, the share of the cooling mode for the power at rest. The published method does not use it: it
   * counts only with the rule STANDBY_OF_COOLING_MODE. Without it that rule takes the default of 1 %.
   */
  readonly idleRatio?: CoolingIdleRatioInput;
  /** Fonc_compr (same kind as heating) with Typo_emetteur_fr = 4 and the cooling LRcontmin/CcP. */
  readonly compressor: CompressorControl;
  readonly limits: AirToAirCoolingLimits;
}
export type ReversibleHeatingMode =
  | (ReversibleHeatingModeBase & AirToAirHeatingMeasuredMatrix)
  | (ReversibleHeatingModeBase & AirToAirHeatingConventionalMatrix);
export type ReversibleCoolingMode =
  | (ReversibleCoolingModeBase & AirToAirCoolingMeasuredMatrix)
  | (ReversibleCoolingModeBase & AirToAirCoolingConventionalMatrix);

/**
 * AMB-262: the local fans of all ducted indoor units together (§8.1.3.8, pp. 524–527), W at each speed. The fans follow the need
 * by themselves. They stop without a need (Gest_VCV 3), or go on (Gest_VCV 2), at a very low speed if they have one.
 */
export interface IndoorUnitFans {
  readonly control: 'STOPS_WITHOUT_NEED' | 'NEVER_STOPS';
  readonly highSpeedW: number;
  readonly middleSpeedW: number;
  readonly lowSpeedW: number;
  readonly veryLowSpeedW?: number;
  /** AMB-270: units whose coil follows the need for cold (Id_Regul_Batt 0). Without this every coil stays at 9 °C (Id_Regul_Batt 1). */
  readonly modulatedCoils?: readonly ModulatedCoil[];
}
/** AMB-270: the coil of one emitter, with the room air that its fan moves at each speed, m³/h. */
export interface ModulatedCoil {
  /** The part of this emitter in the cold of the group. All parts add up to one. */
  readonly share: number;
  /** AMB-271: the generation that this emitter hangs on, where the group has several. That one gives the cold which dries the air at this coil. */
  readonly generationId?: string;
  readonly highSpeedM3PerHour: number;
  readonly middleSpeedM3PerHour: number;
  readonly lowSpeedM3PerHour: number;
}
/** AMB-271: which part of the group one generation serves, and whom else. */
export interface PartOfGeneration {
  /** The part of the heat and of the cold of all indoor units of the group. Without it, all. */
  readonly share?: { readonly heating: number; readonly cooling: number };
  /**
   * The homes of all groups that this generation serves, when it also serves other groups of the zone. The power of its machines is then
   * divided by this number, and the study is calculated with those of the other groups.
   */
  readonly homes?: number;
}
/** AMB-271: another generation behind indoor units of the same group, with machines of its own. */
export interface OtherReversibleGeneration extends OtherReversibleMachine, PartOfGeneration {
  readonly generationId: string;
  readonly others?: readonly OtherReversibleMachine[];
}
/** AMB-261: another machine of the same generation, which differs from the first in size or performance. */
export type OtherReversibleMachine = Pick<AirToAirReversibleGenerator, 'generatorId' | 'identicalMachines' | 'idleRatio' | 'heating' | 'cooling'>;

/** ✅ Tableau 146 « 2 : Machine réversible air extérieur / air recyclé » (A 27176–27183). */
export interface AirToAirReversibleGenerator extends AirToAirUnitIdentity, PartOfGeneration {
  /** Only with ducted indoor units, and then always. */
  readonly indoorFans?: IndoorUnitFans;
  /** AMB-261: machines that share each demand with this one, in proportion to their nominal power (« sans priorité »). */
  readonly others?: readonly OtherReversibleMachine[];
  /** AMB-271: the generations of the other indoor units, when the units of the group do not all hang on one. */
  readonly otherGenerations?: readonly OtherReversibleGeneration[];
  readonly kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE';
  readonly service: 'HEATING_AND_COOLING';
  readonly category: 'REVERSIBLE';
  readonly heating: ReversibleHeatingMode;
  readonly cooling: ReversibleCoolingMode;
}

export type AirToAirCoolingDeclaration = AirToAirCoolingGenerator | AirToAirReversibleGenerator;

/** AMB-318: in cooling, a reversible machine takes the power at rest of its cooling mode in place of that of its heating mode. */
export type StandbyOfCoolingMode = 'OWN_HYPOTHESIS:STANDBY_OF_COOLING_MODE';
/** Our rules for machines on outdoor air that a calculation takes. None for the published one. */
export interface HeatPumpRules { readonly standby?: StandbyOfCoolingMode | undefined; readonly frost?: SmallHeatPumpInFrost | undefined }

interface PreparedCoolingMode {
  /** Waux,0 in cooling, W. That of the heating mode in a reversible machine, but for the rule STANDBY_OF_COOLING_MODE. */
  readonly idlePowerPerMachine: Watts;
  readonly nominalCoolingPowerW: Watts;
  readonly eer: readonly (readonly number[])[];
  readonly usefulEer: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly cellProvenance: readonly (readonly PerformanceCellProvenance[])[];
  readonly inputPerformanceKind: 'FULL_MEASURED' | 'SOURCE_DEFAULT_EER' | 'DECLARED_EER' | 'MEASURED_CELLS';
  readonly compressor: CompressorControl;
  readonly limits: AirToAirCoolingLimits;
  readonly continuousMinimumLoadingRatio: number | null;
  readonly continuousCopRatioAtMinimum: number | null;
}
interface PreparedHeatingMode {
  readonly cop: readonly (readonly number[])[];
  readonly usefulCop: readonly (readonly number[])[];
  readonly absorbedPowerW: readonly (readonly Watts[])[];
  readonly cellProvenance: readonly (readonly PerformanceCellProvenance[])[];
  readonly inputPerformanceKind: 'FULL_MEASURED' | 'SOURCE_DEFAULT_COP' | 'DECLARED_COP' | 'MEASURED_CELLS';
  readonly compressor: CompressorControl;
  readonly limits: AirToAirHeatingLimits;
  readonly continuousMinimumLoadingRatio: number | null;
  readonly continuousCopRatioAtMinimum: number | null;
}

export interface PreparedAirToAirCooling {
  readonly [preparedCoolingBrand]: true;
  readonly declaration: AirToAirCoolingGenerator;
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly identicalMachines: number;
  /** ✅ §8.23.3.6.1 mono-service: Waux,0 = Taux × Pabs(2,4) at 35/27 °C, default Taux 0,01. */
  readonly idlePowerPerMachine: Watts;
  readonly cooling: PreparedCoolingMode;
}

export interface PreparedAirToAirReversible {
  readonly [preparedReversibleBrand]: true;
  readonly declaration: AirToAirReversibleGenerator;
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly identicalMachines: number;
  /** ✅ §8.23.3.6.1 reversible, as published for both modes: one Waux,0 = Taux × heating Pabs(4,4) at 7/20 °C, default Taux 0,02. */
  readonly idlePowerPerMachine: Watts;
  readonly heating: PreparedHeatingMode;
  readonly cooling: PreparedCoolingMode;
}

/** Typed refusal naming the exact declaration path. */
export class AirToAirCoolingDeclarationError extends Error {
  constructor(readonly inputPath: string, readonly kind: 'MISSING_INPUT' | 'UNSUPPORTED_SCOPE' | 'INVALID_DECLARATION',
    message: string) {
    super(`${LABEL} ${inputPath}: ${message}`);
    this.name = 'AirToAirCoolingDeclarationError';
  }
}

const identityKeys = ['kind', 'generatorId', 'generationId', 'groupId', 'service', 'category', 'technology',
  'indoorUnits', 'outdoorUnit', 'identicalMachines', 'idleRatio'] as const;
const coolingOnlyKeys = [...identityKeys, 'nominalCoolingPowerW', 'compressor', 'limits'] as const;
const reversibleKeys = [...identityKeys, 'heating', 'cooling'] as const;
const generationKeys = ['share', 'homes'] as const;
const otherMachineKeys = ['generatorId', 'identicalMachines', 'idleRatio', 'heating', 'cooling'] as const;
const heatingModeKeys = ['compressor', 'limits'] as const;
const coolingModeKeys = ['nominalCoolingPowerW', 'compressor', 'limits'] as const;
const measuredCoolingKeys = ['outdoorAirTemperaturesC', 'indoorAirTemperaturesC', 'eer', 'absorbedPowerW', 'performanceStatus'] as const;
const measuredHeatingKeys = ['outdoorAirTemperaturesC', 'indoorAirTemperaturesC', 'cop', 'absorbedPowerW', 'performanceStatus'] as const;

/**
 * The closed key set of every nested declaration branch, selected by its own discriminant.
 * Every listed key is required; any other key is refused at its own path, so no operand of
 * another branch is silently ignored.
 */
/**
 * @source 🔧 Engineering branch-specific closed input-key contract for cooling/reversible generator declarations.
 * Unitless API labels representing Annexe III §8.23.3.1 performance statuses, §8.23.3.6 idle/compressor/continuous
 * alternatives and §8.23.3.7.3 limit selectors. Numeric operands retain W, °C and dimensionless ratios on explicit fields.
 * AMB-059 identifies the comparison operands for the operating limits.
 */
const BRANCH_KEYS = {
  coolingPerformance: { SOURCE_DEFAULT_EER: ['kind', 'absorbedPowerPivotW'],
    DECLARED_EER: ['kind', 'declaredEerPivot', 'absorbedPowerPivotW'], MEASURED_CELLS: ['kind', ...measuredCoolingKeys] },
  heatingPerformance: { SOURCE_DEFAULT_COP: ['kind', 'absorbedPowerPivotW', 'nominalHeatingPowerAt7W'],
    DECLARED_COP: ['kind', 'declaredCopPivot', 'absorbedPowerPivotW', 'nominalHeatingPowerAt7W'],
    MEASURED_CELLS: ['kind', ...measuredHeatingKeys, 'nominalHeatingPowerAt7W'] },
  idleRatio: { SOURCE_DEFAULT: ['status'], CERTIFIED: ['status', 'ratio'], JUSTIFIED: ['status', 'ratio'] },
  coolingIdleRatio: { SOURCE_DEFAULT: ['status'], CERTIFIED: ['status', 'ratio'], JUSTIFIED: ['status', 'ratio'], THAT_OF_THE_MACHINE: ['status'] },
  compressor: { ON_OFF: ['kind', 'emitterTypology'], VARIABLE: ['kind', 'emitterTypology', 'continuous'] },
  continuous: { SOURCE_DEFAULT: ['status'], CERTIFIED: ['status', 'minimumLoadingRatio', 'copRatioAtMinimum'],
    JUSTIFIED: ['status', 'minimumLoadingRatio', 'copRatioAtMinimum'] },
  coolingLimits: { NONE: ['selector'], EITHER: ['selector', 'maximumOutdoorAirC', 'minimumIndoorAirC'],
    BOTH: ['selector', 'maximumOutdoorAirC', 'minimumIndoorAirC'] },
  heatingLimits: { NONE: ['selector'], EITHER: ['selector', 'minimumOutdoorAirC', 'maximumIndoorAirC'],
    BOTH: ['selector', 'minimumOutdoorAirC', 'maximumIndoorAirC'] },
} as const satisfies Record<string, Record<string, readonly string[]>>;

type Refusal = AirToAirCoolingDeclarationError;
interface Issues { readonly stray: Refusal[]; readonly other: Refusal[] }
const refuse = (path: string, kind: Refusal['kind'], message: string) => new AirToAirCoolingDeclarationError(path, kind, message);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const missingObject = (path: string, value: unknown): Refusal => value === undefined
  ? refuse(path, 'MISSING_INPUT', 'Supply this declaration explicitly; it has no conventional value.')
  : refuse(path, 'INVALID_DECLARATION', 'This declaration must be an object.');

/** One discriminated branch: its discriminant, then every stray and every missing key at its own path. */
function branchIssues(path: string, value: unknown, discriminant: string,
  branches: Readonly<Record<string, readonly string[]>>): Issues {
  if (!isRecord(value)) return { stray: [], other: [missingObject(path, value)] };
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

/** A compressor with its optional continuous block, both closed. */
function compressorIssues(path: string, value: unknown): Issues[] {
  const issues = [branchIssues(path, value, 'kind', BRANCH_KEYS.compressor)];
  if (isRecord(value) && value.kind === 'VARIABLE' && value.continuous !== undefined) {
    issues.push(branchIssues(`${path}.continuous`, value.continuous, 'status', BRANCH_KEYS.continuous));
  }
  return issues;
}

/**
 * One matrix-bearing object (a cooling-only product, or a reversible mode block): its closed
 * key set is `fixedKeys` plus either `performance` or the measured keys; nested branches follow.
 */
function matrixObjectIssues(path: string, value: unknown, fixedKeys: readonly string[], measuredKeys: readonly string[],
  performanceBranches: Readonly<Record<string, readonly string[]>>, limitBranches: Readonly<Record<string, readonly string[]>>): Issues {
  if (!isRecord(value)) return { stray: [], other: [missingObject(path, value)] };
  const conventional = 'performance' in value;
  const allowed = new Set<string>([...fixedKeys, ...(conventional ? ['performance'] : measuredKeys)]);
  const stray = Object.keys(value).filter(key => !allowed.has(key)).map(key => refuse(`${path}.${key}`,
    'INVALID_DECLARATION', 'undeclared key; no extra product, mode or emitter operand is ignored.'));
  const nested = [
    ...(conventional ? [branchIssues(`${path}.performance`, value.performance, 'kind', performanceBranches)] : []),
    ...(fixedKeys.includes('compressor') ? compressorIssues(`${path}.compressor`, value.compressor) : []),
    ...(fixedKeys.includes('limits') ? [branchIssues(`${path}.limits`, value.limits, 'selector', limitBranches)] : []),
  ];
  const missing = [...fixedKeys, ...(conventional ? [] : measuredKeys)].filter(key => value[key] === undefined)
    .map(key => refuse(`${path}.${key}`, 'MISSING_INPUT', `Supply ${key} explicitly; it has no conventional value.`));
  for (const issue of nested.flatMap(entry => entry.other)) {
    if (!missing.some(top => top.inputPath === issue.inputPath)) missing.push(issue);
  }
  return { stray: [...stray, ...nested.flatMap(entry => entry.stray)], other: missing };
}

/** First scope refusal of the shared identity (technology, units, Rdim). */
function identityScope(product: Record<string, unknown>): Refusal | undefined {
  if (product.technology !== 'OUTDOOR_AIR_TO_RECYCLED_AIR') {
    return refuse('.technology', product.technology === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
      'Only outdoor air / recycled indoor air (Sys_Thermo_Fr = 2, Sys_Thermo_Rev = 2) is admitted; extract-air / supply-air units (3) are outside this slice.');
  }
  for (const key of ['indoorUnits', 'outdoorUnit'] as const) {
    if (product[key] !== 'NON_DUCTED' && !(key === 'indoorUnits' && product.indoorFans !== undefined)) {
      return refuse(`.${key}`, product[key] === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
        'Only non-ducted units are admitted, but for the ducted indoor units of a reversible machine that declares indoorFans. Ducted fan power outdoors (Eq1443) is not modelled.');
    }
  }
  if (product.identicalMachines !== undefined &&
      (!Number.isSafeInteger(product.identicalMachines) || (product.identicalMachines as number) < 1)) {
    return refuse('.identicalMachines', 'INVALID_DECLARATION', 'Rdim must be a positive safe integer.');
  }
  return undefined;
}

/** AMB-262: the fans of ducted indoor units. */
function indoorFanIssue({ indoorFans: fans, indoorUnits }: Record<string, unknown>): Refusal | undefined {
  if (fans === undefined) return undefined;
  if (indoorUnits !== 'DUCTED') return refuse('.indoorUnits', 'INVALID_DECLARATION', 'indoorFans belong to DUCTED indoor units. The fans of other units are inside the power of the machine.');
  if (!isRecord(fans)) return missingObject('.indoorFans', fans);
  const stray = Object.keys(fans).find(key => !['control', 'highSpeedW', 'middleSpeedW', 'lowSpeedW', 'veryLowSpeedW', 'modulatedCoils'].includes(key));
  if (stray !== undefined) return refuse(`.indoorFans.${stray}`, 'INVALID_DECLARATION', 'undeclared key; nothing installed is ignored.');
  if (fans.control !== 'STOPS_WITHOUT_NEED' && fans.control !== 'NEVER_STOPS') {
    return refuse('.indoorFans.control', fans.control === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', 'Declare STOPS_WITHOUT_NEED (Gest_VCV 3) or NEVER_STOPS (Gest_VCV 2).');
  }
  if (fans.veryLowSpeedW !== undefined && fans.control !== 'NEVER_STOPS') {
    return refuse('.indoorFans.veryLowSpeedW', 'INVALID_DECLARATION', 'Only fans that never stop have a very low speed without a need (Eq. 812).');
  }
  for (const key of ['highSpeedW', 'middleSpeedW', 'lowSpeedW', 'veryLowSpeedW'] as const) {
    const power = fans[key];
    if (power === undefined && key === 'veryLowSpeedW') continue;
    if (typeof power !== 'number' || !Number.isFinite(power) || power < 0) {
      return refuse(`.indoorFans.${key}`, power === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', 'Declare the electric power of the fans at this speed, in W.');
    }
  }
  return modulatedCoilIssue(fans.modulatedCoils);
}

const coilKeys = ['share', 'highSpeedM3PerHour', 'middleSpeedM3PerHour', 'lowSpeedM3PerHour'] as const;
/** What the last digits of a sum may miss. */
const SHARES_TOLERANCE = 1e-6;
const addUp = (shares: readonly unknown[]) => shares.every(share => typeof share === 'number' && share >= 0) &&
  Math.abs((shares as readonly number[]).reduce((sum, share) => sum + share, 0) - 1) <= SHARES_TOLERANCE;
/** AMB-270. */
function modulatedCoilIssue(coils: unknown): Refusal | undefined {
  if (coils === undefined) return undefined;
  const path = '.indoorFans.modulatedCoils';
  if (!Array.isArray(coils) || coils.length === 0) return refuse(path, 'INVALID_DECLARATION', 'Declare the coil of each emitter, or leave this out for coils at 9 °C.');
  for (const [index, coil] of coils.entries()) {
    const at = `${path}[${index}]`;
    if (!isRecord(coil)) return missingObject(at, coil);
    const stray = Object.keys(coil).find(key => key !== 'generationId' && !(coilKeys as readonly string[]).includes(key));
    if (stray !== undefined) return refuse(`${at}.${stray}`, 'INVALID_DECLARATION', 'undeclared key; nothing installed is ignored.');
    const wrong = coilKeys.find(key => !(typeof coil[key] === 'number' && Number.isFinite(coil[key]) && coil[key] > 0));
    if (wrong !== undefined) return refuse(`${at}.${wrong}`, coil[wrong] === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', 'Declare the part of the cold and the air that the fan moves at each speed, above 0.');
  }
  return addUp(coils.map(coil => (coil as ModulatedCoil).share)) ? undefined : refuse(path, 'INVALID_DECLARATION', 'The parts of all coils in the cold of the group add up to 1.');
}

/** AMB-271: the part of one generation in the group, and the homes that it serves. */
function partOfGenerationIssue(path: string, { share, homes }: Record<string, unknown>): Refusal | undefined {
  if (share !== undefined && (!isRecord(share) || Object.keys(share).some(key => key !== 'heating' && key !== 'cooling'))) return refuse(`${path}.share`, 'INVALID_DECLARATION', 'Declare the part of the heat and of the cold.');
  return homes === undefined || (Number.isSafeInteger(homes) && (homes as number) > 1) ? undefined
    : refuse(`${path}.homes`, 'INVALID_DECLARATION', 'Declare the whole number of homes in all groups that this generation serves, or leave it out when it serves this group alone.');
}

/** AMB-271: every other generation passes the admission of the first, at its own path, and all parts add up. */
function otherGenerationIssues(product: AirToAirReversibleGenerator): readonly Refusal[] {
  const own = partOfGenerationIssue('', product as unknown as Record<string, unknown>);
  if (own !== undefined) return [own];
  const { otherGenerations: more } = product;
  if (more !== undefined && (!Array.isArray(more) || more.length === 0)) return [refuse('.otherGenerations', 'INVALID_DECLARATION', 'Declare at least one other generation, or leave this out.')];
  const seen = { generationId: new Set<unknown>([product.generationId]), generatorId: new Set<unknown>([product.generatorId, ...(product.others ?? []).map(other => other?.generatorId)]) };
  const issues = (more ?? []).flatMap((other: unknown, index) => {
    const path = `.otherGenerations[${index}]`;
    if (!isRecord(other)) return [missingObject(path, other)];
    const allowed: readonly string[] = [...otherMachineKeys, ...generationKeys, 'generationId', 'others'];
    const stray = Object.keys(other).filter(key => !allowed.includes(key));
    if (stray.length > 0) return stray.map(key => refuse(`${path}.${key}`, 'INVALID_DECLARATION', 'undeclared key; the first generation declares what all of them share.'));
    for (const key of ['generationId', 'generatorId'] as const) {
      if (seen[key].has(other[key])) return [refuse(`${path}.${key}`, 'INVALID_DECLARATION', `Each generation requires its own ${key}.`)];
      seen[key].add(other[key]);
    }
    const part = partOfGenerationIssue(path, other);
    return part ? [part] : assessAirToAirCoolingDeclaration(otherGeneration(product, other as unknown as OtherReversibleGeneration))
      .map(issue => refuse(path + issue.inputPath, issue.kind, issue.message));
  });
  if (issues.length > 0) return issues;
  const all = [product, ...(more ?? [])];
  if (!(['heating', 'cooling'] as const).every(use => addUp(all.map(({ share }) => share === undefined ? 1 : share[use])))) return [refuse('.share', 'INVALID_DECLARATION', 'The parts of all generations in the heat, and in the cold, add up to 1.')];
  const coils = coilsOfGenerationsIssue(product, all);
  return coils === undefined ? [] : [coils];
}
/** AMB-271: each coil names the generation that it hangs on, and those of one generation have its part of the cold. */
function coilsOfGenerationsIssue({ indoorFans }: AirToAirReversibleGenerator, all: readonly Pick<OtherReversibleGeneration, 'generationId' | 'share'>[]): Refusal | undefined {
  const coils = indoorFans?.modulatedCoils, path = '.indoorFans.modulatedCoils';
  if (coils === undefined || (all.length === 1 && coils.every(({ generationId }) => generationId === undefined))) return undefined;
  const lost = coils.findIndex(({ generationId }) => !all.some(one => one.generationId === generationId));
  if (lost >= 0) return refuse(`${path}[${lost}].generationId`, coils[lost]!.generationId === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', 'Name the generation of the indoor units that this coil hangs on.');
  const matches = all.every(({ generationId, share }) => Math.abs(coils.reduce((sum, coil) => sum + (coil.generationId === generationId ? coil.share : 0), 0) - (share?.cooling ?? 1)) <= SHARES_TOLERANCE);
  return matches ? undefined : refuse(path, 'INVALID_DECLARATION', 'The coils of each generation have together its part of the cold.');
}

/** AMB-271: another generation as a whole declaration, with what it shares with the first. */
export const otherGeneration = ({ others: _others, indoorFans: _fans, otherGenerations: _more, share: _share, homes: _homes, ...first }: AirToAirReversibleGenerator,
  { share: _own, homes: _served, ...other }: OtherReversibleGeneration): AirToAirReversibleGenerator => ({ ...first, indoorUnits: 'NON_DUCTED', ...other });

/** AMB-261: another machine as a whole declaration, with what it shares with the first. */
export const otherMachine = ({ others: _others, indoorFans: _fans, otherGenerations: _more, share: _share, homes: _homes, ...first }: AirToAirReversibleGenerator, other: OtherReversibleMachine): AirToAirReversibleGenerator =>
  ({ ...first, indoorUnits: 'NON_DUCTED', ...other });

/** AMB-261: every other machine passes the admission of the first, at its own path. */
function otherMachineIssues(product: AirToAirReversibleGenerator): readonly Refusal[] {
  if (product.others === undefined) return [];
  if (!Array.isArray(product.others) || product.others.length === 0) return [refuse('.others', 'INVALID_DECLARATION', 'Declare at least one other machine, or leave this out.')];
  const seen = new Set<unknown>([product.generatorId]);
  return product.others.flatMap((other: unknown, index) => {
    const path = `.others[${index}]`;
    if (!isRecord(other)) return [missingObject(path, other)];
    const stray = Object.keys(other).filter(key => !(otherMachineKeys as readonly string[]).includes(key));
    if (stray.length > 0) return stray.map(key => refuse(`${path}.${key}`, 'INVALID_DECLARATION', 'undeclared key; the first machine declares what all of them share.'));
    if (seen.has(other.generatorId)) return [refuse(`${path}.generatorId`, 'INVALID_DECLARATION', 'Each machine requires its own generatorId.')];
    seen.add(other.generatorId);
    return assessAirToAirCoolingDeclaration(otherMachine(product, other as unknown as OtherReversibleMachine))
      .map(issue => refuse(path + issue.inputPath, issue.kind, issue.message));
  });
}

/** Tableau 216: indoor units are entered as air systems, class 4. Those of offices may be entered as fan coils, class 3 (AMB-278 and AMB-494). */
export type ClassOfEmitters = 'AIR' | 'AIR_OR_FAN_COILS';
const FAN_COIL_TYPOLOGY = 3;

/** Fonc_compr and Typo_emetteur of one mode's compressor (air systems, Table 216 row 4). */
function compressorScope(path: string, compressor: unknown, typologyName: string, emitters: ClassOfEmitters): Refusal | undefined {
  if (!isRecord(compressor)) return undefined;
  if (compressor.kind !== 'ON_OFF' && compressor.kind !== 'VARIABLE') {
    return refuse(`${path}.kind`, compressor.kind === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      'Declare Fonc_compr explicitly (ON_OFF = 2 or VARIABLE = 1); it has no conventional value.');
  }
  if (compressor.emitterTypology !== AIR_AIR_EMITTER_TYPOLOGY && !(emitters === 'AIR_OR_FAN_COILS' && compressor.emitterTypology === FAN_COIL_TYPOLOGY)) {
    return refuse(`${path}.emitterTypology`, compressor.emitterTypology === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      `${typologyName} must be 4 « systèmes à air » for the declared air emitter (Table 216 Dfou0 = 2 min).`);
  }
  return undefined;
}

/**
 * Structural family admission, before any matrix arithmetic: every stray key at every level,
 * then the first scope refusal, then every missing required key. Nothing is defaulted.
 */
function structuralIssues(value: unknown, emitters: ClassOfEmitters = 'AIR'): readonly Refusal[] {
  if (!isRecord(value)) return [refuse('', 'MISSING_INPUT', 'Supply the installed cooling generator declaration.')];
  const product = value;
  if (product.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_COOLING' && product.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE') {
    return [refuse('.kind', product.kind === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
      'Only a mono-service cooling « refroidisseur air extérieur / air recyclé » (Sys_Thermo_Fr = 2) or a reversible « Machine réversible air extérieur / air recyclé » (Sys_Thermo_Rev = 2) is admitted.')];
  }
  const reversible = product.kind === 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE';
  const collected: Issues[] = [];
  if (reversible) {
    const allowed = new Set<string>([...reversibleKeys, ...generationKeys, 'indoorFans', 'others', 'otherGenerations']);
    collected.push({ stray: Object.keys(product).filter(key => !allowed.has(key)).map(key => refuse(`.${key}`,
      'INVALID_DECLARATION', 'undeclared key; a reversible machine declares its modes under heating and cooling.')),
    other: reversibleKeys.filter(key => product[key] === undefined)
      .map(key => refuse(`.${key}`, 'MISSING_INPUT', `Supply ${key} explicitly; it has no conventional value.`)) });
    collected.push(matrixObjectIssues('.heating', product.heating, heatingModeKeys, measuredHeatingKeys,
      BRANCH_KEYS.heatingPerformance, BRANCH_KEYS.heatingLimits));
    const { idleRatio: ownShare, ...cooling } = isRecord(product.cooling) ? product.cooling : {};
    collected.push(matrixObjectIssues('.cooling', isRecord(product.cooling) ? cooling : product.cooling, coolingModeKeys, measuredCoolingKeys,
      BRANCH_KEYS.coolingPerformance, BRANCH_KEYS.coolingLimits));
    if (ownShare !== undefined) collected.push(branchIssues('.cooling.idleRatio', ownShare, 'status', BRANCH_KEYS.coolingIdleRatio));
  } else {
    collected.push(matrixObjectIssues('', product, coolingOnlyKeys, measuredCoolingKeys,
      BRANCH_KEYS.coolingPerformance, BRANCH_KEYS.coolingLimits));
  }
  collected.push(branchIssues('.idleRatio', product.idleRatio, 'status', BRANCH_KEYS.idleRatio));
  const stray = collected.flatMap(issues => issues.stray);
  if (stray.length > 0) return stray;
  if (reversible) {
    if (product.service !== 'HEATING_AND_COOLING') {
      return [refuse('.service', product.service === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
        'A reversible machine serves HEATING_AND_COOLING.')];
    }
    if (product.category !== 'REVERSIBLE') {
      return [refuse('.category', product.category === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
        'The reversible kind is the Generateur_Thermodynamique_Elec_Reversible category (Tableau 146).')];
    }
  } else {
    if (product.service !== 'COOLING') {
      return [refuse('.service', product.service === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
        'The mono-service kind is cooling-only; declare a heating-and-cooling machine as AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE.')];
    }
    if (product.category !== 'NON_REVERSIBLE_COOLING') {
      return [refuse('.category', product.category === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
        'The mono-service kind is Id_FouGen_Mod = 2 (Tableau 145); a reversible machine (Sys_Thermo_Rev = 2) is declared as AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE.')];
    }
  }
  const scope = identityScope(product) ?? indoorFanIssue(product);
  if (scope) return [scope];
  if (reversible) {
    const heating = isRecord(product.heating) ? product.heating : undefined;
    const cooling = isRecord(product.cooling) ? product.cooling : undefined;
    const compressorRefusal = compressorScope('.heating.compressor', heating?.compressor, 'Typo_emetteur_ch', emitters) ??
      compressorScope('.cooling.compressor', cooling?.compressor, 'Typo_emetteur_fr', emitters);
    if (compressorRefusal) return [compressorRefusal];
    // ✅ Fonc_compr is one generator parameter (nomenclature A 26957); both modes share its kind.
    if (isRecord(heating?.compressor) && isRecord(cooling?.compressor) && heating.compressor.kind !== cooling.compressor.kind) {
      return [refuse('.cooling.compressor.kind', 'INVALID_DECLARATION',
        'Fonc_compr is one generator parameter; the cooling compressor kind must equal the heating one.')];
    }
  } else {
    const compressorRefusal = compressorScope('.compressor', product.compressor, 'Typo_emetteur_fr', emitters);
    if (compressorRefusal) return [compressorRefusal];
  }
  // A missing object is reported once at its own path, not again by its nested branch.
  const missing: Refusal[] = [];
  for (const issue of collected.flatMap(issues => issues.other)) {
    if (!missing.some(seen => seen.inputPath === issue.inputPath)) missing.push(issue);
  }
  return missing;
}

/**
 * Pure family admission, before any simulation. Returns every refusal of the first failing stage
 * (all stray keys; else the first scope refusal; else all missing keys; else the value-level
 * preparation failure — finiteness, the measured grid, §8.23.3.6.4 coherence — at the product
 * path), each at its own path. Empty admits.
 */
export function assessAirToAirCoolingDeclaration(value: unknown): readonly AirToAirCoolingDeclarationError[] {
  const structural = structuralIssues(value);
  if (structural.length > 0) return structural;
  try {
    prepareAdmitted(value as AirToAirCoolingDeclaration);
    if ((value as AirToAirCoolingDeclaration).kind !== 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE') return [];
    const machines = otherMachineIssues(value as AirToAirReversibleGenerator);
    return machines.length > 0 ? machines : otherGenerationIssues(value as AirToAirReversibleGenerator);
  } catch (error) {
    return [valueRefusal(error)];
  }
}

/**
 * A value-level preparation failure at the product path, without repeating the kernel label. A
 * failure of a reversible machine's Figure 118 heating matrix (e.g. the 100 kW class) is labelled
 * as its heating mode at `.heating`.
 */
function valueRefusal(error: unknown): Refusal {
  const message = error instanceof Error ? error.message : String(error);
  const heatingPrefix = `${AIR_AIR_HEATING_MATRIX.label} `;
  if (message.startsWith(heatingPrefix)) {
    return refuse('.heating', 'INVALID_DECLARATION', `reversible heating mode: ${message.slice(heatingPrefix.length)}`);
  }
  return refuse('', 'INVALID_DECLARATION', message.startsWith(`${LABEL} `) ? message.slice(LABEL.length + 1) : message);
}

function finite(name: string, value: number | undefined, minimum: number, maximum = Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${LABEL} ${name} must be finite in [${minimum}, ${maximum}]; received ${value}.`);
  }
  return value;
}

const freeze = <T>(rows: readonly (readonly T[])[]) => Object.freeze(rows.map(row => Object.freeze([...row])));

function prepareCoolingMode(path: string, block: AirToAirCoolingBase | ReversibleCoolingMode, idle: ReturnType<typeof prepareIdlePower>): PreparedCoolingMode {
  finite(`${path}nominalCoolingPowerW`, block.nominalCoolingPowerW, Number.MIN_VALUE);
  const matrix = prepareCoolingMatrix(AIR_AIR_COOLING_MATRIX, block);
  const limits = block.limits;
  validateOperatingLimits(LABEL, limits, limits?.selector === 'EITHER' || limits?.selector === 'BOTH' ? [
    [`${path}limits.maximumOutdoorAirC`, limits.maximumOutdoorAirC], [`${path}limits.minimumIndoorAirC`, limits.minimumIndoorAirC]] : []);
  return Object.freeze({
    idlePowerPerMachine: idle.idlePowerPerMachine, nominalCoolingPowerW: block.nominalCoolingPowerW,
    eer: freeze(matrix.eer), usefulEer: freeze(matrix.usefulEer), absorbedPowerW: freeze(matrix.absorbedPowerW),
    cellProvenance: freeze(matrix.cellProvenance), inputPerformanceKind: matrix.inputPerformanceKind,
    compressor: globalThis.structuredClone(block.compressor), limits: Object.freeze({ ...limits }),
    ...prepareContinuousControl(LABEL, block.compressor, idle.ratio),
  });
}

/** Value-level preparation of a structurally admitted declaration; throws plain errors. */
function prepareAdmitted(product: AirToAirCoolingDeclaration, { standby, frost }: HeatPumpRules = {}): PreparedAirToAirCooling | PreparedAirToAirReversible {
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (typeof product[key] !== 'string' || !product[key].trim()) throw new Error(`${LABEL} requires nonempty ${key}.`);
  }
  const ownership = { generatorId: product.generatorId, generationId: product.generationId, groupId: product.groupId,
    identicalMachines: product.identicalMachines };
  if (product.kind === 'AIR_OUTDOOR_RECYCLED_AIR_COOLING') {
    // ✅ Mono-service: Waux,0 = Taux × Pabs(2,4) of the cooling mode, default « Taux = 0,01 ».
    const matrix = prepareCoolingMatrix(AIR_AIR_COOLING_MATRIX, product);
    const idle = prepareIdlePower(LABEL, 'COOLING', product.idleRatio, pivotCell(AIR_AIR_COOLING_MATRIX, matrix.absorbedPowerW));
    return Object.freeze({
      [preparedCoolingBrand]: true as const, declaration: globalThis.structuredClone(product), ...ownership,
      idlePowerPerMachine: idle.idlePowerPerMachine, cooling: prepareCoolingMode('', product, idle),
    });
  }
  // ✅ Reversible: « W_aux,0 est un paramètre commun … au point pivot … du mode chauffage. La valeur
  // par défaut de Taux est celle du mode chauffage » (A 29516–29518): heating Pabs(4,4), Taux 0,02.
  const heatingMatrix = prepareHeatingMatrix(airAirHeatingMatrix(frost), product.heating);
  const idle = prepareIdlePower(LABEL, 'HEATING', product.idleRatio, pivotCell(AIR_AIR_HEATING_MATRIX, heatingMatrix.absorbedPowerW));
  const heatingLimits = product.heating.limits;
  validateOperatingLimits(LABEL, heatingLimits, heatingLimits?.selector === 'EITHER' || heatingLimits?.selector === 'BOTH' ? [
    ['heating.limits.minimumOutdoorAirC', heatingLimits.minimumOutdoorAirC],
    ['heating.limits.maximumIndoorAirC', heatingLimits.maximumIndoorAirC]] : []);
  const heating: PreparedHeatingMode = Object.freeze({
    cop: freeze(heatingMatrix.cop), usefulCop: freeze(heatingMatrix.usefulCop),
    absorbedPowerW: freeze(heatingMatrix.absorbedPowerW), cellProvenance: freeze(heatingMatrix.cellProvenance),
    inputPerformanceKind: heatingMatrix.inputPerformanceKind,
    compressor: globalThis.structuredClone(product.heating.compressor), limits: Object.freeze({ ...heatingLimits }),
    ...prepareContinuousControl(LABEL, product.heating.compressor, idle.ratio),
  });
  // AMB-318: the share of the cooling mode is checked in every calculation, and used only with the rule.
  const coolingIdle = prepareCoolingIdlePower(LABEL, product.cooling.idleRatio,
    pivotCell(AIR_AIR_COOLING_MATRIX, prepareCoolingMatrix(AIR_AIR_COOLING_MATRIX, product.cooling).absorbedPowerW), idle);
  return Object.freeze({
    [preparedReversibleBrand]: true as const, declaration: globalThis.structuredClone(product), ...ownership,
    idlePowerPerMachine: idle.idlePowerPerMachine, heating, cooling: prepareCoolingMode('cooling.', product.cooling, standby === undefined ? idle : coolingIdle),
  });
}

/**
 * REQ-088: validate an admitted mono-service cooling machine and preprocess the Figure 133
 * matrices once. A structural refusal is thrown typed; value failures stay plain errors.
 */
export function prepareAirToAirCooling(product: AirToAirCoolingGenerator): PreparedAirToAirCooling {
  const refused = structuralIssues(product);
  if (refused.length > 0) throw refused[0];
  if (product.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_COOLING') throw new Error(`${LABEL} mono-service preparation requires the cooling kind.`);
  return prepareAdmitted(product) as PreparedAirToAirCooling;
}

/** REQ-088: validate an admitted reversible machine and preprocess both matrices once. */
export function prepareAirToAirReversible(product: AirToAirReversibleGenerator, rules?: HeatPumpRules, emitters?: ClassOfEmitters): PreparedAirToAirReversible {
  const refused = structuralIssues(product, emitters);
  if (refused.length > 0) throw refused[0];
  if (product.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE') throw new Error(`${LABEL} reversible preparation requires the reversible kind.`);
  return prepareAdmitted(product, rules) as PreparedAirToAirReversible;
}

interface HourOwnership {
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly endHour: number;
  /** Effective season pair (Aut_ch,eff, Aut_fr,eff; A 18373, Eqs839–841) as its Tableau 11 season type. */
  readonly seasonType: ThermodynamicSeasonType;
  /** ✅ Eq1405 θamont(h) = θext(h). */
  readonly outdoorAirC: Celsius;
}

export interface AirToAirCoolingHourRequest extends HourOwnership {
  /** Nonnegative cooling request including the generator's own carry (Eq1015 is the caller's). */
  readonly requestedEnergyIncludingCarry: WattHours;
  /** ✅ Eq1013: θaval,fr(h), the served group's mean air (A 23213). */
  readonly indoorAirC: Celsius;
}

export interface AirToAirReversibleHourRequest extends HourOwnership {
  readonly heatingRequestIncludingCarry: WattHours;
  /** ✅ Eq1012: θaval,ch(h). */
  readonly heatingIndoorAirC: Celsius;
  readonly coolingRequestIncludingCarry: WattHours;
  /** ✅ Eq1013: θaval,fr(h). */
  readonly coolingIndoorAirC: Celsius;
  /** AMB-300: the part of this hour in which the same machine makes hot water, which comes first. None if absent. */
  readonly hotWaterTime?: number;
}

function checkRequest(product: { readonly generatorId: string; readonly generationId: string; readonly groupId: string },
  request: HourOwnership): void {
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (request[key] !== product[key]) throw new Error(`${LABEL} hour ${key} does not match product ownership.`);
  }
  if (!Number.isSafeInteger(request.endHour) || request.endHour < 1) throw new Error(`${LABEL} endHour must be a positive safe integer.`);
  if (!SEASON_TYPES.includes(request.seasonType)) {
    throw new Error(`${LABEL} seasonType must be one of ${SEASON_TYPES.join(', ')} (Saison 1–4); received ${String(request.seasonType)}.`);
  }
}

/**
 * ✅ §8.1.3.6 (A 18367/18369): a heating request is effective only in Saison 3 or 4, a cooling
 * request only in Saison 1 or 4; Tableau 11 (A 3242–3246) prints the same pairs (Aut_ch,pro 0|0|1|1,
 * Aut_fr,pro 1|0|0|1 for seasons 1–4).
 */
export function authorisations(season: ThermodynamicSeasonType) {
  return { heating: season === 'HEATING' || season === 'MIXED', cooling: season === 'COOLING' || season === 'MIXED' };
}

function coolingLimitView(limits: AirToAirCoolingLimits): CoolingLimitView {
  return limits.selector === 'NONE' ? { selector: 'NONE', maximumUpstreamC: undefined, minimumDownstreamC: undefined }
    : { selector: limits.selector, maximumUpstreamC: limits.maximumOutdoorAirC, minimumDownstreamC: limits.minimumIndoorAirC };
}
function heatingLimitView(limits: AirToAirHeatingLimits): HeatingLimitView {
  return limits.selector === 'NONE' ? { selector: 'NONE', minimumUpstreamC: undefined, maximumDownstreamC: undefined }
    : { selector: limits.selector, minimumUpstreamC: limits.minimumOutdoorAirC, maximumDownstreamC: limits.maximumIndoorAirC };
}

type CoreResult = ReturnType<typeof calculateThermodynamicHourCore>;

/**
 * Eqs1327–1334 outputs of one mode, scaled by Rdim. Out of season the generator is disabled for the
 * post (« Hors saison de fonctionnement (Aut_fr^gen(j) ≠ 1) : Les générateurs sont désactivés pour le
 * poste considéré », A 23486; heating A 23561), so it supplies nothing, and ETAPE 5 Eq1028
 * « Q_rep = Q_req_tot_ar − Σ Q_fou » (A 23627–23631) reports the whole request: `remainingEnergy` =
 * requested − supplied in every hour, which the caller carries (Eq1015). `ineffectiveRequestEnergy` is
 * only a diagnostic of the unauthorised portion (the whole request out of season); it is included in
 * `remainingEnergy`, not subtracted from it. §8.1.3.6 (A 18363–18369) gates the emission crossing only.
 */
export function modeOutputs(mode: 'HEATING' | 'COOLING', wholeHour: CoreResult, requested: number, rdim: number,
  upstreamC: number, downstreamC: number, authorized: boolean) {
  const core = inTimeLeft(wholeHour), oneHour = hours(1);
  // ✅ Eqs1295/1298/1329–1330 and generation Eq1028: if MIN selects the request,
  // retain the original group energy; dividing then multiplying can invent unmet carry.
  const suppliedEnergy = wattHours((requested === 0 || core.availablePower > 0) && core.suppliedPerMachine === requested / rdim / oneHour
    ? requested : core.suppliedPerMachine * rdim * oneHour);
  const compressorEnergy = wattHours(core.compressorPerMachine * rdim * oneHour);
  const cyclingEnergy = wattHours(core.cyclingPerMachine * rdim * oneHour);
  const auxiliaryEnergy = wattHours(core.auxiliaryPerMachine * rdim * oneHour);
  // ✅ Eq1327: Q_cef = Pabs_LR × Rdim, identical for the cooling mode (A 30065).
  const consumedEnergy = wattHours((core.compressorPerMachine + core.cyclingPerMachine + core.auxiliaryPerMachine) *
    rdim * oneHour);
  // ✅ Eq1332 heating « MIN(0 ; Pcomp_LR + Pcompma_LR − Pfou_LR) × Rdim », counted negatively; Eq1334 cooling
  // « (Pcomp_LR + Pcompma_LR + Pfou_LR) × Rdim », counted positively (A 30077). Exterior air; diagnostic only.
  const sourceExchangeEnergy = wattHours(mode === 'HEATING'
    ? Math.min(0, core.compressorPerMachine + core.cyclingPerMachine - core.suppliedPerMachine) * rdim * oneHour
    : (core.compressorPerMachine + core.cyclingPerMachine + core.suppliedPerMachine) * rdim * oneHour);
  for (const value of [suppliedEnergy, consumedEnergy, auxiliaryEnergy, sourceExchangeEnergy]) {
    if (!Number.isFinite(value)) throw new Error(`${LABEL} hourly energy result is non-finite.`);
  }
  return Object.freeze({
    mode, authorized, requestedEnergy: wattHours(requested), suppliedEnergy,
    // ✅ Eq1330 scales per-machine unmet demand; Eq1028 reconciles the group. The caller carries it (Eq1015).
    remainingEnergy: wattHours(requested - suppliedEnergy),
    // Diagnostic only: the unauthorised portion, already inside remainingEnergy.
    ineffectiveRequestEnergy: wattHours(authorized ? 0 : requested),
    consumedEnergy, compressorEnergy, cyclingEnergy, auxiliaryEnergy, sourceExchangeEnergy,
    idleOnly: core.suppliedPerMachine === 0 && core.auxiliaryPerMachine > 0,
    upstreamAirC: upstreamC as Celsius, downstreamAirC: downstreamC as Celsius,
    fullLoadPerformance: core.fullLoadPerformance, fullLoadAbsorbedPower: watts(core.fullLoadAbsorbedPower),
    fullLoadSuppliedPower: core.fullLoadSuppliedPower, availablePower: core.availablePower,
    outsideLimits: core.outsideLimits, loadingRatio: core.loadingRatio,
    compressorRuntimeFraction: core.compressorRuntimeFraction,
    // ✅ Eq1328: η_eff = COP_LR (heating) or EER_LR (cooling).
    effectivePerformance: suppliedEnergy > 0 ? suppliedEnergy / consumedEnergy : null,
    // Heating post (id_fonction 1) or cooling post (id_fonction 2, A 24545) on electricity (50).
    electricity: Object.freeze({ endUse: mode, sourceUse: mode === 'HEATING' ? 1 as const : 2 as const,
      carrier: 'ELECTRICITY' as const, sourceCarrier: 50 as const, energy: consumedEnergy }),
  });
}

function coolingCore(product: { readonly identicalMachines: number },
  mode: PreparedCoolingMode, requested: number, outdoor: number, indoor: number, authorized: boolean, idleShare: number, availableFraction = 1) {
  return calculateThermodynamicHourCore({ mode: 'COOLING', spec: AIR_AIR_COOLING_MATRIX, usefulPerformance: mode.usefulEer,
    absorbedPowerW: mode.absorbedPowerW, control: { idlePowerPerMachine: mode.idlePowerPerMachine,
      continuousMinimumLoadingRatio: mode.continuousMinimumLoadingRatio,
      continuousCopRatioAtMinimum: mode.continuousCopRatioAtMinimum },
    compressor: mode.compressor, limits: coolingLimitView(mode.limits), identicalMachines: product.identicalMachines,
    requestedEnergyIncludingCarry: requested, upstreamC: outdoor, downstreamC: indoor,
    availableFraction, authorized, idleShare });
}

/**
 * REQ-088. ✅ Annexe III §8.23.3.7, one hour of a mono-service cooling machine:
 * 1. Eq1405 θamont = θext; Eq1013 θaval,fr of the served group.
 * 2. Bilinear Figure 133 EER (Eq1288) and Pabs (Eq1286); §8.23.3.7.3 cooling limits.
 * 3. Eq1295 Q/Rdim; Eqs1298–1304 (ON_OFF) or 1305–1318 (VARIABLE) with EER_LR for COP_LR,
 *    Deq = 0,5 min and Dfou0 = 2 min (Typo_emetteur_fr = 4).
 * 4. Eq1324 Waux0 at zero load or outside limits, booked « qu'au cours de la saison de
 *    refroidissement si le générateur est mono-service refroidissement » (A 30021), i.e. while the
 *    cooling authorisation is on: Tableau 11 (A 3242–3246) prints « Aut_fr,pro … 1 | 0 | 0 | 1 » for
 *    seasons 1–4, « Autfr_pro … 1 : en saison de refroidissement » (A 16354), « Aut_fr,eff … 1 : le
 *    groupe est en saison de refroidissement » (A 65782) and Eq839 (A 19367) keeps the generation on
 *    while an Aut_fr,pro = 1 group is served; so the mixed season (4) is « saison de refroidissement ».
 * 5. Eq1327 Q_cef,fr; Eq1334 rejected heat, positive; unmet cooling is `remainingEnergy` (Eq1028) for
 *    the caller's Eq1015 carry, including a request outside the cooling season (the generator is
 *    disabled, A 23486), which is also flagged as `ineffectiveRequestEnergy` (diagnostic only).
 */
export function calculateAirToAirCoolingHour(product: PreparedAirToAirCooling, request: AirToAirCoolingHourRequest) {
  if (!product || product[preparedCoolingBrand] !== true || !request) throw new Error(`${LABEL} hour requires a prepared mono-service product and request.`);
  checkRequest(product, request);
  const requested = finite('requestedEnergyIncludingCarry', request.requestedEnergyIncludingCarry, 0);
  const outdoor = finite('outdoorAirC', request.outdoorAirC, -50, 100);
  const indoor = finite('indoorAirC', request.indoorAirC, -50, 100);
  const coolingAuthorized = authorisations(request.seasonType).cooling;
  const core = coolingCore(product, product.cooling, requested, outdoor, indoor, coolingAuthorized, coolingAuthorized ? 1 : 0);
  const cooling = modeOutputs('COOLING', core, requested, product.identicalMachines, outdoor, indoor, coolingAuthorized);
  return Object.freeze({ generatorId: product.generatorId, generationId: product.generationId, groupId: product.groupId,
    endHour: request.endHour, seasonType: request.seasonType, cooling, consumedEnergy: cooling.consumedEnergy });
}

/**
 * REQ-088. ✅ Annexe III §8.23.3.7, one hour of a reversible machine, one mode at a time:
 * - « il ne peut y avoir simultanément de chauffage et de refroidissement … le refroidissement est
 *   considéré comme prioritaire » (A 29597); « si … Qreq,fr(h) > 0 Wh, sa puissance
 *   Pfou_pc_brut(h) en mode chauffage est fixée à 0 W » (A 29750). A cooling request counts only
 *   when effective (Saison 1 or 4, A 18369).
 * - Waux,0 is common to both modes and booked once (A 30025–30028): inside the running mode's
 *   Pabs_LR (Eqs1303/1310/1317); otherwise at zero load or outside limits « pour le mode chauffage
 *   au cours de la saison de chauffage ou une saison mixte » and « pour le mode refroidissement, au
 *   cours de la saison de refroidissement »; not in mid-season. With the rule STANDBY_OF_COOLING_MODE (AMB-318) an hour
 *   that books it under cooling takes the power of the cooling mode. It is still booked once.
 * - Per mode, the reported request is `remainingEnergy` (Eq1028, the caller's Eq1015 carry), including a
 *   request of a mode not authorised this hour, which `ineffectiveRequestEnergy` also flags (diagnostic).
 */
export function calculateAirToAirReversibleHour(product: PreparedAirToAirReversible, request: AirToAirReversibleHourRequest) {
  if (!product || product[preparedReversibleBrand] !== true || !request) throw new Error(`${LABEL} hour requires a prepared reversible product and request.`);
  checkRequest(product, request);
  const heatingRequested = finite('heatingRequestIncludingCarry', request.heatingRequestIncludingCarry, 0);
  const coolingRequested = finite('coolingRequestIncludingCarry', request.coolingRequestIncludingCarry, 0);
  const outdoor = finite('outdoorAirC', request.outdoorAirC, -50, 100);
  const heatingIndoor = finite('heatingIndoorAirC', request.heatingIndoorAirC, -50, 100);
  const coolingIndoor = finite('coolingIndoorAirC', request.coolingIndoorAirC, -50, 100);
  const season = request.seasonType;
  const authorized = authorisations(season);
  const coolingCalled = authorized.cooling && coolingRequested > 0, left = timeLeftForRooms(request.hotWaterTime);
  const coolingResult = coolingCore(product, product.cooling, coolingRequested, outdoor, coolingIndoor, authorized.cooling,
    season === 'COOLING' ? left.heating : 0, left.cooling);
  // Eqs. 1325 and 1326: beside hot water, the power at rest counts for the rest of the hour, also while the machine changes over.
  // AMB-163: in a mixed season, an unmet cooling request leaves the standby electricity under heating.
  const heatingIdleShare = (season === 'HEATING' || season === 'MIXED') && coolingResult.suppliedPerMachine === 0 ? left.heating : 0;
  const heatingResult = calculateThermodynamicHourCore({ mode: 'HEATING', spec: AIR_AIR_HEATING_MATRIX,
    usefulPerformance: product.heating.usefulCop, absorbedPowerW: product.heating.absorbedPowerW,
    control: { idlePowerPerMachine: product.idlePowerPerMachine,
      continuousMinimumLoadingRatio: product.heating.continuousMinimumLoadingRatio,
      continuousCopRatioAtMinimum: product.heating.continuousCopRatioAtMinimum },
    compressor: product.heating.compressor, limits: heatingLimitView(product.heating.limits),
    identicalMachines: product.identicalMachines, requestedEnergyIncludingCarry: heatingRequested,
    upstreamC: outdoor, downstreamC: heatingIndoor,
    availableFraction: coolingCalled ? 0 : left.heating, authorized: authorized.heating, idleShare: heatingIdleShare });
  const rdim = product.identicalMachines;
  const heating = modeOutputs('HEATING', heatingResult, heatingRequested, rdim, outdoor, heatingIndoor, authorized.heating);
  const cooling = modeOutputs('COOLING', coolingResult, coolingRequested, rdim, outdoor, coolingIndoor, authorized.cooling);
  if (heating.auxiliaryEnergy > 0 && cooling.auxiliaryEnergy > 0) {
    throw new Error(`${LABEL} reversible hour booked Waux0 in both modes; A 30025 books it for one mode only.`);
  }
  const activeMode = cooling.suppliedEnergy > 0 ? 'COOLING' as const : heating.suppliedEnergy > 0 ? 'HEATING' as const : null;
  const idleBookedMode = activeMode !== null ? null : heating.auxiliaryEnergy > 0 ? 'HEATING' as const
    : cooling.auxiliaryEnergy > 0 ? 'COOLING' as const : null;
  return Object.freeze({ generatorId: product.generatorId, generationId: product.generationId, groupId: product.groupId,
    endHour: request.endHour, seasonType: season, coolingCalled, activeMode, idleBookedMode, heating, cooling,
    consumedEnergy: wattHours(heating.consumedEnergy + cooling.consumedEnergy) }); // ✅ Eq1336.
}

/** Result of one mono-service cooling hour (REQ-088). */
export type AirToAirCoolingHourResult = ReturnType<typeof calculateAirToAirCoolingHour>;
/** Result of one reversible hour, both modes (REQ-088). */
export type AirToAirReversibleHourResult = ReturnType<typeof calculateAirToAirReversibleHour>;
