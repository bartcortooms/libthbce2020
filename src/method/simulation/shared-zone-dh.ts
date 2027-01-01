/**
 * The years of several thermal groups that share the air of one zone (Annexe III §§5.5.3 and 5.6, pp. 133 and 134).
 *
 * Each group has a year of its own, with its rooms, equipment and controls. Every hour it stops at the balance of air. Here that
 * balance is made for the whole zone (Eq. 167). Then the groups that give air to the Hall end their hour, then the Hall, and then
 * the groups that receive air from it. Air from another group has the temperature of this hour (AMB-230) and the water of the
 * hour before (Eq. 174), as in Bbio (AMB-078).
 */
import { createInternalAirStateFromPrevious, type HumidityAwareAirState } from '../core/ventilation/air-state.js';
import type { GroupOnUnit, GroupsOnUnit } from '../core/ventilation/office-ventilation.js';
import type { ExteriorAirInlets } from '../core/ventilation/exterior-inlet.js';
import { prepareFictitiousHallTransferFromPreviousHumidity } from '../core/ventilation/fictitious-hall.js';
import { hasAnalyticalNoExchange, hasNumericalHallResolution, solveZoneAirflow, type DhComparisonMassFlows,
  type GroupAirEndpoint, type ZoneAirflowGroup, type ZoneAirflowInput, type ZoneAirflowResult, type ZoneGroupAirflow } from '../core/ventilation/zone-airflow.js';
import { AT_REST, hourTogether, type OthersOnPlantHour, type PlantRequest } from '../core/thermal-model/zones-on-one-plant.js';
import { allTogether, type AskOfGroup, type PlantOfOfficesRequest } from './shared-plant-of-offices.js';
import type { SolarizedBufferGroupHour } from '../core/building/solarized-buffer.js';
import { celsius, cubicMetersPerHour, kelvin, kelvinToCelsius, type Celsius, type Kelvin } from '../utils/units.js';

/** What the balance of air of one hour needs from a group: its mechanical flows, its leaks and the air it had an hour before. */
export interface AirBalanceRequest { readonly zone: ZoneAirflowInput; readonly comparisonMassFlows: DhComparisonMassFlows | undefined }

/** Air that enters a group from the Hall, or the Hall from another group. */
export interface AirFromGroups { readonly id: string; readonly massFlowKgPerS: number; readonly air: HumidityAwareAirState<'internal'> }

/** The air that a group exchanges with the others of its zone in one hour. Its mass is positive when it comes in. */
export interface ExchangeWithGroups {
    /** Positive when the group receives air (Eq. 168), negative when it gives. */
    readonly massKgPerS: number;
    /** The air that comes in, when the group receives some. */
    readonly airC?: number;
    readonly humidityKgPerKg?: number;
  }
/** Several streams come into a group that is itself the Hall. They are shown as one, with their mean (Eq. 130). */
export function exchangeWithGroups(hallMassFlow: number, entering: readonly AirFromGroups[]): ExchangeWithGroups {
  const mass = entering.reduce((sum, { massFlowKgPerS }) => sum + massFlowKgPerS, 0);
  const mean = (of: (air: AirFromGroups['air']) => number) => entering.reduce((sum, { massFlowKgPerS, air }) => sum + massFlowKgPerS * of(air), 0) / mass;
  return mass === 0 ? { massKgPerS: hallMassFlow } : { massKgPerS: hallMassFlow, airC: mean(air => air.temperature), humidityKgPerKg: mean(air => air.humidityRatio) };
}

/** The answer: the flows of the group, and the air that comes in from other groups. Without it, the group is alone in its zone. */
export interface AirOfHour { readonly pressure: ZoneAirflowResult; readonly fromGroups?: readonly AirFromGroups[] }

