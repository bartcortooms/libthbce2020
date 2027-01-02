/**
 * REQ-023 / AMB-039: explicit-start Th-B moisture and Eq167 pressure of the groups of one zone, of homes, offices or teaching (AMB-470).
 * AMB-078 applies only to a fresh fictitious Hall. A real circulation group
 * has its own RC/water history; a singleton has no Hall or Th-D startup policy.
 */
import { type Building, UsageType, type Zone } from '../core/building/types.js';
import { formatRegulatoryReferenceSurfaceScope, referenceSurfaceSumAllowance, resolveBuildingRegulatoryReferenceSurface } from '../core/building/regulatory-reference-surface.js';
import { SolarizedBufferRuntime } from '../core/building/solarized-buffer-runtime.js';
import { resolveNonSolarizedBufferBays } from '../core/thermal-model/envelope-transmission-adapter.js';
import { CalculationMode } from '../utils/constants.js';
import type { ThermalGroup } from '../core/types.js';
import type { WeatherData } from '../core/climate/types.js';
import { BBIO_CALCULATED_WATER_PROVENANCE, bbioCalculatedWater, calculateBbioMoistureHour,
  type BbioMoisturePrevious, type BbioMoistureHourResult } from '../core/thermal-model/dh-moisture.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import { bufferWindowsOf, type OpeningHypotheses } from '../core/ventilation/opening-hypotheses.js';
import { resolveOpeningStackHeight } from '../core/ventilation/opening-stack-height.js';
import { requireBayOpeningFraction } from '../core/ventilation/bay-opening-fraction.js';
import { prepareInfiltrationGeometry, type CrossingAsEntered, type GroupInfiltrationGeometry, type RoofLeakAtZoneHeight } from '../core/ventilation/infiltration-calculator.js';
import { validateGroupedFixedExteriorAirInlets, type GroupedFixedExteriorAirInlets } from '../core/ventilation/fixed-exterior-inlet.js';
import { validateExteriorAirInlets, validateGroupedPressureRegulatingExteriorAirInlets,
  type ExteriorAirInlets, type ExteriorAirInletsDeclaration,
  type GroupedPressureRegulatingExteriorAirInlets } from '../core/ventilation/exterior-inlet.js';
import { createBbioInternalAirState, createInternalAirState, createInternalAirStateFromPrevious,
  createSupplyAirStateFromExternal, createWeatherExternalAirState,
  densityWithVapour,
} from '../core/ventilation/air-state.js';
import { hasAnalyticalNoExchange, hasNumericalHallResolution, requireZoneMoistAir, solveZoneAirflow, type GroupAirEndpoint, type ZoneAirflowResult } from '../core/ventilation/zone-airflow.js';
import { prepareFictitiousHallTransferFromPreviousHumidity, type FictitiousHallTransfer, type HallDonorThermalEndpoint, type HallReceiverStream } from '../core/ventilation/fictitious-hall.js';
import { resolveAuthoredResidentialBbioVentilationFlows, resolveResidentialBbioVentilationFlows } from '../core/ventilation/residential-bbio-ventilation.js';
import { VentilationCalculator } from '../core/ventilation/ventilation-calculator.js';
import { hasRooms } from '../core/internal-gains/use-scenarios.js';
import { VENTILATION_CONSTANTS, type AirStream, type VentilationResults, type ResidentialBbioVentilationSystemInput, type ResidentialBbioVentilationFlows } from '../core/ventilation/types.js';
import { toAirStateDiagnostic, type AirDensityRule } from '../core/ventilation/air-state.js';
import { CVENT_LOCAL_WIND_CORRECTION } from '../core/solar/gpm-constants.js';
import { celsius, cubicMetersPerHour, getRawValue, kilogramsPerKilogram, metersPerSecond, squareMeters, watts, wattsPerKelvin,
  type KilogramsPerKilogram, type Meters } from '../utils/units.js';
import { homesSharingAir, roomsSharingAir, type ZoneConventions } from './shared-zone-conventions.js';
import type { IntegratedVentilation, SingletonBbioOpeningResult } from './module-integrator.js';
import type { EngineeringAssumptionReport, NaturalVentilationOpeningTrace, NodeTemperatures } from './types.js';

/**
 * REAL currently supports an actual positive-SHAB private circulation group.
 * Each residential group.area is its authored SHAB, including that Hall;
 * their complete sum must match this Building's canonical whole/part SREF.
 * This consistency check cannot establish architectural SHAB eligibility.
 * A communal Hall with zero SHAB still lacks a supported zero-area RC path.
 * In a zone with rooms the Hall is a group like the others, over its useful area (AMB-470).
 */
export interface SharedZoneBbioInput {
  readonly zoneId: string;
  /** NONE requires one group; REAL names one circulation group among at least two. */
  readonly hall: 'FICTITIOUS' | 'NONE' | 'REAL';
  readonly hallGroupId?: string;
  /** REAL in homes only: complete assigned conventional circuits; [] explicitly declares none. With rooms the use fixes the airflow of the Hall too (AMB-470). */
  readonly hallVentilationSystems?: readonly ResidentialBbioVentilationSystemInput[];
  /** One singleton descriptor or a complete multi-group owner inventory; height belongs only to zone geometry. */
  readonly airInlets: 'NONE' | ExteriorAirInletsDeclaration | Omit<GroupedFixedExteriorAirInlets, 'zoneHeight'> |
    Omit<GroupedPressureRegulatingExteriorAirInlets, 'zoneHeight'>;
  /** Table21 h_plancher, signed; site z is the explicit building.location.altitude. */
  readonly floorAboveGround: Meters;
  /** AMB-039 explicit-start engineering policy; endHour0 precedes annual index0 / component endHour1. */
  readonly initialHumidity: readonly { readonly groupId: string; readonly endHour: 0; readonly humidity: KilogramsPerKilogram }[];
}

/** One zone, or a list with an entry for every zone of flats that has several groups. */
export type SharedZoneBbioDeclaration = SharedZoneBbioInput | readonly SharedZoneBbioInput[];

export function sharedZonesOf<T>(declared: T | readonly T[] | undefined): readonly T[] {
  return declared === undefined ? [] : Array.isArray(declared) ? declared as readonly T[] : [declared as T];
}

/** Results in the form of the declaration: a list for a list. */
export function asDeclared<T>(declared: unknown, results: readonly T[]): T | readonly T[] | undefined {
  return Array.isArray(declared) ? results : results[0];
}

/** REQ-023: detached reporting ownership, without physical inputs or starts. */
export type SharedZoneBbioReportingRole = Readonly<Pick<SharedZoneBbioInput, 'zoneId' | 'hall' | 'hallGroupId'>>;

/** Eq174 transport uses the current real Hall temperature and its own previous water. */
export interface RealHallTransfer {
  readonly kind: 'real';
  readonly zoneId: string;
  readonly hour: number;
  readonly groupId: string;
  readonly air: ReturnType<typeof createInternalAirState>;
  readonly donors: readonly HallReceiverStream[];
  readonly receivers: readonly HallReceiverStream[];
  readonly massBalanceResidual: number;
}

/** Only an actually empty inlet list lacks an entering-air mean; no supply means no supply state. */
export type SharedZoneBbioVentilationResults = Omit<VentilationResults, 'equivalentTemperature' | 'supplyAirTemperature' | 'rawFlows'> & {
  equivalentTemperature?: VentilationResults['equivalentTemperature'];
  supplyAirTemperature?: VentilationResults['supplyAirTemperature'];
  rawFlows?: Omit<NonNullable<VentilationResults['rawFlows']>, 'airStates'> & {
    airStates: Pick<NonNullable<VentilationResults['rawFlows']>['airStates'], 'external'> & {
      supply?: NonNullable<VentilationResults['rawFlows']>['airStates']['supply'];
      naturalOpening?: NonNullable<VentilationResults['rawFlows']>['airStates']['naturalOpening'];
    };
  };
};

type SharedZoneIntegratedVentilation = Omit<IntegratedVentilation, 'byGroup'> & {
  byGroup: Map<string, SharedZoneBbioVentilationResults>;
};

interface SharedZoneMechanical {
  readonly groupId: string;
  readonly flows: Pick<ResidentialBbioVentilationFlows, 'supply' | 'extract'>;
  readonly supplyAir?: ReturnType<typeof createSupplyAirStateFromExternal>;
}

