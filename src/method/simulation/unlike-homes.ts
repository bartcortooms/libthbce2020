/**
 * AMB-372: homes of one group with different equipment. Some have the gas boiler of the installation, and others a boiler of another size, or
 * electric heaters and an electric tank. The group has one temperature and one need for heat. Each emitter gives its part of it by the floor
 * area that it serves (Annexe III Eqs. 797 and 810), and each generation works for its own emitters and taps (pp. 603 and 653). What they use,
 * and what they lose among the heated rooms, adds up for the group (Eqs. 993 and 2360 to 2362).
 *
 * All quantities are those of the mean home of the group, as in AMB-193: a circuit has the pipes and the flow of all homes divided by their number.
 */
import { captureOwnData } from '../core/own-data.js';
import { selectHydraulicHeatingTemperature } from '../core/generation/hydraulic-heating-temperature.js';
import type { GeneratorRules } from '../core/generation/shared-heat-generator.js';
import type { SharedNaturalGasCondensingBoilerDeclaration } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import type { DhDomesticHotWaterInput, DhRecoveredWaterHeat } from '../core/thermal-model/dh-domestic-hot-water.js';
import type { IndirectHpStorageCheckpoint } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { prepareDhMiEcsDemand, type DhMiEcsDemandEmitter } from '../core/thermal-model/dh-ecs-demand.js';
import type { DhHeatingTemporalControl, DhSingleHydronicRadiatorEmitterInput, EmittersOfUnlikeHomesInput, RadiatorsWithElectricEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { prepareInstantaneousPipes, type TankRefilledCold } from '../core/thermal-model/hot-water-loop.js';
import { calculateSharedHpGroupHydraulicHour } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { PlantBeside } from '../core/thermal-model/zones-on-one-plant.js';
import { celsius, kelvinToCelsius, wattHours, watts, type Celsius, type Kelvin, type WattHours } from '../utils/units.js';
import { advanceElectricGeneration, electricGenerationStart, type ElectricEmitterPredecessor } from './electric-emitter-hour.js';
import { prepareThermodynamicWaterHeaterHour, type OtherWaterHeater, type ThermodynamicWaterHeaterSystem } from './thermodynamic-water-heater-tank-hour.js';
import { firstPipes } from './water-heaters-hour.js';
import type { SharedHpThDUnderfloorPredecessor } from './residential-shared-hp-thd-demand-hour.js';
import { advanceSharedGasRadiatorGeneration, prepareSharedGasRadiatorHeating, sharedGasGenerationAmbient, type PlantMemory, type PlantRequest,
  type SharedGasHeatingCheckpoint, type SharedGasRadiatorHeatingInstallation } from './shared-gas-radiator-heating.js';

/** The part of the group that one sort of equal boilers serves. */
export interface HomesOnBoilers {
  /** The number of these boilers divided by the number of homes of the group. Together they are a whole number (`Rdim`). */
  readonly boilersPerHome: number;
  /** Rat_s: the floor area that their radiators serve, divided by that of the group. */
  readonly servedAreaRatio: number;
  /** The outlets that they serve, by their places in `emitter.outlets`, from zero. */
  readonly servesOutlets: readonly number[];
}
type PipesToTaps = Omit<DhDomesticHotWaterInput, 'kind' | 'groupId' | 'heatedPipeLength'> & { readonly heatedPipeLength: number };
/** Equal gas boilers of another sort, with their own radiators, circuit and pipes to the taps. */
export interface OtherBoilers extends HomesOnBoilers, Omit<SharedGasRadiatorHeatingInstallation<SharedNaturalGasCondensingBoilerDeclaration>, 'tank' | 'homes' | 'unlikeHomes' | 'servesOtherUses' | 'ecsOperatingWaterC' | 'ecsOperatingWaterSource'> {
  readonly ecsOperatingWaterC: number;
  readonly ecsOperatingWaterSource: string;
  readonly pipes: PipesToTaps;
}
/** Equal electric tanks for the hot water of some homes, each with the control and the element of its record (AMB-345). */
export type OtherElectricTanks = OtherWaterHeater & { readonly tanksPerHome: number; readonly servesOutlets: readonly number[] };
export type HeatersOfOtherHomes = Omit<RadiatorsWithElectricEmitterInput['electric'], 'otherHeaters' | 'temporalControl'> & { readonly temporalControl: DhHeatingTemporalControl };
/** What the homes on the boiler of the installation are in the group, and what the others have. */
export interface UnlikeHomes extends HomesOnBoilers {
  readonly boilers?: readonly OtherBoilers[];
  /** Electric heaters with a generation of their own. */
  readonly heaters?: HeatersOfOtherHomes;
  readonly tanks?: readonly OtherElectricTanks[];
}

interface BoilerMemory { readonly boiler: SharedGasHeatingCheckpoint; readonly hydraulic: SharedHpThDUnderfloorPredecessor; readonly hotWaterCarry: WattHours; readonly previousDraw: boolean }
/** What the other homes keep from one hour to the next. */
export interface UnlikeHomesMemory {
  readonly boilers: readonly BoilerMemory[];
  readonly heaters?: ElectricEmitterPredecessor;
  readonly tanks: readonly IndirectHpStorageCheckpoint[];
}
/** The rooms in one hour: the heat that all emitters of the group are asked for, and the mean temperature of the air. */
export interface RoomsAsk { readonly requestWh: WattHours; readonly meanAir: Kelvin }
export interface UnlikeHomesRequest {
  readonly rooms: RoomsAsk;
  /** Th-D: the same with the heating allowed, for the end of the season (AMB-061). */
  readonly ifAllowed?: RoomsAsk;
  readonly outdoorC: Celsius;
  readonly restarting: boolean;
}
interface Recovered { readonly convective: WattHours; readonly radiative: WattHours }
interface Service { readonly freshDemand: WattHours; readonly requestedEnergy: WattHours; readonly suppliedEnergy: WattHours; readonly remainingEnergy: WattHours }
/** One hour of one sort of equipment of the other homes, for the mean home of the group. */
export interface SortOfHomesHour {
  readonly generatorId: string;
  readonly heating?: Service;
  readonly ecs?: Service & { readonly drawn: WattHours; readonly pipeLoss: WattHours };
  /** Of the boilers alone: the hour of all of them, and the pump of their circuit. */
  readonly boiler?: ReturnType<typeof advanceSharedGasRadiatorGeneration>['generation'];
  readonly pump: WattHours;
  readonly electricity: { readonly heating: WattHours; readonly ecs: WattHours };
  /** What the boiler and its circuit give the rooms in the next hour, and what the pipes to the taps and the tanks give. */
  readonly recovered: Recovered;
  readonly fromWater: Recovered;
  /** Th-D: what it would be asked with the heating allowed. */
  readonly freshIfAllowed: WattHours;
}

const isPositive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const COUNT_TOLERANCE = 1e-6;
const sum = (values: readonly number[]) => wattHours(values.reduce((total, value) => total + value, 0));
const addedHeat = (parts: readonly { readonly convective: number; readonly radiative: number }[]): Recovered => ({ convective: sum(parts.map(part => part.convective)), radiative: sum(parts.map(part => part.radiative)) });
/** What all pipes to the taps and tanks of the group give the rooms in the next hour. */
export const withWaterOfOthers = (own: DhRecoveredWaterHeat, others: Recovered | undefined): DhRecoveredWaterHeat => others === undefined ? own
  : { convective: watts(own.convective + others.convective), radiative: watts(own.radiative + others.radiative) };

interface Issue { readonly at: string; readonly message: string }
interface Owner { readonly generatorId: string; readonly generationId: string; readonly groupId: string }
export const generatorsOfOtherHomes = ({ boilers = [], heaters, tanks = [] }: UnlikeHomes): readonly Owner[] =>
  [...boilers.map(item => item.generator), ...(heaters === undefined ? [] : [heaters.generator]), ...tanks.map(item => item.generator)];

/** What one sort of equipment may not be, and whether all of them together heat the whole floor. */
function equipmentIssue(unlike: UnlikeHomes, main: Owner): Issue | undefined {
  const { boilers = [], heaters, tanks = [] } = unlike;
  const shares = [unlike.servedAreaRatio, ...boilers.map(item => item.servedAreaRatio), ...(heaters === undefined ? [] : [heaters.servedAreaRatio])];
  if (!shares.every(isPositive) || Math.abs(sum(shares) - 1) > COUNT_TOLERANCE) return { at: '.servedAreaRatio', message: 'The parts of the floor area that the radiators and the heaters serve add up to 1.' };
  const owners = [main, ...generatorsOfOtherHomes(unlike)];
  if (owners.some(owner => owner?.groupId !== main.groupId) || (['generatorId', 'generationId'] as const).some(key => new Set(owners.map(owner => owner[key])).size !== owners.length))
    return { at: '', message: 'Each sort of equipment needs a generation and a generator of its own in this group.' };
  const loop = boilers.findIndex(({ pipes }) => pipes?.primaryNetwork !== 'NONE' || typeof pipes.heatedPipeLength !== 'number');
  if (loop >= 0) return { at: `.boilers[${loop}].pipes`, message: 'Enter the length of the pipes, without a loop.' };
  const other = tanks.findIndex(({ generator, backup, secondary }) => generator?.kind !== 'DIRECT_JOULE' || backup !== 'NONE' || typeof secondary?.heatedPipeLength !== 'number' || secondary.primaryNetwork !== 'NONE');
  return other < 0 ? undefined : { at: `.tanks[${other}]`, message: 'Declare a tank that an electric element alone heats, with the length of its pipes and without a loop.' };
}

interface MachinesOfSort { readonly at: string; /** Their number divided by the homes of the group. */ readonly each: number; readonly field: string; readonly outlets: readonly number[] }
/** Whether the machines of each sort are a whole number, and every kind of outlets belongs to one of them. */
export function outletsIssue(machines: readonly MachinesOfSort[], emitter: DhMiEcsDemandEmitter | undefined): Issue | undefined {
  if (emitter?.kind !== 'MEAN_HOME_ECS_EMITTER' || !Array.isArray(emitter.outlets)) return { at: '.servesOutlets', message: 'Homes with different equipment need the outlets of the homes that each serves: a MEAN_HOME_ECS_EMITTER.' };
  const homes = emitter.groupHomes ?? emitter.outlets.reduce((total, item) => total + item.homes, 0);
  for (const { at, each, field, outlets } of machines) {
    if (!isPositive(each) || Math.round(each * homes) < 1 || Math.abs(each * homes - Math.round(each * homes)) > COUNT_TOLERANCE)
      return { at: `${at}.${field}`, message: 'Give the number of these machines divided by the number of homes of the group. They must be a whole number together.' };
    if (!Array.isArray(outlets) || !outlets.length) return { at: `${at}.servesOutlets`, message: 'Name the outlets that this equipment serves by their places in emitter.outlets, from zero.' };
  }
  const served = machines.flatMap(({ outlets }) => outlets);
  return served.length === emitter.outlets.length && emitter.outlets.every((_, place) => served.includes(place)) ? undefined
    : { at: '.servesOutlets', message: 'Every kind of outlets belongs to the equipment of exactly one sort of homes (Annexe III §9.8).' };
}

/** What is wrong with the division of the group over its equipment, with the field to look at. */
export function unlikeHomesIssue(unlike: UnlikeHomes, emitter: DhMiEcsDemandEmitter | undefined, main: Owner): Issue | undefined {
  const { boilers = [], heaters, tanks = [] } = unlike;
  const stray = Object.keys(unlike).find(key => !['boilersPerHome', 'servedAreaRatio', 'servesOutlets', 'boilers', 'heaters', 'tanks'].includes(key));
  if (stray !== undefined) return { at: `.${stray}`, message: 'Unknown field.' };
  if (!boilers.length && heaters === undefined && !tanks.length) return { at: '', message: 'Say what the other homes have, or leave this out.' };
  const machines = [{ at: '', each: unlike.boilersPerHome, field: 'boilersPerHome', outlets: unlike.servesOutlets },
    ...boilers.map((item, i) => ({ at: `.boilers[${i}]`, each: item.boilersPerHome, field: 'boilersPerHome', outlets: item.servesOutlets })),
    ...tanks.map((item, i) => ({ at: `.tanks[${i}]`, each: item.tanksPerHome, field: 'tanksPerHome', outlets: item.servesOutlets }))];
  return outletsIssue(machines, emitter) ?? equipmentIssue(unlike, main);
}

/** All that heats the rooms of the group, for the equivalent emitter of Eqs. 796 to 799. */
export function emittersOfHomes({ emitter, unlikeHomes: unlike }: { readonly emitter: DhSingleHydronicRadiatorEmitterInput; readonly unlikeHomes?: UnlikeHomes }, groupId: string): DhSingleHydronicRadiatorEmitterInput | EmittersOfUnlikeHomesInput {
  if (unlike === undefined) return emitter;
  const { boilers = [], heaters, servedAreaRatio } = unlike;
  const electric = heaters === undefined ? [] : [{ servedAreaRatio: heaters.servedAreaRatio, emitter: { kind: 'CONVENTIONAL_SINGLE_JOULE' as const,
    convectionCategory: heaters.convectionCategory, ...(heaters.convectiveShare === undefined ? {} : { convectiveShare: heaters.convectiveShare }), spatialClass: heaters.spatialClass, ceilingBand: heaters.ceilingBand,
    temporalControl: heaters.temporalControl, servedAreaRatio: 1 as const, servedEnergyRatio: 1 as const, presenceDetection: 'NONE' as const, localFans: 'NONE' as const, backLoss: 'NONE' as const } }];
  return { kind: 'EMITTERS_OF_UNLIKE_HOMES', groupId, radiators: emitter, servedAreaRatio, others: [...boilers.map(item => ({ servedAreaRatio: item.servedAreaRatio, emitter: item.emitter })), ...electric] };
}

/** The same taps as those of the group, behind the generation of one sort of equipment. */
const tapsOf = (emitter: DhMiEcsDemandEmitter, generationId: string, secondaryNetworkId = `${generationId}-taps`): DhMiEcsDemandEmitter => ({ ...emitter, generationId, secondaryNetworkId });

function prepareOtherBoilers(declared: OtherBoilers, taps: DhMiEcsDemandEmitter, groupId: string, rules?: GeneratorRules) {
  const { boilersPerHome, servedAreaRatio, servesOutlets, pipes, ...installation } = declared;
  const plant = prepareSharedGasRadiatorHeating(installation, groupId, undefined, rules), { generatorId, generationId } = installation.generator;
  const demand = prepareDhMiEcsDemand(tapsOf(taps, generationId), servesOutlets);
  const toTaps = prepareInstantaneousPipes({ ...pipes, heatedPipeLength: pipes.heatedPipeLength as DhDomesticHotWaterInput['heatedPipeLength'], kind: 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS', groupId });
  const nothing = Object.freeze({ convective: wattHours(0), radiative: wattHours(0) }), idle = { suppliedEnergy: wattHours(0), waterTemperatureC: celsius(20), runtimeRatio: 0 };
  const start = (): BoilerMemory => ({ boiler: { boiler: { generatorId, generationId, groupId, endHour: 0, heating: idle, ecs: idle }, recoveredGenerationHeat: nothing },
    hydraulic: { groupId, generationId, endHour: 0, recoveredHydraulicHeat: nothing, generationCarry: wattHours(0), operatingWaterC: celsius(20) }, hotWaterCarry: wattHours(0), previousDraw: false });
  const network = ({ requestWh, meanAir }: RoomsAsk, outdoorC: Celsius, relaunch: boolean) => calculateSharedHpGroupHydraulicHour(installation.hydraulic, { groupId,
    emitterWaterRequest: wattHours(requestWh * servedAreaRatio), meanIndoorAirC: kelvinToCelsius(meanAir), outdoorAirC: outdoorC, unheatedBufferFactor: installation.unheatedBufferFactor, relaunch });
  const evaluate = (request: PlantRequest, { rooms, ifAllowed, outdoorC, restarting }: UnlikeHomesRequest, before: BoilerMemory) => {
    const { endHour, coldC, heatingEnabled } = request, { hydraulic, hotWaterCarry } = before;
    const circuit = network(rooms, outdoorC, restarting);
    const { operatingWaterC } = selectHydraulicHeatingTemperature({ control: installation.generationControl, generationId, endHour, relaunch: restarting,
      freshRequest: circuit.generationFreshRequest, priorCarry: hydraulic.generationCarry, networkMeanC: circuit.generationNetworkMeanC, previous: hydraulic });
    const { energyDemand: drawn } = demand.evaluate({ groupId, emitterId: demand.emitterId, endHour, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour, temperature: coldC } });
    const water = toTaps({ hour: endHour, groupId, meanAirTemperature: rooms.meanAir, drawOccurred: drawn > 0, previousDraw: { endHour: endHour - 1, occurred: before.previousDraw } }, outdoorC, drawn);
    const freshWater = wattHours(drawn + water.pipeLoss), requested = wattHours(circuit.generationFreshRequest + hydraulic.generationCarry);
    const { generation, nextState } = advanceSharedGasRadiatorGeneration(plant, { ...request, ambientTemperatureC: sharedGasGenerationAmbient(plant.installation, heatingEnabled, outdoorC),
      fresh: { heatingWh: circuit.generationFreshRequest, hotWaterWh: freshWater, loopLossWh: 0 }, heating: { requestedEnergyIncludingCarry: requested, waterTemperatureC: operatingWaterC },
      hotWaterCarryWh: hotWaterCarry }, before.boiler, undefined, 1 / boilersPerHome);
    const { heating, ecs } = generation, fromPipes = circuit.recoveredForNextHour, fromTaps = water.recoveredForNextHour, fromBoiler = nextState.recoveredGenerationHeat;
    const hour: SortOfHomesHour = { generatorId, boiler: generation, pump: circuit.distributionElectricity,
      heating: { freshDemand: circuit.generationFreshRequest, requestedEnergy: heating.requestedEnergy, suppliedEnergy: heating.suppliedEnergy, remainingEnergy: heating.remainingEnergy },
      ecs: { drawn, pipeLoss: water.pipeLoss, freshDemand: freshWater, requestedEnergy: ecs.requestedEnergy, suppliedEnergy: ecs.suppliedEnergy, remainingEnergy: ecs.remainingEnergy },
      electricity: { heating: heating.auxiliaryEnergy, ecs: ecs.auxiliaryEnergy },
      recovered: addedHeat([fromPipes, fromBoiler]), fromWater: addedHeat([fromTaps]),
      freshIfAllowed: ifAllowed === undefined ? circuit.generationFreshRequest : network(ifAllowed, outdoorC, restarting).generationFreshRequest };
    const next: BoilerMemory = { boiler: nextState, hotWaterCarry: ecs.remainingEnergy, previousDraw: drawn > 0,
      hydraulic: { groupId, generationId, endHour, recoveredHydraulicHeat: circuit.recoveredForNextHour, generationCarry: heating.remainingEnergy, operatingWaterC } };
    return { hour, next };
  };
  const atStart = (meanAir: Kelvin, drawOccurred: boolean, outdoorC: Celsius) => [toTaps({ hour: 1, groupId, meanAirTemperature: meanAir, drawOccurred, previousDraw: { endHour: 0, occurred: drawOccurred } }, outdoorC).recoveredForNextHour];
  return { start, evaluate, atStart };
}

function prepareOtherTanks({ tanksPerHome, servesOutlets, ...system }: OtherElectricTanks, taps: DhMiEcsDemandEmitter, mode: 'TH_C' | 'TH_D', room20C = false) {
  const { generatorId, generationId } = system.generator, emitter = tapsOf(taps, generationId, system.secondary.networkId);
  const tank = prepareThermodynamicWaterHeaterHour({ ...system, kind: 'SINGLE_HOUSE_EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', emitter } as ThermodynamicWaterHeaterSystem, mode, undefined, { room20C }, { tanksPerHome, servesOutlets });
  const all = (ofOne: number) => wattHours(tanksPerHome * ofOne);
  const ofTanks = ({ recoveredForNextHour: { convective, radiative } }: IndirectHpStorageCheckpoint) => ({ convective: all(convective), radiative: all(radiative) });
  const evaluate = ({ endHour, coldC }: PlantRequest, { rooms, outdoorC }: UnlikeHomesRequest, previous: IndirectHpStorageCheckpoint) => {
    const { demand, secondary, service, machine, checkpoint } = tank.evaluate({ endHour, previous, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour, temperature: coldC }, meanAirTemperature: rooms.meanAir, outdoorAirC: outdoorC });
    const hour: SortOfHomesHour = { generatorId, pump: wattHours(0), freshIfAllowed: wattHours(0), electricity: { heating: wattHours(0), ecs: all(machine.consumedEnergy) },
      ecs: { drawn: demand.energyDemand, pipeLoss: secondary.pipeLoss, freshDemand: wattHours(demand.energyDemand + secondary.pipeLoss), requestedEnergy: all(service.drawRequestedIncludingCarry), suppliedEnergy: all(service.drawDelivered), remainingEnergy: all(service.drawCarry) },
      recovered: addedHeat([]), fromWater: addedHeat([ofTanks(checkpoint), secondary.recoveredForNextHour]) };
    return { hour, next: checkpoint };
  };
  const ofStart = () => ofTanks(tank.initialCheckpoint());
  return { start: tank.initialCheckpoint, evaluate, ofStart, atStart: (meanAir: Kelvin, drawOccurred: boolean) => [ofStart(), firstPipes(tank, meanAir, drawOccurred)] };
}

function prepareOtherHeaters({ generator, servedAreaRatio }: HeatersOfOtherHomes) {
  const evaluate = ({ endHour, heatingEnabled }: PlantRequest, { rooms, ifAllowed }: UnlikeHomesRequest, previous: ElectricEmitterPredecessor | undefined) => {
    const own = ({ requestWh }: RoomsAsk) => wattHours(requestWh * servedAreaRatio);
    const { fresh, requested, supplied, consumed, remaining, next } = advanceElectricGeneration(generator, { endHour, freshRequest: own(rooms), authorized: heatingEnabled, previous });
    const hour: SortOfHomesHour = { generatorId: generator.generatorId, pump: wattHours(0), freshIfAllowed: own(ifAllowed ?? rooms), electricity: { heating: consumed, ecs: wattHours(0) },
      heating: { freshDemand: fresh, requestedEnergy: requested, suppliedEnergy: supplied, remainingEnergy: remaining }, recovered: addedHeat([]), fromWater: addedHeat([]) };
    return { hour, next };
  };
  return { start: () => electricGenerationStart(generator), evaluate };
}


/** The equipment of the other homes, ready for the hours of a year. */
function prepareOthers(unlike: UnlikeHomes, main: SharedGasRadiatorHeatingInstallation['generator'], { taps, mode, room20C }: GroupOfHomes, groupId: string, rules?: GeneratorRules) {
  const issue = unlikeHomesIssue(unlike, taps, { ...main, groupId });
  if (issue !== undefined) throw new Error(`unlikeHomes${issue.at}: ${issue.message}`);
  const boilers = (unlike.boilers ?? []).map(item => prepareOtherBoilers(item, taps, groupId, rules)), tanks = (unlike.tanks ?? []).map(item => prepareOtherTanks(item, taps, mode, room20C));
  const heaters = unlike.heaters === undefined ? undefined : prepareOtherHeaters(unlike.heaters);
  const start = (): UnlikeHomesMemory => ({ boilers: boilers.map(item => item.start()), tanks: tanks.map(item => item.start()), ...(heaters === undefined ? {} : { heaters: heaters.start() }) });
  const evaluate = (request: PlantRequest, homes: UnlikeHomesRequest, before: UnlikeHomesMemory) => {
    if (before.boilers.length !== boilers.length || before.tanks.length !== tanks.length) throw new Error('Every sort of equipment needs its own state at the end of the hour before.');
    const ofBoilers = boilers.map((item, i) => item.evaluate(request, homes, before.boilers[i]!)), ofTanks = tanks.map((item, i) => item.evaluate(request, homes, before.tanks[i]!)), ofHeaters = heaters?.evaluate(request, homes, before.heaters);
    const next: UnlikeHomesMemory = { boilers: ofBoilers.map(item => item.next), tanks: ofTanks.map(item => item.next), ...(ofHeaters === undefined ? {} : { heaters: ofHeaters.next }) };
    return { sorts: [...ofBoilers.map(item => item.hour), ...(ofHeaters === undefined ? [] : [ofHeaters.hour]), ...ofTanks.map(item => item.hour)], next };
  };
  /** What the pipes to the taps and the tanks give the rooms before the first hour. */
  const atStart = (meanAir: Kelvin, drawOccurred: boolean, outdoorC: Celsius) => addedHeat([...boilers.flatMap(item => item.atStart(meanAir, drawOccurred, outdoorC)), ...tanks.flatMap(item => item.atStart(meanAir, drawOccurred))]);
  return { start, evaluate, atStart };
}

/** What the water of the tanks gives the rooms before the first hour of Th-C, for a start without a draw. */
export const recoveryAtStart = ({ tanks = [] }: UnlikeHomes, taps: DhMiEcsDemandEmitter): DhRecoveredWaterHeat => {
  const { convective, radiative } = addedHeat(tanks.flatMap(item => prepareOtherTanks(item, taps, 'TH_C').ofStart()));
  return { convective: watts(convective), radiative: watts(radiative) };
};

/** The other homes of the group in one hour, added up. */
export interface OtherHomesHour {
  readonly sorts: readonly SortOfHomesHour[];
  readonly heating: Service;
  readonly ecs: Service & { readonly drawn: WattHours; readonly pipeLoss: WattHours };
  readonly electricity: { readonly heating: WattHours; readonly ecs: WattHours };
  readonly pump: WattHours;
  readonly freshIfAllowed: WattHours;
  readonly fromWater: Recovered;
}
function together(sorts: readonly SortOfHomesHour[]): OtherHomesHour {
  const add = (of: (sort: SortOfHomesHour) => number | undefined) => sum(sorts.map(sort => of(sort) ?? 0));
  const service = (name: 'heating' | 'ecs'): Service => ({ freshDemand: add(sort => sort[name]?.freshDemand), requestedEnergy: add(sort => sort[name]?.requestedEnergy),
    suppliedEnergy: add(sort => sort[name]?.suppliedEnergy), remainingEnergy: add(sort => sort[name]?.remainingEnergy) });
  return { sorts, heating: service('heating'), ecs: { ...service('ecs'), drawn: add(sort => sort.ecs?.drawn), pipeLoss: add(sort => sort.ecs?.pipeLoss) },
    electricity: { heating: add(sort => sort.electricity.heating), ecs: add(sort => sort.electricity.ecs) }, pump: add(sort => sort.pump), freshIfAllowed: add(sort => sort.freshIfAllowed), fromWater: addedHeat(sorts.map(sort => sort.fromWater)) };
}

/** Where the taps of the group are, and which of the two calculations asks. */
export interface GroupOfHomes { readonly taps: DhMiEcsDemandEmitter; readonly mode: 'TH_C' | 'TH_D';
  /** OUR HYPOTHESIS, TANK_ROOM_20C: 20 °C around the electric tanks of other homes. */
  readonly room20C?: boolean }
/** The boiler of the installation with its radiators, and what the other homes have when they are unlike. */
export function prepareBoilersOfGroup(raw: SharedGasRadiatorHeatingInstallation, groupId: string, homes: GroupOfHomes, hypothesis?: TankRefilledCold, rules?: GeneratorRules) {
  const main = prepareSharedGasRadiatorHeating(raw, groupId, hypothesis, rules), { unlikeHomes: declared } = main.installation;
  if (declared === undefined) return Object.freeze({ ...main, emitters: main.installation.emitter as ReturnType<typeof emittersOfHomes>, others: undefined, mainOutlets: undefined });
  const unlike = captureOwnData(declared, 'unlikeHomes');
  return Object.freeze({ ...main, emitters: emittersOfHomes(main.installation, groupId), others: { unlike, ...prepareOthers(unlike, main.installation.generator, homes, groupId, rules) }, mainOutlets: unlike.servesOutlets });
}

/** One hour of all boilers, heaters and tanks of the group. The heat of the other boilers and circuits joins that of the first boiler. */
export function advanceBoilersOfGroup(prepared: ReturnType<typeof prepareBoilersOfGroup>, request: PlantRequest, homes: UnlikeHomesRequest, previous: SharedGasHeatingCheckpoint & PlantMemory, beside?: PlantBeside) {
  const { others } = prepared;
  if (others === undefined) return { ...advanceSharedGasRadiatorGeneration(prepared, request, previous, beside), others: undefined };
  if (beside !== undefined) throw new Error('Homes with different equipment are calculated for one group on its own machines.');
  const main = advanceSharedGasRadiatorGeneration(prepared, request, previous, undefined, 1 / others.unlike.boilersPerHome), before = previous.unlikeHomes ?? (request.endHour === 1 ? others.start() : undefined);
  if (before === undefined) throw new Error('The other homes of the group need their own state at the end of the hour before.');
  const { sorts, next } = others.evaluate(request, homes, before), own = main.nextState.recoveredGenerationHeat;
  return { ...main, others: together(sorts), nextState: { ...main.nextState, unlikeHomes: next, recoveredGenerationHeat: addedHeat([own, ...sorts.map(sort => sort.recovered)]) } };
}

type BoilerHour = ReturnType<typeof advanceSharedGasRadiatorGeneration>['generation'];
/** Several sorts of boilers as one line of the ledger: energies and powers add up. Ratios, temperatures and states stay those of the first. */
function boilersTogether([first, ...more]: readonly BoilerHour[]): BoilerHour {
  if (first === undefined) throw new Error('A group on gas boilers has at least one sort of them.');
  if (!more.length) return first;
  const add = <T extends object>(hours: readonly T[]) => Object.fromEntries(Object.entries(hours[0]!).map(([key, value]) =>
    [key, typeof value === 'number' && /(Energy|Power)$/.test(key) ? sum(hours.map(hour => (hour as Record<string, number>)[key]!)) : value])) as T;
  const service = (name: 'heating' | 'ecs') => {
    const all = [first, ...more].map(hour => hour[name]);
    return { ...add(all), gas: { ...all[0]!.gas, energy: sum(all.map(hour => hour.gas.energy)) }, electricity: { ...all[0]!.electricity, energy: sum(all.map(hour => hour.electricity.energy)) } };
  };
  return { ...add([first, ...more]), heating: service('heating'), ecs: service('ecs') } as BoilerHour;
}
/** What one sort of equipment gave and used, for the mean home of the group. All of it is already inside the services and the energy of the group. */
export interface SortOfHomesEnergy {
  readonly generatorId: string;
  /** Heat for the rooms, with the losses of the circuit, and for the taps. */
  readonly heating: WattHours; readonly ecs: WattHours;
  readonly gas: WattHours;
  /** With the pump of the circuit. */
  readonly electricity: WattHours;
}
const energyOf = (generatorId: string, boiler: BoilerHour | undefined, pump: number, electricity: SortOfHomesHour['electricity'], supplied: { readonly heating: number; readonly ecs: number }): SortOfHomesEnergy =>
  ({ generatorId, heating: wattHours(supplied.heating), ecs: wattHours(supplied.ecs), gas: wattHours(boiler?.gasEnergy ?? 0), electricity: sum([electricity.heating, electricity.ecs, pump]) });
const NOTHING = { generationOf: (main: BoilerHour) => main, pump: 0, drawn: 0, pipeLoss: 0, electricity: { heating: 0, ecs: 0 }, ofService: <T extends Service>(_name: 'heating' | 'ecs', own: T): Service => own, sorts: (_main: BoilerHour, _pump: number): readonly SortOfHomesEnergy[] | undefined => undefined };
/** How the other homes of the group count in the ledger of its year. Without them nothing changes. */
export function countOtherHomes(others: OtherHomesHour | undefined): typeof NOTHING {
  if (others === undefined) return NOTHING;
  const { sorts, pump, electricity, ecs: { drawn, pipeLoss } } = others;
  return { pump, drawn, pipeLoss, electricity, generationOf: main => boilersTogether([main, ...sorts.flatMap(({ boiler }) => boiler === undefined ? [] : [boiler])]),
    ofService: (name, own) => ({ freshDemand: sum([own.freshDemand, others[name].freshDemand]), requestedEnergy: sum([own.requestedEnergy, others[name].requestedEnergy]),
      suppliedEnergy: sum([own.suppliedEnergy, others[name].suppliedEnergy]), remainingEnergy: sum([own.remainingEnergy, others[name].remainingEnergy]) }),
    sorts: (main, ownPump) => [energyOf(main.generatorId, main, ownPump, { heating: main.heating.auxiliaryEnergy, ecs: main.ecs.auxiliaryEnergy }, { heating: main.heating.suppliedEnergy, ecs: main.ecs.suppliedEnergy }),
      ...sorts.map(sort => energyOf(sort.generatorId, sort.boiler, sort.pump, sort.electricity, { heating: sort.heating?.suppliedEnergy ?? 0, ecs: sort.ecs?.suppliedEnergy ?? 0 }))] };
}
/** The hours of a period added up, sort by sort. */
export const addedSorts = (period: readonly SortOfHomesEnergy[] | undefined, hour: readonly SortOfHomesEnergy[]): readonly SortOfHomesEnergy[] =>
  period === undefined ? hour : hour.map((own, i) => ({ generatorId: own.generatorId, heating: sum([own.heating, period[i]!.heating]), ecs: sum([own.ecs, period[i]!.ecs]), gas: sum([own.gas, period[i]!.gas]), electricity: sum([own.electricity, period[i]!.electricity]) }));
/** What the other homes still had to get at the end of an hour. */
export const owedToOtherHomes = (memory: UnlikeHomesMemory | undefined, tanksPerHome: readonly number[] = []) => ({
  heating: sum([...(memory?.boilers ?? []).map(item => item.hydraulic.generationCarry), memory?.heaters?.remainingEnergy ?? 0]),
  ecs: sum([...(memory?.boilers ?? []).map(item => item.hotWaterCarry), ...(memory?.tanks ?? []).map((item, i) => item.unservedDrawCarry * (tanksPerHome[i] ?? 0))]) });
