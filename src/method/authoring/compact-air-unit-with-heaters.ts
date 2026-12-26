/**
 * AMB-110 to AMB-115. One air unit in the living room and electric heaters in the other rooms of a compact house, or a unit in
 * every main room and heaters in the bathrooms (Annexe III §8.2.3, pages 530 to 532). The declaration gives areas and products. The library derives the shares.
 */
import type { AirToAirHeatPumpGenerator } from '../core/generation/air-to-air-heat-pump.js';
import { ClimateZone } from '../core/climate/types.js';
import { resolveSiteExteriorBaseTemperature, type ExteriorBaseTemperatureSite,
  type SiteExteriorBaseTemperatureDeclaration } from '../core/climate/site-base-temperature.js';
import { AIR_UNIT_HEATED_PARTS, airUnitCapacityAtBase, airUnitReachesPartB, airUnitRoomIssues, resolveAirUnitHeater, resolveAirUnitWithHeaters,
  REVERSIBLE_UNIT, SEVERAL_UNITS, type AirUnitHeatedPart, type AirUnitHeater, type AirUnitRoomAreas, type AirUnitWithHeatersEmitterInput, type AirUnitsWithBathroomHeatersEmitterInput,
  type DhAirGroupEmitterInput } from '../core/thermal-model/air-unit-with-heaters.js';
import { assessNonDuctedAirServedAreaEntries, type DhSingleJouleEmitterInput, type DhHeatingTemporalControl } from '../core/thermal-model/dh-heating-emission.js';
import { watts } from '../utils/units.js';
import { authorCompactAirToAir, validateCompactAirToAir, type CompactAirToAirAuthored, type CompactAirToAirEmitter,
  type CompactAirToAirHeatPump, type CompactAirToAirOwner } from './compact-air-to-air.js';
import type { CompactAirToAirFloor } from './compact-air-to-air-placement.js';

/** The rooms of the house by what heats them. Each room belongs to one part. */
export interface CompactAirUnitRooms {
  /** The storey of the unit. A house of one storey has only GROUND. */
  unitLevel: CompactAirToAirFloor;
  /** One entry for each storey, with useful areas that add up to that of the house. Write 0 where a storey has no such room. */
  floors: Array<{ level: CompactAirToAirFloor } & { -readonly [key in keyof AirUnitRoomAreas]: number }>;
  /** Heat that part A needs at the exterior base temperature of the site, W, from the heat loss calculation of the house. */
  partANeedAtBaseW: number;
  source: string;
}
/** AMB-114: every main room has its own indoor unit, and only the bathrooms have electric heaters. */
export interface CompactRoomsWithOwnUnits {
  /** One entry for each storey. `unitsM2` has the useful area that each indoor unit heats alone, up to the first door. */
  floors: Array<{ level: CompactAirToAirFloor; unitsM2: number[]; bathroomsM2: number }>;
  source: string;
  unitLevel?: never;
  partANeedAtBaseW?: never;
}
export interface CompactRoomHeater extends Pick<DhSingleJouleEmitterInput, 'convectionCategory' | 'spatialClass' | 'ceilingBand'> {
  temporalControl: DhHeatingTemporalControl;
  /** Installed power in these rooms together. */
  nominalPowerW: number;
  source: string;
  basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
}
/** The heaters of each part that has rooms. Rooms that a unit heats alone have none. */
export type CompactRoomHeaters = { [part in AirUnitHeatedPart]?: CompactRoomHeater };
/** The indoor unit of the living room, or the equal units of the main rooms. The rooms are in `installation.rooms`. */
export interface CompactLivingRoomUnit extends Omit<CompactAirToAirEmitter, 'servedAreasM2' | 'twoStoreyPlacement'> {
  servedAreasM2?: never;
  twoStoreyPlacement?: never;
}