export interface SharedZoneBbioGroupHour {
  readonly groupId: string;
  readonly moisture: BbioMoistureHourResult;
  readonly temperatureC: number;
  readonly meanTemperatureC: number;
  /** Actual inter-group entering sensible power at this group's mean air temperature. */
  readonly hallSensibleW: number;
  readonly heatingWh: number;
  readonly coolingWh: number;
  readonly lightingWh: number;
  /** Actual Eqs255/256 opening stream; absent for explicitly fixed-bay routes. */
  readonly naturalOpening?: AirStream & { type: 'natural' };
}
export interface SharedZoneBbioHourResult {
  readonly zoneId: string;
  readonly pressure: ZoneAirflowResult;
  readonly hall: FictitiousHallTransfer | RealHallTransfer | {
    readonly kind: 'absent'; readonly zoneId: string; readonly hour: number;
    /** Unmodified singleton pressure residual, not a transported or allocated mass flow. */
    readonly massBalanceResidual: number;
  };
  readonly groups: readonly SharedZoneBbioGroupHour[];
}
export interface SharedZoneBbioResult {
  readonly zoneId: string;
  readonly completedHours: number;
  readonly finalHumidity: readonly Pick<BbioMoisturePrevious, 'groupId' | 'endHour' | 'humidity'>[];
  readonly annualByGroup: readonly { readonly groupId: string; readonly heatingWh: number; readonly coolingWh: number; readonly lightingWh: number }[];
  /** Only present when transport was omitted at the reported numerical resolution. */
  readonly numericalResolution?: { readonly unresolvedHourCount: number; readonly cumulativeOmittedMassUpperBoundKg: number };
  /** Local Eq130/337 differences along the computed path, not an annual thermal-error bound. */
  readonly hallMixing?: { readonly hoursWithMultipleDonors: number; readonly signedResidualWh: number; readonly absoluteResidualWh: number };
}

export class SharedZoneBbioInputError extends Error {
  readonly name = 'SharedZoneBbioInputError';
}

function requireShared(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(`Shared-zone Bbio: ${message}`);
}
function requireSharedInput(condition: boolean, message: string): asserts condition {
  if (!condition) throw new SharedZoneBbioInputError(`Shared-zone Bbio: ${message}`);
}

/**
 * 📋 AMB-197: one zone of a building as a building of its own. Nothing in Th-B joins two zones. A surface that
 * names no group of the building stays in, so that the checks of the zone refuse it.
 */
function buildingOfZone(building: Building, zoneId: string): Building {
  const zone = building.zones.find(candidate => candidate.id === zoneId);
  if (building.zones.length === 1 || zone === undefined) return building;
  const elsewhere = new Set(building.zones.filter(other => other !== zone).flatMap(other => other.groups.map(group => group.id)));
  const own = <T extends { groupId: string }>(items: readonly T[]) => items.filter(item => !elsewhere.has(item.groupId));
  const { envelope, regulatoryReferenceSurface: whole } = building;
  return { ...building, zones: [zone],
    ...(whole === undefined ? {} : { regulatoryReferenceSurface: { ...whole,
      value: squareMeters(zone.groups.reduce((sum, group) => sum + (group.regulatoryReferenceSurface?.value ?? Number.NaN), 0)) } }),
    envelope: Object.assign(Object.create(Object.getPrototypeOf(envelope)), envelope, { walls: own(envelope.walls), windows: own(envelope.windows),
      floors: own(envelope.floors), roofs: own(envelope.roofs), ...(envelope.vrBoxes === undefined ? {} : { vrBoxes: own(envelope.vrBoxes) }) }) };
}

/** Prepared once; each completed hour owns one real humidity successor per group. */
export class SharedZoneBbioRuntime {
  readonly zone: Zone;
  readonly hasOpeningBays: boolean;
  private readonly openingGroupIds = new Set<string>();
  private readonly geometry: Map<string, GroupInfiltrationGeometry>;
  private readonly humidity = new Map<string, BbioMoisturePrevious>();
  private pendingHour: SharedZoneBbioHour | undefined;
  private readonly totals = new Map<string, { groupId: string; heatingWh: number; coolingWh: number; lightingWh: number }>();
  private readonly floorAboveGround: Meters;
  private readonly siteAltitude: Meters;
  private readonly hall: SharedZoneBbioInput['hall'];
  private readonly hallGroupId: string | undefined;
  private readonly hallFlows: Pick<ResidentialBbioVentilationFlows, 'supply' | 'extract'> | undefined;
  private readonly airInlets: 'none' | ExteriorAirInlets | GroupedFixedExteriorAirInlets | GroupedPressureRegulatingExteriorAirInlets;
  /** What the use of the zone fixes: the air that each group gets, and the water that people give off. */
  private readonly conventions: ZoneConventions;
  private readonly density: AirDensityRule | undefined;
  private completedHours = 0;
  private unresolvedHourCount = 0;
  private cumulativeOmittedMassUpperBoundKg = 0;
  private hoursWithMultipleDonors = 0;
  private signedMixingResidualWh = 0;
  private absoluteMixingResidualWh = 0;

