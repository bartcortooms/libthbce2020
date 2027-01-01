import type { HeatingEmitterTypologyContext } from '../core/generation/heating-emitter-typology.js';
/** REQ-067: source-owned Th-C floor → hydraulic demand → one shared HP/tank hour. */
import { calculateResidentialUnderfloorHeatingDemandHour,
  type ResidentialUnderfloorHeatingDemandInput } from './residential-underfloor-heating-hour.js';
import type { EcsHeatedLengthContext } from '../core/thermal-model/dh-domestic-hot-water.js';
import { type ResidentialSharedHpStorageSystem, type SharedHpHypotheses,
  recoveredFromColdPipes, type ResidentialSharedHpStorageCheckpoint } from './residential-shared-hp-storage-hour.js';
import { recoveredFromBoiler } from './boiler-behind-heat-pump.js';
import { recoveredFromBufferTank } from '../core/thermal-model/heating-buffer-tank.js';
import { emittersOfPumps, prepareHeatPumpsOfGroup, recoveredFromOtherPumps, type HeatPumpsOfGroupHourInput, type SiteOfCircuits } from './unlike-heat-pumps.js';
import { tankOfHome } from './homes-on-heat-pump.js';
import { resolveThCDailyInertia } from '../core/thermal-model/thc-heating-step.js';
import { deriveInternalGainRoutingGeometry, routeInternalRadiativeGains } from '../core/internal-gains/internal-gain-routing.js';
import { advanceElectricEmitter, electricEmitterStart, type ElectricEmitterPredecessor } from './electric-emitter-hour.js';
import { type Kelvin, type WattHours, type Watts, watts, wattHours } from '../utils/units.js';

type HeatingPredecessor = ResidentialUnderfloorHeatingDemandInput['previous'] & {
  readonly thermal: ResidentialUnderfloorHeatingDemandInput['thermal']['previous'];
};
export interface ResidentialSharedHpConnectedCheckpoint {
  readonly endHour: number;
  readonly storage: ResidentialSharedHpStorageCheckpoint;
  readonly heating: HeatingPredecessor;
  /** AMB-089: present exactly when an electric emitter stands beside the radiators. */
  readonly electric?: ElectricEmitterPredecessor;
}
type HeatingOfHour = ReturnType<typeof calculateResidentialUnderfloorHeatingDemandHour>['heating'];
type HeatingCurrent = Omit<ResidentialUnderfloorHeatingDemandInput, 'thermal' | 'previous'> & {
  readonly thermal: Omit<ResidentialUnderfloorHeatingDemandInput['thermal'], 'previous' | 'baseFluxes'> & {
    /** Actual Th-C forcing before this installation's delayed tank/secondary recovery; annual caller owns assessment. */
    readonly baseFluxesBeforeStorageRecovery: ResidentialUnderfloorHeatingDemandInput['thermal']['baseFluxes'];
  };
};
export interface ResidentialSharedHpConnectedHourInput extends
  Omit<HeatPumpsOfGroupHourInput, 'previous' | 'heatingDemand' | 'heatingAuthorized' | 'requestWh'> {
  readonly previous: ResidentialSharedHpConnectedCheckpoint;
  readonly heatingDemand: HeatingCurrent;
  /** The set temperature of the scenario for cooling. Needed by a house whose floor is cooled with the ground. */
  readonly coolingSetpoint?: Kelvin;
}

/** Combine signed tank and secondary recovery separately from nonnegative hydraulic recovery. */
function storageRecovery(checkpoint: ResidentialSharedHpStorageCheckpoint): { convective: Watts; radiative: Watts } {
  const tank = tankOfHome(checkpoint).recoveredForNextHour;
  const secondary = checkpoint.secondaryRecoveredForNextHour;
  if (![tank?.convective, tank?.radiative, secondary?.convective, secondary?.radiative].every(Number.isFinite)) {
    throw new Error('Connected shared HP hour requires finite prior tank and secondary recovery.');
  }
  const cold = recoveredFromColdPipes(checkpoint), boiler = recoveredFromBoiler(checkpoint), others = recoveredFromOtherPumps(checkpoint), buffer = recoveredFromBufferTank(checkpoint);
  const convective = tank.convective + secondary.convective + cold.convective + boiler.convective + others.convective + buffer.convective;
  const radiative = tank.radiative + secondary.radiative + cold.radiative + boiler.radiative + others.radiative + buffer.radiative;
  if (!Number.isFinite(convective) || !Number.isFinite(radiative)) {
    throw new Error('Connected shared HP hour combined prior storage recovery must remain finite.');
  }
  return { convective: watts(convective), radiative: watts(radiative) };
}

