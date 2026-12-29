/**
 * AMB-110 to AMB-115. One non-ducted air unit in the living room and electric heaters in the other rooms
 * (Annexe III §8.2.3, pages 530 to 532). The shares follow from the areas, the climate zone and the power of the unit.
 */
import { ClimateZone } from '../climate/types.js';
import type { AirToAirReversibleGenerator } from '../generation/air-to-air-cooling.js';
import { calculateAirToAirHeatPumpHour, prepareAirToAirHeatPump, type AirToAirHeatPumpGenerator } from '../generation/air-to-air-heat-pump.js';
import type { DirectJouleGenerator } from '../generation/direct-joule.js';
import { requireAreaOfUnits, sharesAsWritten, type AirUnitsAndHeatersByShareEmitterInput } from './air-units-by-share.js';
import { partitionGroupEnergy } from '../../utils/energy-partition.js';
import { celsius, kelvinDifference, wattHours, type WattHours } from '../../utils/units.js';
import { NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE, NON_DUCTED_AIR_SYSTEM_MAX_SERVED_AREA_M2, requireNonDuctedAirServedAreas, resolveDhSingleAirEmitter,
  resolveDhSingleJouleEmitter, type DhSingleAirEmitterInput, type DhSingleJouleEmitter, type DhSingleJouleEmitterInput,
  type DhHeatingTemporalControl, type ElectricHeatersBesideRadiators } from './dh-heating-emission.js';

/** The rooms that an electric heater serves. Part A has none: the unit heats it alone. */
export const AIR_UNIT_HEATED_PARTS = ['partB', 'bathrooms', 'outOfReach'] as const;
export type AirUnitHeatedPart = typeof AIR_UNIT_HEATED_PARTS[number];

/** Useful areas of one storey, m². Zero says that the storey has no such room. */
export interface AirUnitRoomAreas {
  /** The room of the unit and what is open to it, up to the first door. */
  readonly partAM2: number;
  /** The other rooms that the unit may help to heat, without the bathrooms. */
  readonly partBM2: number;
  readonly bathroomsM2: number;
  /** Rooms beyond the 100 m² or the storey that the unit may reach, without the bathrooms. */
  readonly outOfReachM2: number;
}
export interface AirUnitStorey extends AirUnitRoomAreas {
  /** Storeys between the unit and these rooms: 0 on its own storey, 1 above it, -1 below it. */
  readonly storeysAboveUnit: number;
}
/** One heater, or the heaters of these rooms together, with their only generator. */
export interface AirUnitHeater extends Pick<DhSingleJouleEmitterInput, 'convectionCategory' | 'convectiveShare' | 'spatialClass' | 'ceilingBand'> {
  /** AMB-279: heaters of other kinds in some of these rooms, on the same generator. `servedAreaRatio` is their part of the floor of these rooms, not of the group. */
  readonly otherHeaters?: readonly ElectricHeatersBesideRadiators[];
  readonly temporalControl: DhHeatingTemporalControl;
  readonly generator: DirectJouleGenerator;
  readonly source: string;
}
export interface AirUnitWithHeatersEmitterInput {
  readonly kind: 'NON_DUCTED_AIR_UNIT_AND_ELECTRIC_HEATERS';
  readonly groupId: string;
  readonly climateZone: ClimateZone;
  readonly unit: Pick<DhSingleAirEmitterInput, 'spatialClass' | 'ceilingBand' | 'temporalControl'>;
  readonly storeys: readonly AirUnitStorey[];
  /** What decides whether the unit heats more than its own room (AMB-112). */
  readonly reach: {
    readonly exteriorBaseTemperatureC: number;
    readonly unitCapacityW: number;
    readonly partANeedW: number;
  };
  readonly heaters: { readonly [part in AirUnitHeatedPart]?: AirUnitHeater };
}
/** AMB-114: an indoor unit in every main room, and electric heaters in the bathrooms only. No room has both. */
export interface AirUnitsWithBathroomHeatersEmitterInput {
  readonly kind: 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS';
  readonly groupId: string;
  /** AMB-278: presence detection is that of every room of the units. Without the field there is none. */
  readonly unit: AirUnitWithHeatersEmitterInput['unit'] & Partial<Pick<DhSingleAirEmitterInput, 'presenceDetection'>>;
  /** Useful area that each indoor unit heats alone, up to the first door, m². */
  readonly servedAreasM2: readonly number[];
  readonly bathroomsM2: number;
  /** AMB-272: other rooms without a unit, whose electric heater is of another sort than that of the bathrooms. */
  readonly outOfReachM2?: number;
  readonly heaters: { readonly bathrooms: AirUnitHeater; readonly outOfReach?: AirUnitHeater };
}
export type AirUnitsAndHeatersEmitterInput = AirUnitWithHeatersEmitterInput | AirUnitsWithBathroomHeatersEmitterInput | AirUnitsAndHeatersByShareEmitterInput;
/** What the heating slot of a non-ducted air/air heat pump may emit through. */
export type DhAirGroupEmitterInput = DhSingleAirEmitterInput | AirUnitsAndHeatersEmitterInput;
/** What a reversible one may: units that serve their rooms alone (AMB-114), or share them as a study says (AMB-303). */
export type ReversibleAirEmitterInput = DhSingleAirEmitterInput | AirUnitsWithBathroomHeatersEmitterInput | AirUnitsAndHeatersByShareEmitterInput;
export const isAirUnitWithHeaters = (emitter: { readonly kind: string } | undefined): emitter is AirUnitsAndHeatersEmitterInput =>
  emitter?.kind === 'NON_DUCTED_AIR_UNIT_AND_ELECTRIC_HEATERS' || emitter?.kind === 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS' || emitter?.kind === 'NON_DUCTED_AIR_UNITS_AND_HEATERS_BY_SHARE';