  constructor(whole: Building, input: SharedZoneBbioInput, airBetweenStoreys = false, roofBySlope = false, openingRules?: OpeningHypotheses, densityIn: (zone: Zone) => AirDensityRule | undefined = () => undefined,
    crossing?: CrossingAsEntered, roofLeak?: RoofLeakAtZoneHeight) {
    requireSharedInput(input !== null && typeof input === 'object' && (input.hall === 'FICTITIOUS' || input.hall === 'NONE' || input.hall === 'REAL'),
      'requires explicit FICTITIOUS, NONE or REAL Hall.');
    requireSharedInput(Object.keys(input).every(key => ['zoneId', 'hall', 'hallGroupId', 'hallVentilationSystems', 'airInlets', 'floorAboveGround', 'initialHumidity'].includes(key)),
      'unknown boundary fields cannot introduce Hall memory or another topology.');
    requireSharedInput(whole.zones.length === 1 || input.hall !== 'NONE', 'a zone of one group beside another zone has no declaration of shared air.');
    const building = buildingOfZone(whole, input.zoneId);
    requireSharedInput(building.zones.length === 1 && building.zones[0].id === input.zoneId,
      'requires exactly one complete source zone with matching zoneId; splitting or relabelling zones is unsupported.');
    this.zone = building.zones[0];
    const zone = this.zone;
    this.density = densityIn(zone);
    const withRooms = hasRooms(zone.usage);
    requireSharedInput(!withRooms || (input.hall !== 'NONE' && input.airInlets === 'NONE' && input.hallVentilationSystems === undefined),
      'groups of a building without homes share their air through a FICTITIOUS or REAL Hall, without airInlets or hallVentilationSystems (AMB-470).');
    requireSharedInput((withRooms || zone.usage === UsageType.SINGLE_FAMILY_HOUSE || zone.usage === UsageType.COLLECTIVE_HOUSING) &&
      Array.isArray(zone.groups) && (input.hall === 'NONE' ? zone.groups.length === 1 : zone.groups.length >= 2),
      'NONE Hall requires exactly one ordinary group; FICTITIOUS or REAL Hall requires at least two.');
    this.hall = input.hall;
    requireSharedInput(input.hall === 'REAL' ? typeof input.hallGroupId === 'string' && input.hallGroupId.trim().length > 0 &&
      zone.groups.filter(group => group?.id === input.hallGroupId).length === 1 && (withRooms || Array.isArray(input.hallVentilationSystems))
      : input.hallGroupId === undefined && input.hallVentilationSystems === undefined,
    'REAL Hall requires one actual owned hallGroupId and its explicit complete hallVentilationSystems; other Hall topologies cannot declare them.');
    this.hallGroupId = input.hallGroupId;
    if (input.hall === 'REAL' && !withRooms) {
      const systemIds = new Set<string>();
      let supply = 0, extract = 0;
      // §6.2.2 Min0 and Eqs152/153: explicit empty assignment is an empty
      // sum, not a dummy system, missing flow or permission to reduce hygiene.
      for (const system of input.hallVentilationSystems!) {
        requireSharedInput(system !== null && typeof system === 'object' && !Array.isArray(system) &&
          Object.keys(system).every(key => ['systemId', 'groupId', 'supply', 'extract'].includes(key)) &&
          !systemIds.has(system.systemId), 'Hall conventional systems must have unique owned identities and complete four-flow records.');
        for (const side of [system.supply, system.extract]) requireSharedInput(side !== null && typeof side === 'object' &&
          !Array.isArray(side) && Object.keys(side).every(key => ['base', 'peak'].includes(key)),
        'Hall conventional supply/extract require explicit base and peak fields.');
        let flows: ResidentialBbioVentilationFlows;
        try {
          flows = resolveResidentialBbioVentilationFlows(input.hallGroupId!, [system]);
        } catch (error) {
          throw new SharedZoneBbioInputError(`Shared-zone Bbio Hall conventional input: ${error instanceof Error ? error.message : String(error)}`);
        }
        systemIds.add(flows.systemId);
        supply += flows.supply;
        extract += flows.extract;
      }
      requireSharedInput(Number.isFinite(supply) && supply >= 0 && Number.isFinite(extract) && extract >= 0,
        'Hall conventional supply/extract totals must be finite nonnegative m³/h.');
      this.hallFlows = { supply: cubicMetersPerHour(supply), extract: cubicMetersPerHour(extract) };
    }
    requireSharedInput(zone.infiltrationGeometry !== undefined, 'requires explicit zone.infiltrationGeometry, not an inferred group height.');
    const inlets = input.airInlets;
    if (inlets === 'NONE') this.airInlets = 'none';
    else if (inlets !== null && typeof inlets === 'object' && inlets.kind === 'group-pressure-regulating-exterior') {
      requireSharedInput((input.hall === 'FICTITIOUS' || input.hall === 'REAL') && zone.groups.length >= 2,
        'a complete group-pressure-regulating-exterior inventory requires the actual multi-group Hall source zone.');
      requireSharedInput(Object.keys(inlets).every(key => ['kind', 'usage', 'lowerThresholdPa', 'upperThresholdPa', 'groups'].includes(key)),
        'group pressure-regulating inlet inventory has unknown fields; zone height and module totals are derived from their actual owners.');
      const inletUsage = zone.usage === UsageType.SINGLE_FAMILY_HOUSE ? 'INDIVIDUAL_HOUSE' : 'COLLECTIVE_HOUSING';
      requireSharedInput(inlets.usage === inletUsage, 'group pressure-regulating inlet usage must match the actual source zone.');
      const preparedInlets = { ...inlets, zoneHeight: zone.infiltrationGeometry.hZone };
      try {
        validateGroupedPressureRegulatingExteriorAirInlets(preparedInlets);
      } catch (error) {
        throw new SharedZoneBbioInputError(`Shared-zone Bbio: ${error instanceof Error ? error.message : 'Invalid group pressure-regulating inlet inventory.'}`);
      }
      requireSharedInput(inlets.groups.length === zone.groups.length &&
        inlets.groups.every(owner => zone.groups.some(group => group.id === owner.groupId)),
      'group pressure-regulating inlet inventory must declare every actual source-zone group owner exactly once.');
      this.airInlets = inlets.groups.every(group => group.kind === 'none') ? 'none' : preparedInlets;
    } else if (inlets !== null && typeof inlets === 'object' && inlets.kind === 'group-fixed-exterior') {
      requireSharedInput((input.hall === 'FICTITIOUS' || input.hall === 'REAL') && zone.groups.length >= 2,
        'a complete group-fixed-exterior inventory requires the actual multi-group Hall source zone.');
      requireSharedInput(Object.keys(inlets).every(key => ['kind', 'usage', 'groups'].includes(key)),
        'group fixed inlet inventory has unknown fields; zone height and total module are derived from their actual owners.');
      const inletUsage = zone.usage === UsageType.SINGLE_FAMILY_HOUSE ? 'INDIVIDUAL_HOUSE' : 'COLLECTIVE_HOUSING';
      requireSharedInput(inlets.usage === inletUsage, 'group fixed inlet usage must match the actual source zone.');
      const preparedInlets = { ...inlets, zoneHeight: zone.infiltrationGeometry.hZone };
      try {
        validateGroupedFixedExteriorAirInlets(preparedInlets);
      } catch (error) {
        throw new SharedZoneBbioInputError(`Shared-zone Bbio: ${error instanceof Error ? error.message : 'Invalid group fixed inlet inventory.'}`);
      }
      requireSharedInput(inlets.groups.length === zone.groups.length &&
        inlets.groups.every(owner => zone.groups.some(group => group.id === owner.groupId)),
      'group fixed inlet inventory must declare every actual source-zone group owner exactly once.');
      // If every group declares absence, there is no inlet characteristic
      // to normalize and its total module would be zero.
      this.airInlets = inlets.groups.every(group => group.kind === 'none') ? 'none' : preparedInlets;
    } else {
      requireSharedInput(input.hall === 'NONE' && zone.groups.length === 1 && inlets !== null && typeof inlets === 'object' &&
        (inlets.kind === 'fixed-exterior' || inlets.kind === 'pressure-regulating-exterior'),
      'airInlets requires explicit NONE, fixed-exterior or pressure-regulating-exterior for the NONE singleton, or a complete group-owned inlet inventory for FICTITIOUS/REAL.');
      const allowedFields = inlets.kind === 'fixed-exterior'
        ? ['kind', 'usage', 'groupId', 'module', 'reverseFlowFactor']
        : ['kind', 'usage', 'groupId', 'module', 'highPressureModule', 'reverseFlowFactor', 'lowerThresholdPa', 'upperThresholdPa'];
      requireSharedInput(Object.keys(inlets).every(key => allowedFields.includes(key)),
        `${inlets.kind === 'fixed-exterior' ? 'fixed exterior' : 'pressure-regulating exterior'} inlet descriptor has unknown fields; its height is owned only by zone.infiltrationGeometry.hZone.`);
      const inletUsage = zone.usage === UsageType.SINGLE_FAMILY_HOUSE ? 'INDIVIDUAL_HOUSE' : 'COLLECTIVE_HOUSING';
      requireSharedInput(inlets.groupId === zone.groups[0].id && inlets.usage === inletUsage,
        'fixed exterior inlet group ownership and usage must match the actual singleton.');
      const preparedInlets = { ...inlets, zoneHeight: zone.infiltrationGeometry.hZone };
      try {
        validateExteriorAirInlets(preparedInlets);
      } catch (error) {
        throw new SharedZoneBbioInputError(`Shared-zone Bbio: ${error instanceof Error ? error.message : 'Invalid fixed exterior inlet descriptor.'}`);
      }
      this.airInlets = preparedInlets;
    }
    requireSharedInput(Number.isFinite(input.floorAboveGround) && Number.isFinite(building.location.altitude) && building.location.altitude >= 0,
      'requires a finite signed floorAboveGround and nonnegative physical building.location.altitude.');
    requireSharedInput(!(building.bufferSpaces && building.bufferSpaces.length > 0),
      'non-solarized buffer collections/controllers are outside this shared-zone route.');
    let solarizedOwner: SolarizedBufferRuntime | undefined;
    if (Object.hasOwn(building, 'solarizedBuffers')) {
      // REQ-101: constructor-only declaration/owner validation. No hour or
      // history is advanced here; ModuleIntegrator remains the sole active
      // buffer producer and owns every prepareHour/commit in the annual run.
      try {
        solarizedOwner = new SolarizedBufferRuntime(building, 'TH_B');
      } catch (error) {
        throw new SharedZoneBbioInputError(`Shared-zone Bbio: ${error instanceof Error ? error.message : 'Invalid solarized buffer declaration.'}`);
      }
    }
    // REQ-022/024/028: validate the complete static declaration here too:
    // this runtime can be used before, or independently of, ModuleIntegrator.
    // No controller, buffer air state or additional H/Q stream is produced.
    let nonSolarizedBufferBays: ReturnType<typeof resolveNonSolarizedBufferBays>;
    try {
      nonSolarizedBufferBays = resolveNonSolarizedBufferBays(building, CalculationMode.TH_B,
        id => solarizedOwner?.ownsInterface(id) === true);
    } catch (error) {
      throw new SharedZoneBbioInputError(`Shared-zone Bbio: ${error instanceof Error ? error.message : 'Invalid non-solarized buffer declaration.'}`);
    }
    const nonSolarizedBufferIds = new Set([...nonSolarizedBufferBays.values()].map(boundary => boundary.bufferId));
    const ids = new Set<string>();
    for (const group of zone.groups) {
      requireSharedInput(group !== null && typeof group === 'object' && typeof group.id === 'string' && group.id.trim().length > 0 && !ids.has(group.id) && group.zoneId === zone.id,
        'requires unique real-group identities owned by the source zone.');
      requireSharedInput(Number.isFinite(group.volume) && group.volume > 0 && Number.isFinite(group.area) && group.area > 0,
        `group '${group.id}' requires explicit positive area and volume.`);
      ids.add(group.id);
      if (group.id === this.hallGroupId) requireSharedInput(group.residentialBbioVentilationSystems === undefined,
        `real Hall '${group.id}' must declare conventional assignments only in hallVentilationSystems.`);
      else if (!withRooms) resolveAuthoredResidentialBbioVentilationFlows(group.id, group.residentialBbioVentilationSystems);
      this.totals.set(group.id, { groupId: group.id, heatingWh: 0, coolingWh: 0, lightingWh: 0 });
    }
    const requireBufferInterface = (id: string, groupId: string, declaredBufferId: string | undefined): void => {
      const solarizedId = solarizedOwner?.bufferForInterface(id);
      if (solarizedId !== undefined) {
        requireSharedInput(declaredBufferId === undefined || solarizedId === declaredBufferId,
          `buffer interface '${id}' requires its actual declared solarized owner.`);
        return;
      }
      requireSharedInput(declaredBufferId !== undefined && nonSolarizedBufferIds.has(declaredBufferId),
        `buffer interface '${id}' requires its actual declared solarized owner or a complete same-buffer nonSolarizedBuffer bay owner.`);
      requireSharedInput(ids.has(groupId), `buffer interface '${id}' must belong to an actual source-zone group owner.`);
    };
    for (const wall of building.envelope.walls) {
      if (wall.isInterior === true || wall.bufferSpaceId !== undefined) requireBufferInterface(wall.id, wall.groupId, wall.bufferSpaceId);
    }
    for (const roof of building.envelope.roofs) {
      // Static attics require a declared effective boundary or an owned
      // token. The underAttic flag supplies neither a b factor nor a §5.4 controller.
      if (roof.bufferSpaceId !== undefined && (roof.underAttic !== true ||
          solarizedOwner?.ownsInterface(roof.id) === true || nonSolarizedBufferIds.has(roof.bufferSpaceId))) {
        requireBufferInterface(roof.id, roof.groupId, roof.bufferSpaceId);
      }
    }
    for (const component of [...building.envelope.floors, ...(building.envelope.vrBoxes === undefined ? [] : building.envelope.vrBoxes)]) {
      if (component.bufferSpaceId !== undefined) requireBufferInterface(component.id, component.groupId, component.bufferSpaceId);
    }
    if (this.hall === 'REAL' && !withRooms) {
      // REQ-007: residential Agr is each group's declared SHAB. Compare
      // against the owning part only, without adding communal Hall area.
      let reference: ReturnType<typeof resolveBuildingRegulatoryReferenceSurface>;
      try {
        reference = resolveBuildingRegulatoryReferenceSurface(building);
      } catch (error) {
        throw new SharedZoneBbioInputError(`Shared-zone Bbio REAL reference surface: ${error instanceof Error ? error.message : String(error)}`);
      }
      requireSharedInput(reference.surface.basis === 'SHAB', 'REAL residential Hall requires its canonical SHAB reference surface.');
      const groupAreaSum = zone.groups.reduce((sum, group) => sum + group.area, 0);
      const sref = getRawValue(reference.surface.value);
      requireSharedInput(Number.isFinite(groupAreaSum) && groupAreaSum > 0,
        'REAL owned group SHAB sum must be finite and positive.');
      // 🔧 Binary64 consistency only: N additions and one comparison difference.
      // EPS conservatively bounds unit roundoff EPS/2; the final product is
      // outward-rounded. Subnormal/zero allowances are withheld, so only exact
      // equality passes there. No fixed m² floor, rescaling or inferred SHAB.
      const allowance = referenceSurfaceSumAllowance(groupAreaSum, sref, zone.groups.length);
      requireSharedInput(Math.max(groupAreaSum, sref) - Math.min(groupAreaSum, sref) <= allowance,
        `REAL owned group SHAB sum (${groupAreaSum} m²) must match canonical ${formatRegulatoryReferenceSurfaceScope(reference.surface)} SREF (${sref} m²); group.area must be actual authored residential SHAB, not excluded physical area.`);
    }
    for (const bay of building.envelope.windows) {
      if (nonSolarizedBufferBays.has(bay)) {
        requireSharedInput(ids.has(bay.groupId), `buffer bay '${bay.id}' must belong to an actual source-zone group owner.`);
        requireBayOpeningFraction(bay.aouvMaxFraction, `Shared-zone Bbio bay '${bay.id}'`);
        continue;
      }
      if (bay.buffered === true) requireBufferInterface(bay.id, bay.groupId, undefined);
      // Actual ownership, rather than optional EXTERIOR_AIR optical metadata,
      // excludes an inner bay from the §5.13.1 direct-outdoor opening owner set.
      if (solarizedOwner?.ownsInterface(bay.id) === true) continue;
      if (bay.type === 'door') continue;
      const fraction = requireBayOpeningFraction(bay.aouvMaxFraction, `Shared-zone Bbio bay '${bay.id}'`);
      if (fraction > 0) {
        requireSharedInput(ids.has(bay.groupId), `opening bay '${bay.id}' must belong to an actual source-zone group owner.`);
        this.openingGroupIds.add(bay.groupId);
      }
    }
    for (const group of zone.groups) if (bufferWindowsOf(group, openingRules).length) this.openingGroupIds.add(group.id);
    this.hasOpeningBays = this.openingGroupIds.size > 0;
    requireSharedInput(Array.isArray(input.initialHumidity) && input.initialHumidity.length === zone.groups.length,
      'initialHumidity must supply exactly all real-group endHour0 predecessors (AMB-039).');
    for (const start of input.initialHumidity) {
      requireSharedInput(start !== null && typeof start === 'object' && ids.has(start.groupId) && !this.humidity.has(start.groupId) &&
        start.endHour === 0 && Number.isFinite(start.humidity) && start.humidity >= 0 &&
        Object.keys(start).every(key => ['groupId', 'endHour', 'humidity'].includes(key)),
      'each initial humidity must be finite nonnegative kg/kg, uniquely owned and timestamped endHour0.');
      this.humidity.set(start.groupId, { groupId: start.groupId, endHour: 0, humidity: kilogramsPerKilogram(start.humidity) });
    }
    this.conventions = withRooms ? roomsSharingAir(building) : homesSharingAir(zone, requireSharedInput);
    this.floorAboveGround = input.floorAboveGround;
    this.siteAltitude = building.location.altitude;
    // REQ-023: Table21/Table31 and §13.1.3.3 Eq2393 identify the qualifying
    // group's loss areas, including its actual owned buffer interfaces.
    // Read §5.6.3.1.5's shorter « opaques donnant sur l'extérieur » with that
    // area definition: retain unreduced inner areas once, never buffer outer
    // planes or b-scaled areas. Eqs135–137/161/171 keep outdoor defect donors;
    // neither buffer temperature nor Eq122 buffer airflow is a group stream.
    this.geometry = prepareInfiltrationGeometry(building, 'average', airBetweenStoreys ? 'OWN_HYPOTHESIS:AIR_BETWEEN_STOREYS' : undefined, roofBySlope ? 'OWN_HYPOTHESIS:ROOF_BY_SLOPE' : undefined, crossing, roofLeak);
  }

