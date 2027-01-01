/** Th-B annual heat, lighting and moisture calculation. */
import { openingHypotheses } from '../core/ventilation/opening-hypotheses.js';
import { BbioAnnualTotals } from './bbio-annual-totals.js';
import { balanceBbioGroup, checkBbioBalance } from './bbio-balance.js';
import { calculateBbioDemand } from './bbio-demand.js';
import { routeBbioGains } from './bbio-gains.js';
import { BbioLedger } from './bbio-ledger.js';
import { initialAirByGroup } from './bbio-start.js';
import type { BbioBayHour, BbioGroupHour, BbioTemperatures } from './bbio-hour.js';
import { BbioNeedsAccumulator, BbioNeedsOutputError, realHallZones, reportBbioNeeds, resolveBbioGroupReferenceSurfaces,
  type GroupHourBbioNeeds } from './bbio-needs.js';
import {
  celsius, getRawValue, hours, joulesPerKelvin, powerTimeToEnergy, seconds, watts, wattsPerKelvin,
} from '../utils/units.js';
import {
  type SimulationConfig, type SimulationResults, type HourlyResults, type NodeTemperatures,
  type EnergyFlows, type HeatingCoolingNeeds, type GroupControlTrace, type BayOpeningTrace,
  SimulationError, SIMULATION_CONSTANTS,
} from './types.js';
import type { ThermalGroup } from '../core/types.js';
import { UsageType, type Zone } from '../core/building/types.js';
import { RegulatoryReferenceSurfaceError, resolveBuildingRegulatoryUsage } from '../core/building/regulatory-reference-surface.js';
import { BuildingPartsBbioInputError, preflightBuildingPartsBbio } from './building-parts-bbio-preflight.js';
import type { BbioBuildingPart, BuildingPartsBbioInput } from './building-parts-bbio.js';
import { resolveGroupDailyInertia } from '../core/building/thermal-inertia.js';
import { createInvariantChecker } from '../validation/invariants/invariant-checker.js';
import {
  reportInvariantViolations,
  withInvariantViolationScope,
} from '../validation/invariants/invariant-violation-log.js';
import { logger } from '../utils/logger.js';
import { RCNetwork3Node, type MeanTemperatures } from '../core/thermal-model/rc-network.js';
import { HeatTransferCalculator } from '../core/thermal-model/heat-transfer.js';
import {
  buildGroupEnvelopeTransmission,
  type AttributedEnvelopeTransmissionComponent,
} from '../core/thermal-model/envelope-transmission-adapter.js';
import type { SeasonalAuthorization } from '../core/seasonal/types.js';
import { scenarioTime } from '../core/calendar/conventional-calendar.js';
import { runningMeanByDay } from '../core/climate/running-mean.js';
import { SeasonAuthorizationThB } from '../core/seasonal/season-authorization-thb.js';
import {
  getThBCoolingSetpointForUsage,
  getThBHeatingSetpointForUsage,
  getThBSeasonSetpointsForUsage,
  isZoneOccupiedForUsage,
  referenceWeekOccupiedHours,
  resolveBuildingScenarioUsage,
  requireConventionalScenarioUsage,
} from '../core/internal-gains/conventional-scenario.js';
import { saisonGpmFromSeasonType } from '../core/solar/gpm-control.js';
import { ModuleIntegrator, type SolarGainResult } from './module-integrator.js';
import { asDeclared, SharedZoneBbioInputError, SharedZoneBbioRuntime, sharedZonesOf, type SharedZoneBbioHour } from './shared-zone-bbio.js';
import { bbioAirDensity, usesBbioRule } from './bbio-comparison.js';
import { OrdinaryBbioMoistureRuntime, OrdinaryBbioHumidityInputError } from './ordinary-bbio-moisture.js';
import { IndicativeAirflowAccumulator, captureGroupIndicativeAirflow,
  type GroupIndicativeAirflowObservation } from './indicative-airflow.js';
import {
  WinterEnvelopeLossAccumulator,
  calculateZoneEnvelopeSurfaceRecaps,
  calculateZoneLinearBridgeLengthRecaps,
  captureGroupEnvelopeSurfaces,
  staticEnvelopeLosses,
  type GroupEnvelopeSurfaceObservation,
  type GroupEnvelopeLossObservation,
} from './winter-envelope-losses.js';

// The shared Th-C and Th-D paths also consume this exact Eq. 361 correction.
export { calculateEq361SurfaceLossFactor } from './bbio-gains.js';

interface GroupSimulationData {
  readonly group: ThermalGroup;
  readonly zone: Zone;
  readonly rcNetwork: RCNetwork3Node;
  temperatures: NodeTemperatures;
}

type AnnualConfig = SimulationConfig & { startHour: 0; endHour: number; timeStep: 3600 };

function nodeTemperatures(
  network: RCNetwork3Node,
  { θi, θs, θmq }: MeanTemperatures,
  exterior: number,
): NodeTemperatures {
  const radiant = network.calculateMeanRadiantTemperature(θs, θi);
  return {
    interior: θi, surface: θs, mass: θmq, exterior,
    operative: network.calculateOperativeTemperature(θi, radiant),
  };
}

function snapshot(t: NodeTemperatures): BbioTemperatures {
  return { airC: t.interior, surfaceC: t.surface, massC: t.mass, operativeC: t.operative };
}

const NO_BAY_OBSERVATIONS: readonly BbioBayHour[] = Object.freeze([]);

/** Both producers visit envelope order. Opening skips fixed and buffer-facing bays.
 * Use the original index to distinguish separate bays with the same label. */
function observedBays(bays: SolarGainResult['bays'], openings: readonly BayOpeningTrace[] | undefined): readonly BbioBayHour[] {
  if (bays === undefined) return NO_BAY_OBSERVATIONS;
  if (openings === undefined) return bays;
  let next = 0;
  for (const opening of openings) {
    while (next < bays.length && bays[next].bayIndex < opening.bayIndex) next++;
    const bay = bays[next++];
    if (bay === undefined || bay.bayIndex !== opening.bayIndex || bay.bayId !== opening.bayId) {
      throw new Error(`Opening observation has no matching solar bay at envelope index ${opening.bayIndex}.`);
    }
    bay.opening = {
      noiseZone: opening.noiseZone, cpr: opening.cpr, rouv: opening.rouv,
      maximumM2: opening.aouvMax, requestedM2: opening.aouvRequested, actualM2: opening.aouvTotal,
    };
  }
  return bays;
}

