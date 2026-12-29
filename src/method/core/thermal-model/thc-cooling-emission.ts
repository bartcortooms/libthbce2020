/**
 * REQ-089: the equivalent cooling emitter of a cooled residential Th-C group, one full-share
 * non-ducted air emitter (the indoor units of an air/air split) on the fictitious id_type 0 network.
 *
 * ✅ Annexe III §8.1.3.1.3 Tableau 84 (A 18066–18086), §8.1.3.1.4 Tableau 86 (A 18104–18108),
 * §8.1.3.1.6 Tableau 87 (A 18126–18157), §8.1.3.1.7 Psd (A 18170–18174), Eqs796–798 (A 18176–18215).
 * AMB-064: an emitter declared with local fans (Gest_VCV > 0) is refused, never simulated without
 * its dehumidification.
 */
import { type KelvinDifference, kelvinDifference } from '../../utils/units.js';
import { COOLED_FLOOR_CONVECTIVE_SHARE } from '../generation/ground-cooling.js';
import { assessNonDuctedAirServedAreaEntries, type DhEmitterCeilingBand } from './dh-heating-emission.js';

/**
 * The §8.1.3.1.6 status of the cooling temporal variation δθvt_fr, in the method's negative
 * convention (« en froid, le paramètre de la méthode δθvt_fr est définie négativement », A 18145).
 */
export type ThCCoolingTemporalControl =
  | { readonly status: 'SOURCE_DEFAULT'; readonly shutoff: 'TOTAL_SHUTOFF' | 'NO_TOTAL_SHUTOFF' }
  /** Certified value, negative convention; « ne peut être supérieure à (−0,4 K) » (A 18141). */
  | { readonly status: 'CERTIFIED'; readonly variationK: KelvinDifference }
  /** Justified value, negative convention; the method adds « (−0.5K) en mode froid » (A 18143). */
  | { readonly status: 'JUSTIFIED'; readonly measuredVariationK: KelvinDifference };

/** REQ-089: the sole full-share cooling emitter of the group (the split's indoor units). */
export interface ThCSingleAirCoolingEmitterInput {
  readonly kind: 'SINGLE_NON_DUCTED_AIR_COOLING';
  /**
   * ✅ Tableau 84 class, declared: the blown-air indoor units of a split are « Classe B : diffusion
   * d'air, émetteur avec brassage de l'air ambiant, poutres climatiques » (A 18078). Class A (« plancher
   * froid, système à déplacement d'air ») and class C (« plafond rafraîchissant, autres cas », A 18079,
   * a residual outside A and B) are refused.
   */
  readonly spatialClass: 'B';
  readonly ceilingBand: DhEmitterCeilingBand;
  readonly temporalControl: ThCCoolingTemporalControl;
  /** ✅ Eq. 796. This model requires Rat_s_fr = Rat_t_fr = 1. */
  readonly servedAreaRatio: 1;
  readonly servedEnergyRatio: 1;
  /** §8.2.3: every room of the group is served by the split's indoor units. */
  readonly complementaryEmitters: 'NONE';
  /**
   * AMB-064 (R2): Gest_VCV = 0. « La présence de ventilateurs locaux est signalée par : Gest_VCV > 0 »
   * (A 18438); an emitter with local fans dehumidifies (A 18640) and is refused until a
   * dehumidification kernel exists. The split's fans are inside Pabs (§8.26.1, REQ-084).
   */
  readonly localFans: 'NONE';
  /** §8.1.3.1.5 Eq795 applies to emitters integrated into walls or floors; an air unit has none. */
  readonly backLoss: 'NONE';
  /**
   * REQ-084. Declare the area served by each indoor unit in m², partitioning A_gr.
   * 🔧 Declaration-consistency convention, not a text rule: §8.2 concerns « émetteurs de chauffage » (A 18718), so no
   * text requires a cooling list. It is required so that the cooled group is covered (the entries sum to the group
   * area); for a reversible split it must equal the heating emitter's list (the same indoor units, REQ-089 cooled-group
   * admission); it is not capped (A 18754 says « chauffer »; the reversible split is capped through its heating list).
   */
  readonly servedAreasM2: readonly number[];
}

