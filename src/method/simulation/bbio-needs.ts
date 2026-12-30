/**
 * 🔧 AMB-079: adopted raw-owned-Wh/parent-SREF and month-local reporting
 * between contrary printed expressions; this is not an official erratum.
 * Fixed 2/2/5 coefficients and actual physical producers remain prescribed.
 */
import { hasRooms } from '../core/internal-gains/use-scenarios.js';
import { UsageType, type Building, type RegulatoryReferenceSurfaceBasis } from '../core/building/types.js';
import type { GroupRegulatoryReferenceSurface } from '../core/types.js';
import { getRegulatoryUsageDefinition, referenceSurfaceSumAllowance,
  RegulatoryReferenceSurfaceError, resolveBuildingRegulatoryReferenceSurface, validateRegulatoryReferenceSurfaceDeclaration } from '../core/building/regulatory-reference-surface.js';
import { BBIO_COEFFICIENTS, type BbioComponents, type BbioResult } from '../indicators/bbio/types.js';
import { kilowattHoursPerSquareMeter, squareMeters, wattHours, type SquareMeters, type WattHours } from '../utils/units.js';
import { LEDGER_MONTH_HOURS, monthOfHour } from './ledger/energy-ledger.js';
import { sharedZonesOf } from './shared-zone-bbio.js';
import type { SharedZoneBbioReportingRole } from './shared-zone-bbio.js';

export interface GroupHourBbioNeeds {
  readonly groupId: string;
  readonly heatingWh: number;
  readonly coolingWh: number;
  readonly lightingWh: number;
}

export interface MonthlyBbioEnergy {
  readonly heatingWh: number;
  readonly coolingWh: number;
  readonly lightingWh: number;
}

export interface BbioNeedsHistory {
  readonly coverage: {
    readonly monthHours: readonly number[];
    /** Distinct actual successful-step durations, not durations inferred from index counts. */
    readonly stepDurationsSeconds: readonly number[];
    /** Detached selected topology, captured after runtime validation; absence exempts no Hall. */
    readonly sharedZoneBbio?: SharedZoneBbioReportingRole | readonly SharedZoneBbioReportingRole[];
    /** REAL zone for SHAB checks. A Hall exemption also requires its exact group identity. */
    readonly realHallZoneId?: string;
    readonly distinctHours: number;
    readonly repeatedHour: boolean;
    readonly unretainedCheckpointHistory: boolean;
  };
  readonly groups: readonly {
    readonly groupId: string;
    readonly zoneId: string;
    readonly monthly: readonly MonthlyBbioEnergy[];
  }[];
}

export interface BbioNeedsPeriod {
  readonly energyWh: { readonly heating: WattHours; readonly cooling: WattHours; readonly lighting: WattHours };
  readonly components: BbioComponents;
  readonly weightedComponents: BbioResult['weightedComponents'];
  readonly totalBbio: number;
}

export interface BbioNeedsOutput {
  readonly referenceSurface: SquareMeters;
  /** January through December; B_Ch_mois/B_Fr_mois/B_Ecl_mois and Bbio_pts_mois. */
  readonly monthly: readonly BbioNeedsPeriod[];
  /** B_Ch_annuel/B_Fr_annuel/B_Ecl_annuel and Bbio_pts_annuel, each summed over months. */
  readonly annual: BbioNeedsPeriod;
}

export interface BbioNeedsOutputs {
  readonly interpretation: 'AMB-079';
  readonly authority: 'ENGINEERING_ASSUMPTION';
  readonly groups: readonly (BbioNeedsOutput & {
    readonly groupId: string; readonly zoneId: string;
    readonly surface: GroupRegulatoryReferenceSurface;
  })[];
  readonly zones: readonly (BbioNeedsOutput & { readonly zoneId: string; readonly basis: RegulatoryReferenceSurfaceBasis })[];
  /** Whole building or the actual part's Building; mixed-part aggregation has no invented common basis. */
  readonly building: BbioNeedsOutput & { readonly buildingId: string };
}

/** Raw physical execution can succeed without an annual normalized report. */
export type BbioNeedsReport =
  | { readonly status: 'available'; readonly outputs: BbioNeedsOutputs }
  | { readonly status: 'unavailable'; readonly reason: string };

export class BbioNeedsOutputError extends Error {
  constructor(message: string) {
    super(`Th-B need outputs: ${message}`);
    this.name = 'BbioNeedsOutputError';
  }
}