interface Installation {
  readonly heatPump: CompactAirToAirHeatPump;
  readonly emitter: CompactLivingRoomUnit;
  readonly rooms: CompactAirUnitRooms | CompactRoomsWithOwnUnits;
  readonly electricHeaters: CompactRoomHeaters;
  readonly heatingProgramming: { readonly exteriorBaseTemperature: SiteExteriorBaseTemperatureDeclaration };
}
type Reasons = Array<{ inputPath: string; message: string }>;
type Need = (condition: boolean, inputPath: string, message: string) => void;

const ROOMS = 'installation.rooms', HEATERS = 'installation.electricHeaters';
const AREAS = { partB: 'partBM2', bathrooms: 'bathroomsM2', outOfReach: 'outOfReachM2' } as const;
const FLOOR_KEYS = ['level', 'partAM2', 'partBM2', 'bathroomsM2', 'outOfReachM2'], OWN_UNIT_KEYS = ['level', 'unitsM2', 'bathroomsM2'];
const HEATER_KEYS = ['convectionCategory', 'spatialClass', 'ceilingBand', 'temporalControl', 'nominalPowerW', 'source', 'basis'];
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const named = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
const levels: readonly unknown[] = ['GROUND', 'UPPER'];

/** Whether an air/air installation declares rooms with electric heaters. */
export const hasRoomHeaters = (installation: unknown): boolean => isRecord(installation) && (installation.rooms !== undefined || installation.electricHeaters !== undefined);

/** Whether each storey names its units, so that no room has a unit and a heater. */
export const roomsHaveOwnUnits = (rooms: unknown): rooms is CompactRoomsWithOwnUnits =>
  isRecord(rooms) && Array.isArray(rooms.floors) && rooms.floors.some(floor => isRecord(floor) && floor.unitsM2 !== undefined);

function closed(value: Record<string, unknown>, keys: readonly string[], path: string, reasons: Reasons): void {
  for (const key of Object.keys(value)) if (!keys.includes(key)) reasons.push({ inputPath: `${path}.${key}`, message: `Unknown field. Declare ${keys.join(', ')}.` });
}

function validateRooms(rooms: unknown, geometry: unknown, need: Need, reasons: Reasons): void {
  need(isRecord(rooms), ROOMS, 'Declare the storey of the unit, the areas of the rooms by part and the need of part A.');
  if (!isRecord(rooms)) return;
  const own = roomsHaveOwnUnits(rooms), storeys = isRecord(geometry) && geometry.storeys === 2 ? 2 : 1;
  closed(rooms, own ? ['floors', 'source'] : ['unitLevel', 'floors', 'partANeedAtBaseW', 'source'], ROOMS, reasons);
  need(named(rooms.source), `${ROOMS}.source`, 'Attribute the areas and the need of part A.');
  if (!own) {
    need(positive(rooms.partANeedAtBaseW), `${ROOMS}.partANeedAtBaseW`, 'Declare the positive heat need of part A at the exterior base temperature, W.');
    need(rooms.unitLevel === 'GROUND' || (storeys === 2 && rooms.unitLevel === 'UPPER'), `${ROOMS}.unitLevel`,
      storeys === 2 ? 'Declare GROUND or UPPER.' : 'A house of one storey has its unit on GROUND.');
  }
  need(Array.isArray(rooms.floors) && rooms.floors.length === storeys, `${ROOMS}.floors`, `Declare one entry for each storey of the house: ${storeys}.`);
  if (!Array.isArray(rooms.floors)) return;
  const seen = new Set<unknown>();
  for (const [index, floor] of (rooms.floors as unknown[]).entries()) {
    const path = `${ROOMS}.floors[${index}]`;
    need(isRecord(floor), path, 'Declare the storey and its areas.');
    if (!isRecord(floor)) continue;
    closed(floor, own ? OWN_UNIT_KEYS : FLOOR_KEYS, path, reasons);
    need(levels.slice(0, storeys).includes(floor.level) && !seen.has(floor.level), `${path}.level`, 'Name each storey of the house once.');
    seen.add(floor.level);
    const areas = own ? ownUnitAreas(floor) : FLOOR_KEYS.slice(1).map(key => ({ key, value: floor[key] }));
    const wrong = areas.filter(({ value }) => typeof value !== 'number' || !Number.isFinite(value) || value < 0);
    for (const { key } of wrong) reasons.push({ inputPath: `${path}.${key}`, message: 'Declare a finite area in m², or 0 when this storey has no such room.' });
    if (wrong.length === 0 && isRecord(geometry)) requireFloorArea(areas.reduce((sum, { value }) => sum + (value as number), 0), floor.level, geometry, path, need);
  }
}

