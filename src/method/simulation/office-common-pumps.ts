/**
 * Offices, teaching or another use without homes on heat pumps that also serve other uses of the building, such as homes above a shop (AMB-677). The heat pumps are on
 * outdoor air. They warm the water of emitters and of coils in ventilation units, may cool it too (AMB-683), and may keep the tanks for the taps warm. In each hour the tanks come first (Annexe III
 * §8.23.3.7, pp. 813 to 819). Every use follows the same machines and tanks, with what all of them ask in the hour, and takes its part: of the heat and the electricity by what
 * it asks (Eqs. 990 to 998, pp. 666 to 669), and of the losses of tanks in the heated rooms by floor area (Eqs. 988 and 2362). The homes do the same in
 * residential-shared-hp-storage-hour.ts and homes-on-heating-pump.ts (AMB-226 and AMB-348).
 */
import type { ExteriorBaseTemperatureSite } from '../core/climate/site-base-temperature.js';
import type { WeatherData } from '../core/climate/types.js';
import { prepareAirWaterHeatPump, type AirWaterHeatPumpInput, type SmallHeatPumpInFrost } from '../core/generation/air-water-heat-pump.js';
import type { StandbyOfCoolingMode } from '../core/generation/air-to-air-cooling.js';
import { prepareReversibleWaterMachine, type reversibleWaterHour } from '../core/generation/reversible-water-machine.js';
import { isStillMissing } from '../core/ventilation/unit-by-need.js';
import { selectHydraulicHeatingTemperature, type HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import { calculateSharedHpJouleHeatingBackupHour } from '../core/generation/shared-hp-joule-heating-backup.js';
import { calculateSharedAirWaterHeatPumpHour, prepareSharedAirWaterHeatPump, sampleSharedEcsFullLoadPoint, type SharedAirWaterHeatPumpInput } from '../core/generation/shared-air-water-heat-pump.js';
import type { DrawByTheSecondTank } from '../core/thermal-model/two-tanks.js';
import { prepareBoilerBehindHeatPump, type BoilerBehindHeatPump, type BoilerBehindHeatPumpState, type BoilerHourBehindHeatPump } from './boiler-behind-heat-pump.js';
import type { GeneratorRules } from '../core/generation/shared-heat-generator.js';
import { prepareIndirectHpStorage, type IndirectHpStorageCheckpoint, type IndirectHpStorageSystem } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { prepareCommonBufferTank, type HeatingBufferTank } from '../core/thermal-model/heating-buffer-tank.js';
import type { TankRefilledCold } from '../core/thermal-model/hot-water-loop.js';
import { askTogether, AT_REST, temperatureOperandsOfPlant, waterTogether, type ColdOnPlant, type CoolingOfPlant, type OthersCarry, type PlantBeside, type PlantRequest, type WaterAtTank } from '../core/thermal-model/zones-on-one-plant.js';
import type { ThermalGroup } from '../core/types.js';
import { celsius, celsiusToKelvin, wattHours, watts, type Celsius, type Kelvin, type WattHours } from '../utils/units.js';
import { coldAskedOfPlant, coldLeftOver, NO_COLD_YET, tanksThenRooms, type ColdAskedOfPlant } from './common-pump-that-cools.js';
import { askedOfHeatPump, enteringWithBoth, partOfPlant, type PartsOfHome } from './homes-on-heat-pump.js';
import { heatingPumpOfHomesHour } from './homes-on-heating-pump.js';
import { fuelOf, prepareDrawsFromBoiler } from './office-boiler.js';
import { backupOf, prepareRoomsOnWater, type ByMachines, type OfficeAirWaterCircuits } from './office-circuits.js';
import { prepareOnCommonBoilers, type CommonBoilers, type DeclaredOnPlant, type HourOnPlant, type OnCommonPlant, type PreparedOnCommonPlant, type ServedByPlant } from './office-common-plant.js';
import { waterControlOf } from './office-heat-network.js';
import { NO_COLD, type OfficeHeatingHour } from './office-heating.js';
import { lengthOf, waterOfUse } from './office-hot-water.js';
import type { HotWaterOfMachine } from './office-one-machine.js';

/** The heat pumps that all uses describe alike. */
export interface CommonPumps {
  /** One machine as it heats the rooms, and the number of the same. */
  readonly pumps: OfficeAirWaterCircuits['machine'];
  /** Absent when no use has its hot water from them. */
  readonly hotWater?: { readonly mode: HotWaterOfMachine; /** One of the equal tanks. */ readonly tank: IndirectHpStorageSystem; readonly tanks: number; /** °C of the water that leaves for the taps, the same for all uses. */ readonly departureC: number };
  /** Absent when they cool no use (AMB-683). */
  readonly cooling?: CoolingOfPlant;
  /** Heaters that give all uses what the machines leave: electric ones (AMB-690), or gas boilers that also warm the tanks (AMB-691). Absent for none. */
  readonly backup?: { /** W, of all of them. */ readonly nominalPowerW: number } | { readonly boiler: BoilerBehindHeatPump['generator'] };
  /** With the water of the circuits of all uses (AMB-692). Absent for none. */
  readonly bufferTank?: HeatingBufferTank;
}
/** Our own rules that homes also take for such machines. */
export interface PumpRules { readonly timePerMachine?: boolean; readonly frost?: SmallHeatPumpInFrost | undefined; readonly refilledCold?: TankRefilledCold | undefined; readonly standby?: StandbyOfCoolingMode | undefined; readonly secondTankDraw?: DrawByTheSecondTank | undefined; readonly generator?: GeneratorRules }

const owner = { generatorId: 'machine', generationId: 'heating' }, tankOwner = { assemblyId: 'tank', tankId: 'tank' };
type HeatOfHour = Pick<ReturnType<typeof calculateSharedHpJouleHeatingBackupHour>, 'suppliedEnergy' | 'consumedEnergy' | 'remainingEnergy'>;
type Backup = ReturnType<typeof backupOf> | undefined;
/** What stands behind the machines. */
type Behind = { readonly electric: Backup; readonly boiler: BoilerBehindHeatPump['generator'] | undefined; /** Or the tank between them and the circuits, which cannot stand beside the others. */ readonly buffer: ReturnType<typeof prepareCommonBufferTank> | undefined };
interface RoomHeat { readonly convective: number; readonly radiative: number }
const NO_HEAT: RoomHeat = { convective: 0, radiative: 0 };
const together = (a: RoomHeat, b: RoomHeat) => ({ convective: watts(a.convective + b.convective), radiative: watts(a.radiative + b.radiative) });
/** Eq. 2362: what is lost among the rooms warms them by floor area. */
const byArea = ({ convective, radiative }: RoomHeat = NO_HEAT, area: number): RoomHeat => ({ convective: convective * area, radiative: radiative * area });
type HourOfMachines = (input: { readonly endHour: number; readonly outdoorAirC: Celsius; readonly coldC: Celsius; readonly freshWh: WattHours; readonly left: WattHours; readonly drawnWh: number; readonly waterC: Celsius; readonly heats: boolean; readonly restarting: boolean; readonly beside: PlantBeside; /** Of its own circuits. */ readonly atTank: WaterAtTank;
  /** In the year of the energy, when the machines cool a use. */ readonly cold: ColdAskedOfPlant | undefined }) =>
  { /** Of all uses. */ readonly cooling?: ReturnType<typeof reversibleWaterHour>['cooling'] | undefined; readonly suppliedWh: number; readonly consumedWh: number; readonly left: WattHours; /** That boilers burn for the rooms. */ readonly fuelWh?: number; readonly othersCarry: OthersCarry; readonly water?: Omit<NonNullable<ServedByPlant['drawn']>, 'atTapsWh' | 'pipeLossWh' | 'next'> & { readonly recovered: { readonly convective: number; readonly radiative: number } } };

/** ✅ Eq. 1034: what a second heater gives comes on top, and only what it leaves is asked again. */
const andHeaters = (machines: HeatOfHour, second: HeatOfHour | undefined) => ({ suppliedWh: machines.suppliedEnergy + (second?.suppliedEnergy ?? 0), consumedWh: machines.consumedEnergy + (second?.consumedEnergy ?? 0), left: (second ?? machines).remainingEnergy });

function behindMachines({ backup, bufferTank, cooling, hotWater }: CommonPumps, groupId: string, highestDepartureC: number): Behind {
  const electric = backup && !('boiler' in backup) ? backupOf(backup, groupId, owner) : undefined, boiler = backup && 'boiler' in backup ? backup.boiler : undefined;
  if (bufferTank && (backup || cooling || !hotWater)) throw new Error('A buffer tank for heating is calculated behind common heat pumps that also warm a tank for the taps, do not cool, and are the only heater of the rooms (AMB-692).');
  return { electric, boiler, buffer: bufferTank && prepareCommonBufferTank(bufferTank, highestDepartureC) };
}

/** Machines that heat the rooms alone. */
function roomsAlone(heating: AirWaterHeatPumpInput, { electric: backup, boiler }: Behind, cools: CoolingOfPlant | undefined, { frost, standby }: PumpRules): HourOfMachines {
  if (boiler) throw new Error('A boiler behind a heat pump is calculated only if it also warms the tank (AMB-691).');
  const pump = prepareAirWaterHeatPump(heating, frost), machine = cools && prepareReversibleWaterMachine(pump, cools.machine, standby), { groupId } = heating;
  return ({ endHour, outdoorAirC, freshWh, left, waterC, heats, restarting, beside, cold }) => {
    const { generation, backup: second, othersCarry, cooling } = heatingPumpOfHomesHour({ pump, backup, homes: 1 }, { ...owner, groupId, service: 'HEATING', endHour, freshWh, requestedEnergyIncludingCarry: wattHours(freshWh + left), outdoorAirC,
      operatingWaterC: waterC, availableFraction: 1, authorized: heats, restarting }, beside, machine && cold && { machine, asked: cold });
    return { cooling, ...andHeaters(generation, second), othersCarry: othersCarry! };
  };
}

/**
 * What stands behind the machines, through the year: electric heaters for the rooms (AMB-690) or gas boilers, which warm the rest of the tanks and then give the rooms the time that is left (AMB-691).
 * The boilers are asked when the thermostat of a tank asks `heatOfTank`, and `finish` then has the part of a use.
 */
function behindTanks({ electric, boiler }: Behind, storage: IndirectHpStorageSystem, heatPump: ReturnType<typeof prepareSharedAirWaterHeatPump>, tanks: number, rules: GeneratorRules | undefined) {
  const { generationId, groupId } = heatPump, ofTank = storage.backup === 'NONE' ? undefined : storage.backup.generatorId;
  const boilers = prepareBoilerBehindHeatPump({ storage, heatPump, ...(boiler && { boilerBackup: { heatingPriority: { heatPump: 1, backup: 2 }, generator: { ...boiler, generationId, groupId, generatorId: ofTank ?? boiler.generatorId } } }) }, tanks, rules);
  let previous: BoilerBehindHeatPumpState | undefined;
  return {
    start(ambient: Kelvin) { previous = boilers?.start(ambient); },
    hour(asked: Omit<BoilerHourBehindHeatPump, 'previous'>) {
      const { endHour, restarting, heatingEnabled, heatingLeftWh } = asked, atBoilers = boilers?.hour({ ...asked, previous });
      const finish = (parts: PartsOfHome, part: ReturnType<typeof partOfPlant>): { readonly second: HeatOfHour | undefined; readonly missingWh: number; readonly fuelWh?: { readonly heating: number; readonly hotWater: number }; readonly recovered: { readonly convective: number; readonly radiative: number } } => {
        if (atBoilers === undefined) {
          const ofAll = electric && calculateSharedHpJouleHeatingBackupHour(electric, { endHour, heatPumpRemainder: wattHours(heatingLeftWh), heatingAuthorized: heatingEnabled, restarting });
          return { second: ofAll && part.backup(ofAll), missingWh: ofAll?.remainingEnergy ?? heatingLeftWh, recovered: NO_HEAT };
        }
        const { whole, generation: { heating, ecs }, state } = atBoilers.finish(parts);
        previous = state;
        // While a use restarts the boilers were asked for nothing, so what the machines left is still missing (AMB-081).
        return { second: restarting ? undefined : { ...heating, consumedEnergy: heating.auxiliaryEnergy }, missingWh: restarting ? heatingLeftWh : whole.heating.remainingEnergy, fuelWh: { heating: fuelOf(heating), hotWater: fuelOf(ecs) }, recovered: state.recoveredForNextHour };
      };
      return { heatOfTank: atBoilers?.heatOfTank, finish };
    }
  };
}

/**
 * AMB-632 and AMB-692: a buffer tank asks the machines in the place of the rooms, at any time of the year and at its own temperature, and `intoRooms` is what a use gets of it.
 * Without one the rooms ask, in the season.
 */
function throughBuffer(tank: Behind['buffer'], { waterC, ...hour }: Omit<Parameters<NonNullable<Behind['buffer']>['ask']>[0], 'water'> & { readonly waterC: Celsius }, own: WaterAtTank, { other }: PlantBeside) {
  const buffered = tank?.ask({ ...hour, water: waterTogether([own, other.atTank ?? other.circuit]) });
  return { works: hour.inSeason || (buffered?.chargeRequestWh ?? 0) > 0, requestWh: buffered?.chargeRequestWh ?? hour.requestWh, operatingWaterC: buffered?.operatingWaterC ?? waterC,
    intoRooms(suppliedWh: number, restarting: boolean, machines: HeatOfHour, parts: PartsOfHome) {
      if (buffered === undefined) return undefined;
      const { deliveredWh, owedWh, recovered } = buffered.finish(suppliedWh, restarting);
      return { suppliedWh: deliveredWh * parts.heating, consumedWh: machines.consumedEnergy, left: wattHours(owedWh * parts.heating), othersLeftWh: owedWh * (1 - parts.heating), recovered: byArea(recovered, parts.area) };
    } };
}

/** Machines that warm the tanks first, and then the rooms in the time that is left. */
function withTanks(heating: AirWaterHeatPumpInput, { mode, tank, tanks, departureC }: NonNullable<CommonPumps['hotWater']>, heaters: Behind, cools: CoolingOfPlant | undefined, { frost, timePerMachine = false, refilledCold, standby, secondTankDraw, generator }: PumpRules) {
  const own = { ...owner, groupId: heating.groupId }, machine = prepareSharedAirWaterHeatPump({ kind: 'SHARED_AIR_OUTDOOR_WATER', ...own, heating, ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: mode.limits, performance: mode.performance } as SharedAirWaterHeatPumpInput['ecs'] }, frost);
  const declared = { ...tank, ...tankOwner, ...own } as IndirectHpStorageSystem, storage = prepareIndirectHpStorage(declared, secondTankDraw), leavesAt = celsius(departureC);
  const behind = behindTanks(heaters, declared, machine, tanks, generator);
  // ✅ Eq. 1948: the tank is at 55 °C, so its water cannot leave warmer.
  if (!(departureC <= 55)) throw new Error('The water leaves the tank of the machine at 55 °C at the most (Annexe III Eq. 1948).');
  const cooler = cools && prepareReversibleWaterMachine(machine.heating as Parameters<typeof prepareReversibleWaterMachine>[0], cools.machine, standby);
  const ambientOf = (heatingAuthorized: boolean, coolingAuthorized: boolean, outdoorAirC: Celsius) => storage.ambientFor({ heatingAuthorized, coolingAuthorized, outdoorAirC });
  let previous: IndirectHpStorageCheckpoint | undefined;
  const begin = (outdoorC: Celsius) => storage.initialCheckpoint(ambientOf(true, false, outdoorC)); // The heating is in season when the year starts (p. 85).
  const hour: HourOfMachines = ({ endHour, outdoorAirC, coldC, freshWh, left, drawnWh, waterC, heats, restarting, beside, atTank, cold }) => {
    const asked = askedOfHeatPump({ heatingFreshWh: freshWh, heatingWh: freshWh + left, hotWaterWh: drawnWh }, 1, undefined, beside), parts = asked.parts as PartsOfHome, part = partOfPlant(tanks, parts);
    const ambient = ambientOf(heats, cold?.authorized === true, outdoorAirC), plan = storage.planHour({ ...tankOwner, ...own, endHour, previous: previous!, ambient, enteringWater: celsiusToKelvin(enteringWithBoth(drawnWh, 0, beside, { departureC, coldC }, refilledCold)),
      downstreamTarget: celsiusToKelvin(leavesAt), drawOccurred: drawnWh > 0, freshDrawRequest: wattHours(asked.hotWaterWh / tanks) });
    const { availableFullLoadPowerPerMachine, identicalMachines } = sampleSharedEcsFullLoadPoint(machine, outdoorAirC, plan.exchangerViewC), { downstreamWaterC } = storage.chargeTemperature(plan, watts(availableFullLoadPowerPerMachine / tanks), identicalMachines);
    const { works, requestWh, operatingWaterC, intoRooms } = throughBuffer(heaters.buffer, { endHour, ambient, requestWh: asked.heatingWh, inSeason: heats, waterC }, atTank, beside);
    const hourOfAll: Parameters<typeof calculateSharedAirWaterHeatPumpHour>[1] = { ...own, endHour, outdoorAirC, ecsOnly: !works, ...(works && !heats ? { outsideHeatingSeason: true as const } : {}), ...(timePerMachine ? { hotWaterTimeCounted: identicalMachines / tanks } : {}),
      ecs: { ...own, service: 'ECS', storageAssemblyId: tankOwner.assemblyId, requestedEnergyIncludingCarry: wattHours(plan.currentControllerChargeRequest * tanks), downstreamWaterC, authorized: true },
      heating: { ...own, service: 'HEATING', requestedEnergyIncludingCarry: wattHours(requestWh), operatingWaterC, authorized: works } };
    const both = cooler && cold && tanksThenRooms(machine, cooler, hourOfAll, cold), whole = both?.whole ?? calculateSharedAirWaterHeatPumpHour(machine, hourOfAll);
    const request = plan.currentControllerChargeRequest, charge = whole.ecs.remainingEnergy > 0 ? wattHours(Math.min(whole.ecs.suppliedEnergy / tanks, request)) : request;
    const after = behind.hour({ endHour, ambient, heatingEnabled: heats, restarting, heatingLeftWh: whole.heating.remainingEnergy, heatingWaterC: waterC });
    const end = storage.finishHour(plan, charge, wattHours(request - charge), after.heatOfTank), { second, missingWh, fuelWh, recovered } = after.finish(parts, part), element = end.integratedBackup, { ecs, heating: rooms } = part.machine(whole), ofRooms = intoRooms(whole.heating.suppliedEnergy, restarting, rooms, parts) ?? { ...andHeaters(rooms, second), othersLeftWh: missingWh * (1 - parts.heating), recovered: NO_HEAT };
    const ofTanks = part.checkpoint(end.checkpoint).recoveredForNextHour;
    previous = end.checkpoint;
    return { cooling: both?.cooling, suppliedWh: ofRooms.suppliedWh, consumedWh: ofRooms.consumedWh, left: ofRooms.left, ...(fuelWh && { fuelWh: fuelWh.heating }), othersCarry: { heatingWh: ofRooms.othersLeftWh, hotWaterWh: 0 }, // What is left of the hot water stays with the tanks (Eq. 1953).
      water: { drawnFromTanksWh: part.ofTank(plan.deliveredDrawEnergy), notServedWh: part.ofTank(plan.unservedDrawEnergy), tankLossWh: part.ofTank(plan.standingLoss), electricityWh: ecs.consumedEnergy + part.ofTank(element?.consumedEnergy ?? 0),
        givenWh: ecs.suppliedEnergy + part.ofTank(element?.suppliedEnergy ?? 0), hotWaterTime: whole.ecsRuntimeFraction, ...(fuelWh && { fuelWh: fuelWh.hotWater }),
        recovered: together(together(ofTanks, recovered), ofRooms.recovered) } };
  };
  return { hour, /** What a part of the floor gets of the losses of the tanks at the start. */ start: (outdoorC: Celsius, area: number) => { previous = begin(outdoorC); behind.start(ambientOf(true, false, outdoorC)); return together(partOfPlant(tanks, { heating: 0, ecs: 0, area }).checkpoint(previous).recoveredForNextHour, byArea(heaters.buffer?.start(ambientOf(true, false, outdoorC)), area)); } };
}

