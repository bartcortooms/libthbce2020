/** REQ-102: one common boiler, separately attributable radiator and ECS services, with or without a tank for the hot water. */
import { burnsWood, calculateSharedHeatGeneratorHour, isSubstation, prepareSharedHeatGenerator, type GeneratorRules, type SharedHeatGeneratorDeclaration } from '../core/generation/shared-heat-generator.js';
import { forHotWater } from '../core/generation/heat-network-substation.js';
import { partOfBoilerHour, type BoilerParts, type SharedBoilerHour, type SharedNaturalGasCondensingBoilerState,
  type SharedBoilerServiceRequest, type SharedNaturalGasCondensingBoilerHourRequest } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import type { IndirectHpStorageCheckpoint } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { loopLossOf, waterEnteringTank, type HotWaterLoopHour, type TankRefilledCold } from '../core/thermal-model/hot-water-loop.js';
import type { calculateSharedHpGroupHydraulicHour } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { demandShare, idleOf, type OthersCarry, type PlantBeside, type ZoneOnPlantHour } from '../core/thermal-model/zones-on-one-plant.js';
import { captureOwnData } from '../core/own-data.js';
import type { ResidentialFuelAnnualEnergy } from '../indicators/cep/residential-carrier-cep.js';
import { recoverGasGeneration, requireRadiatorsOf,
  type GasRadiatorHeatingInstallation } from './gas-radiator-heating.js';
import type { AirOfTankPump } from './heat-pump-before-substation.js';
import { prepareSharedBoilerTank, type PreparedSharedBoilerTank, type SharedBoilerTank, type SharedBoilerTankHour } from './shared-boiler-tank.js';
import { celsius, wattHours, watts, type Celsius, type WattHours } from '../utils/units.js';
import type { UnlikeHomes, UnlikeHomesMemory } from './unlike-homes.js';
import type { SharedHpThDUnderfloorPredecessor } from './residential-shared-hp-thd-demand-hour.js';

export const SHARED_GAS_RADIATOR_TOPOLOGY = 'SHARED_NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ECS' as const;
export const SUBSTATION_TOPOLOGY = 'HEAT_NETWORK_SUBSTATION_RADIATORS_AND_ECS' as const;
/** The generator is a gas boiler, or in its place a wood boiler (AMB-280) or the substation of a heat network (AMB-251). */
export interface SharedGasRadiatorHeatingInstallation<Generator extends SharedHeatGeneratorDeclaration = SharedHeatGeneratorDeclaration> extends Omit<GasRadiatorHeatingInstallation, 'generator'> {
  readonly generator: Generator;
  /** Actual ECS generation operating-water declaration, distinct from draw/emission temperature. Left out with a tank, whose exchanger gives it. */
  readonly ecsOperatingWaterC?: number;
  readonly ecsOperatingWaterSource?: string;
  /** AMB-221: the tank for hot water that the boiler warms. Without this it heats the water at the moment of use. */
  readonly tank?: SharedBoilerTank;
  /** AMB-218: the number of homes that the boiler heats. Its powers are those of the machine as it stands. Without this it is the boiler of one home. */
  readonly homes?: number;
  /** AMB-372: this boiler serves some homes of the group, and the others have equipment of another sort. */
  readonly unlikeHomes?: UnlikeHomes;
  /** AMB-462: this boiler or network also serves another use of the building, such as offices. Its DH and Cep are then calculated with those of that use, and not without. */
  readonly servesOtherUses?: true;
}
/** The names of this equipment in the scenario of a study. */
export const equipmentOfBoiler = ({ generator, tank }: Pick<SharedGasRadiatorHeatingInstallation, 'generator' | 'tank'>) => isSubstation(generator)
  ? { heating: 'HEAT_NETWORK' as const, domesticHotWater: tank === undefined ? 'INSTANTANEOUS_HEAT_NETWORK' as const : 'HEAT_NETWORK_STORAGE' as const }
  : burnsWood(generator) ? { heating: 'WOOD_BOILER' as const, domesticHotWater: tank === undefined ? 'INSTANTANEOUS_WOOD_BOILER' as const : 'WOOD_BOILER_STORAGE' as const } : ({
  heating: generator.technology === 'NON_CONDENSING' ? 'GAS_BOILER' as const : 'GAS_CONDENSING' as const,
  domesticHotWater: tank === undefined ? 'INSTANTANEOUS_GAS_BOILER' as const : 'GAS_BOILER_STORAGE' as const });
