import type { HeatingEmitterTypologyContext } from '../core/generation/heating-emitter-typology.js';
/** REQ-067: actual ECS emitter → secondary network → indirect tank → one shared HP dispatch. */
import { prepareDhMiEcsDemand, type DhMiEcsDemandEmitter, type DhEcsColdWaterHour } from '../core/thermal-model/dh-ecs-demand.js';
import { calculateDhStorageSecondaryDistributionHour,
  resolveEcsHeatedPipeLength, type EcsHeatedLengthContext, type DhStorageSecondaryDistributionDeclaration, type DhRecoveredWaterHeat } from '../core/thermal-model/dh-domestic-hot-water.js';
import { prepareIndirectHpStorage,
  INDIRECT_HP_ECS_SETPOINT_C,
  type IndirectHpStorageCheckpoint, type IndirectHpStorageSystem } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { calculateSharedAirWaterHeatPumpHour, prepareSharedAirWaterHeatPump, sampleSharedEcsFullLoadPoint,
  resolveSharedHeatingEmitterTypology, type SharedAirWaterHeatPumpDeclaration } from '../core/generation/shared-air-water-heat-pump.js';
import { accountSharedHpJouleHeatingBackupHour, calculateSharedHpJouleHeatingBackupHour, prepareSharedHpJouleHeatingBackup,
  type SharedHpJouleHeatingBackupAccounting, type SharedHpJouleHeatingBackupDeclaration } from '../core/generation/shared-hp-joule-heating-backup.js';
import { type Celsius, type Kelvin, type WattHours, celsius, celsiusToKelvin, watts, wattHours } from '../utils/units.js';

/** Heating demand from the emitter and network before compressor dispatch. */
export interface SharedHpHeatingDemand {
  readonly groupId: string;
  readonly generationId: string;
  readonly endHour: number;
  readonly requiredHpEmitterTypology: 1 | 2 | 3;
  readonly heating: { readonly meanTemperatures: { readonly air: Kelvin } };
  readonly network: { readonly generationFreshRequest: WattHours;
    /** REQ-093: required when this hour is consumed by Th-C backup accounting; Th-D does not consume it. */
    readonly relaunch?: boolean };
  readonly temperature: { readonly operatingWaterC: Celsius };
  readonly requestedHeatingIncludingCarry: WattHours;
  readonly distributionAuxiliaryElectricity: WattHours;
}

export interface ResidentialSharedHpStorageSystem {
  readonly kind: 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE';
  readonly emitter: DhMiEcsDemandEmitter;
  readonly secondary: DhStorageSecondaryDistributionDeclaration;
  readonly storage: IndirectHpStorageSystem;
  readonly heatPump: SharedAirWaterHeatPumpDeclaration;
  /** REQ-093: optional direct Joule heating backup, called after the heat pump in the §8.17 cascade. */
  readonly heatingBackup?: SharedHpJouleHeatingBackupDeclaration;
}

export interface ResidentialSharedHpStorageCheckpoint {
  readonly endHour: number;
  readonly tank: IndirectHpStorageCheckpoint;
  /** §9.7 loss recovery was produced in the previous accepted hour. */
  readonly secondaryRecoveredForNextHour: DhRecoveredWaterHeat;
}

export interface ResidentialSharedHpStorageHourInput {
  readonly endHour: number;
  readonly previous: ResidentialSharedHpStorageCheckpoint;
  readonly coldWaterBasis: 'SITE_CORRECTED';
  readonly coldWater: DhEcsColdWaterHour;
  readonly outdoorAirC: Celsius;
  /** Hydronic heating demand and water temperature before generation is dispatched. */
  readonly heatingDemand: SharedHpHeatingDemand;
  readonly heatingAuthorized: boolean;
  readonly ecsServiceAuthorized: boolean;
  /** Th-C uses its generation season; Th-D uses the adopted effective-hour isolated bridge. */
  readonly ambientDispatch: { readonly kind: 'TH_C'; readonly generationHeatingSeason: boolean } |
    { readonly kind: 'TH_D_ISOLATED_SHARED_HP'; readonly effectiveHeatingAuthorized: boolean };
}