/** The areas of a storey whose rooms have their own units. An area of zero is refused for a unit and means no bathroom. */
const ownUnitAreas = (floor: Record<string, unknown>): Array<{ key: string; value: unknown }> => [{ key: 'bathroomsM2', value: floor.bathroomsM2 },
  ...(Array.isArray(floor.unitsM2) ? floor.unitsM2.map((value: unknown, index) => ({ key: `unitsM2[${index}]`, value: value === 0 ? undefined : value })) : [{ key: 'unitsM2', value: undefined }])];

/** A storey holds no more than its footprint. A heated gable declares the useful area of each storey. */
function requireFloorArea(areaM2: number, level: unknown, geometry: Record<string, unknown>, path: string, need: Need): void {
  if (positive(geometry.widthM) && positive(geometry.depthM)) {
    const footprint = geometry.widthM * geometry.depthM;
    need(areaM2 <= footprint * (1 + 1e-9), path, `The rooms of this storey add up to ${areaM2} m² and its footprint is ${footprint} m².`);
  }
  const declared = geometry.kind === 'OCCUPIED_GABLE' ? geometry[level === 'UPPER' ? 'upper' : 'ground'] : undefined;
  if (isRecord(declared) && positive(declared.shabM2)) need(sameArea(areaM2, declared.shabM2), path, unequal(areaM2, declared.shabM2));
}
const sameArea = (left: number, right: number) => Math.abs(left - right) <= 1e-9 * right;
const unequal = (rooms: number, storey: number) => `The rooms of this storey add up to ${rooms} m² and the storey has ${storey} m².`;

function validateHeaters(heaters: unknown, need: Need, reasons: Reasons): void {
  need(isRecord(heaters), HEATERS, 'Declare the electric heaters of partB, bathrooms and outOfReach, for each part that has rooms.');
  if (!isRecord(heaters)) return;
  closed(heaters, AIR_UNIT_HEATED_PARTS, HEATERS, reasons);
  for (const part of AIR_UNIT_HEATED_PARTS) {
    const heater = heaters[part], path = `${HEATERS}.${part}`;
    if (heater === undefined) continue;
    need(isRecord(heater), path, 'Declare the electric heater of these rooms.');
    if (!isRecord(heater)) continue;
    closed(heater, HEATER_KEYS, path, reasons);
    need(named(heater.source), `${path}.source`, 'Attribute the electric heater.');
    need(heater.basis === 'ACTUAL_DECLARATION' || heater.basis === 'REFERENCE_EQUIPMENT', `${path}.basis`, 'Declare whether the heater is actual or reference equipment.');
    need(positive(heater.nominalPowerW), `${path}.nominalPowerW`, 'Declare the positive installed power, W.');
    need(heater.convectionCategory !== 'FLOOR_OR_LOW_TEMPERATURE_RADIANT' && heater.spatialClass !== 'A', path,
      'A heated floor beside an air unit is not supported: the ordinary slab of this house carries no emitter.');
    if (!positive(heater.nominalPowerW) || !named(heater.source)) continue;
    try { resolveAirUnitHeater(nativeHeater(heater as unknown as CompactRoomHeater, part, 'compact', 'compact'), 'compact'); }
    catch (error) { reasons.push({ inputPath: path, message: error instanceof Error ? error.message : String(error) }); }
  }
}

