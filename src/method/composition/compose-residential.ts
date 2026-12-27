/**
 * Compile a residential installation graph for the Th-D and Th-C engines.
 *
 * 1. Each section is checked once at its own boundary for plain own data (no accessors,
 *    prototypes or cycles) and cloned: every component, the service bindings, and each house mode.
 *    Nothing downstream re-captures it field by field.
 * 2. The graph stage is checked generically: unique component ids, every service bound to a
 *    component that may serve it, no unbound component, distinct generation owners, and each
 *    component's own mode-independent declaration. A graph-stage fault concerns every
 *    component-dependent indicator.
 * 3. Each mode is placed separately: the house section, each component's start for that mode, and
 *    its placements, where two components placing the same engine field is an owner collision. A
 *    placement fault concerns only that mode (and Cep, which needs both).
 */
import { hasHotWaterLoop } from '../core/thermal-model/hot-water-loop.js';
import { FUEL_POSTS, type CepCarrier, type DeclaredFuelPosts, type FuelCarrier } from '../indicators/cep/residential-carrier-cep.js';
import type { ResidentialDhInstallationInput } from '../simulation/annual-dh.js';
import type { ResidentialThCAnnualInput } from '../simulation/annual-thc.js';
import { captureThCSeasonalNetworkConnections, ThCSeasonalNetworkInputError } from '../simulation/thc-seasonal-network-scope.js';
import type { ResidentialEquipment } from '../authoring/residential-evaluation-types.js';
import { componentDefinition, fuelPostsOf, isCeilingFanComponent, isPhotovoltaicComponent, isVentilationComponent, requireCeilingFanAdmission,
  requireComposition, requireDeclaredStartRecords, requireDeclaredThcStartKeys, requireVentilationAdmission,
  type ComponentDefinition, type ComponentKind, type GroupContext } from './components.js';
import { equipmentOfBoiler } from '../simulation/shared-gas-radiator-heating.js';
import { isDhComparisonProfile, unknownComfortProfile } from '../simulation/dh-comparison.js';
import { isEnergyComparisonProfile, unknownEnergyProfile } from '../simulation/energy-comparison.js';
import { COMPONENT_INSTALLED_USES, DH_HOUSE_KEYS, THC_HOUSE_CHECKPOINT_KEYS, THC_HOUSE_KEYS, THC_HOUSE_STATE_KEYS, type GroupService,
  type InstallationComponent, type InstallationService, type OptionalService, type ResidentialHouseDhDeclarations,
  type ResidentialHouseThCDeclarations, type ResidentialInstallationGraph } from './installation-graph.js';

/** Every graph binds these services. Each component is placed once per service. */
const SERVICES: readonly InstallationService[] = ['HEATING', 'DOMESTIC_HOT_WATER', 'VENTILATION'];
/** The optional service: binding it cools the group; its component cools, reversible beside its other services or cooling-only. */
const COOLING = 'COOLING';
/**
 * Optional services are installed in the order listed. An unbound service is absent.
 */
const OPTIONAL_SERVICES: readonly OptionalService[] = [COOLING, 'CEILING_FANS', 'LOCAL_PRODUCTION'];
/** The Th-C generator slot of each service that places a generator; ventilation places none. */
const THC_SERVICE_KEY: Readonly<Partial<Record<GroupService, 'heating' | 'ecs' | 'cooling'>>> = { HEATING: 'heating', DOMESTIC_HOT_WATER: 'ecs',
  COOLING: 'cooling' };
/** House Th-C state the slot engines read and the connected (shared) engine does not. */
const CONNECTED_ENGINE_UNREAD_STATE = ['recoveredWaterHeat', 'previousWaterDraw'] as const;

/**
 * Plain JSON-like own data only: what a transport or an app form can actually send. A Proxy is
 * out of scope: its traps run during this inspection, so it is not refused unread.
 */