export interface SharedGasHeatingCheckpoint {
  readonly boiler: SharedNaturalGasCondensingBoilerState;
  readonly recoveredGenerationHeat: { readonly convective: WattHours; readonly radiative: WattHours };
}
/** The state between two hours that no declaration has: what the other zone still has to get (AMB-220), and one of the equal tanks (AMB-221). */
export interface PlantMemory { readonly othersCarry?: OthersCarry; readonly tank?: IndirectHpStorageCheckpoint; /** The other homes of a group with different equipment (AMB-372). */ readonly unlikeHomes?: UnlikeHomesMemory }
export interface SharedGasDhHeatingCheckpoint extends SharedGasHeatingCheckpoint {
  readonly hydraulic: SharedHpThDUnderfloorPredecessor;
  readonly undersizedHours: number;
  readonly ecsRemainingEnergy: WattHours;
  readonly ecsUndersizedHours: number;
  readonly startupConvention: 'CALLER_AUTHORED_MODE_OWNED';
}
export function prepareSharedGasRadiatorHeating(raw: SharedGasRadiatorHeatingInstallation, groupId: string, hypothesis?: TankRefilledCold, rules?: GeneratorRules) {
  const installation = captureOwnData(raw, 'sharedGasInstallation');
  const { generator, ecsOperatingWaterC, ecsOperatingWaterSource, tank, homes = 1, unlikeHomes, servesOtherUses, ...hydraulicInstallation } = installation;
  if (Object.keys(installation).some(key => !['generator', 'emitter', 'hydraulic', 'generationControl',
    'unheatedBufferFactor', 'source', 'basis', 'ecsOperatingWaterC', 'ecsOperatingWaterSource', 'tank', 'homes', 'unlikeHomes', 'servesOtherUses'].includes(key)) ||
      (tank === undefined && !isOperatingWater(ecsOperatingWaterC, ecsOperatingWaterSource))) {
    throw new Error('Shared gas installation requires an explicit attributed ECS operating-water temperature.');
  }
  if (tank !== undefined && (ecsOperatingWaterC !== undefined || ecsOperatingWaterSource !== undefined)) {
    throw new Error('ecsOperatingWaterC: leave this out. The exchanger of the tank gives the temperature of the water in the boiler.');
  }
  if (!Number.isInteger(homes) || homes < 1) throw new Error('homes: give the number of homes that the boiler heats, from 1 up.');
  if (servesOtherUses !== undefined && (servesOtherUses !== true || unlikeHomes !== undefined)) throw new Error('servesOtherUses: give true for a boiler or network that serves all homes of the group and another use of the building, or leave it out.');
  if (unlikeHomes !== undefined && (tank !== undefined || homes !== 1 || generator.kind !== 'NATURAL_GAS_CONDENSING_BOILER')) throw new Error('unlikeHomes: this is for gas boilers that each heat one home, and its water without a tank.');
  requireRadiatorsOf({ ...hydraulicInstallation, generator }, groupId);
  const boiler = prepareSharedHeatGenerator(generator, rules), { nominalPower, count } = isSubstation(generator) ? forHotWater(generator) : generator;
  return Object.freeze({ installation, boiler, hypothesis,
    tank: tank === undefined ? undefined : prepareSharedBoilerTank(tank, generator, hydraulicInstallation.unheatedBufferFactor, watts(nominalPower * count), homes, rules?.tankExchanger) });
}
const isOperatingWater = (waterC: unknown, source: unknown) => typeof waterC === 'number' && waterC >= -50 && waterC <= 100 && typeof source === 'string' && source.trim() !== '';
export function sharedGasGenerationAmbient(installation: SharedGasRadiatorHeatingInstallation,
  heatingAuthorized: boolean, outdoorC: Celsius): Celsius {
  const reference = heatingAuthorized ? 20 : 23; // ✅ §8.17.3.5.8 heating / ECS-only generation ambient.
  return celsius(installation.generator.location === 'HEATED_VOLUME' ? reference
    : installation.unheatedBufferFactor * outdoorC + (1 - installation.unheatedBufferFactor) * reference);
}
/** The air around the generation. A substation for hot water alone is a generation of its own that never heats the rooms, so its air has the 23 °C of no season all year (p. 670 with Eq. 839, AMB-497). */
export function ambientsOf(installation: SharedGasRadiatorHeatingInstallation, heatingAuthorized: boolean, outdoorC: Celsius): Pick<PlantRequest, 'ambientTemperatureC' | 'hotWaterAmbientC'> {
  const { generator } = installation, apart = isSubstation(generator) && generator.hotWaterSubstation !== undefined;
  return { ambientTemperatureC: sharedGasGenerationAmbient(installation, heatingAuthorized, outdoorC), ...(apart && { hotWaterAmbientC: sharedGasGenerationAmbient(installation, false, outdoorC) }) };
}
export function requireSharedGasHeatingCheckpoint(raw: SharedGasHeatingCheckpoint,
  installation: SharedGasRadiatorHeatingInstallation, endHour: number): SharedGasHeatingCheckpoint {
  const checkpoint = captureOwnData(raw, 'sharedGasCheckpoint');
  const boiler = checkpoint?.boiler, owner = installation.generator;
  if (!boiler || boiler.endHour !== endHour || boiler.generatorId !== owner.generatorId ||
      boiler.generationId !== owner.generationId || boiler.groupId !== owner.groupId ||
      !Number.isFinite(checkpoint.recoveredGenerationHeat?.convective) || !Number.isFinite(checkpoint.recoveredGenerationHeat?.radiative)) {
    throw new Error('Shared gas requires its own contiguous two-service and generation-recovery predecessor.');
  }
  for (const service of ['heating', 'ecs'] as const) {
    const state = boiler[service];
    if (!state || !Number.isFinite(state.suppliedEnergy) || state.suppliedEnergy < 0 ||
        !Number.isFinite(state.waterTemperatureC) || state.waterTemperatureC < -50 || state.waterTemperatureC > 100 ||
        !Number.isFinite(state.runtimeRatio) || state.runtimeRatio < 0 || state.runtimeRatio > 1) {
      throw new Error(`Shared gas requires actual adjacent ${service} supplied heat, water and runtime.`);
    }
  }
  return checkpoint;
}
/** What all homes ask of the boiler, and the part of one home in it. */
interface AskedOfPlant { readonly heating: SharedBoilerServiceRequest; readonly hotWaterWh: number; readonly parts: BoilerParts; readonly zoneParts?: Omit<BoilerParts, 'area'> }

