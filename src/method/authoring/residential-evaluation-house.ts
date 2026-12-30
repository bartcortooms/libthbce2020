/**
 * House-level checks shared across installation types. These cover the building,
 * weather, scenario, conventional Th-B equipment and Cep eligibility
 * (REQ-071/075/079/090). Optional limits use the caller's actualEquipment.
 */
import { ConsumerInputError, requireInput } from '../composition/consumer-input.js';
export { ConsumerInputError, requireInput, sameDeclaration, requireSiteBaseTemperatureOperand, requireTable96Applicability } from '../composition/consumer-input.js';
import { captureSolarizedBufferData, SolarizedBufferInputError, type SolarizedBufferBesideOthers, type SolarizedBufferDeclaration } from '../core/building/solarized-buffer.js';
import { BuildingImpl, ZoneImpl } from '../core/building/building.js';
import { isOneHome } from '../core/building/one-home.js';
import { EnvelopeImpl } from '../core/building/envelope.js';
import { UsageType, type Building } from '../core/building/types.js';
import { requireMiDwellingAreaIdentity } from '../core/internal-gains/occupancy-calculator.js';
import type { SlabSoilConductivityDeclaration, SlabSoilConductivityProvenance } from '../core/building/slab-soil-conductivity.js';
import { resolveBuildingRegulatoryReferenceSurface, resolveBuildingRegulatoryUsage, RegulatoryReferenceSurfaceError } from '../core/building/regulatory-reference-surface.js';
import { BuildingUsage, NoiseZone } from '../core/regulatory/types.js';
import { residentialEdition, uses2026Envelope } from '../core/regulatory/residential-edition.js';
import { BbioMaxCalculator } from '../core/regulatory/calculators/bbio-max-calculator.js';
import { calculateMbbruit } from '../core/regulatory/modulation/building-modulation.js';
import { calculateResidentialDhMaximumRaw } from '../core/regulatory/calculators/dh-maximum-raw.js';
import { calculateResidentialMiMaximaRaw, ResidentialMiMaximaInputError } from '../core/regulatory/calculators/residential-mi-maxima-raw.js';
import { calculateResidentialCollectiveMaximaRaw } from '../core/regulatory/calculators/residential-collective-maxima-raw.js';
import { resolveRegulatoryInfiltrationScreening, InfiltrationScreeningInputError, type InfiltrationScreeningDeclaration } from '../core/ventilation/infiltration-calculator.js';
import { resolveFixedSfPeakDuration, FixedSfPeakDurationInputError, type FixedSfDurationOwner } from '../core/ventilation/fixed-sf-peak-duration.js';
import { BbioCalculator } from '../indicators/bbio/bbio-calculator.js';
import { calculateBuildingThermalBridgeRatio } from '../indicators/bbio/thermal-bridge-ratio.js';
import { realHallZones, resolveBbioGroupReferenceSurfaces } from '../simulation/bbio-needs.js';
import { ResidentialCarrierCepInputError } from '../indicators/cep/residential-carrier-cep.js';
import { ResidentialElectricCepInputError } from '../indicators/cep/residential-carrier-cep.js';
import type { SimulationConfig } from '../simulation/types.js';
import { AnnualSimulation } from '../simulation/annual-simulation.js';
import { SharedZoneBbioInputError, sharedZonesOf, type SharedZoneBbioDeclaration, type SharedZoneBbioInput } from '../simulation/shared-zone-bbio.js';
import { OrdinaryBbioHumidityInputError, requireOrdinaryBbioInitialHumidity } from '../simulation/ordinary-bbio-moisture.js';
import { ResidentialThCAnnualInputError } from '../simulation/annual-thc.js';
import { assessLaterCepEnvelope, finishedValuesBeforeMay2026, type ResidentialHeatingFloor } from './residential-later-cep-admission.js';
import { residentialAssumptionWarnings } from './residential-assumption-paths.js';
import { bbioComparisonBasis, isBbioComparisonProfile, unknownBbioProfile } from '../simulation/bbio-comparison.js';
import type { ResidentialBbioValue, ResidentialBuildingDeclaration, ResidentialCepValue, ResidentialComputedCepValue,
  ResidentialDhDeclarations, ResidentialDhValue, ResidentialEngineIdentity, ResidentialEquipment, ResidentialEquipmentService,
  ResidentialEvaluationResult, ResidentialEvaluationWeather, ResidentialHouseRequest, ResidentialOutcome,
  ResidentialThCValue, ResidentialUnsupportedReason } from './residential-evaluation-types.js';

/** Refuse an unsupported installation before reading Th-C inputs, including triple-service pumps. */
export function finalEnergyEquipmentUnsupported(): ResidentialUnsupportedReason {
  return { code: 'FINAL_ENERGY_EQUIPMENT_UNSUPPORTED', inputPaths: ['scenario', 'actualEquipment'],
    message: 'This installation has no Th-C calculation. The reversible triple-service heat pump supports Bbio and DH only.' };
}

/** Preserve numeric declarations; elected duration must be eligible before annual work. */
export function requireFixedSfDuration(system: unknown, path: string): unknown {
  if (system === null || typeof system !== 'object') return undefined;
  const fanRecord = Object.getOwnPropertyDescriptor(system, 'fans');
  // The system validator reports missing fan declarations.
  if (fanRecord === undefined) return undefined;
  requireInput(fanRecord.enumerable === true && 'value' in fanRecord, 'INVALID_DECLARATION',
    [`${path}.fans.peakHoursPerWeek`], 'Duration preflight requires its own enumerable stable fan record.');
  const fans: unknown = fanRecord.value;
  if (fans === null || typeof fans !== 'object') return undefined;
  const operand = Object.getOwnPropertyDescriptor(fans, 'peakHoursPerWeek');
  if (operand === undefined) return undefined;
  requireInput(operand.enumerable === true && 'value' in operand, 'INVALID_DECLARATION',
    [`${path}.fans.peakHoursPerWeek`], 'Duration preflight requires its own enumerable stable data operand.');
  const value: unknown = operand.value;
  if (typeof value === 'number' || value === undefined) return value;
  try { resolveFixedSfPeakDuration(value, system as FixedSfDurationOwner); }
  catch (error) {
    if (!(error instanceof FixedSfPeakDurationInputError)) throw error;
    requireInput(false, 'INVALID_DECLARATION', [error.ownerOperand === undefined ? `${path}.fans.peakHoursPerWeek${error.operand}` : `${path}${error.ownerOperand}`], error.message);
  }
  return value;
}

const services: readonly ResidentialEquipmentService[] = ['heating', 'ventilation', 'domesticHotWater', 'cooling', 'ceilingFans'];