/** What the rooms of a group ask of the plant in an hour, and `end`: their hour once the machines have worked. In the year of DH nothing cools and no fan counts. */
function hourOfRooms(rooms: ReturnType<typeof prepareRoomsOnWater>, need: HourOnPlant['need'], isCooled: boolean) {
  if (need.arriving === undefined) {
    const { warm, pumpsWh, recovered } = rooms.warm(need);
    return { warm, chilled: undefined, hasYearOfEnergy: false, end: ({ suppliedWh, consumedWh, cooling }: ByMachines): OfficeHeatingHour => ({ suppliedWh, consumedWh, fansWh: 0, networkWh: 0, pumpsWh, freshHeatWh: warm.freshWh, cooling, recovered }) };
  }
  const { warm, cold, end } = rooms.hour(need);
  const chilled: ColdOnPlant | undefined = isCooled ? { askedWh: cold.freshWh, on: cold.on, waterC: cold.meanC, designC: rooms.coldSide.designC, restarting: need.restarting, authorized: need.cooling?.authorized === true } : undefined;
  return { warm, chilled, hasYearOfEnergy: true, end };
}

/** The part of a use in the cold of the hour. */
function coldOfUse({ cooling, cold, chilled }: { readonly cooling: ReturnType<HourOfMachines>['cooling']; readonly cold: ColdAskedOfPlant | undefined; readonly chilled: ColdOnPlant | undefined }): OfficeHeatingHour['cooling'] {
  if (!cooling || !cold || !chilled) return NO_COLD;
  return { suppliedWh: cooling.suppliedEnergy * cold.part, consumedWh: cooling.consumedEnergy * cold.part, freshWh: chilled.askedWh };
}

