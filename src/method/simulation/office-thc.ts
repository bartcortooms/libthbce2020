/**
 * The energy that one group of offices or teaching uses in a year: heating, cooling, hot water, lamps and fans, and the appliances beside them.
 * @source ✅ Annexe III, calculation Th-C. The parts of the hour are those of the year of a home (residential-thc-hour.ts): the season of the group and that of
 * its equipment from the next day, the restart after an absence (§8.5), the heaters (§8.1 and §8.18) and hot water (§9.5 to §9.10).
 * What differs is the timetable, the installed lamps and the ventilation. Interpretations: AMB-385 to AMB-389, AMB-396 to AMB-398 AMB-415 to AMB-417, AMB-489 and AMB-490.
 */
import { UsageType, type Building } from '../core/building/types.js';
import { HOURS_PER_YEAR, scenarioTime } from '../core/calendar/conventional-calendar.js';
import type { AnnualWeatherData, WeatherData } from '../core/climate/types.js';
import type { PlantRequest } from '../core/thermal-model/zones-on-one-plant.js';
import type { AnnexEdition } from '../core/regulatory/annex-edition.js';
import { hasSummer, useScenario, type UseWithSummer } from '../core/internal-gains/use-scenarios.js';
import { DhOperativeDayMaximum } from '../core/solar/dh-manual-shutter.js';
import { saisonGpmFromSeasonType } from '../core/solar/gpm-control.js';
import { calculateDryingOfRooms } from '../core/thermal-model/air-drying.js';
import { bbioCalculatedWater, calculateDhMoistureHour, type DhMoistureHourInput, type DhMoistureHourResult } from '../core/thermal-model/dh-moisture.js';
import { calculateThCHeatingStep, resolveThCDailyInertia } from '../core/thermal-model/thc-heating-step.js';
import { createBbioInternalAirState, createWeatherExternalAirState, densityWithoutHumidity, densityWithVapour } from '../core/ventilation/air-state.js';
import { controlSeasonOf, prepareThCBayOpenings } from '../core/ventilation/dh-bay-opening.js';
import { hasCoil, prepareOfficeVentilation, roomCoilsOf, unitsOf, type OfficeBalancedUnit, type OfficeVentilationHour, type OfficeVentilationResult, unitRules, warmthOfCoils } from '../core/ventilation/office-ventilation.js';
import { CalculationMode } from '../utils/constants.js';
import { celsius, celsiusToKelvin, kelvinToCelsius, kilogramsPerKilogram, metersPerSecond, squareMeters, watts, wattsPerKelvin, type Celsius, type Kelvin } from '../utils/units.js';
import { generatorRulesOf, usesEnergyRule, type EnergyComparisonProfile } from './energy-comparison.js';
import { officeProfile, type DifferenceOf } from './official-differences.js';
import { openingHypotheses, windowHypotheses } from '../core/ventilation/opening-hypotheses.js';
import { ModuleIntegrator } from './module-integrator.js';
import { startOfRooms, type OfficeEquipment } from './office-dh.js';
import { boilersOf, NO_HEAT, prepareOfficeHeating, type OfficeHeating, type OfficeHeatingHour, type OfficeHeatingNeed, type PreparedOfficeHeating } from './office-heating.js';
import { canBeCommon, prepareOnCommonPlant, type CommonHeating, type HourOnPlant } from './office-common-plant.js';
import { hotWaterHour, leaveOutAssumed, prepareOfficeHotWater, type OfficeHotWaterHour, type OfficeHotWaterState } from './office-hot-water.js';
import { liftsOfGroup } from './office-lifts.js';
import type { OfficeSuppliedAir } from './office-circuits.js';
import { askOfHeaters, type AmongGroups, type PlantOfOfficesRequest } from './shared-plant-of-offices.js';
import { airOfHour, groupsOfUnits, yearAlone, type GroupYear } from './shared-zone-dh.js';
import { moistureOf, openingWindows, prepareOfficeRooms, requireOffice, withoutCooling } from './office-hour.js';
import { thcBayHeatingSeasonWithoutCooling } from './residential-thc-hour.js';
import { calculateThCCoolingRelaunch, calculateThCHeatingRelaunch, ResidentialThCSeason, resolveThCHeatingProgramming, type SharedGenerationSeason, THC_COOLING_RELAUNCH_SENTINEL_C, type ThCTimetable } from './thc-hourly-controls.js';

