/**
 * Hot water of one group of offices or teaching from electric tanks in the rooms, or from what the other files calculate: the energy that they use, and the heat that they and their pipes give to the rooms.
 * The tank of a machine that also heats the rooms is in office-one-machine.ts, and electric heaters without a tank are in office-electric-water.ts.
 * @source ✅ Annexe III §9.5 to §9.10 (pp. 1045 to 1156) and §11.1, with the sheet for buildings without hot water, §9.24 (p. 1294).
 * The tank is that of homes. What differs is the need per m², the timetable, the part for showers and the number of cold plugs.
 * Several tanks that are the same share the area and the pipes, so one is calculated for its part and counted as many times (Eq. 1952). See AMB-396 and AMB-397.
 */
import type { ThermalGroup } from '../core/types.js';
import type { WeatherData } from '../core/climate/types.js';
import { UsageType } from '../core/building/types.js';
import { hasSummer, type UseWithSummer } from '../core/internal-gains/use-scenarios.js';
import type { EcsOutlets } from '../core/thermal-model/dh-ecs-demand.js';
import type { DhRecoveredWaterHeat } from '../core/thermal-model/dh-domestic-hot-water.js';
import { hotWaterLitres, type DhDirectJouleStorageSystem } from '../core/thermal-model/dh-joule-storage.js';
import { celsius, celsiusToKelvin, meters, squareMeters, watts, wattsPerKelvin, type Kelvin } from '../utils/units.js';
import type { IndirectHpStorageCheckpoint } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { askTogether, nameOf, partOf, type AmongGroups, type AskOfGroup, type PlantOfOfficesRequest } from './shared-plant-of-offices.js';
import type { OfficeHeating } from './office-heating.js';
import type { RoomSeasons } from '../core/thermal-model/tank-place.js';
import { isOfBoiler, prepareOfficeBoilers, prepareWaterOfBoiler, type OfficeWaterOfBoiler, type PreparedOfficeBoilers } from './office-boiler.js';
import { prepareElectricWithoutTank, type OfficeElectricWithoutTank } from './office-electric-water.js';
import { prepareMachineTank, type MachineWithTank, type OfficeMachineTank } from './office-one-machine.js';
import { prepareElectricTankHour, type DhDirectJouleTankCheckpoint, type ElectricTankSystem } from './dh-direct-joule-tank-hour.js';

/** The pipes from the tanks to the taps. */
export interface OfficeHotWaterPipes {
  /** Metres in the heated rooms, of all pipes together. `DEFAULT` is 0.05 m per m² of useful area, and 0.075 m in residential care (Eq. 1729). */
  readonly lengthM: number | 'DEFAULT';
  readonly internalDiameterM: number;
  readonly temperatureC: number;
  /** Pipes outside the heated volume, in metres of all together and as wide as the others, with b of the space around them, 1 outdoors (AMB-266). Omit when there are none. */
  readonly outside?: { readonly lengthM: number; readonly bufferFactor: number };
}
/** ✅ Table 279 (p. 1072): cold plugs in an hour with a draw. Offices have 2. */
const COLD_PLUGS: Partial<Record<UsageType, 2 | 3 | 4>> = { [UsageType.PRIMARY_EDUCATION]: 2, [UsageType.SECONDARY_EDUCATION_DAY]: 3, [UsageType.HIGHER_EDUCATION]: 3,
  [UsageType.SCHOOL_CANTEEN_ONE_MEAL]: 2, [UsageType.SCHOOL_CANTEEN_THREE_MEALS]: 2, [UsageType.SPORTS_FACILITY]: 2,
  [UsageType.RESTAURANT_ALL_DAY]: 2, [UsageType.RESTAURANT_ONE_MEAL]: 2, [UsageType.RESTAURANT_TWO_MEALS_SEVEN_DAYS]: 2, [UsageType.RESTAURANT_TWO_MEALS_SIX_DAYS]: 3, [UsageType.PRIVATE_SPORTS_FACILITY]: 2, [UsageType.SHOP]: 2, [UsageType.LIBRARY]: 3, [UsageType.DAY_NURSERY]: 2, [UsageType.CHANGING_ROOMS]: 2,
  [UsageType.HOTEL_DAY]: 2, [UsageType.LARGE_HOTEL_DAY]: 2, [UsageType.HEALTH_DAY]: 2, [UsageType.AIRPORT]: 2,
  [UsageType.INDUSTRY_THREE_SHIFTS]: 2, [UsageType.INDUSTRY_DAY]: 2,
  [UsageType.HOTEL_NIGHT]: 4, [UsageType.LARGE_HOTEL_NIGHT]: 4, [UsageType.CARE_HOME]: 2, [UsageType.HEALTH_NIGHT]: 2 };