/** AMB-220: what both zones ask of the boiler, and the part of a home of this zone in it. */
function withOtherZone({ fresh, heating, hotWaterCarryWh }: PlantRequest, { zone, other, carry }: PlantBeside): AskedOfPlant {
  const { homes, areaShare } = zone, idle = idleOf(zone);
  const zoneParts = { heating: demandShare(homes * fresh.heatingWh, other.heatingWh, idle.heating), ecs: demandShare(homes * fresh.hotWaterWh, other.hotWaterWh, idle.hotWater) };
  return { heating: { ...heating, requestedEnergyIncludingCarry: wattHours(heating.requestedEnergyIncludingCarry * homes + other.heatingWh + carry.heatingWh) },
    hotWaterWh: (fresh.hotWaterWh + hotWaterCarryWh) * homes + other.hotWaterWh + carry.hotWaterWh, zoneParts,
    parts: { heating: zoneParts.heating / homes, ecs: zoneParts.ecs / homes, area: areaShare / homes } };
}
function ofEqualHomes({ fresh, heating, hotWaterCarryWh }: PlantRequest, homes: number): AskedOfPlant {
  const part = 1 / homes;
  return { heating: { ...heating, requestedEnergyIncludingCarry: wattHours(heating.requestedEnergyIncludingCarry * homes) },
    hotWaterWh: (fresh.hotWaterWh + hotWaterCarryWh) * homes, parts: { heating: part, ecs: part, area: part } };
}