/** @source ✅ Annexe III §8.2.3, page 531: the unit must cover at least 1.3 times the need of part A at the base temperature. */
const UNIT_CAPACITY_OVER_PART_A = 1.3;
/** @source ✅ Annexe III §8.2.3, page 531: at most one storey above the unit, within the same 100 m². */
const MAX_STOREYS_ABOVE = 1;

/** @source ✅ Annexe III §8.2.3, page 532: Ratt of the air unit in part B, by climate zone. The heaters of part B give the rest. */
const PART_B_SHARE_OF_UNIT: Readonly<Record<ClimateZone, number>> = {
  [ClimateZone.H1a]: 0.4, [ClimateZone.H1b]: 0.4, [ClimateZone.H1c]: 0.4,
  [ClimateZone.H2a]: 0.45, [ClimateZone.H2b]: 0.45, [ClimateZone.H2c]: 0.45,
  [ClimateZone.H2d]: 0.55, [ClimateZone.H3]: 0.55,
};

const ROOM_AREAS = ['partAM2', 'partBM2', 'bathroomsM2', 'outOfReachM2'] as const;
const areaOf = { partB: 'partBM2', bathrooms: 'bathroomsM2', outOfReach: 'outOfReachM2' } as const;
const total = (storeys: readonly AirUnitStorey[], key: typeof ROOM_AREAS[number]) => storeys.reduce((sum, storey) => sum + storey[key], 0);
const groupArea = (storeys: readonly AirUnitStorey[]) => ROOM_AREAS.reduce((sum, key) => sum + total(storeys, key), 0);

/** Whether the unit also helps to heat part B. Below 1.3 times the need of part A it heats its own room only (page 531). */
export const airUnitReachesPartB = ({ unitCapacityW, partANeedW }: { readonly unitCapacityW: number; readonly partANeedW: number }): boolean =>
  unitCapacityW >= UNIT_CAPACITY_OVER_PART_A * partANeedW;

/** A refusal with its path below the storeys: '' or `[index].field`. */
export interface AirUnitRoomIssue { readonly inputPath: string; readonly message: string }