  beginHour(iteration: number, weather: WeatherData, temperatures: ReadonlyMap<string, NodeTemperatures>, collectControlTrace: boolean,
    openings?: readonly SingletonBbioOpeningResult[]): SharedZoneBbioHour {
    requireShared(iteration === this.completedHours, 'annual index must start at0 and advance contiguously; resume requires unimplemented per-group histories.');
    requireShared(this.pendingHour === undefined, 'the actual pending hour must be committed before beginning another hour.');
    requireShared(openings === undefined || Array.isArray(openings), 'opening results must be an explicit per-owner list.');
    const openingIds = new Set<string>();
    if (openings !== undefined) for (const opening of openings) {
      requireShared(opening !== null && typeof opening === 'object' && this.openingGroupIds.has(opening.groupId) &&
        !openingIds.has(opening.groupId) && opening.hour === iteration && Number.isFinite(opening.flowRate) && opening.flowRate >= 0 &&
        (!collectControlTrace || opening.controlTrace !== undefined),
      'requires one same-hour opening result per actual opening owner; duplicate, foreign and fixed-group streams are unsupported.');
      openingIds.add(opening.groupId);
    }
    requireShared(openingIds.size === this.openingGroupIds.size,
      'requires the same-hour opening result for every actual opening owner.');
    const previous = this.zone.groups.map(group => {
      const water = this.humidity.get(group.id);
      const thermal = temperatures.get(group.id);
      requireShared(water !== undefined && water.endHour === iteration && thermal !== undefined,
        `group '${group.id}' has no actual contiguous humidity/temperature predecessor.`);
      const air = 'humidityProvenance' in water
        ? createBbioInternalAirState(celsius(thermal.interior), water.humidity, this.density)
        : createInternalAirState(celsius(thermal.interior), water.humidity, this.density);
      return { groupId: group.id, endHour: iteration, air };
    });
    const external = createWeatherExternalAirState(weather, this.density);
    const time = scenarioTime(iteration);
    const mechanical: SharedZoneMechanical[] = this.zone.groups.map(group => {
      const flows = group.id === this.hallGroupId && this.hallFlows ? this.hallFlows
        : this.conventions.flowsOf(group, time.dayOfYear, time.hourOfDay);
      const prior = previous.find(endpoint => endpoint.groupId === group.id)!;
      // With no Hall supply there is no supply state or fan power per unit flow.
      if (group.id === this.hallGroupId && flows.supply === 0) return { groupId: group.id, flows };
      const temperature = VentilationCalculator.calculateSupplyTemperature(external.temperature, prior.air.temperature,
        VENTILATION_CONSTANTS.THB_HEAT_RECOVERY_EFFICIENCY);
      return { groupId: group.id, flows, supplyAir: createSupplyAirStateFromExternal(temperature, external) };
    });
    // Source annual iteration0 advances predecessor endHour0 to component endHour1.
    // §5.13.1 excludes opening-bay flow from this Eq167 pressure root.
    const pressure = solveZoneAirflow({ solvePurpose: 'BBIO', zoneId: this.zone.id, hour: iteration + 1,
      hall: this.hall === 'NONE' ? 'none' : this.hall === 'REAL' ? 'real' : 'fictitious',
      ...(this.hall === 'REAL' ? { hallGroupId: this.hallGroupId } : {}), airInlets: this.airInlets,
      siteAltitude: this.siteAltitude, floorAboveGround: this.floorAboveGround, externalAir: external,
      windSpeed: metersPerSecond(CVENT_LOCAL_WIND_CORRECTION * getRawValue(weather.windSpeed)),
      groups: this.zone.groups.map(group => {
        const geometry = this.geometry.get(group.id);
        requireShared(geometry !== undefined, `group '${group.id}' has no prepared leakage geometry.`);
        const own = mechanical.find(item => item.groupId === group.id)!;
        return { geometry, previous: previous.find(endpoint => endpoint.groupId === group.id)!,
          mechanical: own.supplyAir === undefined ? { kind: 'extraction-only' as const, extractFlow: own.flows.extract }
            : { kind: 'explicit' as const, supplyFlow: own.flows.supply, supplyAir: own.supplyAir, extractFlow: own.flows.extract } };
      }) });
    const productionPerArea = this.conventions.waterKgPerSPerM2(time.dayOfYear, time.hourOfDay);
    this.pendingHour = new SharedZoneBbioHour(this.zone, pressure, previous, external, mechanical, productionPerArea, collectControlTrace, openings);
    return this.pendingHour;
  }

