import { resolveManualLogComplementaryEmission, type ManualLogComplementaryEmitterInput } from './manual-log-heating-emission.js';
import { isAirUnitWithHeaters, resolveAirUnitWithHeaters, type AirUnitsAndHeatersEmitterInput } from './air-unit-with-heaters.js';
import { captureOwnData } from '../own-data.js';
import { partitionGroupEnergy } from '../../utils/energy-partition.js';
import type { DirectJouleGenerator } from '../generation/direct-joule.js';
/** REQ-048. Resolve heating emission for one Th-D group and hour. */
import {
  type Kelvin, type KelvinDifference, type Watts, type WattHours,
  kelvin, kelvinDifference, kelvinToCelsius, watts, wattHours,
} from '../../utils/units.js';
import {
  calculateDhGroupThermalStep,
  type DhGroupThermalStepInput, type DhGroupThermalStepResult,
} from './dh-group-thermal-step.js';
import { requireDhTemperature } from './dh-inertia.js';
import { COOLED_FLOOR_CONVECTIVE_SHARE, COOLED_FLOOR_SENSOR_AIR_SHARE, type GroundCoolingHour, type GroundCoolingOffer } from '../generation/ground-cooling.js';
import { coolRoomsWithGround } from './ground-cooling-demand.js';

/** Annexe III §8.1.3.1.4, Table 85. */
export type DhHeatingConvectionCategory =
  | 'AIR_HEATING' | 'WALL_RADIANT' | 'FLOOR_OR_LOW_TEMPERATURE_RADIANT'
  | 'WALL_OR_CEILING_PANELS' | 'CEILING_OR_INFRARED';
export type DhHeatingSpatialClass = 'A' | 'B1' | 'B2' | 'B3' | 'C';
/** Authored Table 82 column; this API does not infer a band from geometry. */
export type DhEmitterCeilingBand = 'BELOW_4' | 'FROM_4_TO_BELOW_6' | 'FROM_6_TO_BELOW_8' | 'ABOVE_8';

/** Id_detection_presence of Annexe III Tableau 81. */
export type DhPresenceDetection = 'NONE' | 'ROOM_BY_ROOM';
/** @source ✅ Annexe III §8.1.2 Tableau 81, p. 508: conventional change of the heating setpoint through presence detection, K. */
const PRESENCE_CORRECTION_K: Readonly<Record<DhPresenceDetection, number>> = { NONE: 0, ROOM_BY_ROOM: -0.15 };

export interface DhSingleJouleEmitterInput {
  /** One conventional full-share Joule emitter (Tables 82/85 cells are declared, never inferred). */
  readonly kind: 'CONVENTIONAL_SINGLE_JOULE';
  readonly convectionCategory: DhHeatingConvectionCategory;
  /** AMB-279: Pem_conv_ch of Tableau 81, from 0 to 1, when the product has a value of its own. It replaces the one that Tableau 85 gives for the category. */
  readonly convectiveShare?: number;
  readonly spatialClass: DhHeatingSpatialClass;
  readonly ceilingBand: DhEmitterCeilingBand;
  /**
   * REQ-048 / REQ-104 (§8.1.3.1.6): the bare shutoff string is the original Tableau 87 default election
   * (1.8 / 2.0 K); the status record admits the same three branches as every other heating emitter, with
   * the Joule certified floor of 0.2 K.
   */
  readonly temporalControl: DhTable88Shutoff | DhHeatingTemporalControl;
  readonly servedAreaRatio: 1;
  readonly servedEnergyRatio: 1;
  /** AMB-183: ROOM_BY_ROOM when the heating of every room goes down within 15 minutes after the last person leaves it (p. 520). */
  readonly presenceDetection: DhPresenceDetection;
  readonly localFans: 'NONE';
  readonly backLoss: 'NONE';
  /** AMB-205: heaters of other kinds in other rooms, on the same generator. The heaters above serve the rest of the floor. */
  readonly otherHeaters?: readonly OtherElectricHeaters[];
}
export interface OtherElectricHeaters extends Pick<DhSingleJouleEmitterInput, 'convectionCategory' | 'convectiveShare' | 'spatialClass' | 'ceilingBand' | 'temporalControl' | 'presenceDetection'> {
  /** Their part of the floor area of the group, above 0 and below 1. */
  readonly servedAreaRatio: number;
}

/** REQ-066: one full-share water floor; the control status and back boundary are authored. */
export interface DhSingleUnderfloorEmitterInput {
  readonly kind: 'SINGLE_HYDRONIC_UNDERFLOOR';
  /** REQ-072: actual floor identity, required by the later-edition derived-slab public route. */
  readonly integratedFloorId?: string;
  /** §8.23.2: HP emitter inertia is distinct from building RC inertia. */
  readonly floorInertia: 'BUILDING_INTEGRATED_STRONG' | 'LOW_INERTIA';
  readonly ceilingBand: DhEmitterCeilingBand;
  readonly temporalControl: DhHeatingTemporalControl;
  readonly servedAreaRatio: 1;
  readonly servedEnergyRatio: 1;
  readonly presenceDetection: 'NONE';
  readonly localFans: 'NONE';
  readonly backLoss: FloorBackLoss;
  /** AMB-630: heated floors with another back, such as those upstairs, on the same circuit. The floor above serves the rest of the area. */
  readonly otherFloors?: readonly OtherHeatedFloor[];
  /** AMB-635: radiators in the other rooms, on a circuit of their own. The heated floors then serve only what is left of the area. */
  readonly radiators?: RadiatorsBesideFloor;
}
/** Radiators with water in the rooms that the heated floor does not serve. */
export interface RadiatorsBesideFloor extends Pick<DhSingleHydronicRadiatorEmitterInput, 'spatialClass' | 'classOfOtherEmitters' | 'ceilingBand' | 'temporalControl'> {
  /** Rat_s: the part of the floor area that they heat, of the area that the floors and the radiators serve together. Above 0 and below 1. */
  readonly servedAreaRatio: number;
}
/** What lies behind a heated floor: a place that takes heat from it (Eq. 795), or heated rooms. */
export type FloorBackLoss = { readonly boundary: 'EXTERIOR_OR_UNHEATED'; readonly internalResistanceM2KPerW: number;
  readonly equivalentFloorUValueWPerM2K: number } | { readonly boundary: 'HEATED_ADJACENT' };
export interface OtherHeatedFloor {
  /** The part of the floor area that this floor heats, of the area that the heated floors serve together. Above 0 and below 1. */
  readonly servedAreaRatio: number;
  readonly backLoss: FloorBackLoss;
}
/**
 * REQ-084: the indoor units of one non-ducted air/air heat pump as the group's sole,
 * full-share heating emitter. §8.2.3 mixed emission (any complementary emitter, even in a
 * bathroom) is outside this declaration and refused by `complementaryEmitters: 'NONE'`.
 */
export interface DhSingleAirEmitterInput {
  readonly kind: 'SINGLE_NON_DUCTED_AIR';
  /**
   * ✅ Table 82 row, declared by the caller: « Classe B2 : diffusion d'air … » or « Classe C : autres cas ».
   * The text admits every class (A 18036). This declaration supports B2 and C.
   */
  readonly spatialClass: 'B2' | 'C';
  readonly ceilingBand: DhEmitterCeilingBand;
  readonly temporalControl: DhHeatingTemporalControl;
  readonly servedAreaRatio: 1;
  readonly servedEnergyRatio: 1;
  /** §8.2.1/§8.2.3: every room of the group, bathrooms included, is served by the air units. */
  readonly complementaryEmitters: 'NONE';
  /** AMB-278: ROOM_BY_ROOM when every room of the units goes down within 15 minutes after the last person leaves it (p. 520). */
  readonly presenceDetection: DhPresenceDetection;
  /** §8.26.1 / §8.25 (A 33904): indoor-unit fans are inside the heat pump Pabs; a local fan would double-count. */
  readonly localFans: 'NONE';
  readonly backLoss: 'NONE';
  /**
   * REQ-084. For each indoor emission unit, declare its served area S_A + S_B (A 18913) in m² using
   * the group-area basis (the « surface utile » of A_gr on which Rat_s is defined, A 18770), so that the entries partition
   * the group area. 🔧 Section 8.2.3.1 does not identify the area basis for
   * the 100 m² limit (A 18754). The gas system rule uses « surface réelle des locaux »
   * (A 18914). Check each declared unit against the limit in the group-area
   * basis while retaining a single full-share emitter for the thermal calculation.
   */
  readonly servedAreasM2: readonly number[];
}
/**
 * REQ-096: one full-share set of hot-water radiators on a type-1 hydraulic group network, as the
 * sole heating emitter of the group. Table 85 fixes its convective share (« Emetteurs muraux
 * rayonnants (panneaux rayonnants, radiateur à eau chaude...) | 0.70 », A 18097); the Table 82
 * class and Table 87 temporal status are declared. Radiators have no floor back loss
 * under Eq. 795. This model excludes local fans and presence detection.
 */
export interface DhSingleHydronicRadiatorEmitterInput {
  readonly kind: 'SINGLE_HYDRONIC_RADIATOR';
  /**
   * ✅ Table 82 row, declared. The text leans B3: Table 85 lists « radiateur à eau chaude » under
   * « Emetteurs muraux rayonnants » (A 18097, J 22044), class B3 is « émetteurs rayonnants (autres que
   * plancher), plafond chauffant » (A 18044, J 21991), and §16.14 pairs « Typologie_Emetteur_Chau | 2 :
   * Emetteurs muraux rayonnants » with « Classe_Variation_Spatiale | 4 : Classe B3 » (A 64499–64501), though
   * that block is the Q.rad Titre V (A 64497), one electric product, so it is weak evidence.
   * C « autres cas » (A 18045) stays admitted because the class is a declared caller choice: « La méthode
   * de calcul ThC offre deux possibilités … le choix d'une classe A, B (déclinée en B1, B2 et B3) ou C »
   * (A 18034–18036, J 21981–21983). A, B1 and B2 name other emitters. A is refused, and B1 and B2 without `classOfOtherEmitters`.
   */
  readonly spatialClass: 'B1' | 'B2' | 'B3' | 'C';
  /** AMB-331: the class is B1 or B2, which the text lists for blown air, because a study chose it so. */
  readonly classOfOtherEmitters?: true;
  readonly ceilingBand: DhEmitterCeilingBand;
  /** Table 87 default, certified (≥ 0,4 K) or justified (+0,5 K); the status is declared. */
  readonly temporalControl: DhHeatingTemporalControl;
  readonly servedAreaRatio: 1;
  readonly servedEnergyRatio: 1;
  readonly presenceDetection: 'NONE';
  readonly localFans: 'NONE';
  readonly backLoss: 'NONE';
}
export type DhSingleHeatingEmitterInput = DhSingleJouleEmitterInput | DhSingleUnderfloorEmitterInput | DhSingleAirEmitterInput |
  DhSingleHydronicRadiatorEmitterInput | WaterWithElectricEmitterInput | AirUnitsAndHeatersEmitterInput | PairedJouleTowelEmitterInput | PelletComplementaryEmitterInput | ManualLogComplementaryEmitterInput;
/** The two emitters a shared air/water heat pump's type-1 group network may serve (REQ-066, REQ-096). */
export type DhSharedHpHydronicEmitterInput = DhSingleUnderfloorEmitterInput | DhSingleHydronicRadiatorEmitterInput;
/** What the shared double-service heat pump's group may emit with: its hydronic emitter, alone or beside an electric one. */
export type DhSharedHpGroupEmitterInput = DhSharedHpHydronicEmitterInput | RadiatorsWithElectricEmitterInput;

/** Their part of the floor area of the group, above 0 and below that of all electric emitters together. */
export type ElectricHeatersBesideRadiators = Omit<OtherElectricHeaters, 'presenceDetection'>;

/**
 * AMB-089: hot-water radiators in most rooms and one electric emitter in the others (§8.2.2 « émission
 * mixte »). The radiators serve the floor area that the electric emitter does not.
 */
