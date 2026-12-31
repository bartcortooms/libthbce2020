/** REQ-073 / AMB-062: one owned, ECS-only direct-Joule tank assembly, in the heated volume or outside it (AMB-116). */
import type { WeatherData } from '../core/climate/types.js';
import { coldAlert, reportColdTank } from './cold-tank.js';
import { prepareSolarTankHour, type SolarTankSystem } from './solar-tank-hour.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import { calculateDirectJouleHour, type DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { prepareDhMiEcsDemand, prepareOfficeEcsDemand, type DhMiEcsDemandEmitter, type OfficeEcsEmitter, type DhEcsColdWaterHour } from '../core/thermal-model/dh-ecs-demand.js';
import { calculateDhStorageSecondaryDistributionHour, type DhRecoveredWaterHeat,
  resolveEcsHeatedPipeLength, type EcsHeatedLengthContext } from '../core/thermal-model/dh-domestic-hot-water.js';
import { pipeOutsideIssue, withPipeOutside, type HotWaterPipeOutside } from '../core/thermal-model/hot-water-pipe-outside.js';
import { prepareTankPlace, tankAmbientConvention, type TankPlace, type TankSecondaryDeclaration } from '../core/thermal-model/tank-place.js';
import { withoutRounding } from '../core/thermal-model/tank-checks.js';
import { prepareDhDirectJouleStorage, type DhDirectJouleStorageSystem, type DhStorageCheckpoint,
  type DhStorageTemperatures } from '../core/thermal-model/dh-joule-storage.js';
import { type Celsius, type Kelvin, type WattHours, type Watts, celsius, celsiusToKelvin, kelvin, kelvinToCelsius, watts, wattHours } from '../utils/units.js';

/** A tank for hot water that an electric element heats alone, or with the sun. */
export type DhDirectJouleTankSystem = ElectricTankSystem | SolarTankSystem;
/** The electric tank of an office, or one of several that are the same. Its pipes have a length in metres. */
export type OfficeElectricTankSystem = Omit<ElectricTankSystem, 'emitter' | 'secondary'> & {
  readonly emitter: OfficeEcsEmitter;
  readonly secondary: Omit<TankSecondaryDeclaration, 'drawSchedule'> & { readonly drawSchedule: 'OFFICE_CONVENTIONAL_DEMAND' };
  /** Pipes to the taps that run outside the heated volume, with the number of cold plugs of the use (Eq. 1733). Also for a tank in the rooms. */
  readonly pipesOutside?: HotWaterPipeOutside & { readonly coldPlugsPerHour: number };
};
export interface ElectricTankSystem {
  readonly kind: 'SINGLE_HOUSE_ECS_ONLY_DIRECT_JOULE_TANK';
  readonly assemblyId: string;
  readonly emitter: DhMiEcsDemandEmitter;
  readonly secondary: TankSecondaryDeclaration;
  readonly tank: DhDirectJouleStorageSystem;
  readonly generator: DirectJouleGenerator;
  readonly location: TankPlace;
  readonly backup: 'NONE';
  readonly controller: {
    readonly sensorZone: 1 | 2 | 3 | 4;
    readonly programming: 'PERMANENT' | 'NIGHT_ONLY' | 'DAY_ONLY';
    readonly hysteresis: { readonly status: 'SOURCE_DEFAULT_2K' } |
      { readonly status: 'DECLARED'; readonly kelvin: number };
  };
}

export interface DhDirectJouleTankCheckpoint {
  readonly assemblyId: string;
  readonly groupId: string;
  readonly generationId: string;
  readonly endHour: number;
  readonly tank: DhStorageCheckpoint;
  readonly olderSensorTemperature: Kelvin;
  readonly previousSensorLoss: Watts;
  readonly unservedDrawCarry: WattHours;
  readonly previousDrawOccurred: boolean;
  readonly reportEventCount: number;
  readonly belowSetpointHours: number;
  /** Once more than 168 hours in a row below the set temperature (AMB-290). */
  readonly setpointAlert?: true;
  readonly tankRecoveredForNextHour: DhRecoveredWaterHeat;
  readonly origin: 'AMB-062:CONVENTIONAL_START' | 'CALCULATED_SUCCESSOR';
}

