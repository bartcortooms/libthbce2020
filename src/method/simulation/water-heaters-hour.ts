/**
 * AMB-193: several sorts of heat pump water heaters in one group, or another number of equal tanks than homes. Each sort serves its own
 * taps, is calculated as one tank with its own machine and state (Eq. 1952) and counts as often as it stands there (Eqs. 1960 to 1962).
 * The usual single water heater goes straight to its own calculation.
 */
import type { HeatPumpsOfGroupHourInput } from './unlike-heat-pumps.js';
import type { ResidentialSharedHpStorageSystem } from './residential-shared-hp-storage-hour.js';
import type { EcsHeatedLengthContext, DhRecoveredWaterHeat } from '../core/thermal-model/dh-domestic-hot-water.js';
import { calculateDhStorageSecondaryDistributionHour } from '../core/thermal-model/dh-domestic-hot-water.js';
import type { IndirectHpStorageCheckpoint } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { hotWaterLoopIssue, loopsTogether, type HotWaterLoop } from '../core/thermal-model/hot-water-loop.js';
import type { AirAtExtractHeatPump } from '../core/generation/extract-air-heat-pump.js';
import type { SharedHeatPumpDeclaration } from '../core/generation/shared-ground-heat-pump.js';
import { densityWithVapour, type HumidityAwareAirState } from '../core/ventilation/air-state.js';
import type { DhInstalledVentilation } from '../core/ventilation/dh-supply-flow.js';
import { prepareExtractedAir, type ExtractedAirHour } from '../core/ventilation/extracted-air.js';
import { type Celsius, kelvin, kelvinToCelsius, watts, wattHours, type Kelvin, type WattHours } from '../utils/units.js';
import { prepareThermodynamicWaterHeaterHour, type OtherWaterHeater, type WaterHeaterHypotheses, type ThermodynamicWaterHeaterHourInput,
  type ThermodynamicWaterHeaterSystem } from './thermodynamic-water-heater-tank-hour.js';

type PreparedWaterHeater = ReturnType<typeof prepareThermodynamicWaterHeaterHour>;
type OneTankHour = ReturnType<PreparedWaterHeater['evaluate']>;
type Service = OneTankHour['service'];

/** One sort of water heater in one hour. The energies are those of all its tanks, for the mean home. */
export interface WaterHeaterHour {
  readonly assemblyId: string;
  readonly tanksPerHome: number;
  /** Of one tank. */
  readonly volumeLitres: number;
  readonly deliveredDrawWh: number;
  /** Heat of the machine, without the element. */
  readonly baseChargeWh: number;
  /** Present, also at zero, with an electric element. */
  readonly backupChargeWh?: number;
  /** Electricity of the machine and the element. */
  readonly consumedWh: number;
  readonly signedStandingLossWh: number;
  readonly ambientC: number;
  readonly zoneTemperaturesC: readonly [number, number, number, number];
  readonly baseControlActive: boolean;
  readonly backupControlActive?: boolean;
  /** For a machine on extracted air: all the air of its unit, which each of them gets (AMB-213). */
  readonly extractedAir?: OneTankHour['machine']['extractedAir'];
}

/** What the annual calculations read of the water heaters of a group. The hour of a single one has all of this itself. */
export interface WaterHeatersHour extends Pick<OneTankHour, 'groupId' | 'generationId' | 'generatorId' | 'endHour' | 'ambient' | 'demand' | 'secondary' | 'service'> {
  readonly plan: Pick<OneTankHour['plan'], 'standingLoss'>;
  readonly controller: Pick<OneTankHour['controller'], 'active' | 'called'>;
  readonly machine: Pick<OneTankHour['machine'], 'generatorId' | 'generationId' | 'groupId' | 'endHour' | 'called' | 'requestedEnergy' | 'suppliedEnergy' | 'remainingEnergy' |
    'consumedEnergy' | 'compressorEnergy' | 'cyclingEnergy' | 'auxiliaryEnergy' | 'sourceExchangeEnergy' | 'idleOnly' | 'outsideLimits' | 'loadingRatio' | 'effectiveCop' | 'extractedAir'> & {
    readonly condenser: Pick<OneTankHour['machine']['condenser'], 'exchangerViewC' | 'correctionK' | 'downstreamWaterC'> };
  readonly tank: Pick<OneTankHour['tank'], 'suppliedBaseHeat' | 'capRemovedEnergy' | 'standingLossEnergy' | 'storedEnergyChange' | 'conservationResidual' | 'integratedBackup'> & {
    readonly checkpoint: Pick<IndirectHpStorageCheckpoint, 'temperatures'> };
  readonly checkpoint: IndirectHpStorageCheckpoint;
  readonly recoveredForNextHour: DhRecoveredWaterHeat;
  /** Only with several sorts, or another number of tanks than homes. */
  readonly heaters?: readonly WaterHeaterHour[];
  /** With `heaters`: the power at rest of the sorts that heat nothing in this hour, also while another one heats. */
  readonly idleAuxiliary?: WattHours;
}