/** ✅ §9.24.2 (p. 1294): the uses here for which the text assumes heaters when the project has none. It names no restaurant, canteen, sports hall, crèche, changing room, hotel or health establishment (AMB-646, AMB-643, AMB-662, AMB-666, AMB-668, AMB-672 and AMB-674). */
const withAssumedHeaters: ReadonlySet<UsageType> = new Set([UsageType.OFFICE, UsageType.PRIMARY_EDUCATION, UsageType.SECONDARY_EDUCATION_DAY, UsageType.HIGHER_EDUCATION, UsageType.SHOP, UsageType.LIBRARY, UsageType.AIRPORT, UsageType.INDUSTRY_THREE_SHIFTS, UsageType.INDUSTRY_DAY]);
export const assumesHeaters = (usage: UsageType): boolean => withAssumedHeaters.has(usage);
/** What the pipes and taps of a use need beside those of offices. */
export interface WaterOfUse { readonly emitter: { readonly usage?: UseWithSummer }; readonly network: { readonly coldPlugsPerHour?: 2 | 3 | 4 } }
export function waterOfUse(usage: UsageType): WaterOfUse {
  if (!hasSummer(usage)) throw new Error('The hot water of this use is not calculated here.');
  const plugs = COLD_PLUGS[usage];
  return plugs === undefined ? { emitter: {}, network: {} } : { emitter: { usage }, network: { coldPlugsPerHour: plugs } };
}

/** What the text assumes for offices and teaching without hot water (§9.24.3): electric tanks of 15 L with economical mixer taps. */
export interface AssumedOfficeHotWater {
  readonly kind: 'NONE_IN_THE_PROJECT';
  /** Useful area of each storey, m², of the whole zone when it has several groups. It gives the number of tanks above 750 m². Omit it below. */
  readonly storeyAreasM2?: readonly number[];
}
export interface OfficeElectricTanks {
  readonly kind: 'ELECTRIC_TANKS';
  /** The name of tanks that serve several groups of the zone. Each group then describes the same tanks, with its own taps and pipes (AMB-492). */
  readonly sharedAs?: string;
  /** Tanks that are the same. Each serves an equal part of the taps. */
  readonly count: number;
  /** b of the space around tanks that stand outside the heated rooms, 1 outdoors. Such tanks warm no room, and their pipes begin at the rooms. Omit for tanks in the rooms. */
  readonly outsideBufferFactor?: number;
  readonly volumeL: number;
  readonly loss: { readonly status: 'CERTIFIED' | 'JUSTIFIED'; readonly wattsPerKelvin: number } | { readonly status: 'DEFAULT'; readonly orientation: 'HORIZONTAL' | 'VERTICAL' };
  /** W, of one tank. */
  readonly nominalPowerW: number;
  readonly controller: ElectricTankSystem['controller'];
  readonly maximumTemperatureC: number;
  readonly pipes: OfficeHotWaterPipes;
  readonly taps: EcsOutlets;
  /** The m² that the project counts for its need of hot water (`Nu` of Tableau 277). Omit for the useful area. */
  readonly needAreaM2?: number;
}
export type OfficeHotWater = AssumedOfficeHotWater | OfficeElectricTanks | OfficeElectricWithoutTank | OfficeMachineTank | OfficeWaterOfBoiler;
/** The project has no hot water, so the text assumes some (AMB-397). Our hypothesis NO_ASSUMED_HOT_WATER leaves it out. */
export const isAssumed = ({ kind }: OfficeHotWater): boolean => kind === 'NONE_IN_THE_PROJECT';

