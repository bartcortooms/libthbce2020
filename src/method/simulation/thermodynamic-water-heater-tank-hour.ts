/**
 * REQ-080 / REQ-081 / REQ-082 / AMB-063 / AMB-062 / AMB-171: one owned, outdoor-air or extracted-air
 * thermodynamic water heater (CET), explicit type0 or type1 tank, in Th-C or Th-D,
 * in the heated volume or outside it (AMB-116).
 * Same draw → secondary → thermostat → generator → finish sequence as the REQ-073
 * direct-Joule tank, with the §8.23 ECS-only generator in place of the Joule element.
 */
import { reportColdTank } from './cold-tank.js';
import { prepareIntegratedTankJouleBackup, type IntegratedTankJouleBackup } from '../core/thermal-model/indirect-tank-joule-backup.js';
import { prepareDhMiEcsDemand, type DhMiEcsDemandEmitter, type DhEcsColdWaterHour } from '../core/thermal-model/dh-ecs-demand.js';
import { calculateDhStorageSecondaryDistributionHour, type DhRecoveredWaterHeat,
  resolveEcsHeatedPipeLength, type EcsHeatedLengthContext } from '../core/thermal-model/dh-domestic-hot-water.js';
import { airAroundGenerationC, isAtPlace, prepareTankPlace, tankAmbientConvention, type RoomSeasons, type TankPlace } from '../core/thermal-model/tank-place.js';
import { prepareHotWaterLoop, type LoopedSecondaryHour, type LoopedTankSecondaryDeclaration, type TankRefilledCold } from '../core/thermal-model/hot-water-loop.js';
import { prepareThermodynamicWaterHeaterStorage, type ThermodynamicWaterHeaterStorageSystem,
  type IndirectHpStorageCheckpoint } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { prepareThermodynamicWaterHeaterGenerator, calculateThermodynamicWaterHeaterHour } from '../core/generation/ecs-only-air-heat-pump.js';
import { calculateTankElementHour, isTankElement, type TankHeater } from '../core/generation/tank-element.js';
import type { RoomMachineHour } from '../core/generation/one-machine-for-rooms-and-water.js';
import { type ExtractedAirHour } from '../core/ventilation/extracted-air.js';
import { type Celsius, type Kelvin, type WattsPerKelvin, celsius, celsiusToKelvin, watts, wattHours,
  wattsPerKelvin } from '../utils/units.js';

/**
 * AMB-063 decision D: the 2012 Eq1497 conventional UAhx(Vtot) = 6·Vtot W/K (Vtot in litres,
 * unclamped), or option B, an attributable product condenser UA that overrides it.
 */
export type ThermodynamicWaterHeaterCondenserCorrection =
  | { readonly kind: 'AMB_063_CONVENTIONAL_UAHX' }
  | { readonly kind: 'DECLARED_PRODUCT_UA'; readonly status: 'CERTIFIED' | 'JUSTIFIED';
      readonly transferCoefficient: WattsPerKelvin; readonly source: string };

/** One sort of water heater, with everything of its own. */
interface WaterHeaterEquipment {
  readonly assemblyId: string;
  readonly secondary: LoopedTankSecondaryDeclaration;
  /** A machine, or an electric element alone (AMB-345). */
  readonly generator: TankHeater;
  readonly location: TankPlace;
  readonly condenserCorrection: ThermodynamicWaterHeaterCondenserCorrection;
  /** AMB-193: equal tanks of this sort (`nb_assembl`, Table 290) for each home of the building. One if absent. */
  readonly tanksPerHome?: number;
  /** AMB-231: `tanksPerHome` is the part of this group in tanks that also serve others, so it need not add up to whole tanks. */
  readonly partOfTanks?: true;
  /** AMB-193: with `others`, the places in `emitter.outlets` that this sort serves, from zero. */
  readonly servesOutlets?: readonly number[];
}
type WithoutElement = { readonly tank: Extract<ThermodynamicWaterHeaterStorageSystem, { productionType: 0 }>; readonly backup: 'NONE' };
type WithElement = { readonly tank: Extract<ThermodynamicWaterHeaterStorageSystem, { productionType: 1 }>;
  readonly backup: IntegratedTankJouleBackup };
