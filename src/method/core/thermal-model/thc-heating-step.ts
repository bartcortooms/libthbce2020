/** Daily-only Th-C ideal emission; finite generator delivery never changes this state. */
import type { GroupDailyInertiaDeclaration } from '../building/thermal-inertia.js';
import { resolveGroupDailyInertia } from '../building/thermal-inertia.js';
import { THERMAL_CONSTANTS } from '../../utils/constants.js';
import { type Area, type Kelvin, type ThermalCapacityPerArea, type WattsPerKelvin,
  celsius, celsiusToKelvin, kelvin, kelvinToCelsius, kelvinDifference,
  hours, seconds, watts, wattHours, wattsPerKelvin } from '../../utils/units.js';
import type { HeatFluxes, HeatTransferCoefficients, TemperatureState } from '../types.js';
import { RCNetwork3Node, type MeanTemperatures } from './rc-network.js';
import { computeDynamicBehaviorLine } from './behavior-line.js';
import { requireDhTemperature } from './dh-inertia.js';
import { resolveDhSingleHeatingEmitter, type EmittersOfPartsInput, type EmittersOfUnlikeHomesInput, type DhSingleHeatingEmitterInput } from './dh-heating-emission.js';
import { resolveThCCoolingEmitter, type ThCCoolingEmitterInput } from './thc-cooling-emission.js';
import type { DhDailyThermalState, DhGroupTemperatures } from './dh-group-thermal-step.js';
import { COOLED_FLOOR_CONVECTIVE_SHARE, type GroundCoolingHour, type GroundCoolingOffer } from '../generation/ground-cooling.js';
import { coolRoomsWithGround } from './ground-cooling-demand.js';

export interface ThCDailyInertia extends GroupDailyInertiaDeclaration { readonly area: Area }
export interface ThCHeatingStepInput {
  readonly groupId: string;
  readonly endHour: number;
  readonly inertia: ThCDailyInertia;
  readonly previous: DhDailyThermalState;
  readonly externalTemperature: Kelvin;
  readonly externalConductances: {
    readonly Hgei: WattsPerKelvin; readonly Hges: WattsPerKelvin; readonly Hgem: WattsPerKelvin;
    /** Required by the RC model for signed Eq. 339 coefficients with M > 0. */
    readonly eq339Coupling?: HeatTransferCoefficients['eq339Coupling'];
  };
  readonly baseFluxes: Readonly<HeatFluxes>;
  readonly emitter: DhSingleHeatingEmitterInput | EmittersOfUnlikeHomesInput | EmittersOfPartsInput;
  readonly heatingSetpoint: Kelvin;
  readonly restartHeatingSetpoint: Kelvin;
  readonly effectiveHeatingAuthorized: boolean;
  /**
   * REQ-089. Required for a cooled group (i_clim = 1). Omit for heating alone.
   */
  readonly cooling?: ThCCoolingStepInput;
  /** The floor cooled with the ground, in a group without air conditioning (§8.31). */
  readonly groundCooling?: GroundCoolingOffer;
}
/** REQ-089: the cooled group's equivalent cooling emitter and its Eq800 operands for this hour. */
export interface ThCCoolingStepInput {
  readonly emitter: ThCCoolingEmitterInput;
  /** θiifr(h), the Eq30 scenario cooling setpoint (AMB-008: 26 °C in occupation). */
  readonly coolingSetpoint: Kelvin;
  /** θiifr_relance(h) of Eq847, the 100 °C sentinel outside a relaunch. */
  readonly restartCoolingSetpoint: Kelvin;
  /** Aut_fr,eff(j) of Eq841 (§8.1.3.6: a cooling request is effective only in Saison 1 or 4). */
  readonly effectiveCoolingAuthorized: boolean;
}

/** @source ✅ Annexe III §5.21.3.2: sequential/annual inertias excluded in Th-C; Eqs320/325/326. */
export function resolveThCDailyInertia(input: ThCDailyInertia) {
  if (!input || typeof input.id !== 'string' || !input.id.trim() || !Number.isFinite(input.area) || input.area <= 0) {
    throw new Error('Th-C inertia requires an identified positive-area group.');
  }
  const daily = resolveGroupDailyInertia(input);
  if (daily.amqSurf <= 0 || daily.cmqSurf <= 0) throw new Error('Th-C RC solver requires positive daily exchange area and capacity.');
  return { ...daily, capacityPerArea: daily.cmqSurf as ThermalCapacityPerArea,
    Hgis: wattsPerKelvin(4.5 * input.area / (1 / THERMAL_CONSTANTS.hci - 1 / THERMAL_CONSTANTS.his)),
    Hgmqs: wattsPerKelvin(THERMAL_CONSTANTS.his * daily.amqSurf * input.area) };
}