/** Wh of electricity by use, the heat from a network, and the gas or wood of boilers for the rooms and for hot water. */
export interface OfficeUses { readonly heating: number; readonly cooling: number; readonly hotWater: number; readonly lighting: number; readonly ventilation: number; readonly pumps: number; readonly lifts: number; readonly appliances: number; readonly networkHeat: number; readonly fuelForHeating: number; readonly fuelForHotWater: number }
export interface OfficeEnergyHour {
  readonly hour: number;
  readonly uses: OfficeUses;
  readonly heatingSeason: boolean;
  /** The heating starts again. The pipes, fans and heaters also count a restart of the cooling (Eq. 848). */
  readonly restarting: boolean;
  readonly heatingAskedWh: number;
  readonly heatingGivenWh: number;
  readonly coolingSeason: boolean;
  /** Cold, 0 or more: what the rooms ask, and what the machine gives, with the losses of the pipes. */
  readonly coolingAskedWh: number;
  readonly coolingGivenWh: number;
  /** What the coil of the ventilation unit asks for the supplied air. It is not in `heatingAskedWh`. */
  readonly suppliedAirAskedWh: number;
  /** The same for its cold coil, 0 or more. It is not in `coolingAskedWh`. */
  readonly suppliedAirColdAskedWh: number;
  readonly hotWater: ReturnType<ReturnType<typeof prepareOfficeHotWater>['advance']>;
  readonly unitRuns: boolean;
  /** In an hour in which the ventilation unit heats or cools the rooms: the part of the hour for which it does so, the need of the rooms that it meets, and the temperature of its air behind the coil (AMB-658). */
  readonly roomsByUnit?: { readonly timeShare: number; readonly heatWh: number; readonly coldWh: number; readonly warmAirC?: number; readonly coldAirC?: number };
  readonly end: { readonly airC: number; readonly massC: number; readonly operativeC: number };
}

/** °C and hours of a use, for the season and the restart. The state of its setpoints is that of the heating, or of the cooling for its restart. */
export function officeTimetable(usage: UseWithSummer = UsageType.OFFICE, service: 'heatingState' | 'coolingState' = 'heatingState'): ThCTimetable {
  const use = useScenario(usage), { heating, cooling } = use.normalSetpoints();
  return { referenceWeekOccupiedHours: use.occupiedHoursOfWeek(), heatingC: heating, coolingC: cooling,
    at(iteration) {
      // After the last hour of the year comes the first one again (AMB-398).
      const { dayOfYear, hourOfDay } = scenarioTime(iteration % HOURS_PER_YEAR);
      return { selector: use[service](dayOfYear, hourOfDay), occupied: use.isOccupied(dayOfYear, hourOfDay), heating: use.heatingSetpoint(dayOfYear, hourOfDay), cooling: use.coolingSetpoint(dayOfYear, hourOfDay) };
    } };
}