const isPlain = (system: ThermodynamicWaterHeaterSystem) =>
  system.others === undefined && system.tanksPerHome === undefined && system.partOfTanks === undefined && system.servesOutlets === undefined;

/** Each sort as a whole water heater, on the taps of the group, without the fields that divide the group. */
export function eachWaterHeater(system: ThermodynamicWaterHeaterSystem): readonly ThermodynamicWaterHeaterSystem[] {
  if (isPlain(system)) return [system];
  const alone = ({ tanksPerHome: _tanks, partOfTanks: _part, servesOutlets: _outlets, ...equipment }: OtherWaterHeater) => equipment;
  const { others = [], kind, emitter, ...first } = system;
  return [first, ...others].map((heater, i) => ({ ...alone(heater), kind,
    emitter: i === 0 ? emitter : { ...emitter, generationId: heater.generator?.generationId, secondaryNetworkId: heater.secondary?.networkId } }) as ThermodynamicWaterHeaterSystem);
}

interface Issue { readonly at: string; readonly message: string }
const COUNT_TOLERANCE = 1e-6;

/** How the taps of the group are divided over the sorts. */
function outletsIssue(system: ThermodynamicWaterHeaterSystem): Issue | undefined {
  const { emitter, others } = system;
  if (others === undefined) return system.servesOutlets === undefined ? undefined
    : { at: '.servesOutlets', message: 'One sort of water heater serves all outlets. Leave this out.' };
  if (!Array.isArray(others) || !others.length) return { at: '.others', message: 'Declare the other water heaters, or leave this out.' };
  if (emitter?.kind !== 'MEAN_HOME_ECS_EMITTER' || !Array.isArray(emitter.outlets)) return { at: '.emitter.kind', message: 'Several water heaters need the outlets of the homes that each serves: a MEAN_HOME_ECS_EMITTER.' };
  const served = [system, ...others].map(heater => heater?.servesOutlets), all = served.flat();
  const empty = served.findIndex(places => !Array.isArray(places) || !places.length);
  if (empty >= 0) return { at: `${empty === 0 ? '' : `.others[${empty - 1}]`}.servesOutlets`, message: 'Name the outlets that this water heater serves by their places in emitter.outlets, from zero.' };
  return all.length === emitter.outlets.length && emitter.outlets.every((_, place) => all.includes(place)) ? undefined
    : { at: '.servesOutlets', message: 'Every kind of outlets belongs to exactly one water heater (Annexe III §9.8).' };
}

/** What one sort may not have when it is not alone, or not one for each home. */
function equipmentIssue(heater: OtherWaterHeater, homes: number | undefined, several: boolean): Issue | undefined {
  const { tanksPerHome: tanks, partOfTanks: part, secondary } = heater;
  if (typeof tanks !== 'number' || !Number.isFinite(tanks) || tanks <= 0) return { at: '.tanksPerHome', message: 'Give the number of equal tanks of this sort divided by the number of homes.' };
  if (part !== undefined && part !== true) return { at: '.partOfTanks', message: 'Write true when the tanks also serve another group or zone, or leave this out.' };
  if (part === undefined && homes !== undefined && (Math.round(tanks * homes) < 1 || Math.abs(tanks * homes - Math.round(tanks * homes)) > COUNT_TOLERANCE)) {
    return { at: '.tanksPerHome', message: 'The number of equal tanks must be a whole number: nb_assembl runs from 1 up (Annexe III Table 290). When they also serve another group or zone, write partOfTanks: true.' };
  }
  return several && typeof secondary?.heatedPipeLength !== 'number' ? { at: '.secondary.heatedPipeLength', message: 'With several water heaters, enter the length of the pipes of each.' } : undefined;
}