/** Check the flags, the groups and the homes of one zone. */
function requireResidentialZone(zone: ResidentialBuildingDeclaration['zones'][number], at: string, sharedZoneBbio: SharedZoneBbioInput | undefined): void {
  requireInput(zone != null && (zone.usage === UsageType.SINGLE_FAMILY_HOUSE || zone.usage === UsageType.COLLECTIVE_HOUSING) &&
    Array.isArray(zone.groups) && (sharedZoneBbio === undefined ? zone.groups.length === 1
      : sharedZoneBbio?.hall === 'NONE' ? zone.groups.length === 1
        : (sharedZoneBbio?.hall === 'FICTITIOUS' || sharedZoneBbio?.hall === 'REAL') && zone.groups.length >= 2),
  'UNSUPPORTED_RESIDENTIAL_SCOPE', [at], 'Declare one residential group; an explicit Bbio sharedZoneBbio boundary requires NONE Hall for one group or FICTITIOUS/REAL Hall for two or more.');
  requireInput(typeof zone.isHeated === 'boolean' && typeof zone.isCooled === 'boolean',
    'MISSING_INPUT', [`${at}.isHeated`, `${at}.isCooled`], 'Actual evaluated heating/cooling flags must be explicit.');
  if (zone.usage === UsageType.SINGLE_FAMILY_HOUSE) {
    // AMB-006. Require both dwelling area and count for Eq. 32 before annual calculations.
    const dwellingInfo = zone.dwellingInfo;
    const path = `${at}.dwellingInfo`;
    requireInput(dwellingInfo !== undefined, 'MISSING_INPUT', [path],
      'Single-family occupancy requires explicit dwelling information.');
    requireInput(dwellingInfo !== null && typeof dwellingInfo === 'object' && !Array.isArray(dwellingInfo),
      'INVALID_DECLARATION', [path], 'Single-family dwelling information must be an object.');
    requireInput(dwellingInfo.averageDwellingArea !== undefined, 'MISSING_INPUT', [`${path}.averageDwellingArea`],
      'Single-family occupancy requires an explicit average dwelling area.');
    requireInput(Number.isFinite(dwellingInfo.averageDwellingArea) && dwellingInfo.averageDwellingArea > 0,
      'INVALID_DECLARATION', [`${path}.averageDwellingArea`], 'Average dwelling area must be positive and finite.');
    requireInput(dwellingInfo.numberOfDwellings !== undefined, 'MISSING_INPUT', [`${path}.numberOfDwellings`],
      'Single-family occupancy requires an explicit dwelling count.');
    requireInput(Number.isInteger(dwellingInfo.numberOfDwellings) && dwellingInfo.numberOfDwellings > 0,
      'INVALID_DECLARATION', [`${path}.numberOfDwellings`], 'Dwelling count must be a positive integer.');
    try { requireMiDwellingAreaIdentity(zone.groups.reduce((sum, group) => sum + group.area, 0),
      dwellingInfo.averageDwellingArea, dwellingInfo.numberOfDwellings, zone.groups.length); }
    catch (error) {
      throw new ConsumerInputError({ code: 'INVALID_DECLARATION',
        inputPaths: [`${path}.averageDwellingArea`, `${path}.numberOfDwellings`, `${at}.groups`],
        message: error instanceof Error ? error.message : String(error) });
    }
  }
}

/** Check that a zone which gives its own area or volume gives the sum of its groups. */
function requireZoneTotals(zone: ResidentialBuildingDeclaration['zones'][number], at: string): void {
  // Class-backed inputs are structurally admitted too. Check derived getters
  // before cloning, because structuredClone and JSON omit prototype getters.
  if ('area' in zone) requireInput(zone.area === zone.groups.reduce((sum, group) => sum + group.area, 0), 'INVALID_DECLARATION', [`${at}.area`], 'Zone area must equal the sum of its actual group areas.');
  if ('volume' in zone) requireInput(zone.volume === zone.groups.reduce((sum, group) => sum + group.volume, 0), 'INVALID_DECLARATION', [`${at}.volume`], 'Zone volume must equal the sum of its actual group volumes.');
}

/** The declaration of the air that the groups of one zone share. The only zone of a building has any that is given. */
function sharedAirOf(zones: readonly { readonly id: string }[], zone: { readonly id: string }, sharedZoneBbio: SharedZoneBbioDeclaration | undefined): SharedZoneBbioInput | undefined {
  const declared = sharedZonesOf(sharedZoneBbio);
  return zones.length === 1 ? declared[0] : declared.find(shared => shared?.zoneId === zone?.id);
}

/** A list has one entry for each zone with several groups, and no other. */
function requireSharedZones(zones: ResidentialBuildingDeclaration['zones'], sharedZoneBbio: SharedZoneBbioDeclaration | undefined): void {
  const declared = sharedZonesOf(sharedZoneBbio), ids = declared.map(shared => shared?.zoneId);
  requireInput(!Array.isArray(sharedZoneBbio) || declared.length > 0 && new Set(ids).size === ids.length && ids.every(id => zones.some(zone => zone?.id === id)),
    'INVALID_DECLARATION', ['bbio.sharedZoneBbio'], 'A list of shared zones has one entry for each zone with several groups, by its zoneId.');
  if (zones.length > 1) requireInput(declared.every(shared => (shared?.hall === 'FICTITIOUS' || shared?.hall === 'REAL') && zones.some(zone => zone?.id === shared.zoneId)),
    'INVALID_DECLARATION', ['bbio.sharedZoneBbio'], 'Beside another zone, only a zone with several groups has a declaration of shared air, by its zoneId.');
}

/**
 * 📋 AMB-197: a building of flats can have a second zone in Th-B. No air, wall, mass or season of Th-B joins two zones.
 * A sunlit space beside both sees the air of the hour before in each (Annexe III Eq. 108), and all groups have the same hour here.
 * The two differ in winter crossing (Annexe III §5.6.3.1.3 and FAQ RE2020-018). Each can have several groups.
 */
function requireSeparateZones({ zones }: ResidentialBuildingDeclaration): void {
  requireInput(zones.length === 2 && zones.every(zone => zone?.usage === UsageType.COLLECTIVE_HOUSING) &&
    zones[0].infiltrationGeometry?.winterTraversant !== zones[1].infiltrationGeometry?.winterTraversant,
  'UNSUPPORTED_RESIDENTIAL_SCOPE', ['building.zones'],
  'Declare one residential zone. For Bbio, flats can have two zones: one crossing in winter and one not.');
}

/**
 * Check collection and zone flags before constructing the building.
 * Each zone derives its area and volume from its groups. Only a study of Bbio alone can have `severalZones`.
 */
export function authorResidentialBuilding(input: ResidentialBuildingDeclaration, sharedZoneBbio?: SharedZoneBbioDeclaration, severalZones = false): Building {
  // REQ-101: reject the new outer/nested buffer accessors before structuredClone can invoke them.
  let capturedBuffers: readonly SolarizedBufferDeclaration[] | undefined;
  if (input !== null && typeof input === 'object') {
    const descriptor = Object.getOwnPropertyDescriptor(input, 'solarizedBuffers');
    if (descriptor !== undefined) {
      if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new SolarizedBufferInputError('building.solarizedBuffers requires enumerable own data.');
      capturedBuffers = captureSolarizedBufferData<readonly SolarizedBufferDeclaration[]>(descriptor.value, 'building.solarizedBuffers');
    }
  }
  requireInput(input !== null && typeof input === 'object' && Array.isArray(input.zones) && (input.zones.length === 1 || severalZones && input.zones.length > 1),
    'UNSUPPORTED_RESIDENTIAL_SCOPE', ['building.zones'], 'Exactly one residential source zone is supported.');
  if (input.zones.length > 1) requireSeparateZones(input);
  requireSharedZones(input.zones, sharedZoneBbio);
  input.zones.forEach((zone, index) => requireResidentialZone(zone, `building.zones[${index}]`, sharedAirOf(input.zones, zone, sharedZoneBbio)));
  for (const key of ['walls', 'windows', 'floors', 'roofs', 'linearThermalBridges', 'pointThermalBridges'] as const) {
    requireInput(Array.isArray(input.envelope?.[key]), 'MISSING_INPUT', [`building.envelope.${key}`], 'Envelope inventories must be explicit, including empty arrays.');
  }
  input.zones.forEach((zone, index) => requireZoneTotals(zone, `building.zones[${index}]`));
  const lit = input.envelope.windows.findIndex(window => window?.lights !== undefined);
  requireInput(lit < 0, 'INVALID_DECLARATION', [`building.envelope.windows[${lit}].lights`], 'Leave out `lights` in a home. Only the windows of a sports hall (use 25) say which rooms they light (AMB-501).');
  const copy = globalThis.structuredClone(capturedBuffers === undefined ? input : { ...input, solarizedBuffers: capturedBuffers }) as Building;
  const zones = copy.zones.map(({ area: _area, volume: _volume, ...zoneFields }) => Object.assign(new ZoneImpl(zoneFields), zoneFields));
  const envelope = Object.assign(new EnvelopeImpl(copy.envelope, copy.id), copy.envelope);
  const { heatedFloorArea: _heated, usefulFloorArea: _useful, zones: _zones, envelope: _envelope, ...buildingFields } = copy;
  return Object.assign(new BuildingImpl({ ...buildingFields, zones, envelope }), buildingFields);
}

