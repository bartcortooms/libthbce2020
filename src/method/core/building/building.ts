import { resolveBayOpeningNoiseExposure } from '../ventilation/bay-noise-exposure.js';
import { resolveOpeningStackHeight } from '../ventilation/opening-stack-height.js';
/**
 * Building model implementation for Th-BCE 2020
 */

import {
  Building,
  Zone,
  Envelope,
  UsageType,
  Location,
  BuildingBayNoiseExposure,
  RegulatoryReferenceSurface,
} from './types.js';
import { ThermalGroup } from '../types.js';
import { ClimateZone } from '../climate/types.js';
import { InertiaClass } from '../../utils/constants.js';
import {
  celsius,
  squareMeters,
  cubicMeters,
  meters,
  SquareMeters,
  CubicMeters,
} from '../../utils/units.js';
import { resolveSurventilationTraversant } from '../ventilation/surventilation-traversance.js';
import { resolveGroupDailyInertia } from './thermal-inertia.js';

/**
 * Zone implementation
 */
export class ZoneImpl implements Zone {
  id: string;
  name: string;
  usage: UsageType;
  groups: ThermalGroup[];
  isHeated: boolean;
  isCooled: boolean;
  effectiveQ4PaSurf?: Zone['effectiveQ4PaSurf'];
  infiltrationGeometry?: Zone['infiltrationGeometry'];
  dwellingInfo?: Zone['dwellingInfo'];

  constructor(params: {
    id: string;
    name: string;
    usage: UsageType;
    groups?: ThermalGroup[];
    isHeated?: boolean;
    isCooled?: boolean;
    effectiveQ4PaSurf?: Zone['effectiveQ4PaSurf'];
    infiltrationGeometry?: Zone['infiltrationGeometry'];
    dwellingInfo?: Zone['dwellingInfo'];
  }) {
    this.id = params.id;
    this.name = params.name;
    this.usage = params.usage;
    this.groups = params.groups || [];
    this.isHeated = params.isHeated ?? true;
    this.isCooled = params.isCooled ?? false;
    this.effectiveQ4PaSurf = params.effectiveQ4PaSurf;
    this.infiltrationGeometry = params.infiltrationGeometry;
    this.dwellingInfo = params.dwellingInfo;
  }

  /**
   * Total useful floor area (sum of groups)
   */
  get area(): SquareMeters {
    return squareMeters(this.groups.reduce((sum, group) => sum + (group.area as number), 0));
  }

  /**
   * Total volume (sum of groups)
   */
  get volume(): CubicMeters {
    return cubicMeters(this.groups.reduce((sum, group) => sum + (group.volume as number), 0));
  }

  /**
   * Add a thermal group to this zone
   */
  addGroup(group: ThermalGroup): void {
    if (group.zoneId !== this.id) {
      throw new Error(`Group ${group.id} references different zone ${group.zoneId}`);
    }
    this.groups.push(group);
  }

  /**
   * Get default heating setpoint based on usage type
   * Source: Conventional scenarios
   */
  getDefaultHeatingSetpoint(): number {
    switch (this.usage) {
      case UsageType.SINGLE_FAMILY_HOUSE:
      case UsageType.COLLECTIVE_HOUSING:
        return 19; // °C - occupation setpoint
      case UsageType.OFFICE:
        return 19; // °C - occupation setpoint
      case UsageType.PRIMARY_EDUCATION:
      case UsageType.SECONDARY_EDUCATION_DAY:
        return 19; // °C - occupation setpoint
      default:
        return 19; // °C - default
    }
  }

  /**
   * Get default cooling setpoint based on usage type
   */
  getDefaultCoolingSetpoint(): number {
    switch (this.usage) {
      case UsageType.SINGLE_FAMILY_HOUSE:
      case UsageType.COLLECTIVE_HOUSING:
        return 28; // °C - if cooling present
      case UsageType.OFFICE:
        return 26; // °C - typical office
      default:
        return 28; // °C - default
    }
  }
}

/**
 * Building implementation
 */
export class BuildingImpl implements Building {
  id: string;
  name: string;
  location: Location;
  zones: Zone[];
  envelope: Envelope;
  noiseZone: BuildingBayNoiseExposure;
  constructionYear?: number;
  regulatoryReferenceSurface?: RegulatoryReferenceSurface;

