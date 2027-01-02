/**
 * Gas or wood boilers that heat the radiators of offices or teaching, and the coil of their ventilation unit, and may make the hot water, with or without a tank.
 * The boilers, the tank and the circuits are those of homes. In each hour hot water comes first, and the rooms get the time that is left (AMB-098).
 * @source ✅ Annexe III §8.19 (boilers, Tables 115 to 122 and Eqs. 1072 to 1118, pp. 694 to 709), §8.17.3.5 (temperature of the water, and the air around the generation, p. 670),
 * §9.7 (pipes to the taps) and §9.14 (tank with an exchanger, pp. 1153 to 1163). Interpretation: AMB-650, with those of the boilers of homes.
 */
import type { ExteriorBaseTemperatureSite } from '../core/climate/site-base-temperature.js';
import type { WeatherData } from '../core/climate/types.js';
import { burnsWood, calculateSharedHeatGeneratorHour, prepareSharedHeatGenerator, type GeneratorRules } from '../core/generation/shared-heat-generator.js';
import type { SharedBoilerHour, SharedNaturalGasCondensingBoilerDeclaration, SharedNaturalGasCondensingBoilerState } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import type { WoodBoilerDeclaration } from '../core/generation/wood-boiler.js';
import { calculateDhStorageSecondaryDistributionHour, type DhStorageSecondaryDistributionInput } from '../core/thermal-model/dh-domestic-hot-water.js';
import { prepareOfficeEcsDemand, type EcsOutlets } from '../core/thermal-model/dh-ecs-demand.js';
import type { IndirectHpStorageCheckpoint } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { hotWaterLitres } from '../core/thermal-model/dh-joule-storage.js';
import type { RoomSeasons } from '../core/thermal-model/tank-place.js';
import type { ThermalGroup } from '../core/types.js';
import { celsius, celsiusToKelvin, meters, squareMeters, wattHours, watts, wattsPerKelvin, type Kelvin } from '../utils/units.js';
import { recoverGasGeneration } from './gas-radiator-heating.js';
import type { OfficeEquipment, OfficeHeatedFloor, OfficeHeatingEmitter } from './office-dh.js';
import { prepareWarmCircuits, type OfficeWarmCircuits, type SharedWithUses } from './office-heat-network.js';
import { emitterOf, NO_COLD, type PreparedOfficeHeating } from './office-heating.js';
import type { OfficeHotWaterHour, OfficeHotWaterPipes, OfficeHotWaterState, PreparedOfficeHotWater, WaterOfUse } from './office-hot-water.js';
import { aroundMachineC, type OfficeMachineTank } from './office-one-machine.js';
import { prepareSharedBoilerTank } from './shared-boiler-tank.js';
import type { ThCHeatingProgramming } from './thc-hourly-controls.js';

type OfOwner = 'service' | 'generatorId' | 'generationId' | 'groupId' | 'productId' | 'source' | 'basis';
type WithoutOwner<Boiler> = Boiler extends unknown ? Omit<Boiler, OfOwner> : never;
/** One of `count` equal boilers, in the words of those of homes. Efficiencies are on the higher heating value. */
export type OfficeBoiler = WithoutOwner<SharedNaturalGasCondensingBoilerDeclaration | WoodBoilerDeclaration>;

/** The gas ones, which can also stand behind heat pumps (AMB-691). */
export type OfficeGasBoiler = WithoutOwner<SharedNaturalGasCondensingBoilerDeclaration>;

export interface OfficeBoilerHeating extends OfficeWarmCircuits, SharedWithUses {
  readonly kind: 'BOILER';
  /** What starts the heating again before people come back (Tableau 92). */
  readonly restart: ThCHeatingProgramming['kind'];
  readonly boiler: OfficeBoiler;
}

/** The boilers of the heating warm the water at the moment of use. */
export interface OfficeWaterFromBoiler {
  readonly kind: 'FROM_THE_BOILER';
  /** °C of the water in the boiler while it makes hot water. */
  readonly boilerWaterC: number;
  readonly pipes: OfficeHotWaterPipes;
  readonly taps: EcsOutlets;
  /** The m² that the project counts for its need of hot water. Omit for the useful area. */
  readonly needAreaM2?: number;
}
/** The boilers of the heating keep `count` equal tanks warm through an exchanger. The tanks stand beside them. */
export interface OfficeBoilerTank extends Pick<OfficeMachineTank, 'volumeL' | 'maximumTemperatureC' | 'controller' | 'exchangerHeight' | 'pipes' | 'taps' | 'needAreaM2'> {
  readonly kind: 'TANK_OF_THE_BOILER';
  readonly count: number;
  readonly loss: OfficeMachineTank['loss'] | { readonly status: 'DEFAULT' };
}
export type OfficeWaterOfBoiler = OfficeWaterFromBoiler | OfficeBoilerTank;
export const isOfBoiler = (water: { readonly kind: string } | undefined): water is OfficeWaterOfBoiler => water?.kind === 'FROM_THE_BOILER' || water?.kind === 'TANK_OF_THE_BOILER';