/** At the start of an hour: a group tells what a sunlit space needs to know of it, and asks the same of the others around that space (AMB-371). */
export interface SpaceRequest { readonly besideSpace: SolarizedBufferGroupHour }
/** At the start of an hour: a group tells each ventilation unit that also serves other groups how its rooms are, and gets all groups of each (AMB-486, AMB-573). */
export interface UnitRequest { readonly onUnits: readonly { readonly name: string; readonly group: GroupOnUnit }[] }
/** At the very start of an hour: a group on a generation that heats others too waits until all of them have ended the hour before, because that settles their season (AMB-206). It tells the temperature of its air. */
export interface SeasonRequest { readonly season: { readonly airK: Kelvin } }
type GroupsByUnit = ReadonlyMap<string, GroupsOnUnit>;
type Request = SeasonRequest | SpaceRequest | UnitRequest | AirBalanceRequest | PlantRequest | PlantOfOfficesRequest;
type Answer = undefined | readonly SolarizedBufferGroupHour[] | GroupsByUnit | AirOfHour | OthersOnPlantHour | AskOfGroup;

/** The year of one group. It asks for the balance of air of every hour, and with a common plant or sunlit space also for what the others do, and goes on with the answers. */
export type GroupYear<R> = Generator<Request, R, Answer>;
type Step<R> = IteratorResult<Request, R>;

/** The groups around the sunlit spaces of a study in this hour: its own, and those of other studies if a space touches them. */
export function* groupsAroundSpaces(own: SolarizedBufferGroupHour, others: boolean): Generator<SpaceRequest, readonly SolarizedBufferGroupHour[], unknown> {
  return others ? [own, ...(yield { besideSpace: own }) as readonly SolarizedBufferGroupHour[]] : [own];
}

/** All groups of each shared ventilation unit in this hour. All units are asked at once, so that no group waits for one that waits for it. */
export function* groupsOfUnits(onUnits: UnitRequest['onUnits']): Generator<UnitRequest, GroupsByUnit | undefined, unknown> {
  return onUnits.length === 0 ? undefined : (yield { onUnits }) as GroupsByUnit;
}

/** Asks for the balance of air. The answer to such a request is always that balance. */
export function* airOfHour(request: AirBalanceRequest): Generator<AirBalanceRequest, AirOfHour, unknown> {
  return (yield request) as AirOfHour;
}
function requireAir<R>(step: Step<R>): AirBalanceRequest {
  if (step.done === true) throw new Error('The years of the groups of a zone need the same number of hours.');
  if (!('zone' in step.value)) throw new Error('A year with a common plant, tank, ventilation unit or sunlit space runs beside those of the others.');
  return step.value;
}

/** A group that is alone in its zone settles the balance itself. */
export const balanceAlone = ({ zone, comparisonMassFlows }: AirBalanceRequest): AirOfHour => ({ pressure: solveZoneAirflow(zone, comparisonMassFlows) });

/** The whole year of a group that is alone in its zone. */
export function yearAlone<R>(year: GroupYear<R>): R {
  let step = year.next();
  while (step.done !== true) step = year.next('season' in step.value ? undefined : balanceAlone(requireAir(step)));
  return step.value;
}

/** Its first hour alone, with all that is checked before it. The rest of the year is not calculated. `beside`: the groups of other studies around its sunlit spaces, which all begin as this one does. */
export function firstHourAlone(year: GroupYear<unknown>, beside: readonly string[] = []): void {
  let step = year.next();
  while (step.done !== true && ('season' in step.value || 'besideSpace' in step.value)) {
    const { value } = step;
    step = year.next('besideSpace' in value ? beside.map(groupId => ({ ...value.besideSpace, groupId })) : undefined);
  }
  if (step.done !== true) year.next(balanceAlone(requireAir(step)));
  year.return(undefined);
}

export interface GroupInZone<R> {
  readonly groupId: string;
  /** The number of homes. The year is that of their mean home, and the balance of air takes them all. */
  readonly homes: number;
  /** The number of its building, where a plant serves several (AMB-256). */
  readonly building?: number;
  readonly year: GroupYear<R>;
  /** The temperature of its air at the end of the year. */
  readonly endAir: (result: R) => Kelvin;
  /** Runs a step of the year where its messages are collected. */
  readonly within: <T>(body: () => T) => T;
}