/** A floor that cools the whole group with cold water, the same that heats it. It takes no moisture out of the air (AMB-351). */
export interface ThCCooledFloorEmitterInput {
  readonly kind: 'COOLED_FLOOR';
  readonly ceilingBand: DhEmitterCeilingBand;
  readonly temporalControl: ThCCoolingTemporalControl;
  /** `Per_dos`, 0 to below 1: the part lost behind the floor (Eq. 795), the same as in heating. */
  readonly backLossFraction: number;
}
export type ThCCoolingEmitterInput = ThCSingleAirCoolingEmitterInput | ThCCooledFloorEmitterInput;

/** The resolved equivalent cooling emitter (Eq798 with Rat_eff_fr = 1). */
export interface ThCCoolingEmitter {
  /** ✅ Tableau 86 « Soufflage d'air froid (ventilo-convecteurs...) | 0.95 », and 0.20 for a cooled floor. */
  readonly convectiveFraction: number;
  /** ✅ §8.1.3.1.7 « La valeur conventionnellement retenue est de 0.5 ». */
  readonly sensorAirFraction: number;
  /** ✅ Tableau 84 δθvs_fr (K), ≥ 0. */
  readonly spatialVariation: KelvinDifference;
  /** ✅ §8.1.3.1.6 δθvt_fr (K): ≤ −0.4 (certified), measured − 0.5 (justified) or −1.8/−2.0 (Tableau 87). */
  readonly temporalVariation: KelvinDifference;
  /** ✅ Eqs796–797: one emitter, Rat_fr = Rat_s_fr × Rat_t_fr = 1, Rat_eff_fr = 1/1. */
  readonly effectiveShare: 1;
  /** Eq. 795. Only a floor has a loss behind it. */
  readonly backLossFraction: number;
}

/**
 * @source ✅ Tableau 84 (A 18080–18086): rows A/B/C, columns « moins de 4 mètres », « 4 à moins de 6 »,
 * « 6 à moins de 8 », « plus de 8 »: A 0 | 0.4 | 0.8 | 1.2; B 0 | 0.2 | 0.4 | 0.6; C 0 | 0 | 0 | 0.
 */
export const THC_COOLING_SPATIAL_VARIATIONS: Readonly<Record<'A' | 'B' | 'C', readonly number[]>> = Object.freeze({
  A: Object.freeze([0, 0.4, 0.8, 1.2]), B: Object.freeze([0, 0.2, 0.4, 0.6]), C: Object.freeze([0, 0, 0, 0]),
});
/**
 * @source 🔧 Engineering zero-based column indices 0–3 for the four caller-declared ceiling bands of
 * Annexe III §8.1.3.1.3 Table84 (A18081–18086). These are array positions, not spatial variations in K.
 * No numeric ceiling-to-band classifier or resolution of the printed exactly-8-metre boundary is
 * supplied.
 */
const CEILING_COLUMNS: Readonly<Record<DhEmitterCeilingBand, number>> = {
  BELOW_4: 0, FROM_4_TO_BELOW_6: 1, FROM_6_TO_BELOW_8: 2, ABOVE_8: 3,
};
/** @source ✅ Tableau 86 (A 18106): « Soufflage d'air froid (ventilo-convecteurs...) | 0.95 ». */
export const THC_BLOWN_COLD_AIR_CONVECTIVE_FRACTION = 0.95;
/** @source ✅ §8.1.3.1.7 (A 18174): Psd 0.5 « quelques soient les configurations de régulateurs ». */
export const THC_COOLING_SENSOR_AIR_FRACTION = 0.5;
/** @source ✅ Tableau 87 (A 18152–18155) cooling rows: no total shutoff −2.0 K, total shutoff −1.8 K. */
export const THC_COOLING_DEFAULT_TEMPORAL_VARIATIONS = Object.freeze({ NO_TOTAL_SHUTOFF: -2.0, TOTAL_SHUTOFF: -1.8 });
/** @source ✅ §8.1.3.1.6 (A 18141): a certified cooling value « ne peut être supérieure à (−0,4 K) ». */
export const THC_COOLING_CERTIFIED_UPPER_BOUND_K = -0.4;
/** @source ✅ §8.1.3.1.6 (A 18143): the justified value is augmented by « (−0.5K) en mode froid ». */
export const THC_COOLING_JUSTIFIED_INCREMENT_K = -0.5;