export interface DhDirectJouleTankHourInput {
  readonly endHour: number;
  readonly previous: DhDirectJouleTankCheckpoint;
  readonly coldWaterBasis: 'SITE_CORRECTED';
  readonly coldWater: DhEcsColdWaterHour;
  readonly meanAirTemperature: Kelvin;
  /** Needed only for a tank outside the heated volume. */
  readonly outdoorAirC?: Celsius;
  /** Wh that all groups on a common tank draw in this hour, with the losses of their pipes: `drawOf` of each, added up (AMB-492). Omit for a tank of one group. */
  readonly drawOfAllWh?: number;
  /** Only solar collectors need the weather. */
  readonly climate?: WeatherData;
}

/** ✅ Eq1948 ECS-only setpoint; 🔧 AMB-062 zero-service indoor branch of §8.17.3.5.8. */
export const DIRECT_JOULE_ECS_SETPOINT_C = 55;
export const DIRECT_JOULE_ECS_AMBIENT_C = 23;
/** OUR HYPOTHESIS, TANK_ROOM_20C: the air around a tank in the heated volume at the 20 °C of a home. No study has such a tank elsewhere that could tell. */
export const TANK_ROOM_HYPOTHESIS_C = 20;
/** The air around a tank in the heated volume whose heater makes hot water only. */
export const directJouleAmbientConvention = (location: TankPlace, mode: 'TH_C' | 'TH_D', room20C: boolean) => tankAmbientConvention(location,
  room20C ? 'OWN_HYPOTHESIS:ECS_ONLY_INDOOR_20C' : mode === 'TH_C' ? 'REQ-076:TH_C_ECS_ONLY_INDOOR_23C' : 'AMB-062:TH_D_ECS_ONLY_INDOOR_23C');
const FIRST_WATER_C = 50; // ✅ §9.9.3.2.1 first predecessor.
const ZONES = 4;
const WATER_CAPACITY_WH_PER_LITRE_K = 1.163; // ✅ Table281.

function finite(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new Error(`Direct Joule tank ${name} must be finite.`);
  return value;
}
function nonnegative(value: number, name: string): number {
  if (finite(value, name) < 0) throw new Error(`Direct Joule tank ${name} must be nonnegative.`);
  return value;
}
/**
 * ✅ Table281/Eq1814/Eq1815: ρw·cw·V_z is finite and > 0 for an admitted positive zone volume, and Eq1815's
 * ρw·cw·V_z·Σ(θc−θbz) is nonzero whenever the deficit sum is. 🔧 AMB-062: the first sensor loss
 * and recovery are engineering predecessors derived from a finite W/K coefficient.
 * Reject overflow in all three calculations. Also reject a zero capacity or
 * an Eq1815 term rounded to zero from a nonzero deficit. The AMB-062
 * predecessors require only finiteness because storage loss can be zero.
 */