/** The flows of all homes of a group, from those of its mean home. */
function wholeGroup({ geometry, previous, mechanical }: ZoneAirflowGroup, homes: number): ZoneAirflowGroup {
  const { roof, ...facades } = geometry.coefficients;
  const extractFlow = cubicMetersPerHour(mechanical.extractFlow * homes);
  return { previous,
    geometry: { ...geometry, coefficients: {
      facadeWindwardLow: facades.facadeWindwardLow * homes, facadeWindwardHigh: facades.facadeWindwardHigh * homes,
      facadeLeewardLow: facades.facadeLeewardLow * homes, facadeLeewardHigh: facades.facadeLeewardHigh * homes,
      roof: roof === undefined ? undefined : roof * homes } },
    mechanical: mechanical.kind === 'explicit'
      ? { ...mechanical, supplyFlow: cubicMetersPerHour(mechanical.supplyFlow * homes), extractFlow } : { ...mechanical, extractFlow } };
}

/** The air inlets of the zone. A group without them says so. Inlets that follow the pressure need one pair of pressures (Eq. 149). */
function inletsOfZone(requests: readonly ZoneAirflowInput[], homes: readonly number[]): ZoneAirflowInput['airInlets'] {
  const own = requests.map(({ airInlets }) => airInlets as 'none' | ExteriorAirInlets);
  const first = own.find(inlets => inlets !== 'none');
  if (first === undefined) return 'none';
  const module = (value: number, i: number) => cubicMetersPerHour(value * homes[i]!);
  const groups = own.map((inlets, i) => {
    const groupId = requests[i]!.groups[0]!.geometry.groupId;
    if (inlets === 'none') return { groupId, kind: 'none' as const };
    if (inlets.kind !== first.kind || inlets.usage !== first.usage || inlets.zoneHeight !== first.zoneHeight ||
        (inlets.kind === 'pressure-regulating-exterior' && first.kind === 'pressure-regulating-exterior' &&
          (inlets.lowerThresholdPa !== first.lowerThresholdPa || inlets.upperThresholdPa !== first.upperThresholdPa))) {
      throw new Error('The groups of a zone need air inlets of one kind, which open at the same pressures.');
    }
    const { reverseFlowFactor } = inlets;
    return inlets.kind === 'fixed-exterior' ? { groupId, kind: inlets.kind, module: module(inlets.module, i), reverseFlowFactor }
      : { groupId, kind: inlets.kind, module: module(inlets.module, i), highPressureModule: module(inlets.highPressureModule, i), reverseFlowFactor };
  });
  const { usage, zoneHeight } = first;
  return (first.kind === 'fixed-exterior' ? { kind: 'group-fixed-exterior', usage, zoneHeight, groups }
    : { kind: 'group-pressure-regulating-exterior', usage, zoneHeight, lowerThresholdPa: first.lowerThresholdPa,
      upperThresholdPa: first.upperThresholdPa, groups }) as ZoneAirflowInput['airInlets'];
}

/** The balance of the zone, from the requests of its groups for the same hour. */
export function balanceOfZone(requests: readonly AirBalanceRequest[], homes: readonly number[], hallGroupId?: string): ZoneAirflowResult {
  const zones = requests.map(({ zone }) => zone), [first] = zones as [ZoneAirflowInput];
  if (zones.some(zone => zone.zoneId !== first.zoneId || zone.hour !== first.hour || zone.windSpeed !== first.windSpeed ||
      zone.siteAltitude !== first.siteAltitude || zone.floorAboveGround !== first.floorAboveGround ||
      zone.externalAir.temperature !== first.externalAir.temperature || zone.externalAir.humidityRatio !== first.externalAir.humidityRatio)) {
    throw new Error('The groups of a zone need the same hour, weather, altitude and floor height.');
  }
  if (requests.some(({ comparisonMassFlows }) => comparisonMassFlows !== undefined)) throw new Error('Compared air masses are for one group alone in its zone.');
  return solveZoneAirflow({ ...first, airInlets: inletsOfZone(zones, homes), groups: zones.map((zone, i) => wholeGroup(zone.groups[0]!, homes[i]!)),
    ...(hallGroupId === undefined ? { hall: 'fictitious' as const } : { hall: 'real' as const, hallGroupId }) });
}

