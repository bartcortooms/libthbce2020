import { type BoilerElectricityOnOneLine, type BoilerRules } from '../core/generation/natural-gas-condensing-boiler.js';
import type { HotWaterAtFullLoad } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import type { DrawByTheSecondTank } from '../core/thermal-model/two-tanks.js';
import { emitterClassFits, type HeatingEmitterTypologyContext } from '../core/generation/heating-emitter-typology.js';
/** REQ-067: actual ECS emitter → secondary network → indirect tank → one shared HP dispatch. */
import { prepareDhMiEcsDemand, type DhMiEcsDemandEmitter, type DhEcsColdWaterHour } from '../core/thermal-model/dh-ecs-demand.js';
import { calculateDhStorageSecondaryDistributionHour,
  resolveEcsHeatedPipeLength, type EcsHeatedLengthContext, type DhStorageSecondaryDistributionDeclaration, type DhRecoveredWaterHeat } from '../core/thermal-model/dh-domestic-hot-water.js';
import { prepareIndirectHpStorage,
  INDIRECT_HP_ECS_SETPOINT_C,
  type IndirectHpStorageCheckpoint, type IndirectHpStorageSystem } from '../core/thermal-model/dh-indirect-hp-storage.js';
import type { StandbyOfCoolingMode } from '../core/generation/air-to-air-cooling.js';
import { prepareReversibleWaterMachine, type PreparedReversibleWaterMachine } from '../core/generation/reversible-water-machine.js';
import { coldAskedOfPlant, coldLeftOver, NO_COLD_YET, tanksThenRooms, type ColdOfPlantState } from './common-pump-that-cools.js';
import type { SmallHeatPumpInFrost } from '../core/generation/air-water-heat-pump.js';
import { calculateSharedAirWaterHeatPumpHour, sampleSharedEcsFullLoadPoint } from '../core/generation/shared-air-water-heat-pump.js';
import { sourceOfExtractHeatPump, type AirAtExtractHeatPump, type SourceOfExtractHeatPump } from '../core/generation/extract-air-heat-pump.js';
import { prepareSharedHeatPump, type PreparedSharedHeatPump, type SharedHeatPumpDeclaration } from '../core/generation/shared-ground-heat-pump.js';
import type { SharedHpGroupHydraulicCircuit } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { ColdPipes, GroundCoolingHour, GroundCoolingOffer } from '../core/generation/ground-cooling.js';
import { dispatchGroundHour, nominalHeatingPower, offerOfGround, type GroundSourceHour, type GroundSourceState } from './ground-source-hour.js';
import { calculateSharedHpJouleHeatingBackupHour, prepareSharedHpJouleHeatingBackup,
  type SharedHpJouleHeatingBackupDeclaration } from '../core/generation/shared-hp-joule-heating-backup.js';
import { pipeOutsideIssue, withPipeOutside, type HotWaterPipeOutside } from '../core/thermal-model/hot-water-pipe-outside.js';
import { loopLossOf, prepareHotWaterLoop, type HotWaterLoop, type LoopedSecondaryHour, type TankRefilledCold } from '../core/thermal-model/hot-water-loop.js';
import { waterTogether, type OthersCarry, type PlantBeside, type ZoneCircuitHour } from '../core/thermal-model/zones-on-one-plant.js';
import { askedOfHeatPump, enteringWithBoth, partOfPlant, prepareHomesOnHeatPump, tankOfHome, type HomesOnHeatPump, type TankOfHome } from './homes-on-heat-pump.js';
import { prepareBoilerBehindHeatPump, type BoilerBehindHeatPump, type BoilerBehindHeatPumpState } from './boiler-behind-heat-pump.js';
import type { OtherHeatPumpMemory, UnlikeHomesOnHeatPumps } from './unlike-heat-pumps.js';
import { reportColdTank } from './cold-tank.js';
import { partOfBufferTank, prepareBufferTankOf, reportOwedHeat, type HeatingBufferState, type HeatingBufferTank } from '../core/thermal-model/heating-buffer-tank.js';
import type { TankSecondaryHour } from '../core/thermal-model/tank-place.js';
import { type Celsius, type Kelvin, type WattHours, celsius, celsiusToKelvin, kelvinToCelsius, watts, wattHours } from '../utils/units.js';