const homesOf = ({ emitter }: ThermodynamicWaterHeaterSystem) => emitter?.kind === 'MEAN_HOME_ECS_EMITTER' && Array.isArray(emitter.outlets)
  ? emitter.groupHomes ?? emitter.outlets.reduce((sum, item) => sum + item.homes, 0) : undefined;

/** AMB-195: every loop, and whether all of them name the same homes as the taps. */
function loopsIssue(system: ThermodynamicWaterHeaterSystem): Issue | undefined {
  const heaters = [system, ...Array.isArray(system.others) ? system.others : []];
  let homes = homesOf(system);
  for (const [i, heater] of heaters.entries()) {
    const network = heater?.secondary?.primaryNetwork;
    if (network === undefined || network === 'NONE') continue; // Their own checks name what is missing.
    const at = `${i === 0 ? '' : `.others[${i - 1}]`}.secondary.primaryNetwork`, issue = hotWaterLoopIssue(network, heater.secondary.distributionTemperature);
    if (issue !== undefined) return { ...issue, at: at + issue.at };
    if (homes !== undefined && network.homes !== homes) return { at: `${at}.homes`, message: `The taps and the other loops belong to ${homes} homes. Give the same number here.` };
    homes = network.homes;
  }
  return undefined;
}

/**
 * What is wrong with the division of the group over its water heaters, with the field to look at. Each sort is checked by itself elsewhere.
 * A home with the same taps as all others does not say how many there are, so there the caller answers for a whole number of tanks.
 */
export function waterHeatersIssue(system: ThermodynamicWaterHeaterSystem): Issue | undefined {
  const looped = loopsIssue(system);
  if (looped !== undefined || isPlain(system)) return looped;
  const taps = outletsIssue(system);
  if (taps !== undefined) return taps;
  const { others = [] } = system, heaters = [system, ...others];
  const homes = homesOf(system) ?? heaters.map(({ secondary }) => secondary?.primaryNetwork).find((network): network is HotWaterLoop => typeof network === 'object')?.homes;
  for (const [i, heater] of heaters.entries()) {
    const issue = equipmentIssue(heater, homes, heaters.length > 1);
    if (issue !== undefined) return { ...issue, at: (i === 0 ? '' : `.others[${i - 1}]`) + issue.at };
  }
  const owners = { assemblyId: heaters.map(item => item.assemblyId), 'tank.tankId': heaters.map(item => item.tank?.tankId), 'secondary.networkId': heaters.map(item => item.secondary?.networkId),
    'generator.generationId': heaters.map(item => item.generator?.generationId),
    'generator.generatorId': heaters.flatMap(item => [item.generator?.generatorId, ...(item.backup === 'NONE' ? [] : [item.backup?.generatorId])]) };
  const shared = Object.entries(owners).find(([, ids]) => new Set(ids).size !== ids.length);
  return shared === undefined ? undefined : { at: `.others.${shared[0]}`, message: `Each water heater needs its own ${shared[0]}.` };
}

interface Part { readonly hour: OneTankHour; readonly tanks: number; readonly litres: number }