  constructor(params: {
    id: string;
    name: string;
    location: Location;
    zones?: Zone[];
    envelope: Envelope;
    noiseZone: BuildingBayNoiseExposure;
    constructionYear?: number;
    regulatoryReferenceSurface?: RegulatoryReferenceSurface;
  }) {
    this.id = params.id;
    this.name = params.name;
    this.location = params.location;
    this.zones = params.zones || [];
    this.envelope = params.envelope;
    this.noiseZone = params.noiseZone;
    this.constructionYear = params.constructionYear;
    this.regulatoryReferenceSurface = params.regulatoryReferenceSurface;

    // Validate location
    this.validateLocation();
    this.validateNoiseZone();
    this.validateSurventilationTraversance();
  }

  /**
   * Total heated floor area (SHON RT)
   * Only includes heated zones
   */
  get heatedFloorArea(): SquareMeters {
    return squareMeters(
      this.zones
        .filter((zone) => zone.isHeated)
        .reduce((sum, zone) => sum + (zone.area as number), 0)
    );
  }

  /**
   * Total useful floor area (all zones)
   */
  get usefulFloorArea(): SquareMeters {
    return squareMeters(this.zones.reduce((sum, zone) => sum + (zone.area as number), 0));
  }

  /**
   * Add a zone to the building
   */
  addZone(zone: Zone): void {
    this.zones.push(zone);
  }

  /**
   * Get all thermal groups across all zones
   */
  getAllGroups(): ThermalGroup[] {
    return this.zones.flatMap((zone) => zone.groups);
  }

  /**
   * Get a specific group by ID
   */
  getGroupById(groupId: string): ThermalGroup | undefined {
    for (const zone of this.zones) {
      const group = zone.groups.find((g) => g.id === groupId);
      if (group) return group;
    }
    return undefined;
  }

  /**
   * Validate location data
   */
  private validateLocation(): void {
    if (!Object.values(ClimateZone).includes(this.location.climateZone as ClimateZone)) {
      throw new Error(`Invalid climate zone: ${this.location.climateZone}.`);
    }
    const issue = buildingSiteIssue(this.location);
    if (issue !== undefined) throw new Error(issue.message);
  }

  private validateNoiseZone(): void {
    resolveBayOpeningNoiseExposure(this);
  }

  private validateSurventilationTraversance(): void {
    for (const zone of this.zones) {
      for (const group of zone.groups) {
        resolveSurventilationTraversant(zone.usage, group);
        resolveOpeningStackHeight(zone.usage, group);
      }
    }
  }

  /**
   * Validate building integrity
   */
  validate(): string[] {
    const errors: string[] = [];

    // Check zones
    if (this.zones.length === 0) {
      errors.push('Building must have at least one zone');
    }

    // Check groups
    const totalGroups = this.getAllGroups().length;
    if (totalGroups === 0) {
      errors.push('Building must have at least one thermal group');
    }

    // Check envelope components reference valid groups
    const groupIds = new Set(this.getAllGroups().map((g) => g.id));

    // Check walls
    for (const wall of this.envelope.walls) {
      if (!groupIds.has(wall.groupId)) {
        errors.push(`Wall ${wall.id} references unknown group ${wall.groupId}`);
      }
    }

    // Check windows
    for (const window of this.envelope.windows) {
      if (!groupIds.has(window.groupId)) {
        errors.push(`Window ${window.id} references unknown group ${window.groupId}`);
      }
    }

    // Add more validation as needed...

    return errors;
  }
}

/**
 * Create a thermal group with an explicit daily-inertia declaration.
 */