/** Heating demand from the emitter and network before compressor dispatch. */
export interface SharedHpHeatingDemand {
  readonly groupId: string;
  readonly generationId: string;
  readonly endHour: number;
  readonly requiredHpEmitterTypology: 1 | 2 | 3;
  readonly heating: { readonly meanTemperatures: { readonly air: Kelvin } };
  readonly network: { readonly generationFreshRequest: WattHours; readonly relaunch: boolean; /** Beside other zones or uses: of all its homes. */ readonly ofZone?: ZoneCircuitHour;
    /** The water of the circuit. Needed by a buffer tank. */ readonly operating?: boolean; readonly departureC?: Celsius; readonly returnC?: Celsius };
  readonly temperature: { readonly operatingWaterC: Celsius };
  readonly requestedHeatingIncludingCarry: WattHours;
  readonly distributionAuxiliaryElectricity: WattHours;
  /** Only in a house whose floor is cooled with the ground. */
  readonly groundCooling?: GroundCoolingHour;
}

export interface ResidentialSharedHpStorageSystem extends HomesOnHeatPump {
  readonly kind: 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE';
  readonly emitter: DhMiEcsDemandEmitter;
  /** The pipes in the home. `primaryNetwork` is a loop with a pump between the tanks and the homes (AMB-195), or NONE. */
  readonly secondary: Omit<DhStorageSecondaryDistributionDeclaration, 'primaryNetwork' | 'outsidePipe'> & { readonly primaryNetwork: 'NONE' | HotWaterLoop;
    /** AMB-266: the part of these pipes outside the heated volume. */ readonly outsidePipe: 'NONE' | HotWaterPipeOutside };
  readonly storage: IndirectHpStorageSystem;
  /** On outdoor air, on the ground with its own source, or on the air of the ventilation. */
  readonly heatPump: SharedHeatPumpDeclaration;
  /** REQ-093: optional direct Joule heating backup, called after the heat pump in the §8.17 cascade. */
  readonly heatingBackup?: SharedHpJouleHeatingBackupDeclaration;
  /** AMB-227: a gas boiler that warms the tank and the rooms after the heat pump. The tank then has TANK_BACKUP_BY_BOILER or SECOND_TANK_WITH_BOILER as its second heater. */
  readonly boilerBackup?: BoilerBehindHeatPump;
  /** AMB-632: a tank between the heat pump and the heating circuit of a house. */
  readonly bufferTank?: HeatingBufferTank;
  /** AMB-431: other homes of the group have heat pumps of another sort. */
  readonly unlikeHomes?: UnlikeHomesOnHeatPumps;
}

export interface ResidentialSharedHpStorageCheckpoint {
  readonly endHour: number;
  /** One of the equal tanks. */
  readonly tank: IndirectHpStorageCheckpoint;
  /** AMB-226: the part of the mean home in all tanks. Only with several homes or tanks. */
  readonly home?: TankOfHome;
  /** AMB-220: what the other zone still has to get for its rooms. Only with two zones on the heat pump. */
  readonly othersCarry?: OthersCarry;
  /** AMB-683: the cooling of other uses on the same heat pump. */
  readonly coldOfOthers?: ColdOfPlantState;
  /** §9.7 loss recovery was produced in the previous accepted hour. */
  readonly secondaryRecoveredForNextHour: DhRecoveredWaterHeat;
  /** Only with a machine on the ground: the heat it exchanged in this hour changes the temperature of the next one. */
  readonly ground?: GroundSourceState;
  /** Only with a gas boiler behind the heat pump (AMB-227). */
  readonly boiler?: BoilerBehindHeatPumpState;
  /** Only with a buffer tank for heating (AMB-632). */
  readonly buffer?: HeatingBufferState;
  /** AMB-431: the heat pumps of other sorts, in their order. */
  readonly others?: readonly OtherHeatPumpMemory[];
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
  /** Only for a machine on extracted air (§16.7): that air in this hour. */
  readonly extractedAir?: AirAtExtractHeatPump;
  /** AMB-220: the other zone on the same plant. */
  readonly beside?: PlantBeside | undefined;
  /** Th-C uses its generation season; Th-D uses the adopted effective-hour isolated bridge. */
  readonly ambientDispatch: { readonly kind: 'TH_C'; readonly generationHeatingSeason: boolean } |
    { readonly kind: 'TH_D_ISOLATED_SHARED_HP'; readonly effectiveHeatingAuthorized: boolean };
}

type WaterAsked = Pick<ResidentialSharedHpStorageHourInput, 'endHour' | 'previous' | 'coldWaterBasis' | 'coldWater' | 'outdoorAirC' | 'heatingDemand' | 'beside'>;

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