/**
 * Each invocation creates a new, private trajectory. Neither a successful
 * run nor a failed hour can supply a partial set of predecessors to another
 * run. A shorter endHour simulates a contiguous prefix for inspection.
 */
export class AnnualSimulation {
  private readonly config: AnnualConfig;

  constructor(config: SimulationConfig);
  constructor(input: BuildingPartsBbioInput, part: BbioBuildingPart);
  constructor(input: SimulationConfig | BuildingPartsBbioInput, part?: BbioBuildingPart) {
    let config: SimulationConfig;
    if ('parts' in input) {
      const owned = preflightBuildingPartsBbio(input).find(entry => entry.part === part);
      if (owned === undefined) {
        throw new BuildingPartsBbioInputError('Annual child requires its exact part from the validated complete inventory.');
      }
      config = {
        building: owned.part.building, climateData: input.climateData,
        initialization: owned.part.initialization,
        initialHumidity: owned.part.initialHumidity, sharedZoneBbio: owned.part.sharedZoneBbio,
        comparisonProfile: owned.part.comparisonProfile,
        diagnostics: { ...input.diagnostics, saveDaylight: true },
      };
    } else {
      config = input;
      if (config.building.regulatoryReferenceSurface?.scope?.kind === 'building-part' &&
          resolveBuildingRegulatoryUsage(config.building).residential) {
        throw new BuildingPartsBbioInputError('Residential named-part Bbio requires validated complete-parts execution.');
      }
    }

    const { HOURS_PER_YEAR, SECONDS_PER_HOUR } = SIMULATION_CONSTANTS;
    const { startHour = 0, endHour = HOURS_PER_YEAR - 1, timeStep = SECONDS_PER_HOUR } = config;
    if (startHour !== 0 || timeStep !== SECONDS_PER_HOUR ||
        !Number.isInteger(endHour) || endHour < 0 || endHour >= HOURS_PER_YEAR) {
      throw new RangeError('Th-B requires consecutive 3600-second hours from hour 0 to an integer endHour in [0, 8759].');
    }
    if ('checkpoint' in config) throw new Error('Bbio requires complete starts. Checkpoints are unsupported.');
    if (config.onHour !== undefined && typeof config.onHour !== 'function') {
      throw new TypeError('Bbio onHour must be a synchronous function.');
    }
    this.config = { ...config, startHour, endHour, timeStep };
  }

  async run(): Promise<SimulationResults> {
    return withInvariantViolationScope(
      `Th-B annual simulation, hours 0-${this.config.endHour}`,
      () => new BbioRun(this.config).run()
    );
  }

  /** The first hour alone, with all that is checked before it, and the reports that need no hour: it throws what `run` would. */
  start(): void {
    const run = new BbioRun(this.config);
    run.advance(0);
    run.envelopeReports();
  }
}

type AirRenewal = Parameters<BbioAnnualTotals['recordAnnualVentilation']>[0];
/** The air renewal of the building is the sum of that of its zones. */
function airRenewalOf(parts: readonly AirRenewal[]): AirRenewal {
  if (parts.length === 1) return parts[0];
  const sum = (key: keyof AirRenewal) => wattsPerKelvin(parts.reduce((total, part) => total + (part[key] ?? Number.NaN), 0));
  return { totalHourlyAirRenewalCoefficient: sum('totalHourlyAirRenewalCoefficient'), totalConventionalBbioHventCoefficient: sum('totalConventionalBbioHventCoefficient') };
}

/** All mutable state belongs to this single, contiguous run. */
class BbioRun {
  /** The zones whose groups share their air. The other zones have one group each. */
  private readonly sharedZones: readonly SharedZoneBbioRuntime[];
  private readonly ordinaryZones: readonly Zone[];
  private readonly ordinaryBbioMoisture: OrdinaryBbioMoistureRuntime | undefined;
  private readonly moduleIntegrator: ModuleIntegrator;
  private readonly groups = new Map<string, GroupSimulationData>();
  private readonly thermalGroupIds: ReadonlySet<string>;
  private readonly totals: BbioAnnualTotals;
  private readonly ledger?: BbioLedger;
  private readonly invariantChecker = createInvariantChecker();
  private readonly hourlyResults: HourlyResults[] = [];
  private readonly hourlyDaylightC2?: number[];
  private readonly seasonAuthByGroup = new Map<string, SeasonAuthorizationThB>();
  /**
   * Eqs. 210/295/304 transmission inputs depend only on the group's
   * envelope. Assemble and freeze them on first use for all later hours.
   */
  private readonly groupEnvelopeComponents = new Map<
    string,
    readonly AttributedEnvelopeTransmissionComponent[]
  >();
  /** Eq.2399 observes declared lengths once, independently of psi and buffer b changes. */
  private readonly groupLinearBridgeLengths = new Map<string, readonly number[]>();
  /** Eqs.2388–2392 observe stable owned geometry, before hourly buffer factors. */
  private readonly groupEnvelopeSurfaces = new Map<string, GroupEnvelopeSurfaceObservation>();
  private readonly winterEnvelopeLosses: WinterEnvelopeLossAccumulator;
  private readonly indicativeAirflow: IndicativeAirflowAccumulator;
  private readonly bbioNeeds: BbioNeedsAccumulator;

  private readonly prevHourOperativeByGroup = new Map<string, number>();
  private readonly currentDayMaxByGroup = new Map<string, number>();