/** The request of one home. `fresh` is what it asks in this hour, without what was left over from earlier hours. */
export interface PlantRequest extends Omit<SharedNaturalGasCondensingBoilerHourRequest, 'previous' | 'ecs' | 'generatorId' | 'generationId' | 'groupId'> {
  /** `hotWaterWh` has the losses of all pipes behind the boiler, and `loopLossWh` is the part of the loop in it. */
  readonly fresh: { readonly heatingWh: number; readonly hotWaterWh: number; readonly loopLossWh: number; /** What leaves the taps. Only a tank with an exchanger beside it needs it. */ readonly tapsWh?: number };
  readonly hotWaterCarryWh: number;
  /** The cold water, and the water that leaves for the taps. Only a tank needs them. */
  readonly coldC: Celsius; readonly departureC: Celsius;
  /** Only with heat pumps that warm the tank first (AMB-498). */
  readonly airOfTankPump?: AirOfTankPump;
}
/** What one home got of its hot water. */
export interface HotWaterOfHome { readonly requestedEnergy: WattHours; readonly suppliedEnergy: WattHours; readonly remainingEnergy: WattHours }

/** AMB-221: the draws of all homes from the tank, and what its thermostat then asks of the boiler. */
function planTank(tank: PreparedSharedBoilerTank, { fresh, endHour, ambientTemperatureC, hotWaterAmbientC = ambientTemperatureC, coldC, departureC }: PlantRequest, previous: PlantMemory, homes: number, beside: PlantBeside | undefined, hypothesis: TankRefilledCold | undefined) {
  // What is left over stays with the tank (Eq. 1953), so the carry of the homes is not asked again.
  const askedWh = (beside?.zone.homes ?? homes) * fresh.hotWaterWh + (beside?.other.hotWaterWh ?? 0);
  const lostWh = (beside?.zone.homes ?? homes) * fresh.loopLossWh + (beside === undefined ? 0 : beside.other.hotWaterWh - beside.other.drawnWh);
  if (tank.holdsHeatingWater && (beside !== undefined || fresh.tapsWh === undefined)) throw new Error('A tank of heating water that makes hot water is calculated for one group, with the water at its taps.');
  return tank.plan({ endHour, coldC, tapsWh: homes * (fresh.tapsWh ?? 0), loopWh: lostWh, previous: previous.tank, ambientC: celsius(hotWaterAmbientC), departureC, askedWh,
    enteringC: waterEnteringTank({ drawnWh: askedWh - lostWh, lostWh, departureC, coldC }, hypothesis) });
}

/** AMB-498: the hour of the heat pumps before the substation, which is asked in between, or undefined without them. */
function heatPumpHour(tank: PreparedSharedBoilerTank | undefined, planned: ReturnType<PreparedSharedBoilerTank['plan']> | undefined, { airOfTankPump }: PlantRequest, beside: PlantBeside | undefined, run: (requestedWh: number, waterC: Celsius) => SharedBoilerHour) {
  if (planned === undefined || tank?.heatPumpFirst === undefined) return undefined;
  if (beside !== undefined || airOfTankPump === undefined) throw new Error('Heat pumps before a substation are calculated for one group, with the air of the hour.');
  return tank.heatPumpFirst(planned, airOfTankPump, run);
}