/** 🔧 AMB-138: the cold pipes are those of the heating circuit in heated rooms. Cold and warm water take the same way to the floor. */
export function coldPipesOf(hydraulic: SharedHpGroupHydraulicCircuit): ColdPipes {
  if ('network' in hydraulic) throw new Error('Only a heated floor can be cooled with the ground.');
  return { lengthM: hydraulic.feeder.heatedLengthM, linearUWattsPerMK: hydraulic.feeder.heatedLinearUWattsPerMK };
}

/** ✅ Eq. 1632, p. 986, and §11.1 (Eqs. 2364 and 2365): half of it counts for the air and half for the surfaces, one hour later. */
export function recoveredFromColdPipes(checkpoint: ResidentialSharedHpStorageCheckpoint | undefined): { readonly convective: number; readonly radiative: number } {
  const taken = checkpoint?.ground?.cooling?.pipesWh ?? 0;
  return taken === 0 ? { convective: 0, radiative: 0 } : { convective: -taken / 2, radiative: -taken / 2 };
}

const withGroundPump = (electricity: WattHours, pump: WattHours | undefined): WattHours =>
  pump === undefined ? electricity : wattHours(electricity + pump);

/** ✅ Eqs. 1644 and 1645, p. 988: the pump of the floor and the share in that of the ground count as distribution. */
const withCoolingPumps = (distribution: WattHours, hour: GroundSourceHour | undefined): WattHours =>
  hour?.cooling === undefined ? distribution : wattHours(distribution + hour.cooling.floorPumpWh + hour.cooling.pumpGroundWh);

/** Our own rules for the year of the equipment (energy-comparison.ts). The published method has none. */
export interface SharedHpHypotheses {
  readonly refilledCold?: TankRefilledCold | undefined;
  readonly timePerMachine?: boolean;
  readonly frost?: SmallHeatPumpInFrost | undefined;
  readonly oneLine?: BoilerElectricityOnOneLine | undefined;
  readonly fullLoad?: HotWaterAtFullLoad | undefined;
  readonly boilerRules?: BoilerRules | undefined;
  readonly secondTankDraw?: DrawByTheSecondTank | undefined;
  readonly standby?: StandbyOfCoolingMode | undefined;
}

/** Without water that flows, the tank keeps to the last water that did. */
const waterOfCircuit = ({ network: { operating, departureC, returnC, ofZone } }: SharedHpHeatingDemand, beside: PlantBeside | undefined) => {
  // AMB-692: the circuits of all uses take their water from it.
  if (beside !== undefined) {
    if (ofZone === undefined) throw new Error('A buffer tank of several uses needs the water of the circuits of the homes.');
    const together = waterTogether([ofZone, beside.other.atTank ?? beside.other.circuit]);
    return together.flowM3PerHour > 0 ? together : undefined;
  }
  if (operating === undefined || departureC === undefined || returnC === undefined) throw new Error('A buffer tank for heating needs the temperatures of the circuit behind it.');
  return operating ? { departureC, returnC } : undefined;
};
const bufferBefore = ({ buffer }: ResidentialSharedHpStorageCheckpoint): HeatingBufferState => {
  if (buffer === undefined) throw new Error('A buffer tank for heating needs its state of the hour before.');
  return buffer;
};

type OnExtractedAir = Pick<PreparedSharedHeatPump, 'machine' | 'mixture' | 'extractedAir'>;
/** §16.7: the air that this machine gets in the hour, with its table for that air. Undefined for any other machine. */
function onExtractedAir({ machine, mixture, extractedAir }: OnExtractedAir, air: AirAtExtractHeatPump | undefined, outdoorAirC: Celsius):
  (SourceOfExtractHeatPump & { readonly machine: PreparedSharedHeatPump['machine'] }) | undefined {
  if (extractedAir === undefined) return undefined;
  if (air === undefined) throw new Error('A heat pump on extracted air needs the air of the ventilation in each hour.');
  const source = sourceOfExtractHeatPump(extractedAir.addsOutdoorAir, air, outdoorAirC);
  return { ...source, machine: source.matrix === 'mixed' ? mixture! : machine };
}