/** Actual cooled and uncooled return shapes; keep the cooled member through union inference. */
export type ThCHeatingStepResult = (ReturnType<typeof calculateCooledGroupStep> & { readonly groundCooling?: never })
  | (Omit<ReturnType<typeof calculateCooledGroupStep>, 'cooling'> & { readonly cooling?: never; readonly groundCooling?: GroundCoolingHour });

/**
 * @source ✅ Annexe III §8.1.3.5 « les émetteurs équivalents sont aptes à fournir une puissance infinie »;
 * Eqs803–810,825–827 and §5.21 Eqs354–372. REQ-015: identical prior nodes/forcing in every trial.
 * The finite §8.18 generator is downstream: neither supplied energy nor backlog enters this function.
 */
export function calculateThCHeatingStep(input: ThCHeatingStepInput): ThCHeatingStepResult {
  if (!input || input.groupId !== input.inertia?.id || !input.groupId.trim() ||
      !Number.isSafeInteger(input.endHour) || input.endHour < 1 || input.endHour > 8760 ||
      input.previous?.endHour !== input.endHour - 1 || typeof input.effectiveHeatingAuthorized !== 'boolean') {
    throw new Error('Th-C emission requires matching group, contiguous predecessor and explicit effective authorization.');
  }
  if (input.emitter.kind === 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL' && (input.cooling !== undefined || input.emitter.groupId !== input.groupId || input.emitter.groupAreaM2 !== input.inertia.area)) throw new Error('Paired Joule requires its actual uncooled thermal group/area.');
  if (input.cooling !== undefined && input.groundCooling !== undefined) throw new Error('Direct cooling with the ground belongs to a group without air conditioning (Annexe III §8.31).');
  if (input.cooling !== undefined) return calculateCooledGroupStep(input, input.cooling);
  const inertia = resolveThCDailyInertia(input.inertia);
  const emitter = resolveDhSingleHeatingEmitter(input.emitter);
  const currentState: TemperatureState = {
    θi: kelvinToCelsius(requireDhTemperature(input.previous.air, 'Th-C prior air')),
    θs: kelvinToCelsius(requireDhTemperature(input.previous.resolution, 'Th-C prior resolution')),
    θmq: kelvinToCelsius(requireDhTemperature(input.previous.mass, 'Th-C prior mass')),
    timestamp: hours(input.previous.endHour),
  };
  for (const name of ['φi', 'φs', 'φmq', 'φsl', 'φsh'] as const) {
    if (!Number.isFinite(input.baseFluxes?.[name])) throw new Error(`Th-C base flux ${name} must be explicit finite W.`);
  }
  const externalTemp = kelvinToCelsius(requireDhTemperature(input.externalTemperature, 'Th-C exterior'));
  const coefficients: HeatTransferCoefficients = { ...input.externalConductances, Hgis: inertia.Hgis, Hgmqs: inertia.Hgmqs };
  const network = new RCNetwork3Node(input.inertia.area, inertia.capacityPerArea);
  const lineOf = (Pem: number, Psd: number) => computeDynamicBehaviorLine({ rcNetwork: network, currentState,
    baseFluxes: input.baseFluxes, coefficients, externalTemp, area: input.inertia.area, deltaTimeS: 3600, Pem, Psd });
  const behaviorLine = lineOf(emitter.convectiveFraction, emitter.sensorAirFraction);
  const selected = Math.max(requireDhTemperature(input.heatingSetpoint, 'Th-C heating target'),
    requireDhTemperature(input.restartHeatingSetpoint, 'Th-C relaunch target'));
  const correctedHeatingSetpoint = requireDhTemperature(kelvin(selected + emitter.spatialVariation +
    emitter.temporalVariation + emitter.presenceCorrection), 'Th-C corrected target');
  const ungatedPower = behaviorLine.thetaSd0 < kelvinToCelsius(correctedHeatingSetpoint)
    ? Math.max(0, behaviorLine.a0 + behaviorLine.a1 * kelvinToCelsius(correctedHeatingSetpoint)) : 0;
  if (!Number.isFinite(ungatedPower)) throw new Error('Th-C ideal demand is not finite.');
  const heatingPower = watts(input.effectiveHeatingAuthorized ? ungatedPower : 0);
  const ground = coolRoomsWithGround(input.groundCooling, heatingPower > 0, { line: lineOf, free: () => {
    const { θi, θs } = network.stepDetailedTyped(currentState, input.baseFluxes, coefficients, externalTemp, seconds(3600)).meanTemperatures;
    return { airC: θi, radiantC: celsius(network.calculateMeanRadiantTemperature(θs, θi)) };
  } });
  const cooled = ground !== undefined && ground.power < 0;
  const power = cooled ? ground.power : heatingPower, convective = cooled ? COOLED_FLOOR_CONVECTIVE_SHARE : emitter.convectiveFraction;
  const radiative = power * (1 - convective);
  // REQ-025/AMB-040: Eq372 retains its bay-loss share, identical to the trial.
  const fluxes: HeatFluxes = { ...input.baseFluxes,
    φi: watts(input.baseFluxes.φi + power * convective),
    φs: watts(input.baseFluxes.φs + behaviorLine.frs * radiative),
    φmq: watts(input.baseFluxes.φmq + behaviorLine.frm * radiative) };
  const step = network.stepDetailedTyped(currentState, fluxes, coefficients, externalTemp, seconds(3600));
  const temperatures = (state: MeanTemperatures): DhGroupTemperatures => {
    const radiant = network.calculateMeanRadiantTemperature(state.θs, state.θi);
    return { air: celsiusToKelvin(state.θi), resolution: celsiusToKelvin(state.θs), mass: celsiusToKelvin(state.θmq),
      meanRadiant: celsiusToKelvin(celsius(radiant)),
      operative: celsiusToKelvin(celsius(network.calculateOperativeTemperature(state.θi, radiant))) };
  };
  const finalState = { endHour: input.endHour, ...temperatures(step.finalState) };
  const meanTemperatures = temperatures(step.meanTemperatures);
  const operativeDrift = kelvinDifference(heatingPower > 0 ? emitter.spatialVariation + emitter.temporalVariation : 0);
  return { groupId: input.groupId, emitter, correctedHeatingSetpoint, heatingPower,
    usefulRoomEnergy: wattHours(heatingPower),
    floorBackLoss: wattHours(heatingPower * emitter.backLossFraction / (1 - emitter.backLossFraction)),
    emitterEnergyRequest: wattHours(heatingPower / (1 - emitter.backLossFraction)),
    ungatedEmitterEnergyRequest: wattHours(ungatedPower / (1 - emitter.backLossFraction)),
    finalState, meanTemperatures, behaviorLine, operativeDrift, ...(ground === undefined ? {} : { groundCooling: ground.hour }),
    operativeTemperature: kelvin(finalState.operative - operativeDrift),
    meanOperativeTemperature: kelvin(meanTemperatures.operative - operativeDrift) };
}

/**
 * REQ-089. @source ✅ Annexe III §8.1.3.3–.6 Eqs800–809, §8.1.3.7 Eq810, §8.1.3.9 Eqs825–827 for a
 * cooled group (i_clim = 1), with both equivalent emitters able to supply infinite power (§8.1.3.5):
 * - Eq800: θi_eq_ch = MAX(θiich; θiich_relance) + δθvs_eq_ch + δθvt_eq_ch + δθpresence_eq_ch and
 *   θi_eq_fr = MIN(θiifr; θiifr_relance) + δθvs_eq_fr + δθvt_eq_fr (no air movers: δθconsfr_BA = 0).
 * - §8.1.3.3.2 (A 18255–18259): heating is solicited if θsd_eq_ch(h) < θi_eq_ch(h), cooling if
 *   θsd_eq_fr(h) > θi_eq_fr(h); when both hold, heating has priority; each branch uses its own
 *   Psd/Pem (Eq802) for the Eq804–806 behaviour line.
 * - Eq807 with i_clim = Vrai: φcrois = a0 + a1·θic unclamped; Eq808 φcrois_fr = MIN(0, φcrois).
 * - §8.1.3.6: effective only if Aut_fr,eff = 1 (resp. Aut_ch,eff = 1); Eq810 Q_sys_fr ≤ 0 with
 *   Rat_eff_fr = 1 and no back loss.
 * - Eqs825/826: the operative outputs subtract id_bfr·(δθvs_eq_fr + δθvt_eq_fr), raising θop by the
 *   negative cooling drift; the raw node states are untouched.
 * Neither the finite generator nor the carried remainder enters this step (Eq1015 is downstream).
 */
function calculateCooledGroupStep(input: ThCHeatingStepInput, cooling: ThCCoolingStepInput) {
  if (typeof cooling.effectiveCoolingAuthorized !== 'boolean') {
    throw new Error('Th-C cooled emission requires an explicit effective cooling authorization.');
  }
  const inertia = resolveThCDailyInertia(input.inertia);
  const emitter = resolveDhSingleHeatingEmitter(input.emitter);
  const coolingEmitter = resolveThCCoolingEmitter(cooling.emitter);
  const currentState: TemperatureState = {
    θi: kelvinToCelsius(requireDhTemperature(input.previous.air, 'Th-C prior air')),
    θs: kelvinToCelsius(requireDhTemperature(input.previous.resolution, 'Th-C prior resolution')),
    θmq: kelvinToCelsius(requireDhTemperature(input.previous.mass, 'Th-C prior mass')),
    timestamp: hours(input.previous.endHour),
  };
  for (const name of ['φi', 'φs', 'φmq', 'φsl', 'φsh'] as const) {
    if (!Number.isFinite(input.baseFluxes?.[name])) throw new Error(`Th-C base flux ${name} must be explicit finite W.`);
  }
  const externalTemp = kelvinToCelsius(requireDhTemperature(input.externalTemperature, 'Th-C exterior'));
  const coefficients: HeatTransferCoefficients = { ...input.externalConductances, Hgis: inertia.Hgis, Hgmqs: inertia.Hgmqs };
  const network = new RCNetwork3Node(input.inertia.area, inertia.capacityPerArea);
  const line = (Pem: number, Psd: number) => computeDynamicBehaviorLine({ rcNetwork: network, currentState,
    baseFluxes: input.baseFluxes, coefficients, externalTemp, area: input.inertia.area, deltaTimeS: 3600, Pem, Psd });
  const heatingLine = line(emitter.convectiveFraction, emitter.sensorAirFraction);
  const selectedHeating = Math.max(requireDhTemperature(input.heatingSetpoint, 'Th-C heating target'),
    requireDhTemperature(input.restartHeatingSetpoint, 'Th-C relaunch target'));
  const correctedHeatingSetpoint = requireDhTemperature(kelvin(selectedHeating + emitter.spatialVariation +
    emitter.temporalVariation + emitter.presenceCorrection), 'Th-C corrected target');
  const coolingBase = requireDhTemperature(cooling.coolingSetpoint, 'Th-C cooling target');
  if (!Number.isFinite(cooling.restartCoolingSetpoint)) throw new Error('Th-C cooling relaunch target must be finite Kelvin.');
  // Eq800: MIN with the Eq847 target; the 100 °C sentinel never wins against a real setpoint.
  const correctedCoolingSetpoint = requireDhTemperature(kelvin(Math.min(coolingBase, cooling.restartCoolingSetpoint) +
    coolingEmitter.spatialVariation + coolingEmitter.temporalVariation), 'Th-C corrected cooling target');
  const heatingC = kelvinToCelsius(correctedHeatingSetpoint);
  const coolingC = kelvinToCelsius(correctedCoolingSetpoint);
  // REQ-089: §8.1.3.3.2 gives heating priority when both comparisons hold (A 18255–18259, J 22205–22209).
  // Eq800 corrects the targets independently; equality or overlap does not invalidate either target.
  const heatingSolicited = heatingLine.thetaSd0 < heatingC;
  const coolingLine = heatingSolicited ? undefined : line(coolingEmitter.convectiveFraction, coolingEmitter.sensorAirFraction);
  const coolingSolicited = coolingLine !== undefined && coolingLine.thetaSd0 > coolingC;
  // Eq807 (i_clim = Vrai) then Eq808: the heating crossing is ≥ 0 when solicited, the cooling one ≤ 0.
  const ungatedHeatingPower = heatingSolicited ? Math.max(0, heatingLine.a0 + heatingLine.a1 * heatingC) : 0;
  const ungatedCoolingPower = coolingSolicited ? Math.min(0, coolingLine.a0 + coolingLine.a1 * coolingC) : 0;
  if (!Number.isFinite(ungatedHeatingPower) || !Number.isFinite(ungatedCoolingPower)) throw new Error('Th-C ideal demand is not finite.');
  const heatingPower = watts(input.effectiveHeatingAuthorized ? ungatedHeatingPower : 0);
  const coolingPower = watts(cooling.effectiveCoolingAuthorized ? ungatedCoolingPower : 0);
  const coolingActive = coolingPower < 0;
  const activeLine = coolingActive ? coolingLine! : heatingLine;
  const convective = coolingActive ? coolingEmitter.convectiveFraction : emitter.convectiveFraction;
  const utilPower = coolingActive ? coolingPower : heatingPower;
  const radiative = utilPower * (1 - convective);
  // REQ-025/AMB-040: Eq372 retains its bay-loss share, identical to the trial.
  const fluxes: HeatFluxes = { ...input.baseFluxes,
    φi: watts(input.baseFluxes.φi + utilPower * convective),
    φs: watts(input.baseFluxes.φs + activeLine.frs * radiative),
    φmq: watts(input.baseFluxes.φmq + activeLine.frm * radiative) };
  const step = network.stepDetailedTyped(currentState, fluxes, coefficients, externalTemp, seconds(3600));
  const temperatures = (state: MeanTemperatures): DhGroupTemperatures => {
    const radiant = network.calculateMeanRadiantTemperature(state.θs, state.θi);
    return { air: celsiusToKelvin(state.θi), resolution: celsiusToKelvin(state.θs), mass: celsiusToKelvin(state.θmq),
      meanRadiant: celsiusToKelvin(celsius(radiant)),
      operative: celsiusToKelvin(celsius(network.calculateOperativeTemperature(state.θi, radiant))) };
  };
  const finalState = { endHour: input.endHour, ...temperatures(step.finalState) };
  const meanTemperatures = temperatures(step.meanTemperatures);
  // Eqs825/826: id_bch·(δθvt_eq_ch + δθvs_eq_ch) or id_bfr·(δθvs_eq_fr + δθvt_eq_fr), zero without emission.
  const operativeDrift = kelvinDifference(heatingPower > 0 ? emitter.spatialVariation + emitter.temporalVariation
    : coolingActive ? coolingEmitter.spatialVariation + coolingEmitter.temporalVariation : 0);
  return { groupId: input.groupId, emitter, correctedHeatingSetpoint, heatingPower,
    usefulRoomEnergy: wattHours(heatingPower),
    floorBackLoss: wattHours(heatingPower * emitter.backLossFraction / (1 - emitter.backLossFraction)),
    emitterEnergyRequest: wattHours(heatingPower / (1 - emitter.backLossFraction)),
    ungatedEmitterEnergyRequest: wattHours(ungatedHeatingPower / (1 - emitter.backLossFraction)),
    finalState, meanTemperatures, behaviorLine: heatingLine, operativeDrift,
    operativeTemperature: kelvin(finalState.operative - operativeDrift),
    meanOperativeTemperature: kelvin(meanTemperatures.operative - operativeDrift),
    cooling: { emitter: coolingEmitter, correctedCoolingSetpoint, solicited: coolingSolicited,
      behaviorLine: coolingLine,
      /** Eq810 φutil ≤ 0 (W), the signed useful cooling power. */
      signedCoolingPower: coolingPower,
      /** |Q_sys_fr| (Wh) of the hour: the fresh group cooling need, Rat_eff_fr = 1, with what is lost behind a cooled floor (Eq. 795). */
      emitterEnergyRequest: wattHours(coolingPower < 0 ? -coolingPower / (1 - coolingEmitter.backLossFraction) : 0),
      ungatedEmitterEnergyRequest: wattHours(ungatedCoolingPower < 0 ? -ungatedCoolingPower : 0) } };
}
