/** REQ-084/085. Each indoor unit serves a declared area on its own floor. */
import { assessNonDuctedAirServedAreaEntries, nonDuctedAirServedAreaSumIssue,
  type DhEmitterCeilingBand } from '../core/thermal-model/dh-heating-emission.js';

export type CompactAirToAirFloor = 'GROUND' | 'UPPER';
/** The caller supplies the room allocation. Both floors share a thermal state. */
export interface CompactAirToAirTwoStoreyPlacement {
  floors: Array<{ level: CompactAirToAirFloor; areaM2: number; ceilingBand: DhEmitterCeilingBand; source: string }>;
  /** Explicit zero-based association to emitter.servedAreasM2; entry order never assigns the installed floor. */
  units: Array<{ unitIndex: number; installedLevel: CompactAirToAirFloor; servedLevel: CompactAirToAirFloor; source: string }>;
  roomCoverage: 'ALL_ROOMS_INCLUDING_BATHROOMS';
  complementaryEmitters: 'NONE';
  source: string;
}
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const floor = (value: unknown): value is CompactAirToAirFloor => value === 'GROUND' || value === 'UPPER';

/** Validate the closed transport declaration before source/basis/provenance assembly. */
export function validateCompactAirToAirPlacement(value: unknown, geometry: unknown, areas: unknown, ceilingBand: unknown):
  Array<{ inputPath: string; message: string }> {
  const reasons: Array<{ inputPath: string; message: string }> = [];
  const root = 'installation.emitter.twoStoreyPlacement';
  const need = (condition: boolean, path: string, message: string) => {
    if (!condition) reasons.push({ inputPath: `${root}${path}`, message });
  };
  const closed = (object: Record<string, unknown>, keys: readonly string[], path: string) => {
    for (const key of Object.keys(object)) need(keys.includes(key), `${path}.${key}`, 'Unknown own-floor placement operand; cross-floor service and inferred room allocations are outside this slice.');
  };
  const two = record(geometry) && geometry.storeys === 2;
  if (!two) {
    need(value === undefined, '', 'A two-storey indoor-unit placement belongs only to geometry.storeys:2; omit it for one storey.');
    return reasons;
  }
  need(record(value), '', 'Declare actual floor areas and an explicit own-floor association for every indoor unit; neither SHAB/2 nor list order establishes service.');
  if (!record(value)) return reasons;
  closed(value, ['floors', 'units', 'roomCoverage', 'complementaryEmitters', 'source'], '');
  need(value.roomCoverage === 'ALL_ROOMS_INCLUDING_BATHROOMS', '.roomCoverage', 'Explicitly attest every actual room, including bathrooms, is served by the installed air units; area sums alone do not establish coverage.');
  need(value.complementaryEmitters === 'NONE', '.complementaryEmitters', 'This full-share arm admits no complementary emitter or unsupported door-separated allocation.');
  need(named(value.source), '.source', 'Attribute actual placement and full-room service evidence.');
  const footprint = positive(geometry.widthM) && positive(geometry.depthM) ? geometry.widthM * geometry.depthM : undefined;
  const admittedFloors = new Map<CompactAirToAirFloor, number>();
  need(Array.isArray(value.floors) && value.floors.length === 2, '.floors', 'Declare exactly the GROUND and UPPER floor areas, each in the existing group/SHAB basis.');
  if (Array.isArray(value.floors)) for (const [index, entry] of value.floors.entries()) {
    const path = `.floors[${index}]`;
    need(record(entry), path, 'Declare the named actual floor area, ceiling band and source.');
    if (!record(entry)) continue;
    closed(entry, ['level', 'areaM2', 'ceilingBand', 'source'], path);
    need(floor(entry.level), `${path}.level`, 'Name the actual GROUND or UPPER floor, not an inferred list position or third level.');
    need(positive(entry.areaM2), `${path}.areaM2`, 'Declare finite positive floor SHAB; equal footprints do not imply equal habitable areas.');
    need(footprint === undefined || !positive(entry.areaM2) || entry.areaM2 <= footprint, `${path}.areaM2`, 'A floor habitable area cannot exceed the admitted interior footprint.');
    if (geometry.kind === 'OCCUPIED_GABLE' && floor(entry.level)) {
      const declared = geometry[entry.level === 'GROUND' ? 'ground' : 'upper'];
      need(record(declared) && entry.areaM2 === declared.shabM2, `${path}.areaM2`,
        'Own-floor service must use this floor’s actual occupied-gable SHAB declaration.');
    }
    need(entry.ceilingBand === ceilingBand, `${path}.ceilingBand`, 'Declare actual per-floor ceiling-band applicability identical to the aggregate emitter band; mixed bands require another representable emitter. Wall interior dimensions do not determine under-ceiling applicability.');
    need(named(entry.source), `${path}.source`, 'Attribute actual floor area and ceiling-band applicability.');
    if (floor(entry.level) && positive(entry.areaM2)) {
      need(!admittedFloors.has(entry.level), `${path}.level`, 'Each actual floor occurs exactly once.');
      if (!admittedFloors.has(entry.level)) admittedFloors.set(entry.level, entry.areaM2);
    }
  }
  need(admittedFloors.has('GROUND') && admittedFloors.has('UPPER'), '.floors', 'Both actual floors require independently declared areas.');
  const groupArea = geometry.kind === 'OCCUPIED_GABLE' && record(geometry.ground) && record(geometry.upper) &&
    positive(geometry.ground.shabM2) && positive(geometry.upper.shabM2)
    ? geometry.ground.shabM2 + geometry.upper.shabM2 : geometry.shabM2;
  if (admittedFloors.size === 2 && positive(groupArea)) {
    const issue = nonDuctedAirServedAreaSumIssue([...admittedFloors.values()], groupArea);
    need(issue === undefined, '.floors', 'The actual floor areas must partition geometry.shabM2 under the existing 1e-9 float-rounding-only policy.');
  }
  // Both modes use the same served areas. Rdim counts machines separately from indoor units.
  const admittedAreas = Array.isArray(areas) && areas.every(positive) && assessNonDuctedAirServedAreaEntries(areas, 'HEATING').length === 0;
  need(Array.isArray(value.units) && (!admittedAreas || value.units.length === areas.length), '.units', 'Declare one explicit placement entry per actual servedAreasM2 indoor unit.');
  const indices = new Set<number>(), sums = new Map<CompactAirToAirFloor, number>();
  if (Array.isArray(value.units)) for (const [index, entry] of value.units.entries()) {
    const path = `.units[${index}]`;
    need(record(entry), path, 'Declare each unit index, installed floor, served floor and source.');
    if (!record(entry)) continue;
    closed(entry, ['unitIndex', 'installedLevel', 'servedLevel', 'source'], path);
    const validIndex = typeof entry.unitIndex === 'number' && Number.isSafeInteger(entry.unitIndex) && entry.unitIndex >= 0 &&
      (!Array.isArray(areas) || entry.unitIndex < areas.length);
    need(validIndex, `${path}.unitIndex`, 'Associate a finite integer index within the existing servedAreasM2 list, once per actual unit.');
    need(floor(entry.installedLevel), `${path}.installedLevel`, 'Name the actual installed GROUND or UPPER floor.');
    need(floor(entry.servedLevel), `${path}.servedLevel`, 'Name the actual served GROUND or UPPER floor.');
    need(floor(entry.installedLevel) && entry.servedLevel === entry.installedLevel, `${path}.servedLevel`, 'This admitted subset serves the explicitly installed floor only; cross-floor service requires a separate reviewed declaration.');
    need(named(entry.source), `${path}.source`, 'Attribute the actual indoor-unit placement/service association.');
    if (validIndex && typeof entry.unitIndex === 'number') {
      need(!indices.has(entry.unitIndex), `${path}.unitIndex`, 'Each unit index must occur once; duplicate associations cannot establish full-floor coverage.');
      if (!indices.has(entry.unitIndex) && admittedAreas && floor(entry.servedLevel)) {
        const previous = sums.get(entry.servedLevel);
        sums.set(entry.servedLevel, previous === undefined ? areas[entry.unitIndex] : previous + areas[entry.unitIndex]);
      }
      indices.add(entry.unitIndex);
    }
  }
  if (admittedAreas) {
    need(indices.size === areas.length, '.units', 'Every declared indoor unit requires one unambiguous explicit floor association.');
    for (const [level, area] of admittedFloors) {
      const actual = sums.get(level);
      need(actual !== undefined && nonDuctedAirServedAreaSumIssue([actual], area) === undefined, '.units',
        `The indoor-unit service assigned to ${level} must exactly cover that floor's declared SHAB under the existing float-rounding-only policy.`);
    }
  }
  return reasons;
}
