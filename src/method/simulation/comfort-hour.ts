import type { ZoneOnPlant } from '../core/thermal-model/zones-on-one-plant.js';
import { gasWaterHeaterHour, type GasWaterHeaterHour, type GasWaterHeaterResult } from './gas-water-heater-hour.js';
import type { StandaloneGasDhHotWaterCheckpoint } from './standalone-gas-hot-water.js';
import type { GroundSourceHour } from './ground-source-hour.js';
import type { GroundCoolingHour } from '../core/generation/ground-cooling.js';
import type { WeatherData } from '../core/climate/types.js';
import type { InternalGainDistribution } from '../core/internal-gains/types.js';
import type { SaisonGpm } from '../core/solar/gpm-control.js';
import type { DhCeilingFanHourResult } from '../core/thermal-model/dh-ceiling-fan.js';
import type { DhGroupTemperatures } from '../core/thermal-model/dh-group-thermal-step.js';
import type { DhSingleEmitterHeatingStepResult } from '../core/thermal-model/dh-heating-emission.js';
import type { DhMoistureHourResult } from '../core/thermal-model/dh-moisture.js';
import type { DhBayOpeningExchange } from '../core/ventilation/dh-bay-opening.js';
import type { ZoneGroupAirflow } from '../core/ventilation/zone-airflow.js';
import type { GroupDhContribution, GroupDhHour } from '../indicators/dh/group-dh.js';
import { kelvinToCelsius, type Kelvin } from '../utils/units.js';
import type { PreparedDhControlHour } from './dh-hourly-controls.js';
import type { BbioBayHour } from './bbio-hour.js';
import type { SolarGainResult } from './module-integrator.js';
import type { ComfortLedgerRecording } from './ledger/comfort-ledger.js';
import type { AirFromGroups } from './shared-zone-dh.js';

export interface ComfortRecording {
  /** Retain the detailed internal result graph and DH operands for reference work. */
  readonly retainHourly: boolean;
  /** Select the accepted weather iterations that need individual glazing and opening operands. */
  readonly observeBays?: (hour: number) => boolean;
  /** Called synchronously once per completed hour. Startup trials never reach this hook. */
  readonly onHour?: (row: ComfortHour) => void;
  /** Signed heat flows of the selected hours. Startup trials never reach this hook. */
  readonly ledger?: ComfortLedgerRecording;
  /** AMB-220: the boiler also serves another zone. */
  readonly plant?: ZoneOnPlant;
}

export interface ComfortTemperatures {
  readonly airC: number;
  /** The resolution node θs. */
  readonly surfaceC: number;
  readonly massC: number;
  readonly radiantC: number;
  /** Physical §5.21 value, before §8.1.3.9 emission drift. */
  readonly operativeC: number;
  readonly correctedOperativeC: number;
  /** Specific humidity, kg of water per kg of dry air. */
  readonly humidityKgPerKg: number;
}

/** The same optical and transmission terms as Th-B, with the Th-D opening controller. */
export interface ComfortBayHour extends Omit<BbioBayHour, 'opening'> {
  /** Absent on a fixed bay. A closed openable bay reports zero actual area. */
  readonly opening?: {
    /** Table 42 noise moderation and Figure 61 outdoor temperature modifier. */
    readonly cpr: number;
    readonly modExt: number;
    readonly adaptiveOffsetK: number;
    /** Figure 62 memory. The two endpoints can still differ after closure. */
    readonly temperatureRatioLower: number;
    readonly temperatureRatioUpper: number;
    /** Requested area before the movable protection limits the opening. */
    readonly requestedLowerM2: number;
    readonly requestedUpperM2: number;
    readonly effectiveMaximumM2: number;
    /** Both requested endpoints give this same area after applying the cap. */
    readonly actualM2: number;
  };
}