function derived(value: number, name: string, operands: Readonly<Record<string, number>>,
  required: 'POSITIVE' | 'FINITE' | 'NONZERO_FROM_NONZERO'): number {
  const zeroed = required === 'POSITIVE' ? value <= 0
    : required === 'NONZERO_FROM_NONZERO' && value === 0 && Object.values(operands).every(operand => operand !== 0);
  if (!Number.isFinite(value) || zeroed) {
    const from = Object.entries(operands).map(([key, operand]) => `${key}=${operand}`).join(', ');
    const domain = required === 'POSITIVE' ? 'positive finite' : required === 'FINITE' ? 'finite' : 'nonzero finite';
    throw new Error(`Direct Joule tank derived ${name} = ${value} from ${from} is an unrepresentable binary64 ` +
      `intermediate (required ${domain}); overflow/underflow is refused, not used.`);
  }
  return value;
}
function identity(value: string, name: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Direct Joule tank requires ${name}.`);
  return value;
}
function recovery(tank: number, secondary: DhRecoveredWaterHeat): DhRecoveredWaterHeat {
  return Object.freeze({ convective: watts(finite(tank + secondary.convective, 'convective recovery')),
    radiative: watts(finite(tank + secondary.radiative, 'radiative recovery')) });
}

export function prepareDirectJouleTankHour(system: DhDirectJouleTankSystem, mode: 'TH_C' | 'TH_D', context?: EcsHeatedLengthContext, room20C = false) {
  return system?.kind === 'SINGLE_HOUSE_SOLAR_TANK' ? prepareSolarTankHour(system, mode, context) : prepareElectricTankHour(system, mode, context, room20C);
}

export function prepareElectricTankHour(system: ElectricTankSystem | OfficeElectricTankSystem, mode: 'TH_C' | 'TH_D', context?: EcsHeatedLengthContext, room20C = false) {
  if (!system || system.kind !== 'SINGLE_HOUSE_ECS_ONLY_DIRECT_JOULE_TANK' ||
      system.backup !== 'NONE') {
    throw new Error('Direct Joule tank requires one separate ECS-only base generator without backup.');
  }
  const assemblyId = identity(system.assemblyId, 'assemblyId');
  const tank = prepareDhDirectJouleStorage(system.tank);
  const emitter = system.emitter?.kind === 'OFFICE_ECS_EMITTER' ? prepareOfficeEcsDemand(system.emitter) : prepareDhMiEcsDemand(system.emitter);
  if ((system.emitter.kind === 'OFFICE_ECS_EMITTER') !== (system.secondary?.drawSchedule === 'OFFICE_CONVENTIONAL_DEMAND')) throw new Error('Direct Joule tank requires taps and pipes with the timetable of one use.');
  const place = prepareTankPlace(system.location, system.secondary, room20C && system.location === 'HEATED_VOLUME' ? TANK_ROOM_HYPOTHESIS_C : DIRECT_JOULE_ECS_AMBIENT_C);
  // Our hypothesis holds from the first hour on. A home declares the state before it, at 23 °C, and offices start in the same way.
  const { startAmbient } = prepareTankPlace(system.location, system.secondary, DIRECT_JOULE_ECS_AMBIENT_C);
  const lengthResolution = resolveEcsHeatedPipeLength(place.insidePipes, context, system.emitter.kind === 'OFFICE_ECS_EMITTER' ? undefined : system.emitter);
  const secondary = Object.freeze(lengthResolution.secondary);
  const generator = system.generator;
  if (!secondary || secondary.kind !== 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS' ||
      secondary.storageAssemblyId !== assemblyId || secondary.networkId !== emitter.secondaryNetworkId ||
      secondary.groupId !== tank.groupId || emitter.groupId !== tank.groupId ||
      emitter.generationId !== tank.generationId ||
      !generator || generator.kind !== 'DIRECT_JOULE' || generator.service !== 'ECS' ||
      generator.groupId !== tank.groupId || generator.generationId !== tank.generationId ||
      !generator.generatorId?.trim()) {
    throw new Error('Direct Joule tank emitter, secondary, tank and ECS-only generator need matching owned installation.');
  }
  if (!Number.isFinite(secondary.distributionTemperature) ||
      secondary.distributionTemperature > DIRECT_JOULE_ECS_SETPOINT_C) {
    throw new Error('Direct Joule tank secondary departure cannot exceed its fixed55°C ECS setpoint.');
  }
  if (system.tank.maximumTemperature < celsiusToKelvin(celsius(FIRST_WATER_C))) {
    throw new Error('Direct Joule tank product maximum cannot be below prescribed50°C initial water.');
  }
  const sensor = system.controller?.sensorZone;
  if (!Number.isInteger(sensor) || sensor! < 1 || sensor! > ZONES) {
    throw new Error('Direct Joule tank requires actual thermostat sensor zone1..4.');
  }
  const programming = system.controller.programming;
  if (programming !== 'PERMANENT' && programming !== 'NIGHT_ONLY' && programming !== 'DAY_ONLY') {
    throw new Error('Direct Joule tank requires explicit source programming.');
  }
  const hyst = system.controller.hysteresis;
  if (!hyst || (hyst.status !== 'SOURCE_DEFAULT_2K' && hyst.status !== 'DECLARED')) {
    throw new Error('Direct Joule tank requires explicit hysteresis status.');
  }
  const hysteresisK = hyst.status === 'SOURCE_DEFAULT_2K' ? 2 : finite(hyst.kelvin, 'declared hysteresis');
  if (hysteresisK < 0 || hysteresisK > 20) throw new Error('Direct Joule tank hysteresis must be within Table284 0..20K.');
  const pipesOutside = 'pipesOutside' in system ? system.pipesOutside : undefined, wrongPipes = pipesOutside && pipeOutsideIssue({ length: pipesOutside.length, bufferThermalCoefficient: pipesOutside.bufferThermalCoefficient });
  if (wrongPipes) throw new Error(`Hot water pipes outside${wrongPipes.at}: ${wrongPipes.message}`);
  const recoveredShare = place.heatsRooms ? .3 : 0; // Eq. 1961: Idpos_gen.
  const setpoint = celsiusToKelvin(celsius(DIRECT_JOULE_ECS_SETPOINT_C));
  const initialWater = celsiusToKelvin(celsius(FIRST_WATER_C));
  // Eq1814 divides by this capacity: IEEE overflow/underflow of that quotient saturates monotonically and
  // cannot change the strict comparison for admitted finite temperatures, so only the divisor is guarded.
  const zoneCapacity = derived(WATER_CAPACITY_WH_PER_LITRE_K * tank.zoneVolume,
    'Table281 zone heat capacity ρw·cw·V_z (Wh/K)',
    { waterCapacityWhPerLitreK: WATER_CAPACITY_WH_PER_LITRE_K, zoneVolumeLitres: tank.zoneVolume }, 'POSITIVE');
  const owner = Object.freeze({ assemblyId, groupId: tank.groupId, generationId: tank.generationId });

  const initialCheckpoint = (): DhDirectJouleTankCheckpoint => {
    const temperatures: DhStorageTemperatures = Object.freeze([initialWater, initialWater, initialWater, initialWater]);
    const startOperands = { effectiveLossCoefficientWPerK: tank.effectiveLossCoefficient,
      initialWaterMinusAmbientK: initialWater - startAmbient };
    const priorSensorLoss = derived(tank.effectiveLossCoefficient / ZONES * (initialWater - startAmbient),
      'AMB-062 first previous sensor loss (W)', { ...startOperands, zones: ZONES }, 'FINITE');
    // AMB-316: the tank was already at 50 °C in the hour before the year.
    const firstRecovery = derived(recoveredShare * tank.effectiveLossCoefficient * (initialWater - startAmbient),
      'AMB-062 first tank recovery (W)', { ...startOperands, recoveredShare }, 'FINITE');
    return Object.freeze({ ...owner, endHour: 0,
      tank: Object.freeze({ tankId: tank.tankId, groupId: tank.groupId, generationId: tank.generationId,
        endHour: 0, temperatures }),
      olderSensorTemperature: initialWater, previousSensorLoss: watts(priorSensorLoss),
      unservedDrawCarry: wattHours(0), previousDrawOccurred: false, reportEventCount: 0,
      belowSetpointHours: 0, tankRecoveredForNextHour: Object.freeze({ convective: watts(firstRecovery),
        radiative: watts(firstRecovery) }), origin: 'AMB-062:CONVENTIONAL_START' as const });
  };

  /** What the taps and pipes of the group take in an hour, without what was left over from before. */
  const drawOf = (input: Omit<DhDirectJouleTankHourInput, 'drawOfAllWh' | 'climate'>) => {
    const { endHour, previous, coldWaterBasis, coldWater, meanAirTemperature, outdoorAirC } = input;
    const demand = emitter.evaluate({ groupId: tank.groupId, emitterId: emitter.emitterId, endHour, coldWaterBasis, coldWater }), drawOccurred = demand.energyDemand > 0;
    const inside = place.withOutsidePipe(calculateDhStorageSecondaryDistributionHour(secondary, {
      hour: endHour, groupId: tank.groupId, meanAirTemperature,
      drawOccurred, previousDraw: { endHour: previous.endHour, occurred: previous.previousDrawOccurred },
    }), meanAirTemperature, outdoorAirC);
    const { bufferThermalCoefficient: b = 0 } = pipesOutside ?? {}, roomsC = kelvinToCelsius(meanAirTemperature);
    if (pipesOutside && (typeof outdoorAirC !== 'number' || !Number.isFinite(outdoorAirC))) throw new Error('Hot water pipes outside the heated volume require the outdoor temperature of the hour.');
    const pipes = pipesOutside ? withPipeOutside(inside, secondary, pipesOutside.length, b * outdoorAirC! + (1 - b) * roomsC, pipesOutside.coldPlugsPerHour) : inside;
    return { demand, drawOccurred, secondaryHour: pipes, freshDraw: finite(demand.energyDemand + pipes.pipeLoss, 'fresh draw including secondary') };
  };

  const evaluate = (input: DhDirectJouleTankHourInput) => {
    const previous = input?.previous;
    if (!previous || previous.assemblyId !== assemblyId || previous.groupId !== tank.groupId ||
        previous.generationId !== tank.generationId || previous.tank?.tankId !== tank.tankId ||
        !Number.isSafeInteger(input.endHour) || input.endHour < 1 || previous.endHour !== input.endHour - 1 ||
        previous.tank.endHour !== previous.endHour || input.coldWaterBasis !== 'SITE_CORRECTED' ||
        input.coldWater?.endHour !== input.endHour) {
      throw new Error('Direct Joule tank requires one contiguous owned tank and actual site-corrected water hour.');
    }
    nonnegative(previous.unservedDrawCarry, 'previous draw carry');
    finite(previous.olderSensorTemperature, 'older thermostat sensor');
    finite(previous.previousSensorLoss, 'previous sensor loss');
    if (typeof previous.previousDrawOccurred !== 'boolean' ||
        !Number.isSafeInteger(previous.reportEventCount) || previous.reportEventCount < 0 ||
        !Number.isSafeInteger(previous.belowSetpointHours) || previous.belowSetpointHours < 0 ||
        !Number.isFinite(previous.tankRecoveredForNextHour?.convective) ||
        !Number.isFinite(previous.tankRecoveredForNextHour.radiative)) {
      throw new Error('Direct Joule tank requires complete prior controller and recovery state.');
    }
    const { demand, drawOccurred, secondaryHour, freshDraw: ownDraw } = drawOf(input);
    const ambient = place.ambient(input.outdoorAirC);
    const freshDraw = input.drawOfAllWh === undefined ? ownDraw : nonnegative(input.drawOfAllWh, 'draw of all groups');
    const requestedDraw = nonnegative(finite(freshDraw + previous.unservedDrawCarry, 'draw request including carry'),
      'draw request including carry');
    const plan = tank.planHour({ tankId: tank.tankId, groupId: tank.groupId, generationId: tank.generationId,
      endHour: input.endHour, previous: previous.tank, generationAmbient: ambient,
      enteringWater: celsiusToKelvin(celsius(input.coldWater.temperature)),
      downstreamTarget: celsiusToKelvin(celsius(secondary.distributionTemperature)),
      requestedDrawEnergyIncludingCarry: wattHours(requestedDraw) });
    const priorSensor = previous.tank.temperatures[sensor! - 1];
    const legalHour = scenarioTime(input.endHour - 1).hourOfDay;
    const fp = programming === 'PERMANENT' ||
      (programming === 'NIGHT_ONLY' && (legalHour > 23 || legalHour < 5)) ||
      (programming === 'DAY_ONLY' && legalHour > 10 && legalHour < 17);
    const eq1813 = plan.hotWaterDraw > 0 || priorSensor < setpoint - hysteresisK ||
      (setpoint - hysteresisK <= priorSensor && priorSensor < setpoint && previous.olderSensorTemperature < priorSensor);
    const eq1814 = priorSensor < setpoint + previous.previousSensorLoss / zoneCapacity;
    const active = fp && eq1813 && eq1814; // AMB-062: base-only AND is adopted engineering, not printed connector.
    let chargeRequest = 0;
    if (active) {
      const deficitSumK = plan.postDrawTemperatures.reduce((sum, temperature) => sum + setpoint - temperature, 0);
      const storedDeficit = derived(zoneCapacity * deficitSumK, 'Eq1815 storage term ρw·cw·V_z·Σ(θc−θbz) (Wh)',
        { zoneCapacityWhPerK: zoneCapacity, deficitSumK }, 'NONZERO_FROM_NONZERO');
      chargeRequest = Math.max(0, finite(storedDeficit + plan.standingLossEnergy, 'Eq1815 charge request'));
    }
    const machine = calculateDirectJouleHour(generator, { generatorId: generator.generatorId,
      generationId: tank.generationId, groupId: tank.groupId, service: 'ECS', endHour: input.endHour,
      requestedEnergyIncludingCarry: wattHours(chargeRequest) });
    const finished = tank.finishHour(plan, machine.suppliedEnergy);
    const [first, second, third, fourth] = withoutRounding(finished.checkpoint.temperatures, setpoint).map(kelvin) as [Kelvin, Kelvin, Kelvin, Kelvin];
    const tankHour = { ...finished, checkpoint: Object.freeze({ ...finished.checkpoint, temperatures: Object.freeze([first, second, third, fourth] as const) }) };
    const reportEventCount = previous.reportEventCount + (plan.remainingDemand !== 0 ? 1 : 0);
    const belowSetpointHours = tankHour.checkpoint.temperatures[3] < setpoint ? previous.belowSetpointHours + 1 : 0;
    reportColdTank('An electric tank', belowSetpointHours);
    const tankRecovery = recoveredShare * plan.standingLoss;
    const checkpoint: DhDirectJouleTankCheckpoint = Object.freeze({ ...owner, endHour: input.endHour,
      tank: tankHour.checkpoint, olderSensorTemperature: priorSensor,
      previousSensorLoss: plan.standingLossByZone[sensor! - 1],
      unservedDrawCarry: plan.remainingDemand, previousDrawOccurred: drawOccurred,
      reportEventCount, belowSetpointHours, ...coldAlert(previous, belowSetpointHours),
      tankRecoveredForNextHour: Object.freeze({ convective: watts(tankRecovery), radiative: watts(tankRecovery) }),
      origin: 'CALCULATED_SUCCESSOR' });
    return Object.freeze({ ...owner, endHour: input.endHour, ambient, demand, secondary: secondaryHour,
      plan, controller: Object.freeze({ programmingEligible: fp, eq1813, eq1814, active, hysteresisK,
        status: hyst.status, chargeRequest: wattHours(chargeRequest) }),
      machine, tank: tankHour, checkpoint,
      recoveredForNextHour: recovery(tankRecovery, secondaryHour.recoveredForNextHour),
      reportAlert: reportEventCount > 24,
      service: Object.freeze({ drawFresh: wattHours(freshDraw), drawRequestedIncludingCarry: wattHours(requestedDraw),
        drawDelivered: plan.deliveredEnergy, drawCarry: plan.remainingDemand,
        ecsControllerChargeRequest: wattHours(chargeRequest), ecsSuppliedCharge: machine.suppliedEnergy,
        ecsUnservedChargeDiagnostic: machine.remainingEnergy }) });
  };
  return Object.freeze({ ...owner,
    ...(tank.standingLossProvenance === undefined ? {} : { standingLossProvenance: tank.standingLossProvenance }),
    ...(lengthResolution.provenance === undefined ? {} : { heatedPipeLengthProvenance: lengthResolution.provenance }),
    preparedSecondary: secondary,
    tankId: tank.tankId, emitterId: emitter.emitterId,
    secondaryNetworkId: secondary.networkId, initialCheckpoint, evaluate, drawOf,
    ambientConvention: directJouleAmbientConvention(system.location, mode, room20C),
    controllerConvention: 'AMB-062:PROGRAMMING_AND_EQ1813_AND_EQ1814' as const });
}

/** Apply the Th-D tank ambient and startup conventions. */
export function prepareDhDirectJouleTankHour(system: DhDirectJouleTankSystem, context?: EcsHeatedLengthContext) {
  return prepareDirectJouleTankHour(system, 'TH_D', context);
}
