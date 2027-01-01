import { requireCoolingWithWater } from '../simulation/cooling-with-water.js';
import { isTankElement } from '../core/generation/tank-element.js';
import { oneMachineForRoomsAndWater } from '../core/generation/one-machine-for-rooms-and-water.js';
import { prepareManualLogComplementaryHeating, requireManualLogHeatingCheckpoint } from '../simulation/manual-log-complementary-heating.js';
/**
 * Each definition describes one component kind.
 *
 * A definition says which services the kind may serve, which equipment label it executes, which
 * non-electric carriers it consumes with the Cep posts it books on each, whether it owns a real hydraulic network, which generation owners it
 * claims, how its own declaration is validated, which declarations it places into Th-D and Th-C,
 * and which result echoes it owns. Mode-specific starts are validated and placed only when the
 * house declares that mode. Pair admission checks preserve the engine's supported physical combinations;
 * placed declarations carry each component's own operands. Independent cooling checks match its actual peers.
 * A component serving two services is named by both and places itself once per service; it owns
 * one Th-C start per service plus its whole stocks, or (`thcState: 'CONNECTED_MACHINE'`) the whole
 * connected machine state of the shared Th-C engine, which has no per-service generator slots. A kind
 * no Th-C engine runs (`thcState: 'NONE'`, the reversible triple service) computes Bbio and DH only.
 * A kind that cools is a reversible machine that also heats or a cooling-only machine named by COOLING alone; on
 * the slot engine it places its cooling generator slot, the cooled group and the group's cooling predecessors
 * (`state.cooling`) for COOLING.
 * Several components may own result echoes (for example, a heating machine beside a stored hot-water component); each
 * echo is copied under its own key and paired in Cep, and only a gas- or wood-consuming component selects a mixed Cep shape.
 */
import { NO_FANS_WITH_GROUND_COOLING } from '../core/generation/ground-cooling.js';
import { NOT_COOLED_BESIDE_RADIATORS } from '../authoring/floor-and-radiators.js';
import type { ResidentialEquipment } from '../authoring/residential-evaluation-types.js';
import { ConsumerInputError, requireSiteBaseTemperatureOperand, requireTable96Applicability } from './consumer-input.js';
import { requireAirEmitterDeclaration, requireAirUnitWithHeatersDeclaration, requireAirToAirHeatPumpDeclaration, requireReversibleAirToAirDeclaration,
  requireReversibleDhCoolingLink } from './air-to-air-declarations.js';
import { refuseMisplacedHeatingTypology, requireHeatingOutdoorSettings, requireHeatingTypology, requireIntegratedTankDeclaration,
  requireReversibleSharedHpCoolingLink, requireSharedHeatingBackupDeclaration, requireSharedHydronicGroupDeclaration }
  from './shared-hp-declarations.js';
import { emittersOf, requireExtractAirPump } from './extract-air-pump-declaration.js';
import { requireGroundPump } from './ground-pump-declaration.js';
import { powerBesideComputers } from '../core/generation/radiators-with-computers.js';
import { hydronicMember, resolveDhSingleJouleEmitter, type DhSingleUnderfloorEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { airUnitHeaters, isAirUnitWithHeaters } from '../core/thermal-model/air-unit-with-heaters.js';
import type { Building } from '../core/building/types.js';
import { resolveSiteHeatingCircuit } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { ThCHeatingProgrammingDeclaration } from '../simulation/thc-hourly-controls.js';
import { resolveThCHeatingProgramming } from '../simulation/thc-hourly-controls.js';
import type { Meters } from '../utils/units.js';
import type { DeclaredFuelPosts, FuelCarrier } from '../indicators/cep/residential-carrier-cep.js';
import { prepareGasRadiatorHeating, requireGasHeatingCheckpoint } from '../simulation/gas-radiator-heating.js';
import { INDIRECT_HP_ECS_SETPOINT_C } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { generatorsOfOtherHomes, unlikeHomesIssue } from '../simulation/unlike-homes.js';
import { prepareSharedGasRadiatorHeating, requireSharedGasHeatingCheckpoint }
  from '../simulation/shared-gas-radiator-heating.js';
import { prepareStandaloneGasHotWater, requireStandaloneGasHotWaterCheckpoint }
  from '../simulation/standalone-gas-hot-water.js';
import { assessResidentialCooledCheckpoint, assessResidentialCooledThC, assessThCCooledGroupBlock, type ThCCooledGroupDeclarationError }
  from '../simulation/residential-thc-hour.js';
import { nonDuctedAirServedAreaSumIssue } from '../core/thermal-model/dh-heating-emission.js';
import { requireIndependentCoolerDeclaration, requireIndependentCoolerProduct } from './independent-cooler-declarations.js';
import { extractedAirIssue } from '../core/ventilation/extracted-air.js';
import { pipeOutsideIssue } from '../core/thermal-model/hot-water-pipe-outside.js';
import { hotWaterLoopIssue } from '../core/thermal-model/hot-water-loop.js';
import { boilerBehindHeatPumpIssue } from '../simulation/boiler-behind-heat-pump.js';
import { bufferTankIssue } from '../core/thermal-model/heating-buffer-tank.js';
import { unlikePumpsIssue, type OtherHeatPumps } from '../simulation/unlike-heat-pumps.js';
import { homesOnHeatPumpIssue } from '../simulation/homes-on-heat-pump.js';
import { eachWaterHeater, waterHeatersIssue } from '../simulation/water-heaters-hour.js';
import { assessThermodynamicWaterHeaterDeclaration, requireJouleTankLoss } from './stored-hot-water-declarations.js';
import { requireHeatingOnlyAirWaterInstallation, requireHeatingOnlyBackupAdmission } from './heating-only-air-water-declarations.js';
import { requirePairedJouleHeatingInstallation } from '../simulation/paired-joule-towel-generation-hour.js';
import { preparePelletComplementaryHeating, requirePelletHeatingCheckpoint } from '../simulation/pellet-complementary-heating.js';
import type { AirToAirHeatPumpComponent, DirectJouleHeatingComponent, DirectJouleTankHotWaterComponent, GasCondensingRadiatorHeatingComponent,
  GroupService, HeatingOnlyAirWaterHeatPumpComponent, ReversibleAirWaterHeatPumpComponent, IndependentAirToAirCoolerComponent, InstallationComponent, InstallationService, InstantaneousJouleHotWaterComponent, NaturalGasCondensingCombiBoilerComponent,
  PairedJouleTowelHeatingComponent, ManualLogStoveWithElectricPrincipalComponent, PelletStoveWithElectricComplementComponent, ReversibleAirToAirHeatPumpComponent, ReversibleSharedAirWaterHeatPumpComponent, ServiceStart,
  SharedAirWaterHeatPumpComponent, StandaloneGasWaterHeaterComponent, ThermodynamicWaterHeaterComponent, VentilationComponent,
  BuildingPhotovoltaicComponent, HeatNetworkSubstationComponent, InstalledCeilingFanComponent, OptionalService, SharedGeneratorComponent, WoodBoilerComponent } from './installation-graph.js';
import { isSharedGenerator } from './installation-graph.js';
import { captureGasDayCeilingFan } from '../simulation/gas-radiator-heating.js';
import { captureDhCeilingFanEnsemble, DhCeilingFanEnsembleInputError, isDhCeilingFanEnsemble } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';
import { validateCeilingFanInstallation, type DhCeilingFanSystem } from '../core/thermal-model/dh-ceiling-fan.js';
import { cubicMeters, squareMeters } from '../utils/units.js';
import { assessBuildingPhotovoltaicInstallation } from '../core/generation/photovoltaic-field.js';
import { calculateExtractionUnits, type DhResidentialExtractionSystem } from '../core/ventilation/dh-single-flow.js';
import { requireResidentialDuctReferenceSurface, ResidentialDuctReferenceSurfaceError,
  type ResidentialDuctReferenceSurfaceOwner } from '../core/ventilation/residential-duct-reference-surface.js';

/** Composition refusal; mapped by the evaluation front onto MISSING_INPUT, INVALID_DECLARATION or UNSUPPORTED_RESIDENTIAL_SCOPE. */
export class InstallationCompositionError extends Error {
  constructor(readonly code: 'MISSING_DECLARATION' | 'INVALID_DECLARATION' | 'UNSUPPORTED_COMPOSITION', readonly inputPaths: string[],
    message: string) {
    super(message);
    this.name = 'InstallationCompositionError';
  }
}
export function requireComposition(condition: boolean, code: InstallationCompositionError['code'], inputPaths: string[],
  message: string): asserts condition {
  if (!condition) throw new InstallationCompositionError(code, inputPaths, message);
}

export interface GroupContext {
  /** The evaluated zone, named by a cooling link (REQ-074). */
  readonly zoneId: string;
  readonly groupId: string;
  readonly groupArea: number;
  /** The homes in it, when they are flats of one building. */
  readonly dwellings?: number;
  /** The group's volume (m³), read by the ceiling-fan geometry check (§8.32.1). */
  readonly groupVolume: number;
  /** The evaluated building's site, read by site-dependent component checks (§3.1.3 base temperature). */
  readonly location: Building['location'];
  /** Actual SHAB owner required by conventional whole-dwelling duct circuits (Eqs421–423). */
  readonly dwellingReferenceSurface?: ResidentialDuctReferenceSurfaceOwner;
}

/** What a component's mode check may read beyond itself: the group and that mode's house section. */
export interface ModeContext {
  readonly group: GroupContext;
  readonly house: { readonly siteAltitude?: Meters; readonly heatingProgramming?: ThCHeatingProgrammingDeclaration;
    /** Th-C only: the house checkpoint's end hour, read by the day-dependent checks of a component's own predecessors. */
    readonly checkpointEndHour?: unknown };
  /** `installation.house.dh` or `installation.house.thc`. */
  readonly housePath: string;
}

/** What one component places into Th-C for one service it serves. Keys are engine field names. */
export interface ThCSlotPlacement {
  readonly generator: unknown;
  readonly start: ServiceStart;
  readonly fields: Readonly<Record<string, unknown>>;
  /** Th-C state the component owns beyond its service carry and counter. */
  readonly state: Readonly<Record<string, unknown>>;
}
/**
 * What a cooling component places for COOLING: its generator in the cooling slot. Its start is not a service carry and
 * counter but the cooled group's own predecessor record (`state.cooling`: Eq1015 carry, Eq841, Eq847, Eq1062), placed in `state`.
 */
export interface ThCCoolingSlotPlacement {
  readonly generator: unknown;
  readonly fields: Readonly<Record<string, unknown>>;
  readonly state: Readonly<Record<string, unknown>>;
}
/** A component owning the whole connected machine state: no generator slot, carry or counter is placed by the composer. */
export interface ThCConnectedPlacement {
  readonly fields: Readonly<Record<string, unknown>>;
  readonly state: Readonly<Record<string, unknown>>;
}
export type ThCServicePlacement = ThCSlotPlacement | ThCCoolingSlotPlacement | ThCConnectedPlacement;

/**
 * Component result keys for Th-D, Th-C and their Cep pairing, including mixed-carrier values.
 */
export type ComponentEcho =
  | { readonly dh: 'installedGasHeating'; readonly thc: 'executedGasHeating'; readonly cep: 'pairedGasHeating';
    readonly cepBasis: 'CONDITIONAL_GAS_ELECTRIC_MI_CEP' }
  | { readonly dh: 'installedSharedGasHeating'; readonly thc: 'executedSharedGasHeating'; readonly cep: 'pairedSharedGasHeating';
    readonly cepBasis: 'CONDITIONAL_SHARED_GAS_ELECTRIC_MI_CEP' }
  | { readonly dh: 'installedStandaloneGasHotWater'; readonly thc: 'executedStandaloneGasHotWater';
    readonly cep: 'pairedStandaloneGasHotWater'; readonly cepBasis: 'CONDITIONAL_STANDALONE_GAS_ELECTRIC_MI_CEP' }
  /** The shared Th-D engine names its echo `installedEquipment`; the DH value calls it `installedSharedSystem`. */
  | { readonly dh: 'installedSharedSystem'; readonly dhEngineKey: 'installedEquipment'; readonly thc: 'executedSharedSystem';
    readonly cep: 'pairedSharedSystem'; readonly cepBasis: 'CONDITIONAL_SINGLE_ELECTRIC_MI_CEP' }
  | { readonly dh: 'installedAirToAirHeatPump'; readonly thc: 'executedAirToAirHeatPump'; readonly cep: 'pairedAirToAirHeatPump';
    readonly cepBasis: 'CONDITIONAL_SINGLE_ELECTRIC_MI_CEP' }
  | { readonly dh: 'installedAirToAirHeatPump'; readonly thc: 'executedCooledGroup'; readonly cep: 'pairedReversibleAirToAirHeatPump';
    readonly cepBasis: 'CONDITIONAL_SINGLE_ELECTRIC_MI_CEP' }
  | { readonly dh: 'installedPairedJouleHeating'; readonly thc: 'executedPairedJouleHeating'; readonly cep: 'pairedJouleHeating';
    readonly cepBasis: 'CONDITIONAL_SINGLE_ELECTRIC_MI_CEP' }
  | { readonly dh: 'installedHeatingOnlyAirWater'; readonly thc: 'executedHeatingOnlyAirWater'; readonly cep: 'pairedHeatingOnlyAirWater';
    readonly cepBasis: 'CONDITIONAL_SINGLE_ELECTRIC_MI_CEP' }
  | { readonly dh: 'installedPelletHeating'; readonly thc: 'executedPelletHeating'; readonly cep: 'pairedPelletHeating';
    readonly cepBasis: 'CONDITIONAL_WOOD_ELECTRIC_MI_CEP' }
  | { readonly dh: 'installedManualLogHeating'; readonly thc: 'executedManualLogHeating'; readonly cep: 'pairedManualLogHeating';
    readonly cepBasis: 'CONDITIONAL_WOOD_ELECTRIC_MI_CEP' }
  /** A stored hot-water component's echo is paired in either value shape; it never selects the shape. */
  | { readonly dh: 'installedDirectJouleTank'; readonly thc: 'executedDirectJouleTank'; readonly cep: 'pairedDirectJouleTank' }
  | { readonly dh: 'installedThermodynamicWaterHeater'; readonly thc: 'executedThermodynamicWaterHeater';
    readonly cep: 'pairedThermodynamicWaterHeater' };

type Peers = Readonly<Record<InstallationService, InstallationComponent>> & Readonly<Partial<Record<OptionalService, InstallationComponent>>>;
export type { Peers as InstallationPeers };

export type ComponentKind = InstallationComponent['kind'];
type ServiceLabel = Partial<Pick<ResidentialEquipment, 'heating' | 'domesticHotWater' | 'cooling' | 'ventilation' | 'ceilingFans'>>;
/**
 * REQ-072/079 (Annexe IV Table 62 and its Nota): what a heating kind's emission is to the group's ground
 * floor, read by the Cep envelope route. `path` names the emitter
 * declaration in refusals. `integrated` is the emitter carrying the Eq795 back loss of the floor it is
 * integrated in; `ordinarySlab` says whether the emission integrates nothing into an ordinary slab of the
 * group, so that the ordinary-slab election (Table 62 DOWNWARD films) is admitted.
 */
export interface HeatingFloorEmission {
  readonly path: string;
  readonly integrated?: DhSingleUnderfloorEmitterInput;
  ordinarySlab(groupId: string): boolean;
}

export interface ComponentDefinition<C extends InstallationComponent> {
  readonly services: readonly GroupService[];
  /** The equipment label this kind executes for each service it serves. */
  readonly label: ServiceLabel;
  /**
   * Per non-electric carrier it consumes, the Cep posts the kind books on it (Annexe III §13.2.3).
   * Electricity is consumed by every installation (lighting, ventilation, auxiliaries) and needs no declaration.
   */
  readonly fuelPosts: Readonly<Partial<Record<FuelCarrier, DeclaredFuelPosts>>>;
  /** The same for one component, where not every component of this kind burns something. */
  readonly fuelPostsOf?: (component: C) => Readonly<Partial<Record<FuelCarrier, DeclaredFuelPosts>>>;
  /** Per non-electric carrier it consumes, the Th-C annual ledger the engine books it under. */
  readonly hydraulicDistribution: boolean;
  /** Whether the kind cools the group; exactly such a kind may serve COOLING, and binding it cools the group. */
  readonly coolsGroup: boolean;
  /**
   * Which Th-C state convention the component's engine reads: per-service generator slots with a carry and
   * counter each (`SERVICE_SLOTS`), or one connected machine state the component owns whole (`CONNECTED_MACHINE`,
   * the shared Th-C engine), or no Th-C engine at all (NONE excludes FINAL_ENERGY and Cep).
   * COOLING_SLOT supplies the cooling generator and cooled group for either engine.
   * ANY supplies house-wide declarations without selecting an engine.
   */
  readonly thcState: 'SERVICE_SLOTS' | 'CONNECTED_MACHINE' | 'NONE' | 'COOLING_SLOT' | 'ANY';
  /** Whether `placeDh` places Th-D declarations, so the component's caller assumptions feed DH. */
  readonly placesDh: boolean;
  /**
   * The start records the kind declares (`start.thc`, `start.dh`) and the keys of its Th-C start: its service carry and
   * counter plus the stocks it owns. Any other key is refused at its path; nothing declared is ignored.
   */
  readonly startKeys: StartKeys;
  readonly echo?: ComponentEcho;
  /** Heating kinds only: the emission the Cep floor binding reads (REQ-072/079). */
  readonly heatingFloor?: (component: C, path: string) => HeatingFloorEmission;
  owners(component: C): readonly { readonly generatorId: string; readonly generationId: string }[];
  /** Mode-independent declaration; a fault refuses every component-dependent indicator. */
  validate(component: C, group: GroupContext, path: string): void;
  validateDh(component: C, path: string, mode: ModeContext): void;
  validateThc(component: C, path: string, mode: ModeContext): void;
  /**
   * Called once per bound service, COOLING included: a reversible kind places the same declarations (its Th-D cooling link
   * included) for each service it serves; a cooling-only kind places its link for COOLING.
   */
  placeDh(component: C, service: GroupService, peers: Peers): Readonly<Record<string, unknown>>;
  /** Called once per bound service, COOLING included (Th-C has a cooling generator slot). */
  placeThc(component: C, service: GroupService, peers: Peers): ThCServicePlacement;
}

/**
 * A definition whose `services` list HEATING must declare `heatingFloor` (the Cep floor binding reads it);
 * any other must not. Checked at compile time from the literal service list.
 */
type DefinitionFor<C extends InstallationComponent, S extends readonly GroupService[]> =
  Omit<ComponentDefinition<C>, 'services' | 'heatingFloor'> & { readonly services: S } &
  ('HEATING' extends S[number] ? { readonly heatingFloor: (component: C, path: string) => HeatingFloorEmission }
    : { readonly heatingFloor?: undefined });
function defineComponent<C extends InstallationComponent>() {
  return <const S extends readonly GroupService[]>(definition: DefinitionFor<C, S>): DefinitionFor<C, S> => definition;
}

/** The start records and Th-C start keys a kind declares (see `ComponentDefinition.startKeys`). */
export interface StartKeys {
  readonly start: readonly ('thc' | 'dh')[];
  readonly thc: readonly string[];
}
/** A one-service start: the generation's Eq1014/1016 carry and its undersizing counter. */
const SERVICE_START_KEYS = ['carry', 'undersizedHours'] as const;
/** Refuse every own key of `record` outside `allowed`, each at `<path>.<key>`. */
function requireDeclaredKeys(record: unknown, allowed: readonly string[], path: string): void {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) return;
  const stray = Object.keys(record).filter(key => !allowed.includes(key));
  requireComposition(stray.length === 0, 'INVALID_DECLARATION', stray.map(key => `${path}.${key}`),
    'Undeclared start key; a start carries only its declared predecessors, and nothing declared is ignored.');
}
/** The graph stage: the start records the kind declares, refused at `<path>.start.<key>`. */
export function requireDeclaredStartRecords(definition: ComponentDefinition<InstallationComponent>, component: InstallationComponent,
  path: string): void {
  // A ventilation component has no start record; its key check refuses one.
  requireDeclaredKeys((component as { start?: unknown }).start, definition.startKeys.start, `${path}.start`);
}
/** The Th-C placement: the keys of the kind's Th-C start, refused at `<path>.start.thc.<key>`. */
export function requireDeclaredThcStartKeys(definition: ComponentDefinition<InstallationComponent>, component: InstallationComponent,
  path: string): void {
  const start: unknown = (component as { start?: unknown }).start;
  if (start !== null && typeof start === 'object' && Object.hasOwn(start, 'thc')) {
    requireDeclaredKeys((start as { thc?: unknown }).thc, definition.startKeys.thc, `${path}.start.thc`);
  }
}