/** The flows of the mean home of one group, out of those of the zone. */
function flowsOfMeanHome(flow: ZoneAirflowResult, index: number, homes: number): ZoneAirflowResult {
  const group = flow.groups[index]!, { volumeFlowTotals: total } = group;
  if (homes === 1) return { ...flow, groups: [group] };
  const mean: ZoneGroupAirflow = { groupId: group.groupId,
    components: group.components.map(part => ({ ...part, coefficient: part.coefficient / homes, volumeFlow: part.volumeFlow / homes, massFlow: part.massFlow / homes })),
    passiveInlets: group.passiveInlets.map(({ fixedPressureLaw: _fixed, pressureRegulatingLaw: _regulating, ...part }) =>
      ({ ...part, volumeFlow: part.volumeFlow / homes, massFlow: part.massFlow / homes })),
    volumeFlowTotals: { leakageEnteringM3PerH: total.leakageEnteringM3PerH / homes, leakageLeavingM3PerH: total.leakageLeavingM3PerH / homes,
      inletEnteringM3PerH: total.inletEnteringM3PerH / homes, inletLeavingM3PerH: total.inletLeavingM3PerH / homes },
    supplyMassFlow: group.supplyMassFlow / homes, extractMassFlow: group.extractMassFlow / homes, hallMassFlow: group.hallMassFlow / homes };
  return { ...flow, groups: [mean] };
}

/** Lets one group end its hour, and gives the temperature of its air at the end of it. */
type EndHour = (index: number, fromGroups: readonly AirFromGroups[]) => Celsius;

/** A Hall that nobody declared has no walls and no volume: it only mixes the air of the groups that give (Eq. 130). */
function throughFictitiousHall(flow: ZoneAirflowResult, previous: readonly GroupAirEndpoint[], homes: readonly number[], endHour: EndHour): void {
  // Flows too small for the arithmetic to tell who gives and who receives carry nothing, as in Bbio.
  const still = hasNumericalHallResolution(flow) || hasAnalyticalNoExchange(flow);
  const exchange = flow.groups.map(({ hallMassFlow }) => still ? 0 : hallMassFlow);
  const donors = exchange.flatMap((mass, i) => mass < 0 ? [{ groupId: flow.groups[i]!.groupId, endHour: flow.hour, temperature: endHour(i, []) }] : []);
  exchange.forEach((mass, i) => { if (mass === 0) endHour(i, []); });
  if (still) return;
  const mixed = prepareFictitiousHallTransferFromPreviousHumidity(flow, previous, donors);
  if (mixed.kind !== 'exchange') return;
  for (const { groupId, stream: { massFlow } } of mixed.receivers) {
    const i = flow.groups.findIndex(group => group.groupId === groupId);
    endHour(i, [{ id: 'hall', massFlowKgPerS: massFlow / homes[i]!, air: mixed.air }]);
  }
}

/** A group that is itself the Hall ends its hour after those that give it air and before those that receive its air (p. 134). */
function throughRealHall(flow: ZoneAirflowResult, previous: readonly GroupAirEndpoint[], homes: readonly number[], endHour: EndHour): void {
  const hall = flow.groups.findIndex(({ groupId }) => groupId === flow.hallGroupId), given: AirFromGroups[] = [];
  flow.groups.forEach(({ groupId, hallMassFlow }, i) => {
    if (i === hall || hallMassFlow > 0) return;
    const temperature = endHour(i, []);
    if (hallMassFlow < 0) given.push({ id: `from-${groupId}`, massFlowKgPerS: -hallMassFlow / homes[hall]!, air: createInternalAirStateFromPrevious(temperature, previous[i]!.air) });
  });
  const air = createInternalAirStateFromPrevious(endHour(hall, given), previous[hall]!.air);
  flow.groups.forEach(({ hallMassFlow }, i) => { if (i !== hall && hallMassFlow > 0) endHour(i, [{ id: 'hall', massFlowKgPerS: hallMassFlow / homes[i]!, air }]); });
}