/** The hour of all heaters of the plant and of its tank. `pumpWh` is the electricity of the heat pumps that come first (AMB-498) and of the pump between the tank and its exchanger (AMB-499). */
function machinesHour(tank: PreparedSharedBoilerTank | undefined, planned: ReturnType<PreparedSharedBoilerTank['plan']> | undefined, request: PlantRequest, beside: PlantBeside | undefined,
  run: (requestedWh: number, waterC: number) => SharedBoilerHour, withoutTank: () => SharedBoilerHour) {
  if (tank === undefined || planned === undefined) return { whole: withoutTank(), finished: undefined, pumpWh: 0 };
  const first = heatPumpHour(tank, planned, request, beside, run), exchangerWh = tank.count * (planned.hour.heatingWater?.pumpWh ?? 0);
  if (first !== undefined) return { whole: first.whole, finished: first.finished, pumpWh: first.pump.consumedEnergy + exchangerWh };
  const whole = run(planned.chargeWh, planned.waterC);
  return { whole, finished: tank.finish(planned, whole.ecs.suppliedEnergy, whole.ecs.remainingEnergy), pumpWh: exchangerWh };
}

/**
 * One hour of the boiler. The request and the result are those of one home, and the boiler itself works for all `homes` equal ones (AMB-218): its
 * default efficiency (Eqs. 1072 and 1073) and its load follow from its whole power. Its history is that of the machine. With `beside` it
 * also works for the other zone (AMB-220). `homes` need not be whole when the boilers serve some homes of the group (AMB-372). With a tank it gets what the thermostat asks, and the homes draw from the tank (AMB-221).
 */
export function advanceSharedGasRadiatorGeneration({ boiler, tank, installation, hypothesis }: ReturnType<typeof prepareSharedGasRadiatorHeating>,
  request: PlantRequest, previous: SharedGasHeatingCheckpoint & PlantMemory, beside?: PlantBeside, homes = installation.homes ?? 1) {
  if (!Number.isFinite(previous.recoveredGenerationHeat.convective) || !Number.isFinite(previous.recoveredGenerationHeat.radiative)) {
    throw new Error('Shared gas requires explicit finite signed prior recovery.');
  }
  const { ecsOperatingWaterC } = installation, { endHour, heatingEnabled, ecsEnabled, ambientTemperatureC, hotWaterAmbientC } = request;
  const { heating, hotWaterWh, parts, zoneParts } = beside === undefined ? ofEqualHomes(request, homes) : withOtherZone(request, beside);
  const planned = tank === undefined ? undefined : planTank(tank, request, previous, homes, beside, hypothesis);
  const run = (requestedWh: number, waterTemperatureC: number) => calculateSharedHeatGeneratorHour(boiler, { generatorId: boiler.generatorId, generationId: boiler.generationId, groupId: boiler.groupId, endHour, heatingEnabled, ecsEnabled,
    ambientTemperatureC, ...(hotWaterAmbientC === undefined ? {} : { hotWaterAmbientC }), heating, ecs: { requestedEnergyIncludingCarry: wattHours(requestedWh), waterTemperatureC }, previous: previous.boiler });
  const { whole, finished, pumpWh } = machinesHour(tank, planned, request, beside, run, () => run(hotWaterWh, ecsOperatingWaterC!));
  const generation = homes === 1 && beside === undefined ? whole : partOfBoilerHour(whole, parts);
  const storage: SharedBoilerTankHour | undefined = finished === undefined ? undefined : tank!.ofHome(planned!.hour, finished, parts.ecs);
  // Eqs. 1961, 1962 and 2362: the losses of the tanks and of the boiler warm the rooms, by floor area.
  const tankHeatWh = finished === undefined || !tank!.heatsRooms ? 0 : finished.standingLossEnergy * tank!.count * parts.area;
  const hotWater: HotWaterOfHome = storage === undefined ? generation.ecs
    : { requestedEnergy: storage.requested, suppliedEnergy: storage.service.drawDelivered, remainingEnergy: storage.service.drawCarry };
  const pumpElectricity = pumpWh > 0 ? wattHours(pumpWh * parts.ecs) : undefined;
  return { generation, hotWater, storage, ...(pumpElectricity !== undefined && { pumpElectricity }), injectedGenerationRecovery: { ...previous.recoveredGenerationHeat }, nextState: {
    boiler: whole.nextState, recoveredGenerationHeat: recoverGasGeneration(wattHours(generation.componentAmbientEnergy + tankHeatWh)),
    ...(finished === undefined ? {} : { tank: finished.checkpoint }),
    ...(zoneParts === undefined ? {} : { othersCarry: { heatingWh: whole.heating.remainingEnergy * (1 - zoneParts.heating),
      hotWaterWh: tank === undefined ? whole.ecs.remainingEnergy * (1 - zoneParts.ecs) : 0 } }) } };
}