/** The group on common heat pumps, through the year. */
function prepareOnCommonPumps({ heating, hotWater, usage }: DeclaredOnPlant<OfficeAirWaterCircuits>, group: Pick<ThermalGroup, 'id' | 'area'>, site: ExteriorBaseTemperatureSite, { machines, zone }: OnCommonPlant<CommonPumps>, rules: PumpRules): PreparedOnCommonPlant {
  const { hotWater: _unused, identicalMachines = 1, ...mode } = machines.pumps, heatingMode = { kind: 'AIR_OUTDOOR_WATER_HEATING', ...owner, groupId: group.id, service: 'HEATING', identicalMachines, ...mode } as AirWaterHeatPumpInput;
  const ofRooms = prepareRoomsOnWater(heating, group, site), { highestC, highestDepartureC } = ofRooms.warmSide, control = waterControlOf(heating.constantWaterC, highestC);
  const behind = behindMachines(machines, group.id, highestDepartureC), tanks = machines.hotWater && withTanks(heatingMode, machines.hotWater, behind, machines.cooling, rules), hourOf = tanks?.hour ?? roomsAlone(heatingMode, behind, machines.cooling, rules);
  const ofTank = hotWater?.kind === 'TANK_OF_THE_MACHINE' ? hotWater : undefined, drawsOf = ofTank && prepareDrawsFromBoiler(ofTank, group, owner.generationId, lengthOf(ofTank.pipes, group.area, usage), waterOfUse(usage));
  let left = wattHours(0), leftCold = wattHours(0), coldOfPlant = NO_COLD_YET, othersCarry: OthersCarry | undefined, warmWater = { generationId: owner.generationId, endHour: 0, operatingWaterC: celsius(20) }, started = false;
  const start = (outdoorC: Celsius) => { started = true; return tanks?.start(outdoorC, zone.areaShare) ?? { convective: watts(0), radiative: watts(0) }; };
  return { heaters: { ...ofRooms.heaters, advance() { throw new Error('A plant of several uses is asked by all of them together.'); } }, makesHotWater: drawsOf !== undefined,
    start: ({ temperature }: WeatherData) => ({ tank: undefined, recovered: start(temperature) }),
    *hour({ endHour, climate, air, need, water }: HourOnPlant): Generator<PlantRequest, ServedByPlant, unknown> {
      if (!started) start(climate.temperature); // The hot water of these rooms comes from elsewhere, and others have a tank here.
      const { authorized, restarting, outdoorC } = need, own = hourOfRooms(ofRooms, need, heating.cooling !== undefined), { freshWh, meanC: networkMeanC } = own.warm, { chilled } = own, draws = drawsOf?.(endHour, climate.coldWaterTemperature, air.mean, water!), drawnWh = draws?.askedWh ?? 0;
      // Its circuits have pipes of their own, so the other uses need to know of its heat alone.
      const asked = { ...AT_REST, heatingWh: freshWh, networkMeanC, designMeanC: highestC, relaunch: restarting, heatingAuthorized: authorized, drawnWh, hotWaterWh: drawnWh, atTank: own.warm.atTank };
      const { beside } = yield* askTogether(zone, othersCarry, () => undefined, () => ({ asked: { ...asked, ...(chilled && { chilled }) }, airK: air.end })), heats = authorized || beside.other.heatingAuthorized;
      warmWater = selectHydraulicHeatingTemperature({ generationId: owner.generationId, endHour, ...temperatureOperandsOfPlant<HydraulicHeatingGenerationControl>({ control, relaunch: restarting, freshRequest: freshWh, priorCarry: left, networkMeanC }, beside), previous: warmWater }).next;
      const cold = machines.cooling && own.hasYearOfEnergy ? coldAskedOfPlant(chilled, beside, leftCold, coldOfPlant, machines.cooling.constantWaterC) : undefined;
      const end = hourOf({ endHour, outdoorAirC: outdoorC, coldC: celsius(climate.coldWaterTemperature ?? 10), freshWh, left, drawnWh, waterC: warmWater.operatingWaterC, heats, restarting: restarting || beside.other.relaunch, beside, atTank: own.warm.atTank, cold });
      const askedWh = freshWh + left + beside.other.heatingWh + beside.carry.heatingWh;
      left = end.left;
      if (cold) ({ ownWh: leftCold, state: coldOfPlant } = coldLeftOver(cold, end.cooling!.remainingEnergy));
      othersCarry = end.othersCarry;
      const { suppliedWh, consumedWh } = end, cooling = coldOfUse({ cooling: end.cooling, cold, chilled });
      // ✅ isreport of Tableau 61 (p. 343) is that of the generation, so what the machines owe to others counts too.
      const ofHour = own.end({ suppliedWh, consumedWh, cooling, owed: { heat: isStillMissing(askedWh, askedWh - left - end.othersCarry.heatingWh), cold: cold !== undefined && isStillMissing(cold.requestedWh, cold.requestedWh - end.cooling!.remainingEnergy) } });
      const fromTanks = end.water?.recovered, heat = { ...ofHour, ...(end.fuelWh !== undefined && { fuelWh: end.fuelWh }), recovered: { convective: ofHour.recovered.convective + (fromTanks?.convective ?? 0), radiative: ofHour.recovered.radiative + (fromTanks?.radiative ?? 0) } };
      if (draws === undefined || end.water === undefined) return { heat };
      const { recovered: _tanks, ...served } = end.water, { atTapsWh, pipeLossWh, drew, recovered: ofPipes } = draws;
      return { heat, drawn: { ...served, atTapsWh, pipeLossWh, next: { tank: undefined, drew, recovered: ofPipes } } };
    } };
}

const isOnPumps = (declared: DeclaredOnPlant): declared is DeclaredOnPlant<OfficeAirWaterCircuits> => declared.heating.kind === 'AIR_TO_WATER_CIRCUITS';
/** The group on the plant that it has with other uses, through the year. The rules are those that homes take for the same plant. */
export function prepareOnCommonPlant(declared: DeclaredOnPlant, group: Pick<ThermalGroup, 'id' | 'area'>, site: ExteriorBaseTemperatureSite, { machines, ...place }: OnCommonPlant, rules: PumpRules = {}): PreparedOnCommonPlant {
  if (isOnPumps(declared)) return prepareOnCommonPumps(declared, group, site, { ...place, machines: machines as CommonPumps }, rules);
  return prepareOnCommonBoilers(declared as Parameters<typeof prepareOnCommonBoilers>[0], group, site, { ...place, machines: machines as CommonBoilers }, rules.generator, rules.refilledCold);
}