/** What the text allows for these rooms. `areaM2` is the useful area of the group. */
export function airUnitRoomIssues(storeys: readonly AirUnitStorey[], reachesPartB: boolean, areaM2: number): AirUnitRoomIssue[] {
  const issues: AirUnitRoomIssue[] = [];
  for (const [index, storey] of storeys.entries()) for (const key of ROOM_AREAS) {
    if (!Number.isFinite(storey[key]) || storey[key] < 0) issues.push({ inputPath: `[${index}].${key}`,
      message: 'Declare a finite area in m², or 0 when this storey has no such room.' });
  }
  if (issues.length > 0) return issues;
  const own = storeys.findIndex(storey => storey.storeysAboveUnit === 0);
  if (own < 0 || !(storeys[own].partAM2 > 0)) return [{ inputPath: own < 0 ? '' : `[${own}].partAM2`,
    message: 'The unit stands in part A: declare a positive area of part A on its own storey.' }];
  const sum = groupArea(storeys);
  if (!(Math.abs(sum - areaM2) <= NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE * areaM2)) {
    return [{ inputPath: '', message: `The rooms add up to ${sum} m² and the house has ${areaM2} m². Each room belongs to exactly one part.` }];
  }
  for (const [index, storey] of storeys.entries()) {
    if (storey.storeysAboveUnit >= 0 && storey.storeysAboveUnit <= MAX_STOREYS_ABOVE) continue;
    for (const key of ['partAM2', ...(reachesPartB ? ['partBM2'] as const : [])] as const) {
      if (storey[key] > 0) issues.push({ inputPath: `[${index}].${key}`,
        message: 'An air unit heats its own storey and at most the one above it (Annexe III §8.2.3, page 531). Declare the other rooms in outOfReachM2.' });
    }
  }
  const served = total(storeys, 'partAM2') + (reachesPartB ? total(storeys, 'partBM2') : 0);
  if (served > NON_DUCTED_AIR_SYSTEM_MAX_SERVED_AREA_M2 * (1 + NON_DUCTED_AIR_SERVED_AREA_SUM_RELATIVE_TOLERANCE)) {
    issues.push({ inputPath: '', message: `The unit would heat ${served} m². By convention it heats at most ${NON_DUCTED_AIR_SYSTEM_MAX_SERVED_AREA_M2} m² ` +
      'in parts A and B together (Annexe III §8.2.3, page 531). Declare the rooms beyond them in outOfReachM2.' });
  }
  return issues;
}

/** Shares of the need of the group. They add up to one. */
export interface AirUnitShares {
  readonly reachesPartB: boolean;
  readonly unit: number;
  readonly partB: number;
  readonly bathrooms: number;
  readonly outOfReach: number;
}

/**
 * AMB-110 to AMB-113 (AMB-111 for the rooms of part B). @source ✅ Annexe III §8.2.3, page 532: Rat_ch = Σ Rat_s × Rat_t. The unit gives all the heat of part A
 * and its Ratt of part B. Bathrooms and rooms out of reach have a heater of their own, with a share of one.
 */
export function airUnitShares({ climateZone, storeys, reach }: Pick<AirUnitWithHeatersEmitterInput, 'climateZone' | 'storeys' | 'reach'>): AirUnitShares {
  if (!Object.hasOwn(PART_B_SHARE_OF_UNIT, climateZone)) throw new Error('The share of an air unit in part B requires the climate zone.');
  const { exteriorBaseTemperatureC, unitCapacityW, partANeedW } = reach;
  if (!Number.isFinite(exteriorBaseTemperatureC) || !Number.isFinite(unitCapacityW) || unitCapacityW < 0 || !Number.isFinite(partANeedW) || partANeedW <= 0) {
    throw new Error('The reach of an air unit requires its power and the positive need of part A at the exterior base temperature.');
  }
  const reachesPartB = airUnitReachesPartB(reach), area = groupArea(storeys);
  const [issue] = airUnitRoomIssues(storeys, reachesPartB, area);
  if (issue !== undefined) throw new Error(`Rooms of an air unit with heaters ${issue.inputPath}: ${issue.message}`);
  const share = (key: typeof ROOM_AREAS[number]) => total(storeys, key) / area;
  const helped = reachesPartB ? PART_B_SHARE_OF_UNIT[climateZone] : 0;
  return { reachesPartB, unit: share('partAM2') + share('partBM2') * helped, partB: share('partBM2') * (1 - helped),
    bathrooms: share('bathroomsM2'), outOfReach: share('outOfReachM2') };
}

const HEATER_KEYS = ['convectionCategory', 'spatialClass', 'ceilingBand', 'temporalControl', 'generator', 'source'];
const GENERATOR_KEYS = ['kind', 'generatorId', 'generationId', 'groupId', 'service', 'nominalPower'];
const named = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
function requireKeys(value: unknown, keys: readonly string[], label: string): void {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(`The ${label} must be one declaration.`);
  const wrong = [...Object.keys(value).filter(key => !keys.includes(key)), ...keys.filter(key => !Object.hasOwn(value, key))];
  if (wrong.length > 0) throw new Error(`The ${label} declares exactly ${keys.join(', ')}; undeclared or missing: ${wrong.join(', ')}.`);
}