/** Actual consumers declare an expected role, including explicit unselected/undefined. */
export interface BbioNeedsExpectedRoles {
  readonly sharedZoneBbio: SharedZoneBbioReportingRole | readonly SharedZoneBbioReportingRole[] | undefined;
}

function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new BbioNeedsOutputError(message);
}

function need(value: number, context: string): number {
  requireValue(typeof value === 'number' && Number.isFinite(value) && value >= 0, `${context} must be finite and non-negative.`);
  return value;
}

function emptyMonth(): MonthlyBbioEnergy { return { heatingWh: 0, coolingWh: 0, lightingWh: 0 }; }

function sumMonth(left: MonthlyBbioEnergy, right: MonthlyBbioEnergy): MonthlyBbioEnergy {
  requireValue(right !== undefined && right !== null, 'each owned month requires all three raw energies.');
  return {
    heatingWh: need(left.heatingWh + need(right.heatingWh, 'heating Wh'), 'heating sum'),
    coolingWh: need(left.coolingWh + need(right.coolingWh, 'cooling Wh'), 'cooling sum'),
    lightingWh: need(left.lightingWh + need(right.lightingWh, 'lighting Wh'), 'lighting sum'),
  };
}

/** Reporting state only. A complete successful group-hour packet commits once. */
export class BbioNeedsAccumulator {
  private readonly rows = new Map<string, { groupId: string; zoneId: string; monthly: MonthlyBbioEnergy[] }>();
  private readonly seen = new Set<number>();
  private readonly stepDurationsSeconds = new Set<number>();
  private readonly monthHours = new Array<number>(12).fill(0);
  private repeatedHour = false;
  private unretainedCheckpointHistory = false;
  private readonly sharedZoneBbio: SharedZoneBbioReportingRole | readonly SharedZoneBbioReportingRole[] | undefined;

  constructor(building: Building, sharedZoneBbio?: SharedZoneBbioReportingRole | readonly SharedZoneBbioReportingRole[]) {
    // Capture the validated reporting role independently of subsequent caller changes.
    this.sharedZoneBbio = globalThis.structuredClone(sharedZoneBbio);
    const zones = new Set<string>();
    for (const zone of building.zones) {
      requireValue(typeof zone.id === 'string' && zone.id.trim() !== '' && !zones.has(zone.id), 'source zones require unique nonempty identities.');
      zones.add(zone.id);
      for (const group of zone.groups) {
        requireValue(typeof group.id === 'string' && group.id.trim() !== '' && !this.rows.has(group.id), 'source groups require unique nonempty identities.');
        requireValue(group.zoneId === undefined || group.zoneId === zone.id, `group '${group.id}' has a foreign zone owner.`);
        this.rows.set(group.id, { groupId: group.id, zoneId: zone.id, monthly: Array.from({ length: 12 }, emptyMonth) });
      }
    }
    requireValue(this.rows.size > 0, 'at least one actual group is required.');
  }

  markUnretainedCheckpointHistory(): void { this.unretainedCheckpointHistory = true; }

  recordCompletedHour(hour: number, groups: readonly GroupHourBbioNeeds[], stepDurationSeconds: number): void {
    const month = monthOfHour(hour), ids = new Set<string>();
    requireValue(groups.length === this.rows.size, 'a completed hour must contain every owned group.');
    const next = Array.from({ length: groups.length }, (_, index) => {
      const group = groups[index];
      requireValue(typeof group === 'object' && group !== null && !Array.isArray(group) &&
        typeof group.groupId === 'string' && group.groupId.trim() !== '',
      `completed hour member ${index} must be a present group record with a nonempty groupId.`);
      const row = this.rows.get(group.groupId);
      requireValue(row !== undefined && !ids.has(group.groupId), `foreign or repeated group '${group.groupId}'.`);
      ids.add(group.groupId);
      return { row, total: sumMonth(row.monthly[month], group) };
    });
    for (const item of next) item.row.monthly[month] = item.total;
    this.repeatedHour = this.repeatedHour || this.seen.has(hour);
    this.seen.add(hour);
    this.stepDurationsSeconds.add(stepDurationSeconds);
    this.monthHours[month]++;
  }