/** The shape of the declaration. The limits of the text need the power of the unit: `authorAirUnitWithHeaters` checks them. */
export function validateAirUnitWithHeaters(installation: Record<string, unknown>, geometry: unknown, need: Need, reasons: Reasons): void {
  const { heatPump, emitter, rooms, electricHeaters } = installation;
  if (isRecord(emitter)) for (const key of ['servedAreasM2', 'twoStoreyPlacement'] as const) {
    need(emitter[key] === undefined, `installation.emitter.${key}`, `The rooms are declared once, in ${ROOMS}.`);
  }
  // The same product and emission checks as for a unit that serves every room. Its served area follows from the rooms.
  validateCompactAirToAir(heatPump, isRecord(emitter) ? { ...emitter, servedAreasM2: [1], twoStoreyPlacement: undefined } : emitter, need, reasons);
  if (isRecord(heatPump)) {
    const own = roomsHaveOwnUnits(rooms);
    need(own || heatPump.cooling === undefined, 'installation.heatPump.cooling', REVERSIBLE_UNIT);
    need(own || !positive(heatPump.identicalMachines) || heatPump.identicalMachines === 1, 'installation.heatPump.identicalMachines', SEVERAL_UNITS);
  }
  validateRooms(rooms, geometry, need, reasons);
  validateHeaters(electricHeaters, need, reasons);
}

const partNames = { partB: 'part-b', bathrooms: 'bathrooms', outOfReach: 'out-of-reach' } as const;
function nativeHeater({ nominalPowerW, basis: _basis, ...heater }: CompactRoomHeater, part: AirUnitHeatedPart, buildingId: string, groupId: string): AirUnitHeater {
  void _basis;
  const id = `${buildingId}-electric-heater-${partNames[part]}`;
  return { ...heater, generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId, generatorId: `${id}-joule`, generationId: `${id}-generation`,
    nominalPower: watts(nominalPowerW) } };
}

/** AMB-114: units that heat their rooms alone, and the heater of the bathrooms. */
function authorRoomsWithOwnUnits({ heatPump, emitter, electricHeaters }: Installation, rooms: CompactRoomsWithOwnUnits, owner: CompactAirToAirOwner,
  house: { readonly id: string; readonly areaM2: number }): { authored: CompactAirUnitAuthored } | { reasons: Reasons } {
  const servedAreasM2 = rooms.floors.flatMap(floor => floor.unitsM2), bathroomsM2 = rooms.floors.reduce((sum, floor) => sum + floor.bathroomsM2, 0);
  const reasons: Reasons = [];
  const need: Need = (condition, inputPath, message) => { if (!condition) reasons.push({ inputPath, message }); };
  const all = servedAreasM2.reduce((sum, area) => sum + area, bathroomsM2);
  need(sameArea(all, house.areaM2), `${ROOMS}.floors`, `The rooms add up to ${all} m² and the house has ${house.areaM2} m². Each room has its own unit or is a bathroom.`);
  need(bathroomsM2 > 0, `${ROOMS}.floors`, 'Declare the area of the bathrooms. When the units serve them too, declare installation.emitter.servedAreasM2 without rooms.');
  for (const [index, { unitsM2 }] of rooms.floors.entries()) for (const { inputPath, message } of unitsM2.length === 0 ? [] : assessNonDuctedAirServedAreaEntries(unitsM2, 'HEATING')) {
    reasons.push({ inputPath: `${ROOMS}.floors[${index}].unitsM2${inputPath}`, message });
  }
  for (const part of AIR_UNIT_HEATED_PARTS) need((part === 'bathrooms') === (electricHeaters[part] !== undefined), `${HEATERS}.${part}`,
    part === 'bathrooms' ? 'The bathrooms need an electric heater.' : 'Only the bathrooms have a heater when each main room has its own unit. Several units that share rooms with a heater are not supported (AMB-114).');
  if (reasons.length > 0) return { reasons };
  const outcome = authorCompactAirToAir(heatPump, { ...emitter, servedAreasM2 } as CompactAirToAirEmitter, owner);
  if ('reasons' in outcome) return outcome;
  const { authored } = outcome, { spatialClass, ceilingBand, temporalControl } = authored.emitter;
  const combined: AirUnitsWithBathroomHeatersEmitterInput = { kind: 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS', groupId: owner.groupId,
    unit: { spatialClass, ceilingBand, temporalControl }, servedAreasM2, bathroomsM2,
    heaters: { bathrooms: nativeHeater(electricHeaters.bathrooms!, 'bathrooms', house.id, owner.groupId) } };
  return { authored: { ...authored, emitter: combined, conventions: besideHeaters(authored.conventions) } };
}