/** ✅ §9.24.3 (p. 1294): one tank up to 750 m², above it one for every slice of 750 m² that begins on a storey. */
const SLICE_M2 = 750;
/** ✅ Eq. 1729 (p. 1071): metres of pipe per m² of useful area. Residential care (19) has those of housing, 6 m for 80 m², because p. 1401 counts it there (AMB-674). */
export const pipeMPerM2 = (usage: UsageType): number => usage === UsageType.CARE_HOME ? 6 / 80 : 0.05;
/** The sheet gives no power, no diameter and no temperature. 2 kW warms 15 L in half an hour, so it does not matter. 53 °C is the default of p. 1071. AMB-397. */
const ASSUMED = { powerW: 2000, pipes: { lengthM: 'DEFAULT', internalDiameterM: 0.012, temperatureC: 53 } } as const;

const positive = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0;

export function assumedOfficeTanks(areaM2: number, storeyAreasM2?: readonly number[]): OfficeElectricTanks {
  if (storeyAreasM2 !== undefined && (!Array.isArray(storeyAreasM2) || !storeyAreasM2.length || !storeyAreasM2.every(positive) ||
      Math.abs(storeyAreasM2.reduce((a, b) => a + b, 0) - areaM2) > 0.01 * areaM2)) {
    throw new Error('Declare the useful area of each storey, in m². Together they are the useful area of the group, or of all groups of the zone.');
  }
  if (areaM2 > SLICE_M2 && storeyAreasM2 === undefined) throw new Error('Offices of more than 750 m² without hot water need storeyAreasM2, for the number of tanks (Annexe III §9.24.3).');
  const count = areaM2 <= SLICE_M2 ? 1 : storeyAreasM2!.reduce((sum, area) => sum + Math.ceil(area / SLICE_M2), 0);
  return { kind: 'ELECTRIC_TANKS', count, volumeL: 15, loss: { status: 'DEFAULT', orientation: 'VERTICAL' }, nominalPowerW: ASSUMED.powerW, maximumTemperatureC: 100,
    controller: { sensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'DECLARED', kelvin: 5 } }, pipes: ASSUMED.pipes,
    taps: { mixingShares: { ordinary: 0, economic: 1, timed: 0 }, applianceClass: 'SHOWERS_ONLY' } };
}

export interface OfficeHotWaterState { readonly tank: DhDirectJouleTankCheckpoint | IndirectHpStorageCheckpoint | undefined; readonly recovered: DhRecoveredWaterHeat;
  /** Behind a boiler, or heaters without a tank: whether water left the taps in the hour, and what it could not give, without a tank. */
  readonly drew?: boolean; readonly owedWh?: number }
export interface OfficeHotWaterHour {
  /** Heat in the water at the taps, Wh (Eq. 1693). */
  readonly atTapsWh: number;
  /** The same with the losses of the pipes. */
  readonly drawnFromTanksWh: number;
  readonly notServedWh: number;
  readonly pipeLossWh: number;
  readonly tankLossWh: number;
  readonly electricityWh: number;
  /** Gas or wood that boilers burn for it, Wh of final energy. */
  readonly fuelWh?: number;
  /** Heat that the heaters give to the tanks. */
  readonly givenWh: number;
  /** The part of the hour in which the machine of the rooms did this, 0 for electric tanks. */
  readonly hotWaterTime: number;
  readonly next: OfficeHotWaterState;
}

export interface PreparedOfficeHotWater {
  /** Tanks that serve several groups: their name, and what this group draws from them in an hour. The answer of all groups goes to `advance`. */
  readonly shared?: { readonly name: string; ask(endHour: number, climate: WeatherData, meanAirTemperature: Kelvin, previous: OfficeHotWaterState): AskOfGroup };
  start(firstHour: WeatherData): OfficeHotWaterState;
  /** `rooms` is the season of a machine that also serves the rooms. */
  advance(endHour: number, climate: WeatherData, meanAirTemperature: Kelvin, previous: OfficeHotWaterState, rooms: RoomSeasons, all?: AskOfGroup): OfficeHotWaterHour;
}