  commitHour(result: SharedZoneBbioHourResult): void {
    requireShared(result.zoneId === this.zone.id && result.pressure.zoneId === this.zone.id &&
      result.pressure.hour === this.completedHours + 1 && result.groups.length === this.zone.groups.length &&
      result.hall.zoneId === this.zone.id && result.hall.hour === result.pressure.hour,
      'completed hour must belong to this zone and contain every real-group successor and its Hall.');
    requireShared(this.pendingHour !== undefined, 'completed successors require this runtime’s actual pending hour.');
    this.pendingHour.validateMoistureForCommit(result);
    if (this.hall === 'REAL') {
      requireShared(result.pressure.hall === 'real' && result.pressure.hallGroupId === this.hallGroupId &&
        result.hall.kind === 'real' && result.hall.groupId === this.hallGroupId,
      'completed real Hall must retain the actual declared owner and pressure topology.');
      requireZoneMoistAir(result.hall.air, 'internal');
      const thermal = result.groups.find(group => group.groupId === this.hallGroupId);
      const prior = this.humidity.get(this.hallGroupId!);
      requireShared(thermal !== undefined && prior !== undefined && result.hall.air.temperature === thermal.temperatureC &&
        result.hall.air.humidityRatio === prior.humidity,
      'real Hall transport requires its current RC endpoint and owned previous water, not its successor.');
    }
    const ids = new Set<string>();
    // Validate every owner, endpoint and accumulated value before any humidity
    // or summary is committed. A later group's failure cannot advance a prefix.
    const successors = result.groups.map(group => {
      const total = this.totals.get(group.groupId);
      requireShared(total !== undefined && !ids.has(group.groupId), 'completed group is foreign or duplicated.');
      ids.add(group.groupId);
      const endpoint = group.moisture.endpoint;
      requireShared(endpoint.groupId === group.groupId && endpoint.endHour === result.pressure.hour &&
        Number.isFinite(endpoint.humidity) && endpoint.humidityProvenance === BBIO_CALCULATED_WATER_PROVENANCE &&
        [group.temperatureC, group.meanTemperatureC, group.hallSensibleW, group.heatingWh, group.coolingWh, group.lightingWh].every(Number.isFinite),
      `group '${group.groupId}' has an invalid or mistimed successor.`);
      const nextTotal = { groupId: group.groupId, heatingWh: total.heatingWh + group.heatingWh,
        coolingWh: total.coolingWh + group.coolingWh, lightingWh: total.lightingWh + group.lightingWh };
      requireShared([nextTotal.heatingWh, nextTotal.coolingWh, nextTotal.lightingWh].every(Number.isFinite), 'annual group totals overflowed.');
      return { endpoint: { ...endpoint }, total: nextTotal };
    });
    requireShared(ids.size === this.zone.groups.length, 'completed hour must contain every uniquely owned successor.');
    const resolution = result.pressure.numericalResolution;
    const outward = (bound: number) => bound * (1 + Number.EPSILON);
    const omittedMass = resolution === undefined ? 0 : resolution.groups.reduce((sum, group) =>
      outward(sum + outward(group.omittedMassFlowUpperBound * 3600)), 0);
    const cumulativeOmittedMassUpperBoundKg = resolution === undefined ? this.cumulativeOmittedMassUpperBoundKg
      : outward(this.cumulativeOmittedMassUpperBoundKg + omittedMass);
    requireShared(Number.isFinite(cumulativeOmittedMassUpperBoundKg), 'numerical omission summary overflowed.');
    const mixingResidual = result.hall.kind === 'exchange' ? result.hall.mixingEnthalpyResidualW : undefined;
    // One source hour is one hour: W contributes the same numeric Wh once per
    // cached Hall, independently of how many receivers consumed its mixture.
    const signedMixingResidualWh = mixingResidual === undefined ? this.signedMixingResidualWh : this.signedMixingResidualWh + mixingResidual;
    const absoluteMixingResidualWh = mixingResidual === undefined ? this.absoluteMixingResidualWh : this.absoluteMixingResidualWh + Math.abs(mixingResidual);
    requireShared([signedMixingResidualWh, absoluteMixingResidualWh].every(Number.isFinite), 'Hall mixing summary overflowed.');
    for (const successor of successors) {
      this.humidity.set(successor.endpoint.groupId, successor.endpoint);
      this.totals.set(successor.total.groupId, successor.total);
    }
    this.completedHours++;
    this.pendingHour = undefined;
    if (resolution !== undefined) {
      this.unresolvedHourCount++;
      this.cumulativeOmittedMassUpperBoundKg = cumulativeOmittedMassUpperBoundKg;
    }
    if (mixingResidual !== undefined) {
      this.hoursWithMultipleDonors++;
      this.signedMixingResidualWh = signedMixingResidualWh;
      this.absoluteMixingResidualWh = absoluteMixingResidualWh;
    }
  }

  /** Capture the already validated selected role; this does not gate raw execution. */
  reportingRole(): SharedZoneBbioReportingRole {
    return { zoneId: this.zone.id, hall: this.hall,
      ...(this.hall === 'REAL' ? { hallGroupId: this.hallGroupId! } : {}) };
  }

  result(): SharedZoneBbioResult {
    return { zoneId: this.zone.id, completedHours: this.completedHours,
      finalHumidity: [...this.humidity.values()].map(({ groupId, endHour, humidity }) => ({ groupId, endHour, humidity })),
      annualByGroup: [...this.totals.values()].map(total => ({ ...total })),
      ...(this.unresolvedHourCount === 0 ? {} : { numericalResolution: {
        unresolvedHourCount: this.unresolvedHourCount, cumulativeOmittedMassUpperBoundKg: this.cumulativeOmittedMassUpperBoundKg } }),
      ...(this.hoursWithMultipleDonors === 0 ? {} : { hallMixing: {
        hoursWithMultipleDonors: this.hoursWithMultipleDonors, signedResidualWh: this.signedMixingResidualWh,
        absoluteResidualWh: this.absoluteMixingResidualWh } }) };
  }

