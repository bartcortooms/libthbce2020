/**
 * Offices or teaching on boilers or a heat network that also serve other uses of the building, such as homes above a school (AMB-462). Heat pumps: office-common-pumps.ts.
 * Every use follows the whole plant, with what all of them ask in the same hour, and takes its part: of the fuel, the heat bought and the electricity by what it
 * asks (Annexe III Eqs. 990 to 998, pp. 666 to 669), and of the losses in the heated rooms by floor area (Eqs. 988 and 2362). It is the plant of two zones of flats
 * (AMB-220, AMB-221), which the homes of the building calculate beside this one.
 */
import type { ExteriorBaseTemperatureSite } from '../core/climate/site-base-temperature.js';
import type { WeatherData } from '../core/climate/types.js';
import { forHotWater } from '../core/generation/heat-network-substation.js';
import { isSubstation, prepareSharedHeatGenerator, type GeneratorRules, type SharedHeatGeneratorDeclaration } from '../core/generation/shared-heat-generator.js';
import type { UsageType } from '../core/building/types.js';
import type { TankRefilledCold } from '../core/thermal-model/hot-water-loop.js';
import { askTogether, AT_REST, type PlantRequest, type ZoneOnPlant } from '../core/thermal-model/zones-on-one-plant.js';
import type { ThermalGroup } from '../core/types.js';
import { celsius, celsiusToKelvin, wattHours, watts, type Kelvin } from '../utils/units.js';
import { fuelOf, isOfBoiler, prepareDrawsFromBoiler, type OfficeBoilerHeating } from './office-boiler.js';
import type { NeedOfRooms, OfficeAirWaterCircuits } from './office-circuits.js';
import type { CommonPumps } from './office-common-pumps.js';
import type { OfficeHeatedFloor, OfficeHeatingEmitter } from './office-dh.js';
import { prepareWarmCircuits, type OfficeNetworkHeating } from './office-heat-network.js';
import { emitterOf, NO_COLD, type OfficeHeating, type OfficeHeatingHour, type PreparedOfficeHeating, type WarmWaterNeed } from './office-heating.js';
import { lengthOf, waterOfUse, type OfficeHotWater, type OfficeHotWaterHour, type OfficeHotWaterState } from './office-hot-water.js';
import { aroundMachineC } from './office-one-machine.js';
import { prepareSharedBoilerTank, type SharedBoilerTank } from './shared-boiler-tank.js';
import { advanceSharedGasRadiatorGeneration, ambientsOf, type PlantMemory, type SharedGasHeatingCheckpoint, type SharedGasRadiatorHeatingInstallation } from './shared-gas-radiator-heating.js';
import type { SharedGenerationSeason } from './thc-hourly-controls.js';

/** The boilers or substations that all uses describe alike. */
export interface CommonBoilers {
  readonly generator: SharedHeatGeneratorDeclaration;
  /** b of the space around them. It changes nothing in the heated volume. */
  readonly bufferFactor: number;
  /** Absent when no use has its hot water from them. */
  readonly hotWater?: { /** °C of the water in the boilers while they make hot water. Absent with a tank. */ readonly boilerWaterC?: number; readonly tank?: SharedBoilerTank; /** °C of the water that leaves for the taps, the same for all uses. */ readonly departureC: number };
}
/** What all uses describe alike: boilers, substations or heat pumps. */
export type CommonMachines = CommonBoilers | CommonPumps;
/** A group on such a plant. */
export interface OnCommonPlant<Machines extends CommonMachines = CommonMachines> {
  readonly machines: Machines;
  readonly zone: ZoneOnPlant;
  /** In the year of the energy, when the networks cannot be closed off (Eqs. 839 and 840). */
  readonly season?: SharedGenerationSeason;
}
/** The heating that can serve other uses too. */
export type CommonHeating = OfficeBoilerHeating | OfficeNetworkHeating | OfficeAirWaterCircuits;
export const canBeCommon = (heating: OfficeHeating | undefined): heating is CommonHeating => heating?.kind === 'BOILER' || heating?.kind === 'HEAT_NETWORK' || heating?.kind === 'AIR_TO_WATER_CIRCUITS';