export function storageOf(tank: OfficeElectricTanks, owner: { readonly groupId: string; readonly generationId: string; readonly tankId: string }): DhDirectJouleStorageSystem {
  const common = { ...owner, kind: 'BASE_ONLY_DIRECT_JOULE_ECS_TANK', volume: hotWaterLitres(tank.volumeL), maximumTemperature: celsiusToKelvin(celsius(tank.maximumTemperatureC)) } as const;
  return tank.loss.status === 'DEFAULT' ? { ...common, lossStatus: 'SOURCE_DEFAULT_TABLE_283_JOULE', orientation: tank.loss.orientation }
    : { ...common, lossStatus: tank.loss.status, lossCoefficient: wattsPerKelvin(tank.loss.wattsPerKelvin) };
}

export function lengthOf(pipes: OfficeHotWaterPipes | undefined, areaM2: number, usage: UsageType): number {
  const length = pipes?.lengthM === 'DEFAULT' ? pipeMPerM2(usage) * areaM2 : pipes?.lengthM;
  if (typeof length !== 'number' || !Number.isFinite(length) || length < 0) throw new Error("Declare the length of the hot water pipes in metres, or 'DEFAULT'.");
  return length;
}

/** The pipes outside the heated volume of one tank out of `count`, with the cold plugs of the use. */
function outsideOf({ outside }: OfficeHotWaterPipes, count: number, { coldPlugsPerHour = 2 }: WaterOfUse['network']) {
  if (outside === undefined) return {};
  return { pipesOutside: { length: meters(outside.lengthM / count), bufferThermalCoefficient: outside.bufferFactor, coldPlugsPerHour } };
}
/** The tanks of the group. Those that the text assumes serve the whole zone (§9.24.3). */
function tanksOf(declared: AssumedOfficeHotWater | OfficeElectricTanks, areaM2: number, among: AmongGroups | undefined): OfficeElectricTanks {
  if (declared.kind === 'ELECTRIC_TANKS') return declared;
  const zoneAreaM2 = among?.zoneAreaM2 ?? areaM2;
  return { ...assumedOfficeTanks(zoneAreaM2, declared.storeyAreasM2), ...(zoneAreaM2 > areaM2 && { sharedAs: 'assumed' }) };
}

/** NO_ASSUMED_HOT_WATER (AMB-397): without the hot water that the text assumes, an hour uses nothing and warms nothing. */
const NO_HOT_WATER = { atTapsWh: 0, drawnFromTanksWh: 0, notServedWh: 0, pipeLossWh: 0, tankLossWh: 0, electricityWh: 0, givenWh: 0, hotWaterTime: 0 } as const;
const warmsNothing = (state: OfficeHotWaterState): OfficeHotWaterState => ({ ...state, recovered: { convective: watts(0), radiative: watts(0) } });
/** What becomes of the tanks and of each hour of them when a rule leaves out those that the text assumes. */
export const leaveOutAssumed = (asks: boolean, hotWater: OfficeHotWater): { state(state: OfficeHotWaterState): OfficeHotWaterState; hour(hour: OfficeHotWaterHour): OfficeHotWaterHour } => asks && isAssumed(hotWater)
  ? { state: warmsNothing, hour: ({ next }) => ({ ...NO_HOT_WATER, next: warmsNothing(next) }) } : { state: state => state, hour: hour => hour };

/** The hot water of an hour, when the air of the rooms is known. Common tanks wait for what the other groups draw from them (AMB-492). */
export function* hotWaterHour({ shared, advance }: PreparedOfficeHotWater, endHour: number, climate: WeatherData, air: { readonly mean: Kelvin; readonly end: Kelvin }, previous: OfficeHotWaterState, rooms: RoomSeasons):
  Generator<PlantOfOfficesRequest, OfficeHotWaterHour, unknown> {
  const all = shared && (yield* askTogether('TANKS', shared.name, shared.ask(endHour, climate, air.mean, previous), air.end));
  return advance(endHour, climate, air.mean, previous, rooms, all);
}

/** The machines of the heating, if they also make hot water. */
export function makersOfHotWater(heating: OfficeHeating | undefined): MachineWithTank | undefined {
  if (heating?.kind === 'AIR_TO_WATER') return heating;
  if (heating?.kind !== 'AIR_TO_WATER_CIRCUITS') return undefined;
  const { machine, location, bufferFactor, sharedAs } = heating, { hotWater } = machine;
  return hotWater && { machine: { ...machine, hotWater }, ...(location && { location }), ...(bufferFactor !== undefined && { bufferFactor }), ...(sharedAs !== undefined && { sharedAs }) };
}

