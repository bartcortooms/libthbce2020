/**
 * A residential installation serves one individual-house group. Bind heating, domestic hot
 * water and ventilation to components. Cooling, ceiling fans and photovoltaic production
 * are optional. The request supplies the building separately.
 */
import type { CoolingWithWater } from '../simulation/cooling-with-water.js';
import type { DirectJouleGenerator } from '../core/generation/direct-joule.js';
import type { RoomHeaters } from '../core/generation/radiators-with-computers.js';
import type { DhDomesticHotWaterDeclaration } from '../core/thermal-model/dh-domestic-hot-water.js';
import type { DhMiEcsDemandEmitter } from '../core/thermal-model/dh-ecs-demand.js';
import type { DhSharedHpGroupEmitterInput, DhSingleJouleEmitterInput, DhSingleUnderfloorEmitterInput }
  from '../core/thermal-model/dh-heating-emission.js';
import type { HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import type { SharedHpGroupHydraulicCircuitDeclaration } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import type { ResidentialDhExtractionAnnualInput } from '../simulation/annual-dh.js';
import type { ResidentialThCAnnualInput } from '../simulation/annual-thc.js';
import type { GasDhHeatingCheckpoint, GasHeatingCheckpoint, GasRadiatorHeatingInstallation } from '../simulation/gas-radiator-heating.js';
import type { HeatNetworkSubstationDeclaration } from '../core/generation/heat-network-substation.js';
import type { WoodBoilerDeclaration } from '../core/generation/wood-boiler.js';
import type { SharedNaturalGasCondensingBoilerDeclaration } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import type { SharedGasDhHeatingCheckpoint, SharedGasHeatingCheckpoint, SharedGasRadiatorHeatingInstallation }
  from '../simulation/shared-gas-radiator-heating.js';
import type { StandaloneGasDhHotWaterCheckpoint, StandaloneGasHotWaterCheckpoint, StandaloneGasHotWaterInstallation }
  from '../simulation/standalone-gas-hot-water.js';
import type { ResidentialThCCheckpoint, ResidentialThCCoolingState, ResidentialThCState, ThCCooledGroupDeclaration }
  from '../simulation/residential-thc-hour.js';
import type { ResidentialSharedThCState } from '../simulation/residential-thc-shared-hour.js';
import type { ResidentialSharedHpStorageSystem } from '../simulation/residential-shared-hp-storage-hour.js';
import type { SharedHpThDUnderfloorPredecessor } from '../simulation/residential-shared-hp-thd-demand-hour.js';
import type { DhInstalledCoolingOnlyService, DhInstalledReversibleAirToAirHpCooling, DhInstalledReversibleAirWaterHpCooling, DhInstalledReversibleSharedHpCooling }
  from '../simulation/dh-cooling-context.js';
import type { AirToAirHeatPumpGenerator } from '../core/generation/air-to-air-heat-pump.js';
import type { AirToAirCoolingGenerator, AirToAirReversibleGenerator } from '../core/generation/air-to-air-cooling.js';
import type { DhAirGroupEmitterInput, ReversibleAirEmitterInput } from '../core/thermal-model/air-unit-with-heaters.js';
import type { PairedJouleTowelEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import type { DhDirectJouleTankCheckpoint, DhDirectJouleTankSystem } from '../simulation/dh-direct-joule-tank-hour.js';
import type { ThermodynamicWaterHeaterSystem } from '../simulation/thermodynamic-water-heater-tank-hour.js';
import type { IndirectHpStorageCheckpoint } from '../core/thermal-model/dh-indirect-hp-storage.js';
import type { PairedJouleGenerationPredecessor, PairedJouleHeatingInstallation } from '../simulation/paired-joule-towel-generation-hour.js';
import type { HeatingOnlyAirWaterHydronicInstallationDeclaration, HeatingOnlyAirWaterThDFloorPredecessor }
  from '../simulation/heating-only-air-water-thd-floor-demand-hour.js';
import type { SharedHpJouleHeatingBackupDeclaration } from '../core/generation/shared-hp-joule-heating-backup.js';
import type { ManualLogComplementaryHeatingInstallation, ManualLogHeatingCheckpoint } from '../simulation/manual-log-complementary-heating.js';
import type { PelletComplementaryHeatingInstallation, PelletHeatingCheckpoint } from '../simulation/pellet-complementary-heating.js';
import type { DhAssessedHygroExtractionSystem, DhSingleFlowExtractionSystem } from '../core/ventilation/dh-single-flow.js';
import type { DhDoubleFlowSystem } from '../core/ventilation/dh-double-flow.js';
import type { DhSupplyFlowSystem } from '../core/ventilation/dh-supply-flow.js';
import type { ExteriorAirInletsDeclaration } from '../core/ventilation/exterior-inlet.js';
import type { DhStationaryStartupState } from '../core/thermal-model/dh-stationary-startup.js';
import type { DhCeilingFanSystem } from '../core/thermal-model/dh-ceiling-fan.js';
import type { DhCeilingFanEnsemble } from '../core/thermal-model/dh-ceiling-fan-ensemble.js';
import type { BuildingPhotovoltaicInstallation } from '../core/generation/photovoltaic-field.js';
import type { ResidentialThCInstalledUses } from '../simulation/annual-thc.js';

/**
 * The group services a component is placed for, once per service; a shared machine is one component
 * named by two services. Every graph binds all three.
 */
export type InstallationService = 'HEATING' | 'DOMESTIC_HOT_WATER' | 'VENTILATION';
/**
 * Every service a component can be bound to. COOLING is optional: a graph that binds it cools the group
 * (Annexe III §13.3.1 Groupe_is_climatisé), and only a component whose kind cools may serve it.
 * CEILING_FANS (the installed ceiling fans, REQ-055/078) and LOCAL_PRODUCTION (the building photovoltaic
 * field, REQ-086/087) are optional too; binding one installs it, and leaving it unbound declares its absence.
 */
export type GroupService = InstallationService | OptionalService;
export type OptionalService = 'COOLING' | 'CEILING_FANS' | 'LOCAL_PRODUCTION';

type ThCServiceCarry = ResidentialThCState['carry']['heating'];

/** Th-C predecessor of the one generation a component owns for a service. */
export interface ServiceStart {
  readonly carry: ThCServiceCarry;
  readonly undersizedHours: number;
}

export interface DirectJouleHeatingComponent {
  readonly id: string;
  readonly kind: 'DIRECT_JOULE_HEATING';
  readonly generator: RoomHeaters;
  readonly emitter: DhSingleJouleEmitterInput;
  /** ✅ §8.8.3.1 id_type = 0 « réseau fictif », « sans pertes » (Eqs872/873, Eq920). */
  readonly distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0';
  /** The Th-C start is required exactly when the house declares Th-C. */
  readonly start: { readonly thc?: ServiceStart };
}

export interface GasCondensingRadiatorHeatingComponent {
  readonly id: string;
  readonly kind: 'NATURAL_GAS_CONDENSING_RADIATOR_HEATING';
  /** REQ-097/098/099: boiler, radiators, hydraulic circuit and generation control, declared once. */
  readonly installation: GasRadiatorHeatingInstallation;
  readonly distribution: 'REAL_RADIATOR_HYDRAULIC_TYPE_1';
  /** Each mode's start is required exactly when the house declares that mode. */
  readonly start: {
    readonly thc?: ServiceStart & { readonly gasHeating: GasHeatingCheckpoint;
      readonly heatingHydraulic: NonNullable<ResidentialThCState['heatingHydraulic']> };
    readonly dh?: GasDhHeatingCheckpoint;
  };
}

export interface InstantaneousJouleHotWaterComponent {
  readonly id: string;
  readonly kind: 'INSTANTANEOUS_JOULE_HOT_WATER';
  readonly generator: DirectJouleGenerator;
  readonly declaration: DhDomesticHotWaterDeclaration;
  readonly emitter: DhMiEcsDemandEmitter;
  /** The Th-C start is required exactly when the house declares Th-C. */
  readonly start: { readonly thc?: ServiceStart };
}

/**
 * REQ-102: one count-one condensing boiler serving the radiators and instantaneous ECS, named by both
 * services. Its ECS priority (§8.19.3.3.1) stays inside the engine; the component only places the
 * one machine and owns both service starts and its whole generation and hydraulic stocks.
 */
export interface NaturalGasCondensingCombiBoilerComponent {
  readonly id: string;
  readonly kind: 'NATURAL_GAS_CONDENSING_COMBI_BOILER';
  /** Boiler, radiators, hydraulic circuit, generation control and ECS operating water, declared once. */
  readonly installation: SharedGasRadiatorHeatingInstallation<SharedNaturalGasCondensingBoilerDeclaration>;
  readonly distribution: 'REAL_RADIATOR_HYDRAULIC_TYPE_1';
  /** The group's instantaneous ECS secondary distribution and emission the boiler supplies (§9.7). */
  readonly hotWater: { readonly declaration: DhDomesticHotWaterDeclaration; readonly emitter: DhMiEcsDemandEmitter };
  /** Each mode's start is required exactly when the house declares that mode. */
  readonly start: {
    readonly thc?: { readonly heating: ServiceStart; readonly ecs: ServiceStart; readonly sharedGasHeating: SharedGasHeatingCheckpoint;
      readonly heatingHydraulic: NonNullable<ResidentialThCState['heatingHydraulic']> };
    readonly dh?: SharedGasDhHeatingCheckpoint;
  };
}

/** AMB-251: the substation of a district heating network, in the place of that boiler: for the radiators and the hot water of a home or of a whole building. */
export interface HeatNetworkSubstationComponent extends Omit<NaturalGasCondensingCombiBoilerComponent, 'kind' | 'installation'> {
  readonly kind: 'HEAT_NETWORK_SUBSTATION';
  readonly installation: SharedGasRadiatorHeatingInstallation<HeatNetworkSubstationDeclaration>;
}
/** AMB-280: wood boilers in the place of that gas boiler. */
export interface WoodBoilerComponent extends Omit<NaturalGasCondensingCombiBoilerComponent, 'kind' | 'installation'> {
  readonly kind: 'WOOD_BOILER';
  readonly installation: SharedGasRadiatorHeatingInstallation<WoodBoilerDeclaration>;
}
/** One generator for radiators and hot water, with their circuit. */
export type SharedGeneratorComponent = NaturalGasCondensingCombiBoilerComponent | WoodBoilerComponent | HeatNetworkSubstationComponent;
export const isSharedGenerator = (component: InstallationComponent): component is SharedGeneratorComponent =>
  component.kind === 'NATURAL_GAS_CONDENSING_COMBI_BOILER' || component.kind === 'WOOD_BOILER' || component.kind === 'HEAT_NETWORK_SUBSTATION';

/** REQ-103: one pilot-free type104 natural-gas water heater owning the ECS generation. */
export interface StandaloneGasWaterHeaterComponent {
  readonly id: string;
  readonly kind: 'STANDALONE_GAS_WATER_HEATER';
  readonly installation: StandaloneGasHotWaterInstallation;
  readonly declaration: DhDomesticHotWaterDeclaration;
  readonly emitter: DhMiEcsDemandEmitter;
  /** Each mode's start is required exactly when the house declares that mode. */
  readonly start: {
    readonly thc?: ServiceStart & { readonly standaloneGasHotWater: StandaloneGasHotWaterCheckpoint };
    readonly dh?: StandaloneGasDhHotWaterCheckpoint;
  };
}

/**
 * REQ-069/070: one double-service air/water heat pump named by both services, with its indirect
 * type 0 or type 1 ECS tank (REQ-094), its optional Joule heating backup (REQ-093) and its group
 * hydronic emission: an integrated floor (REQ-066) or radiators (REQ-096) on a type-1 circuit. It owns
 * the whole connected Th-C machine state (heating carry, tank, secondary network and hydraulic
 * stocks), so it places no per-service generator slot. The reversible triple service is not this kind.
 */
export interface SharedAirWaterHeatPumpComponent {
  readonly id: string;
  readonly kind: 'SHARED_AIR_WATER_HEAT_PUMP';
  /** The machine, its tank, ECS secondary network and emitter, and the optional heating backup. */
  readonly system: ResidentialSharedHpStorageSystem;
  readonly emitter: DhSharedHpGroupEmitterInput;
  readonly distribution: 'DECLARED_TYPE1_UNDERFLOOR_HYDRAULIC' | 'DECLARED_TYPE1_RADIATOR_HYDRAULIC';
  readonly hydraulic: SharedHpGroupHydraulicCircuitDeclaration;
  readonly generationControl: HydraulicHeatingGenerationControl;
  /** The group circuit's unheated-buffer factor b (in [0, 1]). */
  readonly unheatedBufferFactor: number;
  /** Each mode's start is required exactly when the house declares that mode. */
  readonly start: {
    readonly thc?: Pick<ResidentialSharedThCState, 'undersizedHours'> & {
      /** The tanks start by convention, so `storage` may be left out. */
      readonly connected: Omit<ResidentialSharedThCState['connected'], 'storage'> & Partial<Pick<ResidentialSharedThCState['connected'], 'storage'>>;
    };
    readonly dh?: SharedHpThDUnderfloorPredecessor;
  };
}

/**
 * REQ-074: the reversible triple-service shared air/water heat pump, one machine named by HEATING,
 * DOMESTIC_HOT_WATER and COOLING. Its Th-D cooling is installed and then disabled (§13.5.3.1, REQ-050):
 * the heating/ECS machine executes and the cooling link is retained as the group's actual cooling. Its
 * floor is the one that also cools (REQ-096 radiators serve the double-service house only); the REQ-094
 * integrated tank backup and the REQ-093 heating backup are admitted on the double-service machine only.
 * No Th-C engine runs it: FINAL_ENERGY and Cep are refused.
 */
export interface ReversibleSharedAirWaterHeatPumpComponent {
  readonly id: string;
  readonly kind: 'REVERSIBLE_SHARED_AIR_WATER_HEAT_PUMP';
  /** The machine, its type 0 tank, ECS secondary network and emitter; no heating backup. */
  readonly system: ResidentialSharedHpStorageSystem;
  readonly emitter: DhSingleUnderfloorEmitterInput;
  readonly distribution: 'DECLARED_TYPE1_UNDERFLOOR_HYDRAULIC';
  readonly hydraulic: SharedHpGroupHydraulicCircuitDeclaration;
  readonly generationControl: HydraulicHeatingGenerationControl;
  /** The group circuit's unheated-buffer factor b (in [0, 1]). */
  readonly unheatedBufferFactor: number;
  /** REQ-074: the machine's own cooling function, naming its generator, generation, tank assembly and group. */
  readonly cooling: DhInstalledReversibleSharedHpCooling;
  /** The Th-D start is required exactly when the house declares Th-D; no Th-C start exists. */
  readonly start: { readonly dh?: SharedHpThDUnderfloorPredecessor };
}

/**
 * REQ-083/084: one heating-only non-ducted air/air heat pump (its identical machines and compressor) and its
 * indoor units, the group's sole full-share air emitter whose per-unit served areas respect the 100 m²
 * convention (A 18754). Th-D executes the emitter and echoes the machine (REQ-048); Th-C runs the machine in
 * its heating slot. ✅ §8.7.3.3.1: the units sit on the fictitious id_type 0 network « sans pertes ».
 */
export interface AirToAirHeatPumpComponent {
  readonly id: string;
  readonly kind: 'AIR_TO_AIR_HEAT_PUMP';
  readonly generator: AirToAirHeatPumpGenerator;
  /** Units that serve every room, or one unit beside electric heaters (AMB-110). */
  readonly emitter: DhAirGroupEmitterInput;
  readonly distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0';
  /** The Th-C start is required exactly when the house declares Th-C. */
  readonly start: { readonly thc?: ServiceStart };
}

/**
 * REQ-088/089/090: one reversible non-ducted air/air split (Tableau 146 Sys_Thermo_Rev = 2), named by HEATING and
 * COOLING; hot water stays a separate component. It cools through the indoor units it heats through. Th-D keeps its
 * cooling as the link `coolingLink` and runs it disabled (§13.5.3.1); Th-C runs the cooled group `cooling`.
 */
export interface ReversibleAirToAirHeatPumpComponent {
  readonly id: string;
  readonly kind: 'REVERSIBLE_AIR_TO_AIR_HEAT_PUMP';
  /** The one machine, placed in the Th-C heating and cooling slots and echoed in Th-D. */
  readonly generator: AirToAirReversibleGenerator;
  readonly emitter: ReversibleAirEmitterInput;
  readonly distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0';
  /** REQ-089: the Th-C cooled group (cooling emitter, Typepgrm_fr, id_type 0 network). */
  readonly cooling: ThCCooledGroupDeclaration;
  /** REQ-090: the Th-D link of the actual cooling to this machine, kept as provenance. */
  readonly coolingLink: DhInstalledReversibleAirToAirHpCooling;
  /**
   * The Th-C start, required exactly when the house declares Th-C: the heating service start and the cooled group's
   * predecessors (Eq1015 cooling carry of this generation, Eq841 Aut_fr,eff, Eq847 relaunch target, Eq1062 counter).
   */
  readonly start: { readonly thc?: ServiceStart & { readonly cooling: ResidentialThCCoolingState } };
}

/**
 * REQ-088/089: one cooling-only non-ducted air/air split (« machine air extérieur / air recyclé »
 * non réversible), named by COOLING alone, beside a separately owned heating and hot water. It owns its cooling generator
 * and generation, its full-share cooling indoor units, Typepgrm_fr and fictitious cooling network (the Th-C cooled group),
 * its Th-D link and the cooled group's Th-C predecessors. Th-D keeps the link and runs the cooler disabled (§13.5.3.1).
 */
export interface IndependentAirToAirCoolerComponent {
  readonly id: string;
  readonly kind: 'INDEPENDENT_AIR_TO_AIR_COOLER';
  /** The one mono-service machine, placed in the Th-C cooling slot and echoed (not operated) in Th-D. */
  readonly generator: AirToAirCoolingGenerator;
  /**
   * REQ-089: the Th-C cooled group (cooling emitter, Typepgrm_fr, id_type 0 cooling network), required exactly when the house
   * declares Th-C. A Th-D-only house omits it: Typepgrm_fr has no conventional value to stand in.
   */
  readonly cooling?: ThCCooledGroupDeclaration;
  /** REQ-050/089: the Th-D link of the actual cooling (system, zone, group, no live dependency); Th-D places it with this generator. */
  readonly coolingLink: DhInstalledCoolingOnlyService;
  /**
   * The Th-C start, required exactly when the house declares Th-C: the cooled group's predecessors (Eq1015 cooling carry of
   * this generation, Eq841 Aut_fr,eff, Eq847 relaunch target, Eq1062 counter).
   */
  readonly start: { readonly thc?: { readonly cooling: ResidentialThCCoolingState } };
}

/**
 * REQ-098/096 (+ REQ-093): one heating-only outdoor-air/water heat pump (mono-service, HEATING alone) with its own real type-1
 * group network: the integrated full-group floor (REQ-098) or matched wall radiators (REQ-096), its generation control and
 * unheated-buffer factor, declared once as `installation`, and on radiators its optional same-generation Joule heating backup
 * (REQ-093). Hot water is a separate stored component (a Joule tank or a CET). Th-D executes the physical emission and network
 * and echoes the machine without running it (REQ-098, AMB-061); Th-C runs the machine in the heating slot.
 */
export interface HeatingOnlyAirWaterHeatPumpComponent {
  readonly id: string;
  readonly kind: 'HEATING_ONLY_AIR_WATER_HEAT_PUMP';
  readonly installation: HeatingOnlyAirWaterHydronicInstallationDeclaration;
  /** REQ-093: the radiator system's optional same-generation Joule backup; the underfloor system admits none (REQ-098). */
  readonly heatingBackup?: SharedHpJouleHeatingBackupDeclaration;
  readonly distribution: 'REAL_UNDERFLOOR_HYDRAULIC_TYPE_1' | 'REAL_RADIATOR_HYDRAULIC_TYPE_1';
  /** Each mode's start is required exactly when the house declares that mode. */
  readonly start: {
    readonly thc?: ServiceStart & { readonly heatingHydraulic: NonNullable<ResidentialThCState['heatingHydraulic']> };
    readonly dh?: HeatingOnlyAirWaterThDFloorPredecessor;
  };
}

/**
 * AMB-351: a heat pump on outdoor air that heats the floors with water, and cools them in summer. `installation` describes it as
 * one that only heats, with `cooling` beside it. Hot water is a separate thermodynamic water heater. Th-D keeps the cooling as
 * `coolingLink` and disables it (§13.5.3.1).
 */
export interface ReversibleAirWaterHeatPumpComponent {
  readonly id: string;
  readonly kind: 'REVERSIBLE_AIR_WATER_HEAT_PUMP';
  readonly installation: HeatingOnlyAirWaterHydronicInstallationDeclaration & { readonly cooling: CoolingWithWater };
  readonly distribution: 'REAL_UNDERFLOOR_HYDRAULIC_TYPE_1';
  readonly coolingLink: DhInstalledReversibleAirWaterHpCooling;
  /** Each mode's start is required exactly when the house declares that mode. */
  readonly start: {
    readonly thc?: ServiceStart & { readonly heatingHydraulic: NonNullable<ResidentialThCState['heatingHydraulic']>; readonly cooling: ResidentialThCCoolingState };
    readonly dh?: HeatingOnlyAirWaterThDFloorPredecessor;
  };
}

/**
 * REQ-100: one indoor non-accumulation pellet stove heating the group's A space (and half of B) with its complementary electric
 * emitters (B, bathroom and, when distinct, outside-B O), declared once as `installation`: the complete room inventory, the
 * equivalent emission and the three or four finite heating owners (the stove's wood generation and the Joule generations).
 * Hot water is a separate electric component (instantaneous Joule, a Joule tank or a CET). Th-D and Th-C both run the finite
 * owners from their own mode-owned three-owner start; the Th-C heating slot carries the stove.
 */
export interface PelletStoveWithElectricComplementComponent {
  readonly id: string;
  readonly kind: 'PELLET_STOVE_WITH_ELECTRIC_COMPLEMENT';
  readonly installation: PelletComplementaryHeatingInstallation;
  /** ✅ §8.7.3.3.1 / §8.8.3.1: stoves and Joule devices sit on the id_type 0 fictitious lossless network (Eq873). */
  readonly distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0';
  /** Each mode's start is required exactly when the house declares that mode. */
  readonly start: {
    /** The heating slot's start (the stove's carry and counter) and every owner's own predecessor. */
    readonly thc?: ServiceStart & { readonly pelletHeating: PelletHeatingCheckpoint };
    readonly dh?: PelletHeatingCheckpoint;
  };
}

/** REQ-107: complementary manual log wood and actual regulated A/B principal Joule owners. */
export interface ManualLogStoveWithElectricPrincipalComponent {
  readonly id: string;
  readonly kind: 'MANUAL_LOG_STOVE_WITH_ELECTRIC_PRINCIPAL';
  readonly installation: ManualLogComplementaryHeatingInstallation;
  /** ✅ §8.7.3.3.1 / §8.8.3.1: stoves and Joule devices sit on the id_type 0 fictitious lossless network (Eq873). */
  readonly distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0';
  /** Each mode's start is required exactly when the house declares that mode. */
  readonly start: {
    /** The heating slot's start (the stove's carry and counter) and every owner's own predecessor. */
    readonly thc?: ServiceStart & { readonly manualLogHeating: ManualLogHeatingCheckpoint };
    readonly dh?: ManualLogHeatingCheckpoint;
  };
}


/**
 * REQ-097: the named ordinary Joule emission and its wall radiant towel heater, each with its own actual Joule generator and
 * generation, as one heating installation. Th-D echoes both products and executes the one equivalent group emission;
 * Th-C runs the ordinary generator in the heating slot and the towel generator as the second owned generation. Its scope is
 * an uncooled house with fixed single flow, no fan, and instantaneous Joule hot water.
 */
export interface PairedJouleTowelHeatingComponent {
  readonly id: string;
  readonly kind: 'PAIRED_JOULE_TOWEL_HEATING';
  readonly generators: PairedJouleHeatingInstallation;
  readonly emitter: PairedJouleTowelEmitterInput;
  /** ✅ §8.8.3.1 id_type = 0 « réseau fictif », « sans pertes » (Eqs872/873, Eq920). */
  readonly distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0';
  /** The Th-C start, required exactly when the house declares Th-C: the ordinary generation's start and the towel's own. */
  readonly start: { readonly thc?: ServiceStart & { readonly towelHeating: PairedJouleGenerationPredecessor } };
}

/**
 * REQ-073/076: one separate ECS-only direct-Joule tank in the heated volume (its tank, thermostat, Joule generator, storage
 * secondary network and ECS emitter). Th-D and Th-C both execute the tank; its Th-C predecessor is the tank's own state.
 */
export interface DirectJouleTankHotWaterComponent {
  readonly id: string;
  readonly kind: 'DIRECT_JOULE_TANK_HOT_WATER';
  readonly system: DhDirectJouleTankSystem;
  /** The Th-C start is required exactly when the house declares Th-C. */
  readonly start: { readonly thc?: ServiceStart & { readonly directJouleTank: DhDirectJouleTankCheckpoint } };
}

/**
 * REQ-080–082/095: one separate exterior-air thermodynamic water heater (CET) in the heated volume, with its type 0 tank or
 * its type 1 tank and integrated Joule backup (AMB-066). The backup is part of this machine: it owns the backup generator.
 */
export interface ThermodynamicWaterHeaterComponent {
  readonly id: string;
  readonly kind: 'THERMODYNAMIC_WATER_HEATER';
  readonly system: ThermodynamicWaterHeaterSystem;
  /** The Th-C start is required exactly when the house declares Th-C. */
  readonly start: { readonly thc?: ServiceStart & { readonly thermodynamicWaterHeater: IndirectHpStorageCheckpoint } };
}

/**
 * Th-D and Th-C read one VENTILATION declaration. The component owns the system
 * (extraction mouths, fans and peak duration, and on double flow the REQ-051 exchanger with Is_antigel = 0 and its ducts),
 * the group's direct-exterior air inlets and, on assessed hygro, the full-year assessment. The kinds an equipment kind admits
 * beside it are declared once (`VENTILATION_ADMISSION` in components.ts).
 */
interface VentilationCommon {
  readonly id: string;
  /** Actual direct-exterior inlet characteristic of the group, or their declared absence. */
  readonly airInlets: 'NONE' | ExteriorAirInletsDeclaration;
}
/** REQ-054/AMB-046: fixed residential single-flow extraction, its fan powers and peak duration (the Table 57 election). */
export interface FixedSingleFlowVentilationComponent extends VentilationCommon {
  readonly kind: 'FIXED_SINGLE_FLOW_VENTILATION';
  readonly system: DhSingleFlowExtractionSystem;
}
/** REQ-061: assessed hygro single-flow extraction and the installed assessment applicable to the full evaluated year. */
export interface AssessedHygroSingleFlowVentilationComponent extends VentilationCommon {
  readonly kind: 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION';
  readonly system: DhAssessedHygroExtractionSystem;
  /** Required by Th-C (and by the Th-D gas and stored-hot-water engines); placed in both modes when declared. */
  readonly assessedVentilationYear?: NonNullable<ResidentialThCAnnualInput['assessedVentilationYear']>;
}
/** REQ-051/052: fixed residential double flow with its simplified exchanger (Is_antigel = 0) and duct ambient factor. */
export interface FixedDoubleFlowVentilationComponent extends VentilationCommon {
  readonly kind: 'FIXED_DOUBLE_FLOW_VENTILATION';
  readonly system: DhDoubleFlowSystem;
}
/** AMB-141 to AMB-143: a fixed flow blown in. `airInlets` holds the outlets where the air leaves, crossed outwards. */
export interface FixedSupplyFlowVentilationComponent extends VentilationCommon {
  readonly kind: 'FIXED_SUPPLY_FLOW_VENTILATION';
  readonly system: DhSupplyFlowSystem;
}
export type VentilationComponent = FixedSingleFlowVentilationComponent | AssessedHygroSingleFlowVentilationComponent |
  FixedDoubleFlowVentilationComponent | FixedSupplyFlowVentilationComponent;

/**
 * REQ-055/078. CEILING_FANS supplies Th-D comfortEnhancement, Th-C ceilingFan and the
 * installed use ceilingFans. Declare one type (§8.32.3.1) or a DAY/NIGHT room and fan ensemble
 * (§8.32.3.2.3). Fans never count as cooling (REQ-090). CEILING_FAN_ADMISSION lists eligible systems.
 */
export interface CeilingFanComponent {
  readonly id: string;
  readonly kind: 'CEILING_FAN';
  readonly fan: DhCeilingFanSystem;
}
export interface CeilingFanEnsembleComponent {
  readonly id: string;
  readonly kind: 'CEILING_FAN_ENSEMBLE';
  readonly fan: DhCeilingFanEnsemble;
}
export type InstalledCeilingFanComponent = CeilingFanComponent | CeilingFanEnsembleComponent;
/**
 * REQ-086/087: the building's grid-connected photovoltaic fields, named by LOCAL_PRODUCTION. A production source,
 * not a service of the group: it places the Th-C `photovoltaic` declaration and the installed use `localElectricityProduction`
 * (Th-D reads none), and Cep reads its executed balance for self-consumption. The field is validated independently
 * of the heating emitter because §13.4.3.5 allocates production across the building's electrical uses.
 */
export interface BuildingPhotovoltaicComponent {
  readonly id: string;
  readonly kind: 'BUILDING_PHOTOVOLTAIC';
  readonly installation: BuildingPhotovoltaicInstallation;
}

export type InstallationComponent = DirectJouleHeatingComponent | PairedJouleTowelHeatingComponent | GasCondensingRadiatorHeatingComponent |
  InstantaneousJouleHotWaterComponent | DirectJouleTankHotWaterComponent | ThermodynamicWaterHeaterComponent |
  NaturalGasCondensingCombiBoilerComponent | WoodBoilerComponent | HeatNetworkSubstationComponent | StandaloneGasWaterHeaterComponent |
  SharedAirWaterHeatPumpComponent | ReversibleSharedAirWaterHeatPumpComponent | AirToAirHeatPumpComponent |
  ReversibleAirToAirHeatPumpComponent | IndependentAirToAirCoolerComponent | HeatingOnlyAirWaterHeatPumpComponent | ReversibleAirWaterHeatPumpComponent |
  PelletStoveWithElectricComplementComponent | ManualLogStoveWithElectricPrincipalComponent | VentilationComponent | InstalledCeilingFanComponent | BuildingPhotovoltaicComponent;

/**
 * Exact house keys; the compiler refuses anything else so no undeclared owner reaches the engines.
 * Omitting comfortProfile preserves the published method, including Eqs. 291–292 (REQ-032).
 * The other profiles use our own hypotheses. They apply only to Th-D calculations for individual houses.
 */
export const DH_HOUSE_KEYS = ['inertia', 'siteAltitude', 'floorAboveGround', 'windExposure',
  'bayOpenings', 'numericalStartupSeeds', 'comfortProfile'] as const;
export const THC_HOUSE_KEYS = ['configurationId', 'siteAltitude', 'floorAboveGround', 'windExposure',
  'bayOpenings', 'heatingProgramming', 'heatingScenarioTail', 'seasonalNetworkConnections', 'installedUses', 'initialCheckpoint',
  'comparisonProfile'] as const;
export const THC_HOUSE_CHECKPOINT_KEYS = ['kind', 'origin', 'state', 'seasonHistory'] as const;
/** The group's own Th-C predecessors; equipment stocks belong to components. */
export const THC_HOUSE_STATE_KEYS = ['configurationId', 'buildingId', 'groupId', 'endHour', 'thermal', 'humidity',
  'previousSupply', 'operativeTemperature', 'openingStates', 'shutterHistory', 'recoveredWaterHeat', 'previousWaterDraw',
  'effectiveHeating', 'restartHeatingTarget'] as const;

type DhHouseKeys = typeof DH_HOUSE_KEYS[number];
type ThCHouseKeys = Exclude<typeof THC_HOUSE_KEYS[number], 'initialCheckpoint' | 'installedUses'>;
/** The installed uses the CEILING_FANS and LOCAL_PRODUCTION components select; the house declares the others. */
export const COMPONENT_INSTALLED_USES = ['ceilingFans', 'localElectricityProduction'] as const;

export type ResidentialHouseDhDeclarations = Pick<ResidentialDhExtractionAnnualInput, Exclude<DhHouseKeys, 'numericalStartupSeeds'>> & {
  /** The group's Th-D startup seeds; double flow seeds the supply density too (REQ-051/052, checked by the engine). */
  readonly numericalStartupSeeds: ResidentialDhExtractionAnnualInput['numericalStartupSeeds'] | readonly DhStationaryStartupState[];
};
export type ResidentialHouseThCDeclarations = Pick<ResidentialThCAnnualInput, ThCHouseKeys> & {
  /** Every installed use but the fans' and the local production's, which their components select. */
  readonly installedUses: Omit<ResidentialThCInstalledUses, typeof COMPONENT_INSTALLED_USES[number]>;
  readonly initialCheckpoint: Omit<ResidentialThCCheckpoint, 'state'> & {
    /** Slot engines own both house water-memory fields; the connected machine owns both in its component start. */
    readonly state: Pick<ResidentialThCState, Exclude<typeof THC_HOUSE_STATE_KEYS[number], 'recoveredWaterHeat' | 'previousWaterDraw'>> &
      (Pick<ResidentialThCState, 'recoveredWaterHeat' | 'previousWaterDraw'> |
        { readonly recoveredWaterHeat?: never; readonly previousWaterDraw?: never });
  };
};

/**
 * Everything that is not an installed component (heating, hot water, cooling or ventilation). A mode the house does not
 * declare is not computed: absent `thc` refuses FINAL_ENERGY and Cep, absent `dh` refuses DH and Cep.
 */
export interface ResidentialHouseDeclarations {
  readonly dh?: ResidentialHouseDhDeclarations;
  readonly thc?: ResidentialHouseThCDeclarations;
}

export interface ResidentialInstallationGraph {
  readonly house: ResidentialHouseDeclarations;
  readonly components: readonly InstallationComponent[];
  /**
   * Each group service names the component id that serves it; COOLING is bound only in a cooled group, CEILING_FANS and
   * LOCAL_PRODUCTION only when the house has fans or a photovoltaic field.
   */
  readonly services: Readonly<Record<InstallationService, string>> & Readonly<Partial<Record<OptionalService, string>>>;
}