export function createThermalGroup(params: {
  id: string;
  name: string;
  area: SquareMeters;
  height: number;
  zoneId: string;
  /** Annexe III §5.21 Table 52: explicit Type_inertie_quo, integer 0–5. */
  inertiaClass: InertiaClass;
  /** §5.21.3.3: Amq_surf/Cmq_surf required for CUSTOM, excluded for classes 1–5. */
  customInertia?: ThermalGroup['customInertia'];
  surventilationTraversant?: boolean;
  openingStackHeight: NonNullable<ThermalGroup['openingStackHeight']>;
}): ThermalGroup {
  // Validate required parameters
  if (!params.id || !params.name || !params.zoneId) {
    throw new Error('id, name, and zoneId are required for ThermalGroup');
  }

  if (typeof params.area !== 'number' || params.area <= 0 || !isFinite(params.area)) {
    throw new Error(`Invalid area: ${params.area}. Must be a positive finite number.`);
  }

  if (typeof params.height !== 'number' || params.height <= 0 || !isFinite(params.height)) {
    throw new Error(`Invalid height: ${params.height}. Must be a positive finite number.`);
  }

  // Reasonable bounds check for height (0.5m to 20m)
  if (params.height < 0.5 || params.height > 20) {
    throw new Error(`Height ${params.height}m out of reasonable range [0.5, 20]`);
  }

  if (!Number.isInteger(params.inertiaClass) ||
      params.inertiaClass < InertiaClass.CUSTOM || params.inertiaClass > InertiaClass.VERY_HEAVY) {
    throw new Error(`Thermal group '${params.id}' requires explicit inertiaClass (Type_inertie_quo), integer 0–5; received ${String(params.inertiaClass)}.`);
  }
  if (params.customInertia !== undefined &&
      (typeof params.customInertia !== 'object' || params.customInertia === null || Array.isArray(params.customInertia) ||
       typeof params.customInertia.Amq_surf !== 'number' || typeof params.customInertia.Cmq_surf !== 'number')) {
    throw new Error(`Thermal group '${params.id}' customInertia must declare Amq_surf and Cmq_surf as numbers.`);
  }
  // ✅ Annexe III §5.21.3.3: class 0 consumes the authored pair; classes 1–5
  // consume Table 53. Reuse the same gate as heat transfer, capacity and solar.
  resolveGroupDailyInertia(params);

  const group: ThermalGroup = {
    id: params.id,
    name: params.name,
    area: squareMeters(params.area),
    volume: cubicMeters(params.area * params.height),
    height: meters(params.height),
    heatingSetpoint: celsius(19), // Initial value before applying zone setpoints.
    coolingSetpoint: celsius(28),
    inertiaClass: params.inertiaClass,
    ...(params.customInertia === undefined ? {} : { customInertia: params.customInertia }),
    zoneId: params.zoneId,
    openingStackHeight: params.openingStackHeight,
  };

  if (params.surventilationTraversant !== undefined) {
    group.surventilationTraversant = params.surventilationTraversant;
  }

  return group;
}

/**
 * 🔧 The building constructor's engineering upper bound on the site altitude. Not a source value: Annexe III §3.1.2 Tableau 1 gives
 * « Alt | Altitude du projet | m | 0 | - | - » (A 892), a minimum of 0 and no maximum. Relaxing or documenting it is a
 * separate decision.
 */
export const MAX_SITE_ALTITUDE_M = 2000;

/** The one location operand a site check found absent or malformed, with the message the caller reports. */
export interface BuildingSiteIssue {
  readonly operand: 'department' | 'altitude';
  readonly missing: boolean;
  readonly message: string;
}

/**
 * The site operands every building needs, checked without throwing. Annexe III §3.1.3 requires a department and an altitude
 * (the department table and the altitude correction, A 955–985; Alt has minimum 0, A 892). The admitted forms beyond that are
 * engineering bounds of the building constructor, not §3.1.3: a 2- or 3-character department code and an altitude of at most
 * `MAX_SITE_ALTITUDE_M`. The altitude must be finite. Both the constructor
 * and the residential input checks use this function to identify invalid site data.
 */
export function buildingSiteIssue(location: { readonly department?: unknown; readonly altitude?: unknown } | undefined):
  BuildingSiteIssue | undefined {
  const department = location?.department, altitude = location?.altitude;
  if (department === undefined || department === null) {
    return { operand: 'department', missing: true, message: 'Declare the building\'s department (Annexe III §3.1.3).' };
  }
  if (typeof department !== 'string' || (department.length !== 2 && department.length !== 3)) {
    return { operand: 'department', missing: false,
      message: `Invalid department code: ${String(department)}; the building constructor admits a 2- or 3-character code (engineering bound).` };
  }
  if (altitude === undefined || altitude === null) {
    return { operand: 'altitude', missing: true, message: 'Declare the building\'s altitude (Annexe III §3.1.3).' };
  }
  if (typeof altitude !== 'number' || !Number.isFinite(altitude) || altitude < 0 || altitude > MAX_SITE_ALTITUDE_M) {
    return { operand: 'altitude', missing: false,
      message: `Invalid altitude: ${String(altitude)}. Must be a finite number of metres, at least 0 (A 892) and at most ` +
        `${MAX_SITE_ALTITUDE_M} m (engineering bound of the building constructor).` };
  }
  return undefined;
}