/** One accepted Th-D hour. All energy and count fields refer to this hour alone. */
export interface ComfortHour extends GroupDhContribution {
  readonly groupId: string;
  /** Zero-based UTC row, 0..8759, followed by its one-based Htsmf endpoint. */
  readonly hour: number;
  readonly endHour: number;
  readonly month: number;
  /** Legal start hour used by residential controls. */
  readonly legalHour: number;
  readonly outdoorC: number;
  readonly outdoorHumidityKgPerKg: number;
  readonly windMPerS: number;
  readonly rollingOutdoorC: number;
  readonly occupied: boolean;
  readonly adaptiveComfortPeriod: boolean;
  /** Season used by the solar protection control. */
  readonly season: SaisonGpm;
  readonly heatingAuthorized: boolean;
  readonly heatingSetpointC: number;
  readonly correctedHeatingSetpointC: number;
  readonly occupiedCoolingSetpointC: number;
  /** Window and fan controls consume the raw limit before any fan credit. */
  readonly rawComfortC: number;
  readonly correctedComfortC: number;
  readonly mean: ComfortTemperatures;
  readonly end: ComfortTemperatures;
  /** The actual endpoint used for DH, equal to end.correctedOperativeC. */
  readonly operativeC: number;
  /** Emitter variations apply to the operative temperature only for positive useful power. */
  readonly spatialVariationK: number;
  readonly temporalVariationK: number;
  readonly operativeDriftK: number;
  readonly zeroPowerOperativeC: number;
  readonly heatingEngaged: boolean;
  readonly usefulHeatingW: number;
  /** Requested emitter energy, separate from generator consumption. */
  readonly emitterRequestWh: number;
  readonly ungatedEmitterRequestWh: number;
  /** Ungated demand consumed by the installed topology's season history. */
  readonly seasonHeatingNeedWh: number;
  readonly internalConvectiveW: number;
  readonly internalRadiativeW: number;
  /** Dedicated gas water heater in the summer year. Generation heat is separate from pipe heat. */
  readonly gasWaterHeater?: GasWaterHeaterHour;
  /** Signed water-service heat entering this hour. Excludes gas generation recovery. */
  readonly hotWaterRecovery: {
    readonly convectiveW: number;
    readonly radiativeW: number;
  };
  /** Only in a house whose floor is cooled with the ground. `groundWaterC` is the water that comes out of the ground. */
  readonly groundCooling?: GroundCoolingHour & { readonly groundWaterC: number };
  /** Dedicated heat pump water heater, on outdoor or extracted air, when present. */
  readonly heatPumpWaterHeater?: {
    readonly ambientC: number;
    readonly standingLossW: number;
    /** Includes the secondary network, before the next hour's radiative split. */
    readonly nextConvectiveW: number;
    readonly nextRadiativeW: number;
  };
  readonly solar: {
    /** Fs1 before distribution. The air component below also includes Fs3. */
    readonly fs1W: number;
    readonly fs2W: number;
    readonly fs3W: number;
    readonly airW: number;
    readonly surfaceW: number;
    readonly massW: number;
    readonly glazingColdSkyW: number;
    readonly opaqueSolarW: number;
    readonly opaqueColdSkyW: number;
    readonly bridgeSolarW: number;
    readonly bridgeColdSkyW: number;
    /** Signed opaque and bridge solar and cold-sky terms combined. */
    readonly envelopeRadiationW: number;
  };
  readonly glazingConductanceWK: number;
  /** Selected windows in envelope order. Their gains are already in the solar totals. */
  readonly bays: readonly ComfortBayHour[];
  readonly previousDayMaxOperativeC?: number;
  /** Omitted for a building with no manual opening system. Closed windows give zero. */
  readonly openingAreaM2?: number;
  readonly openingFlowM3PerHour?: number;
  readonly openingMassKgPerS?: number;
  readonly supplyKgPerS: number;
  /** Negative for extracted air, following §5.6. */
  readonly extractKgPerS: number;
  readonly enteringAirConductanceWK: number;
  readonly enteringAirCorrectionW: number;
  readonly pressureResidualKgPerS: number;
  /** Only in a zone with several groups. The air exchanged with the others through the Hall, for the mean home. */
  readonly otherGroups?: {
    /** Positive when the group receives air (Eq. 168), negative when it gives. */
    readonly massKgPerS: number;
    /** The air that comes in, when the group receives some. */
    readonly airC?: number;
    readonly humidityKgPerKg?: number;
  };
  /** Electricity and sensation credit apply now. The injected motor heat comes from h−1. */
  readonly fan?: {
    readonly electricityWh: number;
    readonly comfortCorrectionK: number;
    readonly injectedHeatW: number;
    readonly recoveredForNextHourW: number;
  };
}