  constructor(private readonly config: AnnualConfig) {
    const { building, sharedZoneBbio, initialHumidity } = config;
    const starts = initialAirByGroup(building, config.initialization);
    this.thermalGroupIds = new Set(starts.keys());
    // AMB-039: every group owns its endHour0 water. Selected
    // topologies carry their own starts, independent of fixed temperatures.
    const density = ({ usage }: Zone) => bbioAirDensity(config.comparisonProfile, usage);
    this.sharedZones = sharedZonesOf(sharedZoneBbio).map(shared =>
      new SharedZoneBbioRuntime(building, shared, usesBbioRule(config.comparisonProfile, 'AIR_BETWEEN_STOREYS'), usesBbioRule(config.comparisonProfile, 'ROOF_BY_SLOPE'),
        openingHypotheses(id => usesBbioRule(config.comparisonProfile, id)), density,
        usesBbioRule(config.comparisonProfile, 'CROSSING_AS_ENTERED') ? 'OWN_HYPOTHESIS:CROSSING_AS_ENTERED' : undefined));
    const sharedIds = new Set(this.sharedZones.map(({ zone }) => zone.id));
    if (sharedIds.size !== this.sharedZones.length) throw new SharedZoneBbioInputError('Shared-zone Bbio: declare each zone once.');
    const ordinary = this.ordinaryZones = building.zones.filter(zone => !sharedIds.has(zone.id));
    if (ordinary.length === 0 && initialHumidity !== undefined) {
      throw new OrdinaryBbioHumidityInputError('Selected Bbio owns its starts inside sharedZoneBbio.initialHumidity.');
    }
    if (ordinary.some(zone => zone.groups.length > 1)) {
      throw new Error('Multiple thermal groups in one zone require an explicit sharedZoneBbio declaration.');
    }
    if (ordinary.length > 0) {
      this.ordinaryBbioMoisture = new OrdinaryBbioMoistureRuntime(ordinary, initialHumidity, density);
    }

    const owners = building.zones.flatMap(zone =>
      zone.groups.map(group => ({ groupId: group.id, zoneId: zone.id })));
    this.winterEnvelopeLosses = new WinterEnvelopeLossAccumulator(owners);
    this.indicativeAirflow = new IndicativeAirflowAccumulator(owners);
    this.bbioNeeds = new BbioNeedsAccumulator(building, this.reportingRoles());
    this.totals = new BbioAnnualTotals(resolveBuildingScenarioUsage(building.zones));
    this.moduleIntegrator = new ModuleIntegrator(building, config.climateData, config.ventilationConfig, undefined, undefined,
      config.comparisonProfile);
    if (config.ledger) this.ledger = new BbioLedger(config.ledger);
    if (config.diagnostics?.saveDaylight === true) this.hourlyDaylightC2 = [];

    // REQ-026: §4.6.1 defines the own season for each group; Bbio Eq. 91
    // makes effective authorization equal that SAME group's own authorization.
    const runningMeanC = runningMeanByDay(this.config.climateData.data.map<number>(row => row.temperature), 0);
    for (const zone of this.config.building.zones) {
      const usage = requireConventionalScenarioUsage(zone.usage, `Zone '${zone.id}'`);
      const setpoints = getThBSeasonSetpointsForUsage(usage);
      for (const group of zone.groups) {
        this.seasonAuthByGroup.set(group.id, new SeasonAuthorizationThB({
          areaM2: getRawValue(group.area),
          heatingSetpointC: setpoints.heating, // REQ-004/012/039, AMB-008 unchanged
          coolingSetpointC: setpoints.cooling,
          setpointsAt: iteration => {
            const { dayOfYear, hourOfDay } = scenarioTime(iteration);
            return {
              heating: getThBHeatingSetpointForUsage(usage, dayOfYear, hourOfDay),
              cooling: getThBCoolingSetpointForUsage(usage, dayOfYear, hourOfDay),
            };
          },
          nbHOccRef: referenceWeekOccupiedHours(usage),
          runningMeanC,
          coolingStart: usesBbioRule(this.config.comparisonProfile, 'COOLING_START_THRESHOLD') &&
            (usage === UsageType.SINGLE_FAMILY_HOUSE || usage === UsageType.COLLECTIVE_HOUSING) ? 'OWN_HYPOTHESIS:COOLING_START' : undefined,
          heatingStart: usesBbioRule(this.config.comparisonProfile, 'HEATING_START_SUM') &&
            (usage === UsageType.SINGLE_FAMILY_HOUSE || usage === UsageType.COLLECTIVE_HOUSING) ? 'OWN_HYPOTHESIS:HEATING_START' : undefined,
          seasonHour: usesBbioRule(this.config.comparisonProfile, 'SEASON_AT_8_UTC') ? 'OWN_HYPOTHESIS:SEASON_AT_8_UTC' : undefined,
        }));
      }
    }

    this.initializeThermalModels(starts);
    if (!this.moduleIntegrator.hasSolarizedBuffers()) this.prepareLedger();
  }

  private reportingRoles() {
    return asDeclared(this.config.sharedZoneBbio, this.sharedZones.map(shared => shared.reportingRole()));
  }

  private prepareLedger(): void {
    this.ledger?.prepare(this.config.building.envelope, this.groups.keys(), id => this.groupEnvelopeTransmission(id));
  }

  run(): SimulationResults {
    for (let hour = 0; hour <= this.config.endHour; hour++) this.advance(hour);
    return this.compileResults();
  }

  advance(hour: number): void {
    try {
      this.computeHour(hour);
    } catch (error) {
      if (error instanceof SimulationError) throw error;
      throw new SimulationError(error instanceof Error ? error.message : String(error), hour, error);
    }
  }

  /** The group's envelope transmission inputs, assembled once per run (see groupEnvelopeComponents). */
  private groupEnvelopeTransmission(
    groupId: string
  ): readonly AttributedEnvelopeTransmissionComponent[] {
    if (this.moduleIntegrator.hasSolarizedBuffers()) return this.moduleIntegrator.solarizedEnvelopeComponents(groupId);
    const cached = this.groupEnvelopeComponents.get(groupId);
    if (cached !== undefined) return cached;
    const components = Object.freeze(
      buildGroupEnvelopeTransmission(
        this.config.building.envelope,
        groupId,
        this.thermalGroupIds,
        this.config.building.id
      ).map((component) => Object.freeze(component))
    );
    this.groupEnvelopeComponents.set(groupId, components);
    return components;
  }

