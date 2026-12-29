/**
 * What a floor over a naturally ventilated crawl space must declare (Annexe IV §4.3.1.2.3.1 and .2, pp. 254 and 255). One list of
 * checks for a finished floor and for a house. The formulas are in unheated-subfloor-transmittance.ts.
 */
import type { SlabSoilConductivityDeclaration } from './slab-soil-conductivity.js';
import type { UnheatedSubfloorInput } from './unheated-subfloor-transmittance.js';

type Distinct<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A floor over a crawl space that outside air ventilates through openings. */
export type CrawlSpaceInput = Distinct<Extract<UnheatedSubfloorInput, { kind: 'NATURALLY_VENTILATED_CRAWLSPACE' }>, 'kind'>;

/**
 * The same under the whole ground floor of a house. The area and the perimeters come from the house (AMB-296), and the film on the
 * ground of the void is that of a downward flow (AMB-295).
 */
export type HouseCrawlSpace = Omit<CrawlSpaceInput, 'area' | 'floorPerimeter' | 'voidPerimeter' | 'groundSurfaceConditions' | 'soilConductivity'> & {
  soilConductivity: SlabSoilConductivityDeclaration;
};

export interface CrawlSpaceIssue { readonly inputPath: string; readonly message: string }

type Check = (condition: boolean, field: string, message: string) => void;
type Fields = Record<string, unknown>;

const isRecord = (value: unknown): value is Fields => value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const nonnegative = (value: unknown): value is number => finite(value) && value >= 0;
const positive = (value: unknown): value is number => finite(value) && value > 0;

/** Every record of the declaration has a closed list of fields. */
function record(value: unknown, field: string, allowed: readonly string[], check: Check): Fields | undefined {
  check(isRecord(value), field, 'Declare a record.');
  if (!isRecord(value)) return undefined;
  for (const key of Object.keys(value)) check(allowed.includes(key), field === '' ? key : `${field}.${key}`, 'Unexpected declaration field.');
  return value;
}

/** Formula 254. Beams and inner walls under the floor count once, here, and not again among the thermal bridges of the house. */
function checkFloor(value: unknown, check: Check) {
  const floor = record(value, 'floor', ['uValue', 'intermediateLinearBridges', 'intermediatePointBridges'], check);
  if (floor === undefined) return;
  check(positive(floor.uValue), 'floor.uValue', 'Declare the U of the floor in W/(m²·K), with the interior surface resistance on both faces.');
  const { intermediateLinearBridges: lines, intermediatePointBridges: points } = floor;
  check(Array.isArray(lines), 'floor.intermediateLinearBridges', 'List the junctions with beams and inner walls below the floor, or an empty list.');
  check(Array.isArray(points), 'floor.intermediatePointBridges', 'List the point bridges of posts below the floor in W/K, or an empty list.');
  if (Array.isArray(lines)) for (const [index, item] of (lines as unknown[]).entries()) {
    const at = `floor.intermediateLinearBridges[${index}]`, line = record(item, at, ['coefficient', 'length'], check);
    if (line !== undefined) check(finite(line.coefficient) && nonnegative(line.length), at, 'Declare a coefficient in W/(m·K) and a length in m.');
  }
  if (Array.isArray(points)) for (const [index, item] of (points as unknown[]).entries())
    check(finite(item), `floor.intermediatePointBridges[${index}]`, 'Declare a coefficient in W/K.');
}

function checkFilms(value: unknown, field: string, vertical: boolean, check: Check) {
  if (isRecord(value) && value.kind === 'SPECIFIC') {
    const films = record(value, field, ['kind', 'interiorResistance', 'exteriorResistance'], check)!;
    check(nonnegative(films.interiorResistance) && nonnegative(films.exteriorResistance), field, 'Declare both surface resistances in m²·K/W.');
    return;
  }
  const films = record(value, field, vertical ? ['kind'] : ['kind', 'heatFlow'], check);
  if (films === undefined) return;
  check(films.kind === 'CONVENTIONAL', `${field}.kind`, 'Choose CONVENTIONAL or SPECIFIC surface films.');
  if (!vertical) check(films.heatFlow === 'DOWNWARD' || films.heatFlow === 'UPWARD', `${field}.heatFlow`, 'Choose the direction of the heat flow. Into the ground it is DOWNWARD.');
}