  engineeringAssumptions(): readonly EngineeringAssumptionReport[] {
    if (this.hall === 'NONE') return [
      { id: 'AMB-039', authority: 'ENGINEERING_ASSUMPTION', affectedComponents: this.zone.groups.map(group => group.id),
        message: 'Explicit-start singleton Bbio uses its real group’s caller humidity predecessor; the normative annual initializer remains unresolved. The singleton pressure retains its raw numerical residual in opted-in hourly traces, without Hall air or residual mass allocation. No whole-year thermal error bound is claimed.' },
    ];
    if (this.hall === 'REAL') return [
      { id: 'AMB-039', authority: 'ENGINEERING_ASSUMPTION', affectedComponents: this.zone.groups.map(group => group.id),
        message: 'Real-Hall Bbio uses every actual group’s explicit caller humidity predecessor, including the circulation group; the normative annual initializer remains unresolved. Receivers use current Hall RC temperature and its owned previous water (Eq174), retaining the contrary final-water prose. Raw numerical pressure residuals remain unallocated and visible in opted-in hourly traces; no whole-year thermal error bound is claimed.' },
    ];
    return [
      { id: 'AMB-039', authority: 'ENGINEERING_ASSUMPTION', affectedComponents: this.zone.groups.map(group => group.id),
        message: 'Shared-zone Bbio uses every real group’s explicit caller humidity predecessor; the normative annual initializer remains unresolved.' },
      { id: 'AMB-078', authority: 'ENGINEERING_ASSUMPTION', affectedComponents: [this.zone.id],
        message: 'Fictitious Hall is mixed afresh from current flows, previous real-group humidity and current donor thermal endpoints; Eq174 Hall_prev remains contrary evidence. No Hall memory is used.' },
    ];
  }
}

/** One causally ordered hour. Only the runtime commits completed successors. */
export class SharedZoneBbioHour {
  readonly order: readonly string[];
  readonly ventilation: SharedZoneIntegratedVentilation;
  private hall: SharedZoneBbioHourResult['hall'] | undefined;
  private readonly thermal: HallDonorThermalEndpoint[] = [];
  private readonly completed: SharedZoneBbioGroupHour[] = [];
  private readonly calculatedMoisture = new Map<string, BbioMoistureHourResult>();
  private readonly streams = new Map<string, AirStream[]>();
  private readonly naturalOpenings = new Map<string, AirStream & { type: 'natural' }>();
  private readonly noHallTransport: boolean;
  private readonly hallConsumed = new Set<string>();
  private readonly realDonors: HallReceiverStream[] = [];
  private readonly realHallGroupId: string | undefined;

  constructor(private readonly zone: Zone, readonly pressure: ZoneAirflowResult,
    private readonly previous: readonly GroupAirEndpoint[], private readonly external: ReturnType<typeof createWeatherExternalAirState>,
    private readonly mechanical: readonly SharedZoneMechanical[],
    private readonly productionPerArea: number, collectControlTrace: boolean, openings?: readonly SingletonBbioOpeningResult[]) {
    const openingsByGroup = new Map<string, SingletonBbioOpeningResult>();
    requireShared(openings === undefined || Array.isArray(openings), 'opening transport requires an explicit per-owner list.');
    if (openings !== undefined) for (const opening of openings) {
      requireShared(opening !== null && typeof opening === 'object' && pressure.groups.some(group => group.groupId === opening.groupId) &&
        !openingsByGroup.has(opening.groupId) && opening.hour === pressure.hour - 1 && Number.isFinite(opening.flowRate) && opening.flowRate >= 0,
      'opening transport must belong uniquely to an actual source-zone group and the current annual hour.');
      openingsByGroup.set(opening.groupId, opening);
    }
    if (pressure.hall === 'real') {
      requireShared(typeof pressure.hallGroupId === 'string' && zone.groups.length >= 2 &&
        Number.isSafeInteger(pressure.hour) && pressure.hour >= 1 && Number.isFinite(pressure.pibPa) &&
        zone.id === pressure.zoneId && zone.groups.length === pressure.groups.length &&
        new Set(pressure.groups.map(group => group.groupId)).size === zone.groups.length &&
        zone.groups.every(group => pressure.groups.some(flow => flow.groupId === group.id)) &&
        zone.groups.some(group => group.id === pressure.hallGroupId) &&
        pressure.analyticalNoExchange === undefined && pressure.numericalResolution === undefined,
      'real Hall requires its actual group owner and complete pressure records, without a fictitious transport certificate.');
      requireShared(previous.length === zone.groups.length && new Set(previous.map(endpoint => endpoint.groupId)).size === zone.groups.length &&
        mechanical.length === zone.groups.length && new Set(mechanical.map(item => item.groupId)).size === zone.groups.length,
      'real Hall needs every uniquely owned predecessor and conventional mechanical input.');
      requireZoneMoistAir(external, 'external');
      for (const flow of pressure.groups) {
        const prior = previous.find(endpoint => endpoint.groupId === flow.groupId);
        const own = mechanical.find(item => item.groupId === flow.groupId);
        requireShared(prior !== undefined && prior.endHour === pressure.hour - 1 && own !== undefined &&
          [own.flows.supply, own.flows.extract].every(value => Number.isFinite(value) && value >= 0),
        'real Hall needs each actual h-1 predecessor and finite nonnegative mechanical volumes.');
        requireZoneMoistAir(prior.air, 'internal');
        if (own.flows.supply > 0) {
          requireShared(own.supplyAir !== undefined, 'positive conventional supply requires its actual outlet state.');
          requireZoneMoistAir(own.supplyAir, 'supply');
        }
        const rawHall = -(flow.components.reduce((sum, part) => sum + part.massFlow, 0) +
          flow.passiveInlets.reduce((sum, part) => sum + part.massFlow, 0) + flow.supplyMassFlow + flow.extractMassFlow);
        requireShared(Number.isFinite(rawHall) && rawHall === flow.hallMassFlow &&
          Number.isFinite(flow.supplyMassFlow) && flow.supplyMassFlow >= 0 && Number.isFinite(flow.extractMassFlow) && flow.extractMassFlow <= 0 &&
          (own.flows.supply === 0 ? flow.supplyMassFlow === 0 : flow.supplyMassFlow > 0),
        'real Hall must preserve the actual signed Eq168 component accounting.');
      }
      requireShared(Number.isFinite(pressure.massBalanceResidual) &&
        pressure.massBalanceResidual === -pressure.groups.reduce((sum, flow) => sum + flow.hallMassFlow, 0),
      'real Hall must preserve the actual Eq167 pressure residual without allocation.');
      this.realHallGroupId = pressure.hallGroupId;
      this.noHallTransport = false;
      const ordinary = pressure.groups.filter(group => group.groupId !== this.realHallGroupId);
      // §5.5.3.2: the physical Hall is never its own donor/receiver. Its own
      // exterior/system net can source or absorb exchange without both sides.
      this.order = [...ordinary.filter(group => group.hallMassFlow <= 0).map(group => group.groupId),
        this.realHallGroupId, ...ordinary.filter(group => group.hallMassFlow > 0).map(group => group.groupId)];
    } else if (pressure.hall === 'none') {
      requireShared(zone.groups.length === 1 && pressure.groups.length === 1 && pressure.groups[0].groupId === zone.groups[0].id &&
        pressure.analyticalNoExchange === undefined && pressure.numericalResolution === undefined,
      'absent Hall requires the actual singleton and no inter-group witness.');
      this.noHallTransport = true;
      this.order = [pressure.groups[0].groupId];
      this.hall = { kind: 'absent', zoneId: pressure.zoneId, hour: pressure.hour, massBalanceResidual: pressure.massBalanceResidual };
    } else {
      this.noHallTransport = hasNumericalHallResolution(pressure) || hasAnalyticalNoExchange(pressure);
      const donors = this.noHallTransport ? [] : pressure.groups.filter(group => group.hallMassFlow < 0);
      const receivers = this.noHallTransport ? [] : pressure.groups.filter(group => group.hallMassFlow > 0);
      requireShared((donors.length === 0 && receivers.length === 0) || (donors.length > 0 && receivers.length > 0),
        `Hall has no resolved donor/receiver pair; the unallocated pressure residual is ${pressure.massBalanceResidual}kg/s.`);
      this.order = this.noHallTransport ? pressure.groups.map(group => group.groupId)
        : [...donors, ...pressure.groups.filter(group => group.hallMassFlow === 0), ...receivers].map(group => group.groupId);
      if (donors.length === 0) this.hall = prepareFictitiousHallTransferFromPreviousHumidity(pressure, previous, []);
    }
    this.ventilation = { byGroup: new Map(), totalHourlyAirRenewalCoefficient: wattsPerKelvin(0),
      totalExteriorReferencedAirRenewalCoefficient: wattsPerKelvin(0), totalConventionalBbioHventCoefficient: wattsPerKelvin(0) };
    if (collectControlTrace) {
      const traces = new Map<string, NaturalVentilationOpeningTrace>();
      for (const group of zone.groups) {
        const opening = openingsByGroup.get(group.id);
        traces.set(group.id, opening !== undefined && opening.controlTrace !== undefined ? opening.controlTrace : {
          openingStackHeightM: resolveOpeningStackHeight(zone.usage, group), naturalVentilationFlow: cubicMetersPerHour(0),
          bayOpenings: [], aouvRequested: squareMeters(0), aouvTotal: squareMeters(0), pmCapHitCount: 0,
        });
      }
      this.ventilation.controlTraceByGroup = traces;
    }
    for (const flow of pressure.groups) {
      const own = mechanical.find(item => item.groupId === flow.groupId)!;
      const prior = previous.find(endpoint => endpoint.groupId === flow.groupId)!;
      const entering = flow.components.filter(component => component.massFlow > 0);
      const infiltration = cubicMetersPerHour(entering.reduce((sum, component) => sum + component.volumeFlow, 0));
      const opening = openingsByGroup.get(flow.groupId);
      // Eqs255/256: this owner's dry-density outdoor opening stream enters
      // its heat balance and Eq831/834 once, independently of the Hall mass.
      const natural = opening === undefined ? undefined : VentilationCalculator.createNaturalOpeningStream(opening.flowRate, external);
      if (natural !== undefined) this.naturalOpenings.set(flow.groupId, natural);
      // Eq171 groups positive exterior inlet/leakage streams at outdoor T/w.
      // Pressure retains their distinct signed records; raw infiltrationFlow
      // below continues to describe defects only, not the passive inlet law.
      const passiveStreams: AirStream[] = flow.passiveInlets.filter(part => part.massFlow > 0).map(part => ({
        type: 'infiltration', flowRate: cubicMetersPerHour(part.volumeFlow), massFlow: part.massFlow,
        temperature: external.temperature, humidityRatio: external.humidityRatio, airState: external,
      }));
      const streams: AirStream[] = [
        ...(own.supplyAir === undefined ? [] : [{ type: 'mechanical' as const, flowRate: own.flows.supply, massFlow: flow.supplyMassFlow,
          temperature: own.supplyAir.temperature, humidityRatio: own.supplyAir.humidityRatio, airState: own.supplyAir }]),
        ...(natural === undefined ? [] : [natural]),
        ...entering.map(component => ({ type: 'infiltration' as const, flowRate: cubicMetersPerHour(component.volumeFlow),
          massFlow: component.massFlow, temperature: external.temperature, humidityRatio: external.humidityRatio, airState: external })),
        ...passiveStreams,
      ];
      if (this.realHallGroupId !== undefined) {
        // Stage the complete list before any Eq338 division, including Hall
        // donors which only exist after their current RC endpoints are solved.
        this.streams.set(flow.groupId, streams.filter(stream => stream.massFlow > 0));
        continue;
      }
      let base = VentilationCalculator.calculateThBVentilation(own.flows, external, prior.air.temperature,
        { natural: natural === undefined ? cubicMetersPerHour(0) : natural.flowRate, infiltration });
      if (passiveStreams.length > 0) {
        const passiveMass = passiveStreams.reduce((sum, stream) => sum + stream.massFlow, 0);
        const passiveCapacity = passiveMass * (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT +
          VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * external.humidityRatio);
        // Eqs333–338: exterior passive air bypasses the conventional exchanger.
        // The same actual positive masses are consumed once by Eq831/834.
        base = { ...base,
          hourlyAirRenewalCoefficient: wattsPerKelvin(base.hourlyAirRenewalCoefficient + passiveCapacity),
          exteriorReferencedAirRenewalCoefficient: wattsPerKelvin(base.exteriorReferencedAirRenewalCoefficient + passiveCapacity),
          massFlow: base.massFlow + passiveMass, totalMassFlow: base.totalMassFlow + passiveMass,
          equivalentTemperature: VentilationCalculator.calculateEquivalentTemperature(streams),
          enthalpyFlow: watts(streams.reduce((sum, stream) => sum + stream.massFlow *
            (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT + VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * stream.humidityRatio) *
            (stream.temperature - prior.air.temperature), 0)),
        };
      }
      this.ventilation.byGroup.set(flow.groupId, base);
      this.streams.set(flow.groupId, streams);
    }
  }