/** The closed key set of the emitter and of each temporal-control status. */
/**
 * @source 🔧 REQ-089/084. Declare full service shares, emitter class, controls,
 * exclusions and the list of served areas. The list checks coverage. AMB-064
 * documents the provisional exclusion of local fans and latent loads.
 */
export const THC_AIR_COOLING_EMITTER_KEYS: readonly (keyof ThCSingleAirCoolingEmitterInput)[] = Object.freeze(['kind',
  'spatialClass', 'ceilingBand', 'temporalControl', 'servedAreaRatio', 'servedEnergyRatio', 'complementaryEmitters',
  'localFans', 'backLoss', 'servedAreasM2']);
/**
 * @source 🔧 Engineering branch-specific key contract for SOURCE_DEFAULT, CERTIFIED and JUSTIFIED
 * (REQ-089), representing the alternatives in Annexe III §8.1.3.1.6/Table87 (A18138–18157). Each branch
 * admits status and only its own shutoff or value key. Cooling variations use a negative sign.
 */
export const THC_COOLING_TEMPORAL_CONTROL_KEYS: Readonly<Record<ThCCoolingTemporalControl['status'], readonly string[]>> =
  Object.freeze({ SOURCE_DEFAULT: ['status', 'shutoff'], CERTIFIED: ['status', 'variationK'],
    JUSTIFIED: ['status', 'measuredVariationK'] });

/** Typed refusal of a cooling-emitter declaration at its relative path (`.localFans`, `.temporalControl.x`). */
export class ThCCoolingEmitterDeclarationError extends Error {
  constructor(readonly inputPath: string, readonly kind: 'MISSING_INPUT' | 'UNSUPPORTED_SCOPE' | 'INVALID_DECLARATION',
    message: string) {
    super(`Cooling emitter ${inputPath}: ${message}`);
    this.name = 'ThCCoolingEmitterDeclarationError';
  }
}
const refuse = (path: string, kind: ThCCoolingEmitterDeclarationError['kind'], message: string) =>
  new ThCCoolingEmitterDeclarationError(path, kind, message);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function strayTemporalKeys(control: unknown): ThCCoolingEmitterDeclarationError[] {
  if (!isRecord(control) || typeof control.status !== 'string' || !Object.hasOwn(THC_COOLING_TEMPORAL_CONTROL_KEYS, control.status)) return [];
  const allowed = THC_COOLING_TEMPORAL_CONTROL_KEYS[control.status as ThCCoolingTemporalControl['status']];
  return Object.keys(control).filter(key => !allowed.includes(key)).map(key => refuse(`.temporalControl.${key}`,
    'INVALID_DECLARATION', `undeclared key for temporal status ${String(control.status)}; no operand of another status is ignored.`));
}