  result(): BbioNeedsHistory {
    const halls = realHallZones(sharedZonesOf(this.sharedZoneBbio));
    return {
      coverage: { monthHours: [...this.monthHours], stepDurationsSeconds: [...this.stepDurationsSeconds], distinctHours: this.seen.size,
        ...(this.sharedZoneBbio === undefined ? {} : { sharedZoneBbio: globalThis.structuredClone(this.sharedZoneBbio) }),
        ...(halls.length === 1 ? { realHallZoneId: halls[0] } : {}),
        repeatedHour: this.repeatedHour, unretainedCheckpointHistory: this.unretainedCheckpointHistory },
      groups: [...this.rows.values()].map(row => ({ ...row, monthly: row.monthly.map(month => ({ ...month })) })),
    };
  }
}

/** AMB-079 / Eqs2377–2378: explicit partition, with sole-child inheritance only. */
/** The zones whose Hall is one of their groups. */
export const realHallZones = (zones: readonly SharedZoneBbioReportingRole[]): readonly string[] =>
  zones.filter(({ hall }) => hall === 'REAL').map(({ zoneId }) => zoneId);

export function resolveBbioGroupReferenceSurfaces(building: Building, realHallZoneIds: readonly string[] = []): Map<string, GroupRegulatoryReferenceSurface> {
  const parent = resolveBuildingRegulatoryReferenceSurface(building).surface;
  const groups = building.zones.flatMap(zone => zone.groups.map(group => ({ zone, group })));
  requireValue(groups.length > 0, 'a reference partition requires actual groups.');
  requireValue(realHallZoneIds.every(id => building.zones.some(zone => zone.id === id)),
    'the selected REAL Hall reporting zone must be an actual source owner.');
  const result = new Map<string, GroupRegulatoryReferenceSurface>();
  const zoneIds = new Set<string>();
  for (const zone of building.zones) {
    requireValue(typeof zone.id === 'string' && zone.id.trim() !== '' && !zoneIds.has(zone.id) && zone.groups.length > 0,
      'reference partitions require unique actual source zones with at least one group.');
    zoneIds.add(zone.id);
  }
  let total = 0;
  for (const { group, zone } of groups) {
    requireValue(typeof group.id === 'string' && group.id.trim() !== '' && !result.has(group.id) &&
      (group.zoneId === undefined || group.zoneId === zone.id), `group '${group.id}' has duplicate or foreign ownership.`);
    const entered = group.regulatoryReferenceSurface;
    const surface = entered === undefined && groups.length === 1
      ? { value: parent.value, basis: parent.basis, provenance: { ...parent.provenance } }
      : validateRegulatoryReferenceSurfaceDeclaration(entered, `Group '${group.id}' regulatoryReferenceSurface`);
    const basis = getRegulatoryUsageDefinition(zone.usage, `Zone '${zone.id}'`).surfaceBasis;
    requireValue(surface.basis === basis, `group '${group.id}' requires ${basis} for its actual usage.`);
    // REQ-007: in a private REAL zone, both fields declare the same group's
    // SHAB. They must match exactly even if the zone totals already agree.
    if (realHallZoneIds.includes(zone.id)) requireValue(surface.basis === 'SHAB' && surface.value === group.area,
      `REAL group '${group.id}' reporting SHAB must equal that same owner's authored group.area SHAB (${group.area} m²).`);
    total += surface.value;
    result.set(group.id, surface);
  }
  const allowance = referenceSurfaceSumAllowance(total, parent.value, groups.length);
  requireValue(Math.max(total, parent.value) - Math.min(total, parent.value) <= allowance,
    `owned group SREF sum (${total} m²) must match canonical parent SREF (${parent.value} m²).`);
  return result;
}

/** Same fixed coefficients as Eq126; the monthly operands are the AMB-079 election. */
function period(energy: MonthlyBbioEnergy, surface: SquareMeters): BbioNeedsPeriod {
  const components = {
    heatingNeeds: kilowattHoursPerSquareMeter(need(energy.heatingWh / surface / 1000, 'normalized heating')),
    coolingNeeds: kilowattHoursPerSquareMeter(need(energy.coolingWh / surface / 1000, 'normalized cooling')),
    lightingNeeds: kilowattHoursPerSquareMeter(need(energy.lightingWh / surface / 1000, 'normalized lighting')),
  };
  const weightedComponents = {
    heating: need(BBIO_COEFFICIENTS.alpha1 * components.heatingNeeds, 'weighted heating'),
    cooling: need(BBIO_COEFFICIENTS.alpha2 * components.coolingNeeds, 'weighted cooling'),
    lighting: need(BBIO_COEFFICIENTS.beta * components.lightingNeeds, 'weighted lighting'),
  };
  return { energyWh: { heating: wattHours(energy.heatingWh), cooling: wattHours(energy.coolingWh), lighting: wattHours(energy.lightingWh) },
    components, weightedComponents,
    totalBbio: need(weightedComponents.heating + weightedComponents.cooling + weightedComponents.lighting, 'monthly Bbio') };
}