/** Refuses equipment whose use of energy is not calculated. */
export function requireOfficeEnergy(actual: Building, { heating, hotWater, ventilation }: OfficeEquipment) {
  const group = requireOffice(actual, 'Cep');
  if (heating === undefined || hotWater === undefined) throw new Error('The Cep of offices needs their heating and their hot water.');
  const cooling = 'cooling' in heating ? heating.cooling : undefined, cooled = actual.zones[0].isCooled;
  if (cooled && cooling === undefined) throw new Error("The Cep of cooled offices is calculated only for machines of the kind 'AIR_TO_WATER', 'AIR_TO_WATER_CIRCUITS' or 'REVERSIBLE_AIR_TO_AIR' with their cooling: give officeEquipment.heating.cooling.");
  if (!cooled && cooling !== undefined) throw new Error('officeEquipment.heating.cooling cools the offices, but the building says that they are not cooled (isCooled).');
  if ((heating.kind === 'AIR_TO_WATER') !== (hotWater.kind === 'TANK_OF_THE_MACHINE')) throw new Error("A machine of the kind 'AIR_TO_WATER' also makes the hot water, and no other does: give officeEquipment.hotWater of the kind 'TANK_OF_THE_MACHINE' beside it.");
  const withCoils = unitsOf(ventilation).filter(hasCoil);
  if (withCoils.length > 1) throw new Error('The Cep is calculated when a coil warms or cools the air of one ventilation unit of the group. Each unit has pipes of its own to its coils (AMB-573).');
  const [unit] = withCoils;
  if (unit?.sharedAs !== undefined && unit.recirculation?.coils !== undefined) throw new Error('The Cep is not calculated when a ventilation unit that several groups share heats or cools the rooms with its air. Its pipes carry the heat for all of its groups (AMB-658).');
  requireCoilCircuits(unit, heating);
  return { group, heating, hotWater };
}

/** AMB-658: the rooms say that the unit heats or cools them, and then it has the coil for it. */
function requireSuppliedAir(unit: OfficeBalancedUnit | undefined, heating: OfficeHeating) {
  const blown = heating.kind === 'AIR_TO_WATER_CIRCUITS' ? heating.emitters.filter(({ kind }) => kind === 'SUPPLIED_AIR') as readonly OfficeSuppliedAir[] : [], coils = unit === undefined ? {} : roomCoilsOf(unit);
  for (const side of ['heating', 'cooling'] as const) {
    if (blown.some(emitter => emitter[side] !== undefined) !== (coils[side] !== undefined)) {
      throw new Error(`A ventilation unit that gives the rooms their ${side} needs both sides of it: give recirculation.coils.${side} in officeEquipment.ventilation.unit, and an emitter of the kind 'SUPPLIED_AIR' with ${side} in officeEquipment.heating of the kind 'AIR_TO_WATER_CIRCUITS' (AMB-658).`);
    }
  }
}
/** Each coil in the ventilation unit gets its water from a circuit, and each circuit has its coil. */
function requireCoilCircuits(unit: OfficeBalancedUnit | undefined, heating: OfficeHeating) {
  requireSuppliedAir(unit, heating);
  const { heating: warmRooms, cooling: coldRooms } = unit ? roomCoilsOf(unit) : {}, isWarm = (unit?.preheating ?? unit?.frostProtection ?? warmRooms) !== undefined, isCold = (unit?.precooling ?? coldRooms) !== undefined;
  const several = heating.kind === 'AIR_TO_WATER_CIRCUITS' ? heating.airUnit ?? {} : {}, water = (heating.kind === 'HEAT_NETWORK' || heating.kind === 'BOILER') && heating.airUnit !== undefined;
  if (isWarm !== (water || several.warm !== undefined)) {
    throw new Error('A coil that warms the air of the ventilation unit needs a circuit of warm water: give preheating, frostProtection or recirculation.coils.heating in officeEquipment.ventilation.unit together with officeEquipment.heating.airUnit.');
  }
  if (isCold !== (several.cold !== undefined)) throw new Error('The cold coil of the ventilation unit needs a circuit of cold water: give officeEquipment.ventilation.unit.precooling or recirculation.coils.cooling, and officeEquipment.heating.airUnit.cold together.');
}

/** The states of the setpoints in this hour and the next six. */
const statesAhead = ({ at }: ThCTimetable, iteration: number) => Array.from({ length: 7 }, (_, offset) => at(iteration + offset).selector);