/** The gas, the wood or the heat from a network that a home takes in the hour, as the account of its carrier. */
export function boughtBy({ heating, ecs, gasEnergy, networkEnergy, woodEnergy }: Pick<SharedBoilerHour, 'heating' | 'ecs' | 'gasEnergy' | 'networkEnergy' | 'woodEnergy'>) {
  if (woodEnergy !== undefined) return { sharedWood: accountOf('WOOD', heating.woodEnergy!, ecs.woodEnergy!, woodEnergy) };
  return networkEnergy === undefined ? { sharedGas: accountOf('NATURAL_GAS', heating.gasEnergy, ecs.gasEnergy, gasEnergy) }
    : { networkHeat: accountOf('NETWORK_HEAT', heating.networkEnergy!, ecs.networkEnergy!, networkEnergy) };
}
export function accountOf<Carrier extends 'NATURAL_GAS' | 'NETWORK_HEAT' | 'WOOD'>(carrier: Carrier, heating: WattHours, ecs: WattHours, total: WattHours): ResidentialFuelAnnualEnergy<Carrier, 'heating' | 'ecs'> {
  return { carrier, consumed: { heating, ecs }, imported: { heating, ecs }, totalConsumed: total, totalImported: total };
}

export function addedAccount<Carrier extends 'NATURAL_GAS' | 'NETWORK_HEAT' | 'WOOD'>({ carrier, consumed }: ResidentialFuelAnnualEnergy<Carrier, 'heating' | 'ecs'>, more: ResidentialFuelAnnualEnergy<Carrier, 'heating' | 'ecs'>) {
  const heating = wattHours(consumed.heating + more.consumed.heating), ecs = wattHours(consumed.ecs + more.consumed.ecs);
  return accountOf(carrier, heating, ecs, wattHours(heating + ecs));
}

/** One service of a home in the hour: the hot water is what its taps got, from the boiler or from the tank. */
export function serviceOfBoiler({ generation, hotWater, pumpElectricity }: ReturnType<typeof advanceSharedGasRadiatorGeneration>, service: 'heating' | 'ecs') {
  const own = generation[service];
  return { ...own, ...(service === 'ecs' ? hotWater : {}), consumedEnergy: service === 'ecs' && pumpElectricity !== undefined ? wattHours(own.auxiliaryEnergy + pumpElectricity) : own.auxiliaryEnergy };
}

/** What this zone asks of the plant in one hour, for the calculation of the other (AMB-220). */
export function zoneOnPlantHour({ network, designMeanC, heatingAuthorized, drawnWh, water }: {
  readonly network: ReturnType<typeof calculateSharedHpGroupHydraulicHour>; readonly designMeanC: number; readonly heatingAuthorized: boolean;
  /** Of one home, at the taps. */
  readonly drawnWh: number;
  readonly water: { readonly pipeLoss: number; readonly loop?: HotWaterLoopHour };
}, homes: number): ZoneOnPlantHour {
  if (network.ofZone === undefined) throw new Error('Two zones on one plant need the heating circuits of each.');
  const hotWaterWh = homes * (drawnWh + water.pipeLoss);
  return { circuit: network.ofZone, heatingWh: homes * network.generationFreshRequest, networkMeanC: network.generationNetworkMeanC, designMeanC, relaunch: network.relaunch,
    heatingAuthorized, drawnWh: hotWaterWh - homes * loopLossOf(water), hotWaterWh };
}