/** Preserves the sign while using the established §5.21 radiative geometry, whose API accepts magnitudes. */
function routeSignedStorageRadiation(power: Watts, input: HeatingCurrent) {
  const thermal = input.thermal;
  if (!input.radiativeRecoveryRouting) {
    throw new Error('Connected shared HP hour requires the actual group radiative recovery geometry.');
  }
  const inertia = resolveThCDailyInertia(thermal.inertia);
  const context = `Shared HP storage recovery ${thermal.groupId}, hour ${thermal.endHour}`;
  const geometry = deriveInternalGainRoutingGeometry(input.radiativeRecoveryRouting.glazingAreaM2,
    inertia.Hgis, inertia.Hgmqs, context);
  const sign = power < 0 ? -1 : 1;
  const routed = routeInternalRadiativeGains({ ...geometry, groupAreaRatio: 1,
    eq361SurfaceLossFactor: input.radiativeRecoveryRouting.eq361SurfaceLossFactor,
    context, radiativeZonePower: watts(sign * power) });
  return { surface: watts(sign * routed.surfaceRadiativePower),
    mass: watts(sign * routed.massRadiativePower),
    bayLoss: watts(sign * routed.bayLossRadiativePower) };
}

/** AMB-089: the electric emitter's hour, for its own share and its own shortfall. */
function electricMember(emitter: HeatingCurrent['emitter'], fresh: WattHours | undefined, authorized: boolean,
  previous: ResidentialSharedHpConnectedCheckpoint) {
  if (emitter.kind !== 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER') {
    if (previous.electric !== undefined) throw new Error('A shared heat pump without an electric emitter carries no state for one.');
    return undefined;
  }
  if (fresh === undefined) throw new Error('The electric emitter beside the radiators requires its share of the need.');
  return advanceElectricEmitter(emitter, { endHour: previous.endHour + 1, freshRequest: fresh, authorized, previous: previous.electric });
}

/** The heating service and its electricity over both generations. Everything about hot water stays the heat pump's. */
function withElectricEmitter(hour: ReturnType<ReturnType<typeof prepareHeatPumpsOfGroup>['evaluate']>,
  electric: ReturnType<typeof advanceElectricEmitter> | undefined) {
  if (electric === undefined) return {};
  const { service, electricity } = hour;
  return { electricEmitter: electric,
    service: Object.freeze({ ...service, heatingFresh: wattHours(service.heatingFresh + electric.fresh),
      heatingRequestedIncludingCarry: wattHours(service.heatingRequestedIncludingCarry + electric.requested),
      heatingSupplied: wattHours(service.heatingSupplied + electric.supplied),
      heatingCarry: wattHours(service.heatingCarry + electric.remaining) }),
    electricity: Object.freeze({ ...electricity, heating: wattHours(electricity.heating + electric.consumed) }) };
}

/**
 * The caller supplies Th-C forcing, emitter and hydraulic declarations.
 * The annual calculation also verifies assessed ventilation for the full year.
 * Each hour advances both predecessor states through one REQ-065 calculation.
 */