function report({ hour, tanks, litres }: Part): WaterHeaterHour {
  const { tank, machine } = hour, element = tank.integratedBackup, zones = tank.checkpoint.temperatures;
  return Object.freeze({ assemblyId: hour.assemblyId, tanksPerHome: tanks, volumeLitres: litres,
    deliveredDrawWh: tanks * hour.service.drawDelivered, baseChargeWh: tanks * tank.suppliedBaseHeat,
    ...(element === undefined ? {} : { backupChargeWh: tanks * element.suppliedEnergy, backupControlActive: element.controller.active }),
    consumedWh: tanks * (machine.consumedEnergy + (element?.consumedEnergy ?? 0)), signedStandingLossWh: tanks * tank.standingLossEnergy,
    ambientC: kelvinToCelsius(hour.ambient), baseControlActive: hour.controller.active,
    ...(machine.extractedAir === undefined ? {} : { extractedAir: machine.extractedAir }),
    zoneTemperaturesC: Object.freeze([kelvinToCelsius(zones[0]), kelvinToCelsius(zones[1]), kelvinToCelsius(zones[2]), kelvinToCelsius(zones[3])] as const) });
}

/** The extracted air that a machine gets, on average over the machines, because the same air can go to several (AMB-213). It limits the heat in an hour when one of the machines that run meets the limit. */
function airOf(parts: readonly Part[]): Pick<WaterHeatersHour['machine'], 'extractedAir'> {
  const found = parts.flatMap(({ hour: { machine }, tanks }) => machine.extractedAir === undefined ? [] : [{ ...machine.extractedAir, runs: machine.suppliedEnergy > 0, tanks }]);
  if (!found.length) return {};
  const flow = found.reduce((sum, { tanks, massFlowKgPerS }) => sum + tanks * massFlowKgPerS, 0), machines = found.reduce((sum, { tanks }) => sum + tanks, 0);
  return { extractedAir: { massFlowKgPerS: flow / machines, temperatureC: found.reduce((sum, { tanks, massFlowKgPerS, temperatureC }) => sum + tanks * massFlowKgPerS * temperatureC, 0) / flow,
    limitsHeat: found.some(({ limitsHeat, runs }) => limitsHeat && runs) } };
}

/** The machines of the group as one line of the ledger: energies added up, ratios of these sums, temperatures weighted by the heat supplied. */
function machinesOf(parts: readonly Part[], sum: (pick: (hour: OneTankHour) => number) => WattHours, byWater: (pick: (hour: OneTankHour) => number) => number): WaterHeatersHour['machine'] {
  const { machine: first } = parts[0].hour, supplied = sum(({ machine }) => machine.suppliedEnergy), consumed = sum(({ machine }) => machine.consumedEnergy);
  const mean = (pick: (hour: OneTankHour) => number) => supplied > 0 ? sum(hour => pick(hour) * hour.machine.suppliedEnergy) / supplied : byWater(pick);
  const full = sum(({ machine }) => machine.fullLoadSuppliedPower), some = (test: (machine: OneTankHour['machine']) => boolean) => parts.some(({ hour }) => test(hour.machine));
  const called = some(machine => machine.called);
  return { generatorId: first.generatorId, generationId: first.generationId, groupId: first.groupId, endHour: first.endHour, called,
    requestedEnergy: sum(({ machine }) => machine.requestedEnergy), suppliedEnergy: supplied, remainingEnergy: sum(({ machine }) => machine.remainingEnergy), consumedEnergy: consumed,
    compressorEnergy: sum(({ machine }) => machine.compressorEnergy), cyclingEnergy: sum(({ machine }) => machine.cyclingEnergy), auxiliaryEnergy: sum(({ machine }) => machine.auxiliaryEnergy),
    sourceExchangeEnergy: sum(({ machine }) => machine.sourceExchangeEnergy), idleOnly: called && supplied === 0,
    outsideLimits: some(machine => machine.outsideLimits && machine.requestedEnergy > 0), loadingRatio: full > 0 ? supplied / full : 0,
    effectiveCop: supplied > 0 ? supplied / consumed : null, ...airOf(parts),
    condenser: { exchangerViewC: mean(({ machine }) => machine.condenser.exchangerViewC) as OneTankHour['machine']['condenser']['exchangerViewC'], correctionK: mean(({ machine }) => machine.condenser.correctionK),
      downstreamWaterC: mean(({ machine }) => machine.condenser.downstreamWaterC) as OneTankHour['machine']['condenser']['downstreamWaterC'] } };
}