const COOLED_FLOOR_KEYS: readonly string[] = ['kind', 'ceilingBand', 'temporalControl', 'backLossFraction'] satisfies (keyof ThCCooledFloorEmitterInput)[];
/** What is wrong with a cooled floor. Its class (A), its share to the air and that of its thermostat follow from what it is. */
export function assessCooledFloorEmitter(value: Record<string, unknown>): readonly ThCCoolingEmitterDeclarationError[] {
  const stray = [...Object.keys(value).filter(key => !COOLED_FLOOR_KEYS.includes(key)).map(key => refuse(`.${key}`, 'INVALID_DECLARATION', 'A cooled floor has no such field.')),
    ...strayTemporalKeys(value.temporalControl)];
  if (stray.length > 0) return stray;
  if (typeof value.ceilingBand !== 'string' || !Object.hasOwn(CEILING_COLUMNS, value.ceilingBand)) return [refuse('.ceilingBand', 'INVALID_DECLARATION', 'Give the height of the ceiling (Tableau 84).')];
  const loss = value.backLossFraction;
  if (typeof loss !== 'number' || !(loss >= 0 && loss < 1)) return [refuse('.backLossFraction', 'INVALID_DECLARATION', 'Give the part lost behind the floor (Per_dos), from 0 to below 1.')];
  const temporal = temporalIssue(value.temporalControl);
  return temporal === undefined ? [] : [temporal];
}

/**
 * Every refusal of the first failing stage, each at its own relative path: all stray keys at every
 * level; else the AMB-064 local-fan refusal; else the first scope or value refusal. Empty admits.
 * Nothing is defaulted.
 */
export function assessThCCoolingEmitter(value: unknown): readonly ThCCoolingEmitterDeclarationError[] {
  if (!isRecord(value)) {
    return [refuse('', value === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      'Declare the group cooling emitter explicitly; it has no conventional value.')];
  }
  const stray = Object.keys(value).filter(key => !(THC_AIR_COOLING_EMITTER_KEYS as readonly string[]).includes(key))
    .map(key => refuse(`.${key}`, 'INVALID_DECLARATION', 'undeclared key; no emitter operand of another branch is ignored.'));
  const control = value.temporalControl;
  stray.push(...strayTemporalKeys(control));
  if (stray.length > 0) return stray;
  // AMB-064 (R2): an emitter with local fans (Gest_VCV > 0) is refused, not simulated without its latent load.
  if (value.localFans !== 'NONE') {
    return [refuse('.localFans', value.localFans === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
      'AMB-064 and AMB-262: declare localFans NONE. The fans of units without ducts are inside the power of the machine (§8.26.1), and ' +
      'those of ducted units are declared with a reversible machine, in generator.indoorFans.')];
  }
  if (value.kind !== 'SINGLE_NON_DUCTED_AIR_COOLING') {
    return [refuse('.kind', value.kind === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
      'Only the sole non-ducted air cooling emitter of an air/air split (SINGLE_NON_DUCTED_AIR_COOLING) is admitted.')];
  }
  for (const key of ['servedAreaRatio', 'servedEnergyRatio'] as const) {
    if (value[key] !== 1) {
      return [refuse(`.${key}`, value[key] === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
        'Only a full-share cooling emitter (Rat_s_fr = Rat_t_fr = 1) is admitted; the group-need scaling of a partly cooled house is not printed.')];
    }
  }
  if (value.complementaryEmitters !== 'NONE') {
    return [refuse('.complementaryEmitters', value.complementaryEmitters === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
      'Mixed cooling emission is outside this slice; declare complementaryEmitters NONE.')];
  }
  if (value.backLoss !== 'NONE') {
    return [refuse('.backLoss', value.backLoss === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
      'An air emitter has no back loss (Eq795 applies to integrated emitters); declare backLoss NONE.')];
  }
  if (value.spatialClass !== 'B') {
    return [refuse('.spatialClass', value.spatialClass === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_SCOPE',
      'A non-ducted air cooling emitter is Tableau 84 « Classe B : diffusion d\'air, émetteur avec brassage de l\'air ambiant » ' +
      '(A 18078); « Classe C : plafond rafraîchissant, autres cas » (A 18079) and class A are refused.')];
  }
  if (typeof value.ceilingBand !== 'string' || !Object.hasOwn(CEILING_COLUMNS, value.ceilingBand)) {
    return [refuse('.ceilingBand', value.ceilingBand === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      'Declare the Tableau 84 ceiling-height column explicitly.')];
  }
  const temporal = temporalIssue(control);
  if (temporal !== undefined) return [temporal];
  return assessNonDuctedAirServedAreaEntries(value.servedAreasM2, 'COOLING')
    .map(issue => refuse(`.servedAreasM2${issue.inputPath}`, issue.kind, issue.message));
}