/** Goes on with a year. Its messages are collected where `within` says. */
const goOn = <R>({ within, year }: GroupInZone<R>, answer: Answer): Step<R> => within(() => year.next(answer));

/** All groups have ended the hour before, so those that share a season know that of the others. */
function startTogether<R>(members: readonly GroupInZone<R>[], steps: Step<R>[]): void {
  steps.forEach(({ done, value }, i) => { if (done !== true && 'season' in value) steps[i] = goOn(members[i]!, undefined); });
}

/** The groups beside a sunlit space tell each other how their rooms were an hour before (Eqs. 98 and 108). Those that touch none already wait for their air. */
function tellAroundSpaces<R>(members: readonly GroupInZone<R>[], steps: Step<R>[]): void {
  const told = steps.map(({ done, value }) => done !== true && 'besideSpace' in value ? value.besideSpace : undefined);
  members.forEach((member, i) => {
    if (told[i] !== undefined) steps[i] = goOn(member, told.filter((group, k) => group !== undefined && k !== i && members[k]!.building === member.building) as SolarizedBufferGroupHour[]);
  });
}

/** The groups of each ventilation unit tell each other how their rooms were an hour before. */
function tellOnUnits<R>(members: readonly GroupInZone<R>[], steps: Step<R>[]): void {
  const told = steps.flatMap(({ done, value }, i) => done !== true && 'onUnits' in value ? value.onUnits.map(one => ({ i, ...one })) : []);
  for (const i of new Set(told.map(one => one.i))) {
    steps[i] = goOn(members[i]!, new Map(told.filter(one => one.i === i).map(({ name }): [string, GroupsOnUnit] => {
      const together = told.filter(other => other.name === name && members[other.i]!.building === members[i]!.building);
      return [name, { groups: together.map(({ group }) => group), own: together.findIndex(other => other.i === i) }];
    })));
  }
}

/** The groups of offices on common tanks and then those on common heaters get what all of them ask for in this hour (AMB-492). */
function tellOnPlantOfOffices<R>(members: readonly GroupInZone<R>[], steps: Step<R>[]): void {
  for (const of of ['TANKS', 'HEATERS'] as const) {
    const told = steps.flatMap(({ done, value }, i) => done !== true && 'together' in value && value.together.of === of ? [{ i, ...value.together }] : []);
    for (const { i, name } of told) {
      steps[i] = goOn(members[i]!, allTogether(told.filter(other => other.name === name && members[other.i]!.building === members[i]!.building).map(({ own }) => own)));
    }
  }
}

/** The groups or zones on one plant tell each other what they ask of it, until each goes on to its next hour (AMB-220, AMB-233). `on` are those on that plant. */
function tellOthers<R>(members: readonly GroupInZone<R>[], steps: Step<R>[], on: readonly number[]): void {
  for (;;) {
    const asked = on.flatMap(i => { const { done, value } = steps[i]!; return done !== true && 'asked' in value ? [{ i, hour: value.asked }] : []; });
    if (asked.length === 0) return;
    if (asked.length < on.length) throw new Error('All years on a common plant ask it for heat in the same hour.');
    const others = (i: number, counts: (k: number) => boolean) => hourTogether(asked.filter(({ i: k }) => k !== i && counts(k)).map(({ hour }) => hour));
    for (const i of on) {
      const member = members[i]!;
      steps[i] = goOn(member, { all: others(i, () => true), inBuilding: member.building === undefined ? AT_REST : others(i, k => members[k]!.building === member.building) });
    }
  }
}

/** The places of the groups of one zone among all, and which of them is its Hall. */
export interface ZoneOfPlaces { readonly places: readonly number[]; readonly hallGroupId?: string }