interface Forcing {
  readonly climate: WeatherData;
  readonly control: PreparedDhControlHour;
  readonly legalHour: number;
  readonly heatingAuthorized: boolean;
  readonly shutterControl: { readonly saisonGpm: SaisonGpm; readonly previousDayMaxOperativeC: number };
  readonly internal: InternalGainDistribution;
  readonly solar: SolarGainResult;
  readonly Hges: number;
  readonly openingExchange: DhBayOpeningExchange | undefined;
}

interface RecoveredHeat {
  readonly convective: number;
  readonly radiative: number;
}

interface CompletedHour {
  readonly injectedRecoveredHeat: RecoveredHeat;
  readonly standaloneGasHotWater?: {
    readonly generation: GasWaterHeaterResult | undefined;
    readonly injectedGenerationRecovery: StandaloneGasDhHotWaterCheckpoint['recoveredGenerationHeat'];
  };
  readonly nextStandaloneGasHotWaterCheckpoint?: StandaloneGasDhHotWaterCheckpoint | undefined;
  readonly thermodynamicWaterHeater?: {
    readonly ambient: Kelvin;
    readonly plan: { readonly standingLoss: number };
    readonly recoveredForNextHour: RecoveredHeat;
  };
  readonly sharedHp?: { readonly groundSource?: GroundSourceHour };
  readonly heating: DhSingleEmitterHeatingStepResult;
  readonly moisture: DhMoistureHourResult;
  readonly airflow: ZoneGroupAirflow;
  readonly fromGroups?: readonly AirFromGroups[];
  readonly heatCapacityFlow: number;
  readonly enteringAirCorrectionW: number;
  readonly pressureResidualKgPerS: number;
  readonly injectedCeilingFanHeat?: number;
}

function temperatures(nodes: DhGroupTemperatures, corrected: Kelvin, humidityKgPerKg: number): ComfortTemperatures {
  return {
    airC: kelvinToCelsius(nodes.air),
    surfaceC: kelvinToCelsius(nodes.resolution),
    massC: kelvinToCelsius(nodes.mass),
    radiantC: kelvinToCelsius(nodes.meanRadiant),
    operativeC: kelvinToCelsius(nodes.operative),
    correctedOperativeC: kelvinToCelsius(corrected),
    humidityKgPerKg,
  };
}

/** Several streams come into a group that is itself the Hall. They are shown as one, with their mean (Eq. 130). */
function exchangeWithGroups(hallMassFlow: number, entering: readonly AirFromGroups[]): NonNullable<ComfortHour['otherGroups']> {
  const mass = entering.reduce((sum, { massFlowKgPerS }) => sum + massFlowKgPerS, 0);
  const mean = (of: (air: AirFromGroups['air']) => number) => entering.reduce((sum, { massFlowKgPerS, air }) => sum + massFlowKgPerS * of(air), 0) / mass;
  return mass === 0 ? { massKgPerS: hallMassFlow } : { massKgPerS: hallMassFlow, airC: mean(air => air.temperature), humidityKgPerKg: mean(air => air.humidityRatio) };
}