function requireKind(declared: OfficeHotWater, usage: UsageType): asserts declared is AssumedOfficeHotWater | OfficeElectricTanks {
  if (declared?.kind !== 'NONE_IN_THE_PROJECT' && declared?.kind !== 'ELECTRIC_TANKS') throw new Error("Hot water of offices is 'NONE_IN_THE_PROJECT', 'ELECTRIC_TANKS', 'ELECTRIC_WITHOUT_TANK', 'TANK_OF_THE_MACHINE', 'FROM_THE_BOILER' or 'TANK_OF_THE_BOILER'.");
  if (declared.kind === 'NONE_IN_THE_PROJECT' && !assumesHeaters(usage)) throw new Error('Annexe III assumes no hot water for a restaurant, a school canteen, a sports hall, a crèche, changing rooms, a hotel or a health establishment without any (§9.24.2, p. 1294). Declare what makes its hot water.');
}

/** Prepares the hot water of a group. The heat of an hour reaches the rooms in the next one (§11.1.1). */
export function prepareOfficeHotWater(declared: OfficeHotWater, group: Pick<ThermalGroup, 'id' | 'area'>, mode: 'TH_C' | 'TH_D', heating?: OfficeHeating, usage: UsageType = UsageType.OFFICE, among?: AmongGroups, room20C = false, boilers?: PreparedOfficeBoilers): PreparedOfficeHotWater {
  const ofUse = waterOfUse(usage);
  if (isOfBoiler(declared)) {
    if (heating?.kind !== 'BOILER') throw new Error(`Hot water of the kind '${declared.kind}' needs that boiler: give officeEquipment.heating of the kind 'BOILER'.`);
    return prepareWaterOfBoiler(declared, heating, group, lengthOf(declared.pipes, group.area, usage), ofUse, boilers ?? prepareOfficeBoilers(heating, group.id));
  }
  if (declared?.kind === 'TANK_OF_THE_MACHINE') {
    const machines = makersOfHotWater(heating);
    if (machines === undefined) throw new Error("A 'TANK_OF_THE_MACHINE' needs that machine: give officeEquipment.heating of the kind 'AIR_TO_WATER', or of the kind 'AIR_TO_WATER_CIRCUITS' with machine.hotWater.");
    return prepareMachineTank(declared, machines, group, lengthOf(declared.pipes, group.area, usage), ofUse);
  }
  if (declared?.kind === 'ELECTRIC_WITHOUT_TANK') return prepareElectricWithoutTank(declared, group, lengthOf(declared.pipes, group.area, usage), ofUse);
  requireKind(declared, usage);
  return prepareElectricTanks(declared, group, mode, usage, among, room20C, ofUse);
}