export function aggregateBbioNeedOutputs(surface: SquareMeters, members: readonly BbioNeedsOutput[]): BbioNeedsOutput {
  requireValue(Number.isFinite(surface) && surface > 0 && members.length > 0 && members.every(member => member.monthly.length === 12),
    'aggregation requires a positive finite owned SREF and complete member months.');
  const monthly = LEDGER_MONTH_HOURS.map((_, month) => {
    let energy = emptyMonth();
    for (const member of members) {
      const own = member.monthly[month].energyWh;
      energy = sumMonth(energy, { heatingWh: own.heating, coolingWh: own.cooling, lightingWh: own.lighting });
    }
    return period(energy, surface);
  });
  return finishOutput(surface, monthly);
}

function finishOutput(surface: SquareMeters, monthly: readonly BbioNeedsPeriod[]): BbioNeedsOutput {
  const zero = period(emptyMonth(), surface);
  const annual = monthly.reduce((sum, month) => ({
    energyWh: {
      heating: wattHours(need(sum.energyWh.heating + month.energyWh.heating, 'annual heating Wh')),
      cooling: wattHours(need(sum.energyWh.cooling + month.energyWh.cooling, 'annual cooling Wh')),
      lighting: wattHours(need(sum.energyWh.lighting + month.energyWh.lighting, 'annual lighting Wh')),
    },
    components: {
      heatingNeeds: kilowattHoursPerSquareMeter(need(sum.components.heatingNeeds + month.components.heatingNeeds, 'annual heating')),
      coolingNeeds: kilowattHoursPerSquareMeter(need(sum.components.coolingNeeds + month.components.coolingNeeds, 'annual cooling')),
      lightingNeeds: kilowattHoursPerSquareMeter(need(sum.components.lightingNeeds + month.components.lightingNeeds, 'annual lighting')),
    },
    weightedComponents: {
      heating: need(sum.weightedComponents.heating + month.weightedComponents.heating, 'annual weighted heating'),
      cooling: need(sum.weightedComponents.cooling + month.weightedComponents.cooling, 'annual weighted cooling'),
      lighting: need(sum.weightedComponents.lighting + month.weightedComponents.lighting, 'annual weighted lighting'),
    },
    totalBbio: need(sum.totalBbio + month.totalBbio, 'annual Bbio'),
  }), zero);
  return { referenceSurface: surface, monthly, annual };
}

/** Validate reporting ownership, without reconstructing a role from physical properties. */
/** The groups of homes share air through any Hall, those of offices and teaching only through one without volume (AMB-470). */
const mayShareAir = (usage: UsageType, hall: SharedZoneBbioReportingRole['hall']): boolean =>
  usage === UsageType.SINGLE_FAMILY_HOUSE || usage === UsageType.COLLECTIVE_HOUSING || (hasRooms(usage) && hall === 'FICTITIOUS');

function reportingRole(role: SharedZoneBbioReportingRole, building: Building, label: string): SharedZoneBbioReportingRole {
  requireValue(role !== null && typeof role === 'object' && !Array.isArray(role) &&
    Object.keys(role).every(key => ['zoneId', 'hall', 'hallGroupId'].includes(key)) &&
    typeof role.zoneId === 'string' && role.zoneId.trim() !== '' &&
    (role.hall === 'NONE' || role.hall === 'FICTITIOUS' || role.hall === 'REAL'),
  `${label} shared-zone role requires an explicit Hall kind and source-zone identity.`);
  const zone = building.zones.find(candidate => candidate.id === role.zoneId);
  requireValue((building.zones.length === 1 || role.hall !== 'NONE') && zone !== undefined &&
    mayShareAir(zone.usage, role.hall) &&
    (role.hall === 'NONE' ? zone.groups.length === 1 : zone.groups.length >= 2),
  `${label} shared-zone role must match its complete source zone and supported cardinality.`);
  requireValue(zone.groups.every(group => typeof group.id === 'string' && group.id.trim() !== '' && group.zoneId === zone.id) &&
    new Set(zone.groups.map(group => group.id)).size === zone.groups.length,
  `${label} shared-zone role requires unique actual groups owned by its source zone.`);
  requireValue(role.hall === 'REAL'
    ? typeof role.hallGroupId === 'string' && role.hallGroupId.trim() !== '' &&
      zone.groups.filter(group => group.id === role.hallGroupId && group.zoneId === zone.id).length === 1
    : role.hallGroupId === undefined,
  `${label} REAL Hall requires its unique actual owned group identity; NONE/FICTITIOUS cannot claim one.`);
  return role;
}

