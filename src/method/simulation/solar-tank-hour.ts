/**
 * One hour of a solar water heater for one home: a tested kit of collectors, pump and tank, with an electric element
 * inside the tank (§9.14, pp. 1153–1163, assembly « ballon base échangeur, appoint intégré »). It has the form of the
 * electric tank, so that Th-C and Th-D calculate both in the same place. AMB-120 to AMB-129.
 */
import { calculateDirectJouleHour, type DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { solarKitLoop, solarLoopHour, type SolarKit, type SolarLoopHour } from '../core/generation/solar-loop.js';
import { prepareCollectorPlane, type CollectorPlane } from '../core/generation/collector-plane.js';
import type { WeatherData } from '../core/climate/types.js';
import { prepareDhMiEcsDemand, type DhMiEcsDemandEmitter } from '../core/thermal-model/dh-ecs-demand.js';
import { calculateDhStorageSecondaryDistributionHour, resolveEcsHeatedPipeLength,
  type DhStorageSecondaryDistributionDeclaration, type EcsHeatedLengthContext } from '../core/thermal-model/dh-domestic-hot-water.js';
import type { DhStorageCheckpoint } from '../core/thermal-model/dh-joule-storage.js';
import { prepareSolarTank, SOLAR_TANK_FIRST_WATER_C, SOLAR_TANK_SETPOINT_C, type SolarTankState } from '../core/thermal-model/solar-tank.js';
import { celsius, celsiusToKelvin, kelvinToCelsius, wattHours, watts, type Kelvin, type WattHours, type WattsPerKelvin } from '../utils/units.js';
import type { HotWaterLitres } from '../core/thermal-model/dh-joule-storage.js';
import type { DhDirectJouleTankCheckpoint, DhDirectJouleTankHourInput } from './dh-direct-joule-tank-hour.js';

export interface SolarTankSystem {
  readonly kind: 'SINGLE_HOUSE_SOLAR_TANK';
  readonly assemblyId: string;
  readonly emitter: DhMiEcsDemandEmitter;
  readonly secondary: DhStorageSecondaryDistributionDeclaration;
  /** Volume and loss are those of the kit, which counts as certified (p. 1293). */
  readonly tank: {
    readonly kind: 'SOLAR_TANK_WITH_ELEMENT';
    readonly tankId: string;
    readonly groupId: string;
    readonly generationId: string;
    readonly volume: HotWaterLitres;
    readonly maximumTemperature: Kelvin;
    readonly lossStatus: 'CERTIFIED';
    readonly lossCoefficient: WattsPerKelvin;
    /** Top of the solar exchanger, as a share of the height of the tank from the bottom. */
    readonly exchangerHeightShare: number;
  };
  /** The element. */
  readonly generator: DirectJouleGenerator;
  readonly location: 'HEATED_VOLUME';
  /** No heater beside this tank. The element is the generator above. */
  readonly backup?: undefined;
  readonly kit: SolarKit;
  readonly collectors: CollectorPlane;
  readonly controller: {
    readonly programming: 'PERMANENT' | 'NIGHT_ONLY' | 'DAY_ONLY';
    readonly hysteresis: { readonly status: 'SOURCE_DEFAULT_2K' } | { readonly status: 'DECLARED'; readonly kelvin: number };
  };
}

/** The part of an hour that only a solar water heater has. */
export interface SolarHour {
  /** Sunlight on the plane of the collectors after shading, for each m² and for all of them. */
  readonly irradianceWPerM2: number;
  readonly sunlightWh: number;
  readonly state: SolarLoopHour['state'] | 'NO_COLLECTORS';
  readonly heatWh: number;
  readonly pumpWh: number;
}

/** AMB-128: a generation in the heated volume that serves hot water only stands in air of 23 °C (p. 670). */
const AMBIENT_C = 23;
/** §11.1 (Eqs. 2362, 2364 and 2365): the share of the losses that warms the air, and the same for the surfaces, one hour later. */
const RECOVERED_SHARE = 0.3;
/** P. 1162: hours in a row below the set temperature before the method stops with an error. */
const LONGEST_COLD_HOURS = 168;
/** P. 1095: hours with hot water owed before the method warns. */
const REPORT_ALERT_HOURS = 24;

function hysteresis(system: SolarTankSystem): number {
  const declared = system.controller?.hysteresis;
  if (declared?.status === 'SOURCE_DEFAULT_2K') return 2; // P. 1110
  if (declared?.status === 'DECLARED' && declared.kelvin >= 0 && declared.kelvin <= 20) return declared.kelvin;
  throw new Error('Solar tank requires the conventional hysteresis or a declared one from 0 to 20 K (Table 284).');
}

function requireOwners(system: SolarTankSystem): void {
  const { assemblyId, tank, emitter, secondary, generator } = system;
  const same = [tank.groupId === emitter.groupId, tank.groupId === secondary.groupId, tank.groupId === generator.groupId,
    tank.generationId === emitter.generationId, tank.generationId === generator.generationId,
    secondary.storageAssemblyId === assemblyId, secondary.networkId === emitter.secondaryNetworkId, generator.service === 'ECS'];
  if (!assemblyId?.trim() || !tank.tankId?.trim() || same.includes(false)) {
    throw new Error('Solar tank, element, taps and pipes must belong to the same installation.');
  }
}

function requireTank({ tank, secondary, controller, location, kit }: SolarTankSystem): void {
  if (location !== 'HEATED_VOLUME') {
    throw new Error('A solar tank is offered inside the heated volume only.');
  }
  if (tank.volume !== kit.tankVolumeLitres || tank.lossCoefficient !== kit.tankLossWPerK || tank.lossStatus !== 'CERTIFIED') {
    throw new Error('The volume and the loss of a solar tank are those of its tested kit.');
  }
  const highest = kelvinToCelsius(tank.maximumTemperature);
  if (!(highest >= SOLAR_TANK_SETPOINT_C && highest <= 100)) {
    throw new Error('Solar tank maximum temperature must be from 55 to 100 °C.');
  }
  if (!(tank.exchangerHeightShare >= 0 && tank.exchangerHeightShare <= 1)) {
    throw new Error('Solar tank exchanger height must be a share of the height of the tank, from 0 to 1.');
  }
  if (!(secondary.distributionTemperature <= SOLAR_TANK_SETPOINT_C)) {
    throw new Error('Solar tank secondary departure cannot exceed the 55 °C to which the element heats.');
  }
  if (!['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY'].includes(controller?.programming)) {
    throw new Error('Solar tank requires the programme of its element.');
  }
}

function requirePrevious(system: SolarTankSystem, input: DhDirectJouleTankHourInput): void {
  const { previous, endHour, coldWater, coldWaterBasis } = input;
  const owned = previous?.assemblyId === system.assemblyId && previous.tank?.tankId === system.tank.tankId &&
    previous.groupId === system.tank.groupId && previous.generationId === system.tank.generationId;
  if (!owned || !Number.isSafeInteger(endHour) || endHour < 1 || previous.endHour !== endHour - 1 ||
      previous.tank.endHour !== previous.endHour || coldWater?.endHour !== endHour || coldWaterBasis !== 'SITE_CORRECTED') {
    throw new Error('Solar tank requires its own state at the end of the hour before.');
  }
  if (previous.tank.temperatures.some(value => !Number.isFinite(value)) || !Number.isFinite(previous.olderSensorTemperature) ||
      !(previous.unservedDrawCarry >= 0)) {
    throw new Error('Solar tank requires complete temperatures and hot water owed.');
  }
}

export function prepareSolarTankHour(system: SolarTankSystem, mode: 'TH_C' | 'TH_D', context?: EcsHeatedLengthContext) {
  requireOwners(system);
  requireTank(system);
  const { tank: declared, generator, assemblyId } = system;
  const loop = solarKitLoop(system.kit);
  const irradiance = prepareCollectorPlane(system.collectors);
  const emitter = prepareDhMiEcsDemand(system.emitter);
  const length = resolveEcsHeatedPipeLength(system.secondary, context, system.emitter);
  const secondary = Object.freeze(length.secondary);
  const tank = prepareSolarTank({ volumeLitres: declared.volume, lossWPerK: declared.lossCoefficient,
    maximum: declared.maximumTemperature, backupShare: system.kit.backupShare,
    exchangerHeightShare: declared.exchangerHeightShare, elementPowerW: generator.nominalPower,
    programming: system.controller.programming, hysteresisK: hysteresis(system) });
  const ambient = celsiusToKelvin(celsius(AMBIENT_C));
  const setpoint = celsiusToKelvin(celsius(SOLAR_TANK_SETPOINT_C));
  const maximumTankC = kelvinToCelsius(declared.maximumTemperature);
  const { groupId, generationId, tankId } = declared;
  const owner = Object.freeze({ assemblyId, groupId, generationId });
  const recovered = (lossWh: number, pipes = { convective: 0, radiative: 0 }) => Object.freeze({
    convective: watts(RECOVERED_SHARE * lossWh + pipes.convective), radiative: watts(RECOVERED_SHARE * lossWh + pipes.radiative) });
  const stored = (endHour: number, { temperatures }: SolarTankState): DhStorageCheckpoint =>
    Object.freeze({ tankId, groupId, generationId, endHour, temperatures: Object.freeze([...temperatures]) as SolarTankState['temperatures'] });

  const initialCheckpoint = (): DhDirectJouleTankCheckpoint => {
    // AMB-316: the tank was already that warm in the hour before the year.
    const firstLoss = declared.lossCoefficient * (SOLAR_TANK_FIRST_WATER_C - AMBIENT_C);
    return Object.freeze({ ...owner, endHour: 0, tank: stored(0, tank.start), olderSensorTemperature: tank.start.olderSensor,
      previousSensorLoss: watts(firstLoss * system.kit.backupShare / 2), unservedDrawCarry: wattHours(0), previousDrawOccurred: false,
      reportEventCount: 0, belowSetpointHours: 0, tankRecoveredForNextHour: recovered(firstLoss),
      origin: 'AMB-062:CONVENTIONAL_START' as const });
  };

  const sunlight = (endHour: number, climate: WeatherData | undefined): number => {
    if (loop === undefined) return 0;
    if (climate === undefined) throw new Error('Solar collectors require the weather of the hour.');
    return irradiance(endHour - 1, climate);
  };

  const evaluate = (input: DhDirectJouleTankHourInput) => {
    requirePrevious(system, input);
    const { previous, endHour, climate } = input;
    const demand = emitter.evaluate({ groupId, emitterId: emitter.emitterId, endHour,
      coldWaterBasis: input.coldWaterBasis, coldWater: input.coldWater });
    const drawOccurred = demand.energyDemand > 0;
    const pipes = calculateDhStorageSecondaryDistributionHour(secondary, { hour: endHour, groupId,
      meanAirTemperature: input.meanAirTemperature, drawOccurred,
      previousDraw: { endHour: previous.endHour, occurred: previous.previousDrawOccurred } });
    const drawFresh = demand.energyDemand + pipes.pipeLoss;
    const irradianceWPerM2 = sunlight(endHour, climate);
    const sunlightWh = irradianceWPerM2 * system.kit.collectorAreaM2;
    let solar: SolarHour = { irradianceWPerM2, sunlightWh, state: 'NO_COLLECTORS', heatWh: 0, pumpWh: 0 };
    const hour = tank.hour({ temperatures: previous.tank.temperatures, olderSensor: previous.olderSensorTemperature,
      owedWh: previous.unservedDrawCarry }, { endHour, ambient, askedWh: drawFresh,
      coldWater: celsiusToKelvin(celsius(input.coldWater.temperature)),
      departure: celsiusToKelvin(celsius(secondary.distributionTemperature)),
      sun: alongTheExchanger => {
        if (loop === undefined) return 0;
        const { state, heatWh, pumpWh } = solarLoopHour(loop, { irradianceWPerM2, outdoorC: climate!.temperature, indoorC: AMBIENT_C,
          tankC: kelvinToCelsius(alongTheExchanger), tankMaximumC: maximumTankC });
        solar = { irradianceWPerM2, sunlightWh, state, heatWh, pumpWh };
        return heatWh;
      } });
    const machine = calculateDirectJouleHour(generator, { generatorId: generator.generatorId, generationId, groupId,
      service: 'ECS', endHour, requestedEnergyIncludingCarry: wattHours(hour.element.requestedWh) });
    if (machine.suppliedEnergy !== hour.element.suppliedWh) throw new Error('The solar tank and its element disagree on the heat of the element.');
    const owed = wattHours(hour.next.owedWh);
    const reportEventCount = previous.reportEventCount + (owed > 0 ? 1 : 0);
    const belowSetpointHours = hour.next.temperatures[3] < setpoint ? previous.belowSetpointHours + 1 : 0;
    if (belowSetpointHours > LONGEST_COLD_HOURS) {
      throw new Error('The solar tank stayed below its set temperature of 55 °C for more than 168 hours in a row (p. 1162). Its element is too small or may run too seldom.');
    }
    const standingLossEnergy = wattHours(hour.standingLossWh);
    const sensorLoss = declared.lossCoefficient * system.kit.backupShare / 2 * (hour.next.olderSensor - ambient);
    const checkpoint: DhDirectJouleTankCheckpoint = Object.freeze({ ...owner, endHour, tank: stored(endHour, hour.next),
      olderSensorTemperature: hour.next.olderSensor, previousSensorLoss: watts(sensorLoss), unservedDrawCarry: owed,
      previousDrawOccurred: drawOccurred, reportEventCount, belowSetpointHours,
      tankRecoveredForNextHour: recovered(standingLossEnergy), origin: 'CALCULATED_SUCCESSOR' });
    const { element } = hour;
    return Object.freeze({ ...owner, endHour, ambient, demand, secondary: pipes, solar: Object.freeze(solar), machine, checkpoint,
      controller: Object.freeze({ active: solar.pumpWh > 0 }),
      tank: Object.freeze({ checkpoint: checkpoint.tank, suppliedBaseHeat: wattHours(solar.heatWh), standingLossEnergy,
        capRemovedEnergy: wattHours(hour.shedWh), storedEnergyChange: wattHours(hour.storedWh), conservationResidual: wattHours(hour.residualWh),
        integratedBackup: Object.freeze({ controller: Object.freeze({ active: element.active }), requestedEnergy: machine.requestedEnergy,
          suppliedEnergy: machine.suppliedEnergy, consumedEnergy: machine.consumedEnergy, remainingEnergy: machine.remainingEnergy }) }),
      recoveredForNextHour: recovered(standingLossEnergy, pipes.recoveredForNextHour),
      reportAlert: reportEventCount > REPORT_ALERT_HOURS,
      service: Object.freeze({ drawFresh: wattHours(drawFresh), drawRequestedIncludingCarry: wattHours(drawFresh + previous.unservedDrawCarry),
        drawDelivered: wattHours(hour.deliveredWh), drawCarry: owed,
        // The loop has no request of its own (p. 1109): what the sun gave counts as asked.
        ecsControllerChargeRequest: wattHours(solar.heatWh + element.requestedWh), ecsSuppliedCharge: wattHours(solar.heatWh + element.suppliedWh),
        ecsUnservedChargeDiagnostic: machine.remainingEnergy as WattHours }) });
  };

  return Object.freeze({ ...owner, standingLossProvenance: undefined, ...(length.provenance === undefined ? {} : { heatedPipeLengthProvenance: length.provenance }),
    preparedSecondary: secondary, tankId, emitterId: emitter.emitterId, secondaryNetworkId: secondary.networkId,
    initialCheckpoint, evaluate,
    ambientConvention: mode === 'TH_C' ? 'REQ-076:TH_C_ECS_ONLY_INDOOR_23C' as const : 'AMB-062:TH_D_ECS_ONLY_INDOOR_23C' as const,
    controllerConvention: 'AMB-126:PROGRAMMING_AND_EQ1813' as const });
}