  ventilationForGroup(groupId: string): SharedZoneBbioVentilationResults {
    requireShared(this.order[this.completed.length] === groupId, 'thermal groups must execute in the actual donor/Hall/receiver order.');
    const flow = this.pressure.groups.find(group => group.groupId === groupId)!;
    if (this.realHallGroupId !== undefined) {
      const streams = this.streams.get(groupId)!;
      if (groupId === this.realHallGroupId) {
        requireShared(!this.hallConsumed.has(groupId), 'the real Hall cannot consume its donor streams more than once.');
        for (const donor of this.pressure.groups.filter(group => group.groupId !== groupId && group.hallMassFlow < 0)) {
          const thermal = this.thermal.find(endpoint => endpoint.groupId === donor.groupId);
          const prior = this.previous.find(endpoint => endpoint.groupId === donor.groupId)!;
          requireShared(thermal !== undefined && thermal.endHour === this.pressure.hour,
            `real Hall donor '${donor.groupId}' requires its current RC endpoint before Hall evaluation.`);
          const air = createInternalAirStateFromPrevious(thermal.temperature, prior.air);
          const incoming = this.realStream(donor.groupId, -donor.hallMassFlow, air);
          this.realDonors.push(incoming);
          streams.push(incoming.stream);
        }
        this.hallConsumed.add(groupId);
      } else if (flow.hallMassFlow > 0) {
        requireShared(!this.hallConsumed.has(groupId) && this.hall?.kind === 'real',
          'a real-Hall receiver requires the completed Hall RC endpoint and consumes it once.');
        const incoming = this.hall.receivers.find(receiver => receiver.groupId === groupId);
        requireShared(incoming !== undefined, 'receiver has no owned actual Hall stream.');
        streams.push(incoming.stream);
        this.hallConsumed.add(groupId);
      }
      const result = this.realVentilation(groupId);
      this.ventilation.byGroup.set(groupId, result);
      return result;
    }
    const base = this.ventilation.byGroup.get(groupId)!;
    if (this.noHallTransport || flow.hallMassFlow <= 0) return base;
    requireShared(!this.hallConsumed.has(groupId), 'a receiver cannot consume its Hall stream more than once.');
    if (this.hall === undefined) this.hall = prepareFictitiousHallTransferFromPreviousHumidity(this.pressure, this.previous, this.thermal);
    requireShared(this.hall.kind === 'exchange', 'receiver requires the actual current donor mixture.');
    const incoming = this.hall.receivers.find(receiver => receiver.groupId === groupId);
    requireShared(incoming !== undefined, 'receiver has no owned Hall stream.');
    const streams = this.streams.get(groupId)!;
    streams.push(incoming.stream);
    this.hallConsumed.add(groupId);
    const hgei = wattsPerKelvin(base.hourlyAirRenewalCoefficient + incoming.heatCapacityFlow);
    const equivalentTemperature = VentilationCalculator.calculateEquivalentTemperature(streams);
    const prior = this.previous.find(endpoint => endpoint.groupId === groupId)!;
    const enthalpyFlow = streams.reduce((sum, stream) => sum + stream.massFlow *
      (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT + VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * stream.humidityRatio) *
      (stream.temperature - prior.air.temperature), 0);
    const result = { ...base, hourlyAirRenewalCoefficient: hgei,
      exteriorReferencedAirRenewalCoefficient: wattsPerKelvin(base.exteriorReferencedAirRenewalCoefficient + incoming.heatCapacityFlow),
      massFlow: base.massFlow + incoming.stream.massFlow, totalMassFlow: base.totalMassFlow + incoming.stream.massFlow,
      equivalentTemperature, enthalpyFlow: watts(enthalpyFlow) };
    this.ventilation.byGroup.set(groupId, result);
    return result;
  }