/** One role for each zone with several groups. */
function reportingRoles(roles: BbioNeedsExpectedRoles['sharedZoneBbio'], building: Building, label: string): readonly SharedZoneBbioReportingRole[] {
  const checked = sharedZonesOf(roles).map(role => reportingRole(role, building, label));
  requireValue(new Set(checked.map(({ zoneId }) => zoneId)).size === checked.length && !(Array.isArray(roles) && roles.length === 0),
    `${label} shared-zone roles require one role for each zone.`);
  return checked;
}

function sameReportingRoles(left: readonly SharedZoneBbioReportingRole[], right: readonly SharedZoneBbioReportingRole[]): boolean {
  return left.length === right.length && left.every((role, i) =>
    role.zoneId === right[i].zoneId && role.hall === right[i].hall && role.hallGroupId === right[i].hallGroupId);
}

/** Source-zone eligibility gates normalized publication, never raw history. */
function requireResidentialSourceZones(building: Building, roles: readonly SharedZoneBbioReportingRole[]): void {
  // Annexe II §1.3.1 / III §4.3.3 step5 collect all same-usage groups.
  // The canonical reference/owner checks already establish homogeneous usage.
  if (building.zones[0].usage === UsageType.SINGLE_FAMILY_HOUSE) {
    requireValue(building.zones.length === 1,
      'Individual housing requires one complete source zone containing all actual same-usage groups for normalized Bbio.');
  }
  const collectiveWinterClasses = new Set<boolean>();
  for (const zone of building.zones) {
    if (zone.usage !== UsageType.COLLECTIVE_HOUSING) continue;
    const winter = zone.infiltrationGeometry?.winterTraversant;
    requireValue(typeof winter === 'boolean',
      `Collective zone '${zone.id}' requires explicit primitive winterTraversant for normalized Bbio.`);
    // REQ-023 / §5.6.3.1.3 / FAQ018 permits the actual winter-class pair.
    // Collection uniqueness follows from the grouping rule plus that exception;
    // summer group flags neither partition zones nor supply door-undercut facts.
    requireValue(!collectiveWinterClasses.has(winter),
      `Collective housing repeats winterTraversant=${winter}; normalized Bbio requires one complete source collection per actual winter class.`);
    collectiveWinterClasses.add(winter);
    for (const group of zone.groups) {
      requireValue(typeof group.surventilationTraversant === 'boolean',
        `Collective group '${group.id}' requires explicit primitive surventilationTraversant for normalized Bbio.`);
      const realHall = roles.some(role => role.hall === 'REAL' && role.zoneId === zone.id && role.hallGroupId === group.id);
      // §5.6.3.1.3 / FAQ018: winter1 requires summer-traversant dwellings AND
      // undercut doors. §5.5.3.1's actual circulation Hall is not a dwelling.
      requireValue(realHall || winter === false || group.surventilationTraversant === true,
        `Collective zone '${zone.id}', ordinary group '${group.id}': winterTraversant=true contradicts ` +
        'surventilationTraversant=false; §5.6.3.1.3 requires summer-traversant dwellings AND internal-door undercuts.');
    }
  }
}

/**
 * Two arguments validate a direct history's recorded roles. Actual consumers
 * supply the third context, including { sharedZoneBbio: undefined } for no
 * selection. A supplied undefined context is invalid, not a skipped comparison.
 */