function elementsOf(parts: readonly Part[]): OneTankHour['tank']['integratedBackup'] {
  const found = parts.flatMap(({ hour, tanks }) => hour.tank.integratedBackup === undefined ? [] : [{ element: hour.tank.integratedBackup, tanks }]);
  if (!found.length) return undefined;
  const sum = (key: 'requestedEnergy' | 'suppliedEnergy' | 'consumedEnergy' | 'remainingEnergy') => wattHours(found.reduce((total, { element, tanks }) => total + tanks * element[key], 0));
  const some = (key: 'programmingEligible' | 'eq1813' | 'active') => found.some(({ element }) => element.controller[key]);
  return { controller: { programmingEligible: some('programmingEligible'), eq1813: some('eq1813'), active: some('active') },
    requestedEnergy: sum('requestedEnergy'), suppliedEnergy: sum('suppliedEnergy'), consumedEnergy: sum('consumedEnergy'), remainingEnergy: sum('remainingEnergy') };
}

/** Demand and pipes are already those of the mean home. What belongs to a tank counts once for each of the equal tanks. */
function together(parts: readonly Part[]): WaterHeatersHour {
  const { hour: first } = parts[0];
  const sum = (pick: (hour: OneTankHour) => number) => wattHours(parts.reduce((total, { hour, tanks }) => total + tanks * pick(hour), 0));
  const added = (pick: (hour: OneTankHour) => number) => parts.reduce((total, { hour }) => total + pick(hour), 0);
  const litres = parts.reduce((total, part) => total + part.tanks * part.litres, 0);
  const byWater = (pick: (hour: OneTankHour) => number) => parts.reduce((total, part) => total + part.tanks * part.litres * pick(part.hour), 0) / litres;
  const recovered = (key: 'convective' | 'radiative') => watts(sum(({ tank }) => tank.recoveredForNextHour[key]) + added(({ secondary }) => secondary.recoveredForNextHour[key]));
  const energy = (key: keyof Service) => sum(({ service }) => service[key]);
  const zone = (i: 0 | 1 | 2 | 3) => kelvin(byWater(({ tank }) => tank.checkpoint.temperatures[i])), element = elementsOf(parts);
  const outside = parts.some(({ hour }) => 'outsidePipeLoss' in hour.secondary) ? { outsidePipeLoss: wattHours(added(({ secondary }) => secondary.outsidePipeLoss ?? 0)) } : {};
  return Object.freeze({ groupId: first.groupId, generationId: first.generationId, generatorId: first.generatorId, endHour: first.endHour,
    ambient: byWater(({ ambient }) => ambient) as Kelvin,
    demand: { ...first.demand, energyDemand: wattHours(added(({ demand }) => demand.energyDemand)),
      mixedWater40Litres: added(({ demand }) => demand.mixedWater40Litres) as OneTankHour['demand']['mixedWater40Litres'] },
    secondary: { ...first.secondary, ...outside, ...loopsTogether(parts.map(({ hour }) => hour.secondary)), pipeVolumeLitres: added(({ secondary }) => secondary.pipeVolumeLitres), pipeLoss: wattHours(added(({ secondary }) => secondary.pipeLoss)),
      unrecoveredLoss: wattHours(added(({ secondary }) => secondary.unrecoveredLoss)),
      recoveredForNextHour: { convective: watts(added(({ secondary }) => secondary.recoveredForNextHour.convective)), radiative: watts(added(({ secondary }) => secondary.recoveredForNextHour.radiative)) } },
    plan: { standingLoss: watts(sum(({ plan }) => plan.standingLoss)) },
    controller: { active: parts.some(({ hour }) => hour.controller.active), called: parts.some(({ hour }) => hour.controller.called) },
    machine: machinesOf(parts, sum, byWater),
    tank: { suppliedBaseHeat: sum(({ tank }) => tank.suppliedBaseHeat), capRemovedEnergy: sum(({ tank }) => tank.capRemovedEnergy), standingLossEnergy: sum(({ tank }) => tank.standingLossEnergy),
      storedEnergyChange: sum(({ tank }) => tank.storedEnergyChange), conservationResidual: sum(({ tank }) => tank.conservationResidual),
      ...(element === undefined ? {} : { integratedBackup: element }), checkpoint: { temperatures: [zone(0), zone(1), zone(2), zone(3)] as const } },
    checkpoint: Object.freeze({ ...first.checkpoint, ...(parts.length === 1 ? {} : { others: Object.freeze(parts.slice(1).map(({ hour }) => hour.checkpoint)) }) }),
    recoveredForNextHour: Object.freeze({ convective: recovered('convective'), radiative: recovered('radiative') }),
    service: { drawFresh: wattHours(added(({ demand, secondary }) => demand.energyDemand + secondary.pipeLoss)), drawRequestedIncludingCarry: energy('drawRequestedIncludingCarry'),
      drawDelivered: energy('drawDelivered'), drawCarry: energy('drawCarry'), ecsControllerChargeRequest: energy('ecsControllerChargeRequest'),
      ecsSuppliedCharge: energy('ecsSuppliedCharge'), ecsUnservedChargeDiagnostic: energy('ecsUnservedChargeDiagnostic') },
    heaters: Object.freeze(parts.map(report)), idleAuxiliary: sum(({ machine }) => machine.idleOnly ? machine.auxiliaryEnergy : 0) });
}