const owner = (groupId: string) => ({ generatorId: 'boiler', generationId: 'heating', groupId });
const idle = { suppliedEnergy: wattHours(0), waterTemperatureC: 20, runtimeRatio: 0 }, NOTHING = { requestedEnergyIncludingCarry: wattHours(0), waterTemperatureC: 20 };
/** What the boilers are asked for one service, and the seasons of the rooms. */
interface Asked { readonly requestedWh: number; readonly waterC: number; readonly rooms: RoomSeasons; readonly outdoorC: number }

export const fuelOf = ({ gasEnergy, woodEnergy }: Pick<SharedBoilerHour['ecs'], 'gasEnergy' | 'woodEnergy'>) => woodEnergy ?? gasEnergy;

/** The boilers in the words of those of homes. */
export const boilersIn = ({ boiler }: Pick<OfficeBoilerHeating, 'boiler'>, groupId: string) => ({ ...boiler, ...owner(groupId), service: 'HEATING_AND_ECS', productId: 'boiler', source: 'officeEquipment.heating.boiler', basis: 'ACTUAL_DECLARATION' }) as Parameters<typeof prepareSharedHeatGenerator>[0];

/** The boilers through the year. In an hour `forWater` comes first, where they make hot water, and then `forRooms`, which ends the hour. */
export function prepareOfficeBoilers(declared: OfficeBoilerHeating, groupId: string, rules?: GeneratorRules) {
  const { boiler, bufferFactor = 1 } = declared;
  const names = owner(groupId), machine = prepareSharedHeatGenerator(boilersIn(declared, groupId), rules);
  const place = { location: boiler.location, bufferFactor };
  let previous: SharedNaturalGasCondensingBoilerState = { ...names, endHour: 0, ecs: idle, heating: idle }, water: { readonly endHour: number; readonly asked: Asked } | undefined;
  const run = (endHour: number, { rooms, outdoorC }: Asked, ofWater: Asked | undefined, ofRooms: Asked | undefined) => calculateSharedHeatGeneratorHour(machine, { ...names, endHour, heatingEnabled: rooms.heating, ecsEnabled: ofWater !== undefined,
    ambientTemperatureC: celsius(aroundMachineC(place, rooms, outdoorC)), previous,
    ecs: ofWater ? { requestedEnergyIncludingCarry: wattHours(ofWater.requestedWh), waterTemperatureC: ofWater.waterC } : NOTHING,
    heating: ofRooms ? { requestedEnergyIncludingCarry: wattHours(ofRooms.requestedWh), waterTemperatureC: ofRooms.waterC } : NOTHING });
  return { names, powerW: boiler.nominalPower * boiler.count, place,
    /** Hot water does not wait for the rooms, so its part of the hour is the same whatever they ask. */
    forWater(endHour: number, asked: Asked) {
      water = { endHour, asked };
      return run(endHour, asked, asked, undefined).ecs;
    },
    forRooms(endHour: number, asked: Asked) {
      const hour = run(endHour, asked, water?.endHour === endHour ? water.asked : undefined, asked);
      previous = hour.nextState;
      return hour;
    } };
}
export type PreparedOfficeBoilers = ReturnType<typeof prepareOfficeBoilers>;

export function prepareBoilerForRooms(declared: OfficeBoilerHeating, emitter: OfficeHeatingEmitter | OfficeHeatedFloor, groupId: string, site: ExteriorBaseTemperatureSite, boilers = prepareOfficeBoilers(declared, groupId)): PreparedOfficeHeating {
  if ('kind' in emitter) throw new Error('A heated floor behind a boiler is not calculated for offices yet.');
  const circuits = prepareWarmCircuits(declared, groupId, site);
  let left = wattHours(0);
  return { emitter: emitterOf(emitter), pipes: circuits.pipes, warmsRoomsItself: true,
    advance(need) {
      const { endHour, authorized, outdoorC } = need, { freshWh, waterC, pumpsWh, recovered } = circuits.hour(endHour, need, left);
      const { heating, componentAmbientEnergy } = boilers.forRooms(endHour, { requestedWh: freshWh + left, waterC, rooms: { heating: authorized, cooling: false }, outdoorC });
      left = heating.remainingEnergy;
      const ofBoiler = recoverGasGeneration(componentAmbientEnergy); // Eq. 2362, for the next hour.
      return { suppliedWh: heating.suppliedEnergy, consumedWh: heating.auxiliaryEnergy, fansWh: 0, pumpsWh, networkWh: 0, fuelWh: fuelOf(heating), freshHeatWh: freshWh, cooling: NO_COLD,
        recovered: { convective: recovered.convective + ofBoiler.convective, radiative: recovered.radiative + ofBoiler.radiative } };
    } };
}