function requireThcStart<S extends object>(start: S | undefined, path: string): S {
  requireComposition(start !== undefined, 'MISSING_DECLARATION', [`${path}.start.thc`],
    'A house that declares Th-C needs each component\'s own Th-C start.');
  return start;
}
/**
 * The cooler's Th-C half beside its start: the cooled group is required exactly when the house declares Th-C, refused here at
 * the component's own path rather than as the kernel's MISSING_INPUT on an absent group.
 */
function requireThcCooledGroup<G extends object>(cooling: G | undefined, path: string): G {
  requireComposition(cooling !== null && typeof cooling === 'object', 'MISSING_DECLARATION', [`${path}.cooling`],
    'A house that declares Th-C needs the cooler\'s Th-C cooled group.');
  return cooling;
}
/** `startPath` names the service start: `<path>.start.thc` for a one-service component, `<path>.start.thc.<service>` otherwise. */
function requireServiceStart(start: ServiceStart | undefined, owner: { generatorId: string; generationId: string }, path: string,
  startPath = `${path}.start.thc`): void {
  const declared = requireThcStart(start, path);
  requireComposition(declared?.carry?.generatorId === owner.generatorId && declared.carry.generationId === owner.generationId &&
    Number.isFinite(declared.carry.remainingEnergy) && declared.carry.remainingEnergy >= 0 &&
    Number.isInteger(declared.undersizedHours) && declared.undersizedHours >= 0, 'INVALID_DECLARATION', [startPath],
  'A component start carries its own generator/generation identity, a finite nonnegative remainder and an integer counter.');
}
function invalidDeclaration(path: string, error: unknown): InstallationCompositionError {
  return new InstallationCompositionError('INVALID_DECLARATION', [path], error instanceof Error ? error.message : String(error));
}

function requireJouleGenerator(generator: DirectJouleHeatingComponent['generator'], service: 'HEATING' | 'ECS',
  group: GroupContext, path: string): void {
  requireComposition(generator?.kind === 'DIRECT_JOULE' && generator.service === service && generator.groupId === group.groupId &&
    typeof generator.generatorId === 'string' && generator.generatorId.trim().length > 0 &&
    typeof generator.generationId === 'string' && generator.generationId.trim().length > 0 &&
    Number.isFinite(generator.nominalPower) && generator.nominalPower > 0 && (service === 'HEATING' || generator.computers === undefined), 'INVALID_DECLARATION', [`${path}.generator`],
  `A Joule ${service} generator names its own group, identities and positive capacity. Only one for rooms has computers.`);
}

/**
 * REQ-079 (Table 62 Nota): wall-hung hydronic radiators, full share and without back loss, integrate
 * nothing into the slab.
 */
function wallHungRadiator(emitter: { kind?: string; spatialClass?: string; backLoss?: unknown; servedAreaRatio?: number;
  servedEnergyRatio?: number } | undefined): boolean {
  return emitter?.kind === 'SINGLE_HYDRONIC_RADIATOR' && (emitter.spatialClass === 'B3' || emitter.spatialClass === 'C') &&
    emitter.backLoss === 'NONE' && emitter.servedAreaRatio === 1 && emitter.servedEnergyRatio === 1;
}
/** REQ-079/099/102: the boiler of the group, for the given service. */
function groupBoiler(generator: { groupId?: string; count?: number; kind?: string; service?: string } | undefined, groupId: string,
  service: 'HEATING_ONLY' | 'HEATING_AND_ECS'): boolean {
  // AMB-222: only a boiler that also makes hot water may be one of several, or not condense.
  const known = service === 'HEATING_AND_ECS' || (generator?.count === 1 && generator.kind === 'NATURAL_GAS_CONDENSING_BOILER');
  return generator?.groupId === groupId && known && generator.service === service;
}

/** AMB-334: the radiators with computers fit the emitter that p. 1667 gives them. */
function requireComputers({ generator, emitter }: DirectJouleHeatingComponent, path: string): void {
  const { computers } = generator;
  if (computers === undefined) return;
  try { powerBesideComputers(generator); }
  catch (error) { throw invalidDeclaration(`${path}.generator.computers`, error); }
  const others = emitter.otherHeaters ?? [], main = 1 - others.reduce((sum, { servedAreaRatio }) => sum + servedAreaRatio, 0);
  const onWall = [{ ...emitter, servedAreaRatio: main }, ...others].filter(kind => kind.convectionCategory === 'WALL_RADIANT' &&
    kind.convectiveShare === undefined && kind.spatialClass === 'B3').reduce((sum, { servedAreaRatio }) => sum + servedAreaRatio, 0);
  requireComposition(onWall >= computers.servedShare - 1e-9, 'INVALID_DECLARATION', [`${path}.emitter`, `${path}.generator.computers`],
    'Radiators with computers heat as WALL_RADIANT heaters of spatial class B3 (Annexe III p. 1667). Such heaters must serve at least their part of the floor.');
}

const directJouleHeating = defineComponent<DirectJouleHeatingComponent>()({
  services: ['HEATING'],
  label: { heating: 'DIRECT_JOULE' },
  fuelPosts: {},
  hydraulicDistribution: false,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  startKeys: { start: ['thc'], thc: SERVICE_START_KEYS },
  owners: component => [component.generator],
  validate(component, group, path) {
    requireComponentKeys(component, ['id', 'kind', 'generator', 'emitter', 'distribution', 'start'], path);
    requireJouleGenerator(component.generator, 'HEATING', group, path);
    requireComposition(component.emitter?.kind === 'CONVENTIONAL_SINGLE_JOULE', 'INVALID_DECLARATION', [`${path}.emitter`],
      'Direct-Joule heating emits through its conventional Joule emitter.');
    // REQ-048/104: the emitter's declared cells and Table 87 / certified (≥ 0.2 K) / justified status, refused here, not mid-run.
    try { resolveDhSingleJouleEmitter(component.emitter); }
    catch (error) {
      throw new InstallationCompositionError('INVALID_DECLARATION', [`${path}.emitter`], error instanceof Error ? error.message : String(error));
    }
    requireComposition(component.distribution === 'FICTITIOUS_LOSSLESS_ID_TYPE_0', 'INVALID_DECLARATION', [`${path}.distribution`],
      '✅ §8.8.3.1: Joule devices use the id_type 0 fictitious lossless network.');
    requireComputers(component, path);
  },
  /**
   * REQ-079: a Joule emitter of Table 85's floor/low-temperature radiant category or of §8.1.3.1.2 spatial
   * class A (« plancher chauffant ») is a heated floor; any other conventional Joule emitter leaves the slab ordinary.
   */
  heatingFloor: (component, path) => ({ path: `${path}.emitter`,
    ordinarySlab: () => component.emitter?.kind === 'CONVENTIONAL_SINGLE_JOULE' &&
      [component.emitter, ...component.emitter.otherHeaters ?? []].every(heaters =>
        heaters.convectionCategory !== 'FLOOR_OR_LOW_TEMPERATURE_RADIANT' && heaters.spatialClass !== 'A') }),
  validateDh: () => undefined,
  validateThc: (component, path) => requireServiceStart(component.start?.thc, component.generator, path),
  placeDh: component => ({ emitter: component.emitter, directJouleHeatingInstallation: { generator: component.generator, emitter: component.emitter, distribution: component.distribution } }),
  placeThc: (component, _service, _peers) => ({
    generator: component.generator,
    start: requireThcStart(component.start.thc, 'component'),
    fields: { emitter: component.emitter, heatingDistribution: component.distribution },
    state: {},
  }),
});

/** Existing admission boundary, expressed by the physical component pairs accepted below. */
type SupportedComponentPair = typeof GAS_RADIATOR_PAIRS[number] | typeof COMBI_PAIR | 'WOOD_BOILER|WOOD_BOILER' | 'HEAT_NETWORK_SUBSTATION|HEAT_NETWORK_SUBSTATION' | typeof STANDALONE_GAS_PAIR |
  typeof SHARED_HP_PAIR | typeof HEATING_ONLY_PAIRS[number] | typeof PELLET_PAIRS[number] | typeof MANUAL_LOG_PAIRS[number];
type OwnHeatPump = HeatingOnlyAirWaterHeatPumpComponent | ReversibleAirWaterHeatPumpComponent;
/** A heat pump on water beside another water heater. One that also cools stands in the same rows as one that only heats (AMB-351). */
export const isOwnHeatPump = (component: InstallationComponent): component is OwnHeatPump =>
  component.kind === 'HEATING_ONLY_AIR_WATER_HEAT_PUMP' || component.kind === 'REVERSIBLE_AIR_WATER_HEAT_PUMP';
/** The heating side of an engine pair: the kind, and for the heating-only air/water machine its emission too. */
function engineHeating(heating: InstallationComponent): string {
  return isOwnHeatPump(heating) ? `HEATING_ONLY_AIR_WATER_HEAT_PUMP/${String(heating.installation?.emitter?.kind)}` : heating.kind;
}
function requireComponentPair(peers: Peers, ...admitted: readonly SupportedComponentPair[]): void {
  const pair = `${engineHeating(peers.HEATING)}|${peers.DOMESTIC_HOT_WATER.kind}`;
  requireComposition(admitted.some(candidate => candidate === pair), 'UNSUPPORTED_COMPOSITION', ['installation.services'],
    `The installed engines compose ${admitted.map(candidate => candidate.replace('|', ' with ')).join(' or ')} only; ` +
    `${pair.replace('|', ' with ')} has no engine yet.`);
}
const GAS_RADIATOR_PAIRS = ['NATURAL_GAS_CONDENSING_RADIATOR_HEATING|INSTANTANEOUS_JOULE_HOT_WATER',
  'NATURAL_GAS_CONDENSING_RADIATOR_HEATING|DIRECT_JOULE_TANK_HOT_WATER', 'NATURAL_GAS_CONDENSING_RADIATOR_HEATING|THERMODYNAMIC_WATER_HEATER'] as const;
const COMBI_PAIR = 'NATURAL_GAS_CONDENSING_COMBI_BOILER|NATURAL_GAS_CONDENSING_COMBI_BOILER';
const STANDALONE_GAS_PAIR = 'DIRECT_JOULE_HEATING|STANDALONE_GAS_WATER_HEATER';
const SHARED_HP_PAIR = 'SHARED_AIR_WATER_HEAT_PUMP|SHARED_AIR_WATER_HEAT_PUMP';
// Annexe III §8.23.3.7 and §9.14.3.1.1 Table 291. Two independent generators.
// The CET validates its own base-only or integrated-backup declaration in either pairing.
const HEATING_ONLY_FLOOR_CET = 'HEATING_ONLY_AIR_WATER_HEAT_PUMP/SINGLE_HYDRONIC_UNDERFLOOR|THERMODYNAMIC_WATER_HEATER';
const HEATING_ONLY_PAIRS = [HEATING_ONLY_FLOOR_CET, 'HEATING_ONLY_AIR_WATER_HEAT_PUMP/SINGLE_HYDRONIC_RADIATOR|DIRECT_JOULE_TANK_HOT_WATER',
  'HEATING_ONLY_AIR_WATER_HEAT_PUMP/SINGLE_HYDRONIC_RADIATOR|THERMODYNAMIC_WATER_HEATER'] as const;
const MANUAL_LOG_PAIRS = ['MANUAL_LOG_STOVE_WITH_ELECTRIC_PRINCIPAL|DIRECT_JOULE_TANK_HOT_WATER'] as const;
const PELLET_PAIRS = ['PELLET_STOVE_WITH_ELECTRIC_COMPLEMENT|INSTANTANEOUS_JOULE_HOT_WATER',
  'PELLET_STOVE_WITH_ELECTRIC_COMPLEMENT|DIRECT_JOULE_TANK_HOT_WATER', 'PELLET_STOVE_WITH_ELECTRIC_COMPLEMENT|THERMODYNAMIC_WATER_HEATER'] as const;

const gasCondensingRadiatorHeating = defineComponent<GasCondensingRadiatorHeatingComponent>()({
  services: ['HEATING'],
  label: { heating: 'GAS_CONDENSING' },
  fuelPosts: { NATURAL_GAS: ['heating'] },
  hydraulicDistribution: true,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: { dh: 'installedGasHeating', thc: 'executedGasHeating', cep: 'pairedGasHeating', cepBasis: 'CONDITIONAL_GAS_ELECTRIC_MI_CEP' },
  heatingFloor: (component, path) => ({ path: `${path}.installation.emitter`,
    ordinarySlab: groupId => wallHungRadiator(component.installation.emitter) &&
      groupBoiler(component.installation.generator, groupId, 'HEATING_ONLY') }),
  startKeys: { start: ['thc', 'dh'], thc: [...SERVICE_START_KEYS, 'gasHeating', 'heatingHydraulic'] },
  owners: component => [component.installation.generator],
  validate(component, group, path) {
    requireComponentKeys(component, ['id', 'kind', 'installation', 'distribution', 'start'], path);
    try { prepareGasRadiatorHeating(component.installation, group.groupId); }
    catch (error) {
      throw new InstallationCompositionError('INVALID_DECLARATION', [`${path}.installation`], error instanceof Error ? error.message : String(error));
    }
    requireComposition(component.distribution === 'REAL_RADIATOR_HYDRAULIC_TYPE_1', 'INVALID_DECLARATION', [`${path}.distribution`],
      'Gas radiators distribute through their declared real type-1 hydraulic circuit.');
  },
  validateDh(component, path) {
    // The Th-D engine validates the checkpoint content against the installation it owns.
    requireComposition(component.start?.dh !== undefined, 'MISSING_DECLARATION', [`${path}.start.dh`],
      'A house that declares Th-D needs the boiler\'s own Th-D start.');
  },
  validateThc(component, path) {
    const start = requireThcStart(component.start?.thc, path);
    requireServiceStart(start, component.installation.generator, path);
    try { requireGasHeatingCheckpoint(start.gasHeating, component.installation, 0); }
    catch (error) {
      throw new InstallationCompositionError('INVALID_DECLARATION', [`${path}.start.thc.gasHeating`], error instanceof Error ? error.message : String(error));
    }
  },
  placeDh: (component, _service, peers) => { requireComponentPair(peers, ...GAS_RADIATOR_PAIRS); return {
    emitter: component.installation.emitter, gasHeatingInstallation: component.installation,
    initialGasHeatingCheckpoint: component.start.dh }; },
  placeThc: (component, _service, peers) => {
    requireComponentPair(peers, ...GAS_RADIATOR_PAIRS);
    const start = requireThcStart(component.start.thc, 'component');
    return {
      generator: component.installation.generator,
      start,
      fields: { emitter: component.installation.emitter,
        gasHeatingInstallation: component.installation, heatingDistribution: component.distribution },
      state: { gasHeating: start.gasHeating, heatingHydraulic: start.heatingHydraulic },
    };
  },
});

const instantaneousJouleHotWater = defineComponent<InstantaneousJouleHotWaterComponent>()({
  services: ['DOMESTIC_HOT_WATER'],
  label: { domesticHotWater: 'INSTANTANEOUS_JOULE' },
  fuelPosts: {},
  hydraulicDistribution: false,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  startKeys: { start: ['thc'], thc: SERVICE_START_KEYS },
  owners: component => [component.generator],
  validate(component, group, path) {
    requireComponentKeys(component, ['id', 'kind', 'generator', 'declaration', 'emitter', 'start'], path);
    requireJouleGenerator(component.generator, 'ECS', group, path);
    requireComposition(component.declaration?.kind === 'SINGLE_DWELLING_INSTANTANEOUS_JOULE' &&
      component.declaration.groupId === group.groupId, 'INVALID_DECLARATION', [`${path}.declaration`],
    'Instantaneous Joule hot water declares its own group secondary distribution.');
    requireComposition(component.emitter?.groupId === group.groupId && component.emitter.generationId === component.generator.generationId &&
      component.emitter.groupArea === group.groupArea, 'INVALID_DECLARATION', [`${path}.emitter`],
    'The hot-water emitter is owned by this component\'s generation in the evaluated group.');
  },
  validateDh: () => undefined,
  validateThc: (component, path) => requireServiceStart(component.start?.thc, component.generator, path),
  placeDh: component => ({ domesticHotWater: component.declaration, ecsEmitter: component.emitter }),
  placeThc: component => ({
    generator: component.generator,
    start: requireThcStart(component.start.thc, 'component'),
    fields: { domesticHotWater: component.declaration, ecsEmitter: component.emitter },
    state: {},
  }),
});

/** The group's instantaneous ECS secondary distribution and emission, owned by the given generation. */
function requireHotWaterDeclarations(declaration: InstantaneousJouleHotWaterComponent['declaration'] | undefined,
  emitter: InstantaneousJouleHotWaterComponent['emitter'] | undefined, kind: InstantaneousJouleHotWaterComponent['declaration']['kind'],
  generationId: string, group: GroupContext, paths: { readonly declaration: string; readonly emitter: string }): void {
  requireComposition(declaration?.kind === kind && declaration.groupId === group.groupId, 'INVALID_DECLARATION', [paths.declaration],
    `The ECS secondary distribution is declared as ${kind} in the evaluated group.`);
  requireComposition(emitter?.groupId === group.groupId && emitter.generationId === generationId && emitter.groupArea === group.groupArea,
    'INVALID_DECLARATION', [paths.emitter], 'The hot-water emitter is owned by this component\'s generation in the evaluated group.');
}