function requiredIdentity(value: unknown, name: string): void {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Shared HP storage requires ${name}.`);
}
function recovered(a: DhRecoveredWaterHeat, b: DhRecoveredWaterHeat): DhRecoveredWaterHeat {
  if (![a?.convective, a?.radiative, b?.convective, b?.radiative].every(Number.isFinite)) {
    throw new Error('Shared HP storage requires finite tank and secondary recovered heat.');
  }
  const convective = a.convective + b.convective;
  const radiative = a.radiative + b.radiative;
  if (!Number.isFinite(convective) || !Number.isFinite(radiative)) {
    throw new Error('Shared HP storage combined recovered heat must remain finite.');
  }
  return Object.freeze({ convective: watts(convective), radiative: watts(radiative) });
}

/** One prepared installed assembly; a heating backup only when declared (REQ-093); REQ-094 integrated tank backup when declared. */
export function prepareResidentialSharedHpStorageHour(system: ResidentialSharedHpStorageSystem, context?: EcsHeatedLengthContext, heatingContext?: HeatingEmitterTypologyContext) {
  if (!system || system.kind !== 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE') {
    throw new Error('Shared HP storage requires one explicitly declared indirect ECS assembly.');
  }
  if (system.storage?.productionType === 1 && system.heatingBackup !== undefined &&
    system.storage.backup.generatorId === system.heatingBackup.generatorId) {
    throw new Error('REQ-094 tank ECS backup and REQ-093 heating backup require distinct generator identities; Joule generators are not mixed-service.');
  }
  const storage = prepareIndirectHpStorage(system.storage);
  const typologyResolution = resolveSharedHeatingEmitterTypology(system.heatPump, heatingContext);
  const heatPump = prepareSharedAirWaterHeatPump(typologyResolution.product);
  const emitter = prepareDhMiEcsDemand(system.emitter);
  const backup = system.heatingBackup === undefined ? undefined
    : prepareSharedHpJouleHeatingBackup(system.heatingBackup, heatPump);
  if (!system.secondary) throw new Error('Shared HP storage requires the actual direct secondary network.');
  const lengthResolution = resolveEcsHeatedPipeLength(system.secondary, context, system.emitter);
  const secondary = Object.freeze(lengthResolution.secondary);
  requiredIdentity(secondary?.storageAssemblyId, 'secondary storage assembly identity');
  requiredIdentity(secondary?.networkId, 'secondary network identity');
  if (secondary.identicalNetworks !== 1) {
    throw new Error('Shared HP storage selected single house requires exactly one direct secondary network.');
  }
  // ✅ §9.14.3.1.5 Eq1949: the ECS-only tank's 55°C setpoint cannot be below distribution departure.
  if (!Number.isFinite(secondary.distributionTemperature) ||
      secondary.distributionTemperature > INDIRECT_HP_ECS_SETPOINT_C) {
    throw new Error('Shared HP storage ECS departure cannot exceed its source-fixed 55°C tank setpoint.');
  }
  if (secondary.storageAssemblyId !== storage.assemblyId || secondary.groupId !== storage.groupId ||
      emitter.groupId !== storage.groupId || emitter.generationId !== storage.generationId ||
      emitter.secondaryNetworkId !== secondary.networkId ||
      heatPump.generatorId !== storage.generatorId || heatPump.generationId !== storage.generationId ||
      heatPump.groupId !== storage.groupId) {
    throw new Error('Shared HP storage emitter, secondary network, tank and one machine must have matching installed ownership.');
  }
  /** DEC-005 startup extended by AMB-060; first ambient is a required result of the mode/position dispatcher. */
  const initialCheckpoint = (firstAmbient: Kelvin): ResidentialSharedHpStorageCheckpoint => Object.freeze({
    endHour: 0, tank: storage.initialCheckpoint(firstAmbient),
    secondaryRecoveredForNextHour: Object.freeze({ convective: watts(0), radiative: watts(0) }),
  });
  const evaluate = (input: ResidentialSharedHpStorageHourInput) => {
    if (!input || !input.previous || !input.previous.tank ||
        !Number.isSafeInteger(input.endHour) || input.endHour < 1 ||
        input.previous.endHour !== input.endHour - 1 || input.previous.tank.endHour !== input.previous.endHour ||
        input.coldWaterBasis !== 'SITE_CORRECTED' || input.coldWater?.endHour !== input.endHour ||
        !input.heatingDemand || input.heatingDemand.endHour !== input.endHour ||
        input.heatingDemand.groupId !== storage.groupId || input.heatingDemand.generationId !== storage.generationId ||
        typeof input.heatingAuthorized !== 'boolean' || typeof input.ecsServiceAuthorized !== 'boolean') {
      throw new Error('Shared HP storage requires one contiguous owned tank, cold-water hour and actual hydraulic-heating demand.');
    }
    if (heatPump.heating.compressor.emitterTypology !== input.heatingDemand.requiredHpEmitterTypology) {
      throw new Error('Shared HP emitter typology must match the actual floor integration and inertia.');
    }
    if (![input.heatingDemand.network?.generationFreshRequest, input.heatingDemand.requestedHeatingIncludingCarry,
      input.heatingDemand.distributionAuxiliaryElectricity].every(value => Number.isFinite(value) && value >= 0)) {
      throw new Error('Shared HP storage needs finite nonnegative actual hydraulic heating request and pump electricity.');
    }
    if (!Number.isFinite(input.heatingDemand.heating?.meanTemperatures?.air)) {
      throw new Error('Shared HP storage secondary loss requires actual mean air from the floor demand hour.');
    }
    const heatingOperatingWaterC = input.heatingDemand.temperature?.operatingWaterC;
    if (heatingOperatingWaterC === undefined || !Number.isFinite(heatingOperatingWaterC) || !Number.isFinite(input.outdoorAirC)) {
      throw new Error('Shared HP storage requires actual finite heating and outdoor operating temperatures.');
    }
    celsius(heatingOperatingWaterC);
    celsius(input.outdoorAirC);
    const dispatch = input.ambientDispatch;
    if (!dispatch || (dispatch.kind !== 'TH_C' && dispatch.kind !== 'TH_D_ISOLATED_SHARED_HP')) {
      throw new Error('Shared HP storage requires actual Th-C generation season or scoped Th-D hourly authorization.');
    }
    if (dispatch.kind === 'TH_D_ISOLATED_SHARED_HP' &&
        dispatch.effectiveHeatingAuthorized !== input.heatingAuthorized) {
      throw new Error('Shared Th-D ambient and heating authorization must use the same effective hourly mask.');
    }
    const generationHeating = dispatch.kind === 'TH_C' ? dispatch.generationHeatingSeason : dispatch.effectiveHeatingAuthorized;
    if (typeof generationHeating !== 'boolean') throw new Error('Shared HP storage generation heating flag is required.');
    const ambient = storage.ambientFor({ heatingAuthorized: generationHeating,
      coolingAuthorized: false, outdoorAirC: input.outdoorAirC });
    const demand = emitter.evaluate({ groupId: storage.groupId, emitterId: emitter.emitterId,
      endHour: input.endHour, coldWaterBasis: input.coldWaterBasis, coldWater: input.coldWater });
    const drawOccurred = demand.energyDemand > 0;
    const secondaryHour = calculateDhStorageSecondaryDistributionHour(secondary, {
      hour: input.endHour, groupId: storage.groupId, meanAirTemperature: input.heatingDemand.heating.meanTemperatures.air,
      drawOccurred, previousDraw: { endHour: input.previous.endHour,
        occurred: input.previous.tank.previousDrawOccurred },
    });
    const freshDraw = wattHours(demand.energyDemand + secondaryHour.pipeLoss);
    const plan = storage.planHour({ assemblyId: storage.assemblyId, tankId: storage.tankId,
      groupId: storage.groupId, generationId: storage.generationId, generatorId: storage.generatorId,
      endHour: input.endHour, previous: input.previous.tank, ambient,
      enteringWater: celsiusToKelvin(celsius(input.coldWater.temperature)),
      downstreamTarget: celsiusToKelvin(celsius(secondary.distributionTemperature)),
      drawOccurred, freshDrawRequest: freshDraw });
    // 🔧 AMB-060: sample this same prepared ECS product once at the uncorrected view/current upstream.
    // Pmax includes actual point limits, but no authorization or reduced heating availability.
    const uncorrectedEcsPoint = sampleSharedEcsFullLoadPoint(heatPump, input.outdoorAirC, plan.exchangerViewC);
    const chargeTemperature = storage.chargeTemperature(plan,
      uncorrectedEcsPoint.availableFullLoadPowerPerMachine, uncorrectedEcsPoint.identicalMachines);
    const machine = calculateSharedAirWaterHeatPumpHour(heatPump, {
      generatorId: storage.generatorId, generationId: storage.generationId, groupId: storage.groupId,
      endHour: input.endHour, outdoorAirC: input.outdoorAirC, ecsOnly: !input.heatingAuthorized,
      ecs: { generatorId: storage.generatorId, generationId: storage.generationId, groupId: storage.groupId,
        service: 'ECS', storageAssemblyId: storage.assemblyId,
        requestedEnergyIncludingCarry: plan.currentControllerChargeRequest,
        downstreamWaterC: chargeTemperature.downstreamWaterC, authorized: input.ecsServiceAuthorized },
      heating: { generatorId: storage.generatorId, generationId: storage.generationId, groupId: storage.groupId,
        service: 'HEATING', requestedEnergyIncludingCarry: input.heatingDemand.requestedHeatingIncludingCarry,
        operatingWaterC: heatingOperatingWaterC, authorized: input.heatingAuthorized },
    });
    // REQ-093 ETAPE 4 (A:23818–23874): the tank sub-assembly and the heat pump (capacity 1 − R_fonct_ecs) above,
    // then the backup on the heat pump's remainder. Eq1035: only the last generator's Q_rest is carried.
    const heatingBackup = backup === undefined ? undefined : calculateSharedHpJouleHeatingBackupHour(backup, {
      endHour: input.endHour, heatPumpRemainder: machine.heating.remainingEnergy,
      heatingAuthorized: input.heatingAuthorized });
    // REQ-093 §8.17.3.5.6: Th-C excludes the highest-index generator from reported heat/Cef during relaunch.
    // This reporting rule leaves dispatch and Eq1035 carry intact. It applies only to Th-C.
    let heatingBackupAccounting: SharedHpJouleHeatingBackupAccounting | undefined;
    if (backup !== undefined && heatingBackup !== undefined && dispatch.kind === 'TH_C') {
      const relaunchActive = input.heatingDemand.network.relaunch;
      if (typeof relaunchActive !== 'boolean') throw new Error('Shared Th-C backup accounting requires the actual network relaunch flag.');
      heatingBackupAccounting = accountSharedHpJouleHeatingBackupHour(backup, heatingBackup, relaunchActive);
    }
    const heatingSupplied = heatingBackup === undefined ? machine.heating.suppliedEnergy
      : wattHours(machine.heating.suppliedEnergy + heatingBackup.suppliedEnergy);
    const heatingCarry = heatingBackup === undefined ? machine.heating.remainingEnergy : heatingBackup.remainingEnergy;
    // ✅ Eq1057 / Tableau 114: the generation's Q_cef(1;50) is the sum over its generators.
    // 🔧 AMB-081 / DIV-011: owner keeps sole-HP Th-C relaunch electricity counted; literal cascade exclusion remains contrary.
    const heatingElectricity = heatingBackupAccounting !== undefined
      ? wattHours(machine.heating.consumedEnergy + heatingBackupAccounting.consumedEnergy)
      : heatingBackup === undefined ? machine.heating.consumedEnergy
      : wattHours(machine.heating.consumedEnergy + heatingBackup.consumedEnergy);
    const tank = storage.finishHour(plan, machine.ecs.suppliedEnergy, machine.ecs.remainingEnergy);
    const previousRecovery = recovered(input.previous.tank.recoveredForNextHour,
      input.previous.secondaryRecoveredForNextHour);
    const nextRecovery = recovered(tank.recoveredForNextHour, secondaryHour.recoveredForNextHour);
    const checkpoint: ResidentialSharedHpStorageCheckpoint = Object.freeze({ endHour: input.endHour,
      tank: tank.checkpoint, secondaryRecoveredForNextHour: secondaryHour.recoveredForNextHour });
    return Object.freeze({ endHour: input.endHour, groupId: storage.groupId, generationId: storage.generationId,
      generatorId: storage.generatorId, assemblyId: storage.assemblyId,
      ambient, demand, secondary: secondaryHour, plan, uncorrectedEcsPoint, chargeTemperature, machine, ...(heatingBackup === undefined ? {} : { heatingBackup }),
      ...(heatingBackupAccounting === undefined ? {} : { heatingBackupAccounting }),
      tank, checkpoint, injectedPreviousRecovery: previousRecovery, recoveredForNextHour: nextRecovery,
      electricity: Object.freeze({ heating: heatingElectricity,
        ecs: tank.integratedBackup === undefined ? machine.ecs.consumedEnergy
          : wattHours(machine.ecs.consumedEnergy + tank.integratedBackup.consumedEnergy), distributionAuxiliary: input.heatingDemand.distributionAuxiliaryElectricity }),
      service: Object.freeze({ heatingFresh: input.heatingDemand.network.generationFreshRequest,
        heatingRequestedIncludingCarry: input.heatingDemand.requestedHeatingIncludingCarry,
        heatingSupplied, heatingCarry,
        ecsControllerChargeRequest: tank.integratedBackup === undefined ? plan.currentControllerChargeRequest
          : wattHours(plan.currentControllerChargeRequest + tank.integratedBackup.requestedEnergy),
        ecsSuppliedCharge: tank.integratedBackup === undefined ? machine.ecs.suppliedEnergy
          : wattHours(machine.ecs.suppliedEnergy + tank.integratedBackup.suppliedEnergy),
        ecsUnservedChargeDiagnostic: tank.integratedBackup === undefined ? machine.ecs.remainingEnergy
          : wattHours(machine.ecs.remainingEnergy + tank.integratedBackup.remainingEnergy),
        drawFresh: plan.freshDrawRequest, drawRequestedIncludingCarry: plan.drawRequestIncludingCarry,
        drawDelivered: plan.deliveredDrawEnergy, drawCarry: plan.unservedDrawEnergy }),
      temperatureConvention: storage.temperatureConvention });
  };
  return Object.freeze({
    ...(typologyResolution.provenance === undefined ? {} : { heatingEmitterTypologyProvenance: typologyResolution.provenance }), systemKind: system.kind,
    ...(lengthResolution.provenance === undefined ? {} : { heatedPipeLengthProvenance: lengthResolution.provenance }),
    assemblyId: storage.assemblyId,
    tankId: storage.tankId, groupId: storage.groupId, generationId: storage.generationId,
    generatorId: storage.generatorId, storageStandingLoss: storage.standingLoss, chargeExchanger: storage.chargeExchanger,
    temperatureConvention: storage.temperatureConvention,
    ...(backup === undefined ? {} : { heatingCascade: backup.heatingCascade }), initialCheckpoint, evaluate });
}