export function normalizeBbioNeeds(history: BbioNeedsHistory | undefined, building: Building,
  ...expected: [] | [BbioNeedsExpectedRoles]): BbioNeedsOutputs {
  const reference = resolveBuildingRegulatoryReferenceSurface(building).surface;
  requireValue(history !== undefined, 'actual completed monthly group Wh history is required; rerun the simulation.');
  const coverage = history.coverage;
  requireValue(coverage !== undefined && coverage !== null, 'actual owned reporting coverage is required.');
  const recorded = reportingRoles(coverage.sharedZoneBbio, building, 'Recorded'), halls = realHallZones(recorded);
  requireValue(coverage.realHallZoneId === undefined || halls.includes(coverage.realHallZoneId),
  'REAL Hall zone-only history lacks its actual owned Hall group; complete recorded role provenance is required.');
  if (expected.length === 1) {
    const context = expected[0];
    requireValue(context !== undefined && context !== null && typeof context === 'object' &&
      Object.hasOwn(context, 'sharedZoneBbio'), 'Expected reporting roles must explicitly declare the selected topology or no selection.');
    const declared = reportingRoles(context.sharedZoneBbio, building, 'Expected');
    requireValue(sameReportingRoles(recorded, declared),
      'Expected and recorded reporting roles must match exactly, including no selection, Hall kind, source zone and REAL Hall group.');
  }
  const surfaces = resolveBbioGroupReferenceSurfaces(building, halls);
  // ✅ Annexe II §1.4.1: « une méthode au pas de temps horaire ».
  // Actual Wh use the producer's duration; 8760 indices cannot establish it.
  requireValue(coverage !== undefined && Array.isArray(coverage.stepDurationsSeconds) &&
    coverage.stepDurationsSeconds.length === 1 && coverage.stepDurationsSeconds[0] === 3600,
  'annual outputs require recorded 3600-second producer steps; absent, non-hourly or mixed durations are unavailable.');
  requireValue(coverage !== undefined && coverage.unretainedCheckpointHistory === false && coverage.repeatedHour === false && coverage.distinctHours === 8760 &&
    Array.isArray(coverage.monthHours) && coverage.monthHours.length === 12 && LEDGER_MONTH_HOURS.every((count, month) => count === coverage.monthHours[month]),
  'annual outputs require every unique hour of the year; partial, repeated or unretained checkpoint history is unavailable.');
  requireValue(Array.isArray(history.groups) && history.groups.length === surfaces.size, 'completed history must contain every owned group.');
  requireResidentialSourceZones(building, recorded);
  const ids = new Set<string>();
  const groups = Array.from(history.groups, row => {
    requireValue(row !== undefined && row !== null, 'every owned history group must be present.');
    const zone = building.zones.find(candidate => candidate.id === row.zoneId && candidate.groups.some(group => group.id === row.groupId));
    const surface = surfaces.get(row.groupId);
    requireValue(zone !== undefined && surface !== undefined && !ids.has(row.groupId), `history group '${row.groupId}' has foreign or duplicate ownership.`);
    ids.add(row.groupId);
    requireValue(Array.isArray(row.monthly) && row.monthly.length === 12, `group '${row.groupId}' requires twelve monthly observations.`);
    const monthly = LEDGER_MONTH_HOURS.map((_, month) => period(sumMonth(emptyMonth(), row.monthly[month]), surface.value));
    return { groupId: row.groupId, zoneId: zone.id, surface, ...finishOutput(surface.value, monthly) };
  }).sort((left, right) => left.groupId.localeCompare(right.groupId));
  const zones = building.zones.map(zone => {
    const members = groups.filter(group => group.zoneId === zone.id);
    const surface = squareMeters(members.reduce((sum, member) => sum + member.referenceSurface, 0));
    requireValue(Number.isFinite(surface) && surface > 0, `zone '${zone.id}' requires positive finite owned SREF.`);
    return { zoneId: zone.id, basis: getRegulatoryUsageDefinition(zone.usage, `Zone '${zone.id}'`).surfaceBasis,
      ...aggregateBbioNeedOutputs(surface, members) };
  }).sort((left, right) => left.zoneId.localeCompare(right.zoneId));
  return { interpretation: 'AMB-079', authority: 'ENGINEERING_ASSUMPTION', groups, zones,
    building: { buildingId: building.id, ...aggregateBbioNeedOutputs(reference.value, zones) } };
}

/**
 * Retain successful partial/raw results, with an explicit reason when the
 * required normalized annual hierarchy cannot be published. Only known
 * reporting-input/history errors become unavailability; programming errors
 * still fail loudly. Public Bbio consumers require normalizeBbioNeeds.
 */
export function reportBbioNeeds(history: BbioNeedsHistory, building: Building,
  ...expected: [] | [BbioNeedsExpectedRoles]): BbioNeedsReport {
  try {
    return { status: 'available', outputs: normalizeBbioNeeds(history, building, ...expected) };
  } catch (error) {
    if (error instanceof BbioNeedsOutputError || error instanceof RegulatoryReferenceSurfaceError) {
      return { status: 'unavailable', reason: error.message };
    }
    throw error;
  }
}