/**
 * AMB-371: a sunlit space has one temperature for all groups around it (Annexe III Eq. 108), so a study with only some of them has no year of its own.
 * `beside` is there when the years of the others run in the same hour. Th-B has no such years.
 */
export function requireAllAroundSpaces({ zones, solarizedBuffers = [] }: Pick<Building, 'zones' | 'solarizedBuffers'>, inTheSameHour = true): void {
  const own = zones.flatMap(({ groups }) => groups.map(({ id }) => id));
  solarizedBuffers.forEach((space: SolarizedBufferBesideOthers, i) => {
    const known = [...own, ...(inTheSameHour ? space.beside ?? [] : []).map(({ groupId }) => groupId)];
    requireInput(!Array.isArray(space.linkedGroupIds) || space.linkedGroupIds.every(id => known.includes(id)), 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`building.solarizedBuffers[${i}].linkedGroupIds`],
      'This sunlit space also touches groups of another study. Calculate DH and Cep of all of them together, with simulateZones or simulateGroups, and Bbio with one study that holds them all.');
  });
}

export function requireScenario(request: ResidentialHouseRequest): void {
  requireInput(typeof request.id === 'string' && request.id.trim().length > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(request.permitDepositDate) &&
    Number.isFinite(Date.parse(request.permitDepositDate)) &&
    new Date(request.permitDepositDate).toISOString().slice(0, 10) === request.permitDepositDate,
  'INVALID_DECLARATION', ['id', 'permitDepositDate'], 'A request id and real Gregorian permit-deposit date are required.');
  requireInput(request.scenario != null && typeof request.scenario.id === 'string' && request.scenario.id.trim().length > 0 &&
    Array.isArray(request.assumptions), 'MISSING_INPUT', ['scenario', 'assumptions'], 'Name the evaluated scenario and provide its explicit assumption list.');
  for (const assumption of request.assumptions) requireInput(
    assumption != null && typeof assumption.inputPath === 'string' && assumption.inputPath.trim().length > 0 &&
    typeof assumption.description === 'string' && assumption.description.trim().length > 0 &&
    typeof assumption.source === 'string' && assumption.source.trim().length > 0 &&
    (assumption.basis === 'CALLER_ASSUMPTION' || assumption.basis === 'SOURCE_DECLARATION'),
  'INVALID_DECLARATION', ['assumptions'], 'Every caller-owned assumption needs its path, description, basis and source.');
}

export function selectedEquipment(request: ResidentialHouseRequest): ResidentialEquipment {
  requireScenario(request);
  for (const service of services) requireInput(typeof request.actualEquipment?.[service] === 'string',
    'MISSING_INPUT', [`actualEquipment.${service}`], 'Actual equipment selections must be explicit.');
  const sharedTopologyAgrees = (equipment: ResidentialEquipment) =>
    (equipment.heating === 'HEAT_PUMP_DOUBLE_SERVICE') === (equipment.domesticHotWater === 'HEAT_PUMP_DOUBLE_SERVICE') &&
    (equipment.heating === 'HEAT_PUMP_TRIPLE_SERVICE') === (equipment.domesticHotWater === 'HEAT_PUMP_TRIPLE_SERVICE');
  requireInput(sharedTopologyAgrees(request.actualEquipment), 'INVALID_DECLARATION', ['actualEquipment'],
    'A shared double- or triple-service heat pump must be identified in both heating and domestic hot water.');
  if (request.scenario.kind === 'ACTUAL') return request.actualEquipment;
  requireInput(request.scenario.kind === 'REFERENCE_EQUIPMENT' && Array.isArray(request.scenario.deviations),
    'INVALID_DECLARATION', ['scenario'], 'Select ACTUAL or an explicitly authored REFERENCE_EQUIPMENT scenario.');
  const scenario = request.scenario;
  const differing = services.filter(service => request.actualEquipment[service] !== scenario.equipment?.[service]);
  const declared = scenario.deviations.map(deviation => deviation?.service);
  requireInput(declared.length === differing.length && new Set(declared).size === declared.length &&
    differing.every(service => declared.includes(service)) &&
    scenario.deviations.every(deviation => typeof deviation?.reason === 'string' && deviation.reason.trim().length > 0),
  'SCENARIO_DEVIATIONS_MISMATCH', ['actualEquipment', 'scenario.equipment', 'scenario.deviations'], 'Explain exactly every actual-to-reference equipment difference.');
  for (const service of services) requireInput(typeof scenario.equipment?.[service] === 'string',
    'MISSING_INPUT', [`scenario.equipment.${service}`], 'Reference equipment selections must be explicit.');
  requireInput(sharedTopologyAgrees(scenario.equipment), 'INVALID_DECLARATION', ['scenario.equipment'],
    'A shared reference heat pump must be identified in both services.');
  return scenario.equipment;
}

/**
 * REQ-086/087: the local-electricity scope of the installed uses at `path` (their declaring section), before any year.
 * Electrical storage has no calculation model anywhere in Annexe III, and cogeneration is outside this slice, so either is a
 * scope refusal at its own path, not an engine declaration error. Absent storage (the engine requires its explicit NONE
 * separately), NONE and PHOTOVOLTAIC pass; an unknown production label stays with the Th-C installed-use check. On a composed
 * request the house cannot declare the production (the LOCAL_PRODUCTION binding selects it, and the composer refuses a
 * house-declared one), so only the storage half can refuse there.
 */
