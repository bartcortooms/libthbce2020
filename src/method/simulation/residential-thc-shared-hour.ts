import { heatOfCoils } from '../core/ventilation/dh-double-flow.js';
import { countUndersizedHours, undersizingOf } from '../core/generation/undersized-hours.js';
import { requireHourlyColdWaterTemperature } from '../core/climate/weather-source-boundary.js';
import { homeUsage, isOneHome } from '../core/building/one-home.js';
import { requireResidentialDuctReferenceSurface } from '../core/ventilation/residential-duct-reference-surface.js';
/** REQ-068: one installed shared-HP/underfloor/tank Th-C hour. */
import { type Building } from '../core/building/types.js';
import { captureSolarizedBufferData, SolarizedBufferInputError, type SolarizedBufferState } from '../core/building/solarized-buffer.js';
import type { AnnualWeatherData } from '../core/climate/types.js';
import { CalculationMode } from '../utils/constants.js';
import { isSupportedShutter, isSupportedVenetian, isSecondProtectionKnown } from '../core/solar/shutter-support.js';
import { CVENT_LOCAL_WIND_CORRECTION } from '../core/solar/gpm-constants.js';
import { saisonGpmFromSeasonType, type AutoGpmThermalState } from '../core/solar/gpm-control.js';
import { calculateDhSingleFlowExtractionHour } from '../core/ventilation/dh-single-flow.js';
import { blowsAirIn, calculateBlowingHour, isInstalledVentilation, requirePreviousSupply, type DhInstalledVentilation, type PreviousSupply } from '../core/ventilation/dh-supply-flow.js';
import { createBbioInternalAirState, createWeatherExternalAirState, densityWithVapour } from '../core/ventilation/air-state.js';
import { prepareInfiltrationGeometry, type InfiltrationScreeningDeclaration } from '../core/ventilation/infiltration-calculator.js';
import type { ZoneAirflowInput } from '../core/ventilation/zone-airflow.js';
import { airOfHour, exchangeWithGroups, groupsAroundSpaces } from './shared-zone-dh.js';
import { prepareThCCeilingFans, type ThCCeilingFanState } from './thc-ceiling-fans.js';
import { validateExteriorAirInlets, type ExteriorAirInletsDeclaration } from '../core/ventilation/exterior-inlet.js';
import { openingHypotheses, windowHypotheses } from '../core/ventilation/opening-hypotheses.js';
import { prepareThCBayOpenings, type DhBayOpeningsDeclaration } from '../core/ventilation/dh-bay-opening.js';
import type { DhBayOpeningState } from '../core/ventilation/dh-bay-opening-control.js';
import { VENTILATION_CONSTANTS } from '../core/ventilation/types.js';
import { bbioCalculatedWater, type BbioCalculatedWater, calculateDhMoistureHour } from '../core/thermal-model/dh-moisture.js';
import { hydronicMember, type DhSharedHpGroupEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import type { DhDailyThermalState } from '../core/thermal-model/dh-group-thermal-step.js';
import { resolveThCDailyInertia } from '../core/thermal-model/thc-heating-step.js';
import { requireDhTemperature } from '../core/thermal-model/dh-inertia.js';
import { buildGroupEnvelopeTransmission } from '../core/thermal-model/envelope-transmission-adapter.js';
import { HeatTransferCalculator } from '../core/thermal-model/heat-transfer.js';
import { deriveInternalGainRoutingGeometry, routeInternalRadiativeGains } from '../core/internal-gains/internal-gain-routing.js';
import { OccupancyCalculator } from '../core/internal-gains/occupancy-calculator.js';
import { ResidentialSchedule } from '../core/internal-gains/schedules.js';
import { resolveSiteHeatingCircuit, type SharedHpGroupHydraulicCircuitDeclaration } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import { indirectHpStorageAmbient } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { boilerRulesOf, usesEnergyRule, type EnergyComparisonProfile } from './energy-comparison.js';
import { prepareResidentialSharedHpConnectedHour, type ResidentialSharedHpConnectedCheckpoint } from './residential-shared-hp-connected-hour.js';
import type { ResidentialSharedHpStorageSystem } from './residential-shared-hp-storage-hour.js';
import { RESIDENTIAL_SETPOINTS } from '../utils/residential-setpoints.js';
import { type Length, type Celsius, type Kelvin, type KilogramsPerKilogram,
  celsius, celsiusToKelvin, kelvinToCelsius, metersPerSecond, watts, wattsPerKelvin, wattHours } from '../utils/units.js';
import { ModuleIntegrator } from './module-integrator.js';
import { calculateEq361SurfaceLossFactor } from './annual-simulation.js';
import { askTogether, type ZoneOnPlant } from '../core/thermal-model/zones-on-one-plant.js';
import { partOfPlant } from './homes-on-heat-pump.js';
import type { BesideInYear } from './energy-hour.js';
import { zoneOnPlantHour } from './shared-gas-radiator-heating.js';
import { ResidentialThCSeason, residentialThCScenario, calculateThCHeatingRelaunch,
  type ThCCompletedSeasonHour, resolveThCHeatingProgramming, type ThCHeatingProgrammingDeclaration } from './thc-hourly-controls.js';
import { assessAirToAirCoolingDeclaration, calculateAirToAirCoolingHour, prepareAirToAirCooling,
  type AirToAirCoolingGenerator } from '../core/generation/air-to-air-cooling.js';
import { nonDuctedAirServedAreaSumIssue } from '../core/thermal-model/dh-heating-emission.js';
import type { ThCSingleAirCoolingEmitterInput } from '../core/thermal-model/thc-cooling-emission.js';
import { assessResidentialCooledCheckpoint, assessThCCooledGroupBlock, closeCooledGroupHour, groupRestarts, openCooledGroupHour, thcBayInCoolingSeason, thcBayHeatingSeasonWithoutCooling,
  ThCCooledGroupDeclarationError, type ResidentialThCCoolingState, type ThCCooledGroupDeclaration } from './residential-thc-hour.js';

import { prepareAirOfHeatPump } from './water-heaters-hour.js';
import { captureThCSeasonalNetworkConnections, type ResidentialThCSeasonalNetworkConnections } from './thc-seasonal-network-scope.js';

export interface ResidentialSharedThCConfiguration {
  readonly configurationId: string;
  readonly seasonalNetworkConnections: ResidentialThCSeasonalNetworkConnections;
  readonly building: Building;
  readonly weather: { readonly scenario: 'Th-BC'; readonly data: AnnualWeatherData;
    readonly coldWaterTemperatureSource: 'EXPLICIT_HOURLY' };
  readonly system: DhInstalledVentilation;
  readonly assessedVentilationYear?: { readonly assessmentId: string; readonly applicability: 'FULL_EVALUATED_YEAR';
    readonly applicabilityReference: string; readonly fanPowerReference: string;
    readonly inletCharacteristicReference: string;
    readonly inletTopology: 'NONE' | ExteriorAirInletsDeclaration['kind'] };
  /** REQ-066 floor, REQ-096 radiators or AMB-089 radiators beside an electric emitter, each with its own group network and distribution label. */
  readonly emitter: DhSharedHpGroupEmitterInput;
  readonly heatingProgramming: ThCHeatingProgrammingDeclaration;
  readonly heatingDistribution: 'DECLARED_TYPE1_UNDERFLOOR_HYDRAULIC' | 'DECLARED_TYPE1_RADIATOR_HYDRAULIC';
  readonly hydraulic: SharedHpGroupHydraulicCircuitDeclaration;
  readonly generationControl: HydraulicHeatingGenerationControl;
  readonly unheatedBufferFactor: number;
  readonly sharedSystem: ResidentialSharedHpStorageSystem;
  readonly siteAltitude: Length;
  readonly floorAboveGround: Length;
  readonly windExposure: InfiltrationScreeningDeclaration;
  /** Our own hypotheses, for a comparison only. Leave it out for the published method. */
  readonly comparisonProfile?: EnergyComparisonProfile;
  readonly airInlets: 'NONE' | ExteriorAirInletsDeclaration;
  readonly bayOpenings: 'NONE' | Omit<Exclude<DhBayOpeningsDeclaration, 'NONE'>, 'initialTemperatureOnlyRatios'>;
  /**
   * REQ-089/105: a cooled group (i_clim = 1) requires a cooled zone,
   * a coolingGenerator, an emitter, Typepgrm_fr and a fictitious id_type 0 network.
   */
  readonly cooling?: ThCCooledGroupDeclaration;
  /**
   * REQ-105: the independent REQ-088 mono-service cooler owns both its
   * generator and its generation, separate from the shared heat pump.
   */
  readonly coolingGenerator?: AirToAirCoolingGenerator;
}

/**
 * REQ-105: validate each part of the cooling declaration before simulation.
 * The cooled-group block is REQ-089's (`assessThCCooledGroupBlock`); the cooler is the REQ-088 mono-service machine
 * (Tableau 145 « non réversible »): the double-service heat pump does not cool, so a reversible product is refused. The
 * cooler owns its generator and generation, distinct from the heat pump's and from both Joule backups.
 */
export function assessSharedCooledThC(input: Pick<ResidentialSharedThCConfiguration, 'building' | 'cooling' | 'coolingGenerator' |
  'sharedSystem' | 'emitter'>): ThCCooledGroupDeclarationError | undefined {
  const refuse = (kind: ConstructorParameters<typeof ThCCooledGroupDeclarationError>[0], paths: readonly string[], message: string) =>
    new ThCCooledGroupDeclarationError(kind, paths, `REQ-105 cooled shared Th-C group refused: ${message}`);
  const product: unknown = input.coolingGenerator;
  if (input.cooling === undefined) {
    return product === undefined ? undefined : refuse('EQUIPMENT_SCENARIO_MISMATCH', ['coolingGenerator'],
      'A cooling generator requires its declared cooled group (`cooling`); it is never ignored.');
  }
  const block = assessThCCooledGroupBlock(input.cooling);
  if (block !== undefined) return block;
  const issues = assessAirToAirCoolingDeclaration(product);
  if (issues.length > 0) {
    return new ThCCooledGroupDeclarationError(issues[0].kind, issues.map(issue => `coolingGenerator${issue.inputPath}`),
      `REQ-105 cooled shared Th-C group refused: ${issues.map(issue => issue.message).join(' ')}`);
  }
  const cooler = product as AirToAirCoolingGenerator | { kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE' };
  if (cooler.kind !== 'AIR_OUTDOOR_RECYCLED_AIR_COOLING') {
    return refuse('EQUIPMENT_SCENARIO_MISMATCH', ['coolingGenerator.kind'],
      'Beside the double-service heat pump the cooler is the mono-service cooling-only machine (Tableau 145).');
  }
  const zone = input.building?.zones?.[0]; const group = zone?.groups?.[0];
  if (zone?.isCooled !== true) {
    return refuse('EQUIPMENT_SCENARIO_MISMATCH', ['building.zones[0].isCooled'], 'A declared cooled group requires its zone declared isCooled true (i_clim = 1).');
  }
  if (cooler.groupId !== group?.id) return refuse('EQUIPMENT_SCENARIO_MISMATCH', ['coolingGenerator.groupId'], 'The cooling generator must serve the actual group.');
  const areaSum = nonDuctedAirServedAreaSumIssue((input.cooling.emitter as ThCSingleAirCoolingEmitterInput).servedAreasM2, group.area);
  if (areaSum !== undefined) return refuse(areaSum.kind, ['cooling.emitter.servedAreasM2'], areaSum.message);
  // ✅ Annexe III §8.4.3 Eq839: the split alone serves the group for cooling.
  // Both hydronic emitters remain heating-only. Their installation checks still apply.
  if (heatingLabel(input.emitter) === undefined) {
    return refuse('UNSUPPORTED_SCOPE', ['emitter.kind'], 'The shared heat pump must heat through its hydronic floor or radiators.');
  }
  const electric = input.emitter.kind === 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER' ? input.emitter.electric.generator : undefined;
  const system = input.sharedSystem;
  const backups = [system?.storage !== undefined && system.storage.productionType !== 0 ? system.storage.backup.generatorId : undefined,
    system?.heatingBackup?.generatorId, electric?.generatorId].filter((id): id is string => id !== undefined);
  if (cooler.generatorId === system?.heatPump?.generatorId || cooler.generationId === system?.heatPump?.generationId ||
      cooler.generationId === electric?.generationId ||
      backups.includes(cooler.generatorId)) {
    return refuse('EQUIPMENT_SCENARIO_MISMATCH', ['coolingGenerator.generatorId', 'coolingGenerator.generationId'],
      'A mono-service cooler is its own generator and generation, distinct from the heat pump and its Joule backups.');
  }
  return undefined;
}

export interface ResidentialSharedThCState {
  /** REQ101: complete selected-mode buffer predecessors accompany the connected machine state. */
  readonly solarizedBuffers?: readonly SolarizedBufferState[];
  readonly configurationId: string;
  readonly buildingId: string;
  readonly groupId: string;
  readonly endHour: number;
  /** Must exactly match connected.heating.thermal; no second independently advanced room state. */
  readonly thermal: DhDailyThermalState;
  readonly connected: ResidentialSharedHpConnectedCheckpoint;
  /** Never negative in a caller's own checkpoint. A calculated one can be, slightly (AMB-368). */
  readonly humidity: KilogramsPerKilogram | BbioCalculatedWater;
  /** REQ-051: caller-authored preceding Eq564 dry20°C state; actual DF only. */
  readonly previousSupply?: PreviousSupply;
  readonly operativeTemperature: Kelvin;
  readonly openingStates: readonly DhBayOpeningState[];
  /** AMB-083: hysteresis branch of each automatic shutter or blind, by bay ID. */
  readonly shutterBranches?: Readonly<Record<string, AutoGpmThermalState>>;
  readonly shutterHistory: { readonly previousMaximumC: Celsius; readonly currentMaximumC: Celsius | 'EMPTY' };
  readonly effectiveHeating: { readonly utcDay: number; readonly authorized: boolean };
  readonly restartHeatingTarget: Celsius;
  /** AMB-164: the count of the generation that gives each service. The two are equal if one generation gives both. */
  readonly undersizedHours: { readonly heating: number; readonly ecs: number };
  /** REQ-089: cooled groups carry the cooler's Eq1015, Eq841, Eq847 and Eq1062 predecessors. */
  readonly cooling?: ResidentialThCCoolingState;
  /** AMB-049: the ceiling fans of an uncooled group after this hour. A start leaves it out. */
  readonly ceilingFans?: ThCCeilingFanState;
}
export interface ResidentialSharedThCCheckpoint {
  readonly kind: 'CALLER_AUTHORED_START' | 'CALCULATED_SUCCESSOR';
  readonly origin: { readonly id: string; readonly description: string };
  readonly state: ResidentialSharedThCState;
  readonly seasonHistory: readonly ThCCompletedSeasonHour[];
}
function finite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new Error(`Shared Th-C requires finite ${name}.`);
}
/** Exact checkpoint JSON data equality: object field order is transport metadata, arrays retain order. */
function sameStorageCheckpointData(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  if (Array.isArray(left) && Array.isArray(right) && left.length !== right.length) return false;
  const actual = left as Record<string, unknown>; const expected = right as Record<string, unknown>;
  const keys = Object.keys(actual).sort(); const expectedKeys = Object.keys(expected).sort();
  return keys.length === expectedKeys.length && keys.every((key, index) => key === expectedKeys[index] &&
    sameStorageCheckpointData(actual[key], expected[key]));
}
const firstAmbientOf = ({ sharedSystem, weather }: ResidentialSharedThCConfiguration, heatingAuthorized: boolean): Kelvin =>
  indirectHpStorageAmbient(sharedSystem.storage, { heatingAuthorized, coolingAuthorized: false, outdoorAirC: weather.data.getHour(0).temperature });
/** AMB-226: the tanks start by convention, so a start may leave them out. Whoever declares them has to give that same start. */
function withStartedTanks(input: ResidentialSharedThCConfiguration, checkpoint: ResidentialSharedThCCheckpoint,
  prepared: ReturnType<typeof prepareResidentialSharedHpConnectedHour>): ResidentialSharedThCCheckpoint {
  const state = checkpoint?.state, connected = state?.connected;
  if (!connected?.heating || connected.storage !== undefined || state.endHour !== 0) return checkpoint;
  const { storage } = prepared.initialCheckpoint(firstAmbientOf(input, state.effectiveHeating?.authorized === true), connected.heating, input.emitter);
  return { ...checkpoint, state: { ...state, connected: { ...connected, storage } } };
}
/** Where other uses have the tanks too, the homes get the first losses of them by floor area as well (AMB-677). */
function beforeTheYear<State extends ResidentialSharedThCCheckpoint['state']>(state: State, { tanks = 1 }: ResidentialSharedHpStorageSystem, zone: ZoneOnPlant | undefined): State {
  if (state.endHour !== 0 || !zone?.withUses) return state;
  const { connected } = state, { storage } = connected, home = partOfPlant(tanks, { heating: 0, ecs: 0, area: zone.areaShare / zone.homes }).checkpoint(storage.tank);
  return { ...state, connected: { ...connected, storage: { ...storage, home } } };
}
function validateCheckpoint(input: ResidentialSharedThCConfiguration, checkpoint: ResidentialSharedThCCheckpoint,
  prepared: ReturnType<typeof prepareResidentialSharedHpConnectedHour>): void {
  const groupId = input.building.zones[0].groups[0].id;
  const state = checkpoint?.state;
  if (!checkpoint || !['CALLER_AUTHORED_START', 'CALCULATED_SUCCESSOR'].includes(checkpoint.kind) ||
      !checkpoint.origin?.id?.trim() || !checkpoint.origin.description?.trim() || !state ||
      state.configurationId !== input.configurationId || state.buildingId !== input.building.id || state.groupId !== groupId ||
      !Number.isSafeInteger(state.endHour) || state.endHour < 0 || state.endHour >= 8760 ||
      state.thermal?.endHour !== state.endHour || state.connected?.endHour !== state.endHour ||
      state.connected.heating?.endHour !== state.endHour || state.connected.storage?.endHour !== state.endHour ||
      state.connected.heating.groupId !== groupId || state.connected.heating.generationId !== prepared.generationId ||
      state.connected.storage.tank?.groupId !== groupId) {
    throw new Error('Shared Th-C requires one owned contiguous thermal/tank/hydraulic checkpoint.');
  }
  for (const key of ['air', 'resolution', 'mass'] as const) {
    requireDhTemperature(state.thermal[key], `shared checkpoint ${key}`);
    requireDhTemperature(state.connected.heating.thermal?.[key], `connected checkpoint ${key}`);
    if (state.thermal[key] !== state.connected.heating.thermal[key]) {
      throw new Error('Shared Th-C room state must equal its connected heating predecessor.');
    }
  }
  requireDhTemperature(state.operativeTemperature, 'shared checkpoint operative');
  finite(state.humidity, 'checkpoint humidity');
  requirePreviousSupply(input.system, state.previousSupply, state.endHour, 'Shared Th-C');
  if ((state.humidity < 0 && checkpoint.kind !== 'CALCULATED_SUCCESSOR') || !Array.isArray(state.openingStates)) throw new Error('Shared Th-C requires actual humidity and bay memory.');
  finite(state.shutterHistory?.previousMaximumC, 'checkpoint previous-day maximum');
  celsius(state.shutterHistory.previousMaximumC);
  if (state.shutterHistory.currentMaximumC !== 'EMPTY') {
    finite(state.shutterHistory.currentMaximumC, 'checkpoint current-day maximum'); celsius(state.shutterHistory.currentMaximumC);
  }
  if (!state.effectiveHeating || typeof state.effectiveHeating.authorized !== 'boolean' ||
      state.effectiveHeating.utcDay !== Math.ceil(state.endHour / 24)) {
    throw new Error('Shared Th-C effective generation season must match the checkpoint UTC day.');
  }
  if (state.restartHeatingTarget !== 0 && state.restartHeatingTarget !== RESIDENTIAL_SETPOINTS.heating.comfort) {
    throw new Error('Shared Th-C requires an actual 0/comfort relaunch target.');
  }
  // REQ-089: the cooled state is refused with its kind at its own path; an uncooled group carries none.
  const coolingRefused = assessResidentialCooledCheckpoint(state, input.cooling === undefined ? undefined : input.coolingGenerator);
  if (coolingRefused !== undefined) throw coolingRefused;
  for (const service of ['heating', 'ecs'] as const) {
    if (!Number.isSafeInteger(state.undersizedHours?.[service]) || state.undersizedHours[service] < 0 ||
        state.undersizedHours[service] > state.endHour) throw new Error(`Shared Th-C ${service} undersizing count is invalid.`);
  }
  if (state.endHour === 0) {
    if (state.restartHeatingTarget !== 0 || state.effectiveHeating.authorized !== true ||
        state.shutterHistory.previousMaximumC !== 0 || state.shutterHistory.currentMaximumC !== 'EMPTY') {
      throw new Error('Shared Th-C year-start control resets must be source0 with authorized heating.');
    }
    // ✅ Eq839 (A 19362–19367): Aut_fr^gen = MAX(id_desservi_fr^gen,gr · i_clim^gr · Aut_fr,pro^gr). The heat pump's
    // generation serves no group in cooling (an independent cooler does, REQ-105), so its Aut_fr^gen is 0 every day.
    const expected = prepared.initialCheckpoint(firstAmbientOf(input, state.effectiveHeating.authorized), state.connected.heating, input.emitter);
    if (!sameStorageCheckpointData(state.connected.electric, expected.electric)) {
      throw new Error('Shared Th-C starts the generation of an electric emitter beside the radiators with nothing left to supply.');
    }
    if (!sameStorageCheckpointData(state.connected.storage, expected.storage)) {
      throw new Error('Shared Th-C tank hour0 must use conventional 50°C/empty draw and actual first generation ambient.');
    }
  } else if (state.shutterHistory.currentMaximumC === 'EMPTY') {
    throw new Error('Resumed shared Th-C PM history cannot be empty.');
  }
}

/** The label of the circuit names what it feeds. An electric emitter beside the radiators does not change it. */
function heatingLabel(emitter: DhSharedHpGroupEmitterInput | undefined): ResidentialSharedThCConfiguration['heatingDistribution'] | undefined {
  const kind = emitter === undefined ? undefined : hydronicMember(emitter)?.kind;
  return kind === 'SINGLE_HYDRONIC_RADIATOR' ? 'DECLARED_TYPE1_RADIATOR_HYDRAULIC' : kind === 'SINGLE_HYDRONIC_UNDERFLOOR' ? 'DECLARED_TYPE1_UNDERFLOOR_HYDRAULIC' : undefined;
}
/** AMB-089: the electric emitter belongs to the group and has a generation of its own. */
function electricEmitterBelongs({ emitter, sharedSystem }: ResidentialSharedThCConfiguration, groupId: string): boolean {
  if (emitter.kind !== 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER') return true;
  const { generationId, generatorId } = emitter.electric.generator;
  return emitter.groupId === groupId && generationId !== sharedSystem.heatPump.generationId &&
    ![sharedSystem.heatPump.generatorId, sharedSystem.heatingBackup?.generatorId,
      sharedSystem.storage.productionType !== 0 ? sharedSystem.storage.backup.generatorId : undefined].includes(generatorId);
}

/** ✅ Annexe III §§4.6,5.21,6.5,8.1,8.4–8.9,8.17,9.6–9.14,11.1; REQ-068. */
export function prepareResidentialSharedThCSequence(input: ResidentialSharedThCConfiguration,
  checkpoint: ResidentialSharedThCCheckpoint, { sharedSeason, plant, adultsOfZonePerM2 }: BesideInYear = {}) {
  captureThCSeasonalNetworkConnections(input, 'seasonalNetworkConnections');
  // REQ-101: native callers own the selected history prefix before validation or cloning.
  if (input && input.building && 'solarizedBuffers' in input.building) {
    const bufferDescriptor = Object.getOwnPropertyDescriptor(input.building, 'solarizedBuffers');
    if (bufferDescriptor === undefined || !bufferDescriptor.enumerable || !('value' in bufferDescriptor))
      throw new SolarizedBufferInputError('building.solarizedBuffers requires enumerable own data.');
    let owner: unknown = checkpoint;
    let path = 'initialCheckpoint';
    for (const key of ['state', 'solarizedBuffers']) {
      path = `${path}.${key}`;
      if (owner === null || typeof owner !== 'object') break;
      const descriptor = Object.getOwnPropertyDescriptor(owner, key);
      if (descriptor === undefined && !(key in owner)) break;
      if (descriptor === undefined || !descriptor.enumerable || !('value' in descriptor))
        throw new SolarizedBufferInputError(`${path} requires enumerable own data before buffer history cloning.`);
      owner = descriptor.value;
      if (key === 'solarizedBuffers') captureSolarizedBufferData(owner, path);
    }
  }

  if (!input || !input.sharedSystem || !input.configurationId?.trim() ||
      input.building?.zones?.length !== 1 || input.building.zones[0].groups?.length !== 1 ||
      input.weather?.scenario !== 'Th-BC' || input.weather.coldWaterTemperatureSource !== 'EXPLICIT_HOURLY' ||
      input.weather.data?.data?.length !== 8760) {
    throw new Error('Shared Th-C requires named one-group house, selected installed topology and explicit Th-BC weather.');
  }
  const building = input.building; const zone = building.zones[0]; const group = zone.groups[0];
  requireResidentialDuctReferenceSurface(input.system, { partId: building.id, declaration: building.regulatoryReferenceSurface });
  // REQ-105: report cooling input errors before checking the shared heat pump.
  const cooledRefusal = assessSharedCooledThC(input);
  if (cooledRefusal !== undefined) throw cooledRefusal;
  const cooledInput = input.cooling === undefined ? undefined
    : input as ResidentialSharedThCConfiguration & Required<Pick<ResidentialSharedThCConfiguration, 'cooling' | 'coolingGenerator'>>;
  const programmingResolution = resolveThCHeatingProgramming(input.heatingProgramming, building.location, input.siteAltitude);
  const programming = programmingResolution.programming;
  const circuitResolution = resolveSiteHeatingCircuit(input.hydraulic, building.location, input.siteAltitude);
  const hydraulic = circuitResolution.circuit;
  if (!isOneHome(zone) || !zone.dwellingInfo || zone.isHeated !== true || zone.isCooled !== (cooledInput !== undefined) ||
      zone.area !== group.area ||
      !isInstalledVentilation(input.system) ||
      input.system.usage !== homeUsage(zone) || input.system.groupId !== group.id ||
      input.heatingDistribution === undefined || input.heatingDistribution !== heatingLabel(input.emitter) ||
      !electricEmitterBelongs(input, group.id) ||
      input.hydraulic?.groupId !== group.id || input.hydraulic.groupType !== 1 ||
      input.sharedSystem?.kind !== 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE' ||
      input.sharedSystem.storage.groupId !== group.id || input.sharedSystem.emitter.groupArea !== group.area ||
      !Number.isFinite(input.unheatedBufferFactor) || input.unheatedBufferFactor < 0 || input.unheatedBufferFactor > 1) {
    throw new Error('Shared Th-C requires one actual MI hydronic group (floor or radiators) on its type1 circuit and distribution label, cooled only with its declared cooler, and a matched shared HP/tank assembly.');
  }
  // REQ-096: Eq861's θ_ext_base (A 19785 « Température extérieure de base pour la zone géographique et
  // l'altitude du projet ») is the §3.1.3 site value (department table and altitude correction, A 955–985)
  // that the §8.5 relaunch already declares under the same symbol (A 19438); one site, one value.
  const laws = [hydraulic.temperatureControl, 'network' in hydraulic ? undefined : hydraulic.radiators?.temperatureControl];
  if (laws.some(law => law?.kind === 'OUTDOOR_MODULATED' && law.baseOutdoorC !== programming.exteriorBaseTemperature)) {
    throw new Error('Shared Th-C outdoor-reset law θ_ext_base must equal the declared site exterior base temperature of the heating programming.');
  }
  if (input.system.kind === 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION') {
    const assessment = input.system.extract?.assessment;
    const year = input.assessedVentilationYear;
    if (!assessment?.id?.trim() || year?.assessmentId !== assessment.id || year.applicability !== 'FULL_EVALUATED_YEAR' ||
        !year.applicabilityReference?.trim() || !year.fanPowerReference?.trim() ||
        !assessment.inletCharacteristicReference?.trim() || year.inletCharacteristicReference !== assessment.inletCharacteristicReference ||
        year.inletTopology !== (input.airInlets === 'NONE' ? 'NONE' : input.airInlets?.kind)) {
      throw new Error('Shared Th-C assessed hygro requires matching actual inlet/fan assessment for the full year.');
    }
  } else if (input.assessedVentilationYear !== undefined) {
    throw new Error('Fixed shared Th-C ventilation cannot carry an unrelated assessed year.');
  }
  for (const bay of building.envelope.windows) {
    // REQ-024: §5.9.3.4 and §5.10.3.6.2 admit the Th-BC fixed45° manual law.
    // Actual C products are declared separately, never supplied by B.
    const venetian = bay.pmType === 'store_venitien';
    if (!isSecondProtectionKnown(bay) || (bay.pmType !== undefined &&
        (bay.uValueWithPM === undefined ||
          (venetian ? !isSupportedVenetian(bay, building, 'manualVenetianOpticsThC')
            : !isSupportedShutter(bay) || bay.protectedLightTransmission === undefined)))) {
      throw new Error(venetian
        ? `Shared Th-C bay '${bay.id}' requires a Venetian blind with a complete control on a vertical window to the outside air, its factors for Th-C and an explicit PM2 or none.`
        : `Shared Th-C bay '${bay.id}' requires a completely declared volet or roller blind, with its PM1 products and an explicit PM2 or none.`);
    }
  }
  const airOfHeatPump = prepareAirOfHeatPump(input.sharedSystem, input.system);
  const prepared = prepareResidentialSharedHpConnectedHour(input.sharedSystem, { group, usage: zone.usage },
    { groupId: group.id, generationId: hydraulic.generationId, emitter: hydronicMember(input.emitter), hydraulic },
    { refilledCold: usesEnergyRule(input.comparisonProfile, 'TANK_REFILLED_COLD') ? 'OWN_HYPOTHESIS:TANK_REFILLED_COLD' : undefined,
      timePerMachine: usesEnergyRule(input.comparisonProfile, 'HOT_WATER_TIME_PER_MACHINE'), standby: usesEnergyRule(input.comparisonProfile, 'STANDBY_OF_COOLING_MODE') ? 'OWN_HYPOTHESIS:STANDBY_OF_COOLING_MODE' : undefined,
      frost: usesEnergyRule(input.comparisonProfile, 'SMALL_HEAT_PUMP_IN_FROST') ? 'OWN_HYPOTHESIS:SMALL_HEAT_PUMP_IN_FROST' : undefined,
      oneLine: usesEnergyRule(input.comparisonProfile, 'BOILER_ELECTRICITY_ON_ONE_LINE') ? 'OWN_HYPOTHESIS:BOILER_ELECTRICITY_ON_ONE_LINE' : undefined,
      fullLoad: usesEnergyRule(input.comparisonProfile, 'HOT_WATER_AT_FULL_LOAD') ? 'OWN_HYPOTHESIS:HOT_WATER_AT_FULL_LOAD' : undefined,
      boilerRules: boilerRulesOf(input.comparisonProfile),
      secondTankDraw: usesEnergyRule(input.comparisonProfile, 'DRAW_BY_THE_SECOND_TANK') ? 'OWN_HYPOTHESIS:DRAW_BY_THE_SECOND_TANK' : undefined }, { location: building.location, altitude: input.siteAltitude });
  if (prepared.groupId !== group.id || prepared.generationId !== input.hydraulic.generationId ||
      input.generationControl?.distributionMaximumC === undefined) {
    throw new Error('Shared Th-C hydraulic and generation must belong to one installed machine.');
  }
  checkpoint = withStartedTanks(input, checkpoint, prepared);
  validateCheckpoint(input, checkpoint, prepared);
  let state = beforeTheYear(globalThis.structuredClone(checkpoint.state), input.sharedSystem, plant);
  let checkpointKind = checkpoint.kind;
  const origin = { ...checkpoint.origin };
  // REQ-089 §4.6.3.2: a cooled group (i_clim = 1) runs the Th-B cooling recurrences; an uncooled one has Aut_fr,pro = 0.
  const season = new ResidentialThCSeason(group.area, checkpoint.seasonHistory, state.endHour,
    cooledInput === undefined ? 'UNCOOLED' : 'COOLED', input.weather.data.data.map(row => row.temperature), sharedSeason,
    usesEnergyRule(input.comparisonProfile, 'EQUIPMENT_FOLLOWS_AT_ONCE') ? 'OWN_HYPOTHESIS:EQUIPMENT_FOLLOWS_AT_ONCE' : undefined, undefined,
    usesEnergyRule(input.comparisonProfile, 'SEASON_AT_8_UTC') ? 'OWN_HYPOTHESIS:SEASON_AT_8_UTC' : undefined,
    usesEnergyRule(input.comparisonProfile, 'COOLING_START_THRESHOLD') ? 'OWN_HYPOTHESIS:COOLING_START' : undefined,
    usesEnergyRule(input.comparisonProfile, 'SUMMER_SEASON_WITHOUT_COOLING') ? 'OWN_HYPOTHESIS:SUMMER_SEASON_WITHOUT_COOLING' : undefined,
    usesEnergyRule(input.comparisonProfile, 'HEATING_START_SUM') ? 'OWN_HYPOTHESIS:HEATING_START' : undefined);
  if (state.endHour % 24 !== 0 && season.effectiveForNextHour().authorized !== state.effectiveHeating.authorized) {
    throw new Error('Shared Th-C effective checkpoint contradicts its season history.');
  }
  if (cooledInput !== undefined && state.endHour % 24 !== 0 &&
      season.effectiveCoolingForNextHour().authorized !== state.cooling!.effective.authorized) {
    throw new Error('Shared Th-C effective cooling checkpoint contradicts its completed season history.');
  }
  // REQ-088: the independent cooler, prepared once; it is its own generation (no heat-pump time is shared).
  const cooler = cooledInput === undefined ? undefined : prepareAirToAirCooling(cooledInput.coolingGenerator);
  const inertiaDeclaration = { ...group, area: group.area };
  const inertia = resolveThCDailyInertia(inertiaDeclaration);
  const ceilingFans = prepareThCCeilingFans(input, inertia.capacityPerArea, state);
  const integrator = new ModuleIntegrator(building, input.weather.data, undefined, CalculationMode.TH_C, undefined, undefined, adultsOfZonePerM2, input.comparisonProfile);
  const automaticShutters = building.envelope.windows.some(bay => bay.gpmControl === 'auto');
  if (state.endHour > 0 && state.shutterBranches !== undefined) integrator.restoreAutomaticShutterBranches(state.endHour, state.shutterBranches);
  if (integrator.hasSolarizedBuffers()) {
    if (state.endHour > 0 && state.solarizedBuffers === undefined) throw new SolarizedBufferInputError('Shared Th-C buffer resume requires every owned mode/hour history.');
    if (state.solarizedBuffers !== undefined) integrator.restoreSolarizedBufferCheckpoint(state.solarizedBuffers, state.endHour);
  } else if (state.solarizedBuffers !== undefined) throw new SolarizedBufferInputError('Shared Th-C checkpoint cannot carry undeclared buffers.');
  const geometry = prepareInfiltrationGeometry(building, input.windExposure,
    usesEnergyRule(input.comparisonProfile, 'AIR_BETWEEN_STOREYS') ? 'OWN_HYPOTHESIS:AIR_BETWEEN_STOREYS' : undefined,
    usesEnergyRule(input.comparisonProfile, 'ROOF_BY_SLOPE') ? 'OWN_HYPOTHESIS:ROOF_BY_SLOPE' : undefined,
    usesEnergyRule(input.comparisonProfile, 'CROSSING_AS_ENTERED') ? 'OWN_HYPOTHESIS:CROSSING_AS_ENTERED' : undefined).get(group.id);
  if (!geometry) throw new Error('Shared Th-C requires actual infiltration geometry.');
  let airInlets: ZoneAirflowInput['airInlets'];
  if (input.airInlets === 'NONE') airInlets = 'none';
  else {
    const height = zone.infiltrationGeometry === undefined ? group.height : zone.infiltrationGeometry.hZone;
    if (height === undefined || input.airInlets.groupId !== group.id || input.airInlets.usage !== homeUsage(zone)) {
      throw new Error('Shared Th-C inlets require own group and actual height.');
    }
    airInlets = { ...input.airInlets, zoneHeight: height }; validateExteriorAirInlets(airInlets);
  }
  const transmission = HeatTransferCalculator.calculateExternalHeatTransfer(
    buildGroupEnvelopeTransmission(building.envelope, group.id, new Set([group.id]), building.id));
  const initialMassSource = HeatTransferCalculator.calculateExteriorMassSource(wattsPerKelvin(transmission.HTH_k + transmission.HTH_pt), inertia.Hgmqs);
  const occupancyDensity = adultsOfZonePerM2 ?? OccupancyCalculator.calculateDensity(zone.usage, zone.area,
    zone.dwellingInfo.averageDwellingArea, zone.dwellingInfo.numberOfDwellings, zone.groups.length);
  const schedule = new ResidentialSchedule();
  const bothSeasons = usesEnergyRule(input.comparisonProfile, 'WINDOWS_WITH_BOTH_SEASONS');
  const density = usesEnergyRule(input.comparisonProfile, 'AIR_DENSITY_WITHOUT_HUMIDITY') ? 'OWN_HYPOTHESIS:AIR_DENSITY_WITHOUT_HUMIDITY' : undefined;
  const takesUnitMass = usesEnergyRule(input.comparisonProfile, 'DOUBLE_FLOW_AIR_MASS');
  const runsInFrost = usesEnergyRule(input.comparisonProfile, 'EXCHANGER_RUNS_IN_FROST');
  // It keeps the opening of every bay from hour to hour, as the state does.
  const openingGroup = prepareThCBayOpenings(building, input.bayOpenings, { endHour: state.endHour, states: state.openingStates },
    { ...openingHypotheses(id => usesEnergyRule(input.comparisonProfile, id)), ...windowHypotheses(false, id => usesEnergyRule(input.comparisonProfile, id)) });
  return {
    chargeExchanger: prepared.chargeExchanger, temperatureConvention: prepared.temperatureConvention,
    heatedPipeLengthProvenance: prepared.heatedPipeLengthProvenance,
    ...(prepared.heatingEmitterTypologyProvenance === undefined ? {} : { heatingEmitterTypologyProvenance: prepared.heatingEmitterTypologyProvenance }),
    exteriorBaseTemperatureProvenance: programmingResolution.provenance ?? circuitResolution.provenance,
    outdoorLawConventionalProvenance: circuitResolution.outdoorLawConventionalProvenance,
    screeningProvenance: geometry.screeningProvenance,
    checkpoint(): ResidentialSharedThCCheckpoint {
      return { kind: checkpointKind, origin: { ...origin }, state: globalThis.structuredClone(state), seasonHistory: season.checkpoint() };
    },
    /** One hour. It stops at the balance of the air of the zone, and goes on with the answer. */
    *advance(request: { readonly endHour: number; readonly heatingScenarioLookahead: readonly (-1 | 0 | 1)[] }) {
      const hour = request.endHour; const iteration = hour - 1;
      if (!Number.isSafeInteger(hour) || hour !== state.endHour + 1 || hour > 8760) {
        throw new Error('Shared Th-C hour must immediately follow its checkpoint.');
      }
      const climate = input.weather.data.getHour(iteration);
      const coldWaterTemperature = requireHourlyColdWaterTemperature(climate, 'Th-C ECS');
      const control = residentialThCScenario(iteration);
      if (sharedSeason !== undefined) yield { season: { airK: state.thermal.air } };
      const ownSeason = season.getAuthorization();
      const effectiveHeating = season.effectiveForNextHour();
      // REQ-089: the cooled group's Eq841 Aut_fr,eff, Eq847 relaunch and Eq800 cooling member (the slot engine's helper).
      const cooledOpening = cooledInput === undefined ? undefined : openCooledGroupHour({ season, cooling: cooledInput.cooling,
        previous: state.cooling!, previousEndHour: state.endHour, endHour: hour,
        scenarioLookahead: request.heatingScenarioLookahead, coolingSetpointC: control.cooling });
      const relaunch = calculateThCHeatingRelaunch({ endHour: hour, programming,
        effectiveHeatingAuthorized: effectiveHeating.authorized, outdoorTemperature: climate.temperature,
        previous: { endHour: state.endHour, target: state.restartHeatingTarget }, scenarioLookahead: request.heatingScenarioLookahead });
      const restarting = groupRestarts(relaunch, cooledOpening);
      const priorOperativeC = kelvinToCelsius(state.operativeTemperature);
      const folded = state.shutterHistory.currentMaximumC === 'EMPTY' ? priorOperativeC
        : celsius(Math.max(state.shutterHistory.currentMaximumC, priorOperativeC));
      const shutterHistory = hour > 1 && iteration % 24 === 0
        ? { previousMaximumC: folded, currentMaximumC: celsius(0) }
        : { previousMaximumC: state.shutterHistory.previousMaximumC, currentMaximumC: folded };
      integrator.setPrevDayMaxOperative(new Map([[group.id, shutterHistory.previousMaximumC]]));
      integrator.setPrevHourOperative(new Map([[group.id, priorOperativeC]]));
      integrator.prepareSolarizedBufferHour(iteration, climate, yield* groupsAroundSpaces({ groupId: group.id, previousEndHour: state.endHour,
        previousAirTemperatureC: kelvinToCelsius(state.thermal.air), previousOperativeTemperatureC: kelvinToCelsius(state.operativeTemperature),
        occupied: schedule.isZoneOccupied(control.dayOfYear, control.hourOfDay), residentialOrAccommodation: true,
        heatingAuthorized: ownSeason.heatingAuthorized, coolingAuthorized: ownSeason.coolingAuthorized }, integrator.sharesSolarizedBuffers()));
      const currentTransmission = integrator.hasSolarizedBuffers() ? HeatTransferCalculator.calculateExternalHeatTransfer(integrator.solarizedEnvelopeComponents(group.id)) : transmission;
      const massSource = integrator.hasSolarizedBuffers() ? HeatTransferCalculator.calculateExteriorMassSource(wattsPerKelvin(currentTransmission.HTH_k + currentTransmission.HTH_pt), inertia.Hgmqs) : initialMassSource;
      const solar = integrator.calculateSolarGains(iteration, climate,
        new Map([[group.id, saisonGpmFromSeasonType(ownSeason.seasonType)]])).byGroup.get(group.id);
      const internalResult = integrator.calculateInternalGains(iteration);
      const internal = internalResult.byGroup.get(group.id); const lighting = internalResult.lightingByGroup.get(group.id);
      const equipment = internalResult.equipmentByGroup.get(group.id);
      if (!solar || !internal || lighting === undefined || equipment === undefined) throw new Error('Shared Th-C requires same-hour solar/internal/lighting producers.');
      const openings = openingGroup?.advance({ groupId: group.id, endHour: hour,
        previousOperative: { endHour: state.endHour, temperature: state.operativeTemperature },
        previousAir: { endHour: state.endHour, temperature: state.thermal.air },
        outdoorTemperature: celsiusToKelvin(climate.temperature), windSpeed: metersPerSecond(climate.windSpeed),
        legalHour: control.hourOfDay, occupied: control.occupied,
        // REQ-089 Tableau 42: Saison(j) = 3 exactly; for the windows of an uncooled group this equals its heating authorisation.
        isHeatingSeasonWithoutCooling: thcBayHeatingSeasonWithoutCooling(ownSeason, cooledInput !== undefined, bothSeasons),
        // AMB-077: windows follow the own season of the group, Aut_fr,pro; the assessed uncooled arm has no cooling season.
        inCoolingSeason: thcBayInCoolingSeason(ownSeason, cooledInput !== undefined, bothSeasons),
        occupiedCoolingSetpoint: celsiusToKelvin(RESIDENTIAL_SETPOINTS.cooling.comfort),
        pm1Closures: openingGroup.protectedBays.map(bay => integrator.getThCProtectedRprot(hour, group.id, bay)) });
      const fans = ceilingFans.advance(hour, season.inSeasonAsIfCooled(), state);
      const externalAir = createWeatherExternalAirState(climate, density);
      const previousAir = createBbioInternalAirState(kelvinToCelsius(state.thermal.air), bbioCalculatedWater(state.humidity), density);
      // REQ-051 §6.3.3.1.5: actual supply precedes thermal needs and reads h−1 states.
      const ventilation = blowsAirIn(input.system)
        ? calculateBlowingHour(input.system, { hour, groupId: group.id, externalAir,
          previousGroup: { endHour: state.endHour, air: previousAir }, previousSupply: state.previousSupply!,
          heatingAuthorized: effectiveHeating.authorized, takesUnitMass, runsInFrost })
        : calculateDhSingleFlowExtractionHour(input.system, { hour, groupId: group.id,
          previousGroup: { endHour: state.endHour, air: previousAir } });
      const balance = yield* airOfHour({ zone: { solvePurpose: 'INSTALLED_C_D', zoneId: zone.id, hour, hall: 'fictitious', airInlets,
        siteAltitude: input.siteAltitude, floorAboveGround: input.floorAboveGround, externalAir,
        windSpeed: metersPerSecond(CVENT_LOCAL_WIND_CORRECTION * climate.windSpeed),
        groups: [{ geometry, previous: { groupId: group.id, endHour: state.endHour, air: previousAir }, mechanical: ventilation.pressureMechanical }] } });
      const { pressure, fromGroups } = balance;
      const flow = pressure.groups[0];
      // §5.6 Eqs156–157 pressure-group moist mass, never DF network dry-density diagnostics.
      const inlets = [...('supplyAir' in ventilation ? [{ id: 'mechanical-supply',
        massFlowKgPerS: flow.supplyMassFlow, air: ventilation.supplyAir }] : []),
        ...flow.components.filter(part => part.massFlow > 0).map(part => ({ id: part.id, massFlowKgPerS: part.massFlow, air: externalAir })),
        ...flow.passiveInlets.filter(part => part.massFlow > 0).map(part => ({ id: `passive-${part.id}`, massFlowKgPerS: part.massFlow, air: externalAir })),
        ...(openings === undefined ? [] : [{ id: 'manual-bay-opening', massFlowKgPerS: openings.massFlowKgPerS, air: externalAir }]),
        // Eqs. 130 and 174: air of other groups of the zone, through the Hall.
        ...(fromGroups ?? [])];
      let heatCapacityFlow = 0;
      let enteringAirCorrectionW = 0;
      for (const inlet of inlets) {
        const capacity = inlet.massFlowKgPerS *
          (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT + VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * inlet.air.humidityRatio);
        heatCapacityFlow += capacity;
        enteringAirCorrectionW += capacity * (inlet.air.temperature - climate.temperature);
      }
      const glazingOverride = integrator.getHgesOverrideForGroup(group.id);
      const Hges = glazingOverride === undefined ? currentTransmission.HTH_b : glazingOverride;
      const context = `Th-C group '${group.id}', hour ${hour}`;
      const routing = { groupAreaRatio: 1, ...deriveInternalGainRoutingGeometry(solar.glazingArea, inertia.Hgis, inertia.Hgmqs, context),
        eq361SurfaceLossFactor: calculateEq361SurfaceLossFactor(solar.glazingArea, Hges, context), context };
      const routed = routeInternalRadiativeGains({ ...routing, radiativeZonePower: internal.radiative });
      // REQ-051/052: exterior-reference correction enters once, before hydraulic demand.
      // Keep the original SF expression exactly when all its inlets retain exterior temperature.
      const baseFluxesBeforeStorageRecovery = { φi: watts(('supplyAir' in ventilation || fromGroups !== undefined
        ? solar.direct + internal.convective + enteringAirCorrectionW : solar.direct + internal.convective) + fans.injectedHeat),
        φs: watts(solar.diffuseShortwave + routed.surfaceRadiativePower),
        φmq: watts(solar.diffuseLongwave + routed.massRadiativePower),
        φsl: watts(solar.fs2 + solar.ftvc), φsh: solar.envelopeRadiation };
      const asking = { endHour: hour, previous: state.connected, coldWaterBasis: 'SITE_CORRECTED',
        coldWater: { endHour: hour, temperature: coldWaterTemperature }, outdoorAirC: climate.temperature, ...airOfHeatPump(previousAir, climate.temperature),
        ecsServiceAuthorized: true, ambientDispatch: { kind: 'TH_C', generationHeatingSeason: effectiveHeating.authorized },
        coolingSetpoint: celsiusToKelvin(control.cooling),
        heatingDemand: { thermal: { groupId: group.id, endHour: hour, inertia: inertiaDeclaration,
          externalTemperature: celsiusToKelvin(climate.temperature),
          externalConductances: { Hgei: wattsPerKelvin(heatCapacityFlow), Hges, ...massSource },
          baseFluxesBeforeStorageRecovery, heatingSetpoint: celsiusToKelvin(control.heating),
          restartHeatingSetpoint: celsiusToKelvin(relaunch.target), effectiveHeatingAuthorized: effectiveHeating.authorized,
          // REQ-089 §8.1.3.3.2: the group's cooling emitter beside the hydronic heating one, heating priority (A 18259).
          ...(cooledOpening === undefined ? {} : { cooling: cooledOpening.thermal }) },
        emitter: input.emitter, hydraulic, generationControl: input.generationControl,
        radiativeRecoveryRouting: { glazingAreaM2: solar.glazingArea, eq361SurfaceLossFactor: routing.eq361SurfaceLossFactor },
        outdoorAirC: climate.temperature, unheatedBufferFactor: input.unheatedBufferFactor, relaunch: restarting } } as const;
      const together = plant === undefined ? undefined : yield* askTogether<ReturnType<typeof prepared.ask>>(plant, state.connected.storage.othersCarry,
        (beside, before) => prepared.ask({ ...asking, beside }, before), ({ demand, water }) => ({ airK: demand.heating.finalState.air, asked: zoneOnPlantHour({ network: demand.network,
          designMeanC: input.generationControl.distributionMaximumC, heatingAuthorized: effectiveHeating.authorized, drawnWh: water.demand.energyDemand, water: water.secondary }, plant.homes) }));
      const connected = prepared.evaluate({ ...asking, beside: together?.beside }, together?.asked.demand.heating);
      const moisture = calculateDhMoistureHour({ groupId: group.id, endHour: hour,
        previous: { groupId: group.id, endHour: state.endHour, humidity: state.humidity }, volume: group.volume,
        previousAirDensity: densityWithVapour(previousAir),
        inlets: inlets.map(inlet => ({ id: inlet.id, massFlowKgPerS: inlet.massFlowKgPerS, humidityKgPerKg: inlet.air.humidityRatio })),
        // ✅ §4.1 Eq40: 55g/h per awake equivalent adult; no kitchen/WC process injection (§8.3).
        internalProductionKgPerS: occupancyDensity * zone.area * schedule.getSchedule(control.dayOfYear, control.hourOfDay).occupancyRate * .055 / 3600,
        // AMB-064: an uncooled group has no cooling emitter, and the cooled group's split emitter has no local fans
        // (Gest_VCV = 0, refused upstream otherwise), so Q_m_recirc_eff = 0 and there is no dehumidification (Eq834).
        dehumidification: 'NONE' });
      const heating = connected.heatingDemand.heating;
      // §8.1.3.3.2: consume the cooling member of this same chosen thermal successor.
      const groupCooling = 'cooling' in heating ? heating.cooling : undefined;
      if ((groupCooling === undefined) !== (cooledInput === undefined)) throw new Error('Shared Th-C cooled group step lost its cooling branch.');
      // REQ-089: the cooling generation and its successors (`closeCooledGroupHour`); θaval,fr is the group's θi,moy (Eq1013).
      // The cooler is its own generation: no heat-pump time is subtracted (A 29590–29598).
      const cooledClosing = cooledInput === undefined || cooledOpening === undefined || groupCooling === undefined || cooler === undefined
        ? undefined
        : closeCooledGroupHour({ opened: cooledOpening, effectiveHeatingAuthorized: effectiveHeating.authorized, emission: groupCooling,
          previous: state.cooling!, owner: cooledInput.coolingGenerator, generate: ({ seasonType, requestedEnergyIncludingCarry }) => ({
            cooling: calculateAirToAirCoolingHour(cooler, { generatorId: cooler.generatorId, generationId: cooler.generationId,
              groupId: cooler.groupId, endHour: hour, seasonType, outdoorAirC: climate.temperature, requestedEnergyIncludingCarry,
              indoorAirC: kelvinToCelsius(heating.meanTemperatures.air) }).cooling, diagnostics: {} }) });
      if ((cooledClosing === undefined) !== (cooledInput === undefined)) throw new Error('Shared Th-C cooled group lost its cooling generation.');
      // AMB-164: one generation, so one count. Its hot water goes through a tank, which is judged apart.
      const undersizedHours = countUndersizedHours(state.undersizedHours.heating, [connected.service.heatingCarry], restarting);
      const successor: ResidentialSharedThCState = { ...state, endHour: hour, thermal: heating.finalState,
        ...('nextSupply' in ventilation ? { previousSupply: ventilation.nextSupply } : {}),
        connected: connected.checkpoint, humidity: moisture.endpoint.humidity,
        operativeTemperature: heating.operativeTemperature, openingStates: openings === undefined ? [] : openings.states,
        shutterHistory, ...(automaticShutters ? { shutterBranches: integrator.automaticShutterBranches() } : {}), effectiveHeating, restartHeatingTarget: relaunch.target,
        undersizedHours: { heating: undersizedHours, ecs: undersizedHours }, ...fans.successor,
        ...(cooledClosing === undefined ? {} : { cooling: cooledClosing.state }) };
      // ✅ §4.6.3.1.3/§13.4.3.1.2: the source history is fresh generation-entry thermal need.
      season.append({ iteration, occupied: control.occupied, thetaOpZeroPowerC: heating.behaviorLine.thetaSd0,
        qSysChWh: connected.heatingDemand.seasonFreshHeatingNeed + heatOfCoils(ventilation),
        // REQ-089 §4.6.3.2.4: MG_bfr on the fresh effective Q_req_gen_fr(h) (`closeCooledGroupHour`).
        ...(cooledClosing === undefined ? {} : { qReqGenFrWh: cooledClosing.qReqGenFrWh }) });
      // REQ101: trials and failed physics/season booking never advance the buffer clock.
      integrator.commitSolarizedBufferHour(iteration);
      const completeSuccessor: ResidentialSharedThCState = { ...successor,
        ...(integrator.hasSolarizedBuffers() ? { solarizedBuffers: integrator.solarizedBufferCheckpoint() } : {}) };
      // As for the direct loop, copies belong at the checkpoint and observation
      // boundaries. The annual consumer only reads the newly constructed state.
      state = completeSuccessor;
      checkpointKind = 'CALCULATED_SUCCESSOR';
      return { endHour: hour, conditionalOrigin: { ...origin }, ownSeason, effectiveHeating, relaunch,
        ceilingFans: fans.hour, connected, heating, moisture, solar, openings, ventilation, airflow: flow, ...(fromGroups === undefined ? {} : { otherGroups: exchangeWithGroups(flow.hallMassFlow, fromGroups) }),
        ...(cooledClosing === undefined ? {} : { cooledGroup: cooledClosing.cooledGroup }),
        heatCapacityFlow, pressureResidualKgPerS: pressure.massBalanceResidual,
        ...('supplyAir' in ventilation ? { enteringAirCorrectionW, physicalAirInlets: inlets } : {}),
        // REQ-087 §4.7 Eq93: household-appliance electricity = the same hour's equipment gain; balance only, never Cef.
        householdAppliances: wattHours(equipment),
        electricity: { ...connected.electricity, lighting: wattHours(lighting),
          ventilationAuxiliary: wattHours(ventilation.diagnostics.fanElectricityWh +
            ('exchangerElectricityWh' in ventilation.diagnostics ? ventilation.diagnostics.exchangerElectricityWh : 0) + fans.electricity) },
        undersizing: { heating: undersizingOf(successor.undersizedHours.heating), ecs: undersizingOf(successor.undersizedHours.ecs) },
        nextState: state,
        bayOpeningConvention: 'engineering:AMB-055:temperature-only-memory-carry' as const };
    },
  };
}
