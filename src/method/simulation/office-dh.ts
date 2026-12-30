/**
 * Summer comfort (DH) of one group of offices with its installed equipment.
 * @source ✅ Annexe III §13.5 (pp. 1396–1403). The parts of the hour are those of the year of a home (annual-dh.ts): the same solar gains, windows,
 * storage, air balance, emission and count. What differs is the timetable, the limit without a night rule, the lamps and the ventilation.
 * §13.5.3.1 switches cooling off, so a cooled office is calculated as one that is not. Interpretations: AMB-385 to AMB-391.
 */
import { UsageType, type Building, type Window } from '../core/building/types.js';
import type { ThermalGroup } from '../core/types.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import { runningMeanByDay } from '../core/climate/running-mean.js';
import type { AnnualWeatherData } from '../core/climate/types.js';
import { getBureauxInternalGainsPerM2, getBureauxVentilationIndicator } from '../core/internal-gains/bureaux-scenario.js';
import { deriveInternalGainRoutingGeometry, routeInternalRadiativeGains } from '../core/internal-gains/internal-gain-routing.js';
import { requireOfficeLamps } from '../core/lighting/office-lamps.js';
import { SimulationMode } from '../core/modes/types.js';
import { SeasonAuthorizationThD } from '../core/seasonal/season-authorization-thd.js';
import { DhOperativeDayMaximum } from '../core/solar/dh-manual-shutter.js';
import { CVENT_LOCAL_WIND_CORRECTION } from '../core/solar/gpm-constants.js';
import { saisonGpmFromSeasonType } from '../core/solar/gpm-control.js';
import { isSupportedShutter, isSupportedVenetian } from '../core/solar/shutter-support.js';
import { calculateDhSingleEmitterHeatingStep, type DhSingleHeatingEmitterInput, type DhSingleJouleEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { DhAdditionalInertiaHistory, DH_ADDITIONAL_INERTIA_INITIAL_TEMPERATURE, initialDhAdditionalInertiaHistoryMean, type DhAdditionalInertiaKind } from '../core/thermal-model/dh-inertia-history.js';
import { resolveDhGroupInertia, type DhAdditionalInertiaParameters, type DhAdditionalInertiaStepInput, type DhAdditionalInertiaStepResult, type DhGroupInertiaInput } from '../core/thermal-model/dh-inertia.js';
import { bbioCalculatedWater, calculateDhMoistureHour } from '../core/thermal-model/dh-moisture.js';
import { buildGroupEnvelopeTransmission } from '../core/thermal-model/envelope-transmission-adapter.js';
import { HeatTransferCalculator } from '../core/thermal-model/heat-transfer.js';
import { createBbioInternalAirState, createWeatherExternalAirState } from '../core/ventilation/air-state.js';
import { requireBayOpeningFraction } from '../core/ventilation/bay-opening-fraction.js';
import { prepareDhBayOpenings, type DhBayOpeningsDeclaration } from '../core/ventilation/dh-bay-opening.js';
import { prepareInfiltrationGeometry, type InfiltrationScreeningDeclaration } from '../core/ventilation/infiltration-calculator.js';
import { prepareOfficeVentilation, type OfficeVentilation, type OfficeVentilationResult } from '../core/ventilation/office-ventilation.js';
import { VENTILATION_CONSTANTS } from '../core/ventilation/types.js';
import { createGroupDhAccumulator, type GroupDhHour } from '../indicators/dh/index.js';
import { CalculationMode } from '../utils/constants.js';
import { celsius, celsiusToKelvin, kelvinToCelsius, kilogramsPerKilogram, metersPerSecond, watts, wattsPerKelvin, type Length } from '../utils/units.js';
import { calculateEq361SurfaceLossFactor } from './annual-simulation.js';
import { comfortHour, type ComfortHour, type ComfortRecording } from './comfort-hour.js';
import { prepareResidentialDhHourlyControls } from './dh-hourly-controls.js';
import { prepareOfficeHotWater, type OfficeHotWater } from './office-hot-water.js';
import { officeDhProfile, type ComfortProfile } from './dh-comparison.js';
import { ModuleIntegrator } from './module-integrator.js';
import { balanceAlone } from './shared-zone-dh.js';

/** How the heating gives its heat to the rooms (Annexe III §8.1, Tables 82, 85 and 87). Its generator does not count in DH. */
export type OfficeHeatingEmitter = Pick<DhSingleJouleEmitterInput, 'convectionCategory' | 'convectiveShare' | 'spatialClass' | 'ceilingBand' | 'temporalControl'>;

/** What summer comfort needs beside the building of the Bbio. The lamps stand with the rooms. */
export interface OfficeEquipment {
  readonly ventilation: OfficeVentilation;
  readonly heatingEmitter: OfficeHeatingEmitter;
  /** Heat stored over a week and over the year (§5.21.3.3). That over a day belongs to the group. */
  readonly slowInertia: Pick<DhGroupInertiaInput, 'sequential' | 'annual' | 'sequentialExchangeAreaRatio' | 'annualExchangeAreaRatio'>;
  readonly floorAboveGround: Length;
  readonly windExposure: InfiltrationScreeningDeclaration;
  /** Windows that a control opens and shuts by its default settings, day and night (§5.13.3.1.3). People open the others. Omit for none. In Th-B every window counts as opened by hand (p. 262). */
  readonly automaticWindows?: readonly string[];
  /** `closest` or `hypotheses:opaque-sun`: our rule for the sun on walls and roofs, which official results suggest. Omit for the published method. */
  readonly comfortProfile?: ComfortProfile;
  /** Electric tanks for hot water, or none in the project. They give heat to the rooms. Omit for no such heat (AMB-390). */
  readonly hotWater?: OfficeHotWater;
  /** Omit for a start at 19 °C with the humidity of the outdoor air (AMB-391). It has no effect left in summer. */
  readonly start?: OfficeStart;
}

/** °C at the start of the year. */
export interface OfficeStart { readonly airC: number; readonly surfaceC: number; readonly massC: number; readonly operativeC: number; readonly humidityKgPerKg: number }

export interface OfficeDhInput {
  readonly building: Building;
  readonly weather: AnnualWeatherData;
  readonly equipment: OfficeEquipment;
}
export interface OfficeHour { readonly row: ComfortHour; readonly ventilation: OfficeVentilationResult }

/** ✅ Eq. 837 and AMB-391: heating keeps an occupied office at 19 °C, so the year starts there. */
const START_C = 19;
const NO_HEAT = { convective: 0, radiative: 0 };

/** Refuses a building that this year cannot take. */
export function requireOffice(building: Building): ThermalGroup {
  const zone = building.zones[0], group = zone?.groups[0];
  if (building.zones.length !== 1 || zone.groups.length !== 1 || zone.usage !== UsageType.OFFICE || !zone.isHeated) {
    throw new Error('The DH of offices needs one heated zone of offices with one group.');
  }
  if (building.solarizedBuffers?.length) throw new Error('The DH of offices does not support a glazed buffer space yet.');
  for (const bay of building.envelope.windows) {
    if (bay.hasSecondPM === true || (bay.pmType !== undefined && !(bay.pmType === 'store_venitien' ? isSupportedVenetian(bay, building, 'manualVenetianOpticsThD') : isSupportedShutter(bay)))) {
      throw new Error(`The DH of offices needs window '${bay.id}' without a second protection, and its shutter or blind with a complete control.`);
    }
  }
  for (const local of group.bureauxLighting?.locals ?? []) requireOfficeLamps(local, `Group '${group.id}'`);
  return group;
}

/** The windows that open (§5.13.3.1). They start the year shut. */
function openingsOf(windows: readonly Window[], groupId: string): DhBayOpeningsDeclaration {
  const open = windows.filter(bay => bay.type !== 'door' && requireBayOpeningFraction(bay.aouvMaxFraction, `Window '${bay.id}'`) > 0);
  if (open.length === 0) return 'NONE';
  return { kind: open.some(bay => bay.pmType !== undefined) ? 'MANUAL_WITH_PM1' : 'MANUAL_UNPROTECTED', groupId, bayIds: open.map(bay => bay.id),
    initialTemperatureOnlyRatios: open.map(bay => ({ bayId: bay.id, ratio: 0 })), hygienicWindowAeration: 'NONE' };
}

/** Eqs. 829 and 38: water from people and appliances, kg/s. */
function moistureOf(group: ThermalGroup, dayOfYear: number, hourOfDay: number): number {
  const { occupantMoistureKgPerHPerM2, equipmentMoistureKgPerHPerM2 } = getBureauxInternalGainsPerM2(dayOfYear, hourOfDay);
  return (occupantMoistureKgPerHPerM2 + equipmentMoistureKgPerHPerM2) * group.area / 3600;
}

const firstSlowNode = (parameters: DhAdditionalInertiaParameters, kind: DhAdditionalInertiaKind): DhAdditionalInertiaStepInput =>
  parameters.capacityDifference === 0 && parameters.conductanceDifference === 0 ? { kind: 'INACTIVE' }
    : { kind: 'ACTIVE', previousTemperature: DH_ADDITIONAL_INERTIA_INITIAL_TEMPERATURE, historyMean: initialDhAdditionalInertiaHistoryMean(kind) };

export function calculateOfficeDhYear({ building: actual, weather, equipment }: OfficeDhInput,
  recording?: Pick<ComfortRecording, 'observeBays'> & { readonly onHour?: (hour: OfficeHour) => void }) {
  const group = requireOffice(actual), groupId = group.id, declared = actual.zones[0];
  // ZoneImpl and BuildingImpl have getters, which a spread leaves out.
  const zone = { ...declared, area: declared.area, volume: declared.volume, isCooled: false };
  const building: Building = { ...actual, heatedFloorArea: actual.heatedFloorArea, usefulFloorArea: actual.usefulFloorArea, zones: [zone] };
  const inertia: DhGroupInertiaInput = { ...equipment.slowInertia, area: group.area,
    daily: { inertiaClass: group.inertiaClass, ...(group.customInertia ? { customInertia: group.customInertia } : {}) } };
  const resolved = resolveDhGroupInertia(inertia);
  const { nbHOccRef, hourlyControls } = prepareResidentialDhHourlyControls({ mode: SimulationMode.TH_D, weather, temperatureBasis: 'SITE_CORRECTED', zone, groupId });
  const season = new SeasonAuthorizationThD({ topology: 'ISOLATED_DIRECT_ELECTRIC_GROUP', areaM2: group.area, nbHOccRef, hourlyControls,
    runningMeanC: runningMeanByDay(weather.data.map<number>(row => row.temperature), 0) });
  const integrator = new ModuleIntegrator(building, weather, undefined, CalculationMode.TH_D, officeDhProfile(equipment.comfortProfile));
  const openings = prepareDhBayOpenings(building, openingsOf(building.envelope.windows, groupId), undefined, equipment.automaticWindows);
  const geometry = prepareInfiltrationGeometry(building, equipment.windExposure).get(groupId)!;
  const transmission = HeatTransferCalculator.calculateExternalHeatTransfer(buildGroupEnvelopeTransmission(building.envelope, groupId, new Set([groupId]), building.id));
  const massSource = HeatTransferCalculator.calculateExteriorMassSource(wattsPerKelvin(transmission.HTH_k + transmission.HTH_pt), resolved.Hgmqs);
  const ventilation = prepareOfficeVentilation(equipment.ventilation);
  const emitter: DhSingleHeatingEmitterInput = { ...equipment.heatingEmitter, kind: 'CONVENTIONAL_SINGLE_JOULE', servedAreaRatio: 1, servedEnergyRatio: 1,
    presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' };

  const hotWater = equipment.hotWater && prepareOfficeHotWater(equipment.hotWater, group, 'TH_D');
  let water = hotWater?.start;

  const from = equipment.start ?? { airC: START_C, surfaceC: START_C, massC: START_C, operativeC: START_C, humidityKgPerKg: Math.max(0, weather.getHour(0).humidityRatio) };
  let state = { air: celsiusToKelvin(celsius(from.airC)), resolution: celsiusToKelvin(celsius(from.surfaceC)), mass: celsiusToKelvin(celsius(from.massC)) };
  let humidity: Parameters<typeof calculateDhMoistureHour>[0]['previous']['humidity'] = kilogramsPerKilogram(from.humidityKgPerKg);
  let operative = celsiusToKelvin(celsius(from.operativeC));
  const slowHistory = new DhAdditionalInertiaHistory({ groupId, initialDailyMass: state.mass, rule: undefined });
  let slow = { sequential: firstSlowNode(resolved.sequential, 'sequential'), annual: firstSlowNode(resolved.annual, 'annual') };
  const nextSlowNode = (result: DhAdditionalInertiaStepResult, kind: DhAdditionalInertiaKind, endHour: number): DhAdditionalInertiaStepInput =>
    result.kind === 'INACTIVE' ? { kind: 'INACTIVE' } : { kind: 'ACTIVE', previousTemperature: result.finalTemperature, historyMean: slowHistory.getHistoryMean(kind, endHour) };
  const dayMaximum = new DhOperativeDayMaximum({ groupId });
  const accumulator = createGroupDhAccumulator({ mode: SimulationMode.TH_D, groupId });

  /** Sun, people, appliances and lamps, sent to the air, the surfaces and the mass (§5.21.3.10). Eq. 361 gives the loss through the glazing. */
  const gainsOf = (iteration: number, previousDayMaxOperativeC: ReturnType<typeof dayMaximum.advance>) => {
    const climate = weather.getHour(iteration), control = hourlyControls[iteration];
    const authorization = season.getAuthorization(), saisonGpm = saisonGpmFromSeasonType(authorization.seasonType);
    integrator.setDhPrevDayMaxOperative(iteration + 1, new Map([[groupId, previousDayMaxOperativeC]]));
    integrator.setPrevHourOperative(new Map([[groupId, kelvinToCelsius(operative)]]));
    const solar = integrator.calculateSolarGains(iteration, climate, new Map([[groupId, saisonGpm]]), { endHour: iteration + 1,
      adaptiveComfortPeriod: control.adaptivePeriod, rollingOutdoorTemperature: control.rollingOutdoorTemperatureKelvin },
    { observeBays: recording?.observeBays?.(iteration) === true }).byGroup.get(groupId)!;
    const internal = integrator.calculateInternalGains(iteration).byGroup.get(groupId)!;
    const Hges = integrator.getHgesOverrideForGroup(groupId) ?? transmission.HTH_b, context = `DH group '${groupId}', hour ${iteration + 1}`;
    const routing = { groupAreaRatio: 1, ...deriveInternalGainRoutingGeometry(solar.glazingArea, resolved.Hgis, resolved.Hgmqs, context),
      eq361SurfaceLossFactor: calculateEq361SurfaceLossFactor(solar.glazingArea, Hges, context), context };
    const other = water?.recovered ?? NO_HEAT;
    const internalRouted = routeInternalRadiativeGains({ ...routing, radiativeZonePower: internal.radiative });
    // The heat of hot water can be negative (Eq. 1732), so it is sent with the shares of 1 W.
    const perWatt = routeInternalRadiativeGains({ ...routing, radiativeZonePower: watts(1) });
    return { climate, control, authorization, solar, internal, Hges, other, shutterControl: { previousDayMaxOperativeC, saisonGpm }, heatingAuthorized: authorization.heatingAuthorized,
      airW: solar.direct + internal.convective + other.convective,
      surfaceW: watts(solar.diffuseShortwave + internalRouted.surfaceRadiativePower + other.radiative * perWatt.surfaceRadiativePower),
      massW: watts(solar.diffuseLongwave + internalRouted.massRadiativePower + other.radiative * perWatt.massRadiativePower) };
  };

  for (let iteration = 0; iteration < weather.data.length; iteration++) {
    const endHour = iteration + 1, previousDayMax = dayMaximum.advance({ groupId, endHour, previous: { endHour: iteration, operativeTemperature: operative } });
    const gains = gainsOf(iteration, previousDayMax);
    const { climate, control, authorization, solar } = gains, { dayOfYear, hourOfDay } = scenarioTime(iteration);
    const outdoor = celsiusToKelvin(climate.temperature), previousAir = createBbioInternalAirState(kelvinToCelsius(state.air), bbioCalculatedWater(humidity)), externalAir = createWeatherExternalAirState(climate);
    const openingExchange = openings?.advance({ groupId, endHour, previousOperative: { endHour: iteration, temperature: operative }, previousAir: { endHour: iteration, temperature: state.air },
      outdoorTemperature: outdoor, windSpeed: metersPerSecond(climate.windSpeed), legalHour: hourOfDay, occupied: control.zoneOccupied,
      isHeatingSeasonWithoutCooling: authorization.heatingAuthorized && !authorization.coolingAuthorized, occupiedCoolingSetpoint: control.occupiedCoolingSetpointKelvin,
      rawComfortLimit: control.rawComfortTemperatureKelvin, adaptiveComfortPeriod: control.adaptivePeriod,
      pm1Closures: openings.protectedBays.map(bay => integrator.getDhProtectedRprot(endHour, groupId, bay)) });
    const air = ventilation.advance({ hour: endHour, externalAir, previousAir, previousOperativeC: kelvinToCelsius(operative), inUse: getBureauxVentilationIndicator(dayOfYear, hourOfDay),
      legalHour: hourOfDay, heatingSeason: authorization.heatingAuthorized, coolingSeason: authorization.coolingAuthorized });
    const { pressure } = balanceAlone({ comparisonMassFlows: undefined, zone: { solvePurpose: 'INSTALLED_C_D', zoneId: zone.id, hour: endHour, hall: 'fictitious', airInlets: 'none',
      siteAltitude: building.location.altitude, floorAboveGround: equipment.floorAboveGround, externalAir, windSpeed: metersPerSecond(CVENT_LOCAL_WIND_CORRECTION * climate.windSpeed),
      groups: [{ geometry, previous: { groupId, endHour: iteration, air: previousAir }, mechanical: air.mechanical }] } });
    const flow = pressure.groups[0];
    // Eq. 256: air that people let in for freshness and against heat is the larger of the two, not their sum.
    const throughWindows = Math.max(openingExchange?.massFlowKgPerS ?? 0, air.airingKgPerS);
    const inlets = [
      ...(air.mechanical.kind === 'explicit' ? [{ id: 'supply', massFlowKgPerS: flow.supplyMassFlow, air: air.mechanical.supplyAir }] : []),
      ...flow.components.filter(part => part.massFlow > 0).map(part => ({ id: part.id, massFlowKgPerS: part.massFlow, air: externalAir })),
      ...(throughWindows > 0 ? [{ id: 'windows', massFlowKgPerS: throughWindows, air: externalAir }] : [])];
    let heatCapacityFlow = 0, enteringAirCorrectionW = 0;
    for (const inlet of inlets) {
      const capacity = inlet.massFlowKgPerS * (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT + VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * inlet.air.humidityRatio);
      heatCapacityFlow += capacity;
      enteringAirCorrectionW += capacity * (inlet.air.temperature - climate.temperature);
    }
    const heating = calculateDhSingleEmitterHeatingStep({ emitter, heatingSetpoint: control.heatingSetpointKelvin, restart: { kind: 'NOT_APPLICABLE_TH_D' }, effectiveHeatingAuthorized: authorization.heatingAuthorized,
      thermal: { mode: SimulationMode.TH_D, groupId, endHour, airConditioning: 'DISABLED', inertia, previousDailyState: { endHour: iteration, ...state }, sequential: slow.sequential, annual: slow.annual,
        externalTemperature: outdoor, externalConductances: { Hgei: wattsPerKelvin(heatCapacityFlow), Hges: gains.Hges, ...massSource },
        baseFluxes: { φi: watts(gains.airW + enteringAirCorrectionW), φs: gains.surfaceW, φmq: gains.massW, φsl: watts(solar.fs2 + solar.ftvc), φsh: solar.envelopeRadiation } } });
    const moisture = calculateDhMoistureHour({ groupId, endHour, previous: { groupId, endHour: iteration, humidity }, volume: group.volume, previousAirDensity: previousAir.density,
      inlets: inlets.map(inlet => ({ id: inlet.id, massFlowKgPerS: inlet.massFlowKgPerS, humidityKgPerKg: inlet.air.humidityRatio })),
      internalProductionKgPerS: moistureOf(group, dayOfYear, hourOfDay), dehumidification: 'NONE' });
    const { finalState } = heating.thermal;
    state = { air: finalState.air, resolution: finalState.resolution, mass: finalState.mass };
    humidity = moisture.endpoint.humidity;
    operative = heating.operativeTemperature;
    water = water && hotWater?.advance(endHour, climate, heating.thermal.meanTemperatures.air, water).next;
    slowHistory.push({ groupId, endHour, dailyMass: state.mass });
    if (endHour < weather.data.length) slow = { sequential: nextSlowNode(heating.thermal.sequential, 'sequential', endHour + 1), annual: nextSlowNode(heating.thermal.annual, 'annual', endHour + 1) };
    const dh: GroupDhHour = { endHour, operativeTemperature: operative, correctedComfortTemperature: control.rawComfortTemperatureKelvin,
      zoneOccupied: control.zoneOccupied, adaptiveComfortPeriod: control.adaptivePeriod };
    const contribution = accumulator.add(dh), need = heating.ungatedEmitterEnergyRequest;
    season.pushHour({ iteration, occupied: control.zoneOccupied, thetaOpZeroPowerC: heating.thermal.behaviorLine.thetaSd0, qSysChWh: need });
    recording?.onHour?.({ ventilation: air, row: comfortHour({ ...gains, legalHour: hourOfDay, openingExchange },
      { injectedRecoveredHeat: gains.other, heating, moisture, airflow: flow, heatCapacityFlow, enteringAirCorrectionW, pressureResidualKgPerS: pressure.massBalanceResidual }, dh, contribution, need, undefined) });
  }
  return accumulator.finish();
}
