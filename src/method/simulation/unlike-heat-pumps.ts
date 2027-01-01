/**
 * AMB-431: homes of one group with heat pumps of different sorts, each with its own tanks, radiators and taps. The group has one temperature and
 * one need for heat. The radiators of each sort give their part of it by the floor area that they serve (Annexe III Eqs. 797 and 810), and each
 * generation works for its own circuit and tanks (pp. 603 and 653). What they use, and what they lose among the heated rooms, adds up.
 *
 * All quantities are those of the mean home of the group (AMB-193, AMB-226). The machines and tanks of a sort are described whole.
 */
import type { AirAtExtractHeatPump } from '../core/generation/extract-air-heat-pump.js';
import { selectHydraulicHeatingTemperature, type HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import type { HeatingEmitterTypologyContext } from '../core/generation/heating-emitter-typology.js';
import type { DhRecoveredWaterHeat, EcsHeatedLengthContext } from '../core/thermal-model/dh-domestic-hot-water.js';
import type { DhSingleHydronicRadiatorEmitterInput, DhWaterGroupEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { calculateSharedHpGroupHydraulicHour, requireSharedHpHydronicPairing, resolveSiteHeatingCircuit, type SharedHpGroupHydraulicCircuit, type SharedHpGroupHydraulicCircuitDeclaration } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { celsius, kelvin, kelvinToCelsius, wattHours, watts, type Celsius, type Kelvin, type WattHours } from '../utils/units.js';
import { recoveredFromBoiler } from './boiler-behind-heat-pump.js';
import { recoveredFromBufferTank } from '../core/thermal-model/heating-buffer-tank.js';
import { tankOfHome } from './homes-on-heat-pump.js';
import { prepareResidentialSharedHpStorageHour, recoveredFromColdPipes, type ResidentialSharedHpStorageCheckpoint, type ResidentialSharedHpStorageHourInput,
  type ResidentialSharedHpStorageSystem, type SharedHpHeatingDemand, type SharedHpHypotheses } from './residential-shared-hp-storage-hour.js';
import type { SharedHpThDUnderfloorPredecessor } from './residential-shared-hp-thd-demand-hour.js';
import { outletsIssue, type RoomsAsk, type SortOfHomesEnergy } from './unlike-homes.js';

/** The part of the group on equal heat pumps. Their number is `system.tanks`: each has its own tank. */
export interface HomesOnPumps {
  /** Rat_s: the floor area that their radiators serve, divided by that of the group. */
  readonly servedAreaRatio: number;
  /** The outlets that they serve, by their places in `emitter.outlets`, from zero. */
  readonly servesOutlets: readonly number[];
}
/** Equal heat pumps of another sort, with their tanks, radiators, circuit and pipes to the taps. `system.homes` is the number of homes of the whole group, as in the first sort. */
export interface OtherHeatPumps extends HomesOnPumps {
  readonly system: Omit<ResidentialSharedHpStorageSystem, 'unlikeHomes'>;
  readonly emitter: DhSingleHydronicRadiatorEmitterInput;
  readonly hydraulic: SharedHpGroupHydraulicCircuitDeclaration;
  readonly generationControl: HydraulicHeatingGenerationControl;
  readonly unheatedBufferFactor: number;
}
/** What the homes on the heat pumps of the installation are in the group, and what the others have. */
export interface UnlikeHomesOnHeatPumps extends HomesOnPumps { readonly heatPumps: readonly OtherHeatPumps[] }
/** What the other sorts keep from one hour to the next. */
export interface OtherHeatPumpMemory { readonly storage: ResidentialSharedHpStorageCheckpoint; readonly hydraulic: SharedHpThDUnderfloorPredecessor }

interface Issue { readonly at: string; readonly message: string }
const TOLERANCE = 1e-6;
const sameWords = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What one sort may not have, or must have as the first. */
function sortIssue(system: OtherHeatPumps['system'], first: ResidentialSharedHpStorageSystem): Issue | undefined {
  if (system?.heatPump?.kind === 'SHARED_GROUND_WATER' || system?.boilerBackup !== undefined) return { at: '.system', message: 'Different heat pumps in one group work on outdoor or extracted air, without a gas boiler.' };
  if (system?.secondary?.primaryNetwork !== 'NONE' || typeof system.secondary.heatedPipeLength !== 'number') return { at: '.system.secondary', message: 'Enter the length of the pipes, without a loop.' };
  if (system.homes !== first.homes || !Number.isInteger(system.tanks)) return { at: '.system.homes', message: 'Give the homes of the whole group and the number of tanks of this sort, in every sort.' };
  if (system.heatPump?.heating?.identicalMachines !== system.tanks) return { at: '.system.tanks', message: 'Each of these homes has its own heat pump and tank, so there are as many tanks as machines.' };
  if (system.storage?.productionType !== first.storage?.productionType || (system.heatingBackup === undefined) !== (first.heatingBackup === undefined))
    return { at: '.system', message: 'The sorts have the same second heaters: all of them or none.' };
  return sameWords(system.storage.position, first.storage.position) ? undefined : { at: '.system.storage.position', message: 'The tanks of all sorts stand in the same kind of place.' };
}

/** What is wrong with the division of the group over its heat pumps, with the field to look at. */
export function unlikePumpsIssue(system: ResidentialSharedHpStorageSystem, emitter: DhWaterGroupEmitterInput): Issue | undefined {
  const { unlikeHomes: unlike, ...first } = system;
  if (unlike === undefined) return undefined;
  if (!Array.isArray(unlike.heatPumps) || !unlike.heatPumps.length) return { at: '.heatPumps', message: 'Describe the heat pumps of the other homes, or leave this out.' };
  const sorts = [{ at: '', ...unlike, system: first }, ...unlike.heatPumps.map((item: OtherHeatPumps, i: number) => ({ ...item, at: `.heatPumps[${i}]` }))];
  const homes = system.homes ?? 1, outlets = outletsIssue(sorts.map(({ at, servesOutlets, system: own }) => ({ at, each: (own?.tanks ?? 0) / homes, field: 'system.tanks', outlets: servesOutlets })), system.emitter);
  if (outlets !== undefined) return outlets;
  if (emitter?.kind !== 'SINGLE_HYDRONIC_RADIATOR') return { at: '', message: 'Homes with different heat pumps have radiators, without other emitters beside them.' };
  if (!sorts.every(({ servedAreaRatio: part }) => part > 0) || Math.abs(sorts.reduce((sum, item) => sum + item.servedAreaRatio, 0) - 1) > TOLERANCE)
    return { at: '.servedAreaRatio', message: 'The parts of the floor area that the radiators of each sort serve add up to 1.' };
  if ((['generatorId', 'generationId'] as const).some(key => new Set(sorts.map(({ system: own }) => own?.heatPump?.[key])).size !== sorts.length)) return { at: '', message: 'Each sort of heat pump needs a generation and a generator of its own.' };
  for (const { at, system: own } of sorts) {
    const issue = sortIssue(own, first);
    if (issue !== undefined) return { at: at + issue.at, message: issue.message };
  }
  return undefined;
}

/** All that heats the rooms of the group, for the equivalent emitter of Eqs. 796 to 799. */
export const emittersOfPumps = <E extends DhWaterGroupEmitterInput>({ unlikeHomes: unlike, heatPump: { groupId } }: ResidentialSharedHpStorageSystem, emitter: E): E | DhWaterGroupEmitterInput =>
  unlike === undefined ? emitter : { kind: 'EMITTERS_OF_UNLIKE_HOMES', groupId, radiators: emitter as DhSingleHydronicRadiatorEmitterInput, servedAreaRatio: unlike.servedAreaRatio,
    others: unlike.heatPumps.map(({ servedAreaRatio, emitter: own }) => ({ servedAreaRatio, emitter: own })) };

interface Heat { readonly convective: number; readonly radiative: number }
const total = (values: readonly number[]) => wattHours(values.reduce((sum, value) => sum + value, 0));
const addedHeat = (parts: readonly Heat[]): DhRecoveredWaterHeat => ({ convective: watts(total(parts.map(part => part.convective))), radiative: watts(total(parts.map(part => part.radiative))) });

/** What the tank, the pipes and the second heaters of one sort give the rooms in the next hour. */
const fromStorage = (checkpoint: ResidentialSharedHpStorageCheckpoint): readonly Heat[] =>
  [tankOfHome(checkpoint).recoveredForNextHour, checkpoint.secondaryRecoveredForNextHour, recoveredFromColdPipes(checkpoint), recoveredFromBoiler(checkpoint), recoveredFromBufferTank(checkpoint)];
/** What the tanks, pipes and circuits of the other sorts give the rooms in the next hour. Nothing where all homes are alike. */
export const recoveredFromOtherPumps = ({ others = [] }: ResidentialSharedHpStorageCheckpoint): DhRecoveredWaterHeat =>
  addedHeat(others.flatMap(({ storage, hydraulic }) => [...fromStorage(storage), hydraulic.recoveredHydraulicHeat]));
/** What the other sorts still had to give at the end of an hour. */
export const owedByOtherPumps = ({ others = [] }: ResidentialSharedHpStorageCheckpoint) => ({ heating: total(others.map(item => item.hydraulic.generationCarry)), ecs: total(others.map(item => tankOfHome(item.storage).unservedDrawCarry)) });

export interface HeatPumpsOfGroupHourInput extends ResidentialSharedHpStorageHourInput {
  /** The heat that all emitters of the group are asked for. Needed with different heat pumps. */
  readonly requestWh?: WattHours;
  /** §16.7, for the machines of the other sorts, in their order. */
  readonly extractedAirOfOthers?: readonly (AirAtExtractHeatPump | undefined)[];
}
type HourOfPump = ReturnType<ReturnType<typeof prepareResidentialSharedHpStorageHour>['evaluate']>;
/** The hour of the group. `carryOfFirst` is what the first sort still has to give the rooms: the state of each sort is its own. */
type HourOfGroup = HourOfPump & { readonly sortsOfHomes?: readonly SortOfHomesEnergy[]; readonly carryOfFirst?: WattHours };

/** Where the building stands, for a water law that takes the coldest temperature of the place (§3.1.3). */
export interface SiteOfCircuits { readonly location: Parameters<typeof resolveSiteHeatingCircuit>[1]; readonly altitude: Parameters<typeof resolveSiteHeatingCircuit>[2] }

function prepareOther({ servedAreaRatio, servesOutlets, system, emitter, hydraulic: declared, generationControl, unheatedBufferFactor }: OtherHeatPumps, context?: EcsHeatedLengthContext, hypotheses?: SharedHpHypotheses, site?: SiteOfCircuits) {
  const hydraulic = site === undefined ? declared as SharedHpGroupHydraulicCircuit : resolveSiteHeatingCircuit(declared, site.location, site.altitude).circuit;
  const { groupId, generationId } = system.heatPump, typology: HeatingEmitterTypologyContext = { groupId, generationId, emitter, hydraulic };
  const assembly = prepareResidentialSharedHpStorageHour(system, context, typology, hypotheses, servesOutlets), requiredHpEmitterTypology = requireSharedHpHydronicPairing(emitter, hydraulic);
  const start = (firstAmbient: Kelvin): OtherHeatPumpMemory => ({ storage: assembly.initialCheckpoint(firstAmbient),
    hydraulic: { groupId, generationId, endHour: 0, recoveredHydraulicHeat: { convective: wattHours(0), radiative: wattHours(0) }, generationCarry: wattHours(0), operatingWaterC: celsius(20) } });
  const network = ({ requestWh, meanAir }: RoomsAsk, outdoorAirC: Celsius, relaunch: boolean) => calculateSharedHpGroupHydraulicHour(hydraulic, { groupId,
    emitterWaterRequest: wattHours(requestWh * servedAreaRatio), meanIndoorAirC: kelvinToCelsius(meanAir), outdoorAirC, unheatedBufferFactor, relaunch });
  const evaluate = (input: ResidentialSharedHpStorageHourInput, rooms: RoomsAsk, before: OtherHeatPumpMemory, extractedAir: AirAtExtractHeatPump | undefined) => {
    const { endHour, outdoorAirC, heatingDemand: { heating, network: { relaunch } } } = input, circuit = network(rooms, outdoorAirC, relaunch), { hydraulic: previous } = before;
    const temperature = selectHydraulicHeatingTemperature({ control: generationControl, generationId, endHour, relaunch, freshRequest: circuit.generationFreshRequest,
      priorCarry: previous.generationCarry, networkMeanC: circuit.generationNetworkMeanC, previous });
    const heatingDemand: SharedHpHeatingDemand = { groupId, generationId, endHour, requiredHpEmitterTypology, heating, network: { generationFreshRequest: circuit.generationFreshRequest, relaunch }, temperature,
      requestedHeatingIncludingCarry: wattHours(circuit.generationFreshRequest + previous.generationCarry), distributionAuxiliaryElectricity: circuit.distributionElectricity };
    const { extractedAir: _ofTheFirst, ...common } = input, hour = assembly.evaluate({ ...common, previous: before.storage, heatingDemand, ...(extractedAir === undefined ? {} : { extractedAir }) });
    const next: OtherHeatPumpMemory = { storage: hour.checkpoint, hydraulic: { groupId, generationId, endHour, recoveredHydraulicHeat: circuit.recoveredForNextHour, generationCarry: hour.service.heatingCarry, operatingWaterC: temperature.operatingWaterC } };
    return { hour, next };
  };
  return { start, evaluate, litres: system.storage.volume * (system.tanks ?? 1), freshOf: (rooms: RoomsAsk, outdoorAirC: Celsius, relaunch: boolean) => network(rooms, outdoorAirC, relaunch).generationFreshRequest };
}

/** The energies of several equal records added up. Powers, temperatures and ratios stay those of the first. */
const addedEnergies = <T extends object>(records: readonly T[], names = /(^e|E)nergy$/): T => Object.fromEntries(Object.entries(records[0]!).map(([key, value]) =>
  [key, typeof value === 'number' && names.test(key) ? total(records.map(item => (item as Record<string, number>)[key]!)) : value])) as T;
const everything = /./;
const inTanks = /(Energy|Change|Heat|Charge|Residual)$/;
function machinesTogether(machines: readonly HourOfPump['machine'][]): HourOfPump['machine'] {
  return { ...addedEnergies(machines), ecs: addedEnergies(machines.map(item => item.ecs)), heating: addedEnergies(machines.map(item => item.heating)), electricity: addedEnergies(machines.map(item => item.electricity)) };
}
/** The tanks of all sorts, with the mean of the temperatures by volume of water. */
function tanksTogether(tanks: readonly HourOfPump['tank'][], litres: readonly number[]): HourOfPump['tank'] {
  const [first] = tanks as [HourOfPump['tank']], all = litres.reduce((sum, value) => sum + value, 0), elements = tanks.flatMap(({ integratedBackup }) => integratedBackup === undefined ? [] : [integratedBackup]);
  const temperatures = first.checkpoint.temperatures.map((_, zone) => kelvin(tanks.reduce((sum, { checkpoint }, i) => sum + litres[i]! * checkpoint.temperatures[zone]!, 0) / all)) as unknown as HourOfPump['tank']['checkpoint']['temperatures'];
  return { ...addedEnergies(tanks, inTanks), checkpoint: { ...first.checkpoint, temperatures }, recoveredForNextHour: addedHeat(tanks.map(item => item.recoveredForNextHour)), ...(elements.length ? { integratedBackup: addedEnergies(elements) } : {}) };
}
const energyOf = ({ generatorId, service, electricity }: HourOfPump): SortOfHomesEnergy => ({ generatorId, heating: service.heatingSupplied, ecs: service.drawDelivered, gas: wattHours(0),
  electricity: total([electricity.heating, electricity.ecs, electricity.distributionAuxiliary]) });

/** The hours of all sorts as that of one heat pump for the mean home. The state keeps them apart. */
function together(first: HourOfPump, others: readonly { readonly hour: HourOfPump; readonly next: OtherHeatPumpMemory }[], litres: readonly number[]) {
  const hours = [first, ...others.map(({ hour }) => hour)], next = others.map(item => item.next), backups = hours.flatMap(({ heatingBackup }) => heatingBackup === undefined ? [] : [heatingBackup]);
  const { demand } = first, water = hours.map(hour => hour.secondary);
  return { ...first, demand: { ...demand, energyDemand: total(hours.map(hour => hour.demand.energyDemand)) },
    secondary: { ...addedEnergies(water, /(Loss|Litres)$/), recoveredForNextHour: addedHeat(water.map(item => item.recoveredForNextHour)) } as HourOfPump['secondary'],
    machine: machinesTogether(hours.map(hour => hour.machine)), tank: tanksTogether(hours.map(hour => hour.tank), litres),
    ...(backups.length ? { heatingBackup: { ...addedEnergies(backups), called: backups.some(item => item.called) } as typeof backups[number] } : {}),
    service: addedEnergies(hours.map(hour => hour.service), everything), electricity: addedEnergies(hours.map(hour => hour.electricity), everything),
    injectedPreviousRecovery: addedHeat(hours.map(hour => hour.injectedPreviousRecovery)),
    recoveredForNextHour: addedHeat([...hours.map(hour => hour.recoveredForNextHour), ...next.map(item => item.hydraulic.recoveredHydraulicHeat)]),
    checkpoint: Object.freeze({ ...first.checkpoint, others: next }) as ResidentialSharedHpStorageCheckpoint, sortsOfHomes: hours.map(energyOf), carryOfFirst: first.service.heatingCarry };
}

/** The heat pumps of a group with their tanks: one sort, or several where the homes differ. */
export function prepareHeatPumpsOfGroup(system: ResidentialSharedHpStorageSystem, context?: EcsHeatedLengthContext, heatingContext?: HeatingEmitterTypologyContext, hypotheses?: SharedHpHypotheses, site?: SiteOfCircuits) {
  const { unlikeHomes: unlike, ...first } = system, main = prepareResidentialSharedHpStorageHour(first, context, heatingContext, hypotheses, unlike?.servesOutlets);
  const others = (unlike?.heatPumps ?? []).map(item => prepareOther(item, context, hypotheses, site)), litres = [first.storage.volume * (first.tanks ?? 1), ...others.map(item => item.litres)];
  if (unlike === undefined) return Object.freeze({ ...main, evaluate: (input: HeatPumpsOfGroupHourInput): HourOfGroup => main.evaluate(input), freshOfOthers: undefined });
  const initialCheckpoint = (firstAmbient: Kelvin): ResidentialSharedHpStorageCheckpoint => Object.freeze({ ...main.initialCheckpoint(firstAmbient), others: others.map(item => item.start(firstAmbient)) });
  const evaluate = ({ requestWh, extractedAirOfOthers = [], ...input }: HeatPumpsOfGroupHourInput): HourOfGroup => {
    const { others: before } = input.previous, meanAir = input.heatingDemand.heating.meanTemperatures.air;
    if (input.beside !== undefined) throw new Error('Homes with different heat pumps are calculated for one group on its own machines.');
    if (requestWh === undefined || before?.length !== others.length) throw new Error('Every sort of heat pump needs the heat that the rooms ask and its own state at the end of the hour before.');
    return Object.freeze(together(main.evaluate(input), others.map((item, i) => item.evaluate(input, { requestWh, meanAir }, before[i]!, extractedAirOfOthers[i])), litres));
  };
  /** What the circuits of the other sorts ask their machines anew, for the heating season of the group (AMB-061). */
  const freshOfOthers = (rooms: RoomsAsk, outdoorC: Celsius, relaunch: boolean) => total(others.map(item => item.freshOf(rooms, outdoorC, relaunch)));
  return Object.freeze({ ...main, initialCheckpoint, evaluate, freshOfOthers });
}