export function requirePlainInstallationData(value: unknown, path: string, seen = new Set<object>()): void {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') {
    requireComposition(Number.isFinite(value), 'INVALID_DECLARATION', [path], 'Numbers must be finite.');
    return;
  }
  requireComposition(typeof value === 'object', 'INVALID_DECLARATION', [path], 'Only plain data is admitted.');
  requireComposition(!seen.has(value), 'INVALID_DECLARATION', [path], 'Cyclic declarations are refused.');
  const prototype = Object.getPrototypeOf(value);
  requireComposition(Array.isArray(value) ? prototype === Array.prototype : prototype === Object.prototype || prototype === null,
    'INVALID_DECLARATION', [path], 'Only plain objects and arrays are admitted.');
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) {
    requireComposition(typeof key === 'string', 'INVALID_DECLARATION', [path], 'Symbol keys are refused.');
    if (Array.isArray(value) && key === 'length') continue;
    const child = Array.isArray(value) ? `${path}[${key}]` : `${path}.${key}`;
    requireComposition(key !== '__proto__' && key !== 'constructor' && key !== 'prototype',
      'INVALID_DECLARATION', [child], 'Reserved object keys are not supported in a declaration.');
    if (Array.isArray(value)) {
      const index = Number(key);
      requireComposition(Number.isInteger(index) && index >= 0 && index < value.length && String(index) === key,
        'INVALID_DECLARATION', [child], 'Arrays declare only canonical own indices.');
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
    requireComposition(Object.hasOwn(descriptor, 'value') && descriptor.enumerable === true, 'INVALID_DECLARATION', [child],
      'Accessor or hidden properties are refused without being read.');
    requireComposition(descriptor.value !== undefined, 'INVALID_DECLARATION', [child],
      'Omit an absent field instead of declaring it undefined.');
    requirePlainInstallationData(descriptor.value, child, seen);
  }
  requireComposition(!Array.isArray(value) || Reflect.ownKeys(value).length - 1 === value.length, 'INVALID_DECLARATION', [path],
    'Sparse arrays are refused.');
  seen.delete(value);
}

/** One own enumerable data field of a skeleton record, inspected without invoking an accessor. */
function ownField(record: object, key: string, path: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (descriptor === undefined) return undefined;
  requireComposition(Object.hasOwn(descriptor, 'value') && descriptor.enumerable === true, 'INVALID_DECLARATION', [`${path}.${key}`],
    'Accessor or hidden properties are refused without being read.');
  return descriptor.value;
}
function requireRecord(value: unknown, path: string, allowed: readonly string[]): asserts value is object {
  requireComposition(value !== null && typeof value === 'object' && !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)), 'INVALID_DECLARATION', [path], 'Declare a plain record.');
  const stray = Reflect.ownKeys(value).filter(key => typeof key !== 'string' || !allowed.includes(key));
  requireComposition(stray.length === 0, 'UNSUPPORTED_COMPOSITION', stray.map(key => `${path}.${String(key)}`),
    `Only ${allowed.join(', ')} are declared here.`);
}

/** Structural equality of two placed plain-data values (checked at the graph boundary), key order ignored. */
function samePlacement(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (typeof left !== 'object' || left === null || typeof right !== 'object' || right === null ||
    Array.isArray(left) !== Array.isArray(right)) return false;
  const a = left as Record<string, unknown>, b = right as Record<string, unknown>;
  const keys = Object.keys(a).sort(), other = Object.keys(b).sort();
  return keys.length === other.length && keys.every((key, index) => key === other[index] && samePlacement(a[key], b[key]));
}
function merge(target: Record<string, unknown>, source: Readonly<Record<string, unknown>>, owners: Map<string, string>,
  owner: string, scope: string): void {
  for (const [key, value] of Object.entries(source)) {
    const previous = owners.get(key);
    // The same component serving two services may place one field twice, with the same value; two components never.
    requireComposition(previous === undefined || previous === owner, 'INVALID_DECLARATION', [`${scope}.${key}`],
      `Owner collision: components ${previous} and ${owner} both place ${scope}.${key}.`);
    requireComposition(previous === undefined || samePlacement(target[key], value), 'INVALID_DECLARATION', [`${scope}.${key}`],
      `Component ${owner} places ${scope}.${key} differently for its two services; one machine is declared once.`);
    owners.set(key, owner);
    target[key] = value;
  }
}

interface PlacedComponent {
  readonly component: InstallationComponent;
  readonly index: number;
  readonly path: string;
  readonly definition: ComponentDefinition<InstallationComponent>;
}