export function requireSupportedLocalElectricity(installedUses: unknown, path: string): void {
  const uses = installedUses !== null && typeof installedUses === 'object' ? installedUses as Readonly<Record<string, unknown>> : {};
  const storage = uses.electricalStorage;
  requireInput(storage === undefined || storage === 'NONE', 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.electricalStorage`],
    'Electrical storage has no calculation model in Annexe III; only NONE is admitted.');
  const production = uses.localElectricityProduction;
  requireInput(production !== 'COGENERATION' && production !== 'PHOTOVOLTAIC_AND_COGENERATION', 'UNSUPPORTED_RESIDENTIAL_SCOPE',
    [`${path}.localElectricityProduction`],
    'Cogeneration (Eqs2520–2522, 2531) is outside this slice; only building photovoltaic production is admitted.');
}
/** Map only the regulatory screening declaration failure to its actual mode field. */
export function requireRegulatoryScreening(declaration: InfiltrationScreeningDeclaration, path: string): void {
  try { resolveRegulatoryInfiltrationScreening(declaration); }
  catch (error) {
    if (!(error instanceof InfiltrationScreeningInputError)) throw error;
    throw new ConsumerInputError({ code: error.code, inputPaths: [path], message: error.message });
  }
}

export function preparedWeather<K extends 'bbio' | 'dh' | 'thc'>(
  request: Pick<ResidentialHouseRequest, 'building'>, weather: ResidentialEvaluationWeather, indicator: K,
): NonNullable<ResidentialEvaluationWeather[K]> {
  const year = weather[indicator];
  requireInput(year !== undefined, 'MISSING_INPUT', [`weather.${indicator}`], 'Load the requested weather separately through the public weather entry.');
  requireInput(year.scenario === (indicator === 'dh' ? 'Th-D' : 'Th-BC') &&
    typeof year.data?.getHour === 'function' && year.data.data.length === 8760 &&
    year.data.location.zone === request.building.location.climateZone &&
    year.data.location.altitude === request.building.location.altitude &&
    year.data.location.latitude === request.building.location.latitude &&
    year.data.location.longitude === request.building.location.longitude &&
    typeof year.provenance?.source === 'string' && year.provenance.source.trim().length > 0 &&
    typeof year.provenance.id === 'string' && year.provenance.id.trim().length > 0,
  'WEATHER_MISMATCH', [`weather.${indicator}`, 'building.location'], 'Prepared scenario weather, site and named provenance must agree; loaded years are not JSON transports.');
  return year;
}

export async function outcome<T>(calculate: () => T | Promise<T>): Promise<ResidentialOutcome<T>> {
  try { return { status: 'computed', value: await calculate() }; }
  catch (error) {
    if (error instanceof ResidentialElectricCepInputError || error instanceof ResidentialCarrierCepInputError) return { status: 'unsupported', reasons: [{ code: error.code,
      inputPaths: error.inputPaths, message: error.message }] };
    if (error instanceof ResidentialThCAnnualInputError) return { status: 'unsupported', reasons: [{ code: 'INVALID_DECLARATION',
      inputPaths: error.inputPaths, message: error.message }] };
    if (error instanceof ResidentialMiMaximaInputError) return { status: 'unsupported', reasons: [{
      code: error.inputPath === 'limits.maxima.edition' ? 'RESIDENTIAL_MAXIMA_EDITION_UNSUPPORTED' : 'INVALID_DECLARATION',
      inputPaths: [error.inputPath], message: error.message }] };
    if (error instanceof SharedZoneBbioInputError) return { status: 'unsupported', reasons: [{ code: 'UNSUPPORTED_RESIDENTIAL_SCOPE',
      inputPaths: ['bbio.sharedZoneBbio'], message: error.message }] };
    if (error instanceof ConsumerInputError) return { status: 'unsupported', reasons: [...error.reasons] };
    // Do not disguise an arbitrary core failure as an unsupported family.
    return { status: 'execution_error', error: { name: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message : String(error) } };
  }
}

/** The optional Th-D manual-bay predecessor is startup memory, not a different installed bay. */
export function installedBayDeclaration(value: ResidentialDhDeclarations['bayOpenings']) {
  if (value === 'NONE') return value;
  if (!value || typeof value !== 'object') return value;
  const { initialTemperatureOnlyRatios: _startup, ...installed } = value;
  return installed;
}

/** The call contract of `evaluateResidential`: a nonempty unique indicator list and the caller's build identity. */
export function requireResidentialEvaluationCall(request: Pick<ResidentialHouseRequest, 'requestedIndicators'>,
  engine: ResidentialEngineIdentity): void {
  if (!Array.isArray(request.requestedIndicators) || request.requestedIndicators.length === 0 ||
      new Set(request.requestedIndicators).size !== request.requestedIndicators.length ||
      request.requestedIndicators.some(indicator => !['BBIO', 'DH', 'FINAL_ENERGY', 'CEP', 'CEP_NR'].includes(indicator))) {
    throw new TypeError('requestedIndicators must be a nonempty unique list of BBIO, DH, FINAL_ENERGY, CEP or CEP_NR.');
  }
  if (engine?.source === 'LIBRARY' && engine.packageVersion.trim()) return;
  if (engine?.source !== 'CALLER_BUILD_MANIFEST' || typeof engine.packageVersion !== 'string' ||
      !engine.packageVersion.trim() || typeof engine.revision !== 'string' || !engine.revision.trim()) {
    throw new TypeError('Supply the actual consuming build manifest identity; evaluation cannot infer a Git revision.');
  }
}

/** House result before adding each indicator's assumptions and equipment combination. */
export interface ResidentialEvaluationDraft extends Omit<ResidentialEvaluationResult, 'bbio' | 'dh' | 'finalEnergy' | 'cep' | 'cepNr'> {
  bbio?: ResidentialOutcome<ResidentialBbioValue>;
  dh?: ResidentialOutcome<ResidentialDhValue>;
  finalEnergy?: ResidentialOutcome<ResidentialThCValue>;
  cep?: ResidentialOutcome<ResidentialComputedCepValue>;
  cepNr?: ResidentialOutcome<ResidentialComputedCepValue>;
}
export function residentialEvaluationDraft(request: ResidentialHouseRequest, engine: ResidentialEngineIdentity): ResidentialEvaluationDraft {
  return { engine: globalThis.structuredClone(engine), requestId: request.id, actualEquipment: globalThis.structuredClone(request.actualEquipment),
    scenario: globalThis.structuredClone(request.scenario), assumptions: globalThis.structuredClone(request.assumptions),
    // Report unresolved assumption paths without changing indicator eligibility.
    assumptionWarnings: residentialAssumptionWarnings(request), limits: {} };
}

/** The bays with Venetian blinds that Bbio supports. */
export function requireOpenAirVenetians(building: Building): void {
  // REQ-024: actual buffer ownership is explicit even when an inner bay retains EXTERIOR_AIR metadata.
  for (const [index, bay] of building.envelope.windows.entries()) {
    if (bay.pmType !== 'store_venitien') continue;
    requireInput(bay.baySolar?.exposure === 'EXTERIOR_AIR' && bay.nonSolarizedBuffer === undefined &&
      !building.solarizedBuffers?.some(buffer => buffer.interfaceIds.includes(bay.id)),
    'UNSUPPORTED_RESIDENTIAL_SCOPE', [`building.envelope.windows[${index}].baySolar.exposure`,
      `building.envelope.windows[${index}].nonSolarizedBuffer`, 'building.solarizedBuffers'],
    'Venetian Bbio supports actual exterior-air bays; buffer-facing optics remain separate.');
  }
}

/** Bbio on conventional Th-B equipment; it never reads the installed equipment declarations. */
export function prepareResidentialBbio(request: Pick<ResidentialHouseRequest, 'bbio' | 'building'>,
  getBuilding: () => Building) {
    requireInput(request.bbio?.initialization !== undefined, 'MISSING_INPUT', ['bbio.initialization'], 'Declare the existing Bbio initialization policy explicitly.');
    const { sharedZoneBbio, initialHumidity } = request.bbio, declared = request.building?.zones;
    if (Array.isArray(declared)) requireInput(declared.every(zone => !(zone?.groups?.length >= 2) || sharedAirOf(declared, zone, sharedZoneBbio) !== undefined),
      'MISSING_INPUT', ['bbio.sharedZoneBbio'], 'Multiple real groups require the explicit shared-zone Bbio engineering boundary and every owned humidity start.');
    const building = getBuilding();
    requireInput(building.regulatoryReferenceSurface?.scope?.kind !== 'building-part' || !resolveBuildingRegulatoryUsage(building).residential,
      'UNSUPPORTED_RESIDENTIAL_SCOPE', ['building.regulatoryReferenceSurface.scope'],
      'Residential named-part Bbio requires validated complete-parts execution; use runBbioForBuildingParts.');
    requireAllAroundSpaces(building, false);
    requireOpenAirVenetians(building);
    const { initialization, comparisonProfile } = request.bbio;
    requireInput(comparisonProfile === undefined || isBbioComparisonProfile(comparisonProfile),
      'INVALID_DECLARATION', ['bbio.comparisonProfile'], unknownBbioProfile(comparisonProfile));
    requireInput(initialization.mode === 'fixed' && initialization.fixed !== undefined &&
      (initialization.fixed.air === 'setpoint' || Number.isFinite(initialization.fixed.air)) &&
      Number.isFinite(initialization.fixed.mass),
    'INVALID_DECLARATION', ['bbio.initialization'], 'Only fixed initialization with explicit finite air and mass temperatures (or setpoint air) is supported.');
    if (initialization.fixed.air === 'setpoint') {
      for (const [zone, { groups }] of building.zones.entries()) for (const [index, group] of groups.entries()) {
        requireInput(Number.isFinite(group.heatingSetpoint) && group.heatingSetpoint !== 0,
          'MISSING_INPUT', [`building.zones[${zone}].groups[${index}].heatingSetpoint`],
          'Setpoint initialization requires the explicit group heating setpoint consumed by the existing simulation.');
      }
    }
    resolveBbioGroupReferenceSurfaces(building, realHallZones(sharedZonesOf(sharedZoneBbio)));
    const ordinary = building.zones.filter(zone => sharedAirOf(building.zones, zone, sharedZoneBbio) === undefined);
    if (ordinary.length > 0) {
      requireInput(initialHumidity !== undefined, 'MISSING_INPUT', ['bbio.initialHumidity'],
        'Declare every actual group’s finite nonnegative kg/kg endHour0 humidity; no Bbio initial water is inferred.');
      try { requireOrdinaryBbioInitialHumidity(ordinary, initialHumidity); }
      catch (error) {
        if (!(error instanceof OrdinaryBbioHumidityInputError)) throw error;
        throw new ConsumerInputError({ code: 'INVALID_DECLARATION', inputPaths: ['bbio.initialHumidity'], message: error.message });
      }
    } else requireInput(initialHumidity === undefined, 'INVALID_DECLARATION', ['bbio.initialHumidity'],
      'Selected Bbio owns its starts inside sharedZoneBbio.initialHumidity; do not declare a second ordinary start.');
    // REQ-023: the ordinary residential pressure band is a separate authored fact.
    for (const [index, zone] of building.zones.entries()) {
      if (!ordinary.includes(zone)) continue;
      const path = `building.zones[${index}].infiltrationGeometry`;
      requireInput(zone.infiltrationGeometry !== undefined, 'MISSING_INPUT', [path],
        'Declare actual hZone, winterTraversant and the active pressureHeightBand; ceiling height cannot supply h_moy.');
      if (zone.usage === UsageType.SINGLE_FAMILY_HOUSE || zone.infiltrationGeometry.winterTraversant === true)
        requireInput(zone.infiltrationGeometry.pressureHeightBand !== undefined, 'MISSING_INPUT', [`${path}.pressureHeightBand`],
          'Declare the independently sourced Tableau 23 h_moy band; no band is inferred from zone extent or ceiling height.');
    }
    return { building, bbio: request.bbio };
}

const bbioYear = ({ building, bbio }: ReturnType<typeof prepareResidentialBbio>, climateData: SimulationConfig['climateData'],
  observations: Pick<SimulationConfig, 'onHour' | 'observeBays' | 'ledger'>) => new AnnualSimulation({ building, climateData,
  startHour: 0, endHour: 8759, timeStep: 3600, initialization: globalThis.structuredClone(bbio.initialization),
  sharedZoneBbio: bbio.sharedZoneBbio === undefined ? undefined : globalThis.structuredClone(bbio.sharedZoneBbio),
  initialHumidity: bbio.initialHumidity === undefined ? undefined : globalThis.structuredClone(bbio.initialHumidity),
  comparisonProfile: bbio.comparisonProfile,
  ...observations });

/** The start of the year of the Bbio, as `startResidentialYear` for the others. */
export function startResidentialBbio(inputs: ReturnType<typeof prepareResidentialBbio>, weather: ResidentialEvaluationWeather): void {
  bbioYear(inputs, preparedWeather({ building: inputs.building }, weather, 'bbio').data, {}).start();
  calculateBuildingThermalBridgeRatio(inputs.building);
}

export function evaluateResidentialBbio(getInputs: () => ReturnType<typeof prepareResidentialBbio>,
  weather: ResidentialEvaluationWeather, observations: Pick<SimulationConfig, 'onHour' | 'observeBays' | 'ledger'>) {
  return outcome(async () => {
    const { building, bbio } = getInputs();
    const year = preparedWeather({ building }, weather, 'bbio');
    const simulation = await bbioYear({ building, bbio }, year.data, observations).run();
    const value = new BbioCalculator().calculateFromSimulation(simulation, building);
    const permeabilityAreaRecaps = simulation.envelopePermeability?.zoneAreas;
    if (permeabilityAreaRecaps === undefined) {
      throw new Error('The actual Th-B simulation must supply its owned Eq.2393 area recaps.');
    }
    const linearBridgeLengthRecaps = simulation.linearBridgeLengthRecaps;
    if (linearBridgeLengthRecaps === undefined) {
      throw new Error('The actual Th-B simulation must supply its owned Eq.2399 linear-bridge length recaps.');
    }
    const envelopeSurfaceRecaps = simulation.envelopeSurfaceRecaps;
    if (envelopeSurfaceRecaps === undefined) {
      throw new Error('The actual Th-B simulation must supply its owned Eqs.2388–2392 surface recaps.');
    }
    const indicativeAirflow = simulation.indicativeAirflow;
    if (indicativeAirflow === undefined) {
      throw new Error('The actual Th-B simulation must supply its owned §13.1.3.7 indicative airflow report.');
    }
    const winterEnvelopeLosses = simulation.winterEnvelopeLosses;
    if (winterEnvelopeLosses === undefined) {
      throw new Error('The actual Th-B simulation must supply its owned Eq2407 winter defect report.');
    }
    const winterDefectLosses = { winterCoverage: { ...winterEnvelopeLosses.winterCoverage },
      zones: winterEnvelopeLosses.zones.map(zone => ({ zoneId: zone.zoneId, winterDefects: { ...zone.winterDefects } })) };
    return { unit: 'points' as const, componentUnit: 'kWh/m²/year' as const, energyUnit: 'Wh' as const,
      total: value.totalBbio, components: value.components, weightedComponents: value.weightedComponents,
      annualEnergy: value.annualEnergy, referenceSurface: value.referenceSurface, thermalBridgeRatio: value.thermalBridgeRatio,
      needsOutputs: value.needsOutputs, permeabilityAreaRecaps, linearBridgeLengthRecaps, envelopeSurfaceRecaps, indicativeAirflow, winterDefectLosses,
      ...(simulation.sharedZoneBbio === undefined ? {} : { sharedZoneBbio: simulation.sharedZoneBbio }),
      ...(simulation.ordinaryBbioMoisture === undefined ? {} : { ordinaryBbioMoisture: simulation.ordinaryBbioMoisture }),
      ...(simulation.engineeringAssumptions.length === 0 ? {} : { engineeringAssumptions: simulation.engineeringAssumptions }),
      ...(bbio.comparisonProfile === undefined ? {} : { comparison: bbioComparisonBasis(bbio.comparisonProfile) }),
      calculationBasis: 'TH_B_CONVENTIONAL_EQUIPMENT' as const, weather: { ...year.provenance, scenario: 'Th-BC' as const } };
  });
}

/** The facts that only the ceilings of flats have: every home, and a noise class that may be absent where no ceiling depends on it (AMB-289). */
function calculateMaxima(limit: NonNullable<NonNullable<ResidentialHouseRequest['limits']>['maxima']>, building: Building) {
  const flats = building.zones[0].usage === UsageType.COLLECTIVE_HOUSING;
  requireInput(flats || building.zones[0].usage === UsageType.SINGLE_FAMILY_HOUSE, 'UNSUPPORTED_RESIDENTIAL_SCOPE',
    ['building.zones[0].usage', 'limits.maxima'], 'The raw maxima exist for one maison individuelle or for flats.');
  requireInput(flats === 'usage' in limit, 'INVALID_DECLARATION', ['limits.maxima.usage', 'building.zones[0].usage'],
    'The maxima of flats name their usage, LOGEMENT_COLLECTIF. Those of a house do not.');
  requireInput('usage' in limit && limit.noise === undefined || (typeof building.noiseZone === 'string' && limit.noise?.zone === building.noiseZone),
    'INVALID_DECLARATION', ['limits.maxima.noise.zone', 'building.noiseZone'],
    'The selected maximum must use the evaluated part’s established BR exposure.');
  if (!('usage' in limit)) return calculateResidentialMiMaximaRaw(globalThis.structuredClone(limit));
  requireInput(building.zones.length === 1 && limit.zones === undefined && limit.dwellingCount === building.zones[0].dwellingInfo?.numberOfDwellings, 'INVALID_DECLARATION',
    ['limits.maxima.dwellingCount', 'building.zones[0].dwellingInfo.numberOfDwellings'], 'The maxima of flats must count the homes of this building.');
  return calculateResidentialCollectiveMaximaRaw(globalThis.structuredClone(limit));
}

/** Optional, independently evaluated limits; they read the caller's `actualEquipment` (via the scenario), never the installation. */
export async function evaluateResidentialLimits(request: ResidentialHouseRequest, limits: ResidentialEvaluationResult['limits'],
  getBuilding: () => Building): Promise<void> {
  if (request.limits?.bbio !== undefined) limits.bbio = await outcome(() => {
    // REQ-072: numeric later-edition indicators do not establish the optional Bbio ceiling edition.
    requireInput(request.permitDepositDate <= '2026-04-30', 'BBIO_LIMIT_EDITION_UNSUPPORTED',
      ['limits.bbio', 'permitDepositDate'],
      'The current Bbio maximum calculator is established only through the pre-May 2026 filing edition.');
    selectedEquipment(request);
    const building = getBuilding();
    const limit = request.limits!.bbio!;
    requireInput(limit.climateZone === String(building.location.climateZone) && limit.altitude === building.location.altitude &&
      limit.surfaceRef === building.regulatoryReferenceSurface?.value &&
      limit.buildingUsage === (building.zones[0].usage === UsageType.SINGLE_FAMILY_HOUSE
        ? BuildingUsage.MAISON_INDIVIDUELLE : BuildingUsage.LOGEMENT_COLLECTIF),
    'INVALID_DECLARATION', ['limits.bbio', 'building'], 'Bbio limit scope, surface, usage and site must match the evaluated building.');
    requireInput(request.limits!.bbio!.permitYear === Number(request.permitDepositDate.slice(0, 4)),
      'INVALID_DECLARATION', ['limits.bbio.permitYear', 'permitDepositDate'], 'Limit permit year must match the request date.');
    requireInput(limit.permitDepositDate === undefined || limit.permitDepositDate === request.permitDepositDate,
      'INVALID_DECLARATION', ['limits.bbio.permitDepositDate', 'permitDepositDate'],
      'A supplied Bbio ceiling filing date must match the evaluated request date.');
    // R172-4 I.X–XI: the threshold mean uses this part's matched SREF and actual NL, not scenario A_lgt.
    const dwellingCount = building.zones[0].dwellingInfo?.numberOfDwellings;
    const countPath = 'building.zones[0].dwellingInfo.numberOfDwellings';
    requireInput(dwellingCount !== undefined, 'MISSING_INPUT', [countPath],
      'The Bbio ceiling requires the evaluated part’s explicit dwelling count.');
    requireInput(Number.isInteger(dwellingCount) && dwellingCount > 0, 'INVALID_DECLARATION', [countPath],
      'The Bbio ceiling requires the evaluated part’s positive integer dwelling count.');
    requireInput(limit.surfaceMoyLgt !== undefined, 'MISSING_INPUT', ['limits.bbio.surfaceMoyLgt'],
      'The Bbio ceiling requires an explicit same-part mean dwelling surface.');
    requireInput(limit.surfaceMoyLgt === limit.surfaceRef / dwellingCount, 'INVALID_DECLARATION',
      ['limits.bbio.surfaceMoyLgt', 'building.regulatoryReferenceSurface', countPath],
      'The Bbio ceiling mean must equal the evaluated part’s SREF divided by its dwelling count.');
    // R172-4 III.I.1–2: the source primitive identifies branches whose coefficient depends on BR.
    if (calculateMbbruit(limit.buildingUsage, limit.climateZone, NoiseZone.BR2) !== 0) {
      requireInput(building.noiseZone !== undefined, 'MISSING_INPUT', ['building.noiseZone'],
        'The active Bbio noise modulation requires the evaluated part’s declared BR exposure.');
      requireInput(Object.values(NoiseZone).some(zone => zone === building.noiseZone), 'INVALID_DECLARATION',
        ['building.noiseZone'], 'The active Bbio ceiling requires this part’s declared BR1, BR2 or BR3 exposure.');
      requireInput(limit.noiseZone !== undefined, 'MISSING_INPUT', ['limits.bbio.noiseZone'],
        'The active Bbio ceiling requires an explicit BR exposure.');
      requireInput(limit.noiseZone === building.noiseZone, 'INVALID_DECLARATION',
        ['limits.bbio.noiseZone', 'building.noiseZone'],
        'The Bbio ceiling must use the evaluated part’s declared BR exposure.');
    }
    return new BbioMaxCalculator().calculate({ ...globalThis.structuredClone(limit),
      permitDepositDate: request.permitDepositDate });
  });
  if (request.limits?.maxima !== undefined) limits.maxima = await outcome(() => {
    // REQ-075: a selected MI part's raw limits have their own declared edition and operands.
    const equipment = selectedEquipment(request);
    const building = getBuilding();
    const limit = request.limits!.maxima!;
    requireInput(request.limits?.bbio === undefined, 'INVALID_DECLARATION',
      ['limits.bbio', 'limits.maxima'], 'Declare one Bbio ceiling route for the selected house.');
    requireInput(limit !== null && typeof limit === 'object' && limit.partId === building.id &&
      limit.permitDepositDate === request.permitDepositDate &&
      limit.climateZone === building.location.climateZone && limit.altitudeMeters === building.location.altitude,
    'INVALID_DECLARATION', ['limits.maxima', 'building', 'permitDepositDate'],
    'Raw maxima must describe the same selected part, filing date, climate and altitude.');
    let referenceSurface;
    try { referenceSurface = resolveBuildingRegulatoryReferenceSurface(building).surface; }
    catch (error) {
      if (error instanceof RegulatoryReferenceSurfaceError) throw new ConsumerInputError({ code: 'INVALID_DECLARATION',
        inputPaths: ['building.regulatoryReferenceSurface'], message: error.message });
      throw error;
    }
    requireInput(referenceSurface.value === limit.habitableReferenceArea && referenceSurface.basis === 'SHAB' &&
      (referenceSurface.scope.kind === 'whole-building' || referenceSurface.scope.partId === limit.partId),
      'INVALID_DECLARATION', ['limits.maxima.habitableReferenceArea', 'building.regulatoryReferenceSurface'],
      'The maximum must use this same selected part’s declared habitable Sref.');
    requireInput(request.cep === undefined || (request.cep !== null && request.cep.partId === limit.partId &&
      request.cep.edition === limit.edition && request.cep.applicability === limit.applicability?.kind),
    'INVALID_DECLARATION', ['limits.maxima', 'cep'],
    'The maximum and conditional Cep must select the same part, edition and ordinary applicability.');
    requireInput(limit.airConditioned === (equipment.cooling !== 'NONE') &&
      (request.cep === undefined || request.cep?.constraint?.category === limit.constraint?.category) &&
      (request.limits?.dh === undefined || request.limits.dh?.constraint?.category === limit.constraint?.category),
    'INVALID_DECLARATION', ['limits.maxima.constraint', 'limits.maxima.airConditioned', 'actualEquipment', 'cep', 'limits.dh'],
    'The selected ceiling must use the same installed cooling and established category declarations.');
    return calculateMaxima(limit, building);
  });
  if (request.limits?.dh !== undefined) limits.dh = await outcome(() => {
    const equipment = selectedEquipment(request);
    const building = getBuilding();
    const limit = request.limits!.dh!;
    requireInput(limit.partId === building.id && limit.climateZone === String(building.location.climateZone) &&
      limit.airConditioned === (equipment.cooling !== 'NONE') &&
      limit.usage === (building.zones[0].usage === UsageType.SINGLE_FAMILY_HOUSE
        ? BuildingUsage.MAISON_INDIVIDUELLE : BuildingUsage.LOGEMENT_COLLECTIF),
    'INVALID_DECLARATION', ['limits.dh', 'building', 'scenario'], 'DH raw limit must describe the same evaluated part, usage, climate and installed cooling.');
    requireInput(request.limits!.dh!.permitDepositDate === request.permitDepositDate,
      'INVALID_DECLARATION', ['limits.dh.permitDepositDate', 'permitDepositDate'], 'Limit permit date must match the request date.');
    // ✅ R172-4 Chapter V Part II (REQ-075, as the raw maxima and the Cep block): residential category 2 is
    // cumulative — cooled, H2d/H3, « altitude inférieure à 400 m » and bays « exposées au bruit BR2 ou BR3 ».
    // The DH calculator checks only cooling and climate, so the site facts are bound here.
    requireInput(limit.constraint?.category !== 2 || (limit.airConditioned === true &&
      (building.location.climateZone === 'H2d' || building.location.climateZone === 'H3') &&
      building.location.altitude < 400 && (building.noiseZone === 'BR2' || building.noiseZone === 'BR3')),
    'INVALID_DECLARATION', ['limits.dh.constraint.category', 'actualEquipment.cooling', 'building.location', 'building.noiseZone'],
    'Residential category 2 requires a cooled house in H2d/H3, below 400 m, with BR2/BR3 bay exposure (R172-4 Chapter V Part II).');
    // ✅ R172-4 Chapter I VI/X/XI: DH belongs to this part; Smoylgt = SREF / NL.
    const areaDependent = limit.usage === BuildingUsage.LOGEMENT_COLLECTIF &&
      (limit.constraint?.category === 2 || (limit.airConditioned && (limit.climateZone === 'H2d' || limit.climateZone === 'H3')));
    if (areaDependent || limit.dwellings !== undefined) {
      requireInput(limit.dwellings !== undefined, 'MISSING_INPUT', ['limits.dh.dwellings'],
        'The selected collective DH maximum requires this part’s explicit habitable Sref and dwelling count.');
      let referenceSurface;
      try { referenceSurface = resolveBuildingRegulatoryReferenceSurface(building).surface; }
      catch (error) {
        if (error instanceof RegulatoryReferenceSurfaceError) throw new ConsumerInputError({
          code: building.regulatoryReferenceSurface === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
          inputPaths: ['building.regulatoryReferenceSurface'], message: error.message });
        throw error;
      }
      const count = building.zones[0].dwellingInfo?.numberOfDwellings;
      requireInput(count !== undefined, 'MISSING_INPUT', ['building.zones[0].dwellingInfo.numberOfDwellings'],
        'The selected DH maximum requires the actual part’s dwelling count.');
      requireInput(Number.isSafeInteger(count) && count > 0 && limit.dwellings.count === count &&
        limit.dwellings.partId === building.id && limit.dwellings.habitableReferenceArea === referenceSurface.value &&
        referenceSurface.basis === 'SHAB' &&
        (referenceSurface.scope.kind === 'whole-building' || referenceSurface.scope.partId === building.id),
      'INVALID_DECLARATION', ['limits.dh.dwellings', 'building.regulatoryReferenceSurface', 'building.zones[0].dwellingInfo.numberOfDwellings'],
      'DH maximum Sref and dwelling count must describe the same actual residential part.');
    }
    if (request.requestedIndicators.some(indicator => indicator === 'CEP' || indicator === 'CEP_NR') && request.cep !== undefined) {
      requireInput(request.cep !== null && request.cep.partId === limit.partId &&
        request.cep.constraint?.basis === limit.constraint?.basis &&
        request.cep.constraint?.category === limit.constraint?.category,
      'INVALID_DECLARATION', ['limits.dh.constraint', 'limits.dh.partId', 'cep.constraint', 'cep.partId'],
      'The selected Cep and DH maximum must describe the same part and established Chapter V category.');
    }
    return calculateResidentialDhMaximumRaw(globalThis.structuredClone(request.limits!.dh!));
  });
}

type ResidentialCepEdition = ResidentialCepValue['edition']['id'];
export interface ResidentialCepAdmission {
  readonly cep: NonNullable<ResidentialHouseRequest['cep']>;
  readonly edition: ResidentialCepEdition;
  readonly soilConductivityProvenance: SlabSoilConductivityProvenance[];
}

function refuseLaterRoute(route: NonNullable<ResidentialHouseRequest['cep']>['thermalInputRoute']): void {
  const finished = finishedValuesBeforeMay2026(route);
  if (finished !== undefined) throw new ConsumerInputError(finished);
  if (!route || !('groundFloorUe' in route) || !Array.isArray(route.groundFloorUe)) return;
  for (const [index, declared] of route.groundFloorUe.entries()) {
    const key = declared === null || typeof declared !== 'object' ? undefined : 'slab' in declared ? 'slab' : 'crawlSpace' in declared ? 'crawlSpace' : undefined;
    if (key !== undefined) {
      const choice = (declared as { [key in 'slab' | 'crawlSpace']?: { soilConductivity?: SlabSoilConductivityDeclaration } })[key]?.soilConductivity;
      requireInput(!(choice !== null && typeof choice === 'object' && choice.kind === 'SOURCE_NO_SOIL_INFORMATION'),
        'INVALID_DECLARATION', [`cep.thermalInputRoute.groundFloorUe[${index}].${key}.soilConductivity`],
        'This filing predates the 2026 soil election. Supply numeric conductivity.');
    }
  }
}

/**
 * Check the edition, same-part applicability, Chapter V category and assembled envelope
 * (REQ-071/075/079/090). The installed emitter determines how the floor is assessed.
 */
export function admitResidentialCep(request: ResidentialHouseRequest, building: Building, cooledHouse: boolean,
  heatingFloor: ResidentialHeatingFloor): ResidentialCepAdmission {
  const cep = request.cep;
  requireInput(cep !== undefined, 'MISSING_INPUT', ['cep'],
    'Name the Cep edition, same-part ordinary applicability and Chapter V category.');
  // REQ-071. The permit date selects the Cep edition independently of the DH calculation.
  const selectedCepEdition = residentialEdition(request.permitDepositDate);
  if (selectedCepEdition === undefined || selectedCepEdition !== cep.edition) {
    throw new ConsumerInputError({ code: 'CEP_EDITION_UNSUPPORTED', inputPaths: ['cep.edition', 'permitDepositDate'],
      message: 'Numeric Cep requires a valid filing date from 2022-01-01 and the matching residential edition.' });
  }
  requireInput(cep.partId === building.id &&
    cep.applicability === 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4' &&
    cep.constraint?.basis === 'CHAPTER_V_ESTABLISHED' && (cep.constraint.category === 1 || cep.constraint.category === 2),
  'CEP_INPUT_MISMATCH', ['cep', 'building.id'],
  'Cep requires same-part ordinary full-R172-4 applicability and an established Chapter V MI category.');
  // ✅ R172-4 Chapter V Part II (as the raw maxima, REQ-075): MI category 2 only for a cooled house in
  // H2d/H3 below 400 m with BR2/BR3 exposure. It changes only the ceilings, never this Cep: a cooled
  // group has no §13.3 forfait (A 50971), so no category-dependent DH threshold is read.
  requireInput(cep.constraint.category === 1 || (cooledHouse &&
    (building.location.climateZone === 'H2d' || building.location.climateZone === 'H3') &&
    building.location.altitude < 400 && (building.noiseZone === 'BR2' || building.noiseZone === 'BR3')),
  'CEP_INPUT_MISMATCH', ['cep.constraint.category', 'actualEquipment.cooling', 'building.location', 'building.noiseZone'],
  'MI category 2 requires a house cooled by its declared reversible split in H2d/H3, below 400 m, with BR2/BR3 exposure.');
  const soilConductivityProvenance: SlabSoilConductivityProvenance[] = [];
  // Before May 2026, do not accept finished values for the later rules, or a later soil election.
  if (!uses2026Envelope(selectedCepEdition)) refuseLaterRoute(cep.thermalInputRoute);
  if (uses2026Envelope(selectedCepEdition)) {
    const sourceBoundary = assessLaterCepEnvelope(request, heatingFloor, soilConductivityProvenance, building);
    if (sourceBoundary !== undefined) throw new ConsumerInputError(sourceBoundary);
  }
  return { cep, edition: selectedCepEdition, soilConductivityProvenance };
}

/**
 * REQ-090: a cooled group keeps its actual cooling as Th-D provenance while DH runs uncooled (§13.5.3.1).
 * The mode paths identify the affected declarations when the group check fails.
 */
export function requireSameResidentialCepGroup(building: Building, dh: ResidentialDhValue, physical: ResidentialThCValue,
  cooledHouse: boolean, modes: { readonly dh: string; readonly thc: string }): void {
  const group = building.zones[0].groups[0];
  requireInput(isOneHome(building.zones[0]) && building.zones[0].isCooled === cooledHouse &&
    dh.groupId === group.id && dh.coolingContext.actual.groupId === group.id &&
    dh.coolingContext.actual.zoneId === building.zones[0].id && dh.coolingContext.actual.isCooled === cooledHouse &&
    dh.coolingContext.effective.isCooled === false &&
    physical.finalCheckpoint.state.groupId === group.id && physical.finalCheckpoint.state.buildingId === building.id,
  'CEP_INPUT_MISMATCH', ['building', modes.dh, modes.thc], 'Th-D and Th-C must describe the same group, building and actual cooling.');
}

/** The regulatory Sref of the evaluated part, as the Cep denominator. */
export function residentialCepReferenceSurface(building: Building) {
  try { return resolveBuildingRegulatoryReferenceSurface(building).surface; }
  catch (error) {
    if (error instanceof RegulatoryReferenceSurfaceError) throw new ConsumerInputError({ code: 'CEP_INPUT_MISMATCH',
      inputPaths: ['building.regulatoryReferenceSurface'], message: error.message });
    throw error;
  }
}

/** The executed Th-C local production must match its declaration (named by `inputPaths`) before Cep reads its balance. */
export function requireResidentialPhotovoltaicLedger(physical: ResidentialThCValue, inputPaths: string[]) {
  const executedPhotovoltaic = 'executedPhotovoltaic' in physical ? physical.executedPhotovoltaic : undefined;
  const annualPhotovoltaic = physical.annual.photovoltaic;
  requireInput((executedPhotovoltaic === undefined) === (annualPhotovoltaic === undefined) &&
    (executedPhotovoltaic === undefined) === (physical.installedUses.localElectricityProduction === 'NONE'),
  'CEP_INPUT_MISMATCH', inputPaths, 'Cep requires the executed Th-C local production to match its declaration.');
  return { executedPhotovoltaic, annualPhotovoltaic };
}

/** The Cep echoes every carrier shape shares: edition, route, denominators, final energies and both modes' provenance. */
export function residentialCepCommon<F, R, C>(request: Pick<ResidentialHouseRequest, 'permitDepositDate'>, admission: ResidentialCepAdmission,
  conversion: { readonly referenceSurface: ResidentialCepValue['referenceSurface']; readonly physicalFinal: F;
    readonly regulatoryFinal: R; readonly coolingForfait: C }, dh: ResidentialDhValue, physical: ResidentialThCValue) {
  return { unit: 'kWhep/m²/year' as const,
    ...(physical.comparison === undefined ? {} : { comparison: globalThis.structuredClone(physical.comparison) }),
    edition: { id: admission.edition, permitDepositDate: request.permitDepositDate,
      applicability: admission.cep.applicability, category: admission.cep.constraint.category },
    ...(!uses2026Envelope(admission.edition) ? {} : { thermalInputRoute: globalThis.structuredClone(admission.cep.thermalInputRoute) }),
    ...(admission.soilConductivityProvenance.length === 0 ? {} : { soilConductivityProvenance: admission.soilConductivityProvenance }),
    referenceSurface: conversion.referenceSurface, physicalFinal: conversion.physicalFinal,
    regulatoryFinal: conversion.regulatoryFinal, coolingForfait: conversion.coolingForfait,
    rawDh: { groupId: dh.groupId, degreeHours: dh.degreeHours, calculationBasis: dh.calculationBasis,
      startupProvenance: dh.startupProvenance, coolingContext: dh.coolingContext },
    conditionalOrigins: { thc: physical.conditionalOrigin, heatingScenarioTail: physical.heatingScenarioTail.provenance },
    weather: { thc: physical.weather, dh: dh.weather }, executedVentilation: globalThis.structuredClone(physical.executedVentilation),
    executedEquipment: globalThis.structuredClone(physical.executedEquipment) };
}

/** What every Th-D run returns, whichever equipment executed. */
interface ResidentialDhRun {
  readonly finalManualLogHeatingCheckpoint?: ResidentialDhValue['finalManualLogHeatingCheckpoint'];
  readonly screeningProvenance?: ResidentialDhValue['screeningProvenance'];
  readonly heatingEmitterTypologyProvenance?: ResidentialDhValue['heatingEmitterTypologyProvenance'];
  readonly outdoorLawConventionalProvenance?: ResidentialDhValue['outdoorLawConventionalProvenance'];
  readonly exteriorBaseTemperatureProvenance?: ResidentialDhValue['exteriorBaseTemperatureProvenance'];
  readonly heatedPipeLengthProvenance?: ResidentialDhValue['heatedPipeLengthProvenance'];
  readonly groupId: string;
  readonly degreeHours: number;
  readonly hoursAtOrAboveComfort: number;
  readonly hoursAtOrAboveComfortPlusOneDegree: number;
  readonly hoursAtOrAboveComfortPlusTwoDegrees: number;
  readonly calculationBasis: ResidentialDhValue['calculationBasis'];
  readonly startup: { readonly provenance: ResidentialDhValue['startupProvenance'] };
  readonly coolingContext: ResidentialDhValue['coolingContext'];
  readonly bayOpeningAbsenceMemoryConvention?: ResidentialDhValue['bayOpeningAbsenceMemoryConvention'];
  readonly bayOpeningInitialMemory?: ResidentialDhValue['bayOpeningInitialMemory'];
}
/** Assemble the common DH provenance, measurements and optional results around equipment details. */
export function residentialDhValueParts(value: ResidentialDhRun, equipment: ResidentialEquipment,
  year: NonNullable<ResidentialEvaluationWeather['dh']>) {
  const provenance = { ...(value.screeningProvenance === undefined ? {} : { screeningProvenance: value.screeningProvenance }),
    ...(value.heatingEmitterTypologyProvenance === undefined ? {} : { heatingEmitterTypologyProvenance: value.heatingEmitterTypologyProvenance }),
    ...(value.outdoorLawConventionalProvenance === undefined ? {} : { outdoorLawConventionalProvenance: value.outdoorLawConventionalProvenance }),
    ...(value.exteriorBaseTemperatureProvenance === undefined ? {} : { exteriorBaseTemperatureProvenance: value.exteriorBaseTemperatureProvenance }),
    ...(value.heatedPipeLengthProvenance === undefined ? {} : { heatedPipeLengthProvenance: value.heatedPipeLengthProvenance }) };
  const core = { unit: '°C·h' as const, groupId: value.groupId, degreeHours: value.degreeHours, hoursAtOrAboveComfort: value.hoursAtOrAboveComfort,
    ...(value.finalManualLogHeatingCheckpoint === undefined ? {} : { finalManualLogHeatingCheckpoint: value.finalManualLogHeatingCheckpoint }),
    hoursAtOrAboveComfortPlusOneDegree: value.hoursAtOrAboveComfortPlusOneDegree,
    hoursAtOrAboveComfortPlusTwoDegrees: value.hoursAtOrAboveComfortPlusTwoDegrees,
    calculationBasis: value.calculationBasis, startupProvenance: value.startup.provenance, coolingContext: value.coolingContext,
    ...(value.bayOpeningAbsenceMemoryConvention === undefined ? {} : { bayOpeningAbsenceMemoryConvention: value.bayOpeningAbsenceMemoryConvention,
      bayOpeningInitialMemory: value.bayOpeningInitialMemory }) };
  const tail = { executedEquipment: globalThis.structuredClone(equipment), weather: { ...year.provenance, scenario: 'Th-D' as const } };
  return { provenance, core, tail };
}