/** The restart of the cooling and the setpoints with it for the thermal step (Eqs. 800, 841 and 847), hour by hour. Eqs. 410 and 411: passive cooling has a season in offices without cooling too. */
function coolingControl(cooling: PreparedOfficeHeating['cooling'], season: ResidentialThCSeason, timetable: ThCTimetable) {
  let target: Celsius = celsius(THC_COOLING_RELAUNCH_SENTINEL_C);
  return (iteration: number) => {
    if (cooling === undefined) return { authorized: false, ofUnit: { coolingSeason: season.inSeasonAsIfCooled() }, restarting: false, ofRooms: {}, askOf: () => undefined };
    const { authorized } = season.effectiveCoolingForNextHour(), scenarioLookahead = statesAhead(timetable, iteration);
    const restart = calculateThCCoolingRelaunch({ endHour: iteration + 1, programming: cooling.programming, effectiveCoolingAuthorized: authorized, previous: { endHour: iteration, target }, scenarioLookahead }, timetable);
    target = restart.target;
    return { authorized, ofUnit: { coolingSeason: authorized, ownCoolingSeason: season.getAuthorization().coolingAuthorized }, restarting: restart.active, askOf: (askedWh: number) => ({ askedWh, authorized }), ofRooms: { cooling: { emitter: cooling.emitter, coolingSetpoint: celsiusToKelvin(timetable.at(iteration).cooling), restartCoolingSetpoint: celsiusToKelvin(target), effectiveCoolingAuthorized: authorized } } };
  };
}

/** The gas or wood of boilers, 0 for other equipment. */
const fuelsOf = (rooms: { readonly fuelWh?: number }, water: { readonly fuelWh?: number }) => ({ fuelForHeating: rooms.fuelWh ?? 0, fuelForHotWater: water.fuelWh ?? 0 });

const NOTHING_OWED = { heat: false, cold: false };
/** What the coils of the ventilation units ask for in the hour, Wh. */
const coilsOf = ({ units }: OfficeVentilationResult) =>
  ({ airUnitWh: warmthOfCoils({ units }), airUnitColdWh: units.reduce((sum, { precoolingW }) => sum + precoolingW, 0) });
/** What the unit asks of its coils and its fans use, and the water that comes in, after the balance of the rooms when it heats or cools them (§6.3.3.5). */
function afterRooms(ventilation: ReturnType<typeof prepareOfficeVentilation>, supplied: OfficeVentilationResult, now: OfficeVentilationHour, heaters: PreparedOfficeHeating, rooms: { readonly heatWh: number; readonly coldWh: number; readonly meanC: number }, water: DhMoistureHourInput, owed: OfficeHeatingHour['owed'] = NOTHING_OWED) {
  const asked = { ...coilsOf(supplied), fansW: supplied.fansW, water, byUnit: {} as Pick<OfficeEnergyHour, 'roomsByUnit'> }, { bySuppliedAir } = heaters;
  if (bySuppliedAir === undefined) return asked;
  // The water of the rooms with the air of the first calculation gives their mean humidity (p. 388).
  const meanHumidity = (water.previous.humidity + calculateDhMoistureHour(water).endpoint.humidity) / 2;
  const heatWh = bySuppliedAir.heat * rooms.heatWh, coldWh = bySuppliedAir.cold * rooms.coldWh, done = ventilation.work(supplied, now, { heatWh, coldWh, meanC: rooms.meanC, meanHumidity }, owed);
  if (done === undefined) return asked;
  // A unit that stood still in the first calculation, as in an empty hour without any flow, has no inlet yet.
  const first = water.inlets.find(({ id }) => id === 'supply') ?? { id: 'supply', massFlowKgPerS: 0, humidityKgPerKg: 0 }, massFlowKgPerS = first.massFlowKgPerS + done.moreAirKgPerS;
  const inlets = [...water.inlets.filter(({ id }) => id !== 'supply'), ...(massFlowKgPerS > 0 ? [{ ...first, massFlowKgPerS, humidityKgPerKg: (first.massFlowKgPerS * first.humidityKgPerKg + done.moreWaterKgPerS) / massFlowKgPerS }] : [])];
  const { timeShare, warm, cold } = done, roomsByUnit = { timeShare, heatWh, coldWh, ...(warm && { warmAirC: warm.behindCoilC }), ...(cold && { coldAirC: cold.behindCoilC }) };
  return { airUnitWh: done.heatW + done.frostW, airUnitColdWh: done.coldW, fansW: done.fansW, water: { ...water, inlets }, byUnit: { roomsByUnit } };
}
const arrives = (timetable: ThCTimetable, iteration: number) => iteration > 0 && timetable.at(iteration).occupied && !timetable.at(iteration - 1).occupied;