/** Refuse every own key of a component outside its declared ones; nothing installed is ignored. */
function requireComponentKeys(component: InstallationComponent, keys: readonly string[], path: string): void {
  const stray = Object.keys(component).filter(key => !keys.includes(key));
  requireComposition(stray.length === 0, 'INVALID_DECLARATION', stray.map(key => `${path}.${key}`),
    `Undeclared ${component.kind} key; nothing installed is ignored.`);
}

/**
 * REQ-079/097 (Table 62 Nota): an emitter of Table 85's floor/low-temperature radiant category
 * or of §8.1.3.1.2 spatial class A is a heated floor; the paired emission leaves the slab ordinary when neither the
 * ordinary emitter nor the wall radiant towel is one.
 */
function nonFloorJouleOwner(owner: { convectionCategory?: string; spatialClass?: string } | undefined): boolean {
  return owner !== undefined && owner.convectionCategory !== 'FLOOR_OR_LOW_TEMPERATURE_RADIANT' && owner.spatialClass !== 'A';
}
/**
 * REQ-097. The paired towel heater requires instantaneous Joule hot water.
 * Check its peer here so an incompatible installation fails before Th-C runs.
 */
function requirePairedTowelHotWater(peers: Peers): void {
  requireComposition(peers.DOMESTIC_HOT_WATER.kind === 'INSTANTANEOUS_JOULE_HOT_WATER', 'UNSUPPORTED_COMPOSITION',
    ['installation.services.DOMESTIC_HOT_WATER'], 'REQ-097: the paired Joule towel heating composes beside instantaneous Joule hot water only.');
}

/**
 * REQ-097: the named ordinary Joule emission and wall radiant towel, two Joule generations of one heating installation. Th-D
 * executes the equivalent group emission and echoes both products; Th-C runs the ordinary generation in the heating slot and
 * the towel generation beside it (`towelGenerator`, `state.towelHeating`). A distinct kind rather than an option of
 * DIRECT_JOULE_HEATING: its emitter, its second generator and start, and its echo and Cep pairing are definition properties.
 */
const pairedJouleTowelHeating = defineComponent<PairedJouleTowelHeatingComponent>()({
  services: ['HEATING'],
  label: { heating: 'DIRECT_JOULE' },
  fuelPosts: {},
  /** ✅ §8.7.3.3.1 (A 19896–19900): « L'ensemble des dispositifs de chauffage à effet joule » sit on the fictitious network. */
  hydraulicDistribution: false,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: { dh: 'installedPairedJouleHeating', thc: 'executedPairedJouleHeating', cep: 'pairedJouleHeating',
    cepBasis: 'CONDITIONAL_SINGLE_ELECTRIC_MI_CEP' },
  heatingFloor: (component, path) => ({ path: `${path}.emitter`,
    ordinarySlab: () => component.emitter?.kind === 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL' && nonFloorJouleOwner(component.emitter.ordinary) &&
      nonFloorJouleOwner(component.emitter.towel) && component.emitter.towel?.convectionCategory === 'WALL_RADIANT' }),
  startKeys: { start: ['thc'], thc: [...SERVICE_START_KEYS, 'towelHeating'] },
  owners: component => [component.generators.ordinary, component.generators.towel],
  validate(component, group, path) {
    requireComponentKeys(component, ['id', 'kind', 'generators', 'emitter', 'distribution', 'start'], path);
    requireComposition(component.emitter?.kind === 'ORDINARY_JOULE_AND_WALL_RADIANT_TOWEL', 'INVALID_DECLARATION', [`${path}.emitter`],
      'The paired heating emits through its named ordinary/towel emission.');
    try { requirePairedJouleHeatingInstallation(component.emitter, component.generators, group.groupId, group.groupArea); }
    catch (error) {
      throw new InstallationCompositionError('INVALID_DECLARATION', [`${path}.emitter`, `${path}.generators`],
        error instanceof Error ? error.message : String(error));
    }
    requireComposition(component.distribution === 'FICTITIOUS_LOSSLESS_ID_TYPE_0', 'INVALID_DECLARATION', [`${path}.distribution`],
      '✅ §8.8.3.1: Joule devices use the id_type 0 fictitious lossless network.');
  },
  validateDh: () => undefined,
  validateThc(component, path) {
    const start = requireThcStart(component.start?.thc, path);
    requireServiceStart(start, component.generators.ordinary, path);
    const towel = start.towelHeating;
    requireComposition(towel?.generatorId === component.generators.towel.generatorId &&
      towel.generationId === component.generators.towel.generationId && Number.isFinite(towel.remainingEnergy) && towel.remainingEnergy >= 0 &&
      Number.isInteger(towel.undersizedHours) && towel.undersizedHours >= 0, 'INVALID_DECLARATION', [`${path}.start.thc.towelHeating`],
    'The towel generation\'s start carries its own generator/generation identity, a finite nonnegative remainder and an integer counter.');
    requireDeclaredKeys(towel, ['generatorId', 'generationId', 'remainingEnergy', 'undersizedHours'], `${path}.start.thc.towelHeating`);
  },
  placeDh: (component, _service, peers) => {
    requirePairedTowelHotWater(peers);
    return { emitter: component.emitter, pairedJouleHeating: component.generators };
  },
  placeThc: (component, _service, peers) => {
    requirePairedTowelHotWater(peers);
    const start = requireThcStart(component.start.thc, 'component');
    return { generator: component.generators.ordinary, start: { carry: start.carry, undersizedHours: start.undersizedHours },
      fields: { emitter: component.emitter, heatingDistribution: component.distribution, towelGenerator: component.generators.towel },
      state: { towelHeating: start.towelHeating } };
  },
});

/**
 * The stored hot water serves the evaluated group: its generator, and its ECS emitter owned by that generation over the
 * group's area.
 */
function requireStoredHotWaterGroup(system: { generator?: { groupId?: string; generationId?: string };
  emitter?: { groupId?: string; generationId?: string; groupArea?: number } }, group: GroupContext, path: string): void {
  requireComposition(system.generator?.groupId === group.groupId && system.emitter?.groupId === group.groupId &&
    system.emitter.generationId === system.generator.generationId && system.emitter.groupArea === group.groupArea, 'INVALID_DECLARATION',
  [`${path}.system.generator`, `${path}.system.emitter`],
  'The stored hot water serves the evaluated group; its ECS emitter is owned by its own generation over the group area.');
}
/** The stored tank's own Th-C predecessor: required as declared data; the engine checks it against the tank it owns. */
function requireTankStart(start: unknown, key: 'directJouleTank' | 'thermodynamicWaterHeater', path: string): void {
  requireComposition(start !== null && typeof start === 'object' && !Array.isArray(start), 'MISSING_DECLARATION', [`${path}.start.thc.${key}`],
    'A house that declares Th-C needs the tank\'s own Th-C predecessor.');
}
/**
 * ✅ Annexe III §9.7.3.1.1 (A 39654–39659), the group ECS network: « il n'y a pas de circulateurs dans ces réseaux ».
 * §9.7.3 (A 39640–39643) offers the upstream link as a choice; option 2, a group network fed « directement à une
 * génération (dans ce cas la distribution intergroupe est fictive) », is the topology the engine models for a separate
 * single-house tank or CET (REQ-073/082 scope, no intergroup network declared). The text admits it; it does not by itself
 * forbid a real intergroup network (§9.8.3.1). A separate tank therefore owns no pump post, and a declared distribution
 * auxiliary is rejected during carrier accounting for Cep. A declared hot water loop (AMB-195) has a pump: see `hasHotWaterLoop`.
 */
const STORED_HOT_WATER_HYDRAULIC_DISTRIBUTION = false;

/**
 * REQ-073/076: the separate ECS-only direct-Joule tank. Th-D and Th-C execute the tank (its draw, thermostat and Joule
 * generator); its Th-C start is the slot carry and counter plus the tank's own predecessor (`state.directJouleTank`).
 */
const directJouleTankHotWater = defineComponent<DirectJouleTankHotWaterComponent>()({
  services: ['DOMESTIC_HOT_WATER'],
  label: { domesticHotWater: 'DIRECT_JOULE_STORAGE' },
  fuelPosts: {},
  hydraulicDistribution: STORED_HOT_WATER_HYDRAULIC_DISTRIBUTION,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: { dh: 'installedDirectJouleTank', thc: 'executedDirectJouleTank', cep: 'pairedDirectJouleTank' },
  startKeys: { start: ['thc'], thc: [...SERVICE_START_KEYS, 'directJouleTank'] },
  owners: component => [component.system.generator],
  validate(component, group, path) {
    requireComponentKeys(component, ['id', 'kind', 'system', 'start'], path);
    requireComposition(component.system?.kind === 'SINGLE_HOUSE_ECS_ONLY_DIRECT_JOULE_TANK' || component.system?.kind === 'SINGLE_HOUSE_SOLAR_TANK', 'INVALID_DECLARATION', [`${path}.system.kind`],
      'Declare the separate single-house ECS-only direct-Joule tank.');
    const tank: unknown = (component.system as { tank?: unknown }).tank;
    requireComposition(tank !== null && typeof tank === 'object' && !Array.isArray(tank), 'MISSING_DECLARATION', [`${path}.system.tank`],
      'Declare the tank of the separate direct-Joule ECS assembly.');
    // Check standing losses at the tank's own declaration path (REQ-076).
    requireJouleTankLoss({ directJouleTank: component.system }, `${path}.system`);
    requireJouleGenerator(component.system.generator, 'ECS', group, `${path}.system`);
    // The tank's own operands (and its group-dependent SOURCE_EQ1730 election) are checked by the engines that own it.
    requireStoredHotWaterGroup(component.system, group, path);
  },
  validateDh: () => undefined,
  validateThc(component, path) {
    const start = requireThcStart(component.start?.thc, path);
    requireServiceStart(start, component.system.generator, path);
    requireTankStart(start.directJouleTank, 'directJouleTank', path);
  },
  // The Th-D ECS emitter is the tank's own; the gas Th-D engine requires the copy, the Joule and air/air ones ignore it.
  placeDh: component => ({ directJouleTank: component.system, ecsEmitter: component.system.emitter }),
  placeThc: component => {
    const start = requireThcStart(component.start.thc, 'component');
    return { generator: component.system.generator, start: { carry: start.carry, undersizedHours: start.undersizedHours },
      fields: { domesticHotWater: { kind: 'DIRECT_JOULE_STORAGE' }, directJouleTank: component.system, ecsEmitter: component.system.emitter },
      state: { directJouleTank: start.directJouleTank } };
  },
});

/** AMB-300. A tank that names the machine of the rooms needs that machine in the same declaration. */
function requireSameMachine({ system }: ThermodynamicWaterHeaterComponent, { HEATING: heating }: Peers): void {
  let issue = '';
  try { oneMachineForRoomsAndWater(system, 'generator' in heating ? heating.generator : heating as never); } catch (error) { issue = (error as Error).message; }
  requireComposition(issue === '', 'INVALID_DECLARATION', ['installation.services.HEATING', 'installation.services.DOMESTIC_HOT_WATER'], issue);
}

/** AMB-172. A water heater on extracted air needs a ventilation that extracts, and one of its systems by name if there are several. */
function requireExtractionForWaterHeater({ system }: ThermodynamicWaterHeaterComponent, { VENTILATION: ventilation }: Peers): void {
  if (!('system' in ventilation)) return;
  const sources = [system, ...system.others ?? []].flatMap(({ generator }) => isTankElement(generator) ? [] : generator.extractedAir ?? []);
  requireExtraction(sources, ventilation.system as Parameters<typeof extractedAirIssue>[0], 'DOMESTIC_HOT_WATER');
}
function requireExtraction(sources: readonly Parameters<typeof extractedAirIssue>[1][], system: Parameters<typeof extractedAirIssue>[0], service: 'DOMESTIC_HOT_WATER' | 'HEATING'): void {
  const issue = sources.map(source => extractedAirIssue(system, source)).find(found => found !== undefined);
  if (issue === undefined) return;
  const refusedVentilation = issue.at === 'ventilation';
  requireComposition(false, refusedVentilation ? 'UNSUPPORTED_COMPOSITION' : 'INVALID_DECLARATION',
    [...(refusedVentilation ? ['installation.services.VENTILATION'] : []), `installation.services.${service}`], issue.message);
}

/** AMB-374. The same for a heat pump on extracted air that heats the rooms and the water. */
function requireExtractionForHeatPump({ system: { heatPump: first, unlikeHomes } }: SharedAirWaterHeatPumpComponent, { VENTILATION: ventilation }: Peers): void {
  const airs = [first, ...(unlikeHomes?.heatPumps ?? []).map(item => item.system.heatPump)].flatMap(heatPump => heatPump.kind === 'SHARED_EXTRACTED_AIR_WATER' ? [heatPump.extractedAir] : []);
  if (airs.length && 'system' in ventilation) requireExtraction(airs, ventilation.system as Parameters<typeof extractedAirIssue>[0], 'HEATING');
}

/**
 * REQ-080–082/095 (+ AMB-063/065/066/170): the separate outdoor-air or extracted-air CET, type 0 or type 1 with its integrated Joule backup. The
 * backup belongs to this machine (it owns the backup generator, on the tank's generation), so the generic owner rule keeps it
 * distinct from every heating owner.
 */
const thermodynamicWaterHeater = defineComponent<ThermodynamicWaterHeaterComponent>()({
  services: ['DOMESTIC_HOT_WATER'],
  label: { domesticHotWater: 'HEAT_PUMP_STORAGE' },
  fuelPosts: {},
  hydraulicDistribution: STORED_HOT_WATER_HYDRAULIC_DISTRIBUTION,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: { dh: 'installedThermodynamicWaterHeater', thc: 'executedThermodynamicWaterHeater', cep: 'pairedThermodynamicWaterHeater' },
  startKeys: { start: ['thc'], thc: [...SERVICE_START_KEYS, 'thermodynamicWaterHeater'] },
  owners: ({ system }) => [system, ...system.others ?? []].flatMap(({ generator, backup, tank }) => [generator, ...(backup === 'NONE' ? []
    : [{ generatorId: backup.generatorId, generationId: tank.generationId }])]),
  validate(component, group, path) {
    requireComponentKeys(component, ['id', 'kind', 'system', 'start'], path);
    const divided = component.system === null || typeof component.system !== 'object' ? undefined : waterHeatersIssue(component.system);
    if (divided !== undefined) throw new ConsumerInputError({ code: 'INVALID_DECLARATION', inputPaths: [`${path}.system${divided.at}`], message: divided.message });
    for (const [i, heater] of (component.system ? eachWaterHeater(component.system) : [component.system]).entries()) {
      const refused = assessThermodynamicWaterHeaterDeclaration(heater, `${path}.system${i === 0 ? '' : `.others[${i - 1}]`}`);
      if (refused !== undefined) throw new ConsumerInputError(refused);
      // The tank's own operands (and its group-dependent SOURCE_EQ1730 election) are checked by the engines that own it.
      requireStoredHotWaterGroup(heater, group, path);
    }
  },
  validateDh: () => undefined,
  validateThc(component, path) {
    const start = requireThcStart(component.start?.thc, path);
    requireServiceStart(start, component.system.generator, path);
    requireTankStart(start.thermodynamicWaterHeater, 'thermodynamicWaterHeater', path);
  },
  // The Th-D ECS emitter is the CET's own; the gas Th-D engine requires the copy, the Joule and air/air ones ignore it.
  placeDh: (component, _service, peers) => {
    requireExtractionForWaterHeater(component, peers);
    requireSameMachine(component, peers);
    return { thermodynamicWaterHeater: component.system, ecsEmitter: component.system.emitter };
  },
  placeThc: (component, _service, peers) => {
    requireExtractionForWaterHeater(component, peers);
    requireSameMachine(component, peers);
    const start = requireThcStart(component.start.thc, 'component');
    return { generator: component.system.generator, start: { carry: start.carry, undersizedHours: start.undersizedHours },
      fields: { domesticHotWater: { kind: 'THERMODYNAMIC_WATER_HEATER' }, thermodynamicWaterHeater: component.system,
        ecsEmitter: component.system.emitter },
      state: { thermodynamicWaterHeater: start.thermodynamicWaterHeater } };
  },
});

/** The component that has a generator of this kind. */
const kindForGenerator = (kind: string | undefined) => kind === 'HEAT_NETWORK_SUBSTATION' || kind === 'WOOD_BOILER' ? kind : 'NATURAL_GAS_CONDENSING_COMBI_BOILER';
/** The gas boiler, or in its place a wood boiler (AMB-280) or the substation of a network (AMB-251). What they buy is all that differs here. */
const sharedGenerator = <C extends SharedGeneratorComponent>(kind: C['kind'], label: { readonly heating: 'GAS_CONDENSING' | 'WOOD_BOILER' | 'HEAT_NETWORK'; readonly domesticHotWater: 'INSTANTANEOUS_GAS_BOILER' | 'INSTANTANEOUS_WOOD_BOILER' | 'INSTANTANEOUS_HEAT_NETWORK' }, carrier: 'NATURAL_GAS' | 'WOOD' | 'NETWORK_HEAT', pair: SupportedComponentPair) => defineComponent<C>()({
  services: ['HEATING', 'DOMESTIC_HOT_WATER'],
  label,
  fuelPosts: { [carrier]: ['heating', 'ecs'] },
  hydraulicDistribution: true,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: { dh: 'installedSharedGasHeating', thc: 'executedSharedGasHeating', cep: 'pairedSharedGasHeating',
    cepBasis: 'CONDITIONAL_SHARED_GAS_ELECTRIC_MI_CEP' },
  heatingFloor: (component, path) => ({ path: `${path}.installation.emitter`,
    ordinarySlab: groupId => wallHungRadiator(component.installation.emitter) &&
      groupBoiler(component.installation.generator, groupId, 'HEATING_AND_ECS') }),
  startKeys: { start: ['thc', 'dh'], thc: ['heating', 'ecs', 'sharedGasHeating', 'heatingHydraulic'] },
  owners: ({ installation: { generator, unlikeHomes } }) => [generator, ...(unlikeHomes === undefined ? [] : generatorsOfOtherHomes(unlikeHomes))],
  validate(component, group, path) {
    requireComponentKeys(component, ['id', 'kind', 'installation', 'distribution', 'hotWater', 'start'], path);
    requireComposition(kindForGenerator(component.installation?.generator?.kind) === kind, 'INVALID_DECLARATION', [`${path}.installation.generator.kind`],
      'A HEAT_NETWORK_SUBSTATION or a WOOD_BOILER has the generator of that kind, and the other boiler a gas boiler.');
    try { prepareSharedGasRadiatorHeating(component.installation, group.groupId); }
    catch (error) { throw invalidDeclaration(`${path}.installation`, error); }
    const unlike = component.installation.unlikeHomes === undefined ? undefined : unlikeHomesIssue(component.installation.unlikeHomes, component.hotWater?.emitter, component.installation.generator);
    requireComposition(unlike === undefined, 'INVALID_DECLARATION', [`${path}.installation.unlikeHomes${unlike?.at ?? ''}`], unlike?.message ?? '');
    requireComposition(component.distribution === 'REAL_RADIATOR_HYDRAULIC_TYPE_1', 'INVALID_DECLARATION', [`${path}.distribution`],
      'Its radiators distribute through its declared real type-1 hydraulic circuit.');
    requireHotWaterDeclarations(component.hotWater?.declaration, component.hotWater?.emitter, 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS',
      component.installation.generator.generationId, group, { declaration: `${path}.hotWater.declaration`, emitter: `${path}.hotWater.emitter` });
    const issue = hotWaterLoopIssue(component.hotWater.declaration.primaryNetwork, component.hotWater.declaration.distributionTemperature);
    requireComposition(issue === undefined, 'INVALID_DECLARATION', [`${path}.hotWater.declaration.primaryNetwork${issue?.at ?? ''}`], issue?.message ?? '');
    requireComposition(component.installation.tank === undefined || component.hotWater.declaration.distributionTemperature < INDIRECT_HP_ECS_SETPOINT_C, 'INVALID_DECLARATION',
      [`${path}.hotWater.declaration.distributionTemperature`], 'The tank is kept at 55 °C (Annexe III Eq. 1948), so the water for the taps leaves it below that.');
  },
  validateDh(component, path) {
    // The Th-D engine validates the checkpoint content against the installation it owns.
    requireComposition(component.start?.dh !== undefined, 'MISSING_DECLARATION', [`${path}.start.dh`],
      'A house that declares Th-D needs its own Th-D start.');
  },
  validateThc(component, path) {
    const start = requireThcStart(component.start?.thc, path);
    for (const service of ['heating', 'ecs'] as const) {
      requireServiceStart(start[service], component.installation.generator, path, `${path}.start.thc.${service}`);
      requireDeclaredKeys(start[service], SERVICE_START_KEYS, `${path}.start.thc.${service}`);
    }
    try { requireSharedGasHeatingCheckpoint(start.sharedGasHeating, component.installation, 0); }
    catch (error) { throw invalidDeclaration(`${path}.start.thc.sharedGasHeating`, error); }
  },
  // One machine named by both services: each service places the same machine; only the generator slot's start differs.
  placeDh: (component, _service, peers) => { requireComponentPair(peers, pair); return {
    emitter: component.installation.emitter, sharedGasHeatingInstallation: component.installation,
    domesticHotWater: component.hotWater.declaration, ecsEmitter: component.hotWater.emitter,
    initialSharedGasHeatingCheckpoint: component.start.dh }; },
  placeThc: (component, service, peers) => {
    requireComponentPair(peers, pair);
    const start = requireThcStart(component.start.thc, 'component');
    return {
      generator: component.installation.generator,
      start: service === 'HEATING' ? start.heating : start.ecs,
      fields: { emitter: component.installation.emitter,
        sharedGasHeatingInstallation: component.installation, heatingDistribution: component.distribution,
        domesticHotWater: component.hotWater.declaration, ecsEmitter: component.hotWater.emitter },
      state: { sharedGasHeating: start.sharedGasHeating, heatingHydraulic: start.heatingHydraulic },
    };
  },
});