/** The hour of all water heaters. With several sorts, or another number than homes, each machine on extracted air has air of its own. */
export type WaterHeatersHourInput = ThermodynamicWaterHeaterHourInput & { readonly extractedAirOfEach?: readonly (ExtractedAirHour | undefined)[] };

/**
 * AMB-171 and AMB-213. The extracted air of each hour, for the water heaters that take it, and nothing for any other. `rooms` is the air of the
 * rooms at the end of the hour before (Eqs. 648, 649 and 654).
 */
export function prepareExtractedAirOf(system: ThermodynamicWaterHeaterSystem | undefined, ventilation: DhInstalledVentilation) {
  const heaters = system === undefined ? [] : [system, ...system.others ?? []];
  const machines = heaters.map(({ generator }) => 'extractedAir' in generator && generator.extractedAir ? prepareExtractedAir(ventilation, generator.extractedAir) : undefined);
  return (rooms: HumidityAwareAirState<'internal'>, outdoorC: Celsius): Pick<WaterHeatersHourInput, 'extractedAir' | 'extractedAirOfEach'> => {
    if (machines.every(machine => machine === undefined)) return {};
    const each = machines.map(airOfUnit => airOfUnit?.({ roomC: rooms.temperature, roomDensityKgPerM3: densityWithVapour(rooms), outdoorC }));
    return isPlain(system!) ? { extractedAir: each[0]! } : { extractedAirOfEach: each };
  };
}

/** The same for a heat pump on extracted air that also heats the rooms (§16.7), with the density of the rooms for the outdoor air which it adds. */
export function prepareAirOfHeatPump(system: Pick<ResidentialSharedHpStorageSystem, 'heatPump' | 'unlikeHomes'> | undefined, ventilation: DhInstalledVentilation) {
  const airOf = (heatPump: SharedHeatPumpDeclaration | undefined) => {
    const air = heatPump?.kind === 'SHARED_EXTRACTED_AIR_WATER' ? prepareExtractedAir(ventilation, heatPump.extractedAir) : undefined;
    return (rooms: HumidityAwareAirState<'internal'>, outdoorC: Celsius): AirAtExtractHeatPump | undefined => air === undefined ? undefined
      : { ...air({ roomC: rooms.temperature, roomDensityKgPerM3: densityWithVapour(rooms), outdoorC }), roomDensityKgPerM3: densityWithVapour(rooms) };
  };
  const first = airOf(system?.heatPump), others = system?.unlikeHomes?.heatPumps.map(item => airOf(item.system.heatPump));
  return (rooms: HumidityAwareAirState<'internal'>, outdoorC: Celsius): Pick<HeatPumpsOfGroupHourInput, 'extractedAir' | 'extractedAirOfOthers'> => {
    const extractedAir = first(rooms, outdoorC);
    return { ...(extractedAir === undefined ? {} : { extractedAir }), ...(others === undefined ? {} : { extractedAirOfOthers: others.map(own => own(rooms, outdoorC)) }) };
  };
}