const NO_BAYS: readonly ComfortBayHour[] = Object.freeze([]);

/** Th-D validates distinct bay IDs for the whole envelope before any opening step. */
function observedBays(rows: SolarGainResult['bays'], exchange: DhBayOpeningExchange | undefined): readonly ComfortBayHour[] {
  if (rows === undefined) return NO_BAYS;
  const openings = new Map(exchange?.bays.map(bay => [bay.state.bayId, bay]));
  if (exchange !== undefined && openings.size !== exchange.bays.length) {
    throw new Error('Duplicate Th-D opening observation.');
  }
  const bays = rows.map(({ opening: prior, ...solar }) => {
    if (prior !== undefined) throw new Error('Th-D received a Th-B opening observation.');
    const bay: ComfortBayHour = solar.shade === undefined ? solar : { ...solar, shade: { ...solar.shade } };
    const control = openings.get(solar.bayId);
    if (control === undefined) return bay;
    openings.delete(solar.bayId);
    return { ...bay, opening: {
      cpr: control.cpr,
      modExt: control.modExt,
      adaptiveOffsetK: control.adaptiveOffset,
      temperatureRatioLower: control.state.interval.lower,
      temperatureRatioUpper: control.state.interval.upper,
      requestedLowerM2: control.requestedAreaInterval.lower,
      requestedUpperM2: control.requestedAreaInterval.upper,
      effectiveMaximumM2: control.effectiveMaximumOpeningArea,
      actualM2: control.openingArea,
    } };
  });
  if (openings.size > 0) throw new Error('Th-D opening observation has no matching glazing record.');
  return bays;
}

/**
 * Project only settled values. In particular, never repeat a control calculation or
 * subtract rounded Celsius values to reconstruct the DH counters for display.
 */