export function prepareResidentialSharedHpConnectedHour(system: ResidentialSharedHpStorageSystem, context?: EcsHeatedLengthContext, heatingContext?: HeatingEmitterTypologyContext,
  hypotheses?: SharedHpHypotheses, site?: SiteOfCircuits) {
  const assembly = prepareHeatPumpsOfGroup(system, context, heatingContext, hypotheses, site);
  const initialCheckpoint = (firstGenerationAmbient: Kelvin, heating: HeatingPredecessor, emitter: HeatingCurrent['emitter']):
    ResidentialSharedHpConnectedCheckpoint => {
    if (!heating || heating.endHour !== 0 || heating.thermal?.endHour !== 0 ||
        heating.groupId !== assembly.groupId || heating.generationId !== assembly.generationId ||
        !Number.isFinite(heating.generationCarry) || heating.generationCarry !== 0) {
      throw new Error('Connected shared HP startup requires actual hour0 heating state and explicit empty heating carry.');
    }
    return Object.freeze({ endHour: 0, storage: assembly.initialCheckpoint(firstGenerationAmbient),
      heating: Object.freeze({ ...heating }),
      ...(emitter.kind === 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER' ? { electric: electricEmitterStart(emitter) } : {}) });
  };
  const coolingOffer = ({ endHour, previous, coolingSetpoint, ambientDispatch, heatingDemand }: ResidentialSharedHpConnectedHourInput) => {
    if (!assembly.coolsWithGround) return undefined;
    if (coolingSetpoint === undefined) throw new Error('Cooling with the ground needs the set temperature of the scenario.');
    const heatingSeason = heatingDemand.thermal.effectiveHeatingAuthorized || (ambientDispatch.kind === 'TH_C' && ambientDispatch.generationHeatingSeason);
    return assembly.offerCooling({ endHour, previous: previous.storage.ground, heatingSeason, setpoint: coolingSetpoint, hydraulic: heatingDemand.hydraulic });
  };
  /** The rooms, the circuits and the radiators. `known` is the heating of the same hour, when only what others ask of the heat pump is new. */
  const demandOf = (input: ResidentialSharedHpConnectedHourInput, known?: HeatingOfHour) => {
    const previous = input?.previous;
    const heating = input?.heatingDemand;
    const thermal = heating?.thermal;
    if (!previous || previous.endHour !== input.endHour - 1 ||
        previous.storage?.endHour !== previous.endHour || previous.heating?.endHour !== previous.endHour ||
        previous.heating.thermal?.endHour !== previous.endHour ||
        previous.heating.groupId !== assembly.groupId || previous.heating.generationId !== assembly.generationId ||
        !thermal || thermal.endHour !== input.endHour || thermal.groupId !== assembly.groupId ||
        heating.hydraulic?.generationId !== assembly.generationId || heating.outdoorAirC !== input.outdoorAirC ||
        typeof thermal.effectiveHeatingAuthorized !== 'boolean' ||
        input.ambientDispatch?.kind !== 'TH_C' ||
        typeof input.ambientDispatch.generationHeatingSeason !== 'boolean') {
      throw new Error('Connected shared HP hour requires one contiguous actual floor/storage/generation predecessor.');
    }
    const priorStorageRecovery = storageRecovery(previous.storage);
    const routed = routeSignedStorageRadiation(priorStorageRecovery.radiative, heating);
    const before = thermal.baseFluxesBeforeStorageRecovery;
    if (!before || ![before.φi, before.φs, before.φmq, before.φsl, before.φsh].every(Number.isFinite)) {
      throw new Error('Connected shared HP hour requires assessed base forcing before delayed storage recovery.');
    }
    const groundCooling = coolingOffer(input);
    const demand = calculateResidentialUnderfloorHeatingDemandHour({ ...heating, emitter: emittersOfPumps(system, heating.emitter), beside: input.beside,
      previous: previous.heating,
      thermal: { ...thermal, previous: previous.heating.thermal, ...(groundCooling === undefined ? {} : { groundCooling }),
        baseFluxes: { ...before,
          φi: watts(before.φi + priorStorageRecovery.convective),
          φs: watts(before.φs + routed.surface), φmq: watts(before.φmq + routed.mass) } } }, known);
    const { emitterEnergyRequest: requestWh, meanTemperatures } = demand.heating, fresh = assembly.freshOfOthers?.({ requestWh, meanAir: meanTemperatures.air }, input.outdoorAirC, heating.relaunch);
    return { priorStorageRecovery, routed, demand: fresh === undefined ? demand : { ...demand, seasonFreshHeatingNeed: wattHours(demand.seasonFreshHeatingNeed + fresh) } };
  };
  /** What the home asks of the heat pump, before it gives anything. */
  const ask = (input: ResidentialSharedHpConnectedHourInput, before?: { readonly demand: { readonly heating: HeatingOfHour } }) => {
    const { demand } = demandOf(input, before?.demand.heating);
    return { demand, water: assembly.askWater({ ...input, previous: input.previous.storage, heatingDemand: demand }) };
  };
  const evaluate = (input: ResidentialSharedHpConnectedHourInput, known?: HeatingOfHour) => {
    const { demand, priorStorageRecovery, routed } = demandOf(input, known), { previous, heatingDemand: heating } = input, { thermal } = heating;
    const hour = assembly.evaluate({ endHour: input.endHour, previous: previous.storage,
      coldWaterBasis: input.coldWaterBasis, coldWater: input.coldWater, outdoorAirC: input.outdoorAirC,
      heatingDemand: demand, heatingAuthorized: thermal.effectiveHeatingAuthorized,
      ecsServiceAuthorized: input.ecsServiceAuthorized, ambientDispatch: input.ambientDispatch, beside: input.beside, requestWh: demand.heating.emitterEnergyRequest,
      ...(input.extractedAir && { extractedAir: input.extractedAir }), ...(input.extractedAirOfOthers && { extractedAirOfOthers: input.extractedAirOfOthers }) });
    const successor: HeatingPredecessor = { ...demand.nextHeatingStateBeforeGeneration,
      generationCarry: hour.carryOfFirst ?? hour.service.heatingCarry };
    const electric = electricMember(heating.emitter, demand.electricFreshRequest, thermal.effectiveHeatingAuthorized, previous);
    const checkpoint: ResidentialSharedHpConnectedCheckpoint = Object.freeze({ endHour: input.endHour,
      storage: hour.checkpoint, heating: Object.freeze(successor),
      ...(electric === undefined ? {} : { electric: electric.next }) });
    return Object.freeze({ ...hour, heatingDemand: demand, checkpoint, ...withElectricEmitter(hour, electric),
      injectedPreviousStorageRecovery: priorStorageRecovery,
      routedStorageRadiation: routed,
      // REQ-093 Eq1034: the carry is the last cascade generator's remainder (the heat pump's without a backup).
      heatingGenerationCarry: hour.service.heatingCarry as WattHours });
  };
  return Object.freeze({ assemblyId: assembly.assemblyId, chargeExchanger: assembly.chargeExchanger,
    temperatureConvention: assembly.temperatureConvention,
    ...(assembly.heatingEmitterTypologyProvenance === undefined ? {} : { heatingEmitterTypologyProvenance: assembly.heatingEmitterTypologyProvenance }),
    ...(assembly.heatedPipeLengthProvenance === undefined ? {} : { heatedPipeLengthProvenance: assembly.heatedPipeLengthProvenance }),
    groupId: assembly.groupId,
    generationId: assembly.generationId, generatorId: assembly.generatorId, initialCheckpoint, ask, evaluate });
}