/** The emission of one heater on its own, from Tables 82, 85 and 87. */
export function resolveAirUnitHeater(heater: AirUnitHeater, groupId: string): DhSingleJouleEmitter {
  const { otherHeaters, convectiveShare, ...required } = heater ?? {};
  requireKeys(heater && required, HEATER_KEYS, 'electric heater');
  const { generator, source, ...emitter } = required;
  requireKeys(generator, GENERATOR_KEYS, 'generator of the electric heater');
  if (![source, generator.generatorId, generator.generationId].every(named)) throw new Error('An electric heater requires its source and its identities.');
  if (generator.kind !== 'DIRECT_JOULE' || generator.service !== 'HEATING' || generator.groupId !== groupId ||
      !Number.isFinite(generator.nominalPower) || generator.nominalPower <= 0) {
    throw new Error('An electric heater requires its own Joule generator for heating, with a positive power, in this group.');
  }
  if (otherHeaters !== undefined && !Array.isArray(otherHeaters)) throw new Error('Other electric heaters must be a list of at least one kind.');
  const others = otherHeaters?.map((kind: ElectricHeatersBesideRadiators) => ({ ...kind, presenceDetection: 'NONE' as const }));
  return resolveDhSingleJouleEmitter({ ...emitter, ...(convectiveShare === undefined ? {} : { convectiveShare }), ...(others ? { otherHeaters: others } : {}), kind: 'CONVENTIONAL_SINGLE_JOULE', servedAreaRatio: 1, servedEnergyRatio: 1,
    presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' });
}

/** The heaters of the group, in the order of the text. */
export const airUnitHeaters = (emitter: AirUnitsAndHeatersEmitterInput): readonly (readonly [AirUnitHeatedPart, AirUnitHeater])[] =>
  AIR_UNIT_HEATED_PARTS.flatMap(part => { const heater = (emitter.heaters as AirUnitWithHeatersEmitterInput['heaters'])[part]; return heater === undefined ? [] : [[part, heater] as const]; });

/**
 * The equivalent emitter of the group and the share of each of its members.
 * @source ✅ Annexe III §8.1.3.2, Eqs. 796 to 800: the convective share and the variations in space and time are
 * weighted by Rat_eff. Each member keeps its own values.
 */
export function resolveAirUnitWithHeaters(input: AirUnitsAndHeatersEmitterInput): { readonly equivalent: DhSingleJouleEmitter; readonly shares: AirUnitShares } {
  const shares = sharesOf(input), servedAreasM2 = 'servedAreasM2' in input ? input.servedAreasM2 : [total(input.storeys, 'partAM2')];
  // The areas are checked above. Here only the emission of the unit is read.
  const unit = resolveDhSingleAirEmitter({ presenceDetection: 'NONE', ...input.unit, kind: 'SINGLE_NON_DUCTED_AIR', servedAreaRatio: 1, servedEnergyRatio: 1,
    complementaryEmitters: 'NONE', localFans: 'NONE', backLoss: 'NONE', servedAreasM2 });
  const members = [[shares.unit, unit] as const,
    ...airUnitHeaters(input).map(([part, heater]) => [shares[part], resolveAirUnitHeater(heater, input.groupId)] as const)];
  const weigh = (of: (emitter: DhSingleJouleEmitter) => number) => members.reduce((sum, [share, emitter]) => sum + share * of(emitter), 0);
  return { shares, equivalent: { convectiveFraction: weigh(emitter => emitter.convectiveFraction),
    sensorAirFraction: weigh(emitter => emitter.sensorAirFraction), spatialVariation: kelvinDifference(weigh(emitter => emitter.spatialVariation)),
    temporalVariation: kelvinDifference(weigh(emitter => emitter.temporalVariation)), presenceCorrection: kelvinDifference(weigh(emitter => emitter.presenceCorrection)), backLossFraction: 0 } };
}

/** The rooms of a group that no unit serves. */
export const areaWithoutUnits = ({ bathroomsM2, outOfReachM2 = 0 }: AirUnitsWithBathroomHeatersEmitterInput): number => bathroomsM2 + outOfReachM2;

/** The same for any emitter of a reversible machine: the units cool the rest. */
export function areaThatHeatersHaveAlone(emitter: DhAirGroupEmitterInput | { readonly kind: string } | undefined, groupAreaM2: number): number {
  if (!isAirUnitWithHeaters(emitter)) return 0;
  if (emitter.kind === 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS') return areaWithoutUnits(emitter);
  return emitter.kind === 'NON_DUCTED_AIR_UNITS_AND_HEATERS_BY_SHARE' ? groupAreaM2 - emitter.servedAreasM2.reduce((sum, area) => sum + area, 0) : 0;
}

function sharesOf(input: AirUnitsAndHeatersEmitterInput): AirUnitShares {
  if (input.kind === 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS') return sharesOfUnitsAlone(input);
  if (input.kind === 'NON_DUCTED_AIR_UNIT_AND_ELECTRIC_HEATERS') return sharesOfOneUnit(input);
  requireKeys(input, ['kind', 'groupId', 'unit', 'servedAreasM2', 'unitRooms', 'heaterRooms', 'heaters'], 'air units and electric heaters by their shares');
  requireKeys(input.unit, ['spatialClass', 'ceilingBand', 'temporalControl'], 'air unit');
  requireKeys(input.heaters, ['partB'], 'heaters beside air units');
  if (!named(input.groupId)) throw new Error('Air units with electric heaters require their group.');
  return sharesAsWritten(input);
}

function requireOwnGenerators(input: AirUnitsAndHeatersEmitterInput): void {
  const heaters = airUnitHeaters(input);
  for (const key of ['generatorId', 'generationId'] as const) {
    if (new Set(heaters.map(([, heater]) => heater.generator[key])).size !== heaters.length) throw new Error(`Each electric heater requires its own ${key}.`);
  }
}

/**
 * AMB-114. @source ✅ Annexe III §8.2.3, pages 531 and 532: a unit gives all the heat of the room where it stands, and the bathrooms
 * have a heater of their own. Each has a Rat_t of one, so its share is its area over that of the group. Without a part B
 * nothing depends on the climate zone or on the power of the units.
 */
function sharesOfUnitsAlone(input: AirUnitsWithBathroomHeatersEmitterInput): AirUnitShares {
  const { outOfReachM2: others } = input, more = others === undefined ? [] : ['outOfReachM2'];
  requireKeys(input, ['kind', 'groupId', 'unit', 'servedAreasM2', 'bathroomsM2', ...more, 'heaters'], 'air units with electric heaters in the bathrooms');
  const { presenceDetection: _detected, ...unit } = input.unit ?? {};
  requireKeys(input.unit && unit, ['spatialClass', 'ceilingBand', 'temporalControl'], 'air unit');
  requireKeys(input.heaters, ['bathrooms', ...(others === undefined ? [] : ['outOfReach'])], 'heaters beside units in every main room');
  if (!named(input.groupId)) throw new Error('Air units with electric heaters require their group.');
  if (!Number.isFinite(input.bathroomsM2) || input.bathroomsM2 <= 0) throw new Error('bathroomsM2: declare the positive area of the bathrooms, m².');
  if (others !== undefined && !(Number.isFinite(others) && others > 0)) throw new Error('outOfReachM2: declare the positive area of the other rooms without a unit, m², or leave it out.');
  const units = input.servedAreasM2.reduce((sum, area) => sum + area, 0), area = units + areaWithoutUnits(input);
  requireNonDuctedAirServedAreas(input.servedAreasM2, 'HEATING', units, 'Air units');
  requireOwnGenerators(input);
  return { reachesPartB: false, unit: units / area, partB: 0, bathrooms: input.bathroomsM2 / area, outOfReach: (others ?? 0) / area };
}

function sharesOfOneUnit(input: AirUnitWithHeatersEmitterInput): AirUnitShares {
  requireKeys(input, ['kind', 'groupId', 'climateZone', 'unit', 'storeys', 'reach', 'heaters'], 'air unit with electric heaters');
  requireKeys(input.unit, ['spatialClass', 'ceilingBand', 'temporalControl'], 'air unit');
  if (!named(input.groupId)) throw new Error('An air unit with electric heaters requires its group.');
  const shares = airUnitShares(input);
  for (const part of AIR_UNIT_HEATED_PARTS) {
    const area = total(input.storeys, areaOf[part]);
    if ((area > 0) !== (input.heaters[part] !== undefined)) {
      throw new Error(area > 0 ? `The rooms of ${part} require their electric heater.` : `An electric heater of ${part} has no room to heat.`);
    }
  }
  requireOwnGenerators(input);
  return shares;
}

/** Eq. 810: the part of the heat asked of the group that each member is asked for. */
export function shareAirUnitHeating(shares: AirUnitShares, request: WattHours): { readonly unit: WattHours } & Readonly<Record<AirUnitHeatedPart, WattHours>> {
  const part = (share: number, path: string) => partitionGroupEnergy(request, share, path);
  return { unit: part(shares.unit, 'airUnit.freshDemand'), partB: part(shares.partB, 'electricHeaters.partB.freshDemand'),
    bathrooms: part(shares.bathrooms, 'electricHeaters.bathrooms.freshDemand'), outOfReach: part(shares.outOfReach, 'electricHeaters.outOfReach.freshDemand') };
}

/**
 * AMB-112: the power of the unit at the exterior base temperature, at full load and with 20 °C indoors, the indoor
 * temperature of its rating point. It is zero where the machine does not run.
 */
export function airUnitCapacityAtBase(generator: AirToAirHeatPumpGenerator, exteriorBaseTemperatureC: number): number {
  const { generatorId, generationId, groupId } = generator;
  const hour = calculateAirToAirHeatPumpHour(prepareAirToAirHeatPump(generator), { generatorId, generationId, groupId, endHour: 1,
    requestedEnergyIncludingCarry: wattHours(0), outdoorAirC: celsius(exteriorBaseTemperatureC), meanIndoorAirC: celsius(20), heatingAuthorized: true });
  return hour.outsideLimits ? 0 : hour.fullLoadSuppliedPower * generator.identicalMachines;
}

/** AMB-114. */
export const SEVERAL_UNITS = 'One air unit is supported beside electric heaters that share rooms with it. Annexe III §8.2.3 does not say how the ' +
  'rooms of part B are divided between several. When every main room has its own unit, declare installation.rooms.floors[].unitsM2.';

export interface AirUnitGroup { readonly id: string; readonly area: number; readonly climateZone: ClimateZone }
/** AMB-114: every room is served by its own unit or is a bathroom. The unit limit of 100 m² is checked with the shares. */
function requireUnitsAlone(emitter: AirUnitsWithBathroomHeatersEmitterInput, group: AirUnitGroup): void {
  resolveAirUnitWithHeaters(emitter);
  if (emitter.groupId !== group.id) throw new Error('The air units with electric heaters must name their actual group.');
  requireNonDuctedAirServedAreas(emitter.servedAreasM2, 'HEATING', group.area - areaWithoutUnits(emitter), 'Air units, without the bathrooms:');
}
/** The declaration against the group and the machine that carry it. */
export function requireAirUnitWithHeaters(emitter: AirUnitsAndHeatersEmitterInput, generator: AirToAirHeatPumpGenerator | AirToAirReversibleGenerator,
  group: AirUnitGroup): void {
  if (emitter.kind === 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS') return requireUnitsAlone(emitter, group);
  if (emitter.kind === 'NON_DUCTED_AIR_UNITS_AND_HEATERS_BY_SHARE') {
    resolveAirUnitWithHeaters(emitter);
    if (emitter.groupId !== group.id) throw new Error('The air units with electric heaters must name their actual group.');
    return requireAreaOfUnits(emitter, group.area);
  }
  if (generator.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_HEATING') throw new Error(REVERSIBLE_UNIT);
  const { shares } = resolveAirUnitWithHeaters(emitter);
  const [issue] = airUnitRoomIssues(emitter.storeys, shares.reachesPartB, group.area);
  if (issue !== undefined) throw new Error(`storeys${issue.inputPath}: ${issue.message}`);
  if (emitter.groupId !== group.id || emitter.climateZone !== group.climateZone) throw new Error('The air unit with electric heaters must name its actual group and climate zone.');
  if (generator.identicalMachines !== 1) throw new Error(SEVERAL_UNITS);
  if (emitter.reach.unitCapacityW !== airUnitCapacityAtBase(generator, emitter.reach.exteriorBaseTemperatureC)) {
    throw new Error('reach.unitCapacityW must be the full-load power of this heat pump at the exterior base temperature.');
  }
}

/** The air emission of a group against its area: indoor units that serve every room, or units beside electric heaters. */
export function requireAirEmission(emitter: DhAirGroupEmitterInput, generator: AirToAirHeatPumpGenerator | AirToAirReversibleGenerator,
  group: AirUnitGroup, label: string): void {
  if (emitter.kind === 'SINGLE_NON_DUCTED_AIR') return requireNonDuctedAirServedAreas(emitter.servedAreasM2, 'HEATING', group.area, label);
  requireAirUnitWithHeaters(emitter, generator, group);
}
/** AMB-114. */
export const REVERSIBLE_UNIT = 'A reversible air unit beside electric heaters is supported when every main room has its own unit (installation.rooms.floors[].unitsM2). ' +
  'Main rooms with and without cooling would be two groups.';