export interface RadiatorsWithElectricEmitterInput {
  readonly kind: 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER';
  readonly groupId: string;
  readonly radiators: Pick<DhSingleHydronicRadiatorEmitterInput, 'spatialClass' | 'classOfOtherEmitters' | 'ceilingBand' | 'temporalControl'>;
  readonly electric: {
    readonly emitterId: string;
    readonly convectionCategory: DhHeatingConvectionCategory;
    readonly convectiveShare?: number;
    readonly spatialClass: DhHeatingSpatialClass;
    readonly ceilingBand: DhEmitterCeilingBand;
    readonly temporalControl: DhHeatingTemporalControl;
    /** Rat_s: floor area served by this emitter over the area of the group, strictly between 0 and 1. With `otherHeaters` it counts theirs too. */
    readonly servedAreaRatio: number;
    /** AMB-277: electric heaters of other kinds in some of these rooms, on the same generator. The emitter above serves the rest of them. */
    readonly otherHeaters?: readonly ElectricHeatersBesideRadiators[];
    /** The emitter's only generator, in a generation of its own on a lossless fictitious network. */
    readonly generator: DirectJouleGenerator;
    readonly source: string;
  };
}

/** AMB-349: a heated floor in most rooms and electric heaters, such as towel rails, in the others. The floor serves the area that they do not. */
export interface FloorWithElectricEmitterInput {
  readonly kind: 'HYDRONIC_UNDERFLOOR_AND_ELECTRIC_EMITTER';
  readonly groupId: string;
  readonly floor: DhSingleUnderfloorEmitterInput;
  readonly electric: RadiatorsWithElectricEmitterInput['electric'];
}
export type WaterWithElectricEmitterInput = RadiatorsWithElectricEmitterInput | FloorWithElectricEmitterInput;
/** Every emission through water that the calculation of an hour takes, alone or beside electric heaters. */
export type DhWaterGroupEmitterInput = DhSharedHpHydronicEmitterInput | WaterWithElectricEmitterInput | EmittersOfUnlikeHomesInput;

/** AMB-372: the radiators of the homes on the first boiler, and what heats the other homes of the group. The engines make it from the installation. */
export interface EmittersOfUnlikeHomesInput {
  readonly kind: 'EMITTERS_OF_UNLIKE_HOMES';
  readonly groupId: string;
  readonly radiators: DhSingleHydronicRadiatorEmitterInput;
  /** Rat_s of these radiators. That of the others makes the sum 1. */
  readonly servedAreaRatio: number;
  readonly others: readonly { readonly servedAreaRatio: number; readonly emitter: DhSingleHydronicRadiatorEmitterInput | DhSingleJouleEmitterInput }[];
}
const ofUnlikeHomes = (emitter: { readonly kind: string } | undefined): emitter is EmittersOfUnlikeHomesInput => emitter?.kind === 'EMITTERS_OF_UNLIKE_HOMES';
const withElectric = (emitter: { readonly kind: string } | undefined): emitter is WaterWithElectricEmitterInput =>
  emitter?.kind === 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER' || emitter?.kind === 'HYDRONIC_UNDERFLOOR_AND_ELECTRIC_EMITTER';

/**
 * REQ-084. Served area of a non-ducted air emission system.
 * @source ✅ Annexe III §8.2.3.1, A 18754 / J 22683: « Par convention, le système à air ne peut chauffer plus
 * de 100 m². Il peut contribuer au chauffage d'une maison à étages ou d'un logement sur plusieurs niveaux, dans la
 * limite d'un niveau au-dessus de lui (… dans la limite de 100 m² au total) ». The system is one emission unit in
 * one room (A 18739–18741). Apply the limit to that unit’s S_A + S_B (gas system rule, A 18913).
 */
export const NON_DUCTED_AIR_SYSTEM_MAX_SERVED_AREA_M2 = 100;
/**
 * @source 🔧 Engineering assumption: relative tolerance of « the per-unit served areas sum to the group area ». It only absorbs the binary rounding
 * of decimal entries (for example 10.1 + 20.2 = 30.299999999999997, ~1e-16 relative); any real discrepancy (1 cm² on
 * 100 m² is 1e-6 relative) is refused. The text gives no tolerance: the areas are declared, not computed.
 */
export const NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE = 1e-9;

/** A refusal of the per-unit served-area list, at its path relative to the list ('' or `[i]`). */
export interface NonDuctedAirServedAreaIssue {
  readonly inputPath: string;
  readonly kind: 'MISSING_INPUT' | 'INVALID_DECLARATION';
  readonly message: string;
}

/**
 * @source ✅ Annexe III §8.2.3.1 specifies the unit (A 18739–18741) and Rat_s on useful area (A 18770).
 * 🔧 Apply the 100 m² limit on this basis. The gas system rule uses actual area (A 18913–18914).
 */
const SERVED_AREA_DECLARATION = 'Declare servedAreasM2: one entry per indoor emission unit (one « système d\'émission à ' +
  'air non gainé », a unit « à air brassé ou à air soufflé dans un local et régulé selon la température de ce dernier », ' +
  'A 18739–18741), each the area of the rooms that unit serves (S_A + S_B, A 18913), m², in the group-area basis (the ' +
  '« surface utile » of the group on which Rat_s is defined, A 18770), so that the entries partition the group area; ' +
  'the number of entries is the number of indoor units. Comparing each entry with 100 m² in that basis is an ' +
  'engineering choice (🔧): the air fiche does not say which surface A 18754 counts, and the gas sibling uses ' +
  '« surface réelle des locaux » (A 18914).';
/** @source ✅ A 18754, A 18913, A 18807, A 18916, A 27004: the refusal of a unit above 100 m². */
const OVER_CAP = 'This indoor unit is declared to serve more than 100 m², above the convention of Annexe III §8.2.3.1: ' +
  '« Par convention, le système à air ne peut chauffer plus de 100 m² » (A 18754). The cap binds each non-ducted air ' +
  'emission system, not the group; the sibling fiches say it outright: « La totalité de la surface desservie par le ' +
  'système (S_A + S_B) ne peut excéder 100 m² » (A 18913) and « Au-delà de la limite de 100 m², les locaux non desservis ' +
  'doivent être équipés d\'émetteurs … ou bénéficier d\'un autre appareil » (A 18807, A 18916). Declare the indoor units ' +
  'so that each serves at most 100 m² (several units are compliant at any group area); Rdim (identical machines, ' +
  'A 27004) multiplies the generator and is not this declaration.';

/**
 * REQ-084. Provide a non-empty array of finite positive areas, one per unit. In
 * heating, each unit may serve at most 100 m² (A 18754 « chauffer »). A reversible split uses the same units
 * for cooling, so its heating declaration enforces the cap. 🔧 For a cooling-only unit the list checks area
 * consistency, with no cap because §8.2 addresses heating only (A 18718). Report errors at each `[i]` path.
 */
export function assessNonDuctedAirServedAreaEntries(value: unknown, mode: 'HEATING' | 'COOLING'):
  readonly NonDuctedAirServedAreaIssue[] {
  if (value === undefined) return [{ inputPath: '', kind: 'MISSING_INPUT', message: SERVED_AREA_DECLARATION }];
  if (!Array.isArray(value) || value.length === 0) {
    return [{ inputPath: '', kind: 'INVALID_DECLARATION', message: `A non-empty list is required. ${SERVED_AREA_DECLARATION}` }];
  }
  const issues: NonDuctedAirServedAreaIssue[] = [];
  value.forEach((area: unknown, index) => {
    if (typeof area !== 'number' || !Number.isFinite(area) || area <= 0) {
      issues.push({ inputPath: `[${index}]`, kind: 'INVALID_DECLARATION',
        message: 'Each indoor unit\'s served area must be a finite positive number of m² (group-area basis).' });
    } else if (mode === 'HEATING' && area > NON_DUCTED_AIR_SYSTEM_MAX_SERVED_AREA_M2) {
      issues.push({ inputPath: `[${index}]`, kind: 'INVALID_DECLARATION', message: `${area} m²: ${OVER_CAP}` });
    }
  });
  return issues;
}

/**
 * REQ-084. A full-share emitter (Rat = 1) serves the whole group, so the areas must sum to the
 * group area A_gr (to the relative tolerance above). Call only on a list whose entries were admitted.
 */
export function nonDuctedAirServedAreaSumIssue(areas: readonly number[], groupAreaM2: number):
  NonDuctedAirServedAreaIssue | undefined {
  if (!Number.isFinite(groupAreaM2) || groupAreaM2 <= 0) {
    return { inputPath: '', kind: 'INVALID_DECLARATION', message: `The group area ${groupAreaM2} m² is not a finite positive area.` };
  }
  const sum = areas.reduce((total, area) => total + area, 0);
  if (Math.abs(sum - groupAreaM2) <= NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE * groupAreaM2) return undefined;
  return { inputPath: '', kind: 'INVALID_DECLARATION', message: `The indoor units' served areas sum to ${sum} m², not the ` +
    `group area ${groupAreaM2} m²: the full-share emitter (Rat_s = 1) serves every room of the group, so the units' ` +
    'served areas, declared in the group-area basis, must add up to the group area (relative tolerance 1e-9, float ' +
    'rounding only).' };
}

/** REQ-084. Check individual areas and their sum. Report the first invalid declaration. */
export function requireNonDuctedAirServedAreas(value: unknown, mode: 'HEATING' | 'COOLING', groupAreaM2: number, label: string): void {
  const [entry] = assessNonDuctedAirServedAreaEntries(value, mode);
  const issue = entry ?? nonDuctedAirServedAreaSumIssue(value as readonly number[], groupAreaM2);
  if (issue !== undefined) throw new Error(`${label} servedAreasM2${issue.inputPath}: ${issue.message}`);
}

export interface DhSingleJouleEmitter {
  readonly convectiveFraction: number;
  readonly sensorAirFraction: number;
  readonly spatialVariation: KelvinDifference;
  readonly temporalVariation: KelvinDifference;
  readonly presenceCorrection: KelvinDifference;
  readonly backLossFraction: number;
}

/** @source ✅ Annexe III §8.1.3.1.4, Table 85: selected emitter categories. */
const CONVECTIVE_FRACTIONS: Readonly<Record<DhHeatingConvectionCategory, number>> = {
  AIR_HEATING: 0.95, WALL_RADIANT: 0.70, FLOOR_OR_LOW_TEMPERATURE_RADIANT: 0.50,
  WALL_OR_CEILING_PANELS: 0.35, CEILING_OR_INFRARED: 0.20,
};
/** @source ✅ Annexe III §8.1.3.1.2, Table 82: columns are explicit ceiling bands. */
const SPATIAL_VARIATIONS: Readonly<Record<DhHeatingSpatialClass, readonly number[]>> = {
  A: [0, 0, 0, 0], B1: [0, 0, 0.5, 1], B2: [0, 0.6, 1.7, 2.8],
  B3: [0.2, 0.8, 1.2, 1.6], C: [0.4, 1.2, 2, 2.8],
};
/**
 * @source 🔧 Engineering zero-based column indices 0–3 for the four caller-declared ceiling bands of
 * Annexe III §8.1.3.1.2 Table82 (A18047–18055), as represented in REQ-048. These are array positions, not
 * spatial variations in K. No numeric ceiling-to-band classifier or resolution of the printed
 * exactly-8-metre boundary is supplied.
 */
const CEILING_COLUMNS: Readonly<Record<DhEmitterCeilingBand, number>> = {
  BELOW_4: 0, FROM_4_TO_BELOW_6: 1, FROM_6_TO_BELOW_8: 2, ABOVE_8: 3,
};

/**
 * @source ✅ Annexe III §8.1.3.1.2/.4/.6/.7, Tables 82/85/87; Eqs. 796–799.
 * An explicit sole full-share emitter has effective share 1. No room mapping,
 * custom control, partial service, fan or back-loss model is inferred.
 */