export function comfortHour(
  forcing: Forcing,
  result: CompletedHour,
  dh: GroupDhHour,
  contribution: GroupDhContribution,
  seasonHeatingNeedWh: number,
  fan: Pick<DhCeilingFanHourResult, 'electricity' | 'comfortCorrection' | 'recoveredForNextHour'> | undefined,
): ComfortHour {
  const { climate, control, internal, solar, openingExchange } = forcing;
  const bays = observedBays(solar.bays, openingExchange);
  const { heating, moisture, airflow, injectedRecoveredHeat, thermodynamicWaterHeater: tank } = result;
  const { thermal } = heating;
  const gas = result.standaloneGasHotWater;
  let gasWaterHeater: GasWaterHeaterHour | undefined;
  if (gas !== undefined) {
    const next = result.nextStandaloneGasHotWaterCheckpoint;
    if (gas.generation === undefined || next === undefined) {
      throw new Error(`Missing dedicated gas water heater operation at Th-D end-hour ${dh.endHour}.`);
    }
    gasWaterHeater = gasWaterHeaterHour(gas.generation, gas.injectedGenerationRecovery, next.recoveredGenerationHeat);
  }
  const end = temperatures(thermal.finalState, dh.operativeTemperature, moisture.endpoint.humidity);
  const mean = temperatures(thermal.meanTemperatures, heating.meanOperativeTemperature, moisture.meanHumidity);
  if (fan !== undefined && result.injectedCeilingFanHeat === undefined) {
    throw new Error(`Missing motor heat for the active fan installation at end-hour ${dh.endHour}.`);
  }
  return {
    groupId: thermal.groupId,
    hour: control.iteration,
    endHour: dh.endHour,
    month: climate.month,
    legalHour: forcing.legalHour,
    outdoorC: climate.temperature,
    outdoorHumidityKgPerKg: climate.humidityRatio,
    windMPerS: climate.windSpeed,
    rollingOutdoorC: kelvinToCelsius(control.rollingOutdoorTemperatureKelvin),
    occupied: dh.zoneOccupied,
    adaptiveComfortPeriod: dh.adaptiveComfortPeriod,
    season: forcing.shutterControl.saisonGpm,
    heatingAuthorized: forcing.heatingAuthorized,
    heatingSetpointC: control.heatingSetpointC,
    correctedHeatingSetpointC: kelvinToCelsius(heating.correctedHeatingSetpoint),
    occupiedCoolingSetpointC: kelvinToCelsius(control.occupiedCoolingSetpointKelvin),
    rawComfortC: kelvinToCelsius(control.rawComfortTemperatureKelvin),
    correctedComfortC: kelvinToCelsius(dh.correctedComfortTemperature),
    mean,
    end,
    operativeC: end.correctedOperativeC,
    spatialVariationK: heating.emitter.spatialVariation,
    temporalVariationK: heating.emitter.temporalVariation,
    operativeDriftK: heating.operativeDrift,
    zeroPowerOperativeC: thermal.behaviorLine.thetaOp0,
    heatingEngaged: heating.heatingEngaged,
    usefulHeatingW: heating.heatingPower,
    emitterRequestWh: heating.emitterEnergyRequest,
    ungatedEmitterRequestWh: heating.ungatedEmitterEnergyRequest,
    seasonHeatingNeedWh,
    internalConvectiveW: internal.convective,
    internalRadiativeW: internal.radiative,
    hotWaterRecovery: {
      convectiveW: injectedRecoveredHeat.convective,
      radiativeW: injectedRecoveredHeat.radiative,
    },
    ...(heating.groundCooling === undefined ? {} : { groundCooling: { ...heating.groundCooling, groundWaterC: result.sharedHp!.groundSource!.fluidC } }),
    ...(gasWaterHeater === undefined ? {} : { gasWaterHeater }),
    ...(tank === undefined ? {} : { heatPumpWaterHeater: {
      ambientC: kelvinToCelsius(tank.ambient),
      standingLossW: tank.plan.standingLoss,
      nextConvectiveW: tank.recoveredForNextHour.convective,
      nextRadiativeW: tank.recoveredForNextHour.radiative,
    } }),
    solar: {
      fs1W: solar.total,
      fs2W: solar.fs2,
      fs3W: solar.fs3,
      airW: solar.direct,
      surfaceW: solar.diffuseShortwave,
      massW: solar.diffuseLongwave,
      glazingColdSkyW: solar.ftvc,
      opaqueSolarW: solar.opaqueSolar,
      opaqueColdSkyW: solar.opaqueColdSky,
      bridgeSolarW: solar.bridgeSolar,
      bridgeColdSkyW: solar.bridgeColdSky,
      envelopeRadiationW: solar.envelopeRadiation,
    },
    glazingConductanceWK: forcing.Hges,
    bays,
    ...(bays.some(bay => bay.shade !== undefined)
      ? { previousDayMaxOperativeC: forcing.shutterControl.previousDayMaxOperativeC } : {}),
    ...(openingExchange === undefined ? {} : {
      openingAreaM2: openingExchange.totalOpeningArea,
      openingFlowM3PerHour: openingExchange.volumeFlow,
      openingMassKgPerS: openingExchange.massFlowKgPerS,
    }),
    supplyKgPerS: airflow.supplyMassFlow,
    extractKgPerS: airflow.extractMassFlow,
    enteringAirConductanceWK: result.heatCapacityFlow,
    enteringAirCorrectionW: result.enteringAirCorrectionW,
    pressureResidualKgPerS: result.pressureResidualKgPerS,
    ...(result.fromGroups === undefined ? {} : { otherGroups: exchangeWithGroups(airflow.hallMassFlow, result.fromGroups) }),
    ...(fan === undefined ? {} : { fan: {
      electricityWh: fan.electricity,
      comfortCorrectionK: fan.comfortCorrection,
      injectedHeatW: result.injectedCeilingFanHeat!,
      recoveredForNextHourW: fan.recoveredForNextHour,
    } }),
    ...contribution,
  };
}