  private initializeThermalModels(starts: ReadonlyMap<string, number>): void {
    const { building, initialization } = this.config;
    const { envelope } = building;
    const startWeather = this.moduleIntegrator.getWeatherForHour(0);
    if (this.moduleIntegrator.hasSolarizedBuffers()) {
      const startHour = this.config.startHour;
      const time = scenarioTime(startHour);
      const authorizations = this.authorizationsByGroup();
      this.moduleIntegrator.prepareSolarizedBufferHour(startHour, startWeather, this.config.building.zones.flatMap(zone => zone.groups.map(group => {
        const usage = requireConventionalScenarioUsage(zone.usage, `Buffer group '${group.id}'`);
        const air = starts.get(group.id)!;
        const own = authorizations.get(group.id)!;
        const declaredOperative = this.moduleIntegrator.solarizedStartupOperative(group.id);
        if (declaredOperative !== undefined && declaredOperative !== air) throw new Error(`Th-B buffer group '${group.id}' declared initial operative history contradicts its actual fixed-node initializer.`);
        return { groupId: group.id, previousEndHour: 0, previousAirTemperatureC: air, previousOperativeTemperatureC: declaredOperative === undefined ? air : declaredOperative,
          occupied: isZoneOccupiedForUsage(usage, time.dayOfYear, time.hourOfDay), residentialOrAccommodation: zone.usage === UsageType.SINGLE_FAMILY_HOUSE || zone.usage === UsageType.COLLECTIVE_HOUSING,
          heatingAuthorized: own.heatingAuthorized, coolingAuthorized: own.coolingAuthorized };
      })));
    }

    for (const zone of this.config.building.zones) {
      for (const group of zone.groups) {
        // Eqs. 210/295/304: source-shaped components with explicit b_therm.
        const groupComponents = this.groupEnvelopeTransmission(group.id);
        this.groupLinearBridgeLengths.set(group.id, Object.freeze(groupComponents.flatMap(component =>
          component.kind === 'linear-bridge' ? [getRawValue(component.length)] : [])));
        this.groupEnvelopeSurfaces.set(group.id, captureGroupEnvelopeSurfaces(envelope, group.id, groupComponents));

        if (groupComponents.length === 0) {
          logger.warn(`No envelope components found for group ${group.id}`, {
            groupId: group.id,
            availableSurfaceIds: [
              ...envelope.walls,
              ...envelope.windows,
              ...envelope.floors,
              ...envelope.roofs,
            ].map((component) => component.id),
            availableBridgeIds: envelope.linearThermalBridges.map((bridge) => bridge.id),
          });
        }

        // REQ-015. Use one immutable network for characterization and the
        // actual solve. Construct it from daily inertia only. Hour zero has
        // the same ventilation, gains and authorization sequence as any hour.
        const areaM2 = getRawValue(group.area);
        const { cmqSurf } = resolveGroupDailyInertia(group);
        const capacityJK = joulesPerKelvin(cmqSurf * areaM2 * 1000);
        const specificCapacity = capacityJK / (areaM2 * 1000);
        if (cmqSurf > 0 && (capacityJK === 0 || specificCapacity === 0)) {
          throw new Error(`Group '${group.id}': positive daily capacity underflowed during conversion.`);
        }
        const rcNetwork = RCNetwork3Node.fromRawValues(areaM2, specificCapacity);
        const air = celsius(starts.get(group.id)!);
        const temperatures = nodeTemperatures(rcNetwork, {
          θi: air, θs: air, θmq: celsius(initialization.fixed.mass),
        }, startWeather.temperature);
        this.groups.set(group.id, { group, zone, rcNetwork, temperatures });
      }
    }
  }

