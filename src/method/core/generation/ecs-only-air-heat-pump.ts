/**
 * REQ-080 / REQ-081 / REQ-082 / AMB-063 / AMB-171: one outdoor-air or extracted-air thermodynamic water heater
 * (chauffe-eau thermodynamique, CET) generator charging its own type0 tank.
 *
 * ✅ Annexe III §8.23.3.2 ECS-only category: « un seul mode de fonctionnement, production
 * ECS, est disponible pour le générateur, qui doit nécessairement être associé à un
 * assemblage production-stockage ». Use §8.23.3.7.4 at part load and
 * §8.23.3.7.6 at zero load. Section 8.23.3.7.5 applies to dual-service units.
 */
import { type Celsius, type Watts, type WattHours, type WattsPerKelvin, hours, wattHours, watts } from '../../utils/units.js';
import { powerForWater, type RoomMachineHour, type WaterIdleRatioInput } from './one-machine-for-rooms-and-water.js';
import { prepareContinuousPoint, variableCompressorAtPartLoad, type ContinuousPoint, type MeasuredPerformanceStatus } from './heating-thermodynamic-matrix.js';
import {
  ECS_PIVOT_COLUMN, ECS_PIVOT_ROW, ECS_AIR_C, ECS_EXTRACTED_AIR_C, ECS_EXTRACTED_AIR_PIVOT_COLUMN,
  prepareAirWaterEcsMatrix, prepareExtractedAirEcsMatrix, interpolateEcs, ecsOutsideLimits, type ExtractedAirWaterEcsProduct,
  type AirWaterHeatPumpEcsInput, type AirWaterHeatPumpEcsMeasuredPivotProduct, type PreparedEcsMatrix,
} from './air-water-ecs-matrix.js';
import { mostHeatFromExtractedAir, type ExtractedAirHour, type ExtractedAirSource } from '../ventilation/extracted-air.js';

/** ✅ Annexe III §8.23.3.6.2: « Deq est conventionnellement fixée à 0,5 minutes ». */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.6.2 (A29524): Deq is conventionally0.5 minutes.
 * A fixed cycling-irreversibility duration for the admitted ECS-only on/off generator, not an hourly time-step default.
 */
export const CET_DEQ_MIN = 0.5;
/** ✅ Annexe III §8.23.3.6.2 Tableau 216: « Mode ECS | | 26 » (minutes). */
export const CET_ECS_DFOU0_MIN = 26;
/** ✅ Annexe III §8.23.3.6.1: « En mode chauffage ou ECS : Taux = 0,02 » (Statut_taux = 2). */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.23.3.6.1 (A29511–29512): source-default Taux=0.02 in heating or ECS.
 * Dimensionless ratio used only by explicit SOURCE_DEFAULT; IdCET I_aux=0 gives the same ratio in Eq2250.
 */
export const CET_ECS_DEFAULT_IDLE_RATIO = 0.02;
/**
 * ✅ Annexe III §9.22.3.5.1 Eq2251 (A:47425–47429; J:51714–51730 Eqs2304/2305): « Si I_aux = 1 (les auxiliaires sont
 * pris en compte dans les résultats d'essais) T_aux^Th-BCE = 0 ». The only certified or justified Taux an IdCET
 * unit carries; §9.22.3.5.2 pairs Statut_Taux = 0 or 1 with « voir valeur de Taux au §9.22.3.5.1 ».
 */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §9.22.3.5.1, Eq2251 (A47425–47429): Taux^Th-BCE=0 when test auxiliaries
 * are included (I_aux=1). Dimensionless ratio; §9.22.3.5.2 pairs this with the test-input CERTIFIED/JUSTIFIED status.
 * REQ-081 limits this rule to the IdCET pivot. Other products use the general idle rule.
 */
export const IDCET_TESTED_IDLE_RATIO = 0;
/** The two IdCET Taux pairs of §9.22.3.5.1–2, quoted in every refusal of a mismatching pair. */
/**
 * @source 🔧 Engineering refusal-message representation of Annexe III §9.22.3.5.1–.2 (A47413–47470):
 * Eq2250 gives I_aux=0 → Taux0.02 / Statut_Taux2; Eq2251 gives I_aux=1 → Taux0 with certified status0 or justified status1.
 * REQ-081 limits these dimensionless Taux values to the IdCET pivot.
 */