export interface OfficeEnergyInput { readonly building: Building; readonly weather: AnnualWeatherData; readonly equipment: OfficeEquipment; /** Omit for that of 2026. */ readonly edition?: AnnexEdition; /** What the group shares with the others of its zone. */ readonly among?: AmongGroups }
/** The use of energy in the year, and the air of the rooms at its end, which other groups of the zone may need. */
export interface OfficeEnergyYear { readonly uses: OfficeUses; readonly endAir: Kelvin }

/** The year of offices or teaching that are the only group of their zone. */
export const calculateOfficeEnergyYear = (input: OfficeEnergyInput, onHour?: (hour: OfficeEnergyHour) => void): OfficeUses => yearAlone(officeEnergyYear(input, onHour)).uses;

function usageOf({ zones: [{ usage }] }: Building): UseWithSummer {
  if (!hasSummer(usage)) throw new Error('The energy of this use is not calculated.');
  return usage;
}

const seasonOf = (area: number, { data }: AnnualWeatherData, cooled: boolean, profile: ReturnType<typeof officeProfile>, timetable: ThCTimetable, shared: SharedGenerationSeason | undefined) =>
  new ResidentialThCSeason(area, [], 0, cooled ? 'COOLED' : 'UNCOOLED', data.map<number>(row => row.temperature), shared,
    usesEnergyRule(profile, 'EQUIPMENT_FOLLOWS_AT_ONCE') ? 'OWN_HYPOTHESIS:EQUIPMENT_FOLLOWS_AT_ONCE' : undefined, timetable,
    usesEnergyRule(profile, 'SEASON_AT_8_UTC') ? 'OWN_HYPOTHESIS:SEASON_AT_8_UTC' : undefined, undefined, undefined, usesEnergyRule(profile, 'HEATING_START_SUM') ? 'OWN_HYPOTHESIS:HEATING_START' : undefined);

/** The hour of the rooms for what serves them, before it is known how long a machine makes hot water. */
type NeedOfRooms = Omit<OfficeHeatingNeed, 'hotWaterTime' | 'all'>;
/** What heats the rooms and makes the hot water of a group: its own equipment, or a plant that also serves other uses (AMB-462). */
function prepareServices({ heating, heatingEmitter: emitter, hotWater, energyProfile }: OfficeEquipment, group: ReturnType<typeof requireOfficeEnergy>['group'], site: Building['location'], usage: UseWithSummer, profile: ReturnType<typeof officeProfile>, among: AmongGroups | undefined) {
  const takes = (id: DifferenceOf<'cep'>) => usesEnergyRule(profile, id), plant = canBeCommon(heating) ? among?.plant : undefined, leftOut = leaveOutAssumed(takes('NO_ASSUMED_HOT_WATER'), hotWater!);
  // All uses follow the same plant, so it takes the rules of homes.
  const ofPlant = (id: DifferenceOf<'cep'>) => usesEnergyRule(energyProfile as EnergyComparisonProfile | undefined, id);
  const common = plant && prepareOnCommonPlant({ heating: heating as CommonHeating, emitter, hotWater, usage }, group, site, plant, generatorRulesOf(ofPlant), ofPlant('TANK_REFILLED_COLD') ? 'OWN_HYPOTHESIS:TANK_REFILLED_COLD' : undefined);
  const boilers = common ? undefined : boilersOf(heating, group.id, generatorRulesOf(takes));
  const heaters: PreparedOfficeHeating = common?.heaters ?? prepareOfficeHeating(heating!, emitter, group, site, among, takes('STANDBY_OF_COOLING_MODE') ? 'OWN_HYPOTHESIS:STANDBY_OF_COOLING_MODE' : undefined, boilers);
  const water = common?.makesHotWater ? undefined : prepareOfficeHotWater(hotWater!, group, 'TH_C', heating, usage, among, takes('TANK_ROOM_20C'), boilers);
  return { heaters, sharedSeason: among?.plant?.season,
    start: (firstHour: WeatherData) => water ? leftOut.state(water.start(firstHour)) : common!.start(firstHour),
    *hour(now: Pick<HourOnPlant, 'climate' | 'air'> & { readonly water: OfficeHotWaterState }, need: NeedOfRooms): Generator<PlantOfOfficesRequest | PlantRequest, { readonly drawn: OfficeHotWaterHour; readonly heat: OfficeHeatingHour }, unknown> {
      const { endHour, authorized, askedWh } = need, apart = water && leftOut.hour(yield* hotWaterHour(water, endHour, now.climate, now.air, now.water, { heating: authorized, cooling: need.cooling?.authorized ?? false }));
      if (common) {
        const { heat, drawn } = yield* common.hour({ ...now, endHour, need });
        return { heat, drawn: apart ?? drawn! };
      }
      const all = yield* askOfHeaters(heaters, { askedWh, on: authorized }, now.air.end);
      return { drawn: apart!, heat: heaters.advance({ ...need, hotWaterTime: apart!.hotWaterTime, ...all }) };
    } };
}