/** §4.3.1.2.3.2. Up to 0.5 m below the ground outside, the walls in the ground do not count. */
function checkHeights({ aboveGroundHeight: height, aboveGroundWallUValue: wallU, depth, buriedWall }: Fields, check: Check) {
  check(nonnegative(height), 'aboveGroundHeight', 'Declare the mean height of the top of the floor above the ground outside in m, 0 or more.');
  check(nonnegative(depth), 'depth', 'Declare the mean depth of the ground of the crawl space below the ground outside in m, 0 or more.');
  if (nonnegative(height) && nonnegative(depth)) check(height + depth > 0, 'aboveGroundHeight', 'A floor level with the ground outside and with the ground below it has no crawl space.');
  check(wallU === undefined ? !positive(height) : positive(wallU), 'aboveGroundWallUValue', 'Declare the U of the walls of the crawl space above the ground outside in W/(m²·K).');
  if (buriedWall === undefined) return check(!(nonnegative(depth) && depth > 0.5), 'buriedWall', 'More than 0.5 m below the ground outside, declare the walls of the crawl space in the ground.');
  const wall = record(buriedWall, 'buriedWall', ['layerResistance', 'surfaceConditions'], check);
  if (wall === undefined) return;
  check(nonnegative(wall.layerResistance), 'buriedWall.layerResistance', 'Declare the resistance of the layers in m²·K/W, without surface films.');
  checkFilms(wall.surfaceConditions, 'buriedWall.surfaceConditions', true, check);
}

/** Formula 257. The text has a value for the wind only. */
function checkVentilation({ ventilationOpeningArea, wind, windProtection }: Fields, check: Check) {
  check(positive(ventilationOpeningArea), 'ventilationOpeningArea', 'Declare the total area of the ventilation openings in m². The method is for a crawl space that outside air ventilates.');
  check(windProtection === 'SHELTERED' || windProtection === 'AVERAGE' || windProtection === 'EXPOSED', 'windProtection',
    'Choose SHELTERED (town centre), AVERAGE (suburb) or EXPOSED (country), Annexe IV, Table 64.');
  const measured = isRecord(wind) && wind.kind === 'MEASURED', declared = record(wind, 'wind', measured ? ['kind', 'speed'] : ['kind'], check);
  if (declared === undefined) return;
  if (measured) check(nonnegative(declared.speed), 'wind.speed', 'Declare the mean wind speed at 10 m in m/s.');
  else check(declared.kind === 'CONVENTIONAL_NO_MEASUREMENT', 'wind.kind', 'Choose MEASURED, or CONVENTIONAL_NO_MEASUREMENT for the 4 m/s of the text.');
}

const materials = ['floor', 'wallThickness', 'soilConductivity', 'groundInsulationResistance', 'aboveGroundHeight', 'aboveGroundWallUValue',
  'depth', 'buriedWall', 'ventilationOpeningArea', 'wind', 'windProtection'];
const dimensions = ['area', 'floorPerimeter', 'voidPerimeter', 'groundSurfaceConditions'];

/** What is missing or wrong. `scope` says whether the dimensions belong to this declaration or to the house around it. */
export function crawlSpaceIssues(value: unknown, path: string, scope: 'FLOOR' | 'HOUSE'): CrawlSpaceIssue[] {
  const issues: CrawlSpaceIssue[] = [];
  const check: Check = (condition, field, message) => { if (!condition) issues.push({ inputPath: field === '' ? path : `${path}.${field}`, message }); };
  const input = record(value, '', [...materials, ...(scope === 'FLOOR' ? dimensions : ['source'])], check);
  if (input === undefined) return issues;
  if (scope === 'FLOOR') {
    check(positive(input.area), 'area', 'Declare the interior area of the floor in m².');
    check(positive(input.floorPerimeter), 'floorPerimeter', 'Declare the interior perimeter of the floor in m.');
    check(positive(input.voidPerimeter), 'voidPerimeter', 'Declare the perimeter of the crawl space in m.');
    checkFilms(input.groundSurfaceConditions, 'groundSurfaceConditions', false, check);
  } else check(typeof input.source === 'string' && input.source.trim().length > 0, 'source', 'Say where the values of the crawl space come from.');
  // A house may also state that nothing is known of the soil. `resolveSlabSoilConductivity` checks that statement.
  check(positive(input.soilConductivity) || (scope === 'HOUSE' && isRecord(input.soilConductivity)), 'soilConductivity', 'Declare the conductivity of the soil in W/(m·K).');
  check(nonnegative(input.wallThickness), 'wallThickness', 'Declare the total thickness of the outer walls in m.');
  check(nonnegative(input.groundInsulationResistance), 'groundInsulationResistance', 'Declare the resistance of the insulation on the ground of the crawl space in m²·K/W, 0 without any.');
  checkFloor(input.floor, check);
  checkHeights(input, check);
  checkVentilation(input, check);
  return issues;
}