export const IDCET_IDLE_RATIO_PAIRS = 'An IdCET unit carries one of two Taux pairs (§9.22.3.5.1–2, A:47413–47470): ' +
  '« Si I_aux = 0 … T_aux^Th-BCE = 0.02 » (Eq2250) with « Statut_Taux=2 (valeur par défaut de Th-BCE) », i.e. SOURCE_DEFAULT; ' +
  'or « Si I_aux = 1 (les auxiliaires sont pris en compte dans les résultats d\'essais) T_aux^Th-BCE = 0 » (Eq2251) with ' +
  '« Statut_Taux=0 » for certified or « Statut_Taux=1 » for justified test inputs (« voir valeur de Taux au §9.22.3.5.1 »), ' +
  'i.e. CERTIFIED or JUSTIFIED with ratio 0 and the status of the IdCET pivot.';

/**
 * REQ-081: the IdCET Taux pair check (§9.22.3.5.1–2). `idle` has an admitted status; `pivotStatus` is the status
 * of the IdCET pivot (« les sorties de calcul d'IdCET sont supposées être de même nature que les données d'entrée
 * de ce calcul », A:47435), with the explicit pairings for certified inputs (A:47437–47454) and justified inputs
 * (A:47455–47470; J:51734–51774). Returns the offending field and the refusal, or undefined for an admissible pair.
 */
export function idcetIdleRatioIssue(idle: { readonly status: string; readonly ratio?: unknown },
  pivotStatus: MeasuredPerformanceStatus): { readonly field: 'ratio' | 'status'; readonly message: string } | undefined {
  if (idle.status === 'SOURCE_DEFAULT') {
    return Object.hasOwn(idle, 'ratio') ? { field: 'ratio', message: 'The SOURCE_DEFAULT Taux carries no ratio; ' +
      `Eq2250 fixes 0,02. ${IDCET_IDLE_RATIO_PAIRS}` } : undefined;
  }
  if (idle.ratio !== IDCET_TESTED_IDLE_RATIO) {
    return { field: 'ratio', message: `A ${idle.status} Taux of an IdCET unit is 0 (Eq2251); received ${String(idle.ratio)}. ` +
      `Declare SOURCE_DEFAULT when the test reports no auxiliaries (I_aux = 0). ${IDCET_IDLE_RATIO_PAIRS}` };
  }
  if (idle.status !== pivotStatus) {
    return { field: 'status', message: `The IdCET Taux status ${idle.status} differs from the pivot status ${pivotStatus}; ` +
      `§9.22.3.5.2 gives Statut_Taux the nature of the test inputs (A:47435; certified A:47437–47454, justified ` +
      `A:47455–47470). ${IDCET_IDLE_RATIO_PAIRS}` };
  }
  return undefined;
}
/**
 * @source 🔧 Engineering diagnostic label for the admitted exterior-air thermodynamic water-heater family.
 * Unitless error text; it neither provides performance nor changes the AMB-063 condenser correction or calling rule.
 */
const LABEL = 'Thermodynamic water heater';
const preparedBrand: unique symbol = Symbol('prepared-thermodynamic-water-heater');

/**
 * One CET generator on outdoor air or on extracted ventilation air. Product operands are the IdCET/NF EN 16147 outputs.
 * `kind` kept its first name when extracted air came. `upstreamSource` says which air it is.
 */