/** The tanks of each sort in the order of the declaration: that of the first, then the others. */
export const tanksOfCheckpoint = (checkpoint: IndirectHpStorageCheckpoint): readonly IndirectHpStorageCheckpoint[] => [checkpoint, ...checkpoint.others ?? []];

/** What the pipes of the first hour give to the rooms, before any hour has been calculated. */
export const firstPipes = (prepared: PreparedWaterHeater, meanAirTemperature: Kelvin, drawOccurred: boolean) => calculateDhStorageSecondaryDistributionHour(prepared.preparedSecondary, {
  hour: 1, groupId: prepared.groupId, meanAirTemperature, drawOccurred, previousDraw: { endHour: 0, occurred: drawOccurred } }).recoveredForNextHour;

export function prepareWaterHeatersHour(system: ThermodynamicWaterHeaterSystem, mode: 'TH_C' | 'TH_D',
  context?: EcsHeatedLengthContext, hypotheses?: WaterHeaterHypotheses) {
  const issue = waterHeatersIssue(system);
  if (issue !== undefined) throw new Error(`thermodynamicWaterHeater${issue.at}: ${issue.message}`);
  const declared = [system, ...system.others ?? []];
  const heaters = eachWaterHeater(system).map((heater, i) => {
    const part = { tanksPerHome: declared[i].tanksPerHome, servesOutlets: declared[i].servesOutlets };
    return { tanks: part.tanksPerHome ?? 1, prepared: prepareThermodynamicWaterHeaterHour(heater, mode, context, hypotheses, part) };
  });
  const [{ prepared: first }, ...rest] = heaters, plain = isPlain(system);
  const start = () => ({ ...first.initialCheckpoint(), ...(rest.length ? { others: rest.map(({ prepared }) => prepared.initialCheckpoint()) } : {}) });
  const evaluateAll = ({ extractedAirOfEach, ...input }: WaterHeatersHourInput): WaterHeatersHour => {
    const previous = tanksOfCheckpoint(input.previous);
    if (previous.length !== heaters.length) throw new Error('Every sort of water heater needs its own tank at the end of the hour before.');
    return together(heaters.map(({ prepared, tanks }, i) => ({ tanks, litres: prepared.volume, hour: prepared.evaluate({ ...input, previous: previous[i], ...(extractedAirOfEach?.[i] === undefined ? {} : { extractedAir: extractedAirOfEach[i] }) }) })));
  };
  return Object.freeze({ ...first, others: rest.map(({ prepared }) => prepared),
    initialCheckpoint: plain ? first.initialCheckpoint : start,
    evaluate: (plain ? first.evaluate : evaluateAll) as (input: WaterHeatersHourInput) => WaterHeatersHour,
    /** The recovered heat of all tanks before the first hour. */
    startRecovery: (): DhRecoveredWaterHeat => {
      const at = tanksOfCheckpoint(start());
      const all = (key: 'convective' | 'radiative') => watts(heaters.reduce((sum, { tanks }, i) => sum + tanks * at[i].recoveredForNextHour[key], 0));
      return { convective: all('convective'), radiative: all('radiative') };
    },
    firstPipeRecovery: (meanAirTemperature: Kelvin, drawOccurred: boolean): DhRecoveredWaterHeat => {
      const found = heaters.flatMap(({ prepared }) => [firstPipes(prepared, meanAirTemperature, drawOccurred), ...(prepared.loopRecovery === undefined ? [] : [prepared.loopRecovery])]);
      return { convective: watts(found.reduce((sum, item) => sum + item.convective, 0)), radiative: watts(found.reduce((sum, item) => sum + item.radiative, 0)) };
    },
    /** Hot water still owed to the taps, of all tanks. */
    drawCarryOf: (checkpoint: IndirectHpStorageCheckpoint) => {
      const at = tanksOfCheckpoint(checkpoint);
      return wattHours(heaters.reduce((sum, { tanks }, i) => sum + tanks * (at[i]?.unservedDrawCarry ?? NaN), 0));
    } });
}
