/**
 * Summer comfort (DH) of one group of offices or teaching with its installed equipment.
 * @source ✅ Annexe III §13.5 (pp. 1396–1403). The parts of the hour are those of the year of a home (annual-dh.ts): the same solar gains, windows,
 * storage, air balance, emission and count. What differs is the timetable, the limit without a night rule, the lamps and the ventilation.
 * §13.5.3.1 switches cooling off, so a cooled office is calculated as one that is not. Interpretations: AMB-385 to AMB-391.
 */
import type { Building, UsageType } from '../core/building/types.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import { runningMeanByDay } from '../core/climate/running-mean.js';
import type { AnnualWeatherData, WeatherData } from '../core/climate/types.js';
import { useScenario } from '../core/internal-gains/use-scenarios.js';
import { SimulationMode } from '../core/modes/types.js';
import { SeasonAuthorizationThD } from '../core/seasonal/season-authorization-thd.js';
import { DhOperativeDayMaximum } from '../core/solar/dh-manual-shutter.js';
import { saisonGpmFromSeasonType } from '../core/solar/gpm-control.js';
import { calculateDhSingleEmitterHeatingStep, type DhHeatingTemporalControl, type DhSingleJouleEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { DhAdditionalInertiaHistory, DH_ADDITIONAL_INERTIA_INITIAL_TEMPERATURE, initialDhAdditionalInertiaHistoryMean, type DhAdditionalInertiaKind } from '../core/thermal-model/dh-inertia-history.js';
import { resolveDhGroupInertia, type DhAdditionalInertiaParameters, type DhAdditionalInertiaStepInput, type DhAdditionalInertiaStepResult, type DhGroupInertiaInput } from '../core/thermal-model/dh-inertia.js';
import { officeFans, type OfficeCeilingFan } from './office-ceiling-fans.js';
import { afterRooms } from './office-unit-by-need.js';
import { bbioCalculatedWater, calculateDhMoistureHour, type DhMoistureHourInput } from '../core/thermal-model/dh-moisture.js';
import { createBbioInternalAirState, createWeatherExternalAirState, densityWithoutHumidity, densityWithVapour } from '../core/ventilation/air-state.js';
import type { AutomaticWindow } from '../core/ventilation/automatic-bay-opening.js';
import { controlSeasonOf, prepareDhBayOpenings } from '../core/ventilation/dh-bay-opening.js';
import type { InfiltrationScreeningDeclaration } from '../core/ventilation/infiltration-calculator.js';
import { prepareOfficeVentilation, type OfficeVentilation, type OfficeVentilationResult, unitRules } from '../core/ventilation/office-ventilation.js';
import { createGroupDhAccumulator, type GroupDhHour } from '../indicators/dh/index.js';
import { CalculationMode } from '../utils/constants.js';
import { celsius, celsiusToKelvin, kelvinToCelsius, kelvin, kilogramsPerKilogram, metersPerSecond, watts, wattHours, wattsPerKelvin, type Kelvin, type Length, type WattHours } from '../utils/units.js';
import { comfortHour, type ComfortHour, type ComfortRecording } from './comfort-hour.js';
import { prepareResidentialDhHourlyControls } from './dh-hourly-controls.js';
import { emittersOfUnits } from './office-air-units.js';
import { emittersOfCircuits } from './office-circuits.js';
import { boilersOf, emitterOf, prepareOfficeHeating, type OfficeHeating, type WarmWaterNeed } from './office-heating.js';
import type { LiftInstallation } from '../core/lifts.js';
import type { OfficeLift } from './office-lifts.js';
import { canBeCommon } from './office-common-plant.js';
import { prepareOnCommonPlant } from './office-common-pumps.js';
import { hotWaterHour, isAssumed, prepareOfficeHotWater, type OfficeHotWater } from './office-hot-water.js';
import type { BuildingPhotovoltaicInstallation } from '../core/generation/photovoltaic-field.js';
import type { CarParkInstallation } from '../core/car-park.js';
import { dhSeasonHour, usesDhRule, type ComfortProfile, type DhComparisonProfile } from './dh-comparison.js';
import { officeProfile, type DifferenceOf } from './official-differences.js';
import { generatorRulesOf, type EnergyProfile } from './energy-comparison.js';
import type { PreparedOfficeBoilers } from './office-boiler.js';
import { openingHypotheses, windowHypotheses } from '../core/ventilation/opening-hypotheses.js';
import { ModuleIntegrator } from './module-integrator.js';
import type { AmongGroups } from './shared-plant-of-offices.js';
import { airOfHour, groupsOfUnits, yearAlone, type GroupYear } from './shared-zone-dh.js';
import { moistureOf, openingWindows, prepareOfficeRooms, requireOffice, withoutCooling } from './office-hour.js';

/** How the heating gives its heat to the rooms (Annexe III §8.1, Tables 82, 85 and 87). Its generator does not count in DH. */
export type OfficeHeatingEmitter = Pick<DhSingleJouleEmitterInput, 'convectionCategory' | 'convectiveShare' | 'spatialClass' | 'ceilingBand' | 'temporalControl'>;

/** A floor that warm water heats. The same floor can also cool (Tables 84 to 86). */
export interface OfficeHeatedFloor {
  readonly kind: 'HEATED_FLOOR';
  readonly ceilingBand: DhSingleJouleEmitterInput['ceilingBand'];
  readonly temporalControl: DhHeatingTemporalControl;
  /** Per_dos: the part of its heat, and of its cold, that is lost behind the floor (Eq. 795), from 0 to below 1. */
  readonly backLossFraction: number;
}

/** What summer comfort needs beside the building of the Bbio. The lamps stand with the rooms. */
export interface OfficeEquipment {
  readonly ventilation: OfficeVentilation;
  /** Omit where `heating` describes its own emitters: machines of the kinds 'AIR_TO_WATER_CIRCUITS' and 'REVERSIBLE_AIR_TO_AIR'. */
  readonly heatingEmitter?: OfficeHeatingEmitter | OfficeHeatedFloor;
  /** Heat stored over a week and over the year (§5.21.3.3). That over a day belongs to the group. */
  readonly slowInertia: Pick<DhGroupInertiaInput, 'sequential' | 'annual' | 'sequentialExchangeAreaRatio' | 'annualExchangeAreaRatio'>;
  readonly floorAboveGround: Length;
  readonly windExposure: InfiltrationScreeningDeclaration;
  /** Windows that a control opens and shuts, day and night (§5.13.3.1.3): the id for one with the default settings, or its own settings for each season (AMB-584). People open the others. Omit for none. In Th-B every window counts as opened by hand (p. 262). */
  readonly automaticWindows?: readonly (string | AutomaticWindow)[];
  /** Our rules for DH that official results suggest: `closest`, or some of them by name. Omit for the published method. */
  readonly comfortProfile?: ComfortProfile;
  /** The same for the use of energy and the Cep. The allowance for cooling in the Cep takes the DH, with the rules of `comfortProfile`. */
  readonly energyProfile?: EnergyProfile;
  /** Tanks for hot water, or none in the project. They give heat to the rooms. Omit for no such heat (AMB-390). */
  readonly hotWater?: OfficeHotWater;
  /** What heats the rooms. DH counts no hour with heating, but the losses of its warm pipes count for the season and warm the rooms. */
  readonly heating?: OfficeHeating;
  /** Lifts of these offices (§10.1), or those of the building with all zones that they serve, in the same words in every use (AMB-652). Omit for none. */
  readonly lifts?: readonly OfficeLift[] | LiftInstallation;
  /** Ceiling fans. They raise the temperature that people accept in the DH and use electricity in the Cep, but not in the Cep of a cooled group (AMB-659). Omit for none. */
  readonly ceilingFans?: readonly OfficeCeilingFan[];
  /** Car parks and bicycle parks of the project. Their light and fans count in Cep, by the share of the floor area (§§10.3 and 10.4). Omit for none. */
  readonly carParks?: CarParkInstallation;
  /** Solar panels on the building. They cover a part of every use of electricity, that of the appliances too, in the hour in which they make it (§13.4.3). Omit for none. */
  readonly photovoltaic?: BuildingPhotovoltaicInstallation;
  /** Omit for a start with 19 °C in the air, 18 °C in the mass and the humidity of the outdoor air (AMB-391). It has no effect left in summer. */
  readonly start?: OfficeStart;
}

/** °C at the start of the year. */
export interface OfficeStart { readonly airC: number; readonly surfaceC: number; readonly massC: number; readonly operativeC: number; readonly humidityKgPerKg: number }

export interface OfficeDhInput {
  readonly building: Building;
  readonly weather: AnnualWeatherData;
  readonly equipment: OfficeEquipment;
  /** What the group shares with the others of its zone. */
  readonly among?: AmongGroups;
}
export interface OfficeHour { readonly row: ComfortHour; readonly ventilation: OfficeVentilationResult }

/** 🔧 AMB-034 and AMB-391: the year starts with 19 °C in the air and 18 °C in the mass. The text prints 19 °C for groups in Table 19, and 18 °C for the slower masses (pp. 317 and 318). */
export const startOfRooms = (weather: AnnualWeatherData): OfficeStart =>
  ({ airC: 19, surfaceC: 19, massC: 18, operativeC: 19, humidityKgPerKg: Math.max(0, weather.getHour(0).humidityRatio) });
const NO_HEAT = { convective: watts(0), radiative: watts(0) };

/** How the heat reaches the rooms, from the emitters of the heating or from `heatingEmitter`. */
function emitterOfOffices({ heating, heatingEmitter }: Pick<OfficeEquipment, 'heating' | 'heatingEmitter'>) {
  if (heating?.kind === 'AIR_TO_WATER_CIRCUITS') return emittersOfCircuits(heating);
  if (heating?.kind === 'REVERSIBLE_AIR_TO_AIR') return emittersOfUnits(heating);
  if (heatingEmitter === undefined) throw new Error('officeEquipment.heatingEmitter: say how the heating gives its heat to the rooms.');
  return emitterOf(heatingEmitter);
}

/** The plant that the group has with other uses of the building, with the rules of homes for it (AMB-462). In the DH homes take ours for boilers only where these are the plant, and not behind a heat pump (AMB-691). */
function commonPlantOf({ heating, heatingEmitter: emitter, hotWater, comfortProfile }: OfficeEquipment, group: Building['zones'][number]['groups'][number], site: Building['location'], usage: UsageType, among: AmongGroups | undefined) {
  if (!among?.plant || !canBeCommon(heating)) return undefined;
  const generator = heating.kind === 'AIR_TO_WATER_CIRCUITS' ? undefined : generatorRulesOf(id => !isOfEnergyAlone(id) && usesDhRule(comfortProfile as DhComparisonProfile | undefined, id));
  return prepareOnCommonPlant({ heating, emitter, hotWater, usage }, group, site, among.plant, { generator });
}
const ENERGY_ALONE = ['WOOD_BOILER_LOSS_OF_2012', 'WOOD_BOILER_IN_USE_OF_2012', 'BOILER_ELECTRICITY_ON_ONE_LINE'] as const;
/** Rules of boilers that change what they use and not the DH. */
const isOfEnergyAlone = (id: string): id is typeof ENERGY_ALONE[number] => ENERGY_ALONE.some(one => one === id);

/** Eq. 2499 (p. 1389), p. 87 and §11.1 (AMB-061 and AMB-412): what the group asks of its generations in an hour, and the heat of its warm pipes for the next one. The season counts what the rooms would ask without it. Boilers also warm the rooms themselves, so they run through every hour (AMB-650). */
function warmSideOf({ heating, heatingEmitter }: OfficeEquipment, group: Building['zones'][number]['groups'][number], site: Building['location'], boilers: PreparedOfficeBoilers | undefined) {
  const heaters = heating && prepareOfficeHeating(heating, heatingEmitter, group, site, undefined, undefined, boilers), pipes = heaters?.pipes;
  const ofHour = ({ askedWh, inSeasonWh, airUnitWh, endHour, authorized, ...climate }: Omit<WarmWaterNeed, 'restarting'> & { readonly inSeasonWh: number; readonly endHour: number; readonly authorized: boolean }) => {
    // In the season `airUnitWh` already has what the coil of a unit takes for the rooms.
    const around = { ...climate, ...(authorized && { coilForRoomsWh: 0 }) };
    return pipes === undefined ? { seasonWh: inSeasonWh + airUnitWh, recovered: NO_HEAT }
    : { seasonWh: pipes({ ...around, askedWh: inSeasonWh, airUnitWh, restarting: false }).freshHeatWh, recovered: heaters?.warmsRoomsItself
      ? heaters.advance({ ...around, endHour, authorized, askedWh: wattHours(askedWh), airUnitWh, airUnitColdWh: 0, arriving: false, airDensity: 0, restarting: false, hotWaterTime: 0 }).recovered
      : pipes({ ...around, askedWh, airUnitWh, restarting: false }).recovered };
  };
  return { ofHour, bySuppliedAir: heaters?.bySuppliedAir };
}

interface WarmthAsked { readonly endHour: number; readonly climate: WeatherData; readonly authorized: boolean; readonly askedWh: WattHours; readonly inSeasonWh: number; readonly coils: Pick<WarmWaterNeed, 'airUnitWh' | 'airUnits'>; readonly air: { readonly mean: Kelvin; readonly end: Kelvin } }
/** What gives the group its heat and its hot water: equipment of its own, or the plant that it has with other uses. It keeps the state of the water from one hour to the next. */
function prepareWarmth(equipment: OfficeEquipment, group: Building['zones'][number]['groups'][number], site: Building['location'], usage: UsageType, among: AmongGroups | undefined, takes: (id: DifferenceOf<'dh'>) => boolean, first: WeatherData) {
  const boilers = boilersOf(equipment.heating, group.id, generatorRulesOf(id => !isOfEnergyAlone(id) && takes(id))), common = commonPlantOf(equipment, group, site, usage, among), warmSide = warmSideOf(equipment, group, site, boilers);
  const declared = equipment.hotWater, own = declared === undefined || common?.makesHotWater || (takes('NO_ASSUMED_HOT_WATER') && isAssumed(declared)) ? undefined : prepareOfficeHotWater(declared, group, 'TH_D', equipment.heating, usage, among, false, boilers);
  let water = own ? own.start(first) : common?.makesHotWater ? common.start(first) : undefined;
  return {
    bySuppliedAir: warmSide.bySuppliedAir,
    fromWater: () => water?.recovered ?? NO_HEAT,
    *hour({ endHour, climate, authorized, askedWh, inSeasonWh, coils, air }: WarmthAsked) {
      if (own && water) water = (yield* hotWaterHour(own, endHour, climate, air, water, { heating: authorized, cooling: false })).next;
      const around = { authorized, askedWh, ...coils, outdoorC: climate.temperature, indoorC: kelvinToCelsius(air.mean) }, warm = warmSide.ofHour({ ...around, endHour, inSeasonWh });
      if (!common) return warm;
      const { heat, drawn } = yield* common.hour({ endHour, climate, air, water, need: { ...around, restarting: false } });
      if (drawn) water = drawn.next;
      return { seasonWh: warm.seasonWh, recovered: heat.recovered };
    } };
}

const firstSlowNode = (parameters: DhAdditionalInertiaParameters, kind: DhAdditionalInertiaKind): DhAdditionalInertiaStepInput =>
  parameters.capacityDifference === 0 && parameters.conductanceDifference === 0 ? { kind: 'INACTIVE' }
    : { kind: 'ACTIVE', previousTemperature: DH_ADDITIONAL_INERTIA_INITIAL_TEMPERATURE, historyMean: initialDhAdditionalInertiaHistoryMean(kind) };

type OfficeDhRecording = Pick<ComfortRecording, 'observeBays'> & { readonly onHour?: (hour: OfficeHour) => void };
/** The count of the year, and the air of the rooms at its end, which other groups of the zone may need. */
export interface OfficeDhYear { readonly count: ReturnType<ReturnType<typeof createGroupDhAccumulator>['finish']>; readonly endAir: Kelvin }

/** The year of offices or teaching that are the only group of their zone. */
export const calculateOfficeDhYear = (input: OfficeDhInput, recording?: OfficeDhRecording) => yearAlone(officeDhYear(input, recording)).count;

/** The year of one group of offices. It stops in every hour at the balance of the air of its zone (AMB-481). */
export function* officeDhYear({ building: actual, weather, equipment, among }: OfficeDhInput, recording?: OfficeDhRecording): GroupYear<OfficeDhYear> {
  const group = requireOffice(actual), groupId = group.id, building = withoutCooling(actual), zone = building.zones[0];
  const inertia: DhGroupInertiaInput = { ...equipment.slowInertia, area: group.area,
    daily: { inertiaClass: group.inertiaClass, ...(group.customInertia ? { customInertia: group.customInertia } : {}) } };
  const resolved = resolveDhGroupInertia(inertia);
  const { nbHOccRef, hourlyControls } = prepareResidentialDhHourlyControls({ mode: SimulationMode.TH_D, weather, temperatureBasis: 'SITE_CORRECTED', zone, groupId });
  const profile = officeProfile('dh', equipment.comfortProfile), takes = (id: DifferenceOf<'dh'>) => usesDhRule(profile, id);
  const density = densityWithoutHumidity(takes('AIR_DENSITY_WITHOUT_HUMIDITY')), takesUnitMass = takes('DOUBLE_FLOW_AIR_MASS');
  const season = new SeasonAuthorizationThD({ topology: 'ISOLATED_DIRECT_ELECTRIC_GROUP', areaM2: group.area, nbHOccRef, hourlyControls,
    runningMeanC: runningMeanByDay(weather.data.map<number>(row => row.temperature), 0), seasonHour: dhSeasonHour(profile) });
  const integrator = new ModuleIntegrator(building, weather, undefined, CalculationMode.TH_D, profile);
  const windows = openingWindows(building.envelope.windows, groupId);
  const openings = prepareDhBayOpenings(building, windows === 'NONE' ? 'NONE' : { ...windows, initialTemperatureOnlyRatios: windows.bayIds.map(bayId => ({ bayId, ratio: 0 })) },
    { ...windowHypotheses(takes('WINDOWS_AT_SETPOINT'), takes), ...openingHypotheses(takes) }, equipment.automaticWindows);
  const rooms = prepareOfficeRooms(building, resolved, equipment, takes('ROOF_LEAK_AT_ZONE_HEIGHT'));
  const ventilation = prepareOfficeVentilation(equipment.ventilation, unitRules(takes)), use = useScenario(zone.usage);
  const emitter = emitterOfOffices(equipment), warmth = prepareWarmth(equipment, group, building.location, zone.usage, among, takes, weather.getHour(0));
  const fansOfHour = officeFans(equipment.ceilingFans, zone, group, resolved.dailyCapacityPerArea);

  const from = equipment.start ?? startOfRooms(weather);
  let state = { air: celsiusToKelvin(celsius(from.airC)), resolution: celsiusToKelvin(celsius(from.surfaceC)), mass: celsiusToKelvin(celsius(from.massC)) };
  let humidity: Parameters<typeof calculateDhMoistureHour>[0]['previous']['humidity'] = kilogramsPerKilogram(from.humidityKgPerKg);
  let operative = celsiusToKelvin(celsius(from.operativeC)), neededBefore = false, pipeHeat: { readonly convective: number; readonly radiative: number } = NO_HEAT;
  const slowHistory = new DhAdditionalInertiaHistory({ groupId, initialDailyMass: state.mass, rule: usesDhRule(profile, 'SLOW_STORAGE_STANDS_STILL') ? 'OWN_HYPOTHESIS:SLOW_STORAGE_STANDS_STILL' : undefined });
  let slow = { sequential: firstSlowNode(resolved.sequential, 'sequential'), annual: firstSlowNode(resolved.annual, 'annual') };
  const nextSlowNode = (result: DhAdditionalInertiaStepResult, kind: DhAdditionalInertiaKind, endHour: number): DhAdditionalInertiaStepInput =>
    result.kind === 'INACTIVE' ? { kind: 'INACTIVE' } : { kind: 'ACTIVE', previousTemperature: result.finalTemperature, historyMean: slowHistory.getHistoryMean(kind, endHour) };
  const dayMaximum = new DhOperativeDayMaximum({ groupId, endsAt21Utc: usesDhRule(profile, 'SHUTTER_DAY_ENDS_AT_21_UTC') });
  const accumulator = createGroupDhAccumulator({ mode: SimulationMode.TH_D, groupId });

  /** The sun through walls and windows with the season, and all gains with their ways. */
  const gainsOf = (iteration: number, previousDayMaxOperativeC: ReturnType<typeof dayMaximum.advance>) => {
    const climate = weather.getHour(iteration), control = hourlyControls[iteration];
    const authorization = season.getAuthorization(), saisonGpm = saisonGpmFromSeasonType(authorization.seasonType);
    integrator.setDhPrevDayMaxOperative(iteration + 1, new Map([[groupId, previousDayMaxOperativeC]]));
    integrator.setPrevHourOperative(new Map([[groupId, kelvinToCelsius(operative)]]));
    const solar = integrator.calculateSolarGains(iteration, climate, new Map([[groupId, saisonGpm]]), { endHour: iteration + 1,
      adaptiveComfortPeriod: control.adaptivePeriod, rollingOutdoorTemperature: control.rollingOutdoorTemperatureKelvin },
    { observeBays: recording?.observeBays?.(iteration) === true }).byGroup.get(groupId)!;
    const ofWater = warmth.fromWater(), other = { convective: watts(ofWater.convective + pipeHeat.convective), radiative: watts(ofWater.radiative + pipeHeat.radiative) };
    return { climate, control, authorization, solar, other, shutterControl: { previousDayMaxOperativeC, saisonGpm }, heatingAuthorized: authorization.heatingAuthorized, ...rooms.routeGains(iteration, integrator, solar, other) };
  };

  for (let iteration = 0; iteration < weather.data.length; iteration++) {
    const endHour = iteration + 1, previousDayMax = dayMaximum.advance({ groupId, endHour, previous: { endHour: iteration, operativeTemperature: operative } });
    const gains = gainsOf(iteration, previousDayMax);
    const { climate, control, authorization, solar } = gains, { dayOfYear, hourOfDay } = scenarioTime(iteration);
    const outdoor = celsiusToKelvin(climate.temperature), previousAir = createBbioInternalAirState(kelvinToCelsius(state.air), bbioCalculatedWater(humidity), density), externalAir = createWeatherExternalAirState(climate, density);
    const openingExchange = openings?.advance({ groupId, endHour, previousOperative: { endHour: iteration, temperature: operative }, previousAir: { endHour: iteration, temperature: state.air },
      outdoorTemperature: outdoor, windSpeed: metersPerSecond(climate.windSpeed), legalHour: hourOfDay, occupied: control.zoneOccupied,
      isHeatingSeasonWithoutCooling: authorization.heatingAuthorized && !authorization.coolingAuthorized, occupiedCoolingSetpoint: control.occupiedCoolingSetpointKelvin,
      controlSeason: controlSeasonOf(authorization), rawComfortLimit: control.rawComfortTemperatureKelvin, adaptiveComfortPeriod: control.adaptivePeriod,
      pm1Closures: openings.protectedBays.map(bay => integrator.getDhProtectedRprot(endHour, groupId, bay)) });
    const now = { hour: endHour, externalAir, previousAir, previousOperativeC: kelvinToCelsius(operative), inUse: use.isVentilated(dayOfYear, hourOfDay),
      legalHour: hourOfDay, heatingSeason: authorization.heatingAuthorized, coolingSeason: authorization.coolingAuthorized, neededBefore, takesUnitMass };
    const air = ventilation.advance(now, yield* groupsOfUnits(ventilation.onUnits(now)));
    const airHour = { hour: endHour, climate, externalAir, previousAir, ventilation: air, throughWindowsKgPerS: openingExchange?.massFlowKgPerS ?? 0 }, balance = yield* airOfHour(rooms.requestAir(airHour));
    const { flow, heatCapacityFlow, enteringAirCorrectionW, residualKgPerS, moist } = rooms.enteringAir(airHour, balance);
    // The fans follow the hour before, and what they used then warms the air now.
    const moved = fansOfHour({ endHour, inSeason: control.adaptivePeriod, occupied: control.zoneOccupied, coolingSetpoint: control.occupiedCoolingSetpointKelvin, comfortLimit: control.rawComfortTemperatureKelvin, operative, rooms: state });
    const heating = calculateDhSingleEmitterHeatingStep({ emitter, heatingSetpoint: control.heatingSetpointKelvin, restart: { kind: 'NOT_APPLICABLE_TH_D' }, effectiveHeatingAuthorized: authorization.heatingAuthorized,
      thermal: { mode: SimulationMode.TH_D, groupId, endHour, airConditioning: 'DISABLED', inertia, previousDailyState: { endHour: iteration, ...state }, sequential: slow.sequential, annual: slow.annual,
        externalTemperature: outdoor, externalConductances: { Hgei: wattsPerKelvin(heatCapacityFlow), Hges: gains.Hges, ...rooms.massSource },
        baseFluxes: { φi: watts(gains.airW + moved.heatW + enteringAirCorrectionW), φs: gains.surfaceW, φmq: gains.massW, φsl: watts(solar.fs2 + solar.ftvc), φsh: solar.envelopeRadiation } } });
    const waterAtFirst: DhMoistureHourInput = { groupId, endHour, previous: { groupId, endHour: iteration, humidity }, volume: group.volume, previousAirDensity: densityWithVapour(previousAir),
      inlets: moist, internalProductionKgPerS: moistureOf(zone, group, dayOfYear, hourOfDay), dehumidification: 'NONE' };
    // In Th-D the water of the rooms keeps the air of the first calculation, also where the unit then heats them (AMB-658).
    const { coils, electricCoilsWh } = afterRooms(ventilation, air, now, warmth, { heatWh: heating.emitterEnergyRequest, coldWh: 0, meanC: kelvinToCelsius(heating.thermal.meanTemperatures.air) }, waterAtFirst), moisture = calculateDhMoistureHour(waterAtFirst);
    const { finalState } = heating.thermal;
    state = { air: finalState.air, resolution: finalState.resolution, mass: finalState.mass };
    humidity = moisture.endpoint.humidity;
    operative = heating.operativeTemperature;
    neededBefore = heating.emitterEnergyRequest > 0;
    slowHistory.push({ groupId, endHour, dailyMass: state.mass });
    if (endHour < weather.data.length) slow = { sequential: nextSlowNode(heating.thermal.sequential, 'sequential', endHour + 1), annual: nextSlowNode(heating.thermal.annual, 'annual', endHour + 1) };
    const dh: GroupDhHour = { endHour, operativeTemperature: operative, correctedComfortTemperature: kelvin(control.rawComfortTemperatureKelvin + moved.comfortCorrectionK),
      zoneOccupied: control.zoneOccupied, adaptiveComfortPeriod: control.adaptivePeriod };
    const contribution = accumulator.add(dh), need = heating.ungatedEmitterEnergyRequest;
    const warm = yield* warmth.hour({ endHour, climate, authorized: authorization.heatingAuthorized, askedWh: heating.emitterEnergyRequest, inSeasonWh: need, coils, air: { mean: heating.thermal.meanTemperatures.air, end: state.air } });
    pipeHeat = warm.recovered;
    season.pushHour({ iteration, occupied: control.zoneOccupied, thetaOpZeroPowerC: heating.thermal.behaviorLine.thetaSd0, qSysChWh: warm.seasonWh + electricCoilsWh });
    recording?.onHour?.({ ventilation: air, row: comfortHour({ ...gains, legalHour: hourOfDay, openingExchange },
      { injectedRecoveredHeat: gains.other, heating, moisture, airflow: flow, heatCapacityFlow, enteringAirCorrectionW, pressureResidualKgPerS: residualKgPerS, ...moved.ofComfort, ...(balance.fromGroups && { fromGroups: balance.fromGroups }) }, dh, contribution, need, moved.fan) });
  }
  return { count: accumulator.finish(), endAir: state.air };
}