const names = { assemblyId: 'boiler', networkId: 'taps', emitterId: 'taps' };
type TankDeclaration = Parameters<typeof prepareSharedBoilerTank>[0];
/** The tanks in the words of those of homes. */
export function tankOfBoiler({ count, volumeL, loss, maximumTemperatureC, controller: { sensorZone, programming, hysteresis }, exchangerHeight }: OfficeBoilerTank): TankDeclaration {
  return { tankId: 'tank', count, volume: hotWaterLitres(volumeL), maximumTemperature: celsiusToKelvin(celsius(maximumTemperatureC)), chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: exchangerHeight },
    controller: { baseSensorZone: sensorZone, programming, hysteresis },
    ...(loss.status === 'DEFAULT' ? { standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK' } : { standingLossStatus: loss.status, standingLossCoefficient: wattsPerKelvin(loss.wattsPerKelvin) }) } as TankDeclaration;
}

/** What the taps of the group draw from boilers, from heaters without a tank or from a tank that other uses also have, in an hour, with the losses of the pipes. `lengthM` is the length of those pipes. */
export function prepareDrawsFromBoiler({ pipes, taps, needAreaM2 }: Pick<OfficeWaterOfBoiler, 'pipes' | 'taps' | 'needAreaM2'>, { id: groupId, area }: Pick<ThermalGroup, 'id' | 'area'>, generationId: string, lengthM: number, ofUse: WaterOfUse) {
  if (pipes.outside !== undefined) throw new Error('Pipes outside the heated volume are not calculated yet for this hot water of offices, only for electric tanks.');
  const demandOf = prepareOfficeEcsDemand({ kind: 'OFFICE_ECS_EMITTER', emitterId: names.emitterId, groupId, generationId, secondaryNetworkId: names.networkId, servedArea: squareMeters(needAreaM2 ?? area), ...taps, ...ofUse.emitter });
  // §9.7.3 has one calculation for the pipes to the taps, from a tank or from the boiler.
  const network: DhStorageSecondaryDistributionInput = { kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', groupId, networkId: names.networkId, storageAssemblyId: names.assemblyId, heatedPipeLength: meters(lengthM),
    pipeInternalDiameter: meters(pipes.internalDiameterM), identicalNetworks: 1, distributionTemperature: celsius(pipes.temperatureC), outsidePipe: 'NONE', primaryNetwork: 'NONE', greywaterRecovery: 'NONE', drawSchedule: 'OFFICE_CONVENTIONAL_DEMAND', ...ofUse.network };
  return (endHour: number, coldWaterTemperature: WeatherData['coldWaterTemperature'], meanAirTemperature: Kelvin, previous: OfficeHotWaterState) => {
    if (coldWaterTemperature === undefined) throw new Error('The hot water of offices needs the temperature of the cold water of every hour.');
    const demand = demandOf.evaluate({ groupId, emitterId: names.emitterId, endHour, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour, temperature: coldWaterTemperature } }), drew = demand.energyDemand > 0;
    const { pipeLoss, recoveredForNextHour } = calculateDhStorageSecondaryDistributionHour(network, { hour: endHour, groupId, meanAirTemperature, drawOccurred: drew, previousDraw: { endHour: endHour - 1, occurred: previous.drew === true } });
    return { drew, coldC: coldWaterTemperature, atTapsWh: demand.energyDemand, pipeLossWh: pipeLoss, askedWh: demand.energyDemand + pipeLoss, recovered: recoveredForNextHour };
  };
}

/** The hot water of these boilers. `lengthM` is the length of the pipes to the taps. */
export function prepareWaterOfBoiler(declared: OfficeWaterOfBoiler, { boiler, bufferFactor = 1 }: OfficeBoilerHeating, { id: groupId, area }: Pick<ThermalGroup, 'id' | 'area'>, lengthM: number, ofUse: WaterOfUse, boilers: PreparedOfficeBoilers): PreparedOfficeHotWater {
  const { pipes } = declared, drawsOf = prepareDrawsFromBoiler(declared, { id: groupId, area }, boilers.names.generationId, lengthM, ofUse);
  const tank = declared.kind === 'TANK_OF_THE_BOILER' ? prepareSharedBoilerTank(tankOfBoiler(declared), { kind: boiler.kind, ...boilers.names, location: boiler.location }, bufferFactor, watts(boilers.powerW), 1) : undefined;
  if (tank !== undefined && !(pipes.temperatureC <= 55)) throw new Error('The water leaves the tank of the boiler at 55 °C at the most (Annexe III Eq. 1948).');
  const boilerWaterC = declared.kind === 'FROM_THE_BOILER' ? declared.boilerWaterC : 0;
  if (tank === undefined && !(boilerWaterC >= 30 && boilerWaterC <= 100)) throw new Error('boilerWaterC: give how warm the water in the boiler is while it makes hot water, from 30 to 100 °C.');

  /** What leaves for the taps in the hour, from the tanks or from the boilers. */
  function supply(endHour: number, askedWh: number, coldC: number, previous: OfficeHotWaterState, around: Pick<Asked, 'rooms' | 'outdoorC'>) {
    if (tank === undefined) {
      const ofWater = boilers.forWater(endHour, { ...around, requestedWh: askedWh + (previous.owedWh ?? 0), waterC: boilerWaterC });
      return { ofWater, deliveredWh: ofWater.suppliedEnergy, owedWh: ofWater.remainingEnergy, lossWh: 0, checkpoint: undefined };
    }
    const cold = celsius(coldC), plan = tank.plan({ endHour, previous: previous.tank as IndirectHpStorageCheckpoint | undefined, ambientC: celsius(aroundMachineC(boilers.place, around.rooms, around.outdoorC)), enteringC: cold, coldC: cold,
      departureC: celsius(pipes.temperatureC), askedWh, tapsWh: askedWh, loopWh: 0 });
    const ofWater = boilers.forWater(endHour, { ...around, requestedWh: plan.chargeWh, waterC: plan.waterC }), finished = tank.finish(plan, ofWater.suppliedEnergy, ofWater.remainingEnergy);
    return { ofWater, deliveredWh: tank.count * plan.hour.deliveredDrawEnergy, owedWh: tank.count * plan.hour.unservedDrawEnergy, lossWh: tank.count * finished.standingLossEnergy, checkpoint: finished.checkpoint };
  }

  function hourOf(endHour: number, { coldWaterTemperature, temperature: outdoorC }: WeatherData, meanAirTemperature: Kelvin, previous: OfficeHotWaterState, rooms: RoomSeasons): OfficeHotWaterHour {
    const { drew, coldC, atTapsWh, pipeLossWh, askedWh, recovered: fromPipes } = drawsOf(endHour, coldWaterTemperature, meanAirTemperature, previous);
    const { ofWater, deliveredWh, owedWh, lossWh, checkpoint } = supply(endHour, askedWh, coldC, previous, { rooms, outdoorC });
    // Eqs. 1961, 1962 and 2362: tanks in the heated rooms warm them, as the boilers do.
    const fromTank = recoverGasGeneration(wattHours(boiler.location === 'HEATED_VOLUME' ? lossWh : 0));
    return { atTapsWh, drawnFromTanksWh: deliveredWh, notServedWh: owedWh, pipeLossWh, tankLossWh: lossWh, electricityWh: ofWater.auxiliaryEnergy, fuelWh: fuelOf(ofWater),
      hotWaterTime: ofWater.runtimeRatio, givenWh: ofWater.suppliedEnergy,
      next: { tank: checkpoint, drew, owedWh: tank === undefined ? owedWh : 0, recovered: { convective: watts(fromTank.convective + fromPipes.convective), radiative: watts(fromTank.radiative + fromPipes.radiative) } } };
  }
  return {
    // The tanks begin the year warm, and the heating is in season then (p. 85).
    start({ temperature }) {
      const first = tank?.storage.initialCheckpoint(celsiusToKelvin(celsius(aroundMachineC(boilers.place, { heating: true, cooling: false }, temperature))));
      return { tank: first, recovered: { convective: watts((tank?.count ?? 0) * (first?.recoveredForNextHour.convective ?? 0)), radiative: watts((tank?.count ?? 0) * (first?.recoveredForNextHour.radiative ?? 0)) } };
    },
    advance: (endHour, climate, meanAirTemperature, previous, rooms) => hourOf(endHour, climate, meanAirTemperature, previous, rooms)
  };
}

/** What the boilers burn. */
export const carrierOf = ({ boiler }: Pick<OfficeBoilerHeating, 'boiler'>): 'NATURAL_GAS' | 'WOOD' => burnsWood(boiler) ? 'WOOD' : 'NATURAL_GAS';
/** The same for boilers alone or behind heat pumps (AMB-691), or undefined where nothing burns. */
export const carrierBehind = (heating: OfficeEquipment['heating']) => heating?.kind === 'BOILER' ? carrierOf(heating) : heating?.kind === 'AIR_TO_WATER_CIRCUITS' && heating.backup && 'boiler' in heating.backup ? carrierOf(heating.backup) : undefined;