/** The mode-independent result of the graph stage. */
export interface InstallationGraphStage {
  readonly components: readonly PlacedComponent[];
  /** The component bound to each bound service; an optional service appears only when bound. */
  readonly peers: Readonly<Record<InstallationService, InstallationComponent>> & Readonly<Partial<Record<OptionalService, InstallationComponent>>>;
  readonly consumedCarriers: readonly CepCarrier[];
  /** Per consumed non-electric carrier, the union of the components' declared Cep posts, in `FUEL_POSTS` order. */
  readonly fuelPosts: Readonly<Partial<Record<FuelCarrier, DeclaredFuelPosts>>>;
  /** Per consumed non-electric carrier, the Th-C annual ledger its one producing component books. */
  readonly groupCooled: boolean;
  readonly hydraulicDistribution: boolean;
  /** Equipment executed by the composed house: component labels plus the admitted house declarations. */
  readonly executedEquipment: ResidentialEquipment;
  /** The kind bound to each bound service; an optional service appears only when bound. */
  readonly kinds: Readonly<Record<InstallationService, ComponentKind>> & Readonly<Partial<Record<OptionalService, ComponentKind>>>;
  /** The evaluated group the components were validated against; mode checks read it again. */
  readonly group: GroupContext;
  /** The request path of the ventilation component, named by refusals of its system (the REQ-054 Table 57 duration election). */
  readonly ventilationPath: string;
  /** The Th-C state convention every bound component's engine reads (see `ComponentDefinition.thcState`). */
  readonly thcState: Exclude<ComponentDefinition<InstallationComponent>['thcState'], 'COOLING_SLOT'>;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type CompiledDh = DistributiveOmit<ResidentialDhInstallationInput, 'building' | 'weather'>;
export type CompiledThC = Omit<ResidentialThCAnnualInput, 'building' | 'weather'>;

/** Validate the components and their service bindings; no installation family is named. */
export function compileInstallationGraph(raw: unknown, group: GroupContext): InstallationGraphStage {
  requireRecord(raw, 'installation', ['house', 'components', 'services']);
  const house = ownField(raw, 'house', 'installation');
  requireRecord(house, 'installation.house', ['dh', 'thc']);
  const rawComponents = ownField(raw, 'components', 'installation');
  requireComposition(Array.isArray(rawComponents) && Object.getPrototypeOf(rawComponents) === Array.prototype && rawComponents.length > 0,
    'INVALID_DECLARATION', ['installation.components'], 'Declare the installed components.');
  requirePlainInstallationData(rawComponents, 'installation.components');
  const rawServices = ownField(raw, 'services', 'installation');
  requirePlainInstallationData(rawServices, 'installation.services');
  const components: InstallationComponent[] = globalThis.structuredClone(rawComponents);
  const services = globalThis.structuredClone(rawServices) as ResidentialInstallationGraph['services'];

  const byId = new Map<string, PlacedComponent>();
  components.forEach((component, index) => {
    const path = `installation.components[${index}]`;
    requireComposition(typeof component?.id === 'string' && component.id.trim().length > 0 && !byId.has(component.id),
      'INVALID_DECLARATION', [`${path}.id`], 'Component ids are nonempty and unique.');
    byId.set(component.id, { component, index, path, definition: componentDefinition(component, path) });
  });
  requireComposition(services !== null && typeof services === 'object' && !Array.isArray(services), 'INVALID_DECLARATION',
    ['installation.services'], 'Bind each group service to a component id.');
  const serviceKeys = Object.keys(services);
  const cooled = serviceKeys.includes(COOLING);
  const boundServices: readonly GroupService[] = [...SERVICES, ...OPTIONAL_SERVICES.filter(service => serviceKeys.includes(service))];
  requireComposition(serviceKeys.length === boundServices.length && SERVICES.every(service => serviceKeys.includes(service)),
    'UNSUPPORTED_COMPOSITION', ['installation.services'],
    'Bind exactly the HEATING, DOMESTIC_HOT_WATER and VENTILATION services, COOLING in a cooled group, CEILING_FANS when fans are ' +
    'installed and LOCAL_PRODUCTION when a photovoltaic field is.');
  const peers = {} as Record<GroupService, InstallationComponent>;
  const kinds = {} as Record<GroupService, ComponentKind>;
  for (const service of boundServices) {
    const bound = byId.get((services as Readonly<Record<GroupService, string>>)[service]);
    requireComposition(bound !== undefined, 'INVALID_DECLARATION', [`installation.services.${service}`], 'A service names a declared component.');
    requireComposition(bound.definition.services.includes(service), 'UNSUPPORTED_COMPOSITION', [`installation.services.${service}`],
      `Component ${bound.component.id} (${bound.component.kind}) cannot serve ${service}.`);
    peers[service] = bound.component;
    kinds[service] = bound.component.kind;
  }
  // COOLING names a component that cools (only such a kind lists COOLING among its services): a reversible machine that
  // also serves HEATING (REQ-074 triple service, REQ-090 air/air split) or the cooling-only REQ-088/089
  // independent split, which serves nothing else (its kind serves COOLING alone). A component is bound to every service its
  // kind serves, and every kind that cools must be the one bound to COOLING, so a second cooler is refused below.
  const bindings = boundServices.map(service => [service, (services as Readonly<Record<GroupService, string>>)[service]] as const);
  for (const { component, path, definition } of byId.values()) {
    requireComposition(bindings.some(([, id]) => id === component.id), 'INVALID_DECLARATION', [path],
      'Every declared component serves a service; nothing installed is silently ignored.');
    // A kind that cools serves COOLING whenever it is installed: its cooling is never silently dropped.
    requireComposition(!definition.coolsGroup || services.COOLING === component.id, 'INVALID_DECLARATION', ['installation.services.COOLING', path],
      `Component ${component.id} (${component.kind}) cools the group; bind it to COOLING.`);
    // One machine is named by every service its kind serves: a shared machine never serves one of them half-installed.
    const unbound = definition.services.filter(service => !bindings.some(([bound, id]) => bound === service && id === component.id));
    requireComposition(unbound.length === 0, 'UNSUPPORTED_COMPOSITION', unbound.map(service => `installation.services.${service}`),
      `Component ${component.id} (${component.kind}) is one machine serving ${definition.services.join(', ')}; bind it to each of them.`);
  }

  // Components that select the Th-C engine must agree on its state convention.
  // Both engines accept COOLING_SLOT and ANY components.
  const engineComponents = [...byId.values()]
    .filter(({ definition }) => definition.thcState !== 'COOLING_SLOT' && definition.thcState !== 'ANY');
  const thcStates = new Set(engineComponents.map(({ definition }) => definition.thcState));
  requireComposition(thcStates.size === 1, 'UNSUPPORTED_COMPOSITION', engineComponents.map(({ path }) => path),
    'The bound components run on different Th-C engines (per-service generator slots and one connected machine); no engine composes them.');
  const thcState = engineComponents[0].definition.thcState as Exclude<ComponentDefinition<InstallationComponent>['thcState'], 'COOLING_SLOT' | 'ANY'>;
  const generators = new Map<string, string>(), generations = new Map<string, string>();
  for (const { component, path, definition } of byId.values()) {
    definition.validate(component, group, path);
    requireDeclaredStartRecords(definition, component, path);
    for (const owner of definition.owners(component)) {
      for (const [registry, id, label] of [[generators, owner.generatorId, 'generator'], [generations, owner.generationId, 'generation']] as const) {
        const claimed = registry.get(id);
        requireComposition(claimed === undefined || claimed === component.id, 'INVALID_DECLARATION', [path],
          `Owner collision: ${label} ${id} is claimed by ${claimed} and ${component.id}; a shared machine is one component.`);
        registry.set(id, component.id);
      }
    }
  }
  const placed = [...byId.values()];
  // Every equipment component must admit the selected ventilation system.
  const ventilation = byId.get(services.VENTILATION)!;
  requireComposition(isVentilationComponent(ventilation.component), 'UNSUPPORTED_COMPOSITION', ['installation.services.VENTILATION'],
    'VENTILATION names a ventilation component.');
  requireVentilationAdmission(placed, ventilation.component, ventilation.path);
  // The installed fan's scope depends on the equipment serving the group.
  const fan = services.CEILING_FANS === undefined ? undefined : byId.get(services.CEILING_FANS)!;
  if (fan !== undefined) {
    requireComposition(isCeilingFanComponent(fan.component), 'UNSUPPORTED_COMPOSITION', ['installation.services.CEILING_FANS'],
      'CEILING_FANS names a ceiling-fan component.');
    requireCeilingFanAdmission(placed, fan.component, fan.path);
  }
  // REQ-087, Annexe III §13.4.3.5.1: building PV shares all electric uses, regardless of the heating emitter.
  const photovoltaic = services.LOCAL_PRODUCTION === undefined ? undefined : byId.get(services.LOCAL_PRODUCTION)!;
  if (photovoltaic !== undefined) {
    requireComposition(isPhotovoltaicComponent(photovoltaic.component), 'UNSUPPORTED_COMPOSITION', ['installation.services.LOCAL_PRODUCTION'],
      'LOCAL_PRODUCTION names a building photovoltaic component.');
  }
  const ventilationLabel = ventilation.definition.label.ventilation!;
  const combi = peers.HEATING.kind === 'NATURAL_GAS_CONDENSING_COMBI_BOILER' ? equipmentOfBoiler(peers.HEATING.installation) : undefined;
  const heatingLabel = combi !== undefined ? combi.heating : componentDefinition(peers.HEATING, 'installation.services.HEATING').label.heating;
  const hotWater = peers.DOMESTIC_HOT_WATER;
  const hotWaterLabel = hotWater.kind === 'DIRECT_JOULE_TANK_HOT_WATER' && hotWater.system.kind === 'SINGLE_HOUSE_SOLAR_TANK' ? 'SOLAR_STORAGE'
    : hotWater.kind === 'NATURAL_GAS_CONDENSING_COMBI_BOILER' ? equipmentOfBoiler(hotWater.installation).domesticHotWater
    : componentDefinition(hotWater, 'installation.services.DOMESTIC_HOT_WATER').label.domesticHotWater;
  requireComposition(heatingLabel !== undefined && hotWaterLabel !== undefined, 'UNSUPPORTED_COMPOSITION', ['installation.services'],
    'Each bound component declares the equipment label it executes.');
  // Annexe III §13.3.1 « Groupe_is_climatisé »: the group is cooled exactly when a component cools it, which then serves COOLING.
  const groupCooled = cooled;
  const coolingLabel = cooled ? componentDefinition(byId.get(services.COOLING!)!.component, 'installation.services.COOLING').label.cooling : 'NONE';
  requireComposition(coolingLabel !== undefined, 'UNSUPPORTED_COMPOSITION', ['installation.services.COOLING'],
    'The cooling component declares the equipment label it executes.');
  const fuelPosts: Partial<Record<FuelCarrier, DeclaredFuelPosts>> = {}, burning = placed.map(item => ({ path: item.path, posts: fuelPostsOf(item) }));
  for (const carrier of ['NATURAL_GAS', 'WOOD'] as const) {
    // A component that does not burn this carrier declares no posts for it.
    const declared = new Set(burning.flatMap(({ posts }) => posts[carrier] ?? []));
    const [first, ...rest] = FUEL_POSTS.filter(post => declared.has(post));
    if (first !== undefined) fuelPosts[carrier] = [first, ...rest];
    const producers = burning.filter(({ posts }) => posts[carrier] !== undefined);
    // The engines book one producer per carrier; two producers' ledgers would need a summing rule no engine has.
    requireComposition(producers.length <= 1 && (producers.length === 1) === (first !== undefined), 'UNSUPPORTED_COMPOSITION',
      producers.length > 1 ? producers.map(({ path }) => path) : ['installation.components'],
      `One component at most books ${carrier}, under its own engine ledger.`);
  }
  return { components: placed, peers: peers as InstallationGraphStage['peers'], kinds, group, ventilationPath: ventilation.path, thcState,
    consumedCarriers: ['ELECTRICITY', ...(Object.keys(fuelPosts) as FuelCarrier[])], fuelPosts,
    groupCooled, hydraulicDistribution: placed.some(({ definition }) => definition.hydraulicDistribution) || hasHotWaterLoop(hotWater),
    executedEquipment: { heating: heatingLabel, domesticHotWater: hotWaterLabel, ventilation: ventilationLabel,
      cooling: coolingLabel, ceilingFans: fan === undefined ? 'NONE' : 'CEILING_FAN' } };
}

/** The required services, then each bound optional one, in placement order. */
function boundServices(stage: InstallationGraphStage): readonly GroupService[] {
  return [...SERVICES, ...OPTIONAL_SERVICES.filter(service => stage.peers[service] !== undefined)];
}

/** A house mode section, read as own data without invoking an accessor; absent when not declared. */
export function readHouseSection(raw: unknown, mode: 'dh' | 'thc'): unknown {
  if (raw === null || typeof raw !== 'object') return undefined;
  const house = ownField(raw, 'house', 'installation');
  return house !== null && typeof house === 'object' ? ownField(house, mode, 'installation.house') : undefined;
}

function requireHouseSection<T>(raw: unknown, mode: 'dh' | 'thc'): T {
  const path = `installation.house.${mode}`;
  requireComposition(raw !== undefined, 'MISSING_DECLARATION', [path], `Declare the house ${mode === 'dh' ? 'Th-D' : 'Th-C'} section.`);
  requirePlainInstallationData(raw, path);
  return globalThis.structuredClone(raw) as T;
}
function requireHouseKeys(value: unknown, path: string, allowed: readonly string[]): asserts value is Record<string, unknown> {
  requireComposition(value !== null && typeof value === 'object' && !Array.isArray(value), 'INVALID_DECLARATION', [path],
    'Declare the house section.');
  const stray = Object.keys(value).filter(key => !allowed.includes(key));
  requireComposition(stray.length === 0, 'UNSUPPORTED_COMPOSITION', stray.map(key => `${path}.${key}`),
    'House declarations carry no installed equipment; equipment is a component.');
}

/** Place the house Th-D section and every component's Th-D declarations. */
export function placeInstallationDh(stage: InstallationGraphStage, rawHouse: unknown): CompiledDh {
  const house = requireHouseSection<ResidentialHouseDhDeclarations>(rawHouse, 'dh');
  requireHouseKeys(house, 'installation.house.dh', DH_HOUSE_KEYS);
  if (Object.hasOwn(house, 'comfortProfile')) {
    requireComposition(isDhComparisonProfile(house.comfortProfile), 'INVALID_DECLARATION',
      ['installation.house.dh.comfortProfile'], unknownComfortProfile(house.comfortProfile));
  }
  const dhMode = { group: stage.group, house: { siteAltitude: house.siteAltitude }, housePath: 'installation.house.dh' };
  for (const { component, path, definition } of stage.components) definition.validateDh(component, path, dhMode);
  // A house without a CEILING_FANS binding has no installed ceiling fans.
  const dh: Record<string, unknown> = { ...house, ...(stage.peers.CEILING_FANS === undefined ? { comfortEnhancement: 'NONE' } : {}) };
  const owners = new Map(Object.keys(dh).map(key => [key, 'house']));
  // COOLING is placed too: a reversible machine places the same declarations again (one owner, one value); a cooling-only
  // machine places its own Th-D link.
  for (const service of boundServices(stage)) {
    const component = stage.peers[service]!;
    merge(dh, componentDefinition(component, `installation.services.${service}`).placeDh(component, service, stage.peers),
      owners, component.id, 'dh');
  }
  // Engine-boundary cast: the placements are the typed component declarations and the engine captures its input.
  return dh as unknown as CompiledDh;
}

/** Place the house Th-C section, every component's Th-C declarations and its owned start. */
export function placeInstallationThC(stage: InstallationGraphStage, rawHouse: unknown): CompiledThC {
  requireComposition(stage.thcState !== 'NONE', 'UNSUPPORTED_COMPOSITION',
    stage.components.filter(({ definition }) => definition.thcState !== 'ANY').map(({ path }) => path),
    'No Th-C engine runs the bound components; FINAL_ENERGY and Cep are not computed.');
  const house = requireHouseSection<ResidentialHouseThCDeclarations>(rawHouse, 'thc');
  try { captureThCSeasonalNetworkConnections(house, 'installation.house.thc.seasonalNetworkConnections'); }
  catch (error) {
    if (error instanceof ThCSeasonalNetworkInputError)
      requireComposition(false, 'UNSUPPORTED_COMPOSITION', [error.inputPath], error.message);
    throw error;
  }
  for (const [section, value, allowed] of [['thc', house, THC_HOUSE_KEYS],
    ['thc.initialCheckpoint', house.initialCheckpoint, THC_HOUSE_CHECKPOINT_KEYS],
    ['thc.initialCheckpoint.state', house.initialCheckpoint?.state, THC_HOUSE_STATE_KEYS]] as const) {
    requireHouseKeys(value, `installation.house.${section}`, allowed);
  }
  if (Object.hasOwn(house, 'comparisonProfile')) {
    requireComposition(isEnergyComparisonProfile(house.comparisonProfile), 'INVALID_DECLARATION',
      ['installation.house.thc.comparisonProfile'], unknownEnergyProfile(house.comparisonProfile));
  }
  // Derive installed fan and local production uses from their service bindings.
  const selectedUses = COMPONENT_INSTALLED_USES.filter(use => Object.hasOwn(house.installedUses ?? {}, use));
  requireComposition(selectedUses.length === 0, 'UNSUPPORTED_COMPOSITION',
    selectedUses.map(use => `installation.house.thc.installedUses.${use}`),
    'Ceiling fans and local production are components: bind CEILING_FANS or LOCAL_PRODUCTION; the house does not select them.');
  const thcMode = { group: stage.group, house: { siteAltitude: house.siteAltitude, heatingProgramming: house.heatingProgramming,
    checkpointEndHour: house.initialCheckpoint.state.endHour }, housePath: 'installation.house.thc' };
  for (const { component, path, definition } of stage.components) {
    definition.validateThc(component, path, thcMode);
    requireDeclaredThcStartKeys(definition, component, path);
  }
  if (stage.thcState === 'CONNECTED_MACHINE') {
    // The shared Th-C engine reads its hot-water recovery and draw memory from the connected machine state, never from these.
    const unread = CONNECTED_ENGINE_UNREAD_STATE.filter(key => Object.hasOwn(house.initialCheckpoint.state, key));
    requireComposition(unread.length === 0, 'UNSUPPORTED_COMPOSITION', unread.map(key => `installation.house.thc.initialCheckpoint.state.${key}`),
      'The connected heat pump owns its hot-water recovery and draw state; the house does not declare them.');
  }

  const thc: Record<string, unknown> = { ...house, installedUses: { ...house.installedUses,
    ceilingFans: stage.peers.CEILING_FANS === undefined ? 'NONE' : 'CEILING_FAN',
    localElectricityProduction: stage.peers.LOCAL_PRODUCTION === undefined ? 'NONE' : 'PHOTOVOLTAIC' } };
  const state: Record<string, unknown> = { ...house.initialCheckpoint.state };
  const thcOwners = new Map(Object.keys(thc).map(key => [key, 'house']));
  const stateOwners = new Map(Object.keys(state).map(key => [key, 'house']));
  const generators: Record<string, unknown> = {};
  const carry: Record<string, unknown> = {}, undersizedHours: Record<string, number> = {};
  for (const service of boundServices(stage)) {
    const component = stage.peers[service]!;
    // The ventilation, fan and photovoltaic components place only their fields (no generator, start or state).
    const placement = componentDefinition(component, `installation.services.${service}`).placeThc(component, service, stage.peers);
    merge(thc, placement.fields, thcOwners, component.id, 'thc');
    merge(state, placement.state, stateOwners, component.id, 'thc.initialCheckpoint.state');
    if (!('generator' in placement)) continue;
    const key = THC_SERVICE_KEY[service]!;
    generators[key] = placement.generator;
    // The cooling slot's start is the component's own `state.cooling` record, placed above with its state.
    if (!('start' in placement)) continue;
    carry[key] = placement.start.carry;
    undersizedHours[key] = placement.start.undersizedHours;
  }
  // A connected machine owns its carry and counters inside its own placed state; only slot engines read these.
  if (stage.thcState === 'SERVICE_SLOTS') {
    merge(thc, { generators }, thcOwners, 'services', 'thc');
    merge(state, { carry, undersizedHours }, stateOwners, 'services', 'thc.initialCheckpoint.state');
  } else if (generators.cooling !== undefined) {
    // The connected engine has no generator slots; it reads the cooler as its own field (REQ-105).
    merge(thc, { coolingGenerator: generators.cooling }, thcOwners, stage.peers.COOLING!.id, 'thc');
  }
  thc.initialCheckpoint = { ...house.initialCheckpoint, state };
  // Engine-boundary cast: the placements are the typed component declarations and the engine captures its input.
  return thc as unknown as CompiledThC;
}

export interface CompiledInstallation {
  readonly stage: InstallationGraphStage;
  readonly dh: CompiledDh;
  readonly thc: CompiledThC;
}

/** Both modes of a complete graph; the evaluation front places each mode separately instead. */
export function compileResidentialInstallation(graph: ResidentialInstallationGraph, group: GroupContext): CompiledInstallation {
  const stage = compileInstallationGraph(graph, group);
  return { stage, dh: placeInstallationDh(stage, readHouseSection(graph, 'dh')),
    thc: placeInstallationThC(stage, readHouseSection(graph, 'thc')) };
}