function resolveOneKindOfHeaters(input: DhSingleJouleEmitterInput): DhSingleJouleEmitter {
  if (input === undefined || input === null || input.kind !== 'CONVENTIONAL_SINGLE_JOULE') {
    throw new Error('DH heating requires an explicit CONVENTIONAL_SINGLE_JOULE emitter declaration.');
  }
  if (input.servedAreaRatio !== 1 || input.servedEnergyRatio !== 1) {
    throw new Error('Unsupported DH emitter service: both authored area and energy shares must be 1.');
  }
  if (typeof input.presenceDetection !== 'string' || !Object.hasOwn(PRESENCE_CORRECTION_K, input.presenceDetection)) {
    throw new Error('DH heating presence detection must be explicitly NONE or ROOM_BY_ROOM.');
  }
  if (input.localFans !== 'NONE' || input.backLoss !== 'NONE') {
    throw new Error('DH single-emitter scope requires explicit NONE local fans and back loss.');
  }
  if (typeof input.convectionCategory !== 'string' || !Object.hasOwn(CONVECTIVE_FRACTIONS, input.convectionCategory)) {
    throw new Error('DH heating convection category must explicitly select a supported Table 85 row.');
  }
  const { convectiveShare = CONVECTIVE_FRACTIONS[input.convectionCategory] } = input;
  if (!Number.isFinite(convectiveShare) || convectiveShare < 0 || convectiveShare > 1) throw new Error('The convective share of an electric heater must be from 0 to 1 (Annexe III Tableau 81).');
  if (typeof input.spatialClass !== 'string' || !Object.hasOwn(SPATIAL_VARIATIONS, input.spatialClass) ||
      typeof input.ceilingBand !== 'string' || !Object.hasOwn(CEILING_COLUMNS, input.ceilingBand)) {
    throw new Error('DH heating spatial class and ceiling band must explicitly select a Table 82 cell.');
  }
  const temporalVariation = resolveDhSingleJouleTemporalVariation(input.temporalControl);
  return {
    convectiveFraction: convectiveShare,
    // §8.1.3.1.7: 0.5 for every regulator configuration, not a missing-input fallback.
    sensorAirFraction: 0.5,
    spatialVariation: kelvinDifference(SPATIAL_VARIATIONS[input.spatialClass][CEILING_COLUMNS[input.ceilingBand]]),
    temporalVariation: kelvinDifference(temporalVariation),
    // Eq. 799 with an effective share of 1.
    presenceCorrection: kelvinDifference(PRESENCE_CORRECTION_K[input.presenceDetection]),
    backLossFraction: 0,
  };
}

/**
 * Electric heaters of one kind, or of several in different rooms (§8.1.3.2, Eqs. 796–799, AMB-205). The equivalent emitter
 * weighs each kind by its share of the floor. All have one generator, so Eq. 810 splits the need without a trace.
 */
export function resolveDhSingleJouleEmitter(input: DhSingleJouleEmitterInput): DhSingleJouleEmitter {
  const { otherHeaters, ...main } = input ?? {}, { convectiveShare: _own, ...common } = main;
  if (otherHeaters === undefined) return resolveOneKindOfHeaters(input);
  if (!Array.isArray(otherHeaters) || otherHeaters.length === 0) throw new Error('Other electric heaters must be a list of at least one kind.');
  const kinds = otherHeaters.map((heaters: OtherElectricHeaters) => {
    requireKeys(withoutShare(heaters), ['servedAreaRatio', 'convectionCategory', 'spatialClass', 'ceilingBand', 'temporalControl', 'presenceDetection'], 'other electric heaters');
    const { servedAreaRatio: share, ...kind } = heaters;
    if (!Number.isFinite(share) || share <= 0 || share >= 1) throw new Error('Other electric heaters serve more than 0 and less than 1 of the floor.');
    return { share, emitter: resolveOneKindOfHeaters({ ...common, ...kind } as DhSingleJouleEmitterInput) };
  });
  const rest = 1 - kinds.reduce((sum, { share }) => sum + share, 0);
  if (rest <= 0) throw new Error('Other electric heaters must leave a part of the floor to the first heaters.');
  kinds.unshift({ share: rest, emitter: resolveOneKindOfHeaters(main as DhSingleJouleEmitterInput) });
  const weigh = (of: (emitter: DhSingleJouleEmitter) => number) => kinds.reduce((sum, { share, emitter }) => sum + share * of(emitter), 0);
  return { convectiveFraction: weigh(emitter => emitter.convectiveFraction), sensorAirFraction: 0.5,
    spatialVariation: kelvinDifference(weigh(emitter => emitter.spatialVariation)), temporalVariation: kelvinDifference(weigh(emitter => emitter.temporalVariation)),
    presenceCorrection: kelvinDifference(weigh(emitter => emitter.presenceCorrection)), backLossFraction: 0 };
}

/** Tableau 87 heating rows: whether the regulator/emitter pair allows a total shutoff of the emission.
 * The 88 in the name is the number of an older edition. */
export type DhTable88Shutoff = 'TOTAL_SHUTOFF' | 'NO_TOTAL_SHUTOFF';
/**
 * The authored §8.1.3.1.6 status of a heating emitter's temporal variation δθvt_ch: Table 87 default,
 * certified value or justified measurement. One contract for every heating emitter (REQ-066/084/096/097/104);
 * only the certified floor depends on the emitter type.
 */
export type DhHeatingTemporalControl =
  | { readonly status: 'SOURCE_DEFAULT'; readonly shutoff: DhTable88Shutoff }
  | { readonly status: 'CERTIFIED'; readonly variationK: KelvinDifference }
  | { readonly status: 'JUSTIFIED'; readonly measuredVariationK: KelvinDifference };

/**
 * @source ✅ Annexe III §8.1.3.1.6, Tableau 87 (A 18147–18152): « A défaut de valeur certifiée » —
 * « ne permettant pas un arrêt total de l'émission | 2.0 », « permettant un arrêt total de l'émission | 1.8 ».
 */
const TABLE88_HEATING_DEFAULT_K: Readonly<Record<DhTable88Shutoff, number>> = { TOTAL_SHUTOFF: 1.8, NO_TOTAL_SHUTOFF: 2 };
/**
 * @source ✅ Annexe III §8.1.3.1.6 (A 18141): « pour les émetteurs de type effet joule, la valeur saisie ne
 * peut être inférieure à 0,2 K, et à 0,4 K pour les autres types d'émetteur de chauffage ». A floor on the
 * entered certified value: a lower value is refused, never clamped.
 */
const CERTIFIED_HEATING_FLOOR_K: Readonly<Record<'JOULE' | 'NON_JOULE', number>> = { JOULE: .2, NON_JOULE: .4 };
/** @source ✅ Annexe III §8.1.3.1.6 (A 18143): « la valeur justifiée, augmentée de +0.5K en mode chaud ». */
const JUSTIFIED_HEATING_INCREMENT_K = .5;

/**
 * @source ✅ Annexe III §8.1.3.1.6, Table 87: default 1.8 K (total shutoff) or 2.0 K; a certified value
 * at or above the emitter type's floor (0,2 K Joule, 0,4 K other heating emitters); a justified value
 * « augmentée de +0.5K en mode chaud ». Shared by the underfloor (REQ-066), air (REQ-084), radiator
 * (REQ-096), paired Joule/towel (REQ-097) and single Joule (REQ-104) emitters; `label` only names the
 * emitter in refusals. Closed-key checking stays with each caller's own declaration contract.
 * @source 🔧 REQ-104. Apply the certified floor after the +0.5 K adjustment and require a nonnegative
 * measurement. The order of paragraphs in §8.1.3.1.6 leaves the timing of the floor ambiguous.
 */
function resolveHeatingTemporalVariation(label: string, control: DhHeatingTemporalControl | undefined,
  emitterType: 'JOULE' | 'NON_JOULE'): number {
  const typeName = emitterType === 'JOULE' ? 'Joule' : 'non-Joule';
  if (control?.status === 'SOURCE_DEFAULT') {
    if (control.shutoff !== 'TOTAL_SHUTOFF' && control.shutoff !== 'NO_TOTAL_SHUTOFF') {
      throw new Error(`${label} default temporal status requires actual total-shutoff ability.`);
    }
    return TABLE88_HEATING_DEFAULT_K[control.shutoff];
  }
  if (control?.status === 'CERTIFIED') {
    const temporal = control.variationK, floor = CERTIFIED_HEATING_FLOOR_K[emitterType];
    if (!Number.isFinite(temporal) || temporal < floor) {
      throw new Error(`${label}: Certified ${typeName} heating variation must be at least ${floor} K ` +
        `(§8.1.3.1.6 floor for ${typeName} emitters); got ${String(temporal)} K, refused rather than clamped.`);
    }
    return temporal;
  }
  if (control?.status === 'JUSTIFIED') {
    if (!Number.isFinite(control.measuredVariationK) || control.measuredVariationK < 0) {
      throw new Error(`${label}: the justified ${typeName} heating variation requires an actual nonnegative measured K; ` +
        `got ${String(control.measuredVariationK)}.`);
    }
    return control.measuredVariationK + JUSTIFIED_HEATING_INCREMENT_K;
  }
  throw new Error(`${label} temporal status must be explicit.`);
}

/** ✅ Eq. 795: the share of its heat that a floor loses behind it. */
function lostBehind(backLoss: FloorBackLoss | undefined): number {
  if (backLoss?.boundary === 'HEATED_ADJACENT') return 0;
  if (backLoss?.boundary !== 'EXTERIOR_OR_UNHEATED') throw new Error('Underfloor back-loss boundary must be explicit.');
  const { internalResistanceM2KPerW: resistance, equivalentFloorUValueWPerM2K: u } = backLoss, share = resistance * u;
  if (!Number.isFinite(resistance) || resistance < 0 || !Number.isFinite(u) || u < 0 || !Number.isFinite(share) || share >= 1) {
    throw new Error('Underfloor Eq795 requires actual Ri/Ue with 0 ≤ Ri·Ue < 1.');
  }
  return share;
}
/**
 * AMB-630. ✅ Eqs. 796, 797 and 810: each floor gives the rooms its part of the heat, by the area that it serves, and asks for that part
 * divided by 1 − Pper of its own. The result is the share that gives the same demand for all floors together.
 */
function lostBehindFloors({ backLoss, otherFloors }: DhSingleUnderfloorEmitterInput): number {
  const main = lostBehind(backLoss);
  if (otherFloors === undefined) return main;
  if (!Array.isArray(otherFloors) || otherFloors.length === 0) throw new Error('otherFloors lists at least one heated floor, or is left out.');
  let rest = 1, asked = 0;
  for (const floor of otherFloors as readonly OtherHeatedFloor[]) {
    requireKeys(floor, ['servedAreaRatio', 'backLoss'], 'other heated floor');
    if (!(floor.servedAreaRatio > 0 && floor.servedAreaRatio < 1)) throw new Error('A heated floor serves a part of the area above 0 and below 1.');
    rest -= floor.servedAreaRatio;
    asked += floor.servedAreaRatio / (1 - lostBehind(floor.backLoss));
  }
  if (!(rest > 1e-9)) throw new Error('The first heated floor serves a part too: the others together serve less than the whole area.');
  return 1 - 1 / (asked + rest / (1 - main));
}

/** @source ✅ Annexe III §8.1.3.1.2/.4/.5/.6/.7, Tables 82/85/87 and Eq795. */
export function resolveDhSingleUnderfloorEmitter(input: DhSingleUnderfloorEmitterInput): DhSingleJouleEmitter {
  if (input?.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR' ||
      !['BUILDING_INTEGRATED_STRONG', 'LOW_INERTIA'].includes(input.floorInertia) ||
      !Object.hasOwn(CEILING_COLUMNS, input.ceilingBand) || input.servedAreaRatio !== 1 ||
      input.servedEnergyRatio !== 1 || input.presenceDetection !== 'NONE' || input.localFans !== 'NONE') {
    throw new Error('Underfloor emission requires one full-share floor, ceiling band and explicit absent detector/fan.');
  }
  if (input.radiators !== undefined) return floorBesideRadiators(input, input.radiators).equivalent;
  const temporal = resolveHeatingTemporalVariation('Underfloor', input.temporalControl, 'NON_JOULE');
  const backLossFraction = lostBehindFloors(input);
  return { convectiveFraction: .5, sensorAirFraction: .5, spatialVariation: kelvinDifference(0),
    temporalVariation: kelvinDifference(temporal), presenceCorrection: kelvinDifference(0), backLossFraction };
}