export interface ThermodynamicWaterHeaterGenerator {
  readonly kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER';
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly service: 'ECS';
  /**
   * ✅ Tableau 147 Sys_thermo_Ecs = 1 « air extérieur »; Eq1405 « La température amont
   * est celle de l'air extérieur ». Sys_thermo_Ecs = 2 is extracted air (Eq. 1407, AMB-171). Other sources are refused.
   */
  readonly upstreamSource: 'EXTERIOR_AIR' | 'AMBIENT_AIR' | 'EXTRACT_AIR' | 'GROUND_OR_WATER';
  /** Extracted air only: its ducts and its lowest temperature behind the machine. */
  readonly extractedAir?: ExtractedAirSource;
  /**
   * ✅ Eq1442: « non gainés n'ont pas de consommations d'auxiliaires amont ». Ducted units are refused. With extracted air
   * NON_DUCTED means that the machine adds no fan power to that of the ventilation (AMB-175).
   */
  readonly ducting: 'NON_DUCTED' | 'DUCTED';
  /** Rdim (Eq1295): the equal machines of this generator, which divide its work and its extracted air (Eq. 1453). One unit for each house has 1. Not taken from the IdCET test-run table (A 47141). */
  readonly identicalMachines: number;
  /** Figure 126 matrix, or Figure 127 with extracted air: IdCET measured pivot, elected source-default or declared pivot, or full measured grid. */
  readonly ecs: AirWaterHeatPumpEcsInput | AirWaterHeatPumpEcsMeasuredPivotProduct | ExtractedAirWaterEcsProduct;
  /**
   * Taux: certified, justified (×1,1) or the elected ECS source default 0,02 (§8.23.3.6.1, A:29491–29512). With the
   * IdCET pivot (`ecs.performance.kind` MEASURED_PIVOT) only the §9.22.3.5.1–2 pairs are admitted: SOURCE_DEFAULT, or
   * CERTIFIED/JUSTIFIED with ratio 0 and the pivot's status (`idcetIdleRatioIssue`).
   * THAT_OF_THE_ROOM_MACHINE when the same outdoor unit heats the rooms (AMB-300).
   */
  readonly idleRatio: WaterIdleRatioInput;
  /**
   * REQ-080 Fonc_compr, required (no conventional value in the nomenclature, A 26957):
   * ON_OFF = 2 is the output of IdCET (« Fonc_compr=2 », A 47519). VARIABLE = 1 needs `continuous` (AMB-243).
   */
  readonly compressorControl: 'ON_OFF' | 'VARIABLE';
  /** Statut_fonct_continu, LRcontmin and CcpLRcontmin (pp. 751, 809 and 810). Only for a compressor of variable speed. */
  readonly continuous?: ContinuousPoint;
  /**
   * REQ-081 i_hivernal by meaning. The nomenclature (A 22671) and the cascade algorithm
   * (A 23668–23669) number it differently; only « toute l'année » means the same in both.
   */
  readonly seasonalOperation: 'ALL_YEAR' | 'WINTER_ONLY' | 'SUMMER_ONLY';
}

export interface PreparedThermodynamicWaterHeaterGenerator extends ThermodynamicWaterHeaterGenerator {
  readonly [preparedBrand]: true;
  readonly matrix: PreparedEcsMatrix;
  /** ✅ §8.23.3.6.1 Waux,0 = Taux × {Pabs(ipivot, jpivot)} of the ECS mode. */
  readonly idlePowerPerMachine: Watts;
  readonly correctedIdleRatio: number;
  /** The lowest load without stops, for a compressor of variable speed. */
  readonly lowestLoad?: ReturnType<typeof prepareContinuousPoint>;
}

export interface ThermodynamicWaterHeaterHourRequest {
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly service: 'ECS';
  readonly storageAssemblyId: string;
  readonly endHour: number;
  /** ✅ Eq1405 θamont(h) = θext(h), the mode's conventional dry-bulb weather. */
  readonly outdoorAirC: Celsius;
  /** ✅ Eq. 1407: the air behind the fan of the extraction. Required for a machine on extracted air, and only there. */
  readonly extractedAir?: ExtractedAirHour;
  /** ✅ §9.9.3.2.4 Eqs1783–1785 θb_moy_ech at the declared condenser height. */
  readonly exchangerViewC: Celsius;
  /** ✅ Eq1815 Q_req_sto_base, zero when the controller has not activated the base. */
  readonly requestedEnergy: WattHours;
  /** REQ-081: the base generator is called (programming f_p = 1 in an operating month). */
  readonly called: boolean;
  /** AMB-063: UAhx = 6·Vtot W/K convention, or an attributable caller condenser UA. */
  readonly condenserTransferCoefficient: WattsPerKelvin;
  /** AMB-645: the most that all machines could give in the hour before, in place of this hour's in AMB-063. */
  readonly mostOfHourBefore?: WattHours;
  /** AMB-300: only for a machine that also serves the rooms. Th-D does not count electricity and leaves it out. */
  readonly roomMachine?: RoomMachineHour;
}