const combiBoiler = sharedGenerator<NaturalGasCondensingCombiBoilerComponent>('NATURAL_GAS_CONDENSING_COMBI_BOILER', { heating: 'GAS_CONDENSING', domesticHotWater: 'INSTANTANEOUS_GAS_BOILER' }, 'NATURAL_GAS', COMBI_PAIR);
const woodBoiler = sharedGenerator<WoodBoilerComponent>('WOOD_BOILER', { heating: 'WOOD_BOILER', domesticHotWater: 'INSTANTANEOUS_WOOD_BOILER' }, 'WOOD', 'WOOD_BOILER|WOOD_BOILER');
const heatNetworkSubstation = sharedGenerator<HeatNetworkSubstationComponent>('HEAT_NETWORK_SUBSTATION', { heating: 'HEAT_NETWORK', domesticHotWater: 'INSTANTANEOUS_HEAT_NETWORK' }, 'NETWORK_HEAT', 'HEAT_NETWORK_SUBSTATION|HEAT_NETWORK_SUBSTATION');

const standaloneGasWaterHeater = defineComponent<StandaloneGasWaterHeaterComponent>()({
  services: ['DOMESTIC_HOT_WATER'],
  label: { domesticHotWater: 'INSTANTANEOUS_GAS_WATER_HEATER' },
  fuelPosts: { NATURAL_GAS: ['ecs'] },
  /**
   * ✅ Annexe III §9.7.3.1.1 (A 39654–39659), the group ECS network: « il n'y a pas de circulateurs dans
   * ces réseaux »; §9.7.3 (A 39640–39643): a group network fed « directement à une génération (dans ce cas
   * la distribution intergroupe est fictive) ». The water heater owns no pump; the Joule heating beside it
   * is on the §8.7.3.3.1 fictitious network (A 19896–19900).
   */
  hydraulicDistribution: false,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: { dh: 'installedStandaloneGasHotWater', thc: 'executedStandaloneGasHotWater', cep: 'pairedStandaloneGasHotWater',
    cepBasis: 'CONDITIONAL_STANDALONE_GAS_ELECTRIC_MI_CEP' },
  startKeys: { start: ['thc', 'dh'], thc: [...SERVICE_START_KEYS, 'standaloneGasHotWater'] },
  owners: component => [component.installation.generator],
  validate(component, group, path) {
    requireComponentKeys(component, ['id', 'kind', 'installation', 'declaration', 'emitter', 'start'], path);
    try { prepareStandaloneGasHotWater(component.installation, group.groupId); }
    catch (error) { throw invalidDeclaration(`${path}.installation`, error); }
    requireHotWaterDeclarations(component.declaration, component.emitter, 'SINGLE_DWELLING_INSTANTANEOUS_STANDALONE_GAS',
      component.installation.generator.generationId, group, { declaration: `${path}.declaration`, emitter: `${path}.emitter` });
  },
  validateDh(component, path) {
    // The Th-D engine validates the checkpoint content against the installation it owns.
    requireComposition(component.start?.dh !== undefined, 'MISSING_DECLARATION', [`${path}.start.dh`],
      'A house that declares Th-D needs the water heater\'s own Th-D start.');
  },
  validateThc(component, path) {
    const start = requireThcStart(component.start?.thc, path);
    requireServiceStart(start, component.installation.generator, path);
    try { requireStandaloneGasHotWaterCheckpoint(start.standaloneGasHotWater, component.installation, 0); }
    catch (error) { throw invalidDeclaration(`${path}.start.thc.standaloneGasHotWater`, error); }
  },
  placeDh: (component, _service, peers) => { requireComponentPair(peers, STANDALONE_GAS_PAIR); return {
    standaloneGasHotWaterInstallation: component.installation,
    domesticHotWater: component.declaration, ecsEmitter: component.emitter,
    initialStandaloneGasHotWaterCheckpoint: component.start.dh }; },
  placeThc: (component, _service, peers) => {
    requireComponentPair(peers, STANDALONE_GAS_PAIR);
    const start = requireThcStart(component.start.thc, 'component');
    return {
      generator: component.installation.generator,
      start,
      fields: {  standaloneGasHotWaterInstallation: component.installation,
        domesticHotWater: component.declaration, ecsEmitter: component.emitter },
      state: { standaloneGasHotWater: start.standaloneGasHotWater },
    };
  },
});

const SHARED_HP_KEYS = ['id', 'kind', 'system', 'emitter', 'distribution', 'hydraulic', 'generationControl', 'unheatedBufferFactor', 'start'];
const REVERSIBLE_SHARED_HP_KEYS = [...SHARED_HP_KEYS, 'cooling'];
const REVERSIBLE_SHARED_HP_START_KEYS = ['dh'];
const SHARED_HP_DISTRIBUTION = { SINGLE_HYDRONIC_UNDERFLOOR: 'DECLARED_TYPE1_UNDERFLOOR_HYDRAULIC',
  SINGLE_HYDRONIC_RADIATOR: 'DECLARED_TYPE1_RADIATOR_HYDRAULIC' } as const;
type SharedHpComponent = SharedAirWaterHeatPumpComponent | ReversibleSharedAirWaterHeatPumpComponent;

/** The laws of the one circuit, or of the two of a heated floor and radiators (AMB-635). */
const lawsOf = (hydraulic: SharedHpComponent['hydraulic'], path: string) => [{ control: hydraulic.temperatureControl, at: `${path}.temperatureControl` },
  ...('network' in hydraulic || hydraulic.radiators === undefined ? [] : [{ control: hydraulic.radiators.temperatureControl, at: `${path}.radiators.temperatureControl` }])];

/**
 * The site-dependent checks of one mode (Annexe III §3.1.3 base temperature, §8.7 Table95, §8.23.3.6.2
 * Table216 source typology), read with that mode's own declared site altitude.
 */
function requireSharedHpSiteDeclarations(component: SharedHpComponent, path: string, mode: ModeContext): Meters {
  const altitude = mode.house.siteAltitude;
  requireComposition(typeof altitude === 'number', 'MISSING_DECLARATION', [`${mode.housePath}.siteAltitude`],
    'The site checks of the shared heat pump read the house\'s declared site altitude.');
  for (const { control, at } of lawsOf(component.hydraulic, `${path}.hydraulic`)) {
    requireTable96Applicability(control, control?.kind === 'OUTDOOR_MODULATED', at);
    if (control?.kind !== 'OUTDOOR_MODULATED') continue;
    requireHeatingOutdoorSettings(control, at);
    requireSiteBaseTemperatureOperand(control.baseOutdoorC, mode.group.location, altitude, `${at}.baseOutdoorC`, `${mode.housePath}.siteAltitude`);
  }
  // Admit site operands at their own paths before typology resolves the dependent hydraulic circuit.
  requireHeatingTypology(emittersOf(component.system.heatPump.heating), component.emitter, component.hydraulic, mode.group.location, altitude,
    mode.group.groupId, { product: `${path}.system.heatPump.heating`, emitter: `${path}.emitter`, hydraulic: `${path}.hydraulic` });
  return altitude;
}

/**
 * Both shared heat pumps use these machine checks (REQ-066/069/093/094/096).
 * Triple service requires a heating floor, a type 0 tank and no heating backup (REQ-074/094/093).
 */