  recordGroup(group: ThermalGroup, temperatureC: number, meanTemperatureC: number, heatingWh: number, coolingWh: number, lightingWh: number): void {
    requireShared(this.order[this.completed.length] === group.id, 'duplicate or out-of-order group successor.');
    const flow = this.pressure.groups.find(item => item.groupId === group.id)!;
    requireShared(group.id === this.realHallGroupId ? this.hallConsumed.has(group.id)
      : this.noHallTransport || flow.hallMassFlow <= 0 || this.hallConsumed.has(group.id),
      'a receiver must consume its actual Hall stream before producing its successor.');
    const prior = this.previous.find(endpoint => endpoint.groupId === group.id)!;
    const streams = this.streams.get(group.id)!;
    const previous: BbioMoisturePrevious = prior.air.humidityRatioProvenance === BBIO_CALCULATED_WATER_PROVENANCE
      ? { groupId: group.id, endHour: prior.endHour, humidity: bbioCalculatedWater(getRawValue(prior.air.humidityRatio)),
        humidityProvenance: BBIO_CALCULATED_WATER_PROVENANCE }
      : { groupId: group.id, endHour: prior.endHour, humidity: kilogramsPerKilogram(getRawValue(prior.air.humidityRatio)) };
    const moisture = calculateBbioMoistureHour({ groupId: group.id, endHour: this.pressure.hour, previous,
      volume: group.volume, previousAirDensity: densityWithVapour(prior.air), dehumidification: 'NONE',
      inlets: streams.map((stream, index) => ({ id: `${stream.type}-${index}`, massFlowKgPerS: stream.massFlow, humidityKgPerKg: stream.humidityRatio })),
      internalProductionKgPerS: this.productionPerArea * group.area });
    // Detached before finish exposes the result. A matching owner/tag alone
    // must not authorize a different (positive or negative) successor/account.
    this.calculatedMoisture.set(group.id, { ...moisture, endpoint: { ...moisture.endpoint } });
    const hallSensibleW = streams.filter(stream => stream.type === 'hall').reduce((sum, stream) => sum + stream.massFlow *
      (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT + VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * stream.humidityRatio) *
      (stream.temperature - meanTemperatureC), 0);
    const naturalOpening = this.naturalOpenings.get(group.id);
    this.completed.push({ groupId: group.id, moisture, temperatureC, meanTemperatureC, hallSensibleW, heatingWh, coolingWh, lightingWh,
      ...(naturalOpening === undefined ? {} : { naturalOpening }) });
    if (group.id === this.realHallGroupId) {
      const air = createInternalAirStateFromPrevious(celsius(temperatureC), prior.air);
      const receivers = this.pressure.groups.filter(receiver => receiver.groupId !== group.id && receiver.hallMassFlow > 0)
        .map(receiver => this.realStream(receiver.groupId, receiver.hallMassFlow, air));
      this.hall = { kind: 'real', zoneId: this.zone.id, hour: this.pressure.hour, groupId: group.id, air,
        donors: [...this.realDonors], receivers, massBalanceResidual: this.pressure.massBalanceResidual };
    } else if (!this.noHallTransport && flow.hallMassFlow < 0) {
      this.thermal.push({ groupId: group.id, endHour: this.pressure.hour, temperature: celsius(temperatureC) });
    }
  }

  /** Validate semantic clones against this actual hour before the runtime writes any owner. */
  validateMoistureForCommit(result: SharedZoneBbioHourResult): void {
    requireShared(this.completed.length === this.zone.groups.length && this.calculatedMoisture.size === this.zone.groups.length,
      'completed successors require every actual pending moisture calculation.');
    const ids = new Set<string>();
    for (const group of result.groups) {
      const expected = this.calculatedMoisture.get(group.groupId);
      const actual = group.moisture;
      requireShared(expected !== undefined && !ids.has(group.groupId) &&
        actual?.endpoint?.groupId === expected.endpoint.groupId && actual.endpoint.endHour === expected.endpoint.endHour &&
        actual.endpoint.humidity === expected.endpoint.humidity && actual.endpoint.humidityProvenance === expected.endpoint.humidityProvenance &&
        actual.meanHumidity === expected.meanHumidity && actual.incomingWaterKg === expected.incomingWaterKg &&
        actual.internalWaterKg === expected.internalWaterKg && actual.outgoingWaterKg === expected.outgoingWaterKg &&
        actual.storedWaterChangeKg === expected.storedWaterChangeKg,
      'invalid or mistimed owned moisture successor: it must retain the actual pending calculation and all water accounting.');
      ids.add(group.groupId);
    }
    requireShared(ids.size === this.zone.groups.length, 'completed moisture successors must retain every unique actual owner.');
  }

  private realStream(groupId: string, massFlow: number, air: ReturnType<typeof createInternalAirState>): HallReceiverStream {
    const flowRate = cubicMetersPerHour(3600 * massFlow / getRawValue(air.density));
    const heatCapacityFlow = wattsPerKelvin(massFlow * (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT +
      VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * getRawValue(air.humidityRatio)));
    requireShared([massFlow, flowRate, heatCapacityFlow].every(value => Number.isFinite(value) && value > 0),
      `real Hall stream '${groupId}' must retain its positive mass, volume and heat-capacity flow without underflow.`);
    return { groupId, heatCapacityFlow, stream: { type: 'hall', massFlow, flowRate,
      temperature: air.temperature, humidityRatio: air.humidityRatio, airState: air } };
  }

  /** Eqs333–338 over the complete actual stream list; the empty mean stays absent. */
  private realVentilation(groupId: string): SharedZoneBbioVentilationResults {
    const own = this.mechanical.find(item => item.groupId === groupId)!;
    const prior = this.previous.find(endpoint => endpoint.groupId === groupId)!;
    const flow = this.pressure.groups.find(group => group.groupId === groupId)!;
    const streams = this.streams.get(groupId)!;
    let capacity = 0, exteriorCapacity = 0, totalMass = 0, enthalpy = 0;
    for (const stream of streams) {
      const limb = stream.massFlow * (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT +
        VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * getRawValue(stream.humidityRatio));
      requireShared(Number.isFinite(limb) && limb > 0, 'actual entering streams require positive finite heat-capacity flow.');
      capacity += limb;
      exteriorCapacity += stream.type === 'mechanical' ? limb * (1 - VENTILATION_CONSTANTS.THB_HEAT_RECOVERY_EFFICIENCY) : limb;
      totalMass += stream.massFlow;
      enthalpy += limb * (stream.temperature - prior.air.temperature);
    }
    requireShared([capacity, exteriorCapacity, totalMass, enthalpy].every(Number.isFinite), 'real Hall entering-air moments overflowed.');
    const natural = this.naturalOpenings.get(groupId);
    const supplyAir = own.flows.supply > 0 ? own.supplyAir : undefined;
    return {
      hourlyAirRenewalCoefficient: wattsPerKelvin(capacity),
      exteriorReferencedAirRenewalCoefficient: wattsPerKelvin(exteriorCapacity),
      conventionalBbioHventCoefficient: VentilationCalculator.calculateConventionalBbioHventCoefficient(own.flows.supply),
      massFlow: totalMass, totalMassFlow: totalMass, enthalpyFlow: watts(enthalpy),
      ...(streams.length === 0 ? {} : { equivalentTemperature: VentilationCalculator.calculateEquivalentTemperature(streams) }),
      ...(supplyAir === undefined ? {} : { supplyAirTemperature: supplyAir.temperature }),
      naturalVentilationFlow: natural === undefined ? cubicMetersPerHour(0) : natural.flowRate,
      rawFlows: {
        mechanicalSupplyFlow: own.flows.supply, mechanicalExtractFlow: own.flows.extract,
        naturalFlow: natural === undefined ? cubicMetersPerHour(0) : natural.flowRate,
        infiltrationFlow: cubicMetersPerHour(flow.components.filter(component => component.massFlow > 0)
          .reduce((sum, component) => sum + component.volumeFlow, 0)),
        heatRecoveryEfficiency: VENTILATION_CONSTANTS.THB_HEAT_RECOVERY_EFFICIENCY,
        airStates: { external: toAirStateDiagnostic(this.external),
          ...(supplyAir === undefined ? {} : { supply: toAirStateDiagnostic(supplyAir) }),
          ...(natural === undefined ? {} : { naturalOpening: toAirStateDiagnostic(natural.airState) }) },
      },
    };
  }

  finish(): SharedZoneBbioHourResult {
    requireShared(this.completed.length === this.zone.groups.length && this.hall !== undefined,
      'hour has not completed every real group and its Hall.');
    // In the order of the zone. With a real Hall the groups are calculated in an order that follows the air of the hour, and another order of the
    // same terms gives another last digit: Eq. 382 would then take more values than its two flows have.
    const values = this.zone.groups.map(group => this.ventilation.byGroup.get(group.id)!);
    this.ventilation.totalHourlyAirRenewalCoefficient = wattsPerKelvin(values.reduce((sum, value) => sum + value.hourlyAirRenewalCoefficient, 0));
    this.ventilation.totalExteriorReferencedAirRenewalCoefficient = wattsPerKelvin(values.reduce((sum, value) => sum + value.exteriorReferencedAirRenewalCoefficient, 0));
    this.ventilation.totalConventionalBbioHventCoefficient = wattsPerKelvin(values.reduce((sum, value) => {
      requireShared(value.conventionalBbioHventCoefficient !== undefined, 'Eq382 coefficient is missing.');
      return sum + value.conventionalBbioHventCoefficient;
    }, 0));
    return { zoneId: this.zone.id, pressure: this.pressure, hall: this.hall, groups: [...this.completed] };
  }
}