  private computeHour(hour: number): void {
    const observed: BbioGroupHour[] | undefined = this.config.onHour === undefined ? undefined : [];
    const observeBays = observed !== undefined && this.config.observeBays?.(hour) === true;
    // §4.1.3.1 / REQ-037: every scenario read this hour (setpoint masks,
    // Eq. 49 occupancy, the §4.6 legal-day index) uses the LEGAL-time
    // coordinate of the UTC iteration — cell 2 at iteration 0, DST at
    // 1895/1896 and 7031/7032. Out-of-range iterations fail fast there.
    const { dayOfYear, hourOfDay } = scenarioTime(hour);

    // Capture all predecessors before solving any donor or receiver. The
    // same state and authorization drive ventilation, shading and demand.
    const currentTemperatures = new Map([...this.groups].map(([groupId, data]) => [groupId, data.temperatures]));
    const ordinaryPreviousAir = this.ordinaryBbioMoisture?.beginHour(hour, currentTemperatures);
    const weather = this.moduleIntegrator.getWeatherForHour(hour);
    const authorizations = this.authorizationsByGroup();
    if (this.moduleIntegrator.hasSolarizedBuffers()) {
      this.moduleIntegrator.prepareSolarizedBufferHour(hour, weather, [...this.groups].map(([groupId, data]) => {
        const usage = requireConventionalScenarioUsage(data.zone.usage, `Buffer group '${groupId}'`);
        const own = authorizations.get(groupId)!;
        return { groupId, previousEndHour: hour, previousAirTemperatureC: data.temperatures.interior,
          previousOperativeTemperatureC: data.temperatures.operative, occupied: isZoneOccupiedForUsage(usage, dayOfYear, hourOfDay),
          residentialOrAccommodation: data.zone.usage === UsageType.SINGLE_FAMILY_HOUSE || data.zone.usage === UsageType.COLLECTIVE_HOUSING,
          heatingAuthorized: own.heatingAuthorized, coolingAuthorized: own.coolingAuthorized };
      }));
    }

    // Calculate solar gains for all groups. Saison_GPM (Annexe III
    // §5.9.3.2.6) is mapped from the season-determination sheet and drives
    // the movable-protection matrices (REQ-024). ModuleIntegrator uses
    // prevDayMaxOperativeByGroup to select the summer limb in manual mode
    // (set at day boundaries below once prior day's maxima are available).
    const solarGains = this.moduleIntegrator.calculateSolarGains(
      hour,
      weather,
      new Map([...authorizations].map(([id, own]) => [id, saisonGpmFromSeasonType(own.seasonType)])),
      undefined,
      this.config.diagnostics?.baySolarTrace === true ? { baySolarTrace: true, observeBays }
        : observeBays ? { observeBays } : undefined
    );

    if (this.ledger && this.moduleIntegrator.hasSolarizedBuffers()) this.prepareLedger();

    const internalGains = this.moduleIntegrator.calculateInternalGains(hour);
    const collectControlTrace = this.config.diagnostics?.controlTrace === true || observeBays;
    const sharedHours = new Map(this.sharedZones.map(shared => {
      const openings = this.sharedZoneOpenings(shared, hour, weather, currentTemperatures, authorizations, collectControlTrace);
      return [shared.zone.id, shared.beginHour(hour, weather, currentTemperatures, collectControlTrace, openings)];
    }));
    const ventilation = this.ordinaryZones.length === 0 ? undefined : this.moduleIntegrator.calculateVentilation(
      hour,
      weather,
      currentTemperatures,
      authorizations,
      collectControlTrace,
      ordinaryPreviousAir,
      this.ordinaryZones
    );

    // Solve the thermal network for each group.
    const envelopeLossObservations: GroupEnvelopeLossObservation[] = [];
    const indicativeAirflowObservations: GroupIndicativeAirflowObservation[] = [];
    const buildingTemperatures: NodeTemperatures[] = [];
    const buildingEnergyFlows: EnergyFlows[] = [];
    const buildingNeeds: HeatingCoolingNeeds[] = [];
    const completedGroupNeeds: GroupHourBbioNeeds[] = [];
    const groupControlTrace: GroupControlTrace[] | undefined = this.config.diagnostics?.controlTrace === true ? [] : undefined;

    for (const [groupId, data] of this.groupsInOrder(sharedHours)) {
      const sharedHour = sharedHours.get(data.zone.id), controls = (sharedHour?.ventilation ?? ventilation)?.controlTraceByGroup?.get(groupId);
      // Get gains for this group
      const groupSolar = solarGains.byGroup.get(groupId);
      if (!groupSolar) {
        throw new Error(`Missing solar gains for group ${groupId} at hour ${hour}`);
      }

      const groupInternal = internalGains.byGroup.get(groupId);
      if (!groupInternal) {
        throw new Error(`Missing internal gains for group ${groupId} at hour ${hour}`);
      }

      // §5.5.3.2: donors precede either the actual Hall RC or the fictitious
      // mixture, then receivers. Eq174 retains each real predecessor's water;
      // AMB-078's fresh-mixture election applies only to the fictitious Hall.
      const groupVentilation = sharedHour === undefined ? ventilation?.byGroup.get(groupId) : sharedHour.ventilationForGroup(groupId);
      if (!groupVentilation) {
        throw new Error(`Missing ventilation data for group ${groupId} at hour ${hour}`);
      }
      const envelopeFlows = sharedHour === undefined ? ventilation?.defectVolumeFlowsByGroup?.get(groupId)
        : sharedHour.pressure.groups.find(group => group.groupId === groupId)?.volumeFlowTotals;
      indicativeAirflowObservations.push(captureGroupIndicativeAirflow({ hour, groupId, zone: data.zone,
        envelopeFlows, mechanicalFlows: groupVentilation.rawFlows }));

      // Update heat transfer coefficients with ventilation. The adapter owns
      // the explicit declared-U and b_therm boundary and includes bridges.
      const groupComponents = this.groupEnvelopeTransmission(data.group.id);

      // The coefficient producer consumes Hgei, not an entering-air mean.
      // A genuinely empty REAL inlet list has Hgei=0 and no such mean.
      let updatedCoeffs = HeatTransferCalculator.calculateCoefficients(
        data.group,
        groupComponents,
        groupVentilation.hourlyAirRenewalCoefficient
      );
      // Apply the current-hour direct Eq. 210/211 result whenever at least
      // one bay declares Uap. Regulatory behavior — not env-toggleable.
      const hgesOverride = this.moduleIntegrator.getHgesOverrideForGroup(data.group.id);
      if (hgesOverride !== undefined) {
        updatedCoeffs = { ...updatedCoeffs, Hges: hgesOverride };
      }

      const conventionalHvent = groupVentilation.conventionalBbioHventCoefficient;
      envelopeLossObservations.push({
        groupId,
        static: staticEnvelopeLosses(groupComponents),
        hgesWPerK: getRawValue(updatedCoeffs.Hges),
        hventWPerK: conventionalHvent === undefined ? undefined : getRawValue(conventionalHvent),
        // Eq2407 reads final signed defect masses only, never entering-only heat streams or m³/h.
        defectMassFlowsKgPerS: sharedHour === undefined ? ventilation?.defectMassFlowsByGroup?.get(groupId)
          : sharedHour.pressure.groups.find(group => group.groupId === groupId)?.components.map(component => component.massFlow),
      });
      const externalTemp = weather.temperature;

      const groupLighting = internalGains.lightingByGroup.get(groupId);
      if (groupLighting === undefined || !Number.isFinite(getRawValue(groupLighting))) {
        throw new Error(
          `Missing or invalid lighting consumption for group ${groupId} at hour ${hour}.`
        );
      }

      const authorizer = this.groupSeasonAuthorizer(groupId);
      const auth = authorizations.get(groupId)!;
      const start = data.temperatures;

      const context = `Building '${this.config.building.id}', zone '${data.zone.id}', group '${groupId}'`;
      const gains = routeBbioGains({
        context: `${context}, hour ${hour}`,
        solar: groupSolar, internal: groupInternal, ventilation: groupVentilation,
        realHall: sharedHour?.pressure.hall === 'real',
        coefficients: updatedCoeffs, outdoor: externalTemp,
      });

      // Group state at the end of hour h−1 — θmq(h−1) is the Eq. 365 dynamic state
      const stateAtHourStart = {
        θi: celsius(data.temperatures.interior),
        θs: celsius(data.temperatures.surface),
        θmq: celsius(data.temperatures.mass),
        timestamp: hours(hour),
      };

      // Eq. 30 targets follow the hourly scenario for the zone usage
      // (REQ-004/012 habitation, REQ-039 Bureaux). Unsupported usage
      // cannot be resolved from a group's constant setpoints.
      const groupUsage = requireConventionalScenarioUsage(data.zone.usage, `Zone '${data.zone.id}'`);
      const heatingSetpoint = getThBHeatingSetpointForUsage(
        groupUsage,
        dayOfYear,
        hourOfDay
      );
      const coolingSetpoint = getThBCoolingSetpointForUsage(
        groupUsage,
        dayOfYear,
        hourOfDay
      );

      const demand = calculateBbioDemand({
        rcNetwork: data.rcNetwork, currentState: stateAtHourStart, baseFluxes: gains.baseFluxes,
        coefficients: updatedCoeffs, externalTemp: celsius(externalTemp), area: data.group.area,
        authorization: auth, heatingSetpoint, coolingSetpoint,
      });
      const { heatFlows, thetaOp0, thetaSd0, heatingPower, coolingPower, systemRadiativeBayLoss } = demand;
      if (groupControlTrace) {
        const openingTrace = controls;
        if (!openingTrace) {
          throw new Error(`Missing control trace for group ${groupId} at hour ${hour}`);
        }
        groupControlTrace.push({
          groupId,
          ...openingTrace,
          thetaSd0: celsius(thetaSd0),
          heatingSetpoint, coolingSetpoint,
          heatingEngaged: heatingPower > 0, coolingEngaged: coolingPower > 0,
        });
      }

      // Eq. 365 is resolved from the same predecessor and coefficients as
      // the behavior line. The Cas 2 endpoint alone advances the next step.
      const solved = data.rcNetwork.stepDetailedTyped(
        stateAtHourStart, heatFlows, updatedCoeffs, celsius(externalTemp), seconds(this.config.timeStep)
      );
      const meanTemperatures = nodeTemperatures(data.rcNetwork, solved.meanTemperatures, externalTemp);
      const newTemperatures = nodeTemperatures(data.rcNetwork, solved.finalState, externalTemp);
      const capacityJK = data.rcNetwork.getThermalCapacity();
      const { flows, thermalState, envelopeBoundaryInjected, residualW } = balanceBbioGroup({
        context, hour, coefficients: updatedCoeffs, capacityJK,
        start, mean: meanTemperatures, end: newTemperatures, gains, demand,
      });
      reportInvariantViolations('annual simulation hour', hour, this.invariantChecker.checkAll(thermalState));
      data.temperatures = newTemperatures;
      buildingTemperatures.push(newTemperatures);
      buildingEnergyFlows.push(flows);

      const occupied = isZoneOccupiedForUsage(groupUsage, dayOfYear, hourOfDay);
      if (observed) {
        const { Hgei, Hges, Hgem, Hgis, Hgmqs } = updatedCoeffs;
        observed.push({
          groupId, zoneId: data.zone.id, areaM2: data.group.area, occupied,
          bays: observedBays(groupSolar.bays, controls?.bayOpenings),
          heatingAuthorized: auth.heatingAuthorized, coolingAuthorized: auth.coolingAuthorized,
          heatingSetpointC: heatingSetpoint, coolingSetpointC: coolingSetpoint,
          // §8.1.3.1.1 and Eq. 371 both weight air and radiant temperature equally.
          freeOperativeC: thetaOp0, freeSensedC: thetaSd0,
          demandSlopeWK: demand.demandSlopeWK,
          heatingBeforeSeasonW: demand.rawHeatingPower,
          coolingBeforeSeasonW: demand.rawCoolingPower,
          heatingW: heatingPower, coolingW: coolingPower, lightingW: groupLighting,
          previousMassC: start.mass, start: snapshot(start),
          mean: snapshot(meanTemperatures), end: snapshot(newTemperatures),
          replay: updatedCoeffs.zeroExchangeArea !== undefined ? 'isolated'
            : Hges < 0 || Hgem < 0 ? 'signed' : 'kernel',
          model: {
            airOutsideWK: Hgei, surfaceOutsideWK: Hges, massOutsideWK: Hgem,
            airSurfaceWK: Hgis, surfaceMassWK: Hgmqs, capacityJK,
          },
          inputs: {
            outdoorC: externalTemp, airW: heatFlows.φi,
            surfaceW: heatFlows.φs + heatFlows.φsl,
            massW: heatFlows.φmq + envelopeBoundaryInjected,
          },
          flows: {
            internalProducedW: flows.internalGainsProduced, internalBayLossW: flows.internalGainsPreInjectionLoss,
            internalInjectedW: flows.internalGains, internalAirW: groupInternal.convective,
            internalSurfaceW: gains.routed.surfaceRadiativePower, internalMassW: gains.routed.massRadiativePower,
            solarProducedW: flows.solarGainsProduced, solarInjectedW: flows.solarGains,
            solarAirW: groupSolar.direct, solarSurfaceW: groupSolar.diffuseShortwave, solarMassW: groupSolar.diffuseLongwave,
            envelopeBoundaryW: envelopeBoundaryInjected,
            systemAirW: demand.systemAirW, systemSurfaceW: demand.systemSurfaceW, systemMassW: demand.systemMassW,
            systemRadiativeBayLossW: systemRadiativeBayLoss,
            glazingReemissionW: heatFlows.φsl, enteringAirCorrectionW: gains.enteringAirBoundaryGain,
            transmissionLossW: flows.transmissionLoss, ventilationLossW: flows.ventilationLoss,
            storageW: flows.storageChange, residualW,
          },
        });
      }

      if (this.ledger) {
        this.ledger.record({
          hour,
          groupId,
          heatingW: getRawValue(heatingPower),
          coolingW: getRawValue(coolingPower),
          lightingW: getRawValue(groupLighting),
          lightingAttribution: 'direct',
          solarAirW: getRawValue(groupSolar.direct),
          solarSurfaceW: groupSolar.diffuseShortwave,
          solarMassW: getRawValue(groupSolar.diffuseLongwave),
          envelopeBoundaryW: getRawValue(envelopeBoundaryInjected),
          envelopeRadiation: {
            opaqueSolar: groupSolar.opaqueSolar,
            opaqueColdSky: groupSolar.opaqueColdSky,
            bridgeSolar: groupSolar.bridgeSolar,
            bridgeColdSky: groupSolar.bridgeColdSky,
          },
          internalConvectiveW: groupInternal.convective,
          internalSurfaceProducedW: gains.routed.rawBayRadiativePower + gains.routed.lightPartitionRadiativePower,
          internalBayLossW: flows.internalGainsPreInjectionLoss,
          systemRadiativeBayLossW: systemRadiativeBayLoss,
          internalMassW: gains.routed.massRadiativePower,
          ventilationLossW: flows.ventilationLoss,
          transmissionLossW: flows.transmissionLoss,
          surfaceMeanC: meanTemperatures.surface,
          massMeanC: meanTemperatures.mass,
          exteriorC: getRawValue(externalTemp),
          hgesWK: updatedCoeffs.Hges,
          hgemWK: getRawValue(updatedCoeffs.Hgem),
          glazingReemissionW: heatFlows.φsl,
          windowConductances: hgesOverride === undefined ? undefined : this.moduleIntegrator.getWindowConductancesForGroup(groupId),
          storageW: flows.storageChange,
        });
      }
      // Convert power (W) to energy (Wh) using the time step (always 1 hour for Th-BCE)
      const timeStepHours = hours(this.config.timeStep / 3600);
      const heatingEnergy = powerTimeToEnergy(heatingPower, timeStepHours);
      const coolingEnergy = powerTimeToEnergy(coolingPower, timeStepHours);
      completedGroupNeeds.push({ groupId, heatingWh: getRawValue(heatingEnergy),
        coolingWh: getRawValue(coolingEnergy), lightingWh: getRawValue(groupLighting) * getRawValue(timeStepHours) });
      sharedHour?.recordGroup(data.group, newTemperatures.interior, meanTemperatures.interior,
        getRawValue(heatingEnergy), getRawValue(coolingEnergy), getRawValue(groupLighting) * getRawValue(timeStepHours));
      if (sharedHour === undefined && this.ordinaryBbioMoisture !== undefined) {
        const inlets = ventilation?.bbioMoistureInletsByGroup?.get(groupId);
        if (inlets === undefined) throw new Error(`Ordinary Bbio group '${groupId}' lost its actual entering moisture streams.`);
        this.ordinaryBbioMoisture.recordGroup(groupId, inlets);
      }

      buildingNeeds.push({
        heating: getRawValue(heatingEnergy),
        cooling: getRawValue(coolingEnergy),
        heatingAuthorized: auth.heatingAuthorized,
        coolingAuthorized: auth.coolingAuthorized,
      });

      authorizer.pushHour({
        iteration: hour,
        occupied,
        thetaOpZeroPowerC: thetaOp0,
        qSysChWh: getRawValue(powerTimeToEnergy(demand.rawHeatingPower, timeStepHours)),
        qSysFrWh: getRawValue(powerTimeToEnergy(demand.rawCoolingPower, timeStepHours)),
      });

      // §5.9: actual group endpoint and daily maximum for the next hour.
      const priorMax = this.currentDayMaxByGroup.get(groupId);
      if (priorMax === undefined || newTemperatures.operative > priorMax) {
        this.currentDayMaxByGroup.set(groupId, newTemperatures.operative);
      }
      this.prevHourOperativeByGroup.set(groupId, newTemperatures.operative);
    }

    const sharedResults = [...sharedHours.values()].map(sharedHour => sharedHour.finish());
    this.moduleIntegrator.setPrevHourOperative(this.prevHourOperativeByGroup);
    if (hour % 24 === 23) {
      this.moduleIntegrator.setPrevDayMaxOperative(new Map(this.currentDayMaxByGroup));
      this.currentDayMaxByGroup.clear();
    }

    // Average building-level results
    const avgTemperatures = this.averageTemperatures(buildingTemperatures);
    const totalFlows = this.sumEnergyFlows(buildingEnergyFlows);
    const totalNeeds = this.sumNeeds(buildingNeeds);

    checkBbioBalance(totalFlows, hour, 'Building');
    // Reporting-only aggregation, deliberately independent of hourly-series
    // retention. Record only after every calculation and validation above has
    // completed so a failed timestep cannot enter the annual summary.
    this.moduleIntegrator.commitSolarizedBufferHour(hour);
    this.sharedZones.forEach((shared, i) => shared.commitHour(sharedResults[i]));
    this.totals.recordAnnualVentilation(airRenewalOf([...(ventilation ? [ventilation] : []), ...[...sharedHours.values()].map(sharedHour => sharedHour.ventilation)]), hour);
    this.winterEnvelopeLosses.recordCompletedHour(hour, envelopeLossObservations, this.config.timeStep);
    // AMB-079: actual three-channel group Wh; no failed/initialization hour or trace reconstruction.
    this.bbioNeeds.recordCompletedHour(hour, completedGroupNeeds, this.config.timeStep);
    this.indicativeAirflow.recordCompletedHour(hour, indicativeAirflowObservations, this.config.timeStep);
    this.ordinaryBbioMoisture?.commitHour(hour);

    const result = { temperatures: avgTemperatures, energyFlows: totalFlows, needs: totalNeeds };
    this.totals.recordHour(result);
    if (this.config.diagnostics?.saveHourly) {
      this.hourlyResults.push({
        hour,
        ...result,
        seasonalByGroup: new Map([...this.seasonAuthByGroup].map(([id, authorizer]) => [id, {
          authorization: authorizer.getAuthorization(),
          diagnostics: authorizer.getDiagnostics(),
        }])),
        ...(groupControlTrace ? { controlTrace: { groups: groupControlTrace } } : {}),
        ...(solarGains.baySolarTrace !== undefined ? { baySolarTrace: solarGains.baySolarTrace } : {}),
        ...(sharedResults.length === 0 ? {} : { sharedZoneBbio: asDeclared(this.config.sharedZoneBbio, sharedResults) }),
      });
    }
    this.hourlyDaylightC2?.push(this.moduleIntegrator.getCurrentDaylightC2(hour));

    // No callback observes a half-solved hour or a reference to internal
    // state. An exception aborts this run and discards all of its history.
    this.ledger?.publishHour();
    if (observed) this.config.onHour!({ hour, dayOfYear, hourOfDay, outdoorC: weather.temperature, groups: observed });
  }