/** The units no longer serve the whole group, and their control stands one level deeper. */
const besideHeaters = (conventions: CompactAirToAirAuthored['conventions']): CompactAirToAirAuthored['conventions'] =>
  conventions.filter(({ outputPaths }) => !outputPaths.includes('thc.emitter.servedAreaRatio'))
    .map(convention => ({ ...convention, outputPaths: convention.outputPaths.map(path => path.replace(/^(thc|dh)\.emitter\.temporalControl/, '$1.emitter.unit.temporalControl')) }));

export type CompactAirUnitAuthored = Omit<CompactAirToAirAuthored, 'emitter'> & { emitter: DhAirGroupEmitterInput };

/** Build the unit and its heaters. With no room outside part A the result is the house whose unit serves every room. */
export function authorAirUnitWithHeaters(installation: Installation, owner: CompactAirToAirOwner,
  house: { readonly id: string; readonly areaM2: number; readonly site: ExteriorBaseTemperatureSite & { readonly climateZone: string } }):
  { authored: CompactAirUnitAuthored } | { reasons: Reasons } {
  const { heatPump, emitter, rooms, electricHeaters, heatingProgramming } = installation;
  if (roomsHaveOwnUnits(rooms)) return authorRoomsWithOwnUnits(installation, rooms, owner, house);
  const partAM2 = rooms.floors.reduce((sum, floor) => sum + floor.partAM2, 0);
  const outcome = authorCompactAirToAir(heatPump, { ...emitter, servedAreasM2: [partAM2] } as CompactAirToAirEmitter, owner);
  if ('reasons' in outcome) return outcome;
  const { authored } = outcome, generator = authored.generator as AirToAirHeatPumpGenerator;
  const exteriorBaseTemperatureC = resolveSiteExteriorBaseTemperature(heatingProgramming.exteriorBaseTemperature, house.site).baseTemperature;
  const reach = { exteriorBaseTemperatureC, unitCapacityW: airUnitCapacityAtBase(generator, exteriorBaseTemperatureC), partANeedW: rooms.partANeedAtBaseW };
  const storeys = rooms.floors.map(({ level, partAM2, partBM2, bathroomsM2, outOfReachM2 }) => ({
    storeysAboveUnit: levels.indexOf(level) - levels.indexOf(rooms.unitLevel), partAM2, partBM2, bathroomsM2, outOfReachM2 }));
  const reasons: Reasons = airUnitRoomIssues(storeys, airUnitReachesPartB(reach), house.areaM2)
    .map(({ inputPath, message }) => ({ inputPath: `${ROOMS}.floors${inputPath}`, message }));
  const parts = AIR_UNIT_HEATED_PARTS.filter(part => rooms.floors.some(floor => floor[AREAS[part]] > 0));
  for (const part of AIR_UNIT_HEATED_PARTS) {
    if (parts.includes(part) === (electricHeaters[part] !== undefined)) continue;
    reasons.push({ inputPath: `${HEATERS}.${part}`, message: parts.includes(part)
      ? 'These rooms need an electric heater: the air unit does not heat them alone (Annexe III §8.2.3, page 531).'
      : `This heater has no room to heat: ${ROOMS} declares no area for it.` });
  }
  if (reasons.length > 0) return { reasons };
  const { spatialClass, ceilingBand, temporalControl } = authored.emitter;
  const combined: AirUnitWithHeatersEmitterInput = { kind: 'NON_DUCTED_AIR_UNIT_AND_ELECTRIC_HEATERS', groupId: owner.groupId,
    climateZone: house.site.climateZone as ClimateZone, unit: { spatialClass, ceilingBand, temporalControl }, storeys, reach,
    heaters: Object.fromEntries(parts.map(part => [part, nativeHeater(electricHeaters[part]!, part, house.id, owner.groupId)])) };
  // The climate zone is needed only when a part B has its share.
  try { resolveAirUnitWithHeaters(combined); }
  catch (error) { if (parts.length > 0) return { reasons: [{ inputPath: ROOMS, message: error instanceof Error ? error.message : String(error) }] }; }
  if (parts.length === 0) return { authored };
  return { authored: { ...authored, emitter: combined, conventions: besideHeaters(authored.conventions) } };
}