/** Another sort of water heater in the same group. The taps are those of the first (AMB-193). */
export type OtherWaterHeater = WaterHeaterEquipment & (WithoutElement | WithElement);
interface ThermodynamicWaterHeaterSystemBase extends WaterHeaterEquipment {
  readonly kind: 'SINGLE_HOUSE_EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER';
  /** The taps of all homes, also of those that `others` serve. */
  readonly emitter: DhMiEcsDemandEmitter;
  readonly others?: readonly OtherWaterHeater[];
}

/** REQ-095 / AMB-066: neither an existing element nor contradictory duplicate operands may be ignored. */
export type ThermodynamicWaterHeaterBaseOnlySystem = ThermodynamicWaterHeaterSystemBase & WithoutElement;
export type ThermodynamicWaterHeaterIntegratedBackupSystem = ThermodynamicWaterHeaterSystemBase & WithElement;
export type ThermodynamicWaterHeaterSystem = ThermodynamicWaterHeaterBaseOnlySystem | ThermodynamicWaterHeaterIntegratedBackupSystem;

/** Table 291 production type belongs to the tank. The assembly must not override its inputs. One sort alone: `eachWaterHeater` divides several. */
export function extraThermodynamicWaterHeaterField(system: object): string | undefined {
  const allowed: readonly (keyof ThermodynamicWaterHeaterSystem)[] = [
    'kind', 'assemblyId', 'emitter', 'secondary', 'tank', 'generator', 'location', 'backup', 'condenserCorrection'
  ];
  return Object.keys(system).find(key => !allowed.some(field => field === key));
}

/** Canonical declared backup operands; fixed ordering also accepts an equivalent JSON key order. */
function backupOperands(value: IntegratedTankJouleBackup): string {
  return JSON.stringify([value.kind, value.generatorId, value.nominalPowerW, value.identicalGenerators,
    value.zone, value.sensorZone, value.relativeHeight, value.programming, value.hysteresis.status,
    value.hysteresis.status === 'ENTERED' ? value.hysteresis.kelvin : null,
    value.heatedFraction.status, value.heatedFraction.status === 'ENTERED' ? value.heatedFraction.fraction : null,
    value.source, value.basis]);
}

export interface ThermodynamicWaterHeaterHourInput {
  readonly endHour: number;
  readonly previous: IndirectHpStorageCheckpoint;
  readonly coldWaterBasis: 'SITE_CORRECTED';
  readonly coldWater: DhEcsColdWaterHour;
  readonly meanAirTemperature: Kelvin;
  /** ✅ Eq1405 θamont(h) = θext(h) of the running mode's weather. */
  readonly outdoorAirC: Celsius;
  /** AMB-171: the air behind the fan of the extraction, for a machine that takes that air. */
  readonly extractedAir?: ExtractedAirHour;
  /** AMB-300: the machine of the rooms, when it heats this tank too. */
  readonly roomMachine?: RoomMachineHour;
  /** The seasons of the rooms. A machine that also heats the rooms needs them for the air around its tank. */
  readonly seasons?: RoomSeasons;
}

/** ✅ Eq1948 ECS-only setpoint. */
export const THERMODYNAMIC_WATER_HEATER_SETPOINT_C = 55;
/** ✅ §8.17.3.5.8 indoor zero-service temperature in Th-C (REQ-076), extended to Th-D by AMB-062. */
export const THERMODYNAMIC_WATER_HEATER_AMBIENT_C = 23;
/** 🔧 Our own hypothesis, for a comparison only: a 20 °C tank ambient for Eq1770, that of the heating season on p. 670.
 * The 20 °C in §9.22.3.2.2 applies to IdCET testing only. */
