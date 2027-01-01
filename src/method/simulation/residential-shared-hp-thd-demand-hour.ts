/** REQ-069 / AMB-061: real Th-D floor demand and pure ungated generator-entry history. */
import { calculateDhSingleEmitterHeatingStep, hydronicMember, partOfRadiators, shareGroupHeating, type DhWaterGroupEmitterInput,
  type DhSingleEmitterHeatingStepInput } from '../core/thermal-model/dh-heating-emission.js';
import { resolveDhGroupInertia } from '../core/thermal-model/dh-inertia.js';
import { calculateSharedHpGroupHydraulicHour, deriveUnderfloorIntergroupMaximum, requireSharedHpHydronicPairing,
  type SharedHpGroupHydraulicCircuit } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { temperatureOperandsOfPlant, type PlantBeside } from '../core/thermal-model/zones-on-one-plant.js';
import { selectHydraulicHeatingTemperature, type HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import { deriveInternalGainRoutingGeometry, routeInternalRadiativeGains } from '../core/internal-gains/internal-gain-routing.js';
import type { GroundCoolingOffer } from '../core/generation/ground-cooling.js';
import { type Celsius, type Kelvin, type WattHours, celsius, kelvinToCelsius, wattHours, watts } from '../utils/units.js';

export interface SharedHpThDUnderfloorPredecessor {
  readonly groupId: string;
  readonly generationId: string;
  readonly endHour: number;
  readonly recoveredHydraulicHeat: { readonly convective: WattHours; readonly radiative: WattHours };
  readonly generationCarry: WattHours;
  readonly operatingWaterC: Celsius;
}

/** The rooms in an hour, which do not depend on what others ask of the plant: with the heating as it is, and with it allowed (AMB-061). */
interface RoomsOfHour {
  readonly emission: ReturnType<typeof calculateDhSingleEmitterHeatingStep>;
  readonly historyTrial: ReturnType<typeof calculateDhSingleEmitterHeatingStep>;
}
export interface SharedHpThDUnderfloorDemandInput {
  /** Actual Th-D forcing already includes signed prior tank/secondary recovery. */
  readonly thermal: DhSingleEmitterHeatingStepInput['thermal'];
  /** REQ-066 floor or REQ-096 radiators; the circuit's loss geometry must match. */
  readonly emitter: DhWaterGroupEmitterInput;
  readonly heatingSetpoint: Kelvin;
  readonly effectiveHeatingAuthorized: boolean;
  /** Only in a house whose floor is cooled with the ground. */
  readonly groundCooling?: GroundCoolingOffer;
  readonly hydraulic: SharedHpGroupHydraulicCircuit;
  readonly generationControl: HydraulicHeatingGenerationControl;
  readonly previous: SharedHpThDUnderfloorPredecessor;
  readonly outdoorAirC: Celsius;
  readonly unheatedBufferFactor: number;
  /** Actual group geometry, shared by signed storage and hydraulic radiative recovery. */
  readonly radiativeRecoveryRouting: { readonly glazingAreaM2: number; readonly eq361SurfaceLossFactor: number };
  /** AMB-220: the other zone on the same plant. */
  readonly beside?: PlantBeside | undefined;
}

/**
 * §4.6.3.1.3 and §13.4.3.1.2/Eq2499: the adopted hydraulic Th-D history is
 * ungated fresh generator-entry thermal need. Trial endpoints/loss recovery,
 * pump electricity and selector state are discarded. §8.5.1 excludes relaunch.
 */
export function calculateSharedHpThDUnderfloorDemandHour(input: SharedHpThDUnderfloorDemandInput, known?: RoomsOfHour) {
  const thermal = input?.thermal;
  const previous = input?.previous;
  const hydraulic = input?.hydraulic;
  if (!thermal?.baseFluxes || !previous || !hydraulic || !input.radiativeRecoveryRouting ||
      thermal.mode !== 'TH_D' || !Number.isSafeInteger(thermal.endHour) || thermal.endHour < 1 ||
      previous.endHour !== thermal.endHour - 1 || previous.groupId !== thermal.groupId ||
      hydraulic.groupId !== thermal.groupId || previous.generationId !== hydraulic.generationId ||
      typeof input.effectiveHeatingAuthorized !== 'boolean') {
    throw new Error('Th-D shared hydronic group (floor or radiators) requires one actual contiguous group/generation predecessor and explicit authorization.');
  }
  for (const [name, value] of Object.entries({
    convectiveRecovery: previous.recoveredHydraulicHeat?.convective,
    radiativeRecovery: previous.recoveredHydraulicHeat?.radiative,
    generationCarry: previous.generationCarry, operatingWaterC: previous.operatingWaterC,
    outdoorAirC: input.outdoorAirC, unheatedBufferFactor: input.unheatedBufferFactor,
  })) {
    if (!Number.isFinite(value)) throw new Error(`Th-D shared hydronic group (floor or radiators) ${name} must be finite.`);
  }
  if (previous.recoveredHydraulicHeat.convective < 0 || previous.recoveredHydraulicHeat.radiative < 0 ||
      previous.generationCarry < 0 || input.unheatedBufferFactor < 0 || input.unheatedBufferFactor > 1) {
    throw new Error('Th-D hydraulic recovery/carry must be nonnegative and buffer factor within [0,1].');
  }
  celsius(previous.operatingWaterC); celsius(input.outdoorAirC);
  const requiredHpEmitterTypology = requireSharedHpHydronicPairing(hydronicMember(input.emitter), hydraulic);
  const inertia = resolveDhGroupInertia(thermal.inertia);
  const context = `Th-D shared hydronic group (floor or radiators) ${thermal.groupId}, hour ${thermal.endHour}`;
  const routed = routeInternalRadiativeGains({ groupAreaRatio: 1,
    ...deriveInternalGainRoutingGeometry(input.radiativeRecoveryRouting.glazingAreaM2,
      inertia.Hgis, inertia.Hgmqs, context),
    eq361SurfaceLossFactor: input.radiativeRecoveryRouting.eq361SurfaceLossFactor,
    radiativeZonePower: watts(previous.recoveredHydraulicHeat.radiative), context });
  const recoveredThermal = { ...thermal, baseFluxes: { ...thermal.baseFluxes,
    φi: watts(thermal.baseFluxes.φi + previous.recoveredHydraulicHeat.convective),
    φs: watts(thermal.baseFluxes.φs + routed.surfaceRadiativePower),
    φmq: watts(thermal.baseFluxes.φmq + routed.massRadiativePower) } };
  const emission = (authorized: boolean, groundCooling?: GroundCoolingOffer) => calculateDhSingleEmitterHeatingStep({
    thermal: recoveredThermal, emitter: input.emitter, heatingSetpoint: input.heatingSetpoint,
    restart: { kind: 'NOT_APPLICABLE_TH_D' }, effectiveHeatingAuthorized: authorized,
    ...(groundCooling === undefined ? {} : { groundCooling }),
  });
  const physical = known?.emission ?? emission(input.effectiveHeatingAuthorized, input.groundCooling);
  const historyTrial = known?.historyTrial ?? emission(true);
  const network = (room: typeof physical) => calculateSharedHpGroupHydraulicHour(hydraulic, {
    groupId: thermal.groupId, ...partOfRadiators(input.emitter), emitterWaterRequest: shareGroupHeating(input.emitter, room.emitterEnergyRequest).hydronic,
    meanIndoorAirC: kelvinToCelsius(room.thermal.meanTemperatures.air),
    outdoorAirC: input.outdoorAirC,
    unheatedBufferFactor: input.unheatedBufferFactor, relaunch: false, beside: input.beside,
  });
  const physicalNetwork = network(physical);
  const historyNetwork = network(historyTrial);
  // AMB-089: the electric emitter's generation is asked for its share too. It gives no heat back and no ambient.
  const electricHistoryNeed = shareGroupHeating(input.emitter, historyTrial.emitterEnergyRequest).electric;
  const maximum = deriveUnderfloorIntergroupMaximum(hydraulic);
  if (!input.generationControl || Math.abs(input.generationControl.distributionMaximumC - maximum) > 1e-9) {
    throw new Error('Th-D shared hydronic group (floor or radiators) Eq900 maximum must equal its actual group design mean water temperature.');
  }
  const temperature = selectHydraulicHeatingTemperature({ generationId: hydraulic.generationId,
    endHour: thermal.endHour, ...temperatureOperandsOfPlant({ control: input.generationControl, relaunch: false,
      freshRequest: physicalNetwork.generationFreshRequest, priorCarry: previous.generationCarry, networkMeanC: physicalNetwork.generationNetworkMeanC }, input.beside),
    previous: { generationId: previous.generationId, endHour: previous.endHour,
      operatingWaterC: previous.operatingWaterC } });
  const requestedHeatingIncludingCarry = wattHours(physicalNetwork.generationFreshRequest + previous.generationCarry);
  if (!Number.isFinite(requestedHeatingIncludingCarry)) throw new Error('Th-D shared heating request with carry must be finite.');
  return Object.freeze({ endHour: thermal.endHour, groupId: thermal.groupId, generationId: hydraulic.generationId,
    emission: physical, historyTrial, heating: physical.thermal, network: physicalNetwork, temperature,
    requiredHpEmitterTypology,
    seasonUngatedGeneratorEntryNeed: electricHistoryNeed === undefined ? historyNetwork.generationFreshRequest
      : wattHours(historyNetwork.generationFreshRequest + electricHistoryNeed),
    requestedHeatingIncludingCarry,
    distributionAuxiliaryElectricity: physicalNetwork.distributionElectricity,
    ...(physical.groundCooling === undefined ? {} : { groundCooling: physical.groundCooling }),
    nextHeatingStateBeforeGeneration: Object.freeze({ groupId: thermal.groupId,
      generationId: hydraulic.generationId, endHour: thermal.endHour,
      recoveredHydraulicHeat: physicalNetwork.recoveredForNextHour,
      operatingWaterC: temperature.operatingWaterC }),
  });
}