/** AMB-635: Eqs. 796 to 799 and 810 for a floor and radiators, each with its part of the rooms. */
function floorBesideRadiators(floorAndMore: DhSingleUnderfloorEmitterInput, { servedAreaRatio, ...radiators }: RadiatorsBesideFloor) {
  const { radiators: _beside, ...floor } = floorAndMore;
  if (!(servedAreaRatio > 0 && servedAreaRatio < 1)) throw new Error('Radiators beside a heated floor serve a part of the area above 0 and below 1.');
  return resolveEmittersOfParts({ kind: 'EMITTERS_OF_PARTS', emitters: [{ servedAreaRatio: 1 - servedAreaRatio, emitter: floor },
    { servedAreaRatio, emitter: { ...radiators, kind: 'SINGLE_HYDRONIC_RADIATOR', servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' } }] });
}
/** AMB-635: the part of the heat asked of the water that goes to radiators on a circuit of their own. Nothing when there are none. */
export function partOfRadiators(emitter: DhWaterGroupEmitterInput): { readonly ofRadiators?: number } {
  const member = hydronicMember(emitter);
  return member?.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR' || member.radiators === undefined ? {} : { ofRadiators: floorBesideRadiators(member, member.radiators).ofRequest[1]! };
}

/** REQ-084: the closed key set of the air emitter; nothing else is read or ignored. */
/**
 * @source 🔧 REQ-084. A single air emitter requires explicit class and control,
 * full shares and per-unit areas, with no complementary equipment.
 */
export const DH_SINGLE_AIR_EMITTER_KEYS: readonly (keyof DhSingleAirEmitterInput)[] = Object.freeze(['kind', 'spatialClass',
  'ceilingBand', 'temporalControl', 'servedAreaRatio', 'servedEnergyRatio', 'complementaryEmitters', 'presenceDetection',
  'localFans', 'backLoss', 'servedAreasM2']);
/** The closed key set of each temporal-control status (Table 87 default, certified or justified). */
/**
 * @source 🔧 Engineering branch-specific key contract for SOURCE_DEFAULT, CERTIFIED and JUSTIFIED
 * (REQ-066/084/096/097/104), representing Annexe III §8.1.3.1.6/Table87 alternatives (A18138–18157). Each branch
 * admits status and only its own shutoff/value key. The map supplies no conventional fallback,
 * certificate or measured value.
 */
export const DH_HEATING_TEMPORAL_CONTROL_KEYS: Readonly<Record<DhHeatingTemporalControl['status'], readonly string[]>> =
  Object.freeze({ SOURCE_DEFAULT: ['status', 'shutoff'], CERTIFIED: ['status', 'variationK'],
    JUSTIFIED: ['status', 'measuredVariationK'] });

/**
 * REQ-104 / §8.1.3.1.6: δθvt_ch of the conventional single Joule emitter, K. The shutoff string is the
 * original Table 87 election (byte-identical 1.8 / 2.0 K); a status record is closed per branch and resolved
 * by the one shared heating contract with the Joule certified floor. Every refusal names the declaration.
 */
export function resolveDhSingleJouleTemporalVariation(control: unknown): number {
  if (typeof control === 'string' || control === undefined || control === null) {
    if (control !== 'TOTAL_SHUTOFF' && control !== 'NO_TOTAL_SHUTOFF') {
      throw new Error('DH temporal control must explicitly select a Table 87 heating row or a SOURCE_DEFAULT, CERTIFIED or JUSTIFIED status.');
    }
    return TABLE88_HEATING_DEFAULT_K[control];
  }
  requireClosedHeatingTemporalControl('DH single Joule emitter', control);
  return resolveHeatingTemporalVariation('DH single Joule emitter', control as DhHeatingTemporalControl, 'JOULE');
}

/** REQ-104: a single-Joule status record is closed per branch; an unknown status is left to the resolver's refusal. */
function requireClosedHeatingTemporalControl(label: string, control: unknown): void {
  if (control === null || typeof control !== 'object' || Array.isArray(control)) {
    throw new Error(`${label} temporal control must be a Table 87 shutoff election or a status record.`);
  }
  const status = (control as Record<string, unknown>).status;
  if (typeof status !== 'string' || !Object.hasOwn(DH_HEATING_TEMPORAL_CONTROL_KEYS, status)) return;
  const allowed = DH_HEATING_TEMPORAL_CONTROL_KEYS[status as DhHeatingTemporalControl['status']];
  const stray = Object.keys(control).filter(key => !allowed.includes(key));
  const missing = allowed.filter(key => !Object.hasOwn(control, key));
  if (stray.length > 0 || missing.length > 0) {
    throw new Error(`${label} ${status} temporal control declares exactly ${allowed.join(', ')}` +
      `${stray.length > 0 ? `; undeclared: ${stray.join(', ')}` : ''}${missing.length > 0 ? `; missing: ${missing.join(', ')}` : ''}.`);
  }
}

/**
 * Relative paths (`key` or `temporalControl.key`) of every undeclared key of an air emitter
 * declaration. The temporal-control keys are checked once its status selects a branch.
 */
export function dhSingleAirEmitterStrayKeys(input: unknown): string[] {
  if (input === null || typeof input !== 'object') return [];
  const record = input as Record<string, unknown>;
  const stray = Object.keys(record).filter(key => !(DH_SINGLE_AIR_EMITTER_KEYS as readonly string[]).includes(key));
  const control = record.temporalControl;
  if (control !== null && typeof control === 'object') {
    const status = (control as Record<string, unknown>).status;
    if (typeof status === 'string' && Object.hasOwn(DH_HEATING_TEMPORAL_CONTROL_KEYS, status)) {
      const allowed = DH_HEATING_TEMPORAL_CONTROL_KEYS[status as DhHeatingTemporalControl['status']];
      stray.push(...Object.keys(control).filter(key => !allowed.includes(key)).map(key => `temporalControl.${key}`));
    }
  }
  return stray;
}

/**
 * REQ-084. @source ✅ Annexe III §8.1.3.1.2/.4/.6/.7, Tables 82/85/87: Table 85 « Soufflage d'air
 * chaud (convecteurs, ventilo-convecteurs, aérothermes...) | 0.95 »; caller Table 82 class;
 * Table 87 defaults 2.0/1.8 K; a certified value « ne peut être inférieure … à 0,4 K pour les
 * autres types d'émetteur de chauffage »; a justified value « augmentée de +0.5K »; Psd 0.5.
 */
export function resolveDhSingleAirEmitter(input: DhSingleAirEmitterInput): DhSingleJouleEmitter {
  if (input?.kind !== 'SINGLE_NON_DUCTED_AIR') throw new Error('Air emission requires an explicit SINGLE_NON_DUCTED_AIR declaration.');
  const stray = dhSingleAirEmitterStrayKeys(input);
  if (stray.length > 0) throw new Error(`Air emission declaration carries undeclared key(s) ${stray.join(', ')}; none is ignored.`);
  if (input.servedAreaRatio !== 1 || input.servedEnergyRatio !== 1 || input.complementaryEmitters !== 'NONE') {
    throw new Error('Air emission requires one full-share emitter with no complementary emitter. An air unit beside electric heaters has its own declaration.');
  }
  if (input.localFans !== 'NONE') {
    throw new Error('Air emission localFans must be NONE: non-ducted indoor-unit fans are inside the heat pump Pabs (§8.26.1).');
  }
  if (!Object.hasOwn(PRESENCE_CORRECTION_K, String(input.presenceDetection)) || input.backLoss !== 'NONE') {
    throw new Error('Air emission requires explicit NONE back loss, and presence detection NONE or ROOM_BY_ROOM.');
  }
  if ((input.spatialClass !== 'B2' && input.spatialClass !== 'C') ||
      typeof input.ceilingBand !== 'string' || !Object.hasOwn(CEILING_COLUMNS, input.ceilingBand)) {
    throw new Error('Air emission requires an explicit Table 82 class (B2 or C) and ceiling band.');
  }
  const [areaIssue] = assessNonDuctedAirServedAreaEntries(input.servedAreasM2, 'HEATING');
  if (areaIssue !== undefined) throw new Error(`Air emission servedAreasM2${areaIssue.inputPath}: ${areaIssue.message}`);
  const temporal = resolveHeatingTemporalVariation('Air emission', input.temporalControl, 'NON_JOULE');
  return { convectiveFraction: CONVECTIVE_FRACTIONS.AIR_HEATING, sensorAirFraction: .5,
    spatialVariation: kelvinDifference(SPATIAL_VARIATIONS[input.spatialClass][CEILING_COLUMNS[input.ceilingBand]]),
    temporalVariation: kelvinDifference(temporal), presenceCorrection: kelvinDifference(PRESENCE_CORRECTION_K[input.presenceDetection]), backLossFraction: 0 };
}

/** REQ-096: the closed key set of the radiator emitter; nothing else is read or ignored. */
/**
 * @source 🔧 REQ-096. The radiator emitter is separate from the network declaration.
 * Class, ceiling band and temporal control select the values from Tables 82 and 87.
 */
export const DH_SINGLE_HYDRONIC_RADIATOR_EMITTER_KEYS: readonly (keyof DhSingleHydronicRadiatorEmitterInput)[] = Object.freeze([
  'kind', 'spatialClass', 'classOfOtherEmitters', 'ceilingBand', 'temporalControl', 'servedAreaRatio', 'servedEnergyRatio',
  'presenceDetection', 'localFans', 'backLoss']);

/** Whether radiators may have this class of Table 82: B3 or C, or with `classOfOtherEmitters` one for blown air (AMB-331). */
export const isRadiatorClass = (spatialClass: unknown, classOfOtherEmitters?: unknown): boolean =>
  (classOfOtherEmitters === undefined ? ['B3', 'C'] : classOfOtherEmitters === true ? ['B1', 'B2'] : []).includes(spatialClass as string);

/** Relative paths of every undeclared key of a radiator declaration (the temporal status once it selects a branch). */
export function dhSingleHydronicRadiatorEmitterStrayKeys(input: unknown): string[] {
  if (input === null || typeof input !== 'object') return [];
  const record = input as Record<string, unknown>;
  const stray = Object.keys(record).filter(key =>
    !(DH_SINGLE_HYDRONIC_RADIATOR_EMITTER_KEYS as readonly string[]).includes(key));
  const control = record.temporalControl;
  if (control !== null && typeof control === 'object') {
    const status = (control as Record<string, unknown>).status;
    if (typeof status === 'string' && Object.hasOwn(DH_HEATING_TEMPORAL_CONTROL_KEYS, status)) {
      const allowed = DH_HEATING_TEMPORAL_CONTROL_KEYS[status as DhHeatingTemporalControl['status']];
      stray.push(...Object.keys(control).filter(key => !allowed.includes(key)).map(key => `temporalControl.${key}`));
    }
  }
  return stray;
}

/** ✅ §8.1.3.1.7, A 18174: « La valeur conventionnellement retenue est de 0.5 , quelques soient les configurations de régulateurs ». */
const RADIATOR_SENSOR_AIR_FRACTION = 0.5;
/**
 * ✅ §8.1.3.1.5 back loss applies only « Pour les émetteurs intégrés aux parois donnant sur l'extérieur ou
 * un espace non-chauffé » (A 18116, Eq795 A 18114–18125); a wall-hung radiator is not integrated.
 */
const RADIATOR_BACK_LOSS_FRACTION = 0;

/**
 * REQ-096. @source ✅ Annexe III §8.1.3.1.2/.4/.6/.7, Tables 82/85/87: Table 85 « Emetteurs muraux
 * rayonnants (panneaux rayonnants, radiateur à eau chaude...) | 0.70 » (A 18097, J 22044); the
 * declared Table 82 class B3 or C and ceiling band (A 18040–18053); Table 87 defaults 2.0/1.8 K, a
 * certified value « ne peut être inférieure à 0,2 K [effet joule], et à 0,4 K pour les autres types
 * d'émetteur de chauffage », a justified value « augmentée de +0.5K » (A 18141–18157, J 22088); Psd 0.5.
 */
export function resolveDhSingleHydronicRadiatorEmitter(input: DhSingleHydronicRadiatorEmitterInput): DhSingleJouleEmitter {
  if (input?.kind !== 'SINGLE_HYDRONIC_RADIATOR') {
    throw new Error('Radiator emission requires an explicit SINGLE_HYDRONIC_RADIATOR declaration.');
  }
  const stray = dhSingleHydronicRadiatorEmitterStrayKeys(input);
  if (stray.length > 0) throw new Error(`Radiator emission declaration carries undeclared key(s) ${stray.join(', ')}; none is ignored.`);
  if (input.servedAreaRatio !== 1 || input.servedEnergyRatio !== 1) {
    throw new Error('Radiator emission requires one full-share emitter (Rat_s = Rat_t = 1). Multi-emitter groups are unsupported.');
  }
  if (input.presenceDetection !== 'NONE' || input.localFans !== 'NONE' || input.backLoss !== 'NONE') {
    throw new Error('Radiator emission requires explicit NONE presence detection, local fans and back loss.');
  }
  if (!isRadiatorClass(input.spatialClass, input.classOfOtherEmitters) ||
      typeof input.ceilingBand !== 'string' || !Object.hasOwn(CEILING_COLUMNS, input.ceilingBand)) {
    throw new Error('Radiator emission requires an explicit Table 82 class (B3 or C, or B1 or B2 with classOfOtherEmitters) and ceiling band.');
  }
  const temporal = resolveHeatingTemporalVariation('Radiator emission', input.temporalControl, 'NON_JOULE');
  return { convectiveFraction: CONVECTIVE_FRACTIONS.WALL_RADIANT, sensorAirFraction: RADIATOR_SENSOR_AIR_FRACTION,
    spatialVariation: kelvinDifference(SPATIAL_VARIATIONS[input.spatialClass][CEILING_COLUMNS[input.ceilingBand]]),
    temporalVariation: kelvinDifference(temporal), presenceCorrection: kelvinDifference(0),
    backLossFraction: RADIATOR_BACK_LOSS_FRACTION };
}

/** The hydronic member of the group, as the circuit and the heat pump's typology see it. */
export function hydronicMember(emitter: DhWaterGroupEmitterInput): DhSharedHpHydronicEmitterInput {
  if (ofUnlikeHomes(emitter)) return emitter.radiators;
  if (!withElectric(emitter)) return emitter;
  if (emitter.kind === 'HYDRONIC_UNDERFLOOR_AND_ELECTRIC_EMITTER') return emitter.floor;
  return { ...emitter.radiators, kind: 'SINGLE_HYDRONIC_RADIATOR', servedAreaRatio: 1, servedEnergyRatio: 1,
    presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' };
}

/** AMB-089: an electric emitter of the group with the share of the need it is asked for. */
function resolveElectricMember(electric: RadiatorsWithElectricEmitterInput['electric'], groupId: string): DhSingleJouleEmitter {
  const { otherHeaters, ...alone } = electric ?? {};
  requireKeys(electric === undefined || electric === null ? electric : withoutShare(alone), ELECTRIC_MEMBER_KEYS, 'electric emitter');
  const { generator, servedAreaRatio } = electric;
  requireKeys(generator, ['kind', 'generatorId', 'generationId', 'groupId', 'service', 'nominalPower'], 'generator of the electric emitter');
  if (![electric.emitterId, electric.source, generator.generatorId, generator.generationId]
    .every(value => typeof value === 'string' && value.trim().length > 0)) {
    throw new Error('The electric emitter beside the radiators requires its identities and its source.');
  }
  if (!Number.isFinite(servedAreaRatio) || servedAreaRatio <= 0 || servedAreaRatio >= 1) {
    throw new Error('The electric emitter beside the radiators serves a share of the floor area strictly between 0 and 1.');
  }
  if (generator.kind !== 'DIRECT_JOULE' || generator.service !== 'HEATING' || generator.groupId !== groupId ||
      !Number.isFinite(generator.nominalPower) || generator.nominalPower <= 0) {
    throw new Error('The electric emitter beside the radiators requires its own heating-only Joule generator of positive power in this group.');
  }
  return resolveDhSingleJouleEmitter({ kind: 'CONVENTIONAL_SINGLE_JOULE', convectionCategory: electric.convectionCategory, convectiveShare: electric.convectiveShare,
    spatialClass: electric.spatialClass, ceilingBand: electric.ceilingBand, temporalControl: electric.temporalControl,
    servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE',
    ...(otherHeaters === undefined ? {} : { otherHeaters: otherKinds(otherHeaters, servedAreaRatio) }) });
}
/** What a heater must declare. A convective share of its own is optional (AMB-279). */
function withoutShare(heaters: unknown): unknown {
  if (heaters === null || typeof heaters !== 'object' || !('convectiveShare' in heaters)) return heaters;
  const { convectiveShare: _entered, ...required } = heaters;
  return required;
}
/** The other kinds with their part of the rooms that the electric emitters heat together (Eqs. 796–799). */
function otherKinds(otherHeaters: readonly ElectricHeatersBesideRadiators[], together: number): readonly OtherElectricHeaters[] {
  if (!Array.isArray(otherHeaters)) throw new Error('Other electric heaters must be a list of at least one kind.');
  return otherHeaters.map((heaters: ElectricHeatersBesideRadiators) => {
    requireKeys(withoutShare(heaters), ['servedAreaRatio', 'convectionCategory', 'spatialClass', 'ceilingBand', 'temporalControl'], 'other electric heaters beside radiators');
    return { ...heaters, servedAreaRatio: heaters.servedAreaRatio / together, presenceDetection: 'NONE' };
  });
}
const ELECTRIC_MEMBER_KEYS = ['emitterId', 'convectionCategory', 'spatialClass', 'ceilingBand', 'temporalControl',
  'servedAreaRatio', 'generator', 'source'];
function requireKeys(value: unknown, keys: readonly string[], label: string): void {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(`The ${label} must be one declaration.`);
  const stray = Object.keys(value).filter(key => !keys.includes(key)), missing = keys.filter(key => !Object.hasOwn(value, key));
  if (stray.length > 0 || missing.length > 0) {
    throw new Error(`The ${label} declares exactly ${keys.join(', ')}; undeclared or missing: ${[...stray, ...missing].join(', ')}.`);
  }
}

/**
 * AMB-089. @source ✅ Annexe III §8.1.3.2, Eqs. 796–799: the equivalent emitter weighs the convective
 * share and the temperature variations of each emitter by its effective ratio, here its share of the floor area.
 * Eq. 810 then asks each emitter for that same share of the need, never for a share of its power.
 */
export function resolveRadiatorsWithElectricEmission(input: WaterWithElectricEmitterInput): {
  readonly equivalent: DhSingleJouleEmitter; readonly shares: { readonly radiators: number; readonly electric: number };
  /** The heat to give for each unit that the rooms need: 1, and more when a floor loses some through its back (Eqs. 795 and 810). */ readonly toGive: number;
} {
  if (input?.kind === 'HYDRONIC_UNDERFLOOR_AND_ELECTRIC_EMITTER') requireKeys(input, ['kind', 'groupId', 'floor', 'electric'], 'pair of heated floor and electric emitter');
  else {
    requireKeys(input, ['kind', 'groupId', 'radiators', 'electric'], 'pair of radiators and electric emitter');
    requireKeys(input.radiators, ['spatialClass', ...(input.radiators?.classOfOtherEmitters === undefined ? [] : ['classOfOtherEmitters']), 'ceilingBand', 'temporalControl'], 'radiators of the pair');
  }
  if (typeof input.groupId !== 'string' || !input.groupId.trim()) throw new Error('Radiators beside an electric emitter require their group.');
  const water = resolveDhSingleHeatingEmitter(hydronicMember(input));
  const electric = resolveElectricMember(input.electric, input.groupId);
  const shares = { radiators: 1 - input.electric.servedAreaRatio, electric: input.electric.servedAreaRatio };
  const weigh = (of: (emitter: DhSingleJouleEmitter) => number) => shares.radiators * of(water) + shares.electric * of(electric);
  // Only the floor loses heat through its back.
  const toGive = water.backLossFraction === 0 ? 1 : shares.radiators / (1 - water.backLossFraction) + shares.electric;
  return { shares, toGive, equivalent: { convectiveFraction: weigh(emitter => emitter.convectiveFraction),
    sensorAirFraction: weigh(emitter => emitter.sensorAirFraction),
    spatialVariation: kelvinDifference(weigh(emitter => emitter.spatialVariation)),
    temporalVariation: kelvinDifference(weigh(emitter => emitter.temporalVariation)),
    presenceCorrection: kelvinDifference(0), backLossFraction: 1 - 1 / toGive } };
}

/** @source 🔧 Room for the arithmetic of a division, not for parts of the floor that are missing. */
const AREA_RATIO_TOLERANCE = 1e-6;
/** Eqs. 796 to 799: each emitter weighs by its part of the floor area. None of them loses heat through its back. */
function resolveEmittersOfUnlikeHomes({ radiators, servedAreaRatio, others }: EmittersOfUnlikeHomesInput): DhSingleJouleEmitter {
  const members = [{ part: servedAreaRatio, own: resolveDhSingleHydronicRadiatorEmitter(radiators) },
    ...others.map(other => ({ part: other.servedAreaRatio, own: resolveDhSingleHeatingEmitter(other.emitter) }))];
  if (members.some(({ part }) => !Number.isFinite(part) || part <= 0) || Math.abs(members.reduce((sum, { part }) => sum + part, 0) - 1) > AREA_RATIO_TOLERANCE) {
    throw new Error('The emitters of all homes of a group serve parts of its floor area that add up to 1.');
  }
  if (members.some(({ own }) => own.backLossFraction !== 0 || own.presenceCorrection !== 0)) throw new Error('Heated floors and presence detection are not calculated for a part of the homes.');
  const weigh = (of: (emitter: DhSingleJouleEmitter) => number) => members.reduce((sum, { part, own }) => sum + part * of(own), 0);
  return { convectiveFraction: weigh(own => own.convectiveFraction), sensorAirFraction: weigh(own => own.sensorAirFraction),
    spatialVariation: kelvinDifference(weigh(own => own.spatialVariation)), temporalVariation: kelvinDifference(weigh(own => own.temporalVariation)),
    presenceCorrection: kelvinDifference(0), backLossFraction: 0 };
}

/**
 * Emitters of any kind that heat their own part of the rooms (Eqs. 796 to 799, AMB-422). The parts need not add up to 1: they count as shares of their sum.
 */
export interface EmittersOfPartsInput {
  readonly kind: 'EMITTERS_OF_PARTS';
  readonly emitters: readonly { readonly servedAreaRatio: number; readonly emitter: DhSingleHeatingEmitterInput }[];
}
/** The equivalent emitter, and the part of each in the heat that the group asks for. A floor that loses heat at its back is asked for more (Eqs. 795 and 810). */
export function resolveEmittersOfParts({ emitters }: EmittersOfPartsInput): { readonly equivalent: DhSingleJouleEmitter; /** Rat_eff (Eq. 797). */ readonly shares: readonly number[]; readonly ofRequest: readonly number[] } {
  if (!emitters.length || emitters.some(({ servedAreaRatio: part }) => !Number.isFinite(part) || part <= 0)) throw new Error('Each emitter heats a part of the floor area above 0.');
  const total = emitters.reduce((sum, { servedAreaRatio }) => sum + servedAreaRatio, 0), shares = emitters.map(({ servedAreaRatio }) => servedAreaRatio / total);
  const own = emitters.map(({ emitter }) => resolveDhSingleHeatingEmitter(emitter)), weigh = (of: (emitter: DhSingleJouleEmitter) => number) => own.reduce((sum, emitter, i) => sum + shares[i]! * of(emitter), 0);
  const asked = own.map(({ backLossFraction }, i) => shares[i]! / (1 - backLossFraction)), toGive = asked.reduce((sum, part) => sum + part, 0);
  return { shares, ofRequest: asked.map(part => part / toGive), equivalent: { convectiveFraction: weigh(emitter => emitter.convectiveFraction), sensorAirFraction: weigh(emitter => emitter.sensorAirFraction),
    spatialVariation: kelvinDifference(weigh(emitter => emitter.spatialVariation)), temporalVariation: kelvinDifference(weigh(emitter => emitter.temporalVariation)),
    presenceCorrection: kelvinDifference(weigh(emitter => emitter.presenceCorrection)), backLossFraction: 1 - 1 / toGive } };
}

/** Eq. 810: what the heat asked of the group becomes at each emitter. Without an electric emitter all of it is hydronic. With unlike homes it is the part of the first boiler. */
export function shareGroupHeating(emitter: DhWaterGroupEmitterInput, request: WattHours): {
  readonly hydronic: WattHours; readonly electric?: WattHours;
} {
  if (ofUnlikeHomes(emitter)) return { hydronic: partitionGroupEnergy(request, emitter.servedAreaRatio, 'radiators.freshDemand') };
  if (!withElectric(emitter)) return { hydronic: request };
  const { shares, toGive } = resolveRadiatorsWithElectricEmission(emitter), electric = shares.electric / toGive;
  return { hydronic: partitionGroupEnergy(request, toGive === 1 ? shares.radiators : 1 - electric, 'radiators.freshDemand'),
    electric: partitionGroupEnergy(request, electric, 'electricEmitter.freshDemand') };
}

export function resolveDhSingleHeatingEmitter(input: DhSingleHeatingEmitterInput | EmittersOfUnlikeHomesInput | EmittersOfPartsInput): DhSingleJouleEmitter {
  if (input?.kind === 'EMITTERS_OF_PARTS') return resolveEmittersOfParts(input).equivalent;
  if (ofUnlikeHomes(input)) return resolveEmittersOfUnlikeHomes(input);
  if (withElectric(input)) return resolveRadiatorsWithElectricEmission(input).equivalent;
  if (isAirUnitWithHeaters(input)) return resolveAirUnitWithHeaters(input).equivalent;
  if (input?.kind === 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_BATH_ELECTRIC') return resolveManualLogComplementaryEmission(input).equivalent;
  if (input?.kind === 'PELLET_STOVE_B_ELECTRIC_BATH_ELECTRIC') return resolvePelletComplementaryEmission(input).equivalent;
  if (input?.kind === 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL') return resolvePairedJouleTowelEmission(input).equivalent;
  if (input?.kind === 'SINGLE_HYDRONIC_UNDERFLOOR') return resolveDhSingleUnderfloorEmitter(input);
  if (input?.kind === 'SINGLE_HYDRONIC_RADIATOR') return resolveDhSingleHydronicRadiatorEmitter(input);
  if (input?.kind === 'SINGLE_NON_DUCTED_AIR') return resolveDhSingleAirEmitter(input);
  return resolveDhSingleJouleEmitter(input as DhSingleJouleEmitterInput);
}

interface DhSingleEmitterHeatingStepBase {
  readonly thermal: Omit<DhGroupThermalStepInput,
    'heatingEmission' | 'emitterConvectiveFraction' | 'sensorAirFraction'>;
  readonly emitter: DhSingleHeatingEmitterInput | EmittersOfUnlikeHomesInput | EmittersOfPartsInput;
  readonly heatingSetpoint: Kelvin;
  /** Genuine effective generation-season authorization (§8.1.3.6), not Th-B season state. */
  readonly effectiveHeatingAuthorized: boolean;
  /** 🔧 AMB-140: a floor cooled with the ground also works in Th-D, which only leaves air conditioning out (§13.5.3.1). */
  readonly groundCooling?: GroundCoolingOffer;
}

export type DhSingleEmitterHeatingStepInput = DhSingleEmitterHeatingStepBase & (
  | { readonly restartHeatingSetpoint: Kelvin; readonly restart?: never }
  | { readonly restart: { readonly kind: 'NOT_APPLICABLE_TH_D' }; readonly restartHeatingSetpoint?: never }
);

export interface DhSingleEmitterHeatingStepResult {
  readonly emitter: DhSingleJouleEmitter;
  readonly correctedHeatingSetpoint: Kelvin;
  readonly heatingEngaged: boolean;
  readonly heatingPower: Watts;
  /** Eq. 810, one hour and explicitly absent back loss; not generator consumption. */
  readonly emitterEnergyRequest: WattHours;
  /** REQ-050/Table8: same-hour emitter demand before seasonal authorization. */
  readonly ungatedEmitterEnergyRequest: WattHours;
  /** Raw physical endpoints/means from §5.21, used for next-hour state. */
  readonly thermal: DhGroupThermalStepResult;
  /** §8.1.3.9 operative output: raw operative minus active spatial/temporal drift. */
  readonly operativeTemperature: Kelvin;
  readonly meanOperativeTemperature: Kelvin;
  readonly operativeDrift: KelvinDifference;
  /** Only in a house whose floor is cooled with the ground. */
  readonly groundCooling?: GroundCoolingHour;
}

/** The hour with the floor cooled with the ground. `thermal` is absent if nothing is taken out. `free` is the hour without emission. */
function coolWithGround({ groundCooling, thermal }: DhSingleEmitterHeatingStepInput, free: DhGroupThermalStepResult, heating: boolean):
  { readonly hour: GroundCoolingHour; readonly thermal?: DhGroupThermalStepResult } | undefined {
  const emit = (emitterConvectiveFraction: number, sensorAirFraction: number, power: Watts) => calculateDhGroupThermalStep({
    ...thermal, emitterConvectiveFraction, sensorAirFraction, heatingEmission: power, cooledWithGround: true });
  const cooled = coolRoomsWithGround(groundCooling, heating, { line: (convective, sensor) => emit(convective, sensor, watts(0)).behaviorLine,
    free: () => ({ airC: kelvinToCelsius(free.meanTemperatures.air), radiantC: kelvinToCelsius(free.meanTemperatures.meanRadiant) }) });
  if (cooled === undefined || cooled.power === 0) return cooled && { hour: cooled.hour };
  return { hour: cooled.hour, thermal: { ...emit(COOLED_FLOOR_CONVECTIVE_SHARE, COOLED_FLOOR_SENSOR_AIR_SHARE, cooled.power), behaviorLine: free.behaviorLine } };
}

/**
 * @source ✅ Annexe III §8.1.3.3–.7, Eqs. 800–810; §8.1.3.9 Eqs. 825–827;
 *   §13.5.3.1/.6: AC disabled, operative output consumes the emission model.
 * REQ-048: genuine hourly demand is consumed; annual producer inputs stay explicit.
 * REQ-014 / REQ-015: current free-evolution means and identical response/forcing.
 */
export function calculateDhSingleEmitterHeatingStep(
  input: DhSingleEmitterHeatingStepInput
): DhSingleEmitterHeatingStepResult {
  if (input.emitter.kind === 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_BATH_ELECTRIC' && input.emitter.groupId !== input.thermal.groupId) throw new Error('Manual log emission must belong to the actual thermal group.');
  if (input.emitter.kind === 'PELLET_STOVE_B_ELECTRIC_BATH_ELECTRIC' && input.emitter.groupId !== input.thermal.groupId) throw new Error('Pellet emission must belong to the actual thermal group.');
  if (input.emitter.kind === 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL' && input.emitter.groupId !== input.thermal.groupId) throw new Error('Paired Joule emission must belong to the actual thermal group.');
  if (isAirUnitWithHeaters(input.emitter) && input.emitter.groupId !== input.thermal.groupId) throw new Error('The air unit with electric heaters must belong to the actual thermal group.');
  const emitter = resolveDhSingleHeatingEmitter(input.emitter);
  const base = requireDhTemperature(input.heatingSetpoint, 'heating setpoint');
  let selectedHeatingSetpoint: Kelvin;
  if (input.restart !== undefined) {
    // REQ-050. Section 8.5 applies restart only to consumption. Th-D omits the modifier entirely.
    if (input.restart === null || input.restart.kind !== 'NOT_APPLICABLE_TH_D' ||
        input.restartHeatingSetpoint !== undefined) {
      throw new Error('DH restart must be explicitly NOT_APPLICABLE_TH_D without a numeric restart target.');
    }
    selectedHeatingSetpoint = base;
  } else {
    selectedHeatingSetpoint = kelvin(Math.max(base,
      requireDhTemperature(input.restartHeatingSetpoint, 'restart heating setpoint')));
  }
  if (typeof input.effectiveHeatingAuthorized !== 'boolean') {
    throw new Error('DH effective heating authorization must be explicitly boolean.');
  }
  const thermalInput = input.thermal as DhGroupThermalStepInput;
  if (thermalInput === undefined || thermalInput === null || thermalInput.heatingEmission !== undefined ||
      thermalInput.emitterConvectiveFraction !== undefined || thermalInput.sensorAirFraction !== undefined) {
    throw new Error('DH thermal inputs must omit heating power and emitter/sensor fractions owned by this producer.');
  }
  const correctedHeatingSetpoint = requireDhTemperature(kelvin(
    selectedHeatingSetpoint + emitter.spatialVariation + emitter.temporalVariation + emitter.presenceCorrection
  ), 'corrected heating setpoint');
  const preparedInput = {
    ...input.thermal, emitterConvectiveFraction: emitter.convectiveFraction,
    sensorAirFraction: emitter.sensorAirFraction,
  };
  // An explicit zero-emission trial is a source calculation, not an authored
  // input default. Both calls are pure and use identical prior state/forcing.
  const free = calculateDhGroupThermalStep({ ...preparedInput, heatingEmission: watts(0) });
  const demandEngaged = free.behaviorLine.thetaSd0 < kelvinToCelsius(correctedHeatingSetpoint);
  const ungatedHeatingPower = demandEngaged
    ? Math.max(0, free.behaviorLine.a0 + free.behaviorLine.a1 * kelvinToCelsius(correctedHeatingSetpoint)) : 0;
  if (!Number.isFinite(ungatedHeatingPower)) throw new Error('DH required heating power is not finite.');
  const heatingEngaged = input.effectiveHeatingAuthorized && demandEngaged;
  const heatingPower = heatingEngaged ? ungatedHeatingPower : 0;
  const ground = coolWithGround(input, free, heatingPower > 0);
  const thermal = ground?.thermal ?? (heatingPower === 0 ? free
    : calculateDhGroupThermalStep({ ...preparedInput, heatingEmission: watts(heatingPower) }));
  // Eq. 809 id_bch is zero at zero useful power. Eqs. 825/826 subtract only
  // spatial/temporal drift from operative outputs; raw node states stay intact.
  const operativeDrift = kelvinDifference(heatingPower > 0 ? emitter.spatialVariation + emitter.temporalVariation : 0);
  return {
    emitter, correctedHeatingSetpoint, heatingEngaged, heatingPower: watts(heatingPower),
    // REQ-066 / Eq810: ideal room power remains useful; water request includes back loss.
    emitterEnergyRequest: wattHours(heatingPower / (1 - emitter.backLossFraction)),
    ungatedEmitterEnergyRequest: wattHours(ungatedHeatingPower / (1 - emitter.backLossFraction)),
    thermal, operativeDrift, ...(ground === undefined ? {} : { groundCooling: ground.hour }),
    operativeTemperature: requireDhTemperature(kelvin(thermal.finalState.operative - operativeDrift), 'emission operative endpoint'),
    meanOperativeTemperature: requireDhTemperature(kelvin(thermal.meanTemperatures.operative - operativeDrift), 'emission operative mean'),
  };
}

export interface PairedJouleRoom {
  readonly roomId: string;
  readonly areaM2: number;
  readonly source: string;
}
export interface PairedJouleEmitter {
  readonly emitterId: string;
  readonly generatorId: string;
  readonly generationId: string;
  readonly rooms: readonly PairedJouleRoom[];
  readonly convectionCategory: DhHeatingConvectionCategory;
  readonly spatialClass: DhHeatingSpatialClass;
  readonly ceilingBand: DhEmitterCeilingBand;
  /** §8.1.3.1.6 status (REQ-097/104): the shared heating contract with the Joule certified floor of 0.2 K. */
  readonly temporalControl: DhHeatingTemporalControl;
  readonly servedEnergyRatio: 1;
  readonly presenceDetection: 'NONE';
  readonly localFans: 'NONE';
  readonly backLoss: 'NONE';
  readonly boost: 'NONE';
  readonly source: string;
}
export interface PairedJouleTowelEmitterInput {
  readonly kind: 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL';
  readonly groupId: string;
  readonly groupAreaM2: number;
  /** Actual complete room inventory; emitter lists partition these exact records. */
  readonly rooms: readonly PairedJouleRoom[];
  readonly roomCoverage: 'ALL_ROOMS_DISJOINT';
  readonly generationScope: 'EACH_SERVES_ONLY_THIS_GROUP';
  readonly programming: 'ONE_GROUP_COMMON_PROGRAMMING';
  readonly distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0';
  readonly ordinary: PairedJouleEmitter;
  readonly towel: PairedJouleEmitter & { readonly convectionCategory: 'WALL_RADIANT' };
  readonly source: string;
}
const pairKeys = ['kind', 'groupId', 'groupAreaM2', 'rooms', 'roomCoverage', 'generationScope', 'programming', 'distribution', 'ordinary', 'towel', 'source'];
const emitterKeys = ['emitterId', 'generatorId', 'generationId', 'rooms', 'convectionCategory', 'spatialClass', 'ceilingBand',
  'temporalControl', 'servedEnergyRatio', 'presenceDetection', 'localFans', 'backLoss', 'boost', 'source'];
function record(value: unknown, keys: readonly string[], label: string): void {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !keys.includes(key)) || keys.some(key => !Object.hasOwn(value, key))) {
    throw new Error(`Paired Joule ${label} requires its complete closed declaration.`);
  }
}
function named(value: string, label: string): void {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Paired Joule requires actual ${label}.`);
}
function roomInventory(rooms: readonly PairedJouleRoom[], label: string): Map<string, PairedJouleRoom> {
  if (!Array.isArray(rooms) || rooms.length === 0) throw new Error(`Paired Joule ${label} requires actual rooms.`);
  const inventory = new Map<string, PairedJouleRoom>();
  for (const room of rooms) {
    record(room, ['roomId', 'areaM2', 'source'], `${label} room`);
    named(room.roomId, 'roomId'); named(room.source, 'room source');
    if (!Number.isFinite(room.areaM2) || room.areaM2 <= 0 || inventory.has(room.roomId)) {
      throw new Error(`Paired Joule ${label} requires unique actual rooms with finite positive areas.`);
    }
    inventory.set(room.roomId, room);
  }
  return inventory;
}
/** REQ-097/100/104: each paired or complementary electric emitter resolves through the one shared heating contract with the Joule floor. */
function temporal(control: DhHeatingTemporalControl, label: string): number {
  const keys = control?.status === 'SOURCE_DEFAULT' ? DH_HEATING_TEMPORAL_CONTROL_KEYS.SOURCE_DEFAULT
    : control?.status === 'CERTIFIED' ? DH_HEATING_TEMPORAL_CONTROL_KEYS.CERTIFIED : DH_HEATING_TEMPORAL_CONTROL_KEYS.JUSTIFIED;
  record(control, keys, 'Joule temporal control');
  return resolveHeatingTemporalVariation(label, control, 'JOULE');
}
/**
 * ✅ Annexe III §8.1.3.1.8 Eqs796–798: Rat_s=actual served room area/Agr; Rat_t=1 on disjoint rooms.
 * Both emitters use the same Table 82, 85 and 87 values and §8.1.3.1.7 rules as single emitters.
 * Eq810/824 allocation follows after the one group ideal-emission step, never from nominal capacity.
 */
export function resolvePairedJouleTowelEmission(input: PairedJouleTowelEmitterInput): {
  readonly equivalent: DhSingleJouleEmitter; readonly shares: { readonly ordinary: number; readonly towel: number };
} {
  record(input, pairKeys, 'pair'); named(input.groupId, 'groupId'); named(input.source, 'pair source');
  if (input.kind !== 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL' || !Number.isFinite(input.groupAreaM2) || input.groupAreaM2 <= 0 ||
      input.roomCoverage !== 'ALL_ROOMS_DISJOINT' || input.generationScope !== 'EACH_SERVES_ONLY_THIS_GROUP' ||
      input.programming !== 'ONE_GROUP_COMMON_PROGRAMMING' || input.distribution !== 'FICTITIOUS_LOSSLESS_ID_TYPE_0') {
    throw new Error('Paired Joule requires one actual group, complete disjoint rooms and singleton common-programme lossless topology.');
  }
  const inventory = roomInventory(input.rooms, 'group'), seen = new Set<string>();
  const resolve = (emitter: PairedJouleEmitter, role: 'ordinary' | 'towel') => {
    record(emitter, emitterKeys, role);
    for (const key of ['emitterId', 'generatorId', 'generationId', 'source'] as const) named(emitter[key], `${role}.${key}`);
    if (emitter.servedEnergyRatio !== 1 || emitter.presenceDetection !== 'NONE' || emitter.localFans !== 'NONE' ||
        emitter.backLoss !== 'NONE' || emitter.boost !== 'NONE' ||
        !Object.hasOwn(CONVECTIVE_FRACTIONS, emitter.convectionCategory) ||
        !Object.hasOwn(SPATIAL_VARIATIONS, emitter.spatialClass) || !Object.hasOwn(CEILING_COLUMNS, emitter.ceilingBand) ||
        (role === 'towel' && emitter.convectionCategory !== 'WALL_RADIANT')) {
      throw new Error(`Paired Joule ${role} requires actual table cells and explicit absent local controls/fans/backloss/boost.`);
    }
    const rooms = roomInventory(emitter.rooms, role); let area = 0;
    for (const [id, room] of rooms) {
      const actual = inventory.get(id);
      if (!actual || seen.has(id) || room.areaM2 !== actual.areaM2 || room.source !== actual.source) {
        throw new Error('Paired Joule emitter rooms must partition the complete actual room inventory, without overlap or changed areas/source.');
      }
      seen.add(id); area += room.areaM2;
    }
    return { area, convective: CONVECTIVE_FRACTIONS[emitter.convectionCategory],
      spatial: SPATIAL_VARIATIONS[emitter.spatialClass][CEILING_COLUMNS[emitter.ceilingBand]], temporal: temporal(emitter.temporalControl, `Paired Joule ${role}`) };
  };
  const ordinary = resolve(input.ordinary, 'ordinary'), towel = resolve(input.towel, 'towel');
  // 🔧 The relative tolerance of 1e-9 covers arithmetic rounding only.
  // Exact room ID/area/source matching and complete disjoint inventory checks above remain mandatory.
  const areaDistance = Math.abs(ordinary.area + towel.area - input.groupAreaM2);
  if (seen.size !== inventory.size || areaDistance > NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE * input.groupAreaM2 ||
      input.ordinary.emitterId === input.towel.emitterId || input.ordinary.generatorId === input.towel.generatorId ||
      input.ordinary.generationId === input.towel.generationId) throw new Error('Paired Joule requires complete actual group coverage and distinct emitter/generator/generation identities.');
  const ratios = { ordinary: ordinary.area / input.groupAreaM2, towel: towel.area / input.groupAreaM2 };
  const ratioSum = ratios.ordinary + ratios.towel;
  // ✅ §8.1.3.2: physical Rat_sum must be≤1. Only representational overflow of the admitted complete
  // room partition may lie just above1; invalid physical overcoverage is refused, never clamped/normalized away.
  if (!Number.isFinite(ratioSum) || ratioSum <= 0 ||
      (ratioSum > 1 && ratioSum - 1 > NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE)) {
    throw new Error('Paired Joule physical Rat_sum must be positive and at most1, with arithmetic roundoff only.');
  }
  const shares = { ordinary: ratios.ordinary / ratioSum, towel: ratios.towel / ratioSum };
  return { shares, equivalent: { convectiveFraction: shares.ordinary * ordinary.convective + shares.towel * towel.convective,
    sensorAirFraction: .5, spatialVariation: kelvinDifference(shares.ordinary * ordinary.spatial + shares.towel * towel.spatial),
    temporalVariation: kelvinDifference(shares.ordinary * ordinary.temporal + shares.towel * towel.temporal),
    presenceCorrection: kelvinDifference(0), backLossFraction: 0 } };
}

/** REQ-100: explicit actual rooms and boundaries of the selected §8.2.4.1 arm. */
export interface PelletHeatedRoom extends PairedJouleRoom {
  readonly use: 'DAY' | 'NIGHT' | 'BATHROOM';
  readonly part: 'A' | 'B' | 'BATH' | 'O';
  readonly levelId: string;
  readonly complementaryEmitter: 'NONE' | 'B_ELECTRIC' | 'BATH_ELECTRIC' | 'O_ELECTRIC';
  readonly additionalEmitterReservation: 'NONE' | 'PRESENT';
}
export interface PelletRoomConnection {
  readonly firstRoomId: string;
  readonly secondRoomId: string;
  readonly kind: 'OPEN_PASSAGE' | 'OPENABLE_DOOR' | 'NON_OPENABLE_BARRIER';
  readonly source: string;
}
export interface PelletStoveEmitter {
  readonly emitterId: string;
  readonly generatorId: string;
  readonly generationId: string;
  readonly stoveRoomId: string;
  readonly type: 'NON_ACCUMULATION_PELLET';
  readonly stopControl: 'MANUAL';
  readonly temperatureRegulation: 'ROOM_THERMOSTAT';
  readonly presenceDetection: 'NONE';
  readonly localFans: 'NONE';
  readonly backLoss: 'NONE';
  readonly source: string;
}
export interface PelletComplementaryEmitterInput {
  readonly kind: 'PELLET_STOVE_B_ELECTRIC_BATH_ELECTRIC';
  readonly groupId: string;
  readonly groupAreaM2: number;
  readonly levelId: string;
  readonly rooms: readonly PelletHeatedRoom[];
  readonly connections: readonly PelletRoomConnection[];
  readonly roomCoverage: 'COMPLETE_SINGLE_LEVEL_ACTUAL_ROOMS' | 'COMPLETE_ACTUAL_ROOMS';
  /** Actual useful surfaces, not physical floor footprints. Required only by COMPLETE_ACTUAL_ROOMS. */
  readonly levelInventory?: readonly { readonly levelId: string; readonly areaM2: number; readonly source: string }[];
  readonly outsideElectric?:
    | { readonly kind: 'COMMON_WITH_B'; readonly emitterId: string; readonly generatorId: string; readonly generationId: string; readonly source: string }
    | { readonly kind: 'DISTINCT'; readonly emitter: PairedJouleEmitter; readonly source: string };
  readonly generationScope: 'EACH_SERVES_ONLY_THIS_GROUP';
  readonly programming: 'ONE_GROUP_COMMON_PROGRAMMING';
  readonly distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0';
  readonly stove: PelletStoveEmitter;
  readonly electricB: PairedJouleEmitter;
  readonly electricBath: PairedJouleEmitter;
  readonly source: string;
}
/** ✅ §8.2.4.1 table / Eqs796–798: source-defined room weights, never capacity shares. */
export function resolvePelletComplementaryEmission(declaration: PelletComplementaryEmitterInput): {
  readonly equivalent: DhSingleJouleEmitter;
  readonly shares: { readonly stove: number; readonly electricB: number; readonly electricBath: number; readonly electricO?: number };
  readonly areas: { readonly A: number; readonly B: number; readonly bath: number; readonly O?: number };
} {
  const input = captureOwnData(declaration, 'pelletHeatingInstallation.emitter');
  const extended = input.roomCoverage === 'COMPLETE_ACTUAL_ROOMS';
  record(input, ['kind', 'groupId', 'groupAreaM2', 'levelId', 'rooms', 'connections', 'roomCoverage',
    'generationScope', 'programming', 'distribution', 'stove', 'electricB', 'electricBath', 'source',
    ...(extended ? ['levelInventory'] : []), ...(input.outsideElectric === undefined ? [] : ['outsideElectric'])], 'pellet emitter');
  if (!extended && input.outsideElectric !== undefined) throw new Error('Outside rooms require complete actual level/room ownership.');
  const levels = new Map<string, number>();
  if (extended) {
    if (!Array.isArray(input.levelInventory) || input.levelInventory.length < 1 || input.levelInventory.length > 2) throw new Error('Pellet levels require one or two actual useful-area records.');
    for (const level of input.levelInventory) {
      record(level, ['levelId', 'areaM2', 'source'], 'pellet level'); named(level.levelId, 'level identity'); named(level.source, 'level source');
      if (levels.has(level.levelId) || !Number.isFinite(level.areaM2) || level.areaM2 <= 0) throw new Error('Pellet level useful areas must be unique finite positive source facts.');
      levels.set(level.levelId, level.areaM2);
    }
  } else levels.set(input.levelId, input.groupAreaM2);
  named(input.groupId, 'pellet group'); named(input.levelId, 'pellet level'); named(input.source, 'pellet source');
  if (input.kind !== 'PELLET_STOVE_B_ELECTRIC_BATH_ELECTRIC' || !Number.isFinite(input.groupAreaM2) || input.groupAreaM2 <= 0 ||
      (!extended && input.roomCoverage !== 'COMPLETE_SINGLE_LEVEL_ACTUAL_ROOMS') || input.generationScope !== 'EACH_SERVES_ONLY_THIS_GROUP' ||
      input.programming !== 'ONE_GROUP_COMMON_PROGRAMMING' || input.distribution !== 'FICTITIOUS_LOSSLESS_ID_TYPE_0' ||
      !Array.isArray(input.rooms) || input.rooms.length < 3 || !Array.isArray(input.connections)) {
    throw new Error('Pellet heating requires complete sourced single-level rooms and the selected three-owner topology.');
  }
  const rooms = new Map<string, PelletHeatedRoom>(), areas: { A: number; B: number; bath: number; O?: number } = { A: 0, B: 0, bath: 0 };
  let outsideArea = 0;
  for (const room of input.rooms) {
    record(room, ['roomId', 'areaM2', 'source', 'use', 'part', 'levelId', 'complementaryEmitter', 'additionalEmitterReservation'], 'pellet room');
    named(room.roomId, 'room identity'); named(room.source, 'room source');
    if (rooms.has(room.roomId) || !Number.isFinite(room.areaM2) || room.areaM2 <= 0 || !levels.has(room.levelId) ||
        !['DAY', 'NIGHT', 'BATHROOM'].includes(room.use) || !['A', 'B', 'BATH', ...(extended ? ['O'] : [])].includes(room.part) ||
        !['NONE', 'PRESENT'].includes(room.additionalEmitterReservation)) throw new Error('Pellet room inventory has invalid area, level, use or ownership.');
    if (room.part === 'A') {
      if (room.use !== 'DAY' || room.complementaryEmitter !== 'NONE' || room.additionalEmitterReservation !== 'NONE') throw new Error('Part A requires actual stove-only day space without another emitter or reservation.');
      areas.A += room.areaM2;
    } else if (room.part === 'B') {
      if (room.use === 'BATHROOM' || room.complementaryEmitter !== 'B_ELECTRIC') throw new Error('Part B requires actual complementary electric heating outside bathrooms.');
      areas.B += room.areaM2;
    } else if (room.part === 'O') {
      const outside = input.outsideElectric;
      if (!outside || room.use === 'BATHROOM' || room.complementaryEmitter !== (outside.kind === 'COMMON_WITH_B' ? 'B_ELECTRIC' : 'O_ELECTRIC')) throw new Error('Outside stove service requires its actual full-electric owner.');
      outsideArea += room.areaM2;
    } else {
      if (room.use !== 'BATHROOM' || room.complementaryEmitter !== 'BATH_ELECTRIC') throw new Error('Every bathroom requires its actual separate electric heating.');
      areas.bath += room.areaM2;
    }
    rooms.set(room.roomId, room);
  }
  // 🔧 Require all room areas. The relative tolerance of 1e-9 covers arithmetic rounding only.
  if ((outsideArea > 0) !== (input.outsideElectric !== undefined)) throw new Error('Outside electric ownership belongs exactly to actual O rooms.');
  if (extended) {
    areas.O = outsideArea;
    for (const [levelId, area] of levels) {
      const actual = [...rooms.values()].filter(room => room.levelId === levelId).reduce((total, room) => total + room.areaM2, 0);
      if (!Number.isFinite(actual) || Math.abs(actual - area) > NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE * area) throw new Error('Pellet actual rooms must close every declared useful level surface.');
    }
  }
  const sum = areas.A + areas.B + areas.bath + outsideArea;
  if (areas.A <= 0 || areas.B <= 0 || areas.bath <= 0 || areas.A + areas.B > 100 || areas.A <= areas.bath + outsideArea ||
      Math.abs(sum - input.groupAreaM2) > NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE * input.groupAreaM2) {
    throw new Error('Pellet useful areas must cover the actual group, connected A+B at most100m² and principal wood A>bath+O.');
  }
  record(input.stove, ['emitterId', 'generatorId', 'generationId', 'stoveRoomId', 'type', 'stopControl',
    'temperatureRegulation', 'presenceDetection', 'localFans', 'backLoss', 'source'], 'stove emitter');
  for (const key of ['emitterId', 'generatorId', 'generationId', 'stoveRoomId', 'source'] as const) named(input.stove[key], `stove.${key}`);
  if (input.stove.type !== 'NON_ACCUMULATION_PELLET' || input.stove.stopControl !== 'MANUAL' ||
      input.stove.temperatureRegulation !== 'ROOM_THERMOSTAT' || input.stove.presenceDetection !== 'NONE' ||
      input.stove.localFans !== 'NONE' || input.stove.backLoss !== 'NONE' || rooms.get(input.stove.stoveRoomId)?.part !== 'A' || rooms.get(input.stove.stoveRoomId)?.levelId !== input.levelId) {
    throw new Error('Selected pellet stove must be in actual A space, non-accumulation, thermostat/manual-stop, without additional local equipment.');
  }
  const seenConnections = new Set<string>();
  for (const edge of input.connections) {
    record(edge, ['firstRoomId', 'secondRoomId', 'kind', 'source'], 'room boundary'); named(edge.source, 'boundary source');
    const first = rooms.get(edge.firstRoomId), second = rooms.get(edge.secondRoomId), key = [edge.firstRoomId, edge.secondRoomId].sort().join('|');
    if (!first || !second || first === second || seenConnections.has(key) || !['OPEN_PASSAGE', 'OPENABLE_DOOR', 'NON_OPENABLE_BARRIER'].includes(edge.kind)) throw new Error('Actual pellet room boundaries must be uniquely owned and complete.');
    if (first.part === 'A' && second.part === 'A' && edge.kind !== 'OPEN_PASSAGE') throw new Error('A door separates the other room from stove-only part A.');
    seenConnections.add(key);
  }
  const reachable = (partAOnly: boolean): Set<string> => {
    const seen = new Set([input.stove.stoveRoomId]); let changed = true;
    while (changed) {
      changed = false;
      for (const edge of input.connections) {
        if (edge.kind === 'NON_OPENABLE_BARRIER' || (partAOnly && (edge.kind !== 'OPEN_PASSAGE' ||
            rooms.get(edge.firstRoomId)?.part !== 'A' || rooms.get(edge.secondRoomId)?.part !== 'A'))) continue;
        if (seen.has(edge.firstRoomId) && !seen.has(edge.secondRoomId)) { seen.add(edge.secondRoomId); changed = true; }
        if (seen.has(edge.secondRoomId) && !seen.has(edge.firstRoomId)) { seen.add(edge.firstRoomId); changed = true; }
      }
    }
    return seen;
  };
  const connected = reachable(false), aSpace = reachable(true);
  for (const room of rooms.values()) {
    if ((room.part === 'A' && !aSpace.has(room.roomId)) || (room.part === 'B' && !connected.has(room.roomId))) throw new Error('Actual A/B rooms must have the declared stove-space/aerodynamic connection.');
  }
  const electric = (emitter: PairedJouleEmitter, part: 'B' | 'BATH' | 'O') => {
    record(emitter, emitterKeys, `pellet ${part} electric`);
    for (const key of ['emitterId', 'generatorId', 'generationId', 'source'] as const) named(emitter[key], `${part}.${key}`);
    if (emitter.servedEnergyRatio !== 1 || emitter.presenceDetection !== 'NONE' || emitter.localFans !== 'NONE' || emitter.backLoss !== 'NONE' || emitter.boost !== 'NONE' ||
        !Object.hasOwn(CONVECTIVE_FRACTIONS, emitter.convectionCategory) || !Object.hasOwn(SPATIAL_VARIATIONS, emitter.spatialClass) || !Object.hasOwn(CEILING_COLUMNS, emitter.ceilingBand)) throw new Error('Complementary electric emitters require explicit source table cells and absent extras.');
    const listed = roomInventory(emitter.rooms, part), actual = [...rooms.values()].filter(room => room.part === part || (part === 'B' && input.outsideElectric?.kind === 'COMMON_WITH_B' && room.part === 'O'));
    if (listed.size !== actual.length || actual.some(room => listed.get(room.roomId)?.areaM2 !== room.areaM2 || listed.get(room.roomId)?.source !== room.source)) throw new Error('Actual electric emitter rooms must exactly match their source-owned B/bath inventory.');
    return { convection: CONVECTIVE_FRACTIONS[emitter.convectionCategory], spatial: SPATIAL_VARIATIONS[emitter.spatialClass][CEILING_COLUMNS[emitter.ceilingBand]], temporal: temporal(emitter.temporalControl, `Pellet complementary ${part} electric`) };
  };
  let outside: ReturnType<typeof electric> | undefined;
  if (input.outsideElectric !== undefined) {
    const selected = input.outsideElectric; named(selected.source, 'outside electric source');
    if (selected.kind === 'COMMON_WITH_B') {
      record(selected, ['kind', 'emitterId', 'generatorId', 'generationId', 'source'], 'common outside electric owner');
      for (const key of ['emitterId', 'generatorId', 'generationId'] as const) if (selected[key] !== input.electricB[key]) throw new Error('Common B/O service requires the same actual owned emitter and generation, not a shared label.');
    } else if (selected.kind === 'DISTINCT') {
      record(selected, ['kind', 'emitter', 'source'], 'distinct outside electric owner'); outside = electric(selected.emitter, 'O');
      for (const key of ['emitterId', 'generatorId', 'generationId'] as const) if ([input.stove[key], input.electricB[key], input.electricBath[key]].includes(selected.emitter[key])) throw new Error('Distinct O electric service requires its own actual emitter and generation.');
    } else throw new Error('Outside electric service requires a closed common or distinct ownership election.');
  }
  const b = electric(input.electricB, 'B'), bath = electric(input.electricBath, 'BATH');
  for (const key of ['emitterId', 'generatorId', 'generationId'] as const) {
    if (new Set([input.stove[key], input.electricB[key], input.electricBath[key]]).size !== 3) throw new Error('Pellet and complementary electric heating require three distinct actual owners.');
  }
  // AMB-096: rooms beyond the 100 m² of the stove are a part of their own, with a share of 1, over the area of the group.
  const ratios = { stove: (areas.A + .5 * areas.B) / input.groupAreaM2,
    electricB: (.5 * areas.B + (input.outsideElectric?.kind === 'COMMON_WITH_B' ? outsideArea : 0)) / input.groupAreaM2,
    electricBath: areas.bath / input.groupAreaM2 };
  const outsideRatio = input.outsideElectric?.kind === 'DISTINCT' ? outsideArea / input.groupAreaM2 : 0;
  const ratioSum = ratios.stove + ratios.electricB + ratios.electricBath + outsideRatio;
  if (!Number.isFinite(ratioSum) || ratioSum <= 0 || (ratioSum > 1 && ratioSum - 1 > NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE)) throw new Error('Pellet physical service contributions must not exceed the actual group.');
  const shares = { stove: ratios.stove / ratioSum, electricB: ratios.electricB / ratioSum, electricBath: ratios.electricBath / ratioSum,
    ...(outside === undefined ? {} : { electricO: outsideRatio / ratioSum }) };
  const servedLevels = new Set([...rooms.values()].filter(room => room.part === 'A' || room.part === 'B').map(room => room.levelId));
  // ✅ Table83: the appliance SERVES one (.9K) or two (1.4K) levels, independently of house count.
  const stoveSpatial = servedLevels.size === 1 ? .9 : 1.4;
  const outsideShare = outsideRatio / ratioSum;
  const outsideContribution = outside === undefined ? { convection: 0, spatial: 0, temporal: 0 } : outside;
  // ✅ Tables83/88/85 actual served levels/thermostat/nonaccumulation stove: .9 or1.4K/2K/.5; §8.1 Psd=.5.
  return { areas, shares, equivalent: { convectiveFraction: shares.stove * .5 + shares.electricB * b.convection + shares.electricBath * bath.convection + outsideShare * outsideContribution.convection,
    sensorAirFraction: .5, spatialVariation: kelvinDifference(shares.stove * stoveSpatial + shares.electricB * b.spatial + shares.electricBath * bath.spatial + outsideShare * outsideContribution.spatial),
    temporalVariation: kelvinDifference(shares.stove * 2 + shares.electricB * b.temporal + shares.electricBath * bath.temporal + outsideShare * outsideContribution.temporal),
    presenceCorrection: kelvinDifference(0), backLossFraction: 0 } };
}