export interface HourOnPlant {
  readonly endHour: number;
  readonly climate: WeatherData;
  /** The air of the rooms, in the mean of the hour and at its end. */
  readonly air: { readonly mean: Kelvin; readonly end: Kelvin };
  /** With all of `OfficeHeatingNeed` in the year of the energy. In that of DH nothing cools and no fan counts, and `arriving` is absent. */
  readonly need: WarmWaterNeed & { readonly authorized: boolean; readonly arriving?: never } | NeedOfRooms;
  readonly water: OfficeHotWaterState | undefined;
}
export interface ServedByPlant { readonly heat: OfficeHeatingHour; /** Absent when something else makes the hot water. */ readonly drawn?: OfficeHotWaterHour }

/** W, of all machines that make hot water. */
function powerOf(generator: SharedHeatGeneratorDeclaration) {
  const { nominalPower, count } = isSubstation(generator) ? forHotWater(generator) : generator;
  return nominalPower * count;
}
const idle = { suppliedEnergy: wattHours(0), waterTemperatureC: 20, runtimeRatio: 0 };

export interface DeclaredOnPlant<Heating extends CommonHeating = CommonHeating> { readonly heating: Heating; readonly emitter: OfficeHeatingEmitter | OfficeHeatedFloor | undefined; readonly hotWater: OfficeHotWater | undefined; readonly usage: UsageType }
/** The group on the common plant, through the year. `rules` and `refilledCold` are those that homes take for the same plant. */
export function prepareOnCommonBoilers({ heating, emitter, hotWater, usage }: DeclaredOnPlant<OfficeBoilerHeating | OfficeNetworkHeating>, group: Pick<ThermalGroup, 'id' | 'area'>, site: ExteriorBaseTemperatureSite, { machines, zone }: OnCommonPlant<CommonBoilers>, rules?: GeneratorRules, refilledCold?: TankRefilledCold) {
  if (emitter === undefined || 'kind' in emitter) throw new Error('A heated floor behind a boiler or on a heat network is not calculated for offices yet.');
  const { bufferFactor } = machines, generator = { ...machines.generator, groupId: group.id } as SharedHeatGeneratorDeclaration, { generatorId, generationId, location } = generator;
  const { tank: declaredTank, boilerWaterC } = machines.hotWater ?? {};
  const plant: Parameters<typeof advanceSharedGasRadiatorGeneration>[0] = {
    installation: { ecsOperatingWaterC: boilerWaterC ?? 20, homes: 1 } as unknown as Parameters<typeof advanceSharedGasRadiatorGeneration>[0]['installation'],
    boiler: prepareSharedHeatGenerator(generator, rules), hypothesis: refilledCold,
    tank: declaredTank && prepareSharedBoilerTank(declaredTank, generator, bufferFactor, watts(powerOf(generator)), 1, rules?.tankExchanger) };
  const circuits = prepareWarmCircuits(heating, group.id, site), ofBoiler = isOfBoiler(hotWater) ? hotWater : undefined;
  const drawsOf = ofBoiler && prepareDrawsFromBoiler(ofBoiler, group, generationId, lengthOf(ofBoiler.pipes, group.area, usage), waterOfUse(usage)), departureC = celsius(machines.hotWater?.departureC ?? 50);
  let left = wattHours(0), owed = wattHours(0);
  let state: SharedGasHeatingCheckpoint & PlantMemory = { boiler: { generatorId, generationId, groupId: group.id, endHour: 0, ecs: idle, heating: idle }, recoveredGenerationHeat: { convective: wattHours(0), radiative: wattHours(0) } };

  const heaters: PreparedOfficeHeating = { emitter: emitterOf(emitter), pipes: circuits.pipes, advance() { throw new Error('A plant of several uses is asked by all of them together.'); } };
  return { heaters, makesHotWater: drawsOf !== undefined,
    /** The tanks begin the year warm, and the heating is in season then (p. 85). */
    start({ temperature }: WeatherData): OfficeHotWaterState {
      const { tank } = plant, first = tank?.heatsRooms ? tank.storage.initialCheckpoint(celsiusToKelvin(celsius(aroundMachineC({ location, bufferFactor }, { heating: true, cooling: false }, temperature)))).recoveredForNextHour : undefined, part = zone.areaShare * (tank?.count ?? 0);
      return { tank: undefined, recovered: { convective: watts(part * (first?.convective ?? 0)), radiative: watts(part * (first?.radiative ?? 0)) } };
    },
    *hour({ endHour, climate, air, need, water }: HourOnPlant): Generator<PlantRequest, ServedByPlant, unknown> {
      const { authorized, outdoorC } = need, { freshWh, networkMeanC, pumpsWh, recovered } = circuits.ask(need), draws = drawsOf?.(endHour, climate.coldWaterTemperature, air.mean, water!), drawnWh = draws?.askedWh ?? 0;
      // Its circuits have pipes of their own, so the other uses need to know of its heat alone.
      const asked = { ...AT_REST, heatingWh: freshWh, networkMeanC, designMeanC: circuits.highestC, relaunch: need.restarting, heatingAuthorized: authorized, drawnWh, hotWaterWh: drawnWh };
      const { beside } = yield* askTogether(zone, state.othersCarry, () => undefined, () => ({ asked, airK: air.end }));
      const heatingEnabled = authorized || beside.other.heatingAuthorized, waterTemperatureC = circuits.temperature(endHour, { freshWh, networkMeanC }, need.restarting, left, beside);
      const step = advanceSharedGasRadiatorGeneration(plant, { endHour, heatingEnabled, ecsEnabled: machines.hotWater !== undefined, ...ambientsOf({ generator, unheatedBufferFactor: bufferFactor } as SharedGasRadiatorHeatingInstallation, heatingEnabled, outdoorC),
        fresh: { heatingWh: freshWh, hotWaterWh: drawnWh, loopLossWh: 0 }, heating: { requestedEnergyIncludingCarry: wattHours(freshWh + left), waterTemperatureC },
        hotWaterCarryWh: owed, coldC: celsius(climate.coldWaterTemperature ?? 10), departureC }, state, beside);
      const { generation: { heating: rooms, ecs }, hotWater: served, storage, nextState } = step, { recoveredGenerationHeat: warm } = nextState;
      left = rooms.remainingEnergy;
      owed = storage === undefined ? served.remainingEnergy : wattHours(0); // With a tank it stays with the tank (Eq. 1953).
      state = nextState;
      const heat: OfficeHeatingHour = { suppliedWh: rooms.suppliedEnergy, consumedWh: rooms.auxiliaryEnergy, fansWh: 0, pumpsWh, freshHeatWh: freshWh, cooling: NO_COLD, networkWh: rooms.networkEnergy ?? 0, ...(heating.kind === 'BOILER' && { fuelWh: fuelOf(rooms) }),
        recovered: { convective: recovered.convective + warm.convective, radiative: recovered.radiative + warm.radiative } };
      if (draws === undefined) return { heat };
      const { atTapsWh, pipeLossWh, drew, recovered: ofPipes } = draws;
      return { heat, drawn: { atTapsWh, pipeLossWh, drawnFromTanksWh: served.suppliedEnergy, notServedWh: served.remainingEnergy, tankLossWh: storage?.tank.standingLossEnergy ?? 0, electricityWh: ecs.auxiliaryEnergy, fuelWh: fuelOf(ecs), givenWh: ecs.suppliedEnergy, hotWaterTime: ecs.runtimeRatio,
        next: { tank: undefined, drew, recovered: ofPipes } } };
    } };
}
export type PreparedOnCommonPlant = ReturnType<typeof prepareOnCommonBoilers>;