  /** The windows that open in a zone whose groups share their air. */
  private sharedZoneOpenings(shared: SharedZoneBbioRuntime, ...hour: Parameters<ModuleIntegrator['calculateSingletonBbioOpening']>) {
    if (!shared.hasOpeningBays) return undefined;
    return shared.zone.groups.length === 1 ? [this.moduleIntegrator.calculateSingletonBbioOpening(...hour)]
      : this.moduleIntegrator.calculateSharedZoneBbioOpenings(...hour, shared.zone);
  }

  /** Zone after zone. In a zone with shared air, the groups that give air to the Hall come before those that take it. */
  private groupsInOrder(sharedHours: ReadonlyMap<string, SharedZoneBbioHour>): (readonly [string, GroupSimulationData])[] {
    return this.config.building.zones.flatMap(zone => (sharedHours.get(zone.id)?.order ?? zone.groups.map(group => group.id)).map(groupId => {
      const data = this.groups.get(groupId);
      if (data === undefined) throw new Error(`Thermal group '${groupId}' has no owned RC model.`);
      return [groupId, data] as const;
    }));
  }

  private groupSeasonAuthorizer(groupId: string): SeasonAuthorizationThB {
    const authorizer = this.seasonAuthByGroup.get(groupId);
    if (authorizer === undefined) {
      throw new Error(`Missing season authorizer for group '${groupId}'.`);
    }
    return authorizer;
  }