/** The year of one group. It stops in every hour at the balance of the air of its zone, and before that at a ventilation unit that it shares (AMB-490). */
export function* officeEnergyYear({ building: actual, weather, equipment, edition, among }: OfficeEnergyInput, onHour?: (hour: OfficeEnergyHour) => void): GroupYear<OfficeEnergyYear> {
  const { group, heating: declared } = requireOfficeEnergy(actual, equipment), groupId = group.id, building = actual.zones[0].isCooled ? actual : withoutCooling(actual), usage = usageOf(building);
  const use = useScenario(usage), timetable = officeTimetable(usage), profile = officeProfile('cep', equipment.energyProfile), takes = (id: DifferenceOf<'cep'>) => usesEnergyRule(profile, id);
  const density = densityWithoutHumidity(takes('AIR_DENSITY_WITHOUT_HUMIDITY')), takesUnitMass = takes('DOUBLE_FLOW_AIR_MASS');
  const inertia = { id: groupId, area: squareMeters(group.area), inertiaClass: group.inertiaClass, ...(group.customInertia ? { customInertia: group.customInertia } : {}) };
  const { programming } = resolveThCHeatingProgramming({ kind: declared.restart, exteriorBaseTemperature: { kind: 'SOURCE_DEPARTMENT_ALTITUDE' } }, building.location);
  const services = prepareServices(equipment, group, building.location, usage, profile, among), { heaters, sharedSeason } = services;
  const season = seasonOf(group.area, weather, heaters.cooling !== undefined, profile, timetable, sharedSeason), coolingOf = coolingControl(heaters.cooling, season, officeTimetable(usage, 'coolingState'));
  const integrator = new ModuleIntegrator(building, weather, undefined, CalculationMode.TH_C, undefined, undefined, undefined, profile), rooms = prepareOfficeRooms(building, resolveThCDailyInertia(inertia), equipment);
  const windows = openingWindows(building.envelope.windows, groupId);
  const openings = prepareThCBayOpenings(building, windows, { endHour: 0, states: windows === 'NONE' ? [] : windows.bayIds.map(bayId => ({ groupId, bayId, endHour: 0, interval: { lower: 0, upper: 0 } })) }, { ...windowHypotheses(false, takes), ...openingHypotheses(takes) }, equipment.automaticWindows);
  const ventilation = prepareOfficeVentilation(equipment.ventilation, unitRules(takes)), dayMaximum = new DhOperativeDayMaximum({ groupId }), liftsOf = liftsOfGroup(equipment.lifts, { id: building.zones[0]!.id, usage }, group.area, among?.zoneAreaM2, edition, takes('LIFT_TRIPS'));

  const from = equipment.start ?? startOfRooms(weather);
  let thermal = { endHour: 0, air: celsiusToKelvin(celsius(from.airC)), resolution: celsiusToKelvin(celsius(from.surfaceC)), mass: celsiusToKelvin(celsius(from.massC)) };
  let humidity: Parameters<typeof calculateDhMoistureHour>[0]['previous']['humidity'] = kilogramsPerKilogram(from.humidityKgPerKg);
  let operative = celsiusToKelvin(celsius(from.operativeC)), target: Celsius = celsius(0), neededBefore = false, tank = services.start(weather.getHour(0)), fanHeat = 0, pipeHeat: { readonly convective: number; readonly radiative: number } = NO_HEAT, owed: OfficeHeatingHour['owed'];
  const total = { heating: 0, cooling: 0, hotWater: 0, lighting: 0, ventilation: 0, pumps: 0, lifts: 0, appliances: 0, networkHeat: 0, fuelForHeating: 0, fuelForHotWater: 0 };

  for (let iteration = 0; iteration < weather.data.length; iteration++) {
    const endHour = iteration + 1, previous = { endHour: iteration, operativeTemperature: operative }, climate = weather.getHour(iteration), { dayOfYear, hourOfDay } = scenarioTime(iteration), control = timetable.at(iteration);
    if (sharedSeason !== undefined) yield { season: { airK: thermal.air } };
    const own = season.getAuthorization(), { authorized } = season.effectiveForNextHour(), outdoor = celsiusToKelvin(climate.temperature);
    const scenarioLookahead = statesAhead(timetable, iteration), cold = coolingOf(iteration);
    const restart = calculateThCHeatingRelaunch({ endHour, programming, effectiveHeatingAuthorized: authorized, outdoorTemperature: climate.temperature, previous: { endHour: iteration, target }, scenarioLookahead }, timetable);
    target = restart.target;
    const restarting = restart.active || cold.restarting; // Eq. 848: one mark for heating and cooling.
    integrator.setPrevDayMaxOperative(new Map([[groupId, dayMaximum.advance({ groupId, endHour, previous })]]));
    integrator.setPrevHourOperative(new Map([[groupId, kelvinToCelsius(operative)]]));
    const solar = integrator.calculateSolarGains(iteration, climate, new Map([[groupId, saisonGpmFromSeasonType(own.seasonType)]])).byGroup.get(groupId)!;
    const gains = rooms.routeGains(iteration, integrator, solar, { convective: watts(tank.recovered.convective + pipeHeat.convective), radiative: watts(tank.recovered.radiative + pipeHeat.radiative) });
    // AMB-077: windows follow the season of the group itself.
    const opened = openings?.advance({ groupId, endHour, previousOperative: { endHour: iteration, temperature: operative }, previousAir: { endHour: iteration, temperature: thermal.air },
      outdoorTemperature: outdoor, windSpeed: metersPerSecond(climate.windSpeed), legalHour: hourOfDay, occupied: control.occupied, isHeatingSeasonWithoutCooling: thcBayHeatingSeasonWithoutCooling(own, heaters.cooling !== undefined), inCoolingSeason: own.coolingAuthorized, controlSeason: controlSeasonOf(own),
      occupiedCoolingSetpoint: celsiusToKelvin(timetable.coolingC), pm1Closures: openings.protectedBays.map(bay => integrator.getThCProtectedRprot(endHour, groupId, bay)) });
    const previousAir = createBbioInternalAirState(kelvinToCelsius(thermal.air), bbioCalculatedWater(humidity), density), externalAir = createWeatherExternalAirState(climate, density);
    const now = { hour: endHour, externalAir, previousAir, previousOperativeC: kelvinToCelsius(operative), inUse: use.isVentilated(dayOfYear, hourOfDay), legalHour: hourOfDay,
      heatingSeason: authorized, ...cold.ofUnit, activeCooling: cold.authorized, isCooled: heaters.cooling !== undefined, restarting, neededBefore, takesUnitMass };
    const supplied = ventilation.advance(now, yield* groupsOfUnits(ventilation.onUnits(now)));
    const airHour = { hour: endHour, climate, externalAir, previousAir, ventilation: supplied, throughWindowsKgPerS: opened?.massFlowKgPerS ?? 0 }, air = rooms.enteringAir(airHour, yield* airOfHour(rooms.requestAir(airHour)));
    const heating = calculateThCHeatingStep({ groupId, endHour, inertia, previous: thermal, externalTemperature: outdoor,
      externalConductances: { Hgei: wattsPerKelvin(air.heatCapacityFlow), Hges: gains.Hges, ...rooms.massSource },
      baseFluxes: { φi: watts(gains.airW + fanHeat + air.enteringAirCorrectionW), φs: gains.surfaceW, φmq: gains.massW, φsl: watts(solar.fs2 + solar.ftvc), φsh: solar.envelopeRadiation },
      emitter: heaters.emitter, heatingSetpoint: celsiusToKelvin(control.heating), restartHeatingSetpoint: celsiusToKelvin(target), effectiveHeatingAuthorized: authorized,
      ...cold.ofRooms }), coldAskedWh = heating.cooling?.emitterEnergyRequest ?? 0;
    const waterAtFirst: DhMoistureHourInput = { groupId, endHour, previous: { groupId, endHour: iteration, humidity }, volume: group.volume, previousAirDensity: densityWithVapour(previousAir), inlets: air.moist,
      internalProductionKgPerS: moistureOf(building.zones[0], group, dayOfYear, hourOfDay), dehumidification: 'NONE' };
    let moisture: DhMoistureHourResult | undefined;
    const { airUnitWh, airUnitColdWh, fansW, water: waterOfAir, byUnit } = afterRooms(ventilation, supplied, now, heaters, { heatWh: heating.emitterEnergyRequest, coldWh: coldAskedWh, meanC: kelvinToCelsius(heating.meanTemperatures.air) }, waterAtFirst, owed);
    const { drawn, heat } = yield* services.hour({ climate, air: { mean: heating.meanTemperatures.air, end: heating.finalState.air }, water: tank }, { endHour, askedWh: heating.emitterEnergyRequest, airUnitWh, airUnitColdWh, authorized,
      arriving: arrives(timetable, iteration), airDensity: densityWithVapour(previousAir), dry(rooms) { const dried = calculateDryingOfRooms(waterOfAir, rooms); moisture = dried; return dried.ofRooms; },
      restarting, outdoorC: climate.temperature, indoorC: kelvinToCelsius(heating.meanTemperatures.air),
      cooling: cold.askOf(coldAskedWh) });
    season.append({ iteration, occupied: control.occupied, thetaOpZeroPowerC: heating.behaviorLine.thetaSd0, qSysChWh: heat.freshHeatWh, ...(heaters.cooling && { qReqGenFrWh: heat.cooling.freshWh }) });

    thermal = heating.finalState;
    humidity = (moisture ?? calculateDhMoistureHour(waterOfAir)).endpoint.humidity;
    operative = heating.operativeTemperature;
    tank = drawn.next;
    neededBefore = heating.emitterEnergyRequest > 0 || coldAskedWh > 0;
    fanHeat = heat.fansWh;
    pipeHeat = heat.recovered;
    owed = heat.owed;
    const { suppliedWh: coolingGivenWh, consumedWh: cooling } = heat.cooling;
    const uses: OfficeUses = { heating: heat.consumedWh, cooling, hotWater: drawn.electricityWh, lighting: gains.lampsW, ventilation: fansW + heat.fansWh, pumps: heat.pumpsWh, lifts: liftsOf(iteration), networkHeat: heat.networkWh, ...fuelsOf(heat, drawn), appliances: gains.appliancesW };
    for (const use of Object.keys(total) as (keyof OfficeUses)[]) total[use] += uses[use];
    onHour?.({ hour: endHour, uses, heatingSeason: own.heatingAuthorized, restarting: restart.active, heatingAskedWh: heating.emitterEnergyRequest, heatingGivenWh: heat.suppliedWh, coolingSeason: own.coolingAuthorized, coolingAskedWh: coldAskedWh, coolingGivenWh, suppliedAirAskedWh: airUnitWh, suppliedAirColdAskedWh: airUnitColdWh, hotWater: drawn, unitRuns: supplied.unit !== undefined && supplied.unit.blown.fan > 0, ...byUnit,
      end: { airC: kelvinToCelsius(thermal.air), massC: kelvinToCelsius(thermal.mass), operativeC: kelvinToCelsius(operative) } });
  }
  return { uses: total, endAir: thermal.air };
}