const HYPOTHESIS_AMBIENT_C = 20;
/** Our own rules for a water heater, each for a comparison only. */
export interface WaterHeaterHypotheses { readonly room20C?: boolean; readonly refilledCold?: boolean }
/** 🔧 AMB-063: 2012 Eq1497 slope, 1200 W/K at 200 L through 12000 W/K at 2000 L (intercept 0). */
export const AMB063_UAHX_W_PER_K_PER_LITRE = 6;
const FIRST_WATER_C = 50; // ✅ §9.9.3.2.1 first predecessor.

function finite(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new Error(`Thermodynamic water heater ${name} must be finite.`);
  return value;
}

/** AMB-063: resolve the condenser UA once; the result records which branch was used. */
export function resolveThermodynamicWaterHeaterCondenser(system: Pick<ThermodynamicWaterHeaterSystem,
  'condenserCorrection' | 'tank'>) {
  const correction = system.condenserCorrection;
  if (correction?.kind === 'AMB_063_CONVENTIONAL_UAHX') {
    const litres = finite(system.tank.volume, 'tank litres');
    if (litres <= 0) throw new Error('Thermodynamic water heater AMB-063 UAhx requires a positive tank volume.');
    return Object.freeze({ kind: correction.kind, transferCoefficient: wattsPerKelvin(AMB063_UAHX_W_PER_K_PER_LITRE * litres),
      source: 'AMB-063 option D: Th-BCE 2012 Eqs1496–1497 UAhx = 6·Vtot W/K (Vtot in litres, unclamped)' as const });
  }
  if (correction?.kind === 'DECLARED_PRODUCT_UA') {
    if ((correction.status !== 'CERTIFIED' && correction.status !== 'JUSTIFIED') ||
        typeof correction.source !== 'string' || !correction.source.trim() ||
        !Number.isFinite(correction.transferCoefficient) || correction.transferCoefficient <= 0) {
      throw new Error('Thermodynamic water heater declared condenser UA requires CERTIFIED/JUSTIFIED status, a named source and a positive W/K value.');
    }
    // 🔧 §§9.11–9.14 print no status rule for an exchanger/condenser UA, so a JUSTIFIED value is used as
    // attributed, without the ×1,1 of Eq1767-style penalties; this is optimistic versus a penalised UA.
    return Object.freeze({ kind: correction.kind, status: correction.status,
      transferCoefficient: wattsPerKelvin(correction.transferCoefficient), source: correction.source });
  }
  throw new Error('Thermodynamic water heater requires an explicit condenserCorrection: AMB_063_CONVENTIONAL_UAHX or an attributable DECLARED_PRODUCT_UA; a zero correction is not admitted (AMB-063 option A rejected).');
}

/** The conditions under which the main heater of a tank runs. Eq. 1814 is for a tank without a backup inside (AMB-312). */
export const tankControllerConvention = (productionType: 0 | 1) => productionType === 0 ? 'AMB-062:PROGRAMMING_AND_EQ1813_AND_EQ1814' as const
  : 'AMB-312:PROGRAMMING_AND_EQ1813' as const;

const isOnRoomMachine = ({ generator }: Pick<OtherWaterHeater, 'generator'>): boolean => 'idleRatio' in generator && generator.idleRatio.status === 'THAT_OF_THE_ROOM_MACHINE';
/** What a report says about the air around the tank. */
export const waterHeaterAmbientConvention = (heater: Pick<OtherWaterHeater, 'generator' | 'location'>, mode: 'TH_C' | 'TH_D', room20C: boolean) => tankAmbientConvention(heater.location,
  isOnRoomMachine(heater) ? 'AMB-300:SEASONS_OF_THE_ROOMS' : room20C ? 'OWN_HYPOTHESIS:ECS_ONLY_INDOOR_20C' : mode === 'TH_C' ? 'REQ-076:TH_C_ECS_ONLY_INDOOR_23C' : 'AMB-062:TH_D_ECS_ONLY_INDOOR_23C');