function temporalIssue(control: unknown): ThCCoolingEmitterDeclarationError | undefined {
  if (!isRecord(control)) {
    return refuse('.temporalControl', control === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      'Declare the §8.1.3.1.6 temporal status explicitly (SOURCE_DEFAULT, CERTIFIED or JUSTIFIED).');
  }
  switch (control.status) {
    case 'SOURCE_DEFAULT':
      return control.shutoff === 'TOTAL_SHUTOFF' || control.shutoff === 'NO_TOTAL_SHUTOFF' ? undefined
        : refuse('.temporalControl.shutoff', control.shutoff === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
          'The Tableau 87 default requires the actual total-shutoff ability of the regulator/emitter pair.');
    case 'CERTIFIED':
      return typeof control.variationK === 'number' && Number.isFinite(control.variationK) &&
        control.variationK <= THC_COOLING_CERTIFIED_UPPER_BOUND_K ? undefined
        : refuse('.temporalControl.variationK', control.variationK === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
          'A certified cooling variation is declared negatively and « ne peut être supérieure à (−0,4 K) »; a positively stated certificate is entered as its opposite by the caller.');
    case 'JUSTIFIED':
      return typeof control.measuredVariationK === 'number' && Number.isFinite(control.measuredVariationK) &&
        control.measuredVariationK <= 0 ? undefined
        : refuse('.temporalControl.measuredVariationK', control.measuredVariationK === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
          'A justified cooling variation is declared negatively (≤ 0 K); a positively stated test value is entered as its opposite by the caller.');
    default:
      return refuse('.temporalControl.status', control.status === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
        'Declare the temporal status as SOURCE_DEFAULT, CERTIFIED or JUSTIFIED.');
  }
}

/**
 * REQ-089. @source ✅ Tableaux 84/86/87, §8.1.3.1.7, Eqs796–798: the equivalent cooling emitter of
 * one full-share emitter is that emitter (Rat_eff_fr = 1): Pem_eq_fr = 0.95, Psd_eq_fr = 0.5,
 * δθvs_eq_fr from Tableau 84 and δθvt_eq_fr from its §8.1.3.1.6 status. Throws the first refusal.
 */
export function resolveThCCoolingEmitter(input: ThCCoolingEmitterInput): ThCCoolingEmitter {
  const floor = input?.kind === 'COOLED_FLOOR';
  const refused = floor ? assessCooledFloorEmitter({ ...input }) : assessThCCoolingEmitter(input);
  if (refused.length > 0) throw refused[0];
  const control = input.temporalControl;
  const temporal = control.status === 'SOURCE_DEFAULT' ? THC_COOLING_DEFAULT_TEMPORAL_VARIATIONS[control.shutoff]
    : control.status === 'CERTIFIED' ? control.variationK
      : control.measuredVariationK + THC_COOLING_JUSTIFIED_INCREMENT_K;
  // Tableau 84: a cooled floor is of class A. Tableau 86: it gives 0.20 of its cold to the air.
  return Object.freeze({ convectiveFraction: floor ? COOLED_FLOOR_CONVECTIVE_SHARE : THC_BLOWN_COLD_AIR_CONVECTIVE_FRACTION,
    sensorAirFraction: THC_COOLING_SENSOR_AIR_FRACTION,
    spatialVariation: kelvinDifference(THC_COOLING_SPATIAL_VARIATIONS[floor ? 'A' : input.spatialClass][CEILING_COLUMNS[input.ceilingBand]]),
    temporalVariation: kelvinDifference(temporal), effectiveShare: 1 as const, backLossFraction: floor ? input.backLossFraction : 0 });
}