function finite(name: string, value: number | undefined, minimum: number, maximum = Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${LABEL} ${name} must be finite in [${minimum}, ${maximum}]; received ${value}.`);
  }
  return value;
}

/** AMB-171 to AMB-175. The air that the machine takes, with the table that goes with it. */
function requireAirSource(product: ThermodynamicWaterHeaterGenerator): void {
  const { upstreamSource, ecs, extractedAir } = product;
  if (upstreamSource !== 'EXTERIOR_AIR' && upstreamSource !== 'EXTRACT_AIR') {
    throw new Error(`${LABEL} upstreamSource ${String(upstreamSource)} is outside this admission; only exterior air (Sys_Thermo_ECS = 1, Eq1405) and extracted ventilation air (Sys_Thermo_ECS = 2, Eq. 1407) are supported. Ambient-air units need the §5.4.3.2 buffer-space producer.`);
  }
  if (product.ducting !== 'NON_DUCTED') {
    throw new Error(`${LABEL} ducting ${String(product.ducting)} is outside this admission; Eq1443 ducted upstream auxiliaries are not modelled.`);
  }
  if (!ecs || ecs.service !== 'ECS' || ecs.kind !== (upstreamSource === 'EXTRACT_AIR' ? 'AIR_EXTRACT_WATER_ECS' : 'AIR_OUTDOOR_WATER_ECS')) {
    throw new Error(`${LABEL} requires an ECS performance declaration for the air that it takes.`);
  }
  if (upstreamSource === 'EXTERIOR_AIR') {
    if (extractedAir !== undefined) throw new Error(`${LABEL} extractedAir belongs to a machine on extracted air only.`);
    return;
  }
  if (!extractedAir) throw new Error(`${LABEL} on extracted air requires extractedAir with its ducts and its lowest outlet temperature.`);
  finite('extractedAir.outsideDuctResistanceM2KPerW', extractedAir.outsideDuctResistanceM2KPerW, 0);
  finite('extractedAir.ductAmbientReductionFactor', extractedAir.ductAmbientReductionFactor, 0, 1);
  if (extractedAir.lowestOutletC !== 'NONE') finite('extractedAir.lowestOutletC', extractedAir.lowestOutletC, -50, 100);
}

/** Fonc_compr of p. 751, and the values that only a compressor of variable speed has. */
function requireCompressor({ compressorControl, continuous, idleRatio }: ThermodynamicWaterHeaterGenerator): void {
  if (compressorControl !== 'ON_OFF' && compressorControl !== 'VARIABLE') {
    throw new Error(`${LABEL} requires an explicit compressorControl (Fonc_compr) declaration; it has no conventional value.`);
  }
  if (idleRatio?.status === 'THAT_OF_THE_ROOM_MACHINE' && compressorControl !== 'ON_OFF') {
    throw new Error(`${LABEL} shares its machine with the rooms, so it makes hot water at full load only (p. 818): declare compressorControl ON_OFF.`);
  }
  if (compressorControl === 'ON_OFF' && continuous !== undefined) {
    throw new Error(`${LABEL} continuous belongs to a compressor of variable speed (compressorControl VARIABLE).`);
  }
}

/** Taux with its status. That of a machine which also serves the rooms is declared there, and is 0 here (AMB-300). */
function idleRatioOf({ idleRatio: idle, ecs }: ThermodynamicWaterHeaterGenerator): number {
  if (!idle || !['CERTIFIED', 'JUSTIFIED', 'SOURCE_DEFAULT', 'THAT_OF_THE_ROOM_MACHINE'].includes(idle.status)) {
    throw new Error(`${LABEL} idleRatio requires explicit certified, justified or source-default status.`);
  }
  if (idle.status === 'THAT_OF_THE_ROOM_MACHINE') {
    if (typeof idle.generatorId !== 'string' || !idle.generatorId.trim()) throw new Error(`${LABEL} idleRatio.generatorId must name the machine of the rooms.`);
    return 0;
  }
  if (idle.status !== 'SOURCE_DEFAULT') finite('idleRatio.ratio', idle.ratio, 0, 1);
  const pivot = 'performance' in ecs ? ecs.performance : undefined;
  if (pivot?.kind === 'MEASURED_PIVOT') {
    // ✅ §9.22.3.5.1–2 (Eqs2250/2251): the IdCET output fixes Taux from I_aux; the caller elects the status only.
    const issue = idcetIdleRatioIssue(idle, pivot.status);
    if (issue) throw new Error(`${LABEL} idleRatio.${issue.field}: ${issue.message}`);
  }
  // ✅ §8.23.3.6.1: Statut_taux 0 uncorrected, 1 « multipliée par 1,1 », 2 default 0,02 (ECS mode). Outside the IdCET
  // pivot (source-default, declared or full measured grid) this general status rule alone governs Taux.
  return finite('corrected idle ratio', idle.status === 'SOURCE_DEFAULT' ? CET_ECS_DEFAULT_IDLE_RATIO
    : idle.ratio * (idle.status === 'JUSTIFIED' ? 1.1 : 1), 0, 1);
}

/** Electric power of one machine over the hour, W, for heat that is not zero. */
function runningPower(product: PreparedThermodynamicWaterHeaterGenerator, absorbed: number, loadingRatio: number, suppliedPerMachine: number, availablePower: number,
  roomMachine: RoomMachineHour | undefined): { readonly compressor: number; readonly cycling: number; readonly auxiliary: number } {
  if (product.idleRatio.status === 'THAT_OF_THE_ROOM_MACHINE') return { ...powerForWater(absorbed, loadingRatio, roomMachine), cycling: 0 };
  const idle = product.idlePowerPerMachine, compressorFullLoad = absorbed - idle; // ✅ Eq1300.
  if (compressorFullLoad <= 0) {
    throw new Error(`${LABEL} interpolated ECS Pabs ${absorbed} W must exceed Waux0 ${idle} W during positive operation.`);
  }
  // ✅ Eqs1303, 1310 and 1317: the whole Waux0.
  if (product.lowestLoad) {
    const { compressor, cycling } = variableCompressorAtPartLoad({ label: LABEL, performanceName: 'COP', idle, loadingRatio, suppliedPerMachine,
      minimum: product.lowestLoad.continuousMinimumLoadingRatio, copRatio: product.lowestLoad.continuousCopRatioAtMinimum,
      fullLoadAbsorbedPower: absorbed, availablePower, dfou0Min: CET_ECS_DFOU0_MIN });
    return { compressor, cycling, auxiliary: idle };
  }
  return { compressor: compressorFullLoad * loadingRatio, // ✅ Eq1301.
    cycling: compressorFullLoad * CET_DEQ_MIN * loadingRatio * (1 - loadingRatio) / CET_ECS_DFOU0_MIN, auxiliary: idle }; // ✅ Eq1302.
}

/** ✅ Eq. 1324: the power at rest of a machine that is called and gives nothing. For one that also serves the rooms Eq. 1322 at LR = 0. */
const restingPower = ({ idleRatio, idlePowerPerMachine }: PreparedThermodynamicWaterHeaterGenerator, room: RoomMachineHour | undefined): number =>
  idleRatio.status !== 'THAT_OF_THE_ROOM_MACHINE' ? idlePowerPerMachine : room?.waterAlone === true ? room.idlePowerW : 0;

/** REQ-080 / REQ-082: validate the admitted family and preprocess the Figure 126 matrices once. */
export function prepareThermodynamicWaterHeaterGenerator(
  product: ThermodynamicWaterHeaterGenerator,
): PreparedThermodynamicWaterHeaterGenerator {
  if (!product || product.kind !== 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER' || product.service !== 'ECS') {
    throw new Error(`${LABEL} requires an actual ECS-only generator declaration.`);
  }
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (typeof product[key] !== 'string' || !product[key].trim()) throw new Error(`${LABEL} requires nonempty ${key}.`);
  }
  requireAirSource(product);
  if (!Number.isSafeInteger(product.identicalMachines) || product.identicalMachines < 1) {
    throw new Error(`${LABEL} identicalMachines (Rdim) must be a whole number from 1 up.`);
  }
  requireCompressor(product);
  if (product.seasonalOperation !== 'ALL_YEAR') {
    throw new Error(`${LABEL} seasonalOperation ${String(product.seasonalOperation)} is outside this admission; a type0 tank without backup is admitted only with year-round operation.`);
  }
  const onExtractedAir = product.ecs.kind === 'AIR_EXTRACT_WATER_ECS';
  const matrix = product.ecs.kind === 'AIR_EXTRACT_WATER_ECS' ? prepareExtractedAirEcsMatrix(product.ecs, LABEL)
    : prepareAirWaterEcsMatrix(product.ecs, LABEL, { admitMeasuredPivot: true });
  // Validate the derived COP and Pabs values before exposing the matrix of Figure 126 or 127.
  for (const [name, values] of [
    ['COP', matrix.cop], ['useful COP', matrix.usefulEcsCop], ['Pabs', matrix.absorbedPowerW],
  ] as const) {
    for (let row = 0; row < values.length; row++) {
      for (let column = 0; column < values[row].length; column++) {
        const value = values[row][column];
        if (!Number.isFinite(value) || value <= 0) {
          throw new Error(`${LABEL} prepared ECS ${name}[${row}][${column}] must be finite and positive; received ${value}.`);
        }
      }
    }
  }
  const correctedIdleRatio = idleRatioOf(product);
  const lowestLoad = product.compressorControl === 'VARIABLE' ? prepareContinuousPoint(LABEL, product.continuous, correctedIdleRatio) : undefined;
  const pivotAbsorbedPower = matrix.absorbedPowerW[ECS_PIVOT_ROW][onExtractedAir ? ECS_EXTRACTED_AIR_PIVOT_COLUMN : ECS_PIVOT_COLUMN];
  const idlePowerPerMachine = watts(correctedIdleRatio * pivotAbsorbedPower);
  if (!Number.isFinite(idlePowerPerMachine) || idlePowerPerMachine < 0 ||
      (correctedIdleRatio > 0 && pivotAbsorbedPower > 0 && idlePowerPerMachine === 0)) {
    throw new Error(`${LABEL} idle power must be finite and retain a positive Taux × pivot Pabs product; received ${idlePowerPerMachine} W.`);
  }
  return Object.freeze({ ...product, [preparedBrand]: true as const,
    matrix: Object.freeze({ ...matrix,
      cop: Object.freeze(matrix.cop.map(row => Object.freeze([...row]))),
      absorbedPowerW: Object.freeze(matrix.absorbedPowerW.map(row => Object.freeze([...row]))),
      usefulEcsCop: Object.freeze(matrix.usefulEcsCop.map(row => Object.freeze([...row]))),
      cellProvenance: Object.freeze(matrix.cellProvenance.map(row => Object.freeze([...row]))),
      limits: Object.freeze({ ...matrix.limits }) }),
    idlePowerPerMachine, correctedIdleRatio, ...(lowestLoad ? { lowestLoad: Object.freeze(lowestLoad) } : {}) });
}

/** The air in front of the machine. Extracted air has a flow as well, which limits the heat. */
interface SourceAir { readonly temperatureC: number; readonly extracted?: ExtractedAirHour }

function sourceAirOf(product: PreparedThermodynamicWaterHeaterGenerator, request: ThermodynamicWaterHeaterHourRequest): SourceAir {
  if ((request.extractedAir !== undefined) !== (product.upstreamSource === 'EXTRACT_AIR')) {
    throw new Error(`${LABEL} hour requires extractedAir exactly for a machine on extracted air.`);
  }
  const outdoorC = finite('outdoorAirC', request.outdoorAirC, -50, 100);
  if (request.extractedAir === undefined) return { temperatureC: outdoorC };
  finite('extractedAir.massFlowKgPerS', request.extractedAir.massFlowKgPerS, 0);
  const { identicalMachines: count } = product, { massFlowKgPerS } = request.extractedAir;
  return { temperatureC: finite('extractedAir.temperatureC', request.extractedAir.temperatureC, -50, 100),
    extracted: count === 1 ? request.extractedAir : { ...request.extractedAir, massFlowKgPerS: massFlowKgPerS / count } }; // Eq. 1453.
}

/**
 * ✅ §8.23.3.7.1–.2: full-load COP, Pabs and Pfou_pc_brut at one (θamont, θaval), with limits. The flow of the extracted air
 * comes first (Eq. 1291, p. 813) and the temperature limits after it (Eq. 1296, p. 814).
 */
function fullLoad(product: PreparedThermodynamicWaterHeaterGenerator, { temperatureC: airC, extracted }: SourceAir, waterC: number) {
  const columns = extracted === undefined ? ECS_AIR_C : ECS_EXTRACTED_AIR_C;
  const cop = finite('interpolated ECS COP', interpolateEcs(product.matrix.usefulEcsCop, airC, waterC, columns), Number.MIN_VALUE);
  const absorbed = finite('interpolated ECS Pabs', interpolateEcs(product.matrix.absorbedPowerW, airC, waterC, columns), Number.MIN_VALUE);
  const outsideLimits = ecsOutsideLimits(product.matrix.limits, airC, waterC);
  const unlimited = cop * absorbed;
  if (!outsideLimits && (!Number.isFinite(unlimited) || unlimited <= 0)) {
    throw new Error(`${LABEL} unblocked full-load supplied power must be finite and positive; received ${unlimited} W at air ${airC} °C / water ${waterC} °C.`);
  }
  if (extracted === undefined) return { cop, absorbed, outsideLimits, supplied: outsideLimits ? 0 : unlimited };
  const mostHeatFromAir = mostHeatFromExtractedAir(unlimited, absorbed, extracted, product.extractedAir!.lowestOutletC);
  return { cop, absorbed, outsideLimits, supplied: outsideLimits ? 0 : Math.min(unlimited, mostHeatFromAir), mostHeatFromAir };
}

/**
 * REQ-080 / REQ-081 / AMB-063: one CET hour.
 * 1. AMB-063 (🔧, 2012 Eqs1496–1497 carried through §9.13.2): θaval = θb_moy_ech +
 *    min(Q_req_sto; Pmax·Rdim·1 h)/(UAhx·1 h), Pmax = Pfou_pc_brut evaluated once at
 *    θb_moy_ech (0 when the limits already block the machine there).
 * 2. ✅ Eq1295 Q_req_act = Q_req/Rdim; §8.23.3.7.3 limits at θaval.
 * 3. ✅ Eqs1298–1304 (Fonc_compr = 2) or Eqs1305–1318 (Fonc_compr = 1, AMB-243) with Deq = 0,5 min and Dfou0 = 26 min.
 * 4. ✅ Eq1324 P_abs-LR = W_aux-0 at zero request or outside the limits, while called.
 */
export function calculateThermodynamicWaterHeaterHour(
  product: PreparedThermodynamicWaterHeaterGenerator, request: ThermodynamicWaterHeaterHourRequest,
) {
  if (!product || product[preparedBrand] !== true || !request) {
    throw new Error(`${LABEL} hour requires a prepared generator and request.`);
  }
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (request[key] !== product[key]) throw new Error(`${LABEL} hour ${key} does not match the prepared generator.`);
  }
  if (request.service !== 'ECS') throw new Error(`${LABEL} hour requires ECS service.`);
  if (typeof request.storageAssemblyId !== 'string' || !request.storageAssemblyId.trim()) {
    throw new Error(`${LABEL} hour requires its owning storageAssemblyId.`);
  }
  if (!Number.isSafeInteger(request.endHour) || request.endHour < 1) throw new Error(`${LABEL} endHour must be a positive safe integer.`);
  if (typeof request.called !== 'boolean') throw new Error(`${LABEL} hour requires an explicit called flag.`);
  const air = sourceAirOf(product, request);
  const view = finite('exchangerViewC', request.exchangerViewC, -50, 100);
  const requested = finite('requestedEnergy', request.requestedEnergy, 0);
  const ua = finite('condenserTransferCoefficient', request.condenserTransferCoefficient, Number.MIN_VALUE);
  if (!request.called && requested > 0) {
    throw new Error(`${LABEL} cannot receive a positive request in an hour where the base generator is not called.`);
  }
  const rdim = product.identicalMachines;
  const oneHour = hours(1);
  // AMB-063 step 1: exchanger first, at the tank-view temperature.
  const atView = fullLoad(product, air, view);
  const capacityAtView = atView.supplied;
  const correction = Math.min(requested, request.mostOfHourBefore ?? capacityAtView * rdim * oneHour) / (ua * oneHour);
  const downstreamWaterC = finite('AMB-063 θaval', view + correction, -50, 100);
  // Full-load point and limits at the corrected θaval.
  const atAval = fullLoad(product, air, downstreamWaterC);
  const fullLoadSuppliedPower = atAval.supplied; // Pfou_pc after §8.23.3.7.3.
  const requestedPerMachine = requested / rdim / oneHour; // ✅ Eq1295.
  const suppliedPerMachine = Math.min(requestedPerMachine, fullLoadSuppliedPower); // ✅ Eq1298.
  const loadingRatio = fullLoadSuppliedPower > 0 ? suppliedPerMachine / fullLoadSuppliedPower : 0; // ✅ Eq1299 + note.
  if (suppliedPerMachine > 0 && (!Number.isFinite(loadingRatio) || loadingRatio <= 0)) {
    throw new Error(`${LABEL} positive supplied heat requires a finite positive loading ratio; received ${loadingRatio}.`);
  }
  const running = request.called && suppliedPerMachine > 0
    ? runningPower(product, atAval.absorbed, loadingRatio, suppliedPerMachine, fullLoadSuppliedPower, request.roomMachine) : undefined;
  const compressorPerMachine = running?.compressor ?? 0, cyclingPerMachine = running?.cycling ?? 0;
  // That of a machine for the rooms too counts in every hour out of season, also when the clock of the tank keeps it off (p. 819, AMB-291).
  const auxiliaryPerMachine = running?.auxiliary ?? (request.called || product.idleRatio.status === 'THAT_OF_THE_ROOM_MACHINE' ? restingPower(product, request.roomMachine) : 0);
  const absorbedPerMachine = compressorPerMachine + cyclingPerMachine + auxiliaryPerMachine;
  const suppliedEnergy = wattHours(suppliedPerMachine * rdim * oneHour); // ✅ Eq1329.
  const consumedEnergy = wattHours(absorbedPerMachine * rdim * oneHour); // ✅ Eq1327.
  const remainingEnergy = wattHours(requested - suppliedEnergy); // ✅ Eq1330.
  // ✅ Eq1333: signed upstream exchange; both sorts of air leave the building (diagnostic only).
  const sourceExchangeEnergy = wattHours(suppliedPerMachine > 0
    ? Math.min(0, compressorPerMachine + cyclingPerMachine - suppliedPerMachine) * rdim * oneHour : 0);
  for (const value of [suppliedEnergy, consumedEnergy, remainingEnergy, sourceExchangeEnergy]) {
    if (!Number.isFinite(value)) throw new Error(`${LABEL} hourly result is non-finite.`);
  }
  if (suppliedEnergy > 0 && consumedEnergy <= 0) {
    throw new Error(`${LABEL} positive supplied heat requires finite positive electricity; received ${consumedEnergy} Wh.`);
  }
  const effectiveCop = suppliedEnergy > 0 ? suppliedEnergy / consumedEnergy : null;
  if (effectiveCop !== null && (!Number.isFinite(effectiveCop) || effectiveCop <= 0)) {
    throw new Error(`${LABEL} effective COP must be finite and positive during positive operation; received ${effectiveCop}.`);
  }
  return Object.freeze({
    generatorId: product.generatorId, generationId: product.generationId, groupId: product.groupId,
    service: 'ECS' as const, storageAssemblyId: request.storageAssemblyId, endHour: request.endHour,
    called: request.called, requestedEnergy: wattHours(requested),
    suppliedEnergy, remainingEnergy, consumedEnergy,
    compressorEnergy: wattHours(compressorPerMachine * rdim * oneHour),
    cyclingEnergy: wattHours(cyclingPerMachine * rdim * oneHour),
    auxiliaryEnergy: wattHours(auxiliaryPerMachine * rdim * oneHour),
    idleOnly: request.called && suppliedPerMachine === 0,
    sourceExchangeEnergy,
    condenser: Object.freeze({ exchangerViewC: view as Celsius, capacityAtView: watts(capacityAtView),
      correctionK: correction, downstreamWaterC: downstreamWaterC as Celsius, transferCoefficient: ua }),
    fullLoadCop: atAval.cop, fullLoadAbsorbedPower: watts(atAval.absorbed), fullLoadSuppliedPower: watts(fullLoadSuppliedPower),
    outsideLimits: atAval.outsideLimits, loadingRatio,
    ...(air.extracted === undefined ? {} : { extractedAir: Object.freeze({ ...air.extracted,
      /** AMB-173 and AMB-174: the flow of the air gives less heat than the machine could give. */
      limitsHeat: !atAval.outsideLimits && fullLoadSuppliedPower < atAval.cop * atAval.absorbed }) }),
    effectiveCop,
    electricity: Object.freeze({ endUse: 'ECS' as const, sourceUse: 3 as const,
      carrier: 'ELECTRICITY' as const, sourceCarrier: 50 as const, energy: consumedEnergy }),
  });
}
