/** REQ-066: one connected floor → hydraulic network → heating-generator hour. */
import { emitterClassFits } from '../core/generation/heating-emitter-typology.js';
import { calculateThCHeatingStep, resolveThCDailyInertia, type ThCHeatingStepInput } from '../core/thermal-model/thc-heating-step.js';
import { hydronicMember, partOfRadiators, shareGroupHeating, type DhWaterGroupEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { calculateSharedHpGroupHydraulicHour, deriveUnderfloorIntergroupMaximum, requireSharedHpHydronicPairing,
  type SharedHpGroupHydraulicCircuit } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { temperatureOperandsOfPlant, type PlantBeside } from '../core/thermal-model/zones-on-one-plant.js';
import { selectHydraulicHeatingTemperature, type HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import { calculateAirWaterHeatPumpHour, type PreparedAirWaterHeatPump } from '../core/generation/air-water-heat-pump.js';
import { deriveInternalGainRoutingGeometry, routeInternalRadiativeGains } from '../core/internal-gains/internal-gain-routing.js';
import { type Celsius, type WattHours, kelvinToCelsius, watts, wattHours } from '../utils/units.js';

export interface ResidentialUnderfloorHeatingDemandInput {
  readonly thermal: Omit<ThCHeatingStepInput, 'emitter'>;
  /** REQ-066 floor, REQ-096 radiators or AMB-089 radiators beside an electric emitter; the circuit's loss geometry must match (`requireSharedHpHydronicPairing`). */
  readonly emitter: DhWaterGroupEmitterInput;
  readonly hydraulic: SharedHpGroupHydraulicCircuit;
  readonly generationControl: HydraulicHeatingGenerationControl;
  readonly previous: { readonly groupId: string; readonly generationId: string; readonly endHour: number;
    readonly recoveredHydraulicHeat: { readonly convective: WattHours; readonly radiative: WattHours };
    readonly generationCarry: WattHours; readonly operatingWaterC: Celsius };
  /** Actual glazing geometry and Eq361 factor from the same room solver inputs. */
  readonly radiativeRecoveryRouting: { readonly glazingAreaM2: number; readonly eq361SurfaceLossFactor: number };
  readonly outdoorAirC: Celsius;
  readonly unheatedBufferFactor: number;
  readonly relaunch: boolean;
  /** AMB-220: the other zone on the same plant. */
  readonly beside?: PlantBeside | undefined;
}

export interface ResidentialUnderfloorHeatingHourInput extends ResidentialUnderfloorHeatingDemandInput {
  readonly heatPump: PreparedAirWaterHeatPump;
  /** Isolated heating operation reserves the full hour. Shared operation uses REQ-065. */
  readonly machineTime: { readonly kind: 'DECLARED_HEATING_ONLY_TEST'; readonly heatingAvailableFraction: 1 };
}

/**
 * ✅ Annexe III §§8.1,8.6–8.9,8.14,8.17,11.1.
 * Source-owned heating dependency consumed by a real shared HP/ECS assembly.
 * It has no compressor call, machine-time assumption or storage invention.
 * `known` is the heating of the same hour, when only what others ask of the plant is new.
 */
export function calculateResidentialUnderfloorHeatingDemandHour(input: ResidentialUnderfloorHeatingDemandInput, known?: ReturnType<typeof calculateThCHeatingStep>) {
  if (!input || typeof input !== 'object') {
    throw new Error('Underfloor heating demand input must be explicit.');
  }
  const { thermal, previous, hydraulic } = input;
  if (!input.radiativeRecoveryRouting || typeof input.radiativeRecoveryRouting !== 'object') {
    throw new Error('Hydronic group (floor or radiators) radiative recovery routing must be explicit.');
  }
  if (!input.generationControl || typeof input.generationControl !== 'object') {
    throw new Error('Hydronic group (floor or radiators) generation temperature control must be explicit.');
  }
  if (!thermal?.baseFluxes || typeof thermal.baseFluxes !== 'object') {
    throw new Error('Hydronic group (floor or radiators) Th-C base fluxes must be explicit.');
  }
  if (!thermal || !previous || !hydraulic ||
      previous.endHour !== thermal.endHour - 1 || previous.groupId !== thermal.groupId ||
      previous.generationId !== hydraulic.generationId || hydraulic.groupId !== thermal.groupId ||
      typeof input.relaunch !== 'boolean') {
    throw new Error('Hydronic group (floor or radiators) hour needs one group/generation and contiguous physical predecessor.');
  }
  for (const [name, value] of Object.entries({ convective: previous.recoveredHydraulicHeat?.convective,
    radiative: previous.recoveredHydraulicHeat?.radiative, carry: previous.generationCarry })) {
    if (!Number.isFinite(value) || value < 0) throw new Error(`Hydronic group (floor or radiators) predecessor ${name} must be nonnegative finite Wh.`);
  }
  const requiredHpEmitterTypology = requireSharedHpHydronicPairing(hydronicMember(input.emitter), hydraulic);
  const inertia = resolveThCDailyInertia(thermal.inertia);
  const context = `Hydronic group (floor or radiators) ${thermal.groupId}, hour ${thermal.endHour}`;
  const routing = { groupAreaRatio: 1,
    ...deriveInternalGainRoutingGeometry(input.radiativeRecoveryRouting.glazingAreaM2,
      inertia.Hgis, inertia.Hgmqs, context),
    eq361SurfaceLossFactor: input.radiativeRecoveryRouting.eq361SurfaceLossFactor, context };
  const recoveredRadiative = routeInternalRadiativeGains({ ...routing,
    radiativeZonePower: watts(previous.recoveredHydraulicHeat.radiative) });
  const heating = known ?? calculateThCHeatingStep({ ...thermal, emitter: input.emitter,
    baseFluxes: { ...thermal.baseFluxes,
      φi: watts(thermal.baseFluxes.φi + previous.recoveredHydraulicHeat.convective),
      φs: watts(thermal.baseFluxes.φs + recoveredRadiative.surfaceRadiativePower),
      φmq: watts(thermal.baseFluxes.φmq + recoveredRadiative.massRadiativePower) } });
  // Eq. 810: the water circuit carries the radiators' share of the need only (AMB-089).
  const asked = shareGroupHeating(input.emitter, heating.emitterEnergyRequest);
  const network = calculateSharedHpGroupHydraulicHour(hydraulic, { groupId: thermal.groupId, ...partOfRadiators(input.emitter),
    emitterWaterRequest: asked.hydronic,
    meanIndoorAirC: kelvinToCelsius(heating.meanTemperatures.air),
    outdoorAirC: input.outdoorAirC,
    unheatedBufferFactor: input.unheatedBufferFactor, relaunch: input.relaunch, beside: input.beside });
  const derivedDistributionMaximum = deriveUnderfloorIntergroupMaximum(hydraulic);
  if (Math.abs(input.generationControl.distributionMaximumC - derivedDistributionMaximum) > 1e-9) {
    throw new Error('Eq900 generation distribution maximum must equal the actual group design mean water temperature.');
  }
  const temperature = selectHydraulicHeatingTemperature({ generationId: hydraulic.generationId,
    endHour: thermal.endHour, ...temperatureOperandsOfPlant({ control: input.generationControl, relaunch: input.relaunch,
      freshRequest: network.generationFreshRequest, priorCarry: previous.generationCarry, networkMeanC: network.generationNetworkMeanC }, input.beside),
    previous: { generationId: previous.generationId, endHour: previous.endHour,
      operatingWaterC: previous.operatingWaterC } });
  return { groupId: thermal.groupId, generationId: hydraulic.generationId, endHour: thermal.endHour,
    heating, network, temperature, requiredHpEmitterTypology,
    /** §4.6.3.1.3: fresh emitter and distribution heat demand excludes prior carry and electricity. */
    seasonFreshHeatingNeed: asked.electric === undefined ? network.generationFreshRequest
      : wattHours(network.generationFreshRequest + asked.electric),
    /** AMB-089: fresh heat asked of the electric emitter's own generation, when there is one. */
    ...(asked.electric === undefined ? {} : { electricFreshRequest: asked.electric }),
    requestedHeatingIncludingCarry: wattHours(network.generationFreshRequest + previous.generationCarry),
    distributionAuxiliaryElectricity: network.distributionElectricity,
    ...(heating.groundCooling === undefined ? {} : { groundCooling: heating.groundCooling }),
    nextHeatingStateBeforeGeneration: { groupId: thermal.groupId, generationId: hydraulic.generationId,
      endHour: thermal.endHour, thermal: heating.finalState,
      recoveredHydraulicHeat: network.recoveredForNextHour,
      operatingWaterC: temperature.operatingWaterC } };
}

/**
 * ✅ §§8.17/8.23: one heating-only hour with the full compressor time available.
 * A shared machine receives heating and hot-water demand separately under REQ-065.
 * no ECS request is created here. Finite capacity never clips ideal room heat.
 */
export function calculateResidentialUnderfloorHeatingHour(input: ResidentialUnderfloorHeatingHourInput) {
  if (!input || typeof input !== 'object') {
    throw new Error('Isolated underfloor HP test input must be explicit.');
  }
  const { thermal, hydraulic, heatPump, machineTime } = input;
  if (!heatPump || !machineTime || heatPump.generationId !== hydraulic?.generationId ||
      heatPump.groupId !== thermal?.groupId) {
    throw new Error('Underfloor HP product must match the owned group and generation.');
  }
  if (machineTime.kind !== 'DECLARED_HEATING_ONLY_TEST' || machineTime.heatingAvailableFraction !== 1) {
    throw new Error('Isolated underfloor HP primitive requires the explicit heating-only test declaration.');
  }
  const demand = calculateResidentialUnderfloorHeatingDemandHour(input);
  if (!emitterClassFits(heatPump.compressor.emitterTypology, demand.requiredHpEmitterTypology)) {
    throw new Error('Heating HP emitter typology must match the separately declared actual floor integration/inertia.');
  }
  const generation = calculateAirWaterHeatPumpHour(heatPump, { generatorId: heatPump.generatorId,
    generationId: hydraulic.generationId, groupId: thermal.groupId, service: 'HEATING',
    endHour: thermal.endHour, requestedEnergyIncludingCarry: demand.requestedHeatingIncludingCarry,
    outdoorAirC: input.outdoorAirC, operatingWaterC: demand.temperature.operatingWaterC,
    availableFraction: machineTime.heatingAvailableFraction,
    authorized: thermal.effectiveHeatingAuthorized });
  return { ...demand, generation,
    electricity: { heating: generation.consumedEnergy, distributionAuxiliary: demand.distributionAuxiliaryElectricity },
    next: { ...demand.nextHeatingStateBeforeGeneration, generationCarry: generation.remainingEnergy } };
}