function requireSharedHpMachine(component: SharedHpComponent, group: GroupContext, path: string, keys: readonly string[],
  reversible: boolean, /** Only for one of several sorts: how many homes have it, and the part of the floor. */ part = component.system?.unlikeHomes && { homes: component.system.tanks ?? 1, area: component.system.unlikeHomes.servedAreaRatio }): void {
  const stray = Object.keys(component).filter(key => !keys.includes(key));
  requireComposition(stray.length === 0, 'INVALID_DECLARATION', stray.map(key => `${path}.${key}`),
    'Undeclared shared heat-pump key; nothing installed is ignored.');
  requireComposition(component.system?.kind === 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE', 'INVALID_DECLARATION',
    [`${path}.system.kind`], 'Declare the one-group shared heat pump with its indirect ECS storage.');
  const emitterKind = hydronicMember(component.emitter)?.kind;
  requireComposition((emitterKind === 'SINGLE_HYDRONIC_UNDERFLOOR' || emitterKind === 'SINGLE_HYDRONIC_RADIATOR') &&
    component.distribution === SHARED_HP_DISTRIBUTION[emitterKind], 'INVALID_DECLARATION', [`${path}.emitter.kind`, `${path}.distribution`],
  'The heat pump emits through one floor (type-1 underfloor circuit) or one set of radiators (type-1 radiator circuit).');
  requireComposition(component.system.heatPump?.heating !== undefined && component.system.heatPump.heating !== null,
    'MISSING_DECLARATION', [`${path}.system.heatPump.heating`], 'Supply the actual installed heating product.');
  // Emission requires a declared type-1 group circuit (REQ-066 floor feeders, REQ-096 radiator network). Its §8.8 Tableau 97
  // operands (id_type, Lvc, Lhvc, Paux, Umoyen_vc/hvc) print no conventional value (« - », A 20240–20251). An absent circuit is
  // refused as absent, at its own path, before the group check reads its group identity.
  requireComposition(component.hydraulic !== undefined && component.hydraulic !== null, 'MISSING_DECLARATION', [`${path}.hydraulic`],
    'Declare the heat pump\'s type-1 group circuit (the floor feeders or the whole radiator network) and its temperature law; ' +
    'Tableau 97 prints no conventional circuit.');
  const pair = component.emitter.kind === 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER' ? component.emitter : undefined;
  requireComposition(pair === undefined || pair.groupId === group.groupId, 'INVALID_DECLARATION', [`${path}.emitter.groupId`],
    'The radiators and the electric emitter beside them serve the evaluated group (AMB-089).');
  requireComposition(pair === undefined || pair.electric?.generator?.generationId !== component.system.heatPump.generationId, 'INVALID_DECLARATION',
    [`${path}.emitter.electric.generator.generationId`], 'The electric emitter has a generation of its own, apart from the heat pump\'s (AMB-089).');
  requireComposition(component.system.heatPump.groupId === group.groupId && component.hydraulic?.groupId === group.groupId,
    'INVALID_DECLARATION', [`${path}.system.heatPump.groupId`, `${path}.hydraulic.groupId`],
    'The heat pump and its group circuit serve the evaluated group.');
  requireSharedHydronicGroupDeclaration(component.emitter, component.hydraulic, { heating: emittersOf(component.system.heatPump.heating) },
    { emitter: `${path}.emitter`, hydraulic: `${path}.hydraulic`, heatPump: `${path}.system.heatPump` });
  // REQ-096 scope: radiators serve the double-service house; the REQ-074 link stays with the floor that also cools.
  requireComposition(!reversible || emitterKind === 'SINGLE_HYDRONIC_UNDERFLOOR', 'UNSUPPORTED_COMPOSITION',
    [`${path}.emitter.kind`, `${path}.cooling`],
    'REQ-096 admits radiators on the double-service heat pump only; the reversible REQ-074 link stays with the floor that also cools.');
  const storage = component.system.storage;
  requireComposition(((storage?.kind === 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK' && storage.productionType === 0 && storage.backup === 'NONE') ||
    ((storage?.kind === 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE' || storage?.kind === 'INDIRECT_SHARED_HP_ECS_TANK_WITH_BOILER_BACKUP') && storage.productionType === 1 &&
      typeof storage.backup === 'object') ||
    (storage?.kind === 'INDIRECT_SHARED_HP_ECS_TANK_WITH_SECOND_TANK' && storage.productionType === 2 && typeof storage.backup === 'object')) && storage.storageService === 'ECS_ONLY' &&
    storage.connection === 'LOWER_INDIRECT_CHARGE_EXCHANGER', 'UNSUPPORTED_COMPOSITION', [`${path}.system.storage`],
  'Only explicit type0/type1/type2 ECS-only lower-exchanger tanks are admitted (REQ-094).');
  requireComposition(!reversible || storage.productionType === 0, 'UNSUPPORTED_COMPOSITION', [`${path}.system.storage.productionType`],
    'REQ-094 integrated tank backup is admitted on the double-service route only.');
  // REQ-093 scope: no heating backup on the triple service.
  requireComposition(!reversible || component.system.heatingBackup === undefined, 'UNSUPPORTED_COMPOSITION',
    [`${path}.system.heatingBackup`], 'The Joule heating backup (REQ-093) is admitted on the heating-only double-service ' +
    'shared route only; the reversible triple-service route (REQ-074) does not carry it in this slice.');
  requireGroundPump(component.system.heatPump, `${path}.system.heatPump`, reversible, component.hydraulic);
  requireExtractAirPump(component.system.heatPump, `${path}.system.heatPump`, { reversible, homeAreaM2: part === undefined ? group.groupArea / (group.dwellings ?? 1) : group.groupArea * part.area / part.homes,
    hasBackup: storage.productionType !== 0 || component.system.heatingBackup !== undefined || component.system.boilerBackup !== undefined });
  requireHomesOnHeatPump(component, path, reversible, part !== undefined || component.system.unlikeHomes !== undefined);
  requireIntegratedTankDeclaration(storage, `${path}.system.storage`);
  requireSharedHeatingBackupDeclaration(component.system, `${path}.system`);
  requireComposition(!reversible || component.system.bufferTank === undefined, 'UNSUPPORTED_COMPOSITION', [`${path}.system.bufferTank`], 'A buffer tank for heating is not calculated with a machine that also cools the floor.');
  requireComposition(!reversible || lawsOf(component.hydraulic, path).length === 1, 'UNSUPPORTED_COMPOSITION', [`${path}.hydraulic.radiators`], NOT_COOLED_BESIDE_RADIATORS);
  requireBufferTank(component, path);
  const behind = boilerBehindHeatPumpIssue(component.system);
  requireComposition(behind === undefined, 'INVALID_DECLARATION', [`${path}.system.${behind?.at}`], behind?.message ?? '');
  refuseMisplacedHeatingTypology(component.system.heatPump.ecs, `${path}.system.heatPump.ecs`);
  requireComposition(Number.isFinite(component.unheatedBufferFactor) && component.unheatedBufferFactor >= 0 &&
    component.unheatedBufferFactor <= 1, 'INVALID_DECLARATION', [`${path}.unheatedBufferFactor`],
  'The group circuit\'s unheated-buffer factor b lies in [0, 1].');
}
/** One of the other sorts as a heat pump of its own. */
const asComponent = (component: SharedAirWaterHeatPumpComponent, { system, emitter, hydraulic, generationControl, unheatedBufferFactor }: OtherHeatPumps): SharedAirWaterHeatPumpComponent =>
  ({ id: component.id, kind: component.kind, distribution: component.distribution, start: component.start, system, emitter, hydraulic, generationControl, unheatedBufferFactor });
const OTHER_PUMP_KEYS = ['servedAreaRatio', 'servesOutlets', 'system', 'emitter', 'hydraulic', 'generationControl', 'unheatedBufferFactor'];
const othersOf = (component: SharedAirWaterHeatPumpComponent, path: string) => (component.system.unlikeHomes?.heatPumps ?? []).map((other, i) => ({ other, own: asComponent(component, other), at: `${path}.system.unlikeHomes.heatPumps[${i}]` }));
/** AMB-431: the division of the group, and every other sort with the checks of the first. */
function requireUnlikePumps(component: SharedAirWaterHeatPumpComponent, group: GroupContext, path: string): void {
  const issue = unlikePumpsIssue(component.system, component.emitter);
  requireComposition(issue === undefined, 'INVALID_DECLARATION', [`${path}.system.unlikeHomes${issue?.at ?? ''}`], issue?.message ?? '');
  for (const { other, own, at } of othersOf(component, path)) {
    const stray = Object.keys(other).filter(key => !OTHER_PUMP_KEYS.includes(key));
    requireComposition(stray.length === 0, 'INVALID_DECLARATION', stray.map(key => `${at}.${key}`), 'Unknown field for a heat pump of other homes.');
    requireSharedHpMachine(own, group, at, SHARED_HP_KEYS, false, { homes: other.system.tanks ?? 1, area: other.servedAreaRatio });
  }
}
const SHARED_HP_SYSTEM_KEYS = ['kind', 'homes', 'servesOtherUses', 'tanks', 'emitter', 'secondary', 'storage', 'heatPump', 'heatingBackup', 'boilerBackup', 'bufferTank', 'unlikeHomes'];
/** AMB-632: what the buffer tank stands beside. Its figures are checked against the resolved circuit when the year is prepared. */
function requireBufferTank({ system, hydraulic }: SharedHpComponent, path: string): void {
  const issue = bufferTankIssue(system) ?? (hydraulic.intergroup.kind === 'SHARED_PIPES' ? { at: 'bufferTank', message: 'A buffer tank for heating is calculated for the heat pump of one house.' } : undefined);
  requireComposition(issue === undefined || system.bufferTank === undefined, 'INVALID_DECLARATION', [`${path}.system.${issue?.at}`], issue?.message ?? '');
}
/** AMB-226 and AMB-195: the homes, the equal tanks and the loop behind them. */
function requireHomesOnHeatPump({ system }: SharedHpComponent, path: string, reversible: boolean, oneEach: boolean): void {
  const stray = Object.keys(system).filter(key => !SHARED_HP_SYSTEM_KEYS.includes(key));
  requireComposition(stray.length === 0, 'INVALID_DECLARATION', stray.map(key => `${path}.system.${key}`), 'Unknown field for a shared heat pump.');
  const issue = homesOnHeatPumpIssue(system, reversible, oneEach), { primaryNetwork, distributionTemperature, outsidePipe } = system.secondary ?? {}, outside = pipeOutsideIssue(outsidePipe);
  requireComposition(outside === undefined, 'INVALID_DECLARATION', [`${path}.system.secondary.outsidePipe${outside?.at ?? ''}`], outside?.message ?? '');
  requireComposition(issue === undefined, 'INVALID_DECLARATION', [`${path}.system.${issue?.at}`], issue?.message ?? '');
  const loop = hotWaterLoopIssue(primaryNetwork, distributionTemperature);
  requireComposition(loop === undefined, 'INVALID_DECLARATION', [`${path}.system.secondary.primaryNetwork${loop?.at ?? ''}`], loop?.message ?? '');
}
function requireSharedHpDhStart(component: SharedHpComponent, path: string): void {
  // The Th-D engine validates the predecessor content against the installation it owns.
  requireComposition(component.start?.dh !== undefined, 'MISSING_DECLARATION', [`${path}.start.dh`],
    'A house that declares Th-D needs the heat pump\'s own Th-D heating predecessor.');
}
/** REQ-072: the heat pump's floor binds the ground floor it is integrated in; radiators leave the slab ordinary (REQ-079/096). */
function sharedHpHeatingFloor(emitter: SharedHpComponent['emitter'], path: string): HeatingFloorEmission {
  return { path: `${path}.emitter`, ...(emitter?.kind === 'SINGLE_HYDRONIC_UNDERFLOOR' ? { integrated: emitter } : {}),
    ordinarySlab: () => hydronicMember(emitter)?.kind === 'SINGLE_HYDRONIC_RADIATOR' };
}

/**
 * REQ-069/070 (+ REQ-093/094/096): the double-service shared air/water heat pump. One machine named by
 * both services owns the connected Th-C machine state. Report errors at its component paths.
 */
const sharedAirWaterHeatPump = defineComponent<SharedAirWaterHeatPumpComponent>()({
  services: ['HEATING', 'DOMESTIC_HOT_WATER'],
  label: { heating: 'HEAT_PUMP_DOUBLE_SERVICE', domesticHotWater: 'HEAT_PUMP_DOUBLE_SERVICE' },
  fuelPosts: {},
  fuelPostsOf: component => component.system?.boilerBackup === undefined ? {} : { NATURAL_GAS: ['heating', 'ecs'] },
  /** ✅ §8.7.3.3.2: the floor or radiators sit on a real type-1 group network with its circulator (REQ-066/096). */
  hydraulicDistribution: true,
  coolsGroup: false,
  thcState: 'CONNECTED_MACHINE',
  placesDh: true,
  echo: { dh: 'installedSharedSystem', dhEngineKey: 'installedEquipment', thc: 'executedSharedSystem', cep: 'pairedSharedSystem',
    cepBasis: 'CONDITIONAL_SINGLE_ELECTRIC_MI_CEP' },
  heatingFloor: (component, path) => sharedHpHeatingFloor(component.emitter, path),
  startKeys: { start: ['thc', 'dh'], thc: ['connected', 'undersizedHours'] },
  owners: component => [component.system.heatPump,
    ...(component.system.heatingBackup === undefined ? [] : [component.system.heatingBackup]),
    ...(component.emitter.kind === 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER' ? [component.emitter.electric.generator] : []),
    ...(component.system.storage.productionType !== 0
      ? [{ generatorId: component.system.storage.backup.generatorId, generationId: component.system.storage.generationId }] : []),
    ...(component.system.unlikeHomes?.heatPumps ?? []).flatMap(({ system: { heatPump, heatingBackup, storage } }) => [heatPump, ...(heatingBackup === undefined ? [] : [heatingBackup]),
      ...(storage.productionType !== 0 ? [{ generatorId: storage.backup.generatorId, generationId: storage.generationId }] : [])])],
  validate(component, group, path) {
    // REQ-074's reversible triple-service machine (with its cooling link) is its own kind, never read here.
    requireComposition(!Object.hasOwn(component, 'cooling'), 'UNSUPPORTED_COMPOSITION', [`${path}.cooling`],
      'This component is the double-service heat pump (heating and hot water); the reversible triple service is REVERSIBLE_SHARED_AIR_WATER_HEAT_PUMP.');
    requireSharedHpMachine(component, group, path, SHARED_HP_KEYS, false);
    requireUnlikePumps(component, group, path);
  },
  validateDh(component, path, mode) {
    requireSharedHpDhStart(component, path);
    requireSharedHpSiteDeclarations(component, path, mode);
    for (const { own, at } of othersOf(component, path)) requireSharedHpSiteDeclarations(own, at, mode);
  },
  validateThc(component, path, mode) {
    const start = requireThcStart(component.start?.thc, path);
    // The Th-C engine validates the connected checkpoint against the machine it owns.
    requireComposition(start.connected !== null && typeof start.connected === 'object', 'MISSING_DECLARATION',
      [`${path}.start.thc.connected`], 'Declare the connected machine\'s Th-C start (heating, tank and secondary network).');
    for (const service of ['heating', 'ecs'] as const) {
      const hours = start.undersizedHours?.[service];
      requireComposition(Number.isInteger(hours) && hours >= 0, 'INVALID_DECLARATION', [`${path}.start.thc.undersizedHours.${service}`],
        'Each service\'s undersizing counter is a nonnegative integer.');
    }
    const altitude = requireSharedHpSiteDeclarations(component, path, mode);
    // REQ-096: one site has one base temperature, so an outdoor-reset law's θext_base is the programming's (§3.1.3, A 19438, 19785).
    const laws = lawsOf(component.hydraulic, `${path}.hydraulic`);
    if (!laws.some(({ control }) => control?.kind === 'OUTDOOR_MODULATED')) return;
    const programming = mode.house.heatingProgramming, programmingPath = `${mode.housePath}.heatingProgramming`;
    requireComposition(programming !== null && typeof programming === 'object', 'MISSING_DECLARATION', [programmingPath],
      'The outdoor-reset law is checked against the declared heating programming\'s base temperature.');
    requireTable96Applicability(programming, false, programmingPath);
    requireSiteBaseTemperatureOperand(programming.exteriorBaseTemperature, mode.group.location, altitude,
      `${programmingPath}.exteriorBaseTemperature`, `${mode.housePath}.siteAltitude`);
    const resolved = lawsOf(resolveSiteHeatingCircuit(component.hydraulic, mode.group.location, altitude).circuit, `${path}.hydraulic`);
    const base = resolveThCHeatingProgramming(programming, mode.group.location, altitude).programming.exteriorBaseTemperature;
    const other = resolved.find(({ control }) => control.kind === 'OUTDOOR_MODULATED' && control.baseOutdoorC !== base);
    requireComposition(other === undefined, 'INVALID_DECLARATION',
      [`${other?.at}.baseOutdoorC`, `${programmingPath}.exteriorBaseTemperature`],
      'The outdoor-reset law\'s θ_ext_base is the site exterior base temperature (department table and altitude, §3.1.3); it must equal the one declared for the heating programming.');
  },
  // One machine named by both services: each service places the same declarations.
  placeDh: (component, _service, peers) => {
    requireExtractionForHeatPump(component, peers);
    return { emitter: component.emitter, sharedHp: component.system, hydraulic: component.hydraulic,
      generationControl: component.generationControl, unheatedBufferFactor: component.unheatedBufferFactor,
      initialHeatingCheckpoint: component.start.dh };
  },
  placeThc: (component, _service, peers) => {
    requireComponentPair(peers, SHARED_HP_PAIR);
    requireExtractionForHeatPump(component, peers);
    const start = requireThcStart(component.start.thc, 'component');
    return {
      fields: { emitter: component.emitter, heatingDistribution: component.distribution,
        hydraulic: component.hydraulic, generationControl: component.generationControl, unheatedBufferFactor: component.unheatedBufferFactor,
        sharedSystem: component.system },
      state: { connected: start.connected, undersizedHours: start.undersizedHours },
    };
  },
});

/**
 * REQ-074 (+ REQ-050/090): the reversible triple-service shared air/water heat pump, named by HEATING,
 * DOMESTIC_HOT_WATER and COOLING. Th-D runs the same shared machine with its cooling installed and then
 * disabled (Annexe III §13.5.3.1: Is_climatisé set to 0, AC disabled); its cooling link is placed as the
 * house's actual installed cooling, so the group is cooled (§13.3.1 Groupe_is_climatisé) exactly when
 * this kind serves COOLING. Th-C cannot run this configuration, so FINAL_ENERGY and Cep are unavailable.
 */
const reversibleSharedAirWaterHeatPump = defineComponent<ReversibleSharedAirWaterHeatPumpComponent>()({
  services: ['HEATING', 'DOMESTIC_HOT_WATER', 'COOLING'],
  label: { heating: 'HEAT_PUMP_TRIPLE_SERVICE', domesticHotWater: 'HEAT_PUMP_TRIPLE_SERVICE', cooling: 'REVERSIBLE_SHARED_AIR_WATER_HP_COOLING' },
  fuelPosts: {},
  /** ✅ §8.7.3.3.2: the floor sits on a real type-1 group network with its circulator (REQ-066). */
  hydraulicDistribution: true,
  coolsGroup: true,
  thcState: 'NONE',
  placesDh: true,
  // The shared Th-D engine's echo, as on the double-service machine; no Th-C or Cep echo is ever produced.
  echo: { dh: 'installedSharedSystem', dhEngineKey: 'installedEquipment', thc: 'executedSharedSystem', cep: 'pairedSharedSystem',
    cepBasis: 'CONDITIONAL_SINGLE_ELECTRIC_MI_CEP' },
  heatingFloor: (component, path) => sharedHpHeatingFloor(component.emitter, path),
  startKeys: { start: ['dh'], thc: [] },
  owners: component => [component.system.heatPump],
  validate(component, group, path) {
    requireSharedHpMachine(component, group, path, REVERSIBLE_SHARED_HP_KEYS, true);
    const start: object = component.start !== null && typeof component.start === 'object' ? component.start : {};
    const strayStart = Object.keys(start).filter(key => !REVERSIBLE_SHARED_HP_START_KEYS.includes(key));
    requireComposition(strayStart.length === 0, 'UNSUPPORTED_COMPOSITION', strayStart.map(key => `${path}.start.${key}`),
      'No Th-C engine runs the reversible triple service; it declares its Th-D start only.');
    requireReversibleSharedHpCoolingLink(component.cooling, component.system, group,
      { cooling: `${path}.cooling`, heatPump: `${path}.system.heatPump`, storage: `${path}.system.storage` });
  },
  validateDh(component, path, mode) {
    // Double flow only on double service is a `VENTILATION_ADMISSION` row.
    requireSharedHpDhStart(component, path);
    requireSharedHpSiteDeclarations(component, path, mode);
  },
  validateThc(_component, path) {
    throw new InstallationCompositionError('UNSUPPORTED_COMPOSITION', [path], 'No Th-C engine runs the reversible triple service.');
  },
  // One machine named by three services: each service places the same declarations, its cooling link included.
  placeDh: component => ({ emitter: component.emitter, sharedHp: component.system, hydraulic: component.hydraulic,
    generationControl: component.generationControl, unheatedBufferFactor: component.unheatedBufferFactor,
    initialHeatingCheckpoint: component.start.dh, installedCooling: component.cooling }),
  placeThc() {
    throw new InstallationCompositionError('UNSUPPORTED_COMPOSITION', ['installation.services'], 'No Th-C engine runs the reversible triple service.');
  },
});

const AIR_TO_AIR_KEYS = ['id', 'kind', 'generator', 'emitter', 'distribution', 'start'];
const REVERSIBLE_AIR_TO_AIR_KEYS = [...AIR_TO_AIR_KEYS, 'cooling', 'coolingLink'];
type AirToAirComponent = AirToAirHeatPumpComponent | ReversibleAirToAirHeatPumpComponent;

/**
 * For both air/air systems check the machine, group, indoor units and fictitious network (REQ-083/084/088/090).
 */
function requireAirToAirInstallation(component: AirToAirComponent, group: GroupContext, path: string, keys: readonly string[],
  requireMachine: (value: unknown, path: string) => void): void {
  const stray = Object.keys(component).filter(key => !keys.includes(key));
  requireComposition(stray.length === 0, 'INVALID_DECLARATION', stray.map(key => `${path}.${key}`),
    'Undeclared air/air heat-pump key; nothing installed is ignored.');
  requireMachine(component.generator, `${path}.generator`);
  requireComposition(component.generator.groupId === group.groupId, 'INVALID_DECLARATION', [`${path}.generator.groupId`],
    'The air/air heat pump serves the evaluated group.');
  if (isAirUnitWithHeaters(component.emitter)) {
    requireAirUnitWithHeatersDeclaration(component.emitter, component.generator, `${path}.emitter`, group);
  } else requireAirEmitterDeclaration(component.emitter, `${path}.emitter`, group);
  requireComposition(component.distribution === 'FICTITIOUS_LOSSLESS_ID_TYPE_0', 'INVALID_DECLARATION', [`${path}.distribution`],
    '✅ §8.7.3.3.1: the non-ducted indoor units sit on the id_type 0 fictitious lossless network (REQ-084).');
}
/**
 * REQ-079 (Table 62 Nota): non-ducted indoor units of Table 82 class B2 or C blow air and
 * integrate nothing in the floor, so they leave the slab ordinary like a wall Joule emitter.
 */
function airToAirHeatingFloor(emitter: AirToAirComponent['emitter'], path: string): HeatingFloorEmission {
  return { path: `${path}.emitter`,
    ordinarySlab: () => isAirUnitWithHeaters(emitter)
      ? airUnitHeaters(emitter).flatMap(([, own]) => [own, ...own.otherHeaters ?? []]).every(heater => heater.convectionCategory !== 'FLOOR_OR_LOW_TEMPERATURE_RADIANT' && heater.spatialClass !== 'A')
      : emitter?.kind === 'SINGLE_NON_DUCTED_AIR' && (emitter.spatialClass === 'B2' || emitter.spatialClass === 'C') };
}
/** The machine and the electric heaters beside its units. */
const airUnitOwners = ({ generator, emitter }: AirToAirComponent) => [generator,
  ...(isAirUnitWithHeaters(emitter) ? airUnitHeaters(emitter).map(([, heater]) => heater.generator) : [])];
/** A REQ-089 kernel refusal of the reversible split's cooled group, at this component's paths. */
function cooledComponentRefusal(refused: ThCCooledGroupDeclarationError, path: string): ConsumerInputError {
  // Kernel prefix → component path; the first matching prefix wins, and a path outside them is kept.
  const prefixes: readonly (readonly [string, string])[] = [['initialCheckpoint.state.cooling', `${path}.start.thc.cooling`],
    ['generators.heating', `${path}.generator`], ['generators.cooling', `${path}.generator`],
    ['cooling', `${path}.cooling`], ['emitter', `${path}.emitter`]];
  const moved = (inputPath: string) => {
    const match = prefixes.find(([prefix]) => inputPath === prefix || inputPath.startsWith(`${prefix}.`) || inputPath.startsWith(`${prefix}[`));
    return match === undefined ? inputPath : `${match[1]}${inputPath.slice(match[0].length)}`;
  };
  return new ConsumerInputError({ code: refused.kind === 'UNSUPPORTED_SCOPE' ? 'UNSUPPORTED_RESIDENTIAL_SCOPE' : refused.kind,
    inputPaths: refused.inputPaths.map(moved), message: refused.message });
}

/**
 * REQ-083/084: the heating-only non-ducted air/air heat pump. Th-D heats through its indoor units and echoes the
 * machine (REQ-048); Th-C runs it in the heating slot on the fictitious network, no pump post (§8.8.3.1).
 */
const airToAirHeatPump = defineComponent<AirToAirHeatPumpComponent>()({
  services: ['HEATING'],
  label: { heating: 'HEAT_PUMP' },
  fuelPosts: {},
  /** ✅ §8.7.3.3.1 (A 19896–19903): fictitious network « sans pertes ni consommations d'auxiliaires » (REQ-084). */
  hydraulicDistribution: false,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: { dh: 'installedAirToAirHeatPump', thc: 'executedAirToAirHeatPump', cep: 'pairedAirToAirHeatPump',
    cepBasis: 'CONDITIONAL_SINGLE_ELECTRIC_MI_CEP' },
  heatingFloor: (component, path) => airToAirHeatingFloor(component.emitter, path),
  startKeys: { start: ['thc'], thc: SERVICE_START_KEYS },
  owners: airUnitOwners,
  validate(component, group, path) {
    // REQ-090's reversible split (with its cooling) is its own kind, never read here.
    requireAirToAirInstallation(component, group, path, AIR_TO_AIR_KEYS, requireAirToAirHeatPumpDeclaration);
    refuseMisplacedHeatingTypology(component.generator, `${path}.generator`);
  },
  validateDh: () => undefined,
  validateThc(component, path) {
    const start = requireThcStart(component.start?.thc, path);
    // REQ-090: an uncooled group carries no cooling state (Eq1015/Eq841/Eq847/Eq1062).
    const cooling = assessResidentialCooledCheckpoint({ cooling: (start as { cooling?: unknown }).cooling }, undefined);
    if (cooling !== undefined) throw cooledComponentRefusal(cooling, path);
    requireServiceStart(start, component.generator, path);
  },
  placeDh: component => ({ emitter: component.emitter, airToAirHeatPump: component.generator }),
  placeThc: component => ({
    generator: component.generator,
    start: requireThcStart(component.start.thc, 'component'),
    fields: { emitter: component.emitter, heatingDistribution: component.distribution },
    state: {},
  }),
});

/**
 * REQ-090 (+ REQ-088/089): the reversible non-ducted air/air split, one machine named by HEATING and COOLING; hot
 * water is a separate component. Binding it cools the group (§13.3.1), so the Cep conversion adds no forfait
 * (§13.3.3). Th-D runs the indoor units with the cooling disabled (§13.5.3.1) and keeps the link as provenance;
 * Th-C places the one machine in both slots, the cooled group, and the group's cooling predecessors this
 * generation owns (Eq1015 cooling carry per generation).
 */
const reversibleAirToAirHeatPump = defineComponent<ReversibleAirToAirHeatPumpComponent>()({
  services: ['HEATING', 'COOLING'],
  label: { heating: 'HEAT_PUMP', cooling: 'REVERSIBLE_AIR_TO_AIR_HP_COOLING' },
  fuelPosts: {},
  /** ✅ §8.7.3.3.1 (A 19896–19903): the fictitious id_type 0 network serves heating and cooling (REQ-084/089). */
  hydraulicDistribution: false,
  coolsGroup: true,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: { dh: 'installedAirToAirHeatPump', thc: 'executedCooledGroup', cep: 'pairedReversibleAirToAirHeatPump',
    cepBasis: 'CONDITIONAL_SINGLE_ELECTRIC_MI_CEP' },
  heatingFloor: (component, path) => airToAirHeatingFloor(component.emitter, path),
  startKeys: { start: ['thc'], thc: [...SERVICE_START_KEYS, 'cooling'] },
  owners: airUnitOwners,
  validate(component, group, path) {
    requireAirToAirInstallation(component, group, path, REVERSIBLE_AIR_TO_AIR_KEYS, requireReversibleAirToAirDeclaration);
    refuseMisplacedHeatingTypology(component.generator, `${path}.generator`);
  },
  validateDh: (component, path, mode) => requireReversibleDhCoolingLink(component.coolingLink, component.generator, mode.group,
    { link: `${path}.coolingLink`, machine: `${path}.generator` }),
  validateThc(component, path, mode) {
    const start = requireThcStart(component.start?.thc, path);
    requireServiceStart(start, component.generator, path);
    // The REQ-089 stages of the annual entry, run before any simulation at this component's paths. The zone's cooled
    // flag is the front's check (`requireComposedHouseGroup`); this stage reads only the group's id and area here.
    const refused = assessResidentialCooledThC({ cooling: component.cooling, emitter: component.emitter,
      generators: { heating: component.generator, cooling: component.generator },
      building: { zones: [{ isCooled: true, groups: [{ id: mode.group.groupId, area: mode.group.groupArea }] }] } } as unknown as
      Parameters<typeof assessResidentialCooledThC>[0]);
    if (refused !== undefined) throw cooledComponentRefusal(refused, path);
    const checkpoint = assessResidentialCooledCheckpoint({ endHour: mode.house.checkpointEndHour, cooling: start.cooling }, component.generator);
    if (checkpoint !== undefined) throw cooledComponentRefusal(checkpoint, path);
  },
  // The cooling link is placed with the heating service: one machine, one Th-D echo.
  placeDh: component => ({ emitter: component.emitter, airToAirHeatPump: component.generator, installedCooling: component.coolingLink }),
  placeThc: (component, service) => {
    const start = requireThcStart(component.start.thc, 'component');
    return service === 'COOLING'
      ? { generator: component.generator, fields: { cooling: component.cooling }, state: { cooling: start.cooling } }
      : { generator: component.generator, start: { carry: start.carry, undersizedHours: start.undersizedHours },
        fields: { emitter: component.emitter, heatingDistribution: component.distribution }, state: {} };
  },
});

const INDEPENDENT_COOLER_KEYS = ['id', 'kind', 'generator', 'cooling', 'coolingLink', 'start'];
/**
 * Heating systems that support independent cooling with separate electric hot water (REQ-089).
 * The heating-only air/water unit requires radiators here. Its floor configuration is uncooled (REQ-098).
 */
const INDEPENDENT_COOLER_HEATING: readonly ComponentKind[] = ['DIRECT_JOULE_HEATING', 'AIR_TO_AIR_HEAT_PUMP',
  'NATURAL_GAS_CONDENSING_RADIATOR_HEATING', 'HEATING_ONLY_AIR_WATER_HEAT_PUMP'];
/** The separate electric hot water those engines run beside the cooled group. */
const INDEPENDENT_COOLER_HOT_WATER: readonly ComponentKind[] = ['INSTANTANEOUS_JOULE_HOT_WATER', 'DIRECT_JOULE_TANK_HOT_WATER',
  'THERMODYNAMIC_WATER_HEATER'];
const coolsWithGround = (component: InstallationComponent): boolean => component.kind === 'SHARED_AIR_WATER_HEAT_PUMP' &&
  component.system.heatPump.kind === 'SHARED_GROUND_WATER' && component.system.heatPump.groundCooling !== undefined;

/**
 * Check the independent cooler against both heating and hot water before simulation.
 * Shared machines must own both services. REQ-106 also allows the gas combi boiler
 * and direct Joule heating with a standalone gas water heater.
 */
function requireIndependentCoolerPeers(peers: Peers): void {
  const heating = peers.HEATING;
  requireComposition(heating.kind !== 'DIRECT_JOULE_HEATING' || heating.generator.computers === undefined, 'UNSUPPORTED_COMPOSITION',
    ['installation.services.COOLING', 'installation.services.HEATING'],
    'The method allows radiators with computers only in a zone without cooling (Annexe III §16.14, p. 1663). Leave out one of the two.');
  requireComposition(!coolsWithGround(heating), 'UNSUPPORTED_COMPOSITION', ['installation.services.COOLING', 'installation.services.HEATING'],
    'The method cools with the ground alone in a house without air conditioning (Annexe III §8.31). Leave out one of the two.');
  // ✅ Annexe III §8.7.1: each single-function emitter keeps its own distribution.
  // requireSharedHpMachine checks the floor or radiator and its matching heating
  // circuit. The split has a distinct owner and a fictitious cooling network.
  const shared = heating.kind === 'SHARED_AIR_WATER_HEAT_PUMP' && peers.DOMESTIC_HOT_WATER === heating;
  // REQ-106: the slot engine's cooled group beside the combi boiler (one machine named by both services) and beside the
  // Joule heater with its standalone gas water heater.
  const combi = isSharedGenerator(heating) && peers.DOMESTIC_HOT_WATER === heating;
  const standaloneGas = heating.kind === 'DIRECT_JOULE_HEATING' && peers.DOMESTIC_HOT_WATER.kind === 'STANDALONE_GAS_WATER_HEATER';
  requireComposition(shared || combi || standaloneGas || (INDEPENDENT_COOLER_HEATING.includes(heating.kind) &&
    INDEPENDENT_COOLER_HOT_WATER.includes(peers.DOMESTIC_HOT_WATER.kind) &&
    (heating.kind !== 'HEATING_ONLY_AIR_WATER_HEAT_PUMP' || heating.installation?.emitter?.kind === 'SINGLE_HYDRONIC_RADIATOR')),
    'UNSUPPORTED_COMPOSITION', ['installation.services.COOLING', 'installation.services.HEATING', 'installation.services.DOMESTIC_HOT_WATER'],
    `The independent cooler composes beside ${INDEPENDENT_COOLER_HEATING.join(', ')} heating (the heating-only air/water machine on ` +
    `its radiators) with ${INDEPENDENT_COOLER_HOT_WATER.join(', ')} hot water, beside DIRECT_JOULE_HEATING with the ` +
    'STANDALONE_GAS_WATER_HEATER, or beside the NATURAL_GAS_CONDENSING_COMBI_BOILER or the double-service SHARED_AIR_WATER_HEAT_PUMP ' +
    'serving both services, only; the engines run no other cooled heating family.');
}

/**
 * REQ-088/089 (+ REQ-050, AMB-064): the independent mono-service non-ducted air/air split (Tableau 145), named by COOLING
 * alone; heating and hot water are separate components with distinct owners (the generic owner rule). Binding it cools the
 * group (§13.3.1), so the Cep conversion adds no forfait (§13.3.3). Th-D keeps its link and product as the actual
 * installed cooling and runs it disabled (§13.5.3.1); Th-C places its generator in the cooling slot, the cooled group and
 * the group's cooling predecessors (`state.cooling`) this generation owns.
 */
const independentAirToAirCooler = defineComponent<IndependentAirToAirCoolerComponent>()({
  services: ['COOLING'],
  label: { cooling: 'INDEPENDENT_COOLING_ONLY' },
  fuelPosts: {},
  /**
   * ✅ §8.7.1 (A 19759–19760): « pour l'ensemble des systèmes sur air tels que les pompes à chaleur à détente directe … un
   * composant distribution du groupe de type fictif est introduit », and a single-function (cooling-only) emitter is linked
   * to a distribution « partageant sa fonction ». §8.7.3.3.1 (A 19894–19904), the operative clause for this generator on
   * ambient air: « En l'absence de fluide caloporteur liant la génération aux systèmes d'émission … réseau de distribution
   * fictif, sans pertes ni consommations d'auxiliaires ». The split owns no pump post.
   */
  hydraulicDistribution: false,
  coolsGroup: true,
  thcState: 'COOLING_SLOT',
  placesDh: true,
  startKeys: { start: ['thc'], thc: ['cooling'] },
  owners: component => [component.generator],
  validate(component, group, path) {
    requireComponentKeys(component, INDEPENDENT_COOLER_KEYS, path);
    requireIndependentCoolerProduct(component.generator, group, `${path}.generator`);
  },
  // The component declares the generator once, separately from its Th-D link.
  validateDh(component, path, mode) {
    requireComposition(component.coolingLink !== null && typeof component.coolingLink === 'object', 'MISSING_DECLARATION',
      [`${path}.coolingLink`], 'A house that declares Th-D needs the cooler\'s actual Th-D cooling link.');
    requireComposition(component.coolingLink.kind === 'INDEPENDENT_COOLING_ONLY', 'INVALID_DECLARATION', [`${path}.coolingLink.kind`],
      'The independent cooler\'s actual cooling is linked as INDEPENDENT_COOLING_ONLY.');
    requireIndependentCoolerDeclaration(component.coolingLink, component.generator, mode.group,
      { link: `${path}.coolingLink`, generator: `${path}.generator`, mismatch: [`${path}.coolingLink`, `${path}.generator`] }, false);
  },
  validateThc(component, path, mode) {
    const start = requireThcStart(component.start?.thc, path);
    const cooling = requireThcCooledGroup(component.cooling, path);
    // The REQ-089 cooled-group stages of the annual entry, run before any simulation at this component's paths. The zone's
    // cooled flag is the front's check (`requireComposedHouseGroup`); the product and owners were checked at the graph stage.
    const block = assessThCCooledGroupBlock(cooling);
    if (block !== undefined) throw cooledComponentRefusal(block, path);
    // REQ-084: the full-share cooling units cover the group area.
    const area = nonDuctedAirServedAreaSumIssue(cooling.emitter.servedAreasM2, mode.group.groupArea);
    if (area !== undefined) {
      throw new ConsumerInputError({ code: area.kind, inputPaths: [`${path}.cooling.emitter.servedAreasM2`], message: area.message });
    }
    const checkpoint = assessResidentialCooledCheckpoint({ endHour: mode.house.checkpointEndHour, cooling: start.cooling }, component.generator);
    if (checkpoint !== undefined) throw cooledComponentRefusal(checkpoint, path);
  },
  // Th-D echoes the product inside its link (REQ-089); it never operates it.
  placeDh: (component, _service, peers) => {
    requireIndependentCoolerPeers(peers);
    return { installedCooling: { ...component.coolingLink, generator: component.generator } };
  },
  placeThc: (component, _service, peers) => {
    requireIndependentCoolerPeers(peers);
    const start = requireThcStart(component.start.thc, 'component');
    return { generator: component.generator, fields: { cooling: requireThcCooledGroup(component.cooling, 'component') },
      state: { cooling: start.cooling } };
  },
});

const HEATING_ONLY_KEYS = ['id', 'kind', 'installation', 'heatingBackup', 'distribution', 'start'];
const HEATING_ONLY_DISTRIBUTION = { SINGLE_HYDRONIC_UNDERFLOOR: 'REAL_UNDERFLOOR_HYDRAULIC_TYPE_1',
  SINGLE_HYDRONIC_RADIATOR: 'REAL_RADIATOR_HYDRAULIC_TYPE_1' } as const;

/**
 * REQ-098/096 (+ REQ-093): the heating-only outdoor-air/water heat pump. A mono-service machine (HEATING alone, its full hour
 * whatever the separate hot water does, REQ-098) on its own real type-1 group network: the integrated floor or matched
 * radiators. Hot water is a separate stored component, paired by `heatingOnlyAirWaterTopology`. The heating and backup owners
 * stay distinct from the hot water's (and its CET backup's) through the generic owner rule. Th-D executes the emission and
 * network and echoes the machine without running it (REQ-098, AMB-061); Th-C runs the machine in the heating slot. A distinct
 * kind from the shared air/water heat pump: it serves one service, owns no tank, and runs on the slot engine.
 */
const heatingOnlyAirWaterHeatPump = defineComponent<HeatingOnlyAirWaterHeatPumpComponent>()({
  services: ['HEATING'],
  label: { heating: 'AIR_WATER_HEATING' },
  fuelPosts: {},
  /** ✅ §8.7.3.3.2: the floor or radiators sit on a real type-1 group network with its circulator (REQ-066/096/098). */
  hydraulicDistribution: true,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: { dh: 'installedHeatingOnlyAirWater', thc: 'executedHeatingOnlyAirWater', cep: 'pairedHeatingOnlyAirWater',
    cepBasis: 'CONDITIONAL_SINGLE_ELECTRIC_MI_CEP' },
  /**
   * REQ-072/098: the floor binds the ground floor it is integrated in. REQ-079/096: wall-hung
   * full-share radiators without back loss of this group's heating-only machine leave the slab ordinary.
   */
  heatingFloor: (component, path) => {
    const emitter = component.installation?.emitter, generator = component.installation?.generator;
    return { path: `${path}.installation.emitter`, ...(emitter?.kind === 'SINGLE_HYDRONIC_UNDERFLOOR' ? { integrated: emitter } : {}),
      ordinarySlab: groupId => wallHungRadiator(emitter) && generator?.groupId === groupId &&
        generator.kind === 'AIR_OUTDOOR_WATER_HEATING' && generator.service === 'HEATING' };
  },
  startKeys: { start: ['thc', 'dh'], thc: [...SERVICE_START_KEYS, 'heatingHydraulic'] },
  owners: component => [component.installation.generator, ...(component.heatingBackup === undefined ? [] : [component.heatingBackup]),
    ...(component.installation.electricEmitter === undefined ? [] : [component.installation.electricEmitter.generator])],
  validate(component, group, path) {
    requireComponentKeys(component, HEATING_ONLY_KEYS, path);
    const installation: unknown = component.installation;
    requireComposition(installation !== null && typeof installation === 'object' && !Array.isArray(installation), 'MISSING_DECLARATION',
      [`${path}.installation`], 'Declare the installed heating-only machine, its emitter, circuit and generation control.');
    const emitterKind = component.installation.emitter?.kind;
    requireComposition((emitterKind === 'SINGLE_HYDRONIC_UNDERFLOOR' || emitterKind === 'SINGLE_HYDRONIC_RADIATOR') &&
      component.distribution === HEATING_ONLY_DISTRIBUTION[emitterKind], 'INVALID_DECLARATION',
    [`${path}.installation.emitter.kind`, `${path}.distribution`],
    'The heating-only machine emits through its integrated floor (type-1 underfloor circuit) or its radiators (type-1 radiator circuit).');
    const generator = component.installation.generator;
    requireComposition(generator?.groupId === group.groupId && typeof generator.generatorId === 'string' && generator.generatorId.trim().length > 0 &&
      typeof generator.generationId === 'string' && generator.generationId.trim().length > 0, 'INVALID_DECLARATION', [`${path}.installation.generator`],
    'The heating-only machine names its own generator and generation in the evaluated group.');
    requireHeatingOnlyBackupAdmission(component.heatingBackup, generator, emitterKind === 'SINGLE_HYDRONIC_RADIATOR', `${path}.heatingBackup`);
  },
  // The site-dependent installation checks run per mode with that mode's declared site altitude.
  validateDh(component, path, mode) {
    // The Th-D engine validates the predecessor content against the installation it owns.
    requireComposition(component.start?.dh !== undefined, 'MISSING_DECLARATION', [`${path}.start.dh`],
      'A house that declares Th-D needs the heating-only machine\'s own Th-D hydraulic predecessor.');
    requireHeatingOnlyAirWaterInstallation(component.installation, mode.group.location, mode.house.siteAltitude, mode.group.groupId,
      `${path}.installation`);
  },
  validateThc(component, path, mode) {
    const start = requireThcStart(component.start?.thc, path);
    requireServiceStart(start, component.installation.generator, path);
    // The Th-C engine validates the hydraulic stock against the circuit it owns.
    requireComposition(start.heatingHydraulic !== null && typeof start.heatingHydraulic === 'object', 'MISSING_DECLARATION',
      [`${path}.start.thc.heatingHydraulic`], 'Declare the heating-only network\'s own Th-C hydraulic predecessor.');
    requireHeatingOnlyAirWaterInstallation(component.installation, mode.group.location, mode.house.siteAltitude, mode.group.groupId,
      `${path}.installation`);
  },
  placeDh: (component, _service, peers) => { requireComponentPair(peers, ...HEATING_ONLY_PAIRS); return { emitter: component.installation.emitter,
    heatingInstallation: component.installation, initialHeatingCheckpoint: component.start.dh,
    ...(component.heatingBackup === undefined ? {} : { heatingBackup: component.heatingBackup }) }; },
  placeThc: (component, _service, peers) => {
    requireComponentPair(peers, ...HEATING_ONLY_PAIRS);
    const start = requireThcStart(component.start.thc, 'component');
    return { generator: component.installation.generator, start: { carry: start.carry, undersizedHours: start.undersizedHours },
      fields: { emitter: component.installation.emitter,
        heatingInstallation: component.installation, heatingDistribution: component.distribution,
        ...(component.heatingBackup === undefined ? {} : { heatingBackup: component.heatingBackup }) },
      state: { heatingHydraulic: start.heatingHydraulic } };
  },
});

/**
 * AMB-351: the same machine and floor, which also cools in summer (§§8.7 to 8.10, 8.17 and 8.23). What it says about heating is checked and placed as that
 * of a heat pump that only heats. Its cooling runs in Th-C, and Th-D keeps it as installed and disabled (§13.5.3.1).
 */
const HEATING_ONLY_AS = (component: ReversibleAirWaterHeatPumpComponent) => component as unknown as HeatingOnlyAirWaterHeatPumpComponent;
const reversibleAirWaterHeatPump = defineComponent<ReversibleAirWaterHeatPumpComponent>()({
  services: ['HEATING', 'COOLING'],
  label: { heating: 'AIR_WATER_HEATING', cooling: 'REVERSIBLE_AIR_WATER_HP_COOLING' },
  fuelPosts: {},
  hydraulicDistribution: true,
  coolsGroup: true,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: heatingOnlyAirWaterHeatPump.echo!,
  heatingFloor: (component, path) => heatingOnlyAirWaterHeatPump.heatingFloor!(HEATING_ONLY_AS(component), path),
  startKeys: { start: ['thc', 'dh'], thc: [...SERVICE_START_KEYS, 'heatingHydraulic', 'cooling'] },
  owners: component => heatingOnlyAirWaterHeatPump.owners(HEATING_ONLY_AS(component)),
  validate(component, group, path) {
    requireComponentKeys(component, ['id', 'kind', 'installation', 'distribution', 'coolingLink', 'start'], path);
    const { coolingLink, ...rest } = component;
    heatingOnlyAirWaterHeatPump.validate(HEATING_ONLY_AS(rest as ReversibleAirWaterHeatPumpComponent), group, path);
    const { emitter, cooling, generator } = component.installation;
    requireComposition(emitter.kind === 'SINGLE_HYDRONIC_UNDERFLOOR', 'UNSUPPORTED_COMPOSITION', [`${path}.installation.emitter.kind`], 'Cooling with water is calculated through a floor only.');
    requireComposition(cooling !== undefined, 'MISSING_DECLARATION', [`${path}.installation.cooling`], 'Describe how the machine cools, or declare one that only heats.');
    requireComposition(coolingLink?.kind === 'REVERSIBLE_AIR_WATER_HP_COOLING' && coolingLink.groupId === group.groupId && coolingLink.generatorId === generator.generatorId &&
      coolingLink.generationId === generator.generationId, 'INVALID_DECLARATION', [`${path}.coolingLink`], 'The cooling names the group, generator and generation of its own machine.');
    try { requireCoolingWithWater(cooling); }
    catch (error) { throw new InstallationCompositionError('INVALID_DECLARATION', [`${path}.installation.cooling`], error instanceof Error ? error.message : String(error)); }
  },
  validateDh: (component, path, mode) => heatingOnlyAirWaterHeatPump.validateDh!(HEATING_ONLY_AS(component), path, mode),
  validateThc(component, path, mode) {
    heatingOnlyAirWaterHeatPump.validateThc!(HEATING_ONLY_AS(component), path, mode);
    const refused = assessResidentialCooledCheckpoint({ endHour: mode.house.checkpointEndHour, cooling: component.start.thc?.cooling }, component.installation.generator);
    if (refused !== undefined) throw cooledComponentRefusal(refused, path);
  },
  placeDh: (component, service, peers) => ({ ...heatingOnlyAirWaterHeatPump.placeDh!(HEATING_ONLY_AS(component), service, peers), installedCooling: component.coolingLink }),
  placeThc: (component, service, peers) => {
    if (service === 'COOLING') return { fields: {}, state: { cooling: requireThcStart(component.start.thc, 'component').cooling } };
    return heatingOnlyAirWaterHeatPump.placeThc(HEATING_ONLY_AS(component), service, peers);
  },
});

const PELLET_KEYS = ['id', 'kind', 'installation', 'distribution', 'start'];
/**
 * REQ-100: the pellet stove with its complementary electric emitters, one heating installation whose owners are the stove's
 * wood generation and the B, bathroom and (when distinct) O Joule generations, each with its own carry and counter after one
 * equivalent group emission. A distinct kind rather than an option of a Joule or stove kind: it books two carriers (wood on
 * the heating post, electricity for the Joule complements and the stove's auxiliary), owns several finite owners and a
 * three-owner start per mode, and its own echo and Cep pairing. REQ-100 requires separate electric
 * hot water with distinct owners (instantaneous Joule, Joule tank or thermodynamic water heater).
 */
const pelletStoveWithElectricComplement = defineComponent<PelletStoveWithElectricComplementComponent>()({
  services: ['HEATING'],
  label: { heating: 'PELLET_COMPLEMENTARY_ELECTRIC' },
  /** ✅ Annexe III §13.2.3 / Table142: the stove's fuel is booked as wood on the heating post (REQ-100). */
  fuelPosts: { WOOD: ['heating'] },
  /**
   * ✅ §8.7.1 (A 19759): « les poêles à bois … un composant distribution du groupe de type fictif est introduit »;
   * §8.7.3.3.1 (A 19894–19902): « réseau de distribution fictif, sans pertes ni consommations d'auxiliaires. Cela concerne :
   * L'ensemble des dispositifs de chauffage à effet joule, […] Les poêles et inserts »; §8.8.3.1 Eq873 (A 20314):
   * W_aux(h) = 0. The stove and every complementary Joule emitter are listed there, so the installation owns no pump post.
   * Scope: a type-401 stove (§8.22.3.1), non-accumulation pellet per REQ-100. A wood boiler feeding water (§8.19) has a
   * real network and would be its own kind with a hydraulic distribution.
   */
  hydraulicDistribution: false,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: { dh: 'installedPelletHeating', thc: 'executedPelletHeating', cep: 'pairedPelletHeating',
    cepBasis: 'CONDITIONAL_WOOD_ELECTRIC_MI_CEP' },
  /**
   * REQ-079/100: the equivalent stove/B/bath(/O) emission of this group's owners integrates no heating
   * into an ordinary slab when no complementary Joule owner is a heated floor and the bathroom emitter is wall radiant.
   */
  heatingFloor: (component, path) => ({ path: `${path}.installation.emitter`,
    ordinarySlab: groupId => {
      const emitter = component.installation?.emitter, generators = component.installation?.generators;
      return emitter?.kind === 'PELLET_STOVE_B_ELECTRIC_BATH_ELECTRIC' && emitter.groupId === groupId &&
        emitter.stove?.type === 'NON_ACCUMULATION_PELLET' && nonFloorJouleOwner(emitter.electricB) &&
        nonFloorJouleOwner(emitter.electricBath) && emitter.electricBath.convectionCategory === 'WALL_RADIANT' &&
        (emitter.outsideElectric?.kind !== 'DISTINCT' || nonFloorJouleOwner(emitter.outsideElectric.emitter)) && generators !== undefined &&
        [generators.stove, generators.electricB, generators.electricBath, ...(generators.electricO === undefined ? [] : [generators.electricO])]
          .every(owner => owner?.groupId === groupId);
    } }),
  startKeys: { start: ['thc', 'dh'], thc: [...SERVICE_START_KEYS, 'pelletHeating'] },
  owners: component => {
    const generators = component.installation.generators;
    return [generators.stove, generators.electricB, generators.electricBath, ...(generators.electricO === undefined ? [] : [generators.electricO])];
  },
  validate(component, group, path) {
    requireComponentKeys(component, PELLET_KEYS, path);
    const installation: unknown = component.installation;
    requireComposition(installation !== null && typeof installation === 'object' && !Array.isArray(installation), 'MISSING_DECLARATION',
      [`${path}.installation`], 'Declare the complete pellet installation: rooms, equivalent emission and every finite heating owner.');
    // Check rooms, shares, owners and product against the evaluated group.
    try { preparePelletComplementaryHeating(component.installation, group.groupId, group.groupArea); }
    catch (error) { throw invalidDeclaration(`${path}.installation`, error); }
    requireComposition(component.distribution === 'FICTITIOUS_LOSSLESS_ID_TYPE_0', 'INVALID_DECLARATION', [`${path}.distribution`],
      '✅ §8.7.3.3.1 / §8.8.3.1: stoves and Joule devices use the id_type 0 fictitious lossless network.');
  },
  validateDh(component, path) {
    // The Th-D engine validates the three-owner predecessor against the installation it owns.
    requireComposition(component.start?.dh !== undefined, 'MISSING_DECLARATION', [`${path}.start.dh`],
      'A house that declares Th-D needs the pellet installation\'s own Th-D three-owner start.');
  },
  validateThc(component, path, mode) {
    const start = requireThcStart(component.start?.thc, path);
    requireServiceStart(start, component.installation.generators.stove, path);
    requireComposition(start.pelletHeating !== null && typeof start.pelletHeating === 'object', 'MISSING_DECLARATION',
      [`${path}.start.thc.pelletHeating`], 'Declare every pellet heating owner\'s own Th-C predecessor.');
    const endHour = mode.house.checkpointEndHour;
    if (typeof endHour === 'number' && Number.isSafeInteger(endHour)) {
      try { requirePelletHeatingCheckpoint(start.pelletHeating, component.installation, endHour, 'TH_C'); }
      catch (error) { throw invalidDeclaration(`${path}.start.thc.pelletHeating`, error); }
    }
    // The heating slot is the stove's: its carry and counter are the stove owner's own predecessor (the engine's check).
    requireComposition(start.pelletHeating.stove?.remainingEnergy === start.carry.remainingEnergy &&
      start.pelletHeating.stove.undersizedHours === start.undersizedHours, 'INVALID_DECLARATION', [`${path}.start.thc`],
    'The heating slot\'s carry and counter are the stove owner\'s own Th-C predecessor.');
  },
  placeDh: (component, _service, peers) => { requireComponentPair(peers, ...PELLET_PAIRS); return { emitter: component.installation.emitter,
    pelletHeatingInstallation: component.installation, initialPelletHeatingCheckpoint: component.start.dh }; },
  placeThc: (component, _service, peers) => {
    requireComponentPair(peers, ...PELLET_PAIRS);
    const start = requireThcStart(component.start.thc, 'component');
    return { generator: component.installation.generators.stove, start: { carry: start.carry, undersizedHours: start.undersizedHours },
      fields: { emitter: component.installation.emitter,
        pelletHeatingInstallation: component.installation, heatingDistribution: component.distribution },
      state: { pelletHeating: start.pelletHeating } };
  },
});

/** REQ-107: independent log classification; no pellet principal shares or product election. */
const manualLogStoveWithElectricPrincipal = defineComponent<ManualLogStoveWithElectricPrincipalComponent>()({
  services: ['HEATING'],
  label: { heating: 'MANUAL_LOG_PRINCIPAL_ELECTRIC' },
  /** ✅ Annexe III §13.2.3 / Table142: the stove's fuel is booked as wood on the heating post (REQ-107). */
  fuelPosts: { WOOD: ['heating'] },
  /**
   * ✅ §8.7.1 (A 19759): « les poêles à bois … un composant distribution du groupe de type fictif est introduit »;
   * §8.7.3.3.1 (A 19894–19902): « réseau de distribution fictif, sans pertes ni consommations d'auxiliaires. Cela concerne :
   * L'ensemble des dispositifs de chauffage à effet joule, […] Les poêles et inserts »; §8.8.3.1 Eq873 (A 20314):
   * W_aux(h) = 0. The stove and every complementary Joule emitter are listed there, so the installation owns no pump post.
   * Scope: a type-401 stove (§8.22.3.1), non-accumulation manual log per REQ-107. A wood boiler feeding water (§8.19) has a
   * real network and would be its own kind with a hydraulic distribution.
   */
  hydraulicDistribution: false,
  coolsGroup: false,
  thcState: 'SERVICE_SLOTS',
  placesDh: true,
  echo: { dh: 'installedManualLogHeating', thc: 'executedManualLogHeating', cep: 'pairedManualLogHeating',
    cepBasis: 'CONDITIONAL_WOOD_ELECTRIC_MI_CEP' },
  /**
   * REQ-079/107: the equivalent manual stove/principal/bath emission integrates no heating
   * into an ordinary slab when no complementary Joule owner is a heated floor and the bathroom emitter is wall radiant.
   */
  heatingFloor: (component, path) => ({ path: `${path}.installation.emitter`,
    ordinarySlab: groupId => {
      const emitter = component.installation?.emitter, generators = component.installation?.generators;
      const electric = emitter?.electricOwnership;
      const principal = electric?.kind === 'COMMON_AB' ? [electric.electricAB]
        : electric?.kind === 'DISTINCT_AB' ? [electric.electricA, electric.electricB] : [];
      return emitter?.kind === 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_BATH_ELECTRIC' && emitter.groupId === groupId &&
        emitter.stove?.type === 'NON_ACCUMULATION_LOG' && principal.length > 0 && principal.every(nonFloorJouleOwner) &&
        nonFloorJouleOwner(emitter.electricBath) && emitter.electricBath.convectionCategory === 'WALL_RADIANT' &&
        generators !== undefined && Object.values(generators).every(owner => owner?.groupId === groupId);
    } }),
  startKeys: { start: ['thc', 'dh'], thc: [...SERVICE_START_KEYS, 'manualLogHeating'] },
  owners: component => {
    const generators = component.installation.generators;
    return Object.values(generators);
  },
  validate(component, group, path) {
    requireComponentKeys(component, PELLET_KEYS, path);
    const installation: unknown = component.installation;
    requireComposition(installation !== null && typeof installation === 'object' && !Array.isArray(installation), 'MISSING_DECLARATION',
      [`${path}.installation`], 'Declare the complete manual log installation: rooms, equivalent emission and every finite heating owner.');
    // Actual log installation check (rooms, shares, owners, product), against the evaluated group.
    try { prepareManualLogComplementaryHeating(component.installation, group.groupId, group.groupArea); }
    catch (error) { throw invalidDeclaration(`${path}.installation`, error); }
    requireComposition(component.distribution === 'FICTITIOUS_LOSSLESS_ID_TYPE_0', 'INVALID_DECLARATION', [`${path}.distribution`],
      '✅ §8.7.3.3.1 / §8.8.3.1: stoves and Joule devices use the id_type 0 fictitious lossless network.');
  },
  validateDh(component, path) {
    // The Th-D engine validates the actual owner predecessor against the installation it owns.
    requireComposition(component.start?.dh !== undefined, 'MISSING_DECLARATION', [`${path}.start.dh`],
      'A house that declares Th-D needs the manual log installation\'s own Th-D owner start.');
  },
  validateThc(component, path, mode) {
    const start = requireThcStart(component.start?.thc, path);
    requireServiceStart(start, component.installation.generators.stove, path);
    requireComposition(start.manualLogHeating !== null && typeof start.manualLogHeating === 'object', 'MISSING_DECLARATION',
      [`${path}.start.thc.manualLogHeating`], 'Declare every manual log heating owner\'s own Th-C predecessor.');
    const endHour = mode.house.checkpointEndHour;
    if (typeof endHour === 'number' && Number.isSafeInteger(endHour)) {
      try { requireManualLogHeatingCheckpoint(start.manualLogHeating, component.installation, endHour, 'TH_C'); }
      catch (error) { throw invalidDeclaration(`${path}.start.thc.manualLogHeating`, error); }
    }
    // The heating slot is the stove's: its carry and counter are the stove owner's own predecessor (the engine's check).
    requireComposition(start.manualLogHeating.stove?.remainingEnergy === start.carry.remainingEnergy &&
      start.manualLogHeating.stove.undersizedHours === start.undersizedHours, 'INVALID_DECLARATION', [`${path}.start.thc`],
    'The heating slot\'s carry and counter are the stove owner\'s own Th-C predecessor.');
  },
  placeDh: (component, _service, peers) => { requireComponentPair(peers, ...MANUAL_LOG_PAIRS); return { emitter: component.installation.emitter,
    manualLogHeatingInstallation: component.installation, initialManualLogHeatingCheckpoint: component.start.dh }; },
  placeThc: (component, _service, peers) => {
    requireComponentPair(peers, ...MANUAL_LOG_PAIRS);
    const start = requireThcStart(component.start.thc, 'component');
    return { generator: component.installation.generators.stove, start: { carry: start.carry, undersizedHours: start.undersizedHours },
      fields: { emitter: component.installation.emitter,
        manualLogHeatingInstallation: component.installation, heatingDistribution: component.distribution },
      state: { manualLogHeating: start.manualLogHeating } };
  },
});

/**
 * Th-D and Th-C share a single ventilation declaration. The component checks the system kind
 * and owns no generation, start or result echo. The engines check the mouths, fans, Table 57
 * peak duration (REQ-054), exchanger with Is_antigel = 0 (REQ-051) and hygro assessment (REQ-061).
 */
type VentilationKind = VentilationComponent['kind'];
const VENTILATION_SYSTEM: Readonly<Record<VentilationKind, { readonly system: string; readonly label: ResidentialEquipment['ventilation'] }>> = {
  FIXED_SINGLE_FLOW_VENTILATION: { system: 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', label: 'FIXED_SINGLE_FLOW' },
  ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION: { system: 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', label: 'HYGRO_SINGLE_FLOW' },
  FIXED_DOUBLE_FLOW_VENTILATION: { system: 'FIXED_RESIDENTIAL_DOUBLE_FLOW', label: 'FIXED_DOUBLE_FLOW' },
  FIXED_SUPPLY_FLOW_VENTILATION: { system: 'FIXED_RESIDENTIAL_SINGLE_FLOW_SUPPLY', label: 'FIXED_SUPPLY_FLOW' },
};
export const ventilationEquipment = ({ kind }: VentilationComponent): ResidentialEquipment['ventilation'] => VENTILATION_SYSTEM[kind].label;
function ventilationFields(component: VentilationComponent): Readonly<Record<string, unknown>> {
  return { system: component.system, airInlets: component.airInlets,
    ...(component.kind === 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION' && component.assessedVentilationYear !== undefined
      ? { assessedVentilationYear: component.assessedVentilationYear } : {}) };
}
function defineVentilation<K extends VentilationKind>(kind: K) {
  // Only the assessed hygro kind declares a full-year assessment; Th-C refuses one beside fixed flow (`validThCAssessedVentilationYear`).
  const keys = ['id', 'kind', 'system', 'airInlets', ...(kind === 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION' ? ['assessedVentilationYear'] : [])];
  return defineComponent<Extract<VentilationComponent, { kind: K }>>()({
    services: ['VENTILATION'],
    label: { ventilation: VENTILATION_SYSTEM[kind].label },
    fuelPosts: {},
    hydraulicDistribution: false,
    coolsGroup: false,
    thcState: 'ANY',
    placesDh: true,
    startKeys: { start: [], thc: [] },
    owners: () => [],
    validate(component, group, path) {
      requireComponentKeys(component, keys, path);
      requireComposition(component.system !== null && typeof component.system === 'object' &&
        component.system.kind === VENTILATION_SYSTEM[kind].system, 'INVALID_DECLARATION', [`${path}.system.kind`],
      `A ${kind} component declares a ${VENTILATION_SYSTEM[kind].system} system.`);
      requireComposition(component.airInlets !== undefined, 'MISSING_DECLARATION', [`${path}.airInlets`],
        'Declare the group\'s direct-exterior air inlets, or NONE.');
      if ('otherSystems' in component.system) {
        try { calculateExtractionUnits(component.system as DhResidentialExtractionSystem); }
        catch (error) { requireComposition(false, 'INVALID_DECLARATION', [`${path}.system.otherSystems`], error instanceof Error ? error.message : String(error)); }
      }
      try { requireResidentialDuctReferenceSurface(component.system, group.dwellingReferenceSurface); }
      catch (error) {
        if (!(error instanceof ResidentialDuctReferenceSurfaceError)) throw error;
        throw new InstallationCompositionError(error.missing ? 'MISSING_DECLARATION' : 'INVALID_DECLARATION',
          [error.inputPath.startsWith('building.') ? error.inputPath : `${path}.system.${error.inputPath}`], error.message);
      }
    },
    validateDh: () => undefined,
    validateThc: () => undefined,
    placeDh: component => ventilationFields(component),
    placeThc: component => ({ fields: ventilationFields(component), state: {} }),
  });
}

/**
 * Every equipment component must admit the bound ventilation system. Heating-only air/water
 * units have separate rows for radiators and underfloor heating.
 */
const ALL_VENTILATION = ['FIXED_SINGLE_FLOW_VENTILATION', 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION', 'FIXED_DOUBLE_FLOW_VENTILATION',
  'FIXED_SUPPLY_FLOW_VENTILATION'] as const;
/** The house-wide companions (ventilation, fans, local production); every other component is equipment with an admission row. */
type CompanionComponent = VentilationComponent | InstalledCeilingFanComponent | BuildingPhotovoltaicComponent;
type EquipmentComponent = Exclude<InstallationComponent, CompanionComponent>;
type AdmissionRow = Exclude<EquipmentComponent['kind'], OwnHeatPump['kind']> |
  'HEATING_ONLY_AIR_WATER_HEAT_PUMP/SINGLE_HYDRONIC_RADIATOR' | 'HEATING_ONLY_AIR_WATER_HEAT_PUMP/SINGLE_HYDRONIC_UNDERFLOOR';
export const VENTILATION_ADMISSION: Readonly<Record<AdmissionRow, { readonly admits: readonly VentilationKind[] }>> = {
  DIRECT_JOULE_HEATING: { admits: ALL_VENTILATION },
  // REQ-097 scope: an uncooled MI with fixed SF, instantaneous ECS and no fan.
  PAIRED_JOULE_TOWEL_HEATING: { admits: ['FIXED_SINGLE_FLOW_VENTILATION'] },
  NATURAL_GAS_CONDENSING_RADIATOR_HEATING: { admits: ALL_VENTILATION },
  INSTANTANEOUS_JOULE_HOT_WATER: { admits: ALL_VENTILATION },
  DIRECT_JOULE_TANK_HOT_WATER: { admits: ALL_VENTILATION },
  THERMODYNAMIC_WATER_HEATER: { admits: ALL_VENTILATION },
  NATURAL_GAS_CONDENSING_COMBI_BOILER: { admits: ALL_VENTILATION },
  WOOD_BOILER: { admits: ALL_VENTILATION },
  HEAT_NETWORK_SUBSTATION: { admits: ALL_VENTILATION },
  STANDALONE_GAS_WATER_HEATER: { admits: ALL_VENTILATION },
  SHARED_AIR_WATER_HEAT_PUMP: { admits: ALL_VENTILATION },
  // The Th-D engine supports double flow with double service, including an independent cooler.
  // Its triple-service restriction is an implementation limit. REQ-074 is silent on ventilation.
  REVERSIBLE_SHARED_AIR_WATER_HEAT_PUMP: { admits: ['FIXED_SINGLE_FLOW_VENTILATION', 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION'] },
  AIR_TO_AIR_HEAT_PUMP: { admits: ALL_VENTILATION },
  REVERSIBLE_AIR_TO_AIR_HEAT_PUMP: { admits: ALL_VENTILATION },
  INDEPENDENT_AIR_TO_AIR_COOLER: { admits: ALL_VENTILATION },
  'HEATING_ONLY_AIR_WATER_HEAT_PUMP/SINGLE_HYDRONIC_RADIATOR': { admits: ALL_VENTILATION },
  // The Th-D engine has the floor with extraction only.
  'HEATING_ONLY_AIR_WATER_HEAT_PUMP/SINGLE_HYDRONIC_UNDERFLOOR': { admits: ['FIXED_SINGLE_FLOW_VENTILATION', 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION'] },
  MANUAL_LOG_STOVE_WITH_ELECTRIC_PRINCIPAL: { admits: ALL_VENTILATION },
  PELLET_STOVE_WITH_ELECTRIC_COMPLEMENT: { admits: ALL_VENTILATION },
};
export function isVentilationComponent(component: InstallationComponent): component is VentilationComponent {
  return Object.hasOwn(VENTILATION_SYSTEM, component.kind);
}
function admissionRow(component: EquipmentComponent): AdmissionRow {
  if (!isOwnHeatPump(component)) return component.kind;
  const emitter = component.installation?.emitter?.kind;
  if (emitter === 'SINGLE_HYDRONIC_UNDERFLOOR') return 'HEATING_ONLY_AIR_WATER_HEAT_PUMP/SINGLE_HYDRONIC_UNDERFLOOR';
  if (emitter === 'SINGLE_HYDRONIC_RADIATOR') return 'HEATING_ONLY_AIR_WATER_HEAT_PUMP/SINGLE_HYDRONIC_RADIATOR';
  // The component's own validation admits only these two emitters and runs first; reaching here is an ordering defect.
  throw new Error(`Invariant: the heating-only air/water machine has no admission row for emitter ${String(emitter)}.`);
}
/** The admission row of every equipment component of a graph, with its path; the companions have none. */
function equipmentRows(components: readonly { readonly component: InstallationComponent; readonly path: string }[]) {
  return components.filter(({ component }) => !isCompanionComponent(component))
    .map(({ component, path }) => ({ row: admissionRow(component as EquipmentComponent), path }));
}
/** The graph stage: every equipment component admits the bound ventilation kind (`VENTILATION_ADMISSION`). */
export function requireVentilationAdmission(components: readonly { readonly component: InstallationComponent; readonly path: string }[],
  ventilation: VentilationComponent, ventilationPath: string): void {
  for (const { row, path } of equipmentRows(components)) {
    requireComposition(VENTILATION_ADMISSION[row].admits.includes(ventilation.kind), 'UNSUPPORTED_COMPOSITION', [path, ventilationPath],
      `${row} admits ${VENTILATION_ADMISSION[row].admits.join(', ')} only, not ${ventilation.kind}.`);
  }
}

/**
 * REQ-055/078. One declaration supplies Th-D comfortEnhancement and Th-C ceilingFan.
 * The composer derives the ceilingFans installed use from the binding. A ceiling fan never
 * counts as installed cooling (REQ-090). Check product, room and group geometry (§8.32.1)
 * before either engine prepares the installation.
 */
const CEILING_FAN_DECLARATION = { CEILING_FAN: 'one RESIDENTIAL_CEILING_FAN type', CEILING_FAN_ENSEMBLE: 'one ensemble of DAY and NIGHT fan types with their rooms' } as const;
function defineCeilingFan<K extends InstalledCeilingFanComponent['kind']>(kind: K) {
  return defineComponent<Extract<InstalledCeilingFanComponent, { kind: K }>>()({
    services: ['CEILING_FANS'],
    label: { ceilingFans: 'CEILING_FAN' },
    fuelPosts: {},
    hydraulicDistribution: false,
    coolsGroup: false,
    thcState: 'ANY',
    placesDh: true,
    startKeys: { start: [], thc: [] },
    owners: () => [],
    validate(component, group, path) {
      requireComponentKeys(component, ['id', 'kind', 'fan'], path);
      const fan: unknown = component.fan;
      const record = fan !== null && typeof fan === 'object' && !Array.isArray(fan);
      const ensemble = record && isDhCeilingFanEnsemble(fan);
      requireComposition(record && (kind === 'CEILING_FAN_ENSEMBLE' ? ensemble
        : !ensemble && (fan as { readonly kind?: unknown }).kind === 'RESIDENTIAL_CEILING_FAN'), 'INVALID_DECLARATION', [`${path}.fan`],
      `A ${kind} component declares ${CEILING_FAN_DECLARATION[kind]}.`);
      const geometry = { groupId: group.groupId, area: squareMeters(group.groupArea), volume: cubicMeters(group.groupVolume) };
      // Report preparation errors at the fan component's own path.
      try {
        if (component.kind === 'CEILING_FAN_ENSEMBLE') captureDhCeilingFanEnsemble(component.fan, geometry, `${path}.fan`);
        // The kind check above admitted one fan type here; the generic kind does not narrow the union.
        else validateCeilingFanInstallation(component.fan as DhCeilingFanSystem, geometry);
      } catch (error) {
        if (isProgrammingError(error)) throw error;
        throw new InstallationCompositionError('INVALID_DECLARATION',
          [error instanceof DhCeilingFanEnsembleInputError ? error.inputPath : `${path}.fan`], error instanceof Error ? error.message : String(error));
      }
    },
    validateDh: () => undefined,
    validateThc: () => undefined,
    placeDh: component => ({ comfortEnhancement: component.fan }),
    placeThc: component => ({ fields: { ceilingFan: component.fan }, state: {} }),
  });
}

/**
 * REQ-086/087: the building photovoltaic fields, a production source named by LOCAL_PRODUCTION. Th-C alone reads
 * it (`photovoltaic`, and the installed use `localElectricityProduction` set by the composer); Th-D does not (`placesDh: false`).
 * Report the first installation error at the component's own path.
 */
const buildingPhotovoltaic = defineComponent<BuildingPhotovoltaicComponent>()({
  services: ['LOCAL_PRODUCTION'],
  label: {},
  fuelPosts: {},
  hydraulicDistribution: false,
  coolsGroup: false,
  thcState: 'ANY',
  placesDh: false,
  startKeys: { start: [], thc: [] },
  owners: () => [],
  validate(component, _group, path) {
    requireComponentKeys(component, ['id', 'kind', 'installation'], path);
    const [first] = assessBuildingPhotovoltaicInstallation(component.installation);
    if (first !== undefined) {
      throw new InstallationCompositionError(first.kind === 'MISSING_INPUT' ? 'MISSING_DECLARATION'
        : first.kind === 'UNSUPPORTED_SCOPE' ? 'UNSUPPORTED_COMPOSITION' : 'INVALID_DECLARATION',
      [`${path}.installation${first.inputPath}`], first.message);
    }
  },
  validateDh: () => undefined,
  validateThc: () => undefined,
  placeDh: () => ({}),
  placeThc: component => ({ fields: { photovoltaic: component.installation }, state: {} }),
});

const COMPANION_KINDS: readonly string[] = [...Object.keys(VENTILATION_SYSTEM), 'CEILING_FAN', 'CEILING_FAN_ENSEMBLE', 'BUILDING_PHOTOVOLTAIC'];
function isCompanionComponent(component: InstallationComponent): component is CompanionComponent {
  return COMPANION_KINDS.includes(component.kind);
}
export function isCeilingFanComponent(component: InstallationComponent): component is InstalledCeilingFanComponent {
  return component.kind === 'CEILING_FAN' || component.kind === 'CEILING_FAN_ENSEMBLE';
}
export function isPhotovoltaicComponent(component: InstallationComponent): component is BuildingPhotovoltaicComponent {
  return component.kind === 'BUILDING_PHOTOVOLTAIC';
}

/**
 * Every equipment component must admit the selected fan. ANY permits any supported single type
 * (§8.32.3.1). ONE_DAY requires one DAY fan. GAS_DAY also requires ceiling mounting
 * in one individual-house DAY room (including REQ-102/103 gas systems and REQ-096 radiators).
 * NONE excludes fans. An ensemble (REQ-055) stands wherever a single fan does: §8.32 nowhere
 * ties the fans to the heating or the hot water of the house (AMB-106).
 */
type SingleFanScope = 'ANY' | 'ONE_DAY' | 'GAS_DAY' | 'NONE';
export const CEILING_FAN_ADMISSION: Readonly<Record<AdmissionRow, SingleFanScope>> = {
  DIRECT_JOULE_HEATING: 'ANY',
  // REQ-097 scope: an uncooled MI with fixed SF, instantaneous ECS and no fan.
  PAIRED_JOULE_TOWEL_HEATING: 'NONE',
  NATURAL_GAS_CONDENSING_RADIATOR_HEATING: 'GAS_DAY',
  INSTANTANEOUS_JOULE_HOT_WATER: 'ANY',
  DIRECT_JOULE_TANK_HOT_WATER: 'ANY',
  THERMODYNAMIC_WATER_HEATER: 'ANY',
  NATURAL_GAS_CONDENSING_COMBI_BOILER: 'GAS_DAY',
  WOOD_BOILER: 'GAS_DAY',
  HEAT_NETWORK_SUBSTATION: 'GAS_DAY',
  STANDALONE_GAS_WATER_HEATER: 'GAS_DAY',
  SHARED_AIR_WATER_HEAT_PUMP: 'ONE_DAY',
  REVERSIBLE_SHARED_AIR_WATER_HEAT_PUMP: 'NONE',
  AIR_TO_AIR_HEAT_PUMP: 'ANY',
  // AMB-056's bounded cooled-composition scope (an engine limit, not a text rule: §8.32.3.1 restricts fans only by Is_climatise):
  // beside the reversible split that cools the group, the engines admit one DAY fan or an ensemble.
  REVERSIBLE_AIR_TO_AIR_HEAT_PUMP: 'ONE_DAY',
  INDEPENDENT_AIR_TO_AIR_COOLER: 'ONE_DAY',
  'HEATING_ONLY_AIR_WATER_HEAT_PUMP/SINGLE_HYDRONIC_RADIATOR': 'GAS_DAY',
  // REQ-098: the underfloor configuration excludes fans.
  'HEATING_ONLY_AIR_WATER_HEAT_PUMP/SINGLE_HYDRONIC_UNDERFLOOR': 'NONE',
  // REQ-107 and REQ-100 exclude installed fans. The pellet configuration admits photovoltaic production.
  MANUAL_LOG_STOVE_WITH_ELECTRIC_PRINCIPAL: 'NONE',
  PELLET_STOVE_WITH_ELECTRIC_COMPLEMENT: 'NONE',
};
/** Why a single fan type is outside a scope (GAS_DAY ⊂ ONE_DAY ⊂ ANY), or undefined when it is inside. */
function singleFanOutside(scope: SingleFanScope, fan: InstalledCeilingFanComponent['fan'], fanPath: string): string | undefined {
  if (scope === 'ANY') return undefined;
  if (scope === 'NONE') return 'no ceiling fan';
  const single = fan as { readonly count?: unknown; readonly period?: unknown };
  if (single.count !== 1 || single.period !== 'DAY') return 'one DAY fan only';
  if (scope === 'ONE_DAY') return undefined;
  // GAS_DAY also requires the gas installation's room and mounting checks.
  try { captureGasDayCeilingFan({ comfortEnhancement: fan }, 'comfortEnhancement', `${fanPath}.fan`); }
  catch (error) {
    if (isProgrammingError(error)) throw error;
    return error instanceof Error ? error.message : String(error);
  }
  return undefined;
}
/** A defect in this code, not a refused declaration: the fan validators report refusals as plain Errors only. */
function isProgrammingError(error: unknown): boolean {
  return !(error instanceof Error) || error instanceof TypeError || error instanceof RangeError || error instanceof ReferenceError;
}
/** The graph stage: every equipment component admits the bound fan (`CEILING_FAN_ADMISSION`). */
export function requireCeilingFanAdmission(components: readonly { readonly component: InstallationComponent; readonly path: string }[],
  fan: InstalledCeilingFanComponent, fanPath: string): void {
  const cold = components.find(({ component }) => coolsWithGround(component));
  requireComposition(cold === undefined, 'UNSUPPORTED_COMPOSITION', [`${cold?.path}.system.heatPump.groundCooling`, fanPath],
    NO_FANS_WITH_GROUND_COOLING);
  for (const { row, path } of equipmentRows(components)) {
    const admission = CEILING_FAN_ADMISSION[row];
    const outside = fan.kind === 'CEILING_FAN_ENSEMBLE' && admission !== 'NONE' ? undefined : singleFanOutside(admission, fan.fan, fanPath);
    requireComposition(outside === undefined, 'UNSUPPORTED_COMPOSITION', [path, fanPath], `${row} admits ${outside} beside it.`);
  }
}

const definitions: { readonly [K in ComponentKind]: ComponentDefinition<Extract<InstallationComponent, { kind: K }>> } = {
  DIRECT_JOULE_HEATING: directJouleHeating,
  // The paired towel heater shares the direct Joule heating label and supplies its own result echo.
  PAIRED_JOULE_TOWEL_HEATING: pairedJouleTowelHeating,
  NATURAL_GAS_CONDENSING_RADIATOR_HEATING: gasCondensingRadiatorHeating,
  INSTANTANEOUS_JOULE_HOT_WATER: instantaneousJouleHotWater,
  DIRECT_JOULE_TANK_HOT_WATER: directJouleTankHotWater,
  THERMODYNAMIC_WATER_HEATER: thermodynamicWaterHeater,
  NATURAL_GAS_CONDENSING_COMBI_BOILER: combiBoiler,
  WOOD_BOILER: woodBoiler,
  HEAT_NETWORK_SUBSTATION: heatNetworkSubstation,
  STANDALONE_GAS_WATER_HEATER: standaloneGasWaterHeater,
  SHARED_AIR_WATER_HEAT_PUMP: sharedAirWaterHeatPump,
  REVERSIBLE_SHARED_AIR_WATER_HEAT_PUMP: reversibleSharedAirWaterHeatPump,
  AIR_TO_AIR_HEAT_PUMP: airToAirHeatPump,
  REVERSIBLE_AIR_TO_AIR_HEAT_PUMP: reversibleAirToAirHeatPump,
  INDEPENDENT_AIR_TO_AIR_COOLER: independentAirToAirCooler,
  HEATING_ONLY_AIR_WATER_HEAT_PUMP: heatingOnlyAirWaterHeatPump,
  REVERSIBLE_AIR_WATER_HEAT_PUMP: reversibleAirWaterHeatPump,
  MANUAL_LOG_STOVE_WITH_ELECTRIC_PRINCIPAL: manualLogStoveWithElectricPrincipal,
  PELLET_STOVE_WITH_ELECTRIC_COMPLEMENT: pelletStoveWithElectricComplement,
  FIXED_SINGLE_FLOW_VENTILATION: defineVentilation('FIXED_SINGLE_FLOW_VENTILATION'),
  ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION: defineVentilation('ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION'),
  FIXED_DOUBLE_FLOW_VENTILATION: defineVentilation('FIXED_DOUBLE_FLOW_VENTILATION'),
  FIXED_SUPPLY_FLOW_VENTILATION: defineVentilation('FIXED_SUPPLY_FLOW_VENTILATION'),
  CEILING_FAN: defineCeilingFan('CEILING_FAN'),
  CEILING_FAN_ENSEMBLE: defineCeilingFan('CEILING_FAN_ENSEMBLE'),
  BUILDING_PHOTOVOLTAIC: buildingPhotovoltaic,
};

/** What this component burns, and for which posts of the Cep. */
export const fuelPostsOf = ({ component, definition }: { readonly component: InstallationComponent; readonly definition: ComponentDefinition<InstallationComponent> }) =>
  definition.fuelPostsOf?.(component) ?? definition.fuelPosts;
export function componentDefinition(component: InstallationComponent, path: string): ComponentDefinition<InstallationComponent> {
  requireComposition(component !== null && typeof component === 'object' && typeof component.kind === 'string' &&
    Object.hasOwn(definitions, component.kind),
    'UNSUPPORTED_COMPOSITION', [`${path}.kind`], 'Unsupported component kind; support is declared per component, never inferred.');
  return definitions[component.kind] as ComponentDefinition<InstallationComponent>;
}