/** The useful area of each storey that an air/air installation names, for a drawing or a shape that knows the real one. */
export function declaredAirFloors(installation: { readonly emitter?: CompactAirToAirEmitter | CompactLivingRoomUnit; readonly rooms?: CompactAirUnitRooms | CompactRoomsWithOwnUnits }):
  Array<{ level: CompactAirToAirFloor; areaM2: number; inputPath: string }> {
  const { rooms, emitter } = installation;
  if (rooms !== undefined) return !Array.isArray(rooms?.floors) ? [] : rooms.floors.flatMap((floor, index) => !isRecord(floor) ? [] : [{ level: floor.level,
    areaM2: 'unitsM2' in floor ? floor.unitsM2.reduce((sum, area) => sum + area, floor.bathroomsM2) : floor.partAM2 + floor.partBM2 + floor.bathroomsM2 + floor.outOfReachM2,
    inputPath: `${ROOMS}.floors[${index}]` }]);
  const floors = emitter?.twoStoreyPlacement?.floors;
  return !Array.isArray(floors) ? [] : floors.flatMap((floor, index) => !floor ? [] : [{ level: floor.level, areaM2: floor.areaM2,
    inputPath: `installation.emitter.twoStoreyPlacement.floors[${index}].areaM2` }]);
}

/** The first storey of a described shape whose rooms do not add up to its useful area. */
export function unmatchedRooms(installation: unknown, storeyAreasM2: readonly number[]): { inputPath: string; message: string } | undefined {
  if (!isRecord(installation) || installation.rooms === undefined) return undefined;
  for (const { level, areaM2, inputPath } of declaredAirFloors(installation)) {
    const actual = storeyAreasM2[levels.indexOf(level)];
    if (actual !== undefined && Number.isFinite(areaM2) && !sameArea(areaM2, actual)) return { inputPath, message: unequal(areaM2, actual) };
  }
  return undefined;
}

type Declared = { readonly rooms?: CompactAirUnitRooms | CompactRoomsWithOwnUnits; readonly electricHeaters?: CompactRoomHeaters } | undefined;
const declaredHeaters = (installation: Declared) => AIR_UNIT_HEATED_PARTS.flatMap(part => {
  const heater = installation?.electricHeaters?.[part];
  return heater === undefined ? [] : [{ part, heater }];
});
/** The heaters whose product is actual, or a reference. */
export const roomHeaterPaths = (installation: Declared, basis: CompactRoomHeater['basis']): string[] =>
  declaredHeaters(installation).filter(({ heater }) => heater.basis === basis).map(({ part }) => `${HEATERS}.${part}`);
/** Where the rooms and each heater come from, at their place below the emitter of the group. */
export function roomHeaterSources(installation: Declared, emitterPath: string): Array<readonly [string, string, string]> {
  const heaters = declaredHeaters(installation), rule = 'Explicit compact input: AMB-110 to AMB-115.';
  if (installation?.rooms === undefined || heaters.length === 0) return [];
  const facts = roomsHaveOwnUnits(installation.rooms) ? ['servedAreasM2', 'bathroomsM2'] : ['storeys', 'reach.partANeedW'], { source } = installation.rooms;
  return [...facts.map(fact => [`${emitterPath}.${fact}`, source, rule] as const),
    ...heaters.map(({ part, heater }) => [`${emitterPath}.heaters.${part}`, heater.source, rule] as const)];
}