/** Electric tanks: those of the project, or those that the text assumes. */
function prepareElectricTanks(declared: AssumedOfficeHotWater | OfficeElectricTanks, group: Pick<ThermalGroup, 'id' | 'area'>, mode: 'TH_C' | 'TH_D', usage: UsageType, among: AmongGroups | undefined, room20C: boolean, ofUse: WaterOfUse): PreparedOfficeHotWater {
  const tanks = tanksOf(declared, group.area, among), name = nameOf(tanks.sharedAs, 'officeEquipment.hotWater');
  const { count, pipes, taps, outsideBufferFactor: b, needAreaM2 = group.area } = tanks;
  if (!Number.isSafeInteger(count) || count < 1) throw new Error('Declare how many electric tanks there are.');
  if (!positive(needAreaM2)) throw new Error('The area for the need of hot water must be above 0.');
  const length = lengthOf(pipes, group.area, usage);
  const groupId = group.id, generationId = 'hot-water', assemblyId = 'tank', networkId = 'taps', emitterId = 'taps';
  const kernel = prepareElectricTankHour({
    kind: 'SINGLE_HOUSE_ECS_ONLY_DIRECT_JOULE_TANK', assemblyId, backup: 'NONE', location: b === undefined ? 'HEATED_VOLUME' : { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: b, source: 'officeEquipment.hotWater' }, controller: tanks.controller,
    emitter: { kind: 'OFFICE_ECS_EMITTER', emitterId, groupId, generationId, secondaryNetworkId: networkId, servedArea: squareMeters(needAreaM2 / count), ...taps, ...ofUse.emitter },
    secondary: { kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', groupId, networkId, storageAssemblyId: assemblyId, heatedPipeLength: meters(length / count),
      pipeInternalDiameter: meters(pipes.internalDiameterM), identicalNetworks: 1, distributionTemperature: celsius(pipes.temperatureC), outsidePipe: b === undefined ? 'NONE' : { length: meters(0) }, primaryNetwork: 'NONE',
      greywaterRecovery: 'NONE', drawSchedule: 'OFFICE_CONVENTIONAL_DEMAND', ...ofUse.network }, ...outsideOf(pipes, count, ofUse.network),
    tank: storageOf(tanks, { groupId, generationId, tankId: 'tank' }),
    generator: { kind: 'DIRECT_JOULE', generatorId: 'element', generationId, groupId, service: 'ECS', nominalPower: watts(tanks.nominalPowerW) }
  }, mode, undefined, room20C);
  // Eq. 2362: what common tanks lose warms the groups by floor area.
  const areaShare = name === undefined || among === undefined ? 1 : group.area / among.onTanksM2;
  const ofAll = (heat: DhRecoveredWaterHeat): DhRecoveredWaterHeat => ({ convective: watts(count * heat.convective), radiative: watts(count * heat.radiative) });
  const partOfTank = ({ convective, radiative }: DhRecoveredWaterHeat): DhRecoveredWaterHeat => ({ convective: watts(areaShare * convective), radiative: watts(areaShare * radiative) });
  const plus = (one: DhRecoveredWaterHeat, other: DhRecoveredWaterHeat): DhRecoveredWaterHeat => ({ convective: watts(one.convective + other.convective), radiative: watts(one.radiative + other.radiative) });
  const first = kernel.initialCheckpoint();
  const inputOf = (endHour: number, { coldWaterTemperature, temperature: outdoorAirC }: WeatherData, meanAirTemperature: Kelvin, previous: OfficeHotWaterState) => {
    if (coldWaterTemperature === undefined) throw new Error('The hot water of offices needs the temperature of the cold water of every hour.');
    return { endHour, previous: previous.tank as DhDirectJouleTankCheckpoint, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour, temperature: coldWaterTemperature }, meanAirTemperature, outdoorAirC } as const;
  };
  return {
    ...(name !== undefined && { shared: { name, ask: (...hour: Parameters<typeof inputOf>) => ({ askedWh: count * kernel.drawOf(inputOf(...hour)).freshDraw, on: true }) } }),
    start: () => ({ tank: first, recovered: ofAll(partOfTank(first.tankRecoveredForNextHour)) }),
    advance(endHour, climate, meanAirTemperature, previous, _rooms, all) {
      if ((name === undefined) !== (all === undefined)) throw new Error('Tanks with sharedAs need the draws of all of their groups in the same hour.');
      const input = inputOf(endHour, climate, meanAirTemperature, previous);
      // Every group follows the whole tank, with the draws of all, and takes its part of it.
      const { demand, secondary, plan, machine, checkpoint, recoveredForNextHour } = kernel.evaluate(all === undefined ? input : { ...input, drawOfAllWh: all.askedWh / count });
      const part = all === undefined ? 1 : partOf(count * (demand.energyDemand + secondary.pipeLoss), all.askedWh, areaShare);
      const recovered = all === undefined ? recoveredForNextHour : plus(partOfTank(checkpoint.tankRecoveredForNextHour), secondary.recoveredForNextHour);
      return { atTapsWh: count * demand.energyDemand, drawnFromTanksWh: part * count * plan.deliveredEnergy, notServedWh: part * count * plan.remainingDemand, pipeLossWh: count * secondary.pipeLoss,
        tankLossWh: areaShare * count * plan.standingLoss, electricityWh: part * count * machine.consumedEnergy, givenWh: part * count * machine.consumedEnergy, hotWaterTime: 0, next: { tank: checkpoint, recovered: ofAll(recovered) } };
    }
  };
}