/** One prepared installed assembly; a heating backup only when declared (REQ-093); REQ-094 integrated tank backup when declared. */
export function prepareResidentialSharedHpStorageHour(system: ResidentialSharedHpStorageSystem, context?: EcsHeatedLengthContext, heatingContext?: HeatingEmitterTypologyContext,
  { refilledCold, timePerMachine = false, frost, oneLine, fullLoad, boilerRules, secondTankDraw, standby }: SharedHpHypotheses = {},
  /** Only for one of several sorts in a group: the places of the outlets on it. */ servesOutlets?: readonly number[]) {
  if (!system || system.kind !== 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE') {
    throw new Error('Shared HP storage requires one explicitly declared indirect ECS assembly.');
  }
  if (system.storage !== undefined && system.storage.productionType !== 0 && system.heatingBackup !== undefined &&
    system.storage.backup.generatorId === system.heatingBackup.generatorId) {
    throw new Error('REQ-094 tank ECS backup and REQ-093 heating backup require distinct generator identities; Joule generators are not mixed-service.');
  }
  const storage = prepareIndirectHpStorage(system.storage, secondTankDraw), shared = prepareHomesOnHeatPump(system, servesOutlets !== undefined), { homes, tanks } = shared ?? { homes: 1, tanks: 1 };
  const boiler = prepareBoilerBehindHeatPump(system, tanks, { oneLine, fullLoad, boiler: boilerRules });
  const buffer = prepareBufferTankOf(system, heatingContext?.hydraulic);
  const pump = prepareSharedHeatPump(system.heatPump, heatingContext, frost), { machine: heatPump, ground, cooling, typology } = pump;
  // Each of the equal tanks has its own machines, so only those count together.
  const hotWaterTime = timePerMachine ? { hotWaterTimeCounted: heatPump.heating.identicalMachines / tanks } : {};
  let cooler: PreparedReversibleWaterMachine | undefined;
  const coolerOf = (mode: Parameters<typeof prepareReversibleWaterMachine>[1]) => cooler ??= prepareReversibleWaterMachine(heatPump.heating as Parameters<typeof prepareReversibleWaterMachine>[0], mode, standby);
  const machinePowerW = cooling === undefined ? 0 : nominalHeatingPower(heatPump);
  const emitter = prepareDhMiEcsDemand(system.emitter, servesOutlets);
  const backup = system.heatingBackup === undefined ? undefined
    : prepareSharedHpJouleHeatingBackup(system.heatingBackup, heatPump);
  if (!system.secondary) throw new Error('Shared HP storage requires the actual direct secondary network.');
  const { outsidePipe } = system.secondary, outsideIssue = pipeOutsideIssue(outsidePipe);
  if (outsideIssue !== undefined) throw new Error(`Hot water pipe outside the heated volume${outsideIssue.at}: ${outsideIssue.message}`);
  const lengthResolution = resolveEcsHeatedPipeLength({ ...system.secondary, outsidePipe: 'NONE' as const }, context, system.emitter);
  const secondary = Object.freeze({ ...lengthResolution.secondary, primaryNetwork: 'NONE' as const });
  const loop = prepareHotWaterLoop(system.secondary.primaryNetwork, secondary.distributionTemperature, refilledCold);
  requiredIdentity(secondary?.storageAssemblyId, 'secondary storage assembly identity');
  requiredIdentity(secondary?.networkId, 'secondary network identity');
  if (secondary.identicalNetworks !== 1) {
    throw new Error('Shared HP storage selected single house requires exactly one direct secondary network.');
  }
  // ✅ §9.14.3.1.5 Eq1948: the ECS-only tank's 55°C setpoint cannot be below distribution departure.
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
  const ofFirstHour = (state: HeatingBufferState): HeatingBufferState => { const { convective, radiative } = state.recoveredForNextHour; return homes === 1 ? state : Object.freeze({ ...state, recoveredForNextHour: Object.freeze({ convective: watts(convective / homes), radiative: watts(radiative / homes) }) }); };
  /** AMB-062 startup extended by AMB-060; first ambient is a required result of the mode/position dispatcher. */
  const initialCheckpoint = (firstAmbient: Kelvin): ResidentialSharedHpStorageCheckpoint => {
    const tank = storage.initialCheckpoint(firstAmbient);
    return Object.freeze({ endHour: 0, tank, ...(shared === undefined ? {} : { home: shared.ofHome(shared.equal).checkpoint(tank) }),
      // A loop is warm before the first hour too (AMB-195).
      secondaryRecoveredForNextHour: loop?.recovered ?? Object.freeze({ convective: watts(0), radiative: watts(0) }),
      ...(ground === undefined ? {} : { ground: ground.initialState }), ...(boiler === undefined ? {} : { boiler: boiler.start(firstAmbient) }), ...(buffer === undefined ? {} : { buffer: ofFirstHour(buffer.initialState(firstAmbient)) }) });
  };
  /** The pipes in the home with its part of a loop, and the water that enters the tanks. */
  const withLoops = (pipes: TankSecondaryHour, drawnWh: number,
    { beside, coldWater, outdoorAirC }: WaterAsked): { readonly secondary: LoopedSecondaryHour; readonly enteringC: Celsius } => {
    const coldC = celsius(coldWater.temperature);
    if (beside === undefined) return loop?.withLoop(pipes, drawnWh, coldC, outdoorAirC) ?? { secondary: pipes, enteringC: coldC };
    const ownWh = drawnWh + pipes.pipeLoss, looped: LoopedSecondaryHour = loop === undefined ? pipes : loop.ofZone(pipes, outdoorAirC, ownWh, beside);
    return { secondary: looped, enteringC: enteringWithBoth(ownWh, loopLossOf(looped), beside, { departureC: secondary.distributionTemperature, coldC }, refilledCold) };
  };
  const outsideOf = (pipes: TankSecondaryHour, { outdoorAirC, heatingDemand }: WaterAsked): TankSecondaryHour => {
    if (outsidePipe === 'NONE') return pipes;
    const { length, bufferThermalCoefficient: b } = outsidePipe;
    return withPipeOutside(pipes, secondary, length, b * outdoorAirC + (1 - b) * kelvinToCelsius(heatingDemand.heating.meanTemperatures.air));
  };
  /** What a home draws, with its pipes and its part of a loop. It does not depend on what the heat pump gives in this hour. */
  const askWater = (input: WaterAsked) => {
    const demand = emitter.evaluate({ groupId: storage.groupId, emitterId: emitter.emitterId,
      endHour: input.endHour, coldWaterBasis: input.coldWaterBasis, coldWater: input.coldWater });
    const drawOccurred = demand.energyDemand > 0;
    const pipes = calculateDhStorageSecondaryDistributionHour(secondary, {
      hour: input.endHour, groupId: storage.groupId, meanAirTemperature: input.heatingDemand.heating.meanTemperatures.air,
      drawOccurred, previousDraw: { endHour: input.previous.endHour,
        occurred: input.previous.tank.previousDrawOccurred },
    });
    return { demand, drawOccurred, ...withLoops(outsideOf(pipes, input), demand.energyDemand, input) };
  };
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
    if (!emitterClassFits(heatPump.heating.compressor.emitterTypology, input.heatingDemand.requiredHpEmitterTypology)) {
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
    celsius(input.outdoorAirC);
    const dispatch = input.ambientDispatch;
    if (!dispatch || (dispatch.kind !== 'TH_C' && dispatch.kind !== 'TH_D_ISOLATED_SHARED_HP')) {
      throw new Error('Shared HP storage requires actual Th-C generation season or scoped Th-D hourly authorization.');
    }
    if (dispatch.kind === 'TH_D_ISOLATED_SHARED_HP' &&
        dispatch.effectiveHeatingAuthorized !== input.heatingAuthorized) {
      throw new Error('Shared Th-D ambient and heating authorization must use the same effective hourly mask.');
    }
    const { beside } = input, otherHeats = beside?.other.heatingAuthorized === true, plantHeats = input.heatingAuthorized || otherHeats;
    const ownSeason = dispatch.kind === 'TH_C' ? dispatch.generationHeatingSeason : dispatch.effectiveHeatingAuthorized, generationHeating = ownSeason || otherHeats;
    if (typeof ownSeason !== 'boolean') throw new Error('Shared HP storage generation heating flag is required.');
    // AMB-683: the machines do not cool in Th-D (AMB-061).
    const cools = dispatch.kind === 'TH_C' && beside ? beside.zone.cools : undefined, cold = cools && coldAskedOfPlant(undefined, beside!, 0, input.previous.coldOfOthers ?? NO_COLD_YET, cools.constantWaterC);
    const ambient = storage.ambientFor({ heatingAuthorized: generationHeating,
      coolingAuthorized: cold?.authorized === true, outdoorAirC: input.outdoorAirC });
    const { demand, drawOccurred, secondary: secondaryHour, enteringC } = askWater(input);
    const asked = askedOfHeatPump({ heatingFreshWh: input.heatingDemand.network.generationFreshRequest, heatingWh: input.heatingDemand.requestedHeatingIncludingCarry,
      hotWaterWh: demand.energyDemand + secondaryHour.pipeLoss }, homes, shared?.equal, beside);
    const home = asked.parts === undefined ? undefined : partOfPlant(tanks, asked.parts); // One home beside another use has a part too.
    // AMB-226: every tank gets an equal part of what all homes draw (Eq. 1952).
    const freshDraw = wattHours(asked.hotWaterWh / tanks);
    const plan = storage.planHour({ assemblyId: storage.assemblyId, tankId: storage.tankId,
      groupId: storage.groupId, generationId: storage.generationId, generatorId: storage.generatorId,
      endHour: input.endHour, previous: input.previous.tank, ambient,
      enteringWater: celsiusToKelvin(enteringC),
      downstreamTarget: celsiusToKelvin(celsius(secondary.distributionTemperature)),
      drawOccurred, freshDrawRequest: freshDraw });
    // A machine on the ground works with the temperature of the ground. The tank and the season keep the outdoor air.
    const groundHour = dispatchGroundHour(ground, input.endHour, input.previous.ground, machinePowerW);
    const airSource = onExtractedAir(pump, input.extractedAir, input.outdoorAirC), upstreamC = (groundHour ?? airSource)?.sourceC ?? input.outdoorAirC, atWork = airSource?.machine ?? heatPump;
    // 🔧 AMB-060: sample this same prepared ECS product once at the uncorrected view/current upstream.
    // Pmax includes actual point limits, but no authorization or reduced heating availability.
    const uncorrectedEcsPoint = sampleSharedEcsFullLoadPoint(atWork, upstreamC, plan.exchangerViewC);
    const chargeTemperature = storage.chargeTemperature(plan,
      watts(uncorrectedEcsPoint.availableFullLoadPowerPerMachine / tanks), uncorrectedEcsPoint.identicalMachines);
    // AMB-632: a buffer tank asks in the place of the rooms, at any time of the year, and at its own temperature.
    const buffered = buffer?.plan({ endHour: input.endHour, previous: bufferBefore(input.previous), ambient, requestWh: asked.heatingWh, inSeason: plantHeats, water: waterOfCircuit(input.heatingDemand, beside) });
    const machineHeats = plantHeats || (buffered?.chargeRequestWh ?? 0) > 0;
    const hourOfMachine: Parameters<typeof calculateSharedAirWaterHeatPumpHour>[1] = {
      generatorId: storage.generatorId, generationId: storage.generationId, groupId: storage.groupId,
      endHour: input.endHour, outdoorAirC: upstreamC, ecsOnly: !machineHeats, ...(machineHeats && !plantHeats ? { outsideHeatingSeason: true as const } : {}), ...hotWaterTime,
      ecs: { generatorId: storage.generatorId, generationId: storage.generationId, groupId: storage.groupId,
        service: 'ECS', storageAssemblyId: storage.assemblyId,
        requestedEnergyIncludingCarry: wattHours(plan.currentControllerChargeRequest * tanks),
        downstreamWaterC: chargeTemperature.downstreamWaterC, authorized: input.ecsServiceAuthorized },
      heating: { generatorId: storage.generatorId, generationId: storage.generationId, groupId: storage.groupId,
        service: 'HEATING', requestedEnergyIncludingCarry: buffered?.chargeRequestWh ?? asked.heatingWh,
        operatingWaterC: buffered?.operatingWaterC ?? heatingOperatingWaterC, authorized: machineHeats },
    };
    const thenRooms = cools && cold && tanksThenRooms(atWork, coolerOf(cools.machine), hourOfMachine, cold), wholeMachine = thenRooms?.whole ?? calculateSharedAirWaterHeatPumpHour(atWork, hourOfMachine);
    // P. 670: while the heating of a group restarts, the second heater rests for the rooms, and what is missing is asked again (AMB-081).
    const restarting = input.heatingDemand.network.relaunch || beside?.other.relaunch === true;
    // REQ-093 ETAPE 4 (A:23818–23874): the tank sub-assembly and the heat pump (capacity 1 − R_fonct_ecs) above,
    // then the backup on the heat pump's remainder. Eq1034: only the last generator's Q_rest is carried.
    const wholeBackup = backup === undefined ? undefined : calculateSharedHpJouleHeatingBackupHour(backup, {
      endHour: input.endHour, heatPumpRemainder: wholeMachine.heating.remainingEnergy,
      heatingAuthorized: plantHeats, restarting });
    const boilerHour = boiler?.hour({ endHour: input.endHour, previous: input.previous.boiler, ambient, heatingEnabled: plantHeats,
      restarting, heatingLeftWh: wholeMachine.heating.remainingEnergy, heatingWaterC: heatingOperatingWaterC });
    // Dividing by the number of tanks may not leave a tank a rounding short of what it asked.
    const charge = wholeMachine.ecs.remainingEnergy > 0 ? wattHours(Math.min(wholeMachine.ecs.suppliedEnergy / tanks, plan.currentControllerChargeRequest)) : plan.currentControllerChargeRequest;
    const wholeTank = tanks === 1 ? storage.finishHour(plan, wholeMachine.ecs.suppliedEnergy, wholeMachine.ecs.remainingEnergy, boilerHour?.heatOfTank)
      : storage.finishHour(plan, charge, wattHours(plan.currentControllerChargeRequest - charge), boilerHour?.heatOfTank);
    reportColdTank('The tank of a heat pump that also heats the rooms', wholeTank.belowSetpointHours);
    // The tank has asked the boiler by now. From here on, the part of one home.
    const gas = boilerHour?.finish(home === undefined ? undefined : asked.parts);
    const machine = home === undefined ? wholeMachine : home.machine(wholeMachine);
    const heatingBackup = home === undefined || wholeBackup === undefined ? wholeBackup : home.backup(wholeBackup);
    // The second heater of the rooms: electric, or the boiler, whose electricity is that of its fans and pumps.
    const second = heatingBackup ?? (gas === undefined ? undefined : { ...gas.generation.heating, consumedEnergy: gas.generation.heating.auxiliaryEnergy });
    const wholeBuffer = buffered === undefined ? undefined : buffer!.finish(buffered, wholeMachine.heating.suppliedEnergy, restarting), throughBuffer = wholeBuffer && asked.parts ? partOfBufferTank(wholeBuffer, asked.parts) : wholeBuffer;
    if (throughBuffer !== undefined) reportOwedHeat(throughBuffer.state.owedHours);
    const heatingSupplied = throughBuffer !== undefined ? throughBuffer.hour.deliveredWh : second === undefined ? machine.heating.suppliedEnergy
      : wattHours(machine.heating.suppliedEnergy + second.suppliedEnergy);
    const heatingCarry = throughBuffer !== undefined ? throughBuffer.hour.owedWh : second === undefined || restarting ? machine.heating.remainingEnergy : second.remainingEnergy;
    // ✅ Eq1056 / Tableau 113: the generation's Q_cef(1;50) is the sum over its generators.
    // 🔧 AMB-081: electricity of the heat pump counts in restart hours too, also where it is the only heater.
    const heatingElectricity = second === undefined ? machine.heating.consumedEnergy
      : wattHours(machine.heating.consumedEnergy + second.consumedEnergy);
    // The pump of the ground belongs to the machine and is booked with its two services (§8.17.3.7, Eq. 1055).
    const groundSource = groundHour?.finish(machine, input.heatingDemand.groundCooling);
    const tank = home === undefined ? wholeTank : home.tank(wholeTank), ofTank = (energy: WattHours) => home === undefined ? energy : home.ofTank(energy);
    const previousWater = recovered(tankOfHome(input.previous).recoveredForNextHour, input.previous.secondaryRecoveredForNextHour);
    const previousTanks = input.previous.buffer === undefined ? previousWater : recovered(previousWater, input.previous.buffer.recoveredForNextHour);
    const previousRecovery = input.previous.boiler === undefined ? previousTanks : recovered(previousTanks, input.previous.boiler.recoveredForNextHour);
    const pipesAndHotWater = recovered(tank.recoveredForNextHour, secondaryHour.recoveredForNextHour);
    const pipesAndTank = throughBuffer === undefined ? pipesAndHotWater : recovered(pipesAndHotWater, throughBuffer.state.recoveredForNextHour);
    const nextRecovery = gas === undefined ? pipesAndTank : recovered(pipesAndTank, gas.state.recoveredForNextHour);
    const checkpoint: ResidentialSharedHpStorageCheckpoint = Object.freeze({ endHour: input.endHour,
      tank: tank.checkpoint, ...(home === undefined ? {} : { home: home.checkpoint(tank.checkpoint) }),
      ...(beside === undefined || asked.parts === undefined ? {} : { othersCarry: { hotWaterWh: 0, // What is left of the hot water stays with the tanks (Eq. 1953).
        heatingWh: (wholeBuffer?.hour.owedWh ?? (restarting ? wholeMachine.heating : wholeBackup ?? gas?.whole.heating ?? wholeMachine.heating).remainingEnergy) * (1 - beside.zone.homes * asked.parts.heating) } }),
      secondaryRecoveredForNextHour: secondaryHour.recoveredForNextHour, ...(thenRooms && cold ? { coldOfOthers: coldLeftOver(cold, thenRooms.cooling.remainingEnergy).state } : {}),
      ...(groundSource === undefined ? {} : { ground: groundSource.state }), ...(gas === undefined ? {} : { boiler: gas.state }), ...(throughBuffer === undefined ? {} : { buffer: throughBuffer.state }) });
    return Object.freeze({ endHour: input.endHour, groupId: storage.groupId, generationId: storage.generationId,
      generatorId: storage.generatorId, assemblyId: storage.assemblyId,
      ambient, demand, secondary: secondaryHour, plan, uncorrectedEcsPoint, chargeTemperature, machine, ...(heatingBackup === undefined ? {} : { heatingBackup }), ...(gas === undefined ? {} : { boilerBackup: gas.generation }), ...(throughBuffer === undefined ? {} : { bufferTank: throughBuffer.hour }),
      ...(groundSource === undefined ? {} : { groundSource: groundSource.hour }), ...(airSource === undefined ? {} : { extractedAirSource: { extractedC: airSource.extractedC, sourceC: airSource.sourceC, outdoorShare: airSource.outdoorShare } }), tank, checkpoint, injectedPreviousRecovery: previousRecovery, recoveredForNextHour: nextRecovery,
      electricity: Object.freeze({ heating: withGroundPump(heatingElectricity, groundSource?.hour.pumpHeatingWh),
        ecs: withGroundPump(tank.integratedBackup === undefined ? machine.ecs.consumedEnergy
          : wattHours(machine.ecs.consumedEnergy + tank.integratedBackup.consumedEnergy), groundSource?.hour.pumpEcsWh), distributionAuxiliary: withCoolingPumps(input.heatingDemand.distributionAuxiliaryElectricity, groundSource?.hour) }),
      service: Object.freeze({ heatingFresh: input.heatingDemand.network.generationFreshRequest,
        heatingRequestedIncludingCarry: input.heatingDemand.requestedHeatingIncludingCarry,
        heatingSupplied, heatingCarry,
        ecsControllerChargeRequest: tank.integratedBackup === undefined ? ofTank(plan.currentControllerChargeRequest)
          : wattHours(ofTank(plan.currentControllerChargeRequest) + tank.integratedBackup.requestedEnergy),
        ecsSuppliedCharge: tank.integratedBackup === undefined ? machine.ecs.suppliedEnergy
          : wattHours(machine.ecs.suppliedEnergy + tank.integratedBackup.suppliedEnergy),
        ecsUnservedChargeDiagnostic: tank.integratedBackup === undefined ? machine.ecs.remainingEnergy
          : wattHours(machine.ecs.remainingEnergy + tank.integratedBackup.remainingEnergy),
        drawFresh: ofTank(plan.freshDrawRequest), drawRequestedIncludingCarry: ofTank(plan.drawRequestIncludingCarry),
        drawDelivered: ofTank(plan.deliveredDrawEnergy), drawCarry: ofTank(plan.unservedDrawEnergy) }),
      temperatureConvention: storage.temperatureConvention });
  };
  return Object.freeze({
    ...(typology === undefined ? {} : { heatingEmitterTypologyProvenance: typology }), systemKind: system.kind,
    ...(lengthResolution.provenance === undefined ? {} : { heatedPipeLengthProvenance: lengthResolution.provenance }),
    assemblyId: storage.assemblyId,
    tankId: storage.tankId, groupId: storage.groupId, generationId: storage.generationId,
    generatorId: storage.generatorId, storageStandingLoss: storage.standingLoss, chargeExchanger: storage.chargeExchanger,
    temperatureConvention: storage.temperatureConvention,
    ...(backup === undefined ? {} : { heatingCascade: backup.heatingCascade }), initialCheckpoint, askWater, evaluate,
    coolsWithGround: cooling !== undefined,
    /** May the ground cool the floor in this hour, and how? Undefined where the house does not declare it. */
    offerCooling: ({ hydraulic, ...hour }: Omit<Parameters<typeof offerOfGround>[2], 'pipes'> & { readonly hydraulic: SharedHpGroupHydraulicCircuit }): GroundCoolingOffer | undefined =>
      ground === undefined || cooling === undefined ? undefined : offerOfGround(ground, cooling, { ...hour, pipes: coldPipesOf(hydraulic) }) });
}