  private authorizationsByGroup(): ReadonlyMap<string, SeasonalAuthorization> {
    return new Map([...this.seasonAuthByGroup].map(([id, authorizer]) => [id, authorizer.getAuthorization()]));
  }

  /**
   * Average temperatures across building
   */
  private averageTemperatures(temperatures: NodeTemperatures[]): NodeTemperatures {
    const n = temperatures.length;
    if (n === 0) throw new Error('Missing completed thermal groups.');

    const sum = temperatures.reduce((acc, t) => ({
      interior: acc.interior + t.interior,
      surface: acc.surface + t.surface,
      mass: acc.mass + t.mass,
      operative: acc.operative + t.operative,
      exterior: acc.exterior + t.exterior,
    }));

    return {
      interior: sum.interior / n,
      surface: sum.surface / n,
      mass: sum.mass / n,
      operative: sum.operative / n,
      exterior: sum.exterior / n,
    };
  }

  /**
   * Sum energy flows across building
   */
  private sumEnergyFlows(flows: EnergyFlows[]): EnergyFlows {
    return flows.reduce(
      (sum, f) => ({
        solarGains: watts(getRawValue(sum.solarGains) + getRawValue(f.solarGains)),
        internalGains: watts(getRawValue(sum.internalGains) + getRawValue(f.internalGains)),
        solarGainsProduced: watts(
          getRawValue(sum.solarGainsProduced) + getRawValue(f.solarGainsProduced)
        ),
        internalGainsProduced: watts(
          getRawValue(sum.internalGainsProduced) + getRawValue(f.internalGainsProduced)
        ),
        internalGainsPreInjectionLoss: watts(
          getRawValue(sum.internalGainsPreInjectionLoss) +
            getRawValue(f.internalGainsPreInjectionLoss)
        ),
        systemRadiativeBayLoss: watts(
          getRawValue(sum.systemRadiativeBayLoss) + getRawValue(f.systemRadiativeBayLoss)
        ),
        ventilationLoss: watts(getRawValue(sum.ventilationLoss) + getRawValue(f.ventilationLoss)),
        transmissionLoss: watts(
          getRawValue(sum.transmissionLoss) + getRawValue(f.transmissionLoss)
        ),
        heatingPower: watts(getRawValue(sum.heatingPower) + getRawValue(f.heatingPower)),
        coolingPower: watts(getRawValue(sum.coolingPower) + getRawValue(f.coolingPower)),
        storageChange: watts(getRawValue(sum.storageChange) + getRawValue(f.storageChange)),
      }),
      {
        solarGains: watts(0),
        internalGains: watts(0),
        solarGainsProduced: watts(0),
        internalGainsProduced: watts(0),
        internalGainsPreInjectionLoss: watts(0),
        systemRadiativeBayLoss: watts(0),
        ventilationLoss: watts(0),
        transmissionLoss: watts(0),
        heatingPower: watts(0),
        coolingPower: watts(0),
        storageChange: watts(0),
      }
    );
  }