/** One tank with its machine. The demand and the pipes are those of `part`, and each of its equal tanks gets the same share (Eq. 1952). */
export function prepareThermodynamicWaterHeaterHour(
  system: ThermodynamicWaterHeaterSystem, mode: 'TH_C' | 'TH_D',
  context?: EcsHeatedLengthContext, { room20C = false, refilledCold: cold = false }: WaterHeaterHypotheses = {},
  { tanksPerHome = 1, servesOutlets }: Pick<WaterHeaterEquipment, 'tanksPerHome' | 'servesOutlets'> = {},
) {
  if (mode !== 'TH_C' && mode !== 'TH_D') {
    throw new Error('Thermodynamic water heater requires TH_C or TH_D mode.');
  }
  const refilledCold: TankRefilledCold | undefined = cold ? 'OWN_HYPOTHESIS:TANK_REFILLED_COLD' : undefined;
  if (!system || system.kind !== 'SINGLE_HOUSE_EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER') {
    throw new Error('Thermodynamic water heater requires one explicit separate CET assembly.');
  }
  if (system.tank?.productionType === 0) {
    if (system.backup !== 'NONE' || system.tank.backup !== 'NONE')
      throw new Error('REQ-095 / AMB-066: type0 CET must attest backup NONE on both assembly and tank.');
  } else if (system.tank?.productionType === 1) {
    if (system.backup === 'NONE') throw new Error('REQ-095 / AMB-066: type1 CET requires its complete installed backup on both assembly and tank.');
    if (!system.generator || typeof system.generator.generatorId !== 'string')
      throw new Error('REQ-095: type1 CET requires its explicitly identified base generator.');
    const assemblyBackup = prepareIntegratedTankJouleBackup(system.backup, system.generator.generatorId);
    const tankBackup = prepareIntegratedTankJouleBackup(system.tank.backup, system.generator.generatorId);
    if (backupOperands(assemblyBackup) !== backupOperands(tankBackup))
      throw new Error('REQ-095: assembly and tank integrated-Joule backup declarations must match.');
  } else throw new Error('REQ-095 / AMB-066: CET requires an explicit type0 or type1 storage declaration.');
  const extra = extraThermodynamicWaterHeaterField(system);
  if (extra !== undefined) throw new Error(`CET assembly.${extra} is not declarable.`);
  if (typeof system.assemblyId !== 'string' || !system.assemblyId.trim()) {
    throw new Error('Thermodynamic water heater requires assemblyId.');
  }
  const generator = isTankElement(system.generator) ? system.generator : prepareThermodynamicWaterHeaterGenerator(system.generator);
  const tank = prepareThermodynamicWaterHeaterStorage(system.tank);
  // AMB-300: one machine is one generation, so the air around it follows the seasons of the rooms (p. 670).
  const ofRoomMachine = isOnRoomMachine(system);
  const emitter = prepareDhMiEcsDemand(system.emitter, servesOutlets);
  // For a tank with only an element our hypothesis holds in the heated volume alone.
  const cool = room20C && (system.location === 'HEATED_VOLUME' || !isTankElement(system.generator));
  const place = prepareTankPlace(system.location, { ...system.secondary, primaryNetwork: 'NONE' }, cool ? HYPOTHESIS_AMBIENT_C : THERMODYNAMIC_WATER_HEATER_AMBIENT_C);
  if (!isAtPlace(tank.position, system.location)) throw new Error('Thermodynamic water heater location and tank position must name the same place.');
  const lengthResolution = resolveEcsHeatedPipeLength(place.insidePipes, context, system.emitter);
  const secondary = Object.freeze(lengthResolution.secondary);
  if (tank.assemblyId !== system.assemblyId || tank.generatorId !== generator.generatorId ||
      tank.generationId !== generator.generationId || tank.groupId !== generator.groupId ||
      !secondary || secondary.kind !== 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS' ||
      secondary.storageAssemblyId !== system.assemblyId || secondary.networkId !== emitter.secondaryNetworkId ||
      secondary.groupId !== tank.groupId || emitter.groupId !== tank.groupId ||
      emitter.generationId !== tank.generationId) {
    throw new Error('Thermodynamic water heater emitter, secondary, tank and generator need matching owned installation.');
  }
  if (!Number.isFinite(secondary.distributionTemperature) ||
      secondary.distributionTemperature > THERMODYNAMIC_WATER_HEATER_SETPOINT_C) {
    throw new Error('Thermodynamic water heater secondary departure cannot exceed its fixed 55°C ECS setpoint.');
  }
  if (system.tank.maximumTemperature < celsiusToKelvin(celsius(FIRST_WATER_C))) {
    throw new Error('Thermodynamic water heater product maximum cannot be below the prescribed 50°C initial water.');
  }
  const loop = prepareHotWaterLoop(system.secondary.primaryNetwork, secondary.distributionTemperature, refilledCold);
  const condenser = resolveThermodynamicWaterHeaterCondenser(system);
  const setpoint = celsiusToKelvin(celsius(THERMODYNAMIC_WATER_HEATER_SETPOINT_C));
  const owner = Object.freeze({ assemblyId: tank.assemblyId, tankId: tank.tankId, groupId: tank.groupId,
    generationId: tank.generationId, generatorId: tank.generatorId });

  /** AMB-062 named start tuple, as for the direct-Joule tank. */
  // A declaration for Cep holds the state before the first hour, and our hypothesis leaves it as it is. It changes no hour: see `startAmbient`.
  const alone = celsiusToKelvin(celsius(THERMODYNAMIC_WATER_HEATER_AMBIENT_C));
  // AMB-300: the year begins in the heating season of the machine of the rooms.
  const startAmbient = ofRoomMachine ? celsiusToKelvin(celsius(airAroundGenerationC({ heating: true, cooling: false }))) : mode === 'TH_C' ? alone : place.startAmbient;
  const initialCheckpoint = (): IndirectHpStorageCheckpoint => tank.initialCheckpoint(startAmbient);
  /** What a declaration for Cep that was written before version 0.24.0 holds for a tank on the machine of the rooms. It is still taken. */
  const formerStart = ofRoomMachine && mode === 'TH_C' ? tank.initialCheckpoint(alone) : undefined;

  const evaluate = (input: ThermodynamicWaterHeaterHourInput) => {
    if (!input || input.coldWaterBasis !== 'SITE_CORRECTED' || input.coldWater?.endHour !== input.endHour) {
      throw new Error('Thermodynamic water heater requires an actual site-corrected water hour.');
    }
    const previous = input.previous;
    const demand = emitter.evaluate({ groupId: tank.groupId, emitterId: emitter.emitterId,
      endHour: input.endHour, coldWaterBasis: input.coldWaterBasis, coldWater: input.coldWater });
    const drawOccurred = demand.energyDemand > 0;
    if (typeof previous?.previousDrawOccurred !== 'boolean') {
      throw new Error('Thermodynamic water heater requires the previous draw occurrence in its checkpoint.');
    }
    if (ofRoomMachine && input.seasons === undefined) throw new Error('A tank on the machine of the rooms needs the seasons of the rooms.');
    const ambient = place.ambient(input.outdoorAirC, ofRoomMachine ? input.seasons : undefined);
    const pipes = place.withOutsidePipe(calculateDhStorageSecondaryDistributionHour(secondary, {
      hour: input.endHour, groupId: tank.groupId, meanAirTemperature: input.meanAirTemperature,
      drawOccurred, previousDraw: { endHour: previous.endHour, occurred: previous.previousDrawOccurred },
    }), input.meanAirTemperature, input.outdoorAirC);
    const looped = loop?.withLoop(pipes, demand.energyDemand, input.coldWater.temperature, input.outdoorAirC);
    const secondaryHour: LoopedSecondaryHour = looped === undefined ? pipes : looped.secondary;
    const freshDraw = finite((demand.energyDemand + secondaryHour.pipeLoss) / tanksPerHome, 'fresh draw including secondary'); // Eq. 1952
    const plan = tank.planHour({ ...owner, endHour: input.endHour, previous, ambient,
      enteringWater: celsiusToKelvin(celsius(looped === undefined ? input.coldWater.temperature : looped.enteringC)),
      downstreamTarget: celsiusToKelvin(celsius(secondary.distributionTemperature)),
      drawOccurred, freshDrawRequest: wattHours(freshDraw) });
    // REQ-081 (🔧 reading of §9.14 « autorisé à fonctionner »): the base is called in every
    // programmed hour (f_p = 1) of its ALL_YEAR operation, even without activation.
    const called = plan.controller.programmingEligible;
    const request = { generatorId: generator.generatorId, generationId: generator.generationId, groupId: generator.groupId, service: 'ECS',
      storageAssemblyId: system.assemblyId, endHour: input.endHour, outdoorAirC: input.outdoorAirC,
      exchangerViewC: plan.exchangerViewC, requestedEnergy: plan.currentControllerChargeRequest, called, condenserTransferCoefficient: condenser.transferCoefficient } as const;
    const machine = generator.kind === 'DIRECT_JOULE' ? calculateTankElementHour(generator, request) : calculateThermodynamicWaterHeaterHour(generator, { ...request,
      ...(input.extractedAir === undefined ? {} : { extractedAir: input.extractedAir }), ...(input.roomMachine === undefined ? {} : { roomMachine: input.roomMachine }) });
    const tankHour = tank.finishHour(plan, machine.suppliedEnergy, machine.remainingEnergy);
    reportColdTank('The tank of a heat pump water heater', tankHour.belowSetpointHours);
    const recoveredForNextHour: DhRecoveredWaterHeat = Object.freeze({
      convective: watts(finite(tankHour.recoveredForNextHour.convective + secondaryHour.recoveredForNextHour.convective, 'convective recovery')),
      radiative: watts(finite(tankHour.recoveredForNextHour.radiative + secondaryHour.recoveredForNextHour.radiative, 'radiative recovery')) });
    return Object.freeze({ ...owner, endHour: input.endHour, ambient, demand, secondary: secondaryHour,
      plan, controller: Object.freeze({ ...plan.controller, called, chargeRequest: plan.currentControllerChargeRequest }),
      machine, tank: tankHour, checkpoint: tankHour.checkpoint, recoveredForNextHour,
      reportAlert: tankHour.reportAlert, setpointReached: tankHour.checkpoint.temperatures[3] >= setpoint,
      service: Object.freeze({ drawFresh: wattHours(freshDraw), drawRequestedIncludingCarry: plan.drawRequestIncludingCarry,
        drawDelivered: plan.deliveredDrawEnergy, drawCarry: plan.unservedDrawEnergy,
        ecsControllerChargeRequest: tankHour.integratedBackup === undefined ? plan.currentControllerChargeRequest
          : wattHours(plan.currentControllerChargeRequest + tankHour.integratedBackup.requestedEnergy),
        ecsSuppliedCharge: tankHour.integratedBackup === undefined ? machine.suppliedEnergy
          : wattHours(machine.suppliedEnergy + tankHour.integratedBackup.suppliedEnergy),
        ecsUnservedChargeDiagnostic: tankHour.integratedBackup === undefined ? machine.remainingEnergy
          : wattHours(machine.remainingEnergy + tankHour.integratedBackup.remainingEnergy) }) });
  };
  return Object.freeze({ ...owner,
    ...(lengthResolution.provenance === undefined ? {} : { heatedPipeLengthProvenance: lengthResolution.provenance }),
    preparedSecondary: secondary, loopRecovery: loop?.recovered, volume: tank.volume,
    emitterId: emitter.emitterId, secondaryNetworkId: secondary.networkId,
    standingLoss: tank.standingLoss, condenser, initialCheckpoint, formerStart, evaluate,
    ambientConvention: waterHeaterAmbientConvention(system, mode, room20C),
    controllerConvention: tankControllerConvention(system.tank.productionType),
    idleConvention: 'REQ-081:PROGRAMMED_HOURS_BOOK_WAUX0_TO_ECS' as const,
    condenserConvention: condenser.kind === 'AMB_063_CONVENTIONAL_UAHX'
      ? 'AMB-063:THETA_B_MOY_ECH_PLUS_CAPPED_REQUEST_OVER_6_VTOT' as const
      : 'AMB-063:OPTION_B_DECLARED_PRODUCT_CONDENSER_UA' as const });
}