/** One hour of the air of a zone. Each of its groups ends its hour in the order of the text. A group that is alone settles its own balance. */
function airOfZone<R>(members: readonly GroupInZone<R>[], steps: Step<R>[], { places, hallGroupId }: ZoneOfPlaces): void {
  const groups = places.map(i => members[i]!), requests = places.map(i => requireAir(steps[i]!));
  if (groups.length === 1) {
    steps[places[0]!] = goOn(groups[0]!, balanceAlone(requests[0]!));
    return;
  }
  const homes = groups.map(group => group.homes), flow = balanceOfZone(requests, homes, hallGroupId), previous = requests.map(({ zone }) => zone.groups[0]!.previous);
  const endHour: EndHour = (i, fromGroups) => {
    const step = goOn(groups[i]!, { pressure: flowsOfMeanHome(flow, i, homes[i]!), fromGroups });
    steps[places[i]!] = step;
    if (step.done === true) return kelvinToCelsius(groups[i]!.endAir(step.value));
    if ('season' in step.value) return kelvinToCelsius(step.value.season.airK);
    if ('besideSpace' in step.value) return celsius(step.value.besideSpace.previousAirTemperatureC);
    if ('onUnits' in step.value) return step.value.onUnits[0]!.group.now.previousAir.temperature;
    if ('together' in step.value) return kelvinToCelsius(step.value.together.airK);
    return 'asked' in step.value ? kelvinToCelsius(kelvin(step.value.airK)) : step.value.zone.groups[0]!.previous.air.temperature;
  };
  if (hallGroupId === undefined) throughFictitiousHall(flow, previous, homes, endHour);
  else throughRealHall(flow, previous, homes, endHour);
}

function hourOfAll<R>(members: readonly GroupInZone<R>[], steps: Step<R>[], zones: readonly ZoneOfPlaces[], circles: readonly (readonly number[])[]): void {
  startTogether(members, steps);
  tellAroundSpaces(members, steps);
  tellOnUnits(members, steps);
  for (const zone of zones) airOfZone(members, steps, zone);
  tellOnPlantOfOffices(members, steps);
  for (const circle of circles) tellOthers(members, steps, circle);
}

/**
 * Runs the years of all groups of a building, hour by hour. Air passes between the groups of one zone and not between zones. `circles` are the groups that ask one
 * plant for heat, and a sunlit space joins any of them (AMB-430). The first hour starts from each group alone, because the text gives no start.
 */
export function runZonesOfGroups<R>(members: readonly GroupInZone<R>[], zones: readonly ZoneOfPlaces[], circles: readonly (readonly number[])[]): R[] {
  const steps = members.map(({ within, year }) => within(() => year.next()));
  while (steps.some(step => step.done !== true)) hourOfAll(members, steps, zones, circles);
  return steps.map(step => step.value as R);
}

const placesOf = (members: readonly unknown[]) => members.map((_, i) => i);
/** Runs the years of zones that share a plant (AMB-220) or a sunlit space (AMB-371), hour by hour. No air passes between them. */
export const runZonesTogether = <R>(zones: readonly GroupInZone<R>[]): R[] => runZonesOfGroups(zones, placesOf(zones).map(i => ({ places: [i] })), [placesOf(zones)]);
/** Runs the years of all groups of one zone. */
export const runGroupsOfZone = <R>(groups: readonly GroupInZone<R>[], hallGroupId?: string): R[] =>
  runZonesOfGroups(groups, [{ places: placesOf(groups), ...(hallGroupId === undefined ? {} : { hallGroupId }) }], [placesOf(groups)]);
/** The first hour of all groups of one zone, with all that is checked before it. The rest of the year is not calculated. */
export function firstHourOfZone<R>(groups: readonly GroupInZone<R>[], hallGroupId?: string): void {
  const steps = groups.map(({ within, year }) => within(() => year.next()));
  if (steps.some(step => step.done !== true)) hourOfAll(groups, steps, [{ places: placesOf(groups), ...(hallGroupId === undefined ? {} : { hallGroupId }) }], [placesOf(groups)]);
  for (const { year } of groups) year.return(undefined as R);
}