  /**
   * Sum heating/cooling needs
   */
  private sumNeeds(needs: HeatingCoolingNeeds[]): HeatingCoolingNeeds {
    const total = needs.reduce(
      (sum, n) => ({
        heating: sum.heating + n.heating,
        cooling: sum.cooling + n.cooling,
      }),
      { heating: 0, cooling: 0 }
    );

    return {
      ...total,
      // Reporting only: at least one group is authorized; never control input.
      heatingAuthorized: needs.some((need) => need.heatingAuthorized),
      coolingAuthorized: needs.some((need) => need.coolingAuthorized),
    };
  }

  /** Use each zone's regulatory SREF for static reports. */
  private zoneRecapReferenceSurfaces(): ReadonlyMap<string, number> | undefined {
    let referenceSurfaces: ReadonlyMap<string, number> | undefined;
    try {
      const groups = resolveBbioGroupReferenceSurfaces(this.config.building,
        realHallZones(sharedZonesOf(this.config.sharedZoneBbio)));
      referenceSurfaces = new Map<string, number>(this.config.building.zones.map(zone => [zone.id,
        zone.groups.reduce((sum, group) => sum + groups.get(group.id)!.value, 0)]));
    } catch (error) {
      // Missing reporting inputs leave the recap unavailable. Other errors propagate.
      if (!(error instanceof BbioNeedsOutputError || error instanceof RegulatoryReferenceSurfaceError)) throw error;
      referenceSurfaces = undefined;
    }
    return referenceSurfaces;
  }

  /** Static Eq.2399: unresolved reporting SREF never changes a successful physical trajectory. */
  private compileLinearBridgeLengthRecaps() {
    return calculateZoneLinearBridgeLengthRecaps(this.config.building.zones.map(zone => ({
      zoneId: zone.id,
      groups: zone.groups.map(group => ({ groupId: group.id, lengthsM: this.groupLinearBridgeLengths.get(group.id) })),
    })), this.zoneRecapReferenceSurfaces());
  }

  private compileEnvelopeSurfaceRecaps() {
    return calculateZoneEnvelopeSurfaceRecaps(this.config.building.zones.map(zone => ({
      zoneId: zone.id,
      groups: zone.groups.map(group => ({ groupId: group.id,
        opaque: this.groupEnvelopeSurfaces.get(group.id)?.opaque,
        bays: this.groupEnvelopeSurfaces.get(group.id)?.bays })),
    })), this.zoneRecapReferenceSurfaces());
  }

  /** What does not depend on the hours. */
  envelopeReports() {
    return {
      envelopePermeability: this.moduleIntegrator.getEnvelopePermeability(),
      linearBridgeLengthRecaps: this.compileLinearBridgeLengthRecaps(),
      envelopeSurfaceRecaps: this.compileEnvelopeSurfaceRecaps(),
    };
  }

  /**
   * Compile final results
   */
  private compileResults(): SimulationResults {
    const bbioNeeds = this.bbioNeeds.result();
    return {
      config: this.config,
      hourlyResults: this.hourlyResults,
      annualTotals: this.totals.result(),
      gpmDiagnostics: this.moduleIntegrator.getGpmDiagnostics(),
      ownSeasonDatesByGroup: new Map([...this.seasonAuthByGroup].map(([groupId, authorizer]) => [
        groupId, authorizer.getSeasonDates(),
      ])),
      // AMB-043: persist the source assumption next to the reported energy results.
      engineeringAssumptions: [...this.moduleIntegrator.getEngineeringAssumptions(),
        ...this.sharedZones.flatMap(shared => shared.engineeringAssumptions()),
        ...(this.ordinaryBbioMoisture === undefined ? [] : this.ordinaryBbioMoisture.engineeringAssumptions())],
      ...(this.sharedZones.length === 0 ? {} : { sharedZoneBbio: asDeclared(this.config.sharedZoneBbio, this.sharedZones.map(shared => shared.result())) }),
      ...(this.ordinaryBbioMoisture === undefined ? {} : { ordinaryBbioMoisture: this.ordinaryBbioMoisture.result() }),
      annualVentilation: this.totals.compileAnnualVentilation(),
      winterEnvelopeLosses: this.winterEnvelopeLosses.report(),
      ...this.envelopeReports(),
      indicativeAirflow: this.indicativeAirflow.report(),
      bbioNeeds,
      bbioNeedsReport: reportBbioNeeds(bbioNeeds, this.config.building,
        { sharedZoneBbio: this.reportingRoles() }),
      // REQ-028: hourly CTRLecl_einat (≡ residential C2) for standalone lighting diagnostics, and the
      // §7.1.3.5 autonomie report (reporting only)
      ...(this.hourlyDaylightC2 === undefined ? {} : { hourlyDaylightC2: this.hourlyDaylightC2 }),
      daylightAutonomy: this.moduleIntegrator.getDaylightAutonomyReports(),
    };
  }
}
