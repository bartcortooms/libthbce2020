/**
 * REQ-067 / AMB-060: explicitly declared type0/type1 hydraulic ECS tank charged by a shared HP.
 * REQ-082 / AMB-063: the same four-zone base-only physics for a thermodynamic water heater
 * tank, whose integrated-condenser θaval correction belongs to its generator hour.
 */
import { prepareIntegratedTankJouleBackup, type IntegratedTankJouleBackup } from './indirect-tank-joule-backup.js';
import { prepareTankBoilerBackup, type TankBackupHeat, type TankBoilerBackup } from './tank-boiler-backup.js';
import { INDIRECT_HP_ECS_SETPOINT_C, INITIAL_WATER_C, SHARED_LABEL, WATER_HEAT_CAPACITY, ZONES, recoveredLossShare, storageChecks, withoutRounding } from './tank-checks.js';
import { askedOfHeatingWater, loopAfterDraws, passThroughExchanger, plateExchangerHour, type LastDraw, type PreparedPlateExchanger, type TankExchangerByWhatIsOwed } from './heating-water-tank.js';
import { airAroundGenerationC } from './tank-place.js';
import { prepareTwoTanks, type DrawByTheSecondTank, type SecondTank } from './two-tanks.js';
import { scenarioTime } from '../calendar/conventional-calendar.js';
import { type Celsius, type Kelvin, type WattHours, type Watts, type WattsPerKelvin,
  celsius, celsiusToKelvin, kelvin, kelvinToCelsius, wattHours, watts, wattsPerKelvin } from '../../utils/units.js';
import { hotWaterLitres, type HotWaterLitres, type DhStorageTemperatures } from './dh-joule-storage.js';

/** ✅ Hourly source step. Request Wh / UA W/K uses one hour, not HP runtime. */
/**
 * @source 🔧 Engineering unit representation of the hourly method step (§5.21.1, A9723): 1 hour.
 * AMB-060 adopts the capped 2012-continuity exchanger convention; it is not a printed 2020 formula.
 * This duration does not select compressor runtime or invent missing charge UA.
 */
const TIMESTEP_HOURS = 1;
/** ✅ §9.14 Eq1950, type0 four-zone direct draw. */
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §9.14.3.1.7 (A42925–42931): Nb_iter_vp=4 for base-only type 0 (also source type 3).
 * Dimensionless loop count; integrated type 1 uses its separate f_aux-dependent Eq 1950, not this fixed count.
 */
const MAX_DRAW_ITERATIONS = 4;
/** AMB-645: the tank gives water until its top is too cool. Each pass cools it, so this number only keeps the loop finite. */
const PASSES_UNTIL_COOL = 1000;
export { INDIRECT_HP_ECS_SETPOINT_C, SHARED_LABEL };

export interface IndirectHpStorageOwner {
  readonly assemblyId: string;
  readonly tankId: string;
  readonly groupId: string;
  readonly generationId: string;
  readonly generatorId: string;
}
/** 🔧 AMB-060: explicitly elected 2012 Eq1497 continuity, or attributable actual positive UA. */
export type SharedChargeExchangerDeclaration =
  { readonly kind: 'ACTUAL'; readonly transferCoefficient: WattsPerKelvin; readonly source: string;
    readonly relativeHeight: number } |
  { readonly kind: 'SOURCE_CONVENTIONAL_6V'; readonly transferCoefficient?: never; readonly source?: never;
    readonly relativeHeight: number };
export class SharedChargeExchangerInputError extends Error {
  constructor(readonly code: 'MISSING_INPUT' | 'INVALID_DECLARATION', readonly field: string, message: string) {
    super(`Shared charge exchanger ${field}: ${message}`); this.name = 'SharedChargeExchangerInputError';
  }
}
/** One closed declaration resolver; litre-based Eq1497 slope6/intercept0, no clipping or status uplift. */
export function resolveSharedChargeExchanger(declaration: unknown, volumeLitres: unknown) {
  const fail = (field: string, message: string, code: 'MISSING_INPUT' | 'INVALID_DECLARATION' = 'INVALID_DECLARATION'): never => {
    throw new SharedChargeExchangerInputError(code, field, message);
  };
  if (!declaration || typeof declaration !== 'object' || Array.isArray(declaration))
    return fail('chargeExchanger', 'an explicit ACTUAL or SOURCE_CONVENTIONAL_6V declaration is required.', 'MISSING_INPUT');
  if (!Object.hasOwn(declaration, 'kind')) return fail('chargeExchanger.kind', 'own explicit choice is required.', 'MISSING_INPUT');
  const choice = declaration as Record<string, unknown>;
  if (choice.kind !== 'ACTUAL' && choice.kind !== 'SOURCE_CONVENTIONAL_6V')
    return fail('chargeExchanger.kind', 'only ACTUAL or SOURCE_CONVENTIONAL_6V is admitted.');
  const allowed = choice.kind === 'ACTUAL' ? ['kind', 'relativeHeight', 'transferCoefficient', 'source'] : ['kind', 'relativeHeight'];
  for (const key of Reflect.ownKeys(declaration)) if (typeof key !== 'string' || !allowed.includes(key))
    return fail(`chargeExchanger.${String(key)}`, 'not declarable on the selected charge-UA arm.');
  for (const key of allowed) if (!Object.hasOwn(declaration, key))
    return fail(`chargeExchanger.${key}`, 'an own explicit operand is required.', 'MISSING_INPUT');
  if (typeof choice.relativeHeight !== 'number' || !Number.isFinite(choice.relativeHeight) || choice.relativeHeight < 0 || choice.relativeHeight > 1)
    return fail('chargeExchanger.relativeHeight', 'must be finite in [0,1]; zero is valid.');
  if (typeof volumeLitres !== 'number' || !Number.isFinite(volumeLitres) || volumeLitres <= 0)
    return fail('volume', 'actual tank litres must be finite and positive.');
  if (choice.kind === 'ACTUAL' && (typeof choice.source !== 'string' || !choice.source.trim()))
    return fail('chargeExchanger.source', 'actual UA requires an attributable reference, not a product-status penalty.');
  // 🔧 AMB-060 carries Th-BCE2012 §11.12.3.2.3 Eq1497: slope6 W/(K.L), intercept0.
  // No cap on actual litres, certificate or standing-loss status multiplier.
  const effectiveUa = choice.kind === 'ACTUAL' ? choice.transferCoefficient : 6 * volumeLitres;
  if (typeof effectiveUa !== 'number' || !Number.isFinite(effectiveUa) || effectiveUa <= 0)
    return fail('chargeExchanger.transferCoefficient', 'effective charge UA must be finite and positive.');
  return Object.freeze({ choice: choice.kind, volumeLitres: hotWaterLitres(volumeLitres), relativeHeight: choice.relativeHeight,
    effectiveUa: wattsPerKelvin(effectiveUa), source: choice.kind === 'ACTUAL' ? choice.source as string :
      'AMB-060: Th-BCE 2012 §11.12.3.2.3 Eq. 1497 (6 W/(K.L)), engineering convention outside the printed 2020 method and certified data' });
}
export type SharedChargeExchangerProvenance = ReturnType<typeof resolveSharedChargeExchanger>;
/** @source 🔧 AMB-060. Diagnostic label for the Th-BCE 2012 continuity convention. */
export const SHARED_CHARGE_TEMPERATURE_CONVENTION = 'AMB-060:2012_CONTINUITY_CAPPED_UNCORRECTED_VIEW' as const;

interface IndirectHpStorageBase extends IndirectHpStorageOwner {
  readonly kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK';
  readonly productionType: 0;
  readonly storageService: 'ECS_ONLY';
  readonly backup: 'NONE';
  readonly connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER';
  readonly volume: HotWaterLitres;
  readonly maximumTemperature: Kelvin;
  /** Explicit charge-UA choice, independent of standing-loss UA and coil height. */
  readonly chargeExchanger: SharedChargeExchangerDeclaration;
  readonly controller: {
    readonly baseSensorZone: 1 | 2 | 3 | 4;
    readonly programming: 'PERMANENT' | 'NIGHT_ONLY' | 'DAY_ONLY';
    readonly hysteresis: { readonly status: 'ENTERED'; readonly kelvin: number } |
      { readonly status: 'SOURCE_DEFAULT_2K' };
  };
  /** Tank/base sit at their generation position, §9.14.3.1.3. */
  readonly position: { readonly kind: 'HEATED_VOLUME'
    /** AMB-367: the part of what this tank loses that counts for the rooms of its group. It is 1 unless its generation also serves other groups (Eqs. 988 and 2362), and can then be more. */
    readonly lossShare?: number } |
    { readonly kind: 'OUTSIDE_HEATED_VOLUME'; readonly bufferThermalCoefficient: number };
}
/** A measured loss needs raw UA; the elected source default forbids one. */
export type StandingLossDeclaration =
  { readonly standingLossStatus: 'CERTIFIED' | 'JUSTIFIED'; readonly standingLossCoefficient: WattsPerKelvin } |
  { readonly standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK'; readonly standingLossCoefficient?: never };
export type IndirectHpStorageSystem = (IndirectHpStorageBase | (Omit<IndirectHpStorageBase, 'kind' | 'productionType' | 'backup'> & ({
  readonly kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE';
  readonly productionType: 1;
  readonly backup: IntegratedTankJouleBackup;
} | {
  /** AMB-227: the boiler of `boilerBackup` also warms the tank. */
  readonly kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_BOILER_BACKUP';
  readonly productionType: 1;
  readonly backup: TankBoilerBackup;
} | {
  /** AMB-282: the boiler of `boilerBackup` warms a second tank, from which the hot water leaves. */
  readonly kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_SECOND_TANK';
  readonly productionType: 2;
  readonly backup: SecondTank;
}))) & StandingLossDeclaration;
/**
 * REQ-082: the integrated tank of an exterior-air thermodynamic water heater (CET).
 * §9.22.1 models it as « un ballon de stockage avec ses propres paramètres, et le générateur
 * thermodynamique et un échangeur » ; the condenser sits in zone z_base = 1 (Eq1947) at the
 * declared §9.9.3.2.4 height (IdCET imposes h_rel_ech_base = 0, A 47125).
 */
type ThermodynamicWaterHeaterStorageBase = IndirectHpStorageOwner & {
  readonly kind: 'BASE_ONLY_THERMODYNAMIC_WATER_HEATER_TANK';
  readonly productionType: 0;
  readonly storageService: 'ECS_ONLY';
  readonly backup: 'NONE';
  readonly connection: 'INTEGRATED_CONDENSER';
  readonly volume: HotWaterLitres;
  readonly maximumTemperature: Kelvin;
  readonly condenser: { readonly relativeHeight: number };
  readonly controller: IndirectHpStorageBase['controller'];
  readonly position: IndirectHpStorageBase['position'];
};
/** REQ-095 / AMB-066 T1: IdCET characterises the base; an integrated element is declared separately. */
export type ThermodynamicWaterHeaterStorageSystem = (ThermodynamicWaterHeaterStorageBase |
  (Omit<ThermodynamicWaterHeaterStorageBase, 'kind' | 'productionType' | 'backup'> & {
    readonly kind: 'THERMODYNAMIC_WATER_HEATER_TANK_WITH_INTEGRATED_JOULE';
    readonly productionType: 1;
    readonly backup: IntegratedTankJouleBackup;
  })) & StandingLossDeclaration;
export interface IndirectHpStorageCheckpoint extends IndirectHpStorageOwner {
  readonly endHour: number;
  readonly temperatures: DhStorageTemperatures;
  /** Only with a second tank (AMB-282). */
  readonly secondTemperatures?: DhStorageTemperatures;
  /** Sensor at h−2 for Eq1813; the four temperatures are h−1. */
  readonly olderSensorTemperature: Kelvin;
  /** REQ-094: the backup has its own sensor history, never the base sensor. */
  readonly olderBackupSensorTemperature?: Kelvin;
  readonly previousSensorLoss: Watts;
  readonly unservedDrawCarry: WattHours;
  readonly previousDrawOccurred: boolean;
  readonly reportEventCount: number;
  readonly belowSetpointHours: number;
  /** AMB-290: present once the tank has stayed below its set temperature for more than 168 hours in a row. It stays for the rest of the year. */
  readonly setpointAlert?: true;
  readonly recoveredForNextHour: { readonly convective: Watts; readonly radiative: Watts };
  readonly origin: 'CONVENTIONAL_START' | 'CALCULATED_SUCCESSOR' | 'CALLER_AUTHORED';
  /** Only a tank of heating water (AMB-499): its last draw, and for how many hours on end it has owed heat. */
  readonly heatingWater?: { readonly lastDraw: LastDraw; readonly owedHours: number; /** AMB-645: the part of the heat owed that is for the loop. */ readonly owedToLoopWh?: number };
  /** AMB-645: the most that the heat pumps of the tank could give in this hour, at the water and the air that they had. */
  readonly mostOfHeatPumpsWh?: number;
  /** Only with several sorts of water heaters in the group: one tank of each other sort (AMB-193). */
  readonly others?: readonly IndirectHpStorageCheckpoint[];
}
export interface IndirectHpStoragePlanInput extends IndirectHpStorageOwner {
  readonly endHour: number;
  readonly previous: IndirectHpStorageCheckpoint;
  readonly ambient: Kelvin;
  readonly enteringWater: Kelvin;
  readonly downstreamTarget: Kelvin;
  /** Actual demand occurrence for §9.7 next-hour distribution history, even if the tank cannot serve it. */
  readonly drawOccurred: boolean;
  /** Actual §9.6 demand plus §9.7 secondary loss; no carry included here. */
  readonly freshDrawRequest: WattHours;
  /** Only for a tank of heating water (AMB-499): the water of 40 °C at the taps, and the heat for the loop in `freshDrawRequest`, all of one tank. */
  readonly drawsOfHeatingWater?: { readonly tapLitres: number; readonly loopWh: number; readonly loopReturnC: number };
}
export interface IndirectHpStorageDrawIteration {
  readonly iteration: number;
  readonly hotWaterDraw: HotWaterLitres;
  readonly deliveredEnergy: WattHours;
  readonly remainingEnergy: WattHours;
  readonly temperatures: DhStorageTemperatures;
  readonly capRemovedEnergy: WattHours;
}
export interface IndirectHpStoragePlan {
  readonly owner: IndirectHpStorageOwner;
  readonly endHour: number;
  readonly drawOccurred: boolean;
  readonly previous: IndirectHpStorageCheckpoint;
  readonly ambient: Kelvin;
  readonly previousTemperatures: DhStorageTemperatures;
  readonly postDrawTemperatures: DhStorageTemperatures;
  /** Only with a second tank (AMB-282). The other temperatures and losses by zone are those of the first. */
  readonly second?: { readonly postDrawTemperatures: DhStorageTemperatures; readonly standingLossByZone: readonly number[] };
  readonly iterations: readonly IndirectHpStorageDrawIteration[];
  readonly hotWaterDraw: HotWaterLitres;
  readonly freshDrawRequest: WattHours;
  readonly drawRequestIncludingCarry: WattHours;
  readonly deliveredDrawEnergy: WattHours;
  readonly unservedDrawEnergy: WattHours;
  readonly standingLossByZone: readonly [Watts, Watts, Watts, Watts];
  readonly standingLoss: Watts;
  readonly standingLossEnergy: WattHours;
  readonly controller: { readonly programmingEligible: boolean; readonly eq1813: boolean;
    readonly eq1814: boolean; readonly active: boolean; readonly hysteresisK: number };
  readonly currentControllerChargeRequest: WattHours;
  readonly exchangerViewC: Celsius;
  readonly capRemovedDuringDraw: WattHours;
  /** Only for a tank of heating water (AMB-499). `densityWh` is what the tank gives more than the exchanger takes, because their tables count another density of water. */
  readonly heatingWater?: { readonly pumpWh: number; readonly densityWh: number; readonly lastDraw: LastDraw; readonly owedHours: number; readonly owedToLoopWh?: number };
}

/**
 * @source 🔧 Engineering diagnostic label for the thermodynamic water-heater tank; unitless error text.
 * No physical operand, certified product, source-mandated identifier or default is supplied by this spelling.
 */
export const CET_STORAGE_LABEL = 'Thermodynamic water heater storage';
const { finite, nonnegative } = storageChecks(SHARED_LABEL);

/** ✅ §8.17.3.5.8 and §9.14.3.1.3. Th-D heating flag comes from AMB-060's scoped effective-hour bridge. */
export function indirectHpStorageAmbient(system: IndirectHpStorageSystem, flags: {
  readonly heatingAuthorized: boolean; readonly coolingAuthorized: boolean; readonly outdoorAirC: Celsius;
}): Kelvin {
  if (!system || !system.position || typeof flags?.heatingAuthorized !== 'boolean' || typeof flags.coolingAuthorized !== 'boolean') {
    throw new Error('Indirect HP storage ambient requires actual generation position and heating/cooling flags.');
  }
  celsius(flags.outdoorAirC);
  finite(flags.outdoorAirC, 'outdoor air');
  const seasonalIndoor = airAroundGenerationC({ heating: flags.heatingAuthorized, cooling: flags.coolingAuthorized });
  if (system.position.kind === 'HEATED_VOLUME') return celsiusToKelvin(celsius(seasonalIndoor));
  if (system.position.kind !== 'OUTSIDE_HEATED_VOLUME') throw new Error('Indirect HP storage requires actual generation position.');
  const b = system.position.bufferThermalCoefficient;
  if (!Number.isFinite(b) || b < 0 || b > 1) throw new Error('Indirect HP storage outside position requires explicit buffer thermal coefficient in [0,1].');
  return celsiusToKelvin(celsius(b * flags.outdoorAirC + (1 - b) * seasonalIndoor));
}

/** ✅ Annexe III §9.9.3.1 Table281 (Vtot litres), Table282 OTHER-TANK and Eqs1766–1768. */
export function resolveIndirectHpStandingLoss(system: StandingLossDeclaration & { readonly volume: HotWaterLitres },
  label: string) {
  const { finite, nonnegative, positive } = storageChecks(label);
  const volumeLitres = positive(system.volume, 'actual tank litres');
  if (system.standingLossStatus === 'SOURCE_DEFAULT_OTHER_TANK') {
    if (system.standingLossCoefficient !== undefined) {
      throw new Error('Table282 OTHER-TANK default cannot also declare a measured standing-loss UA.');
    }
    const dailyLossKwh = finite(.189 * volumeLitres ** .55, 'Table282 other-tank Qpr');
    const effectiveUa = nonnegative(dailyLossKwh * 1000 / (45 * 24), 'effective standing-loss UA');
    return Object.freeze({ status: system.standingLossStatus, volumeLitres: hotWaterLitres(volumeLitres),
      dailyLossKwh, effectiveUa: wattsPerKelvin(effectiveUa),
      source: 'Annexe III §9.9.3.1 Table281/282 OTHER-TANK and Eq1768' as const });
  }
  if (system.standingLossStatus !== 'CERTIFIED' && system.standingLossStatus !== 'JUSTIFIED') {
    throw new Error(`${label} requires CERTIFIED, JUSTIFIED or elected SOURCE_DEFAULT_OTHER_TANK standing-loss status.`);
  }
  const rawUa = nonnegative(system.standingLossCoefficient, 'standing-loss UA');
  const effectiveUa = nonnegative(rawUa * (system.standingLossStatus === 'JUSTIFIED' ? 1.1 : 1),
    'effective standing-loss UA');
  return Object.freeze({ status: system.standingLossStatus, volumeLitres: hotWaterLitres(volumeLitres),
    rawUa: wattsPerKelvin(rawUa), effectiveUa: wattsPerKelvin(effectiveUa),
    source: system.standingLossStatus === 'JUSTIFIED' ? 'Annexe III §9.9.3.1 Eq1767' as const :
      'Annexe III §9.9.3.1 Eq1766' as const });
}

/** An indirect tank requires declared product data and explicit backup configuration. */
export function prepareIndirectHpStorage(system: IndirectHpStorageSystem, secondTankDraw?: DrawByTheSecondTank, exchanger?: PreparedPlateExchanger, tankExchanger?: TankExchangerByWhatIsOwed) {
  if (!system || !((system.kind === 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK' && system.productionType === 0 && system.backup === 'NONE') ||
      ((system.kind === 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE' || system.kind === 'INDIRECT_SHARED_HP_ECS_TANK_WITH_BOILER_BACKUP') &&
        system.productionType === 1 && typeof system.backup === 'object') ||
      (system.kind === 'INDIRECT_SHARED_HP_ECS_TANK_WITH_SECOND_TANK' && system.productionType === 2 && system.backup?.kind === 'SECOND_TANK_WITH_BOILER')) ||
      system.storageService !== 'ECS_ONLY' ||
      system.connection !== 'LOWER_INDIRECT_CHARGE_EXCHANGER') {
    throw new Error('Indirect HP storage supports explicit type0, type1 or type2 ECS-only lower-exchanger assemblies.');
  }
  if (system.productionType === 1) {
    const keys = ['kind', 'productionType', 'storageService', 'backup', 'connection', 'volume', 'maximumTemperature',
      'chargeExchanger', 'controller', 'position', 'standingLossStatus', 'standingLossCoefficient',
      'assemblyId', 'tankId', 'groupId', 'generationId', 'generatorId'];
    for (const key of Object.keys(system)) if (!keys.includes(key)) throw new Error(`Indirect HP type1 tank.${key} is not declarable; setpoints are fixed at55°C.`);
    if (!system.controller || !system.chargeExchanger || !system.position) throw new Error('Indirect HP type1 tank requires controller, exchanger and position.');
    for (const [path, value, allowed] of [
      ['position', system.position, system.position.kind === 'HEATED_VOLUME' ? ['kind', 'lossShare'] : ['kind', 'bufferThermalCoefficient']],
      ['controller.hysteresis', system.controller.hysteresis, system.controller.hysteresis?.status === 'ENTERED' ? ['status', 'kelvin'] : ['status']],
    ] as const) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Indirect HP type1 ${path} requires a declaration.`);
      for (const key of Object.keys(value)) if (!(allowed as readonly string[]).includes(key)) throw new Error(`Indirect HP type1 ${path}.${key} is not declarable.`);
    }
    for (const key of Object.keys(system.controller)) if (!['baseSensorZone', 'programming', 'hysteresis'].includes(key)) {
      throw new Error(`Indirect HP type1 controller.${key} is not declarable; setpoints are fixed at55°C.`);
    }
  }
  if (exchanger !== undefined && system.productionType === 2) throw new Error('An exchanger for hot water behind two tanks is not calculated.');
  const chargeExchanger = resolveSharedChargeExchanger(system.chargeExchanger, system.volume);
  const chargeUa = chargeExchanger.effectiveUa;
  const storage = system.productionType === 2 ? prepareTwoTanks(system, secondTankDraw) : prepareBaseOnlyEcsStorage(system, chargeExchanger.relativeHeight,
    { label: SHARED_LABEL, height: 'base coil relative height', heightRange: 'coil height' },
    system.productionType === 1 ? preparedBackupOf(system) : null, exchanger, tankExchanger);
  return Object.freeze({ ...storage.common, chargeTransferCoefficient: wattsPerKelvin(chargeUa),
    chargeExchanger, temperatureConvention: SHARED_CHARGE_TEMPERATURE_CONVENTION,
    chargeTemperature: (plan: IndirectHpStoragePlan, fullLoadPowerPerMachine: Watts, identicalMachines: number) => {
      storage.requireOwnedPlan(plan);
      const power = nonnegative(fullLoadPowerPerMachine, 'uncorrected-view full-load power per machine');
      if (!Number.isSafeInteger(identicalMachines) || identicalMachines < 1) throw new Error('Shared charge cap requires actual positive integer machine count.');
      // 🔧 AMB-060. The Th-BCE 2012 Eq. 1496 cap affects only ΔT. Keep the controller request intact.
      const cappedCorrectionEnergy = nonnegative(Math.min(plan.currentControllerChargeRequest, power * identicalMachines * TIMESTEP_HOURS), 'capped correction energy');
      // Add in kelvin before converting to Celsius. Only the numerator is capped.
      const viewKelvin = celsiusToKelvin(plan.exchangerViewC);
      const downstreamWaterC = kelvinToCelsius(kelvin(finite(viewKelvin + cappedCorrectionEnergy /
        (chargeUa * TIMESTEP_HOURS), 'capped HP downstream temperature')));
      return Object.freeze({ convention: SHARED_CHARGE_TEMPERATURE_CONVENTION, exchangerViewC: plan.exchangerViewC,
        downstreamWaterC, controllerRequest: plan.currentControllerChargeRequest, fullLoadPowerPerMachine, identicalMachines,
        cappedCorrectionEnergy: wattHours(cappedCorrectionEnergy), chargeExchanger });
    },
    position: storage.position, ambientFor: (flags: Parameters<typeof indirectHpStorageAmbient>[1]) =>
      indirectHpStorageAmbient({ ...system, position: storage.position }, flags),
    initialCheckpoint: storage.initialCheckpoint,
    planHour: storage.planHour as (input: IndirectHpStoragePlanInput) => IndirectHpStoragePlan,
    finishHour: storage.finishHour as (plan: IndirectHpStoragePlan, suppliedBaseHeat: WattHours,
      unservedGeneratorCharge: WattHours, heatOfBoiler?: TankBackupHeat) => ReturnType<typeof storage.finishHour> });
}

/** The second heater of a tank, with its own exchanger if that is a boiler. */
function preparedBackupOf(system: Extract<IndirectHpStorageSystem, { productionType: 1 }>) {
  if (system.kind === 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE') return prepareIntegratedTankJouleBackup(system.backup, system.generatorId);
  const { effectiveUa, relativeHeight } = resolveSharedChargeExchanger(system.backup.chargeExchanger, system.volume);
  return Object.freeze({ ...prepareTankBoilerBackup(system.backup, system.generatorId), effectiveUa, relativeHeight });
}

/** REQ-082: a CET tank plan carries no θaval; AMB-063's condenser correction needs the generator's Pmax. */
export type ThermodynamicWaterHeaterStoragePlan = IndirectHpStoragePlan;

/** Preserve the offending tank field for callers of the expanded declaration API. */
export class CetTankFieldError extends Error {
  constructor(readonly field: string, message: string) {
    super(`CET tank.${field} ${message}`);
  }
}

/** REQ-082 / REQ-095: closed type0/type1 integrated-condenser CET tanks; no charge-coil UA. */
export function prepareThermodynamicWaterHeaterStorage(system: ThermodynamicWaterHeaterStorageSystem) {
  if (!system || !((system.kind === 'BASE_ONLY_THERMODYNAMIC_WATER_HEATER_TANK' && system.productionType === 0 && system.backup === 'NONE') ||
      (system.kind === 'THERMODYNAMIC_WATER_HEATER_TANK_WITH_INTEGRATED_JOULE' && system.productionType === 1 && typeof system.backup === 'object')) ||
      system.storageService !== 'ECS_ONLY' ||
      system.connection !== 'INTEGRATED_CONDENSER') {
    throw new Error('REQ-095 / AMB-066: thermodynamic water heater storage requires explicit type0/NONE or type1/integrated-Joule ECS-only condenser declarations.');
  }
  if (Object.hasOwn(system, 'chargeExchanger')) {
    throw new CetTankFieldError('chargeExchanger', 'is not declarable. AMB-063 owns the condenser correction.');
  }
  // Eq1948 fixes the ECS setpoint for both production types. No caller-supplied override.
  const allowed = ['kind', 'productionType', 'storageService', 'backup', 'connection', 'volume', 'maximumTemperature',
    'condenser', 'controller', 'position', 'standingLossStatus', 'standingLossCoefficient',
    'assemblyId', 'tankId', 'groupId', 'generationId', 'generatorId'];
  for (const key of Object.keys(system)) if (!allowed.includes(key))
    throw new CetTankFieldError(key, 'is not declarable.');
  for (const [path, value, keys] of [
    ['condenser', system.condenser, ['relativeHeight']], ['position', system.position,
      system.position?.kind === 'OUTSIDE_HEATED_VOLUME' ? ['kind', 'bufferThermalCoefficient'] : system.position?.lossShare === undefined ? ['kind'] : ['kind', 'lossShare']],
    ['controller', system.controller, ['baseSensorZone', 'programming', 'hysteresis']],
    ['controller.hysteresis', system.controller?.hysteresis,
      system.controller?.hysteresis?.status === 'ENTERED' ? ['status', 'kelvin'] : ['status']],
  ] as const) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new CetTankFieldError(path, 'requires an explicit declaration.');
    for (const key of Object.keys(value)) if (!(keys as readonly string[]).includes(key))
      throw new CetTankFieldError(`${path}.${key}`, 'is not declarable.');
    for (const key of keys) if (!Object.hasOwn(value, key))
      throw new CetTankFieldError(`${path}.${key}`, 'is required.');
  }
  if (typeof system.condenser?.relativeHeight !== 'number') {
    throw new Error('Thermodynamic water heater storage requires the declared condenser relative height (IdCET h_rel_ech_base).');
  }
  const storage = prepareBaseOnlyEcsStorage(system, system.condenser.relativeHeight,
    { label: CET_STORAGE_LABEL, height: 'condenser relative height', heightRange: 'condenser height' },
    system.productionType === 1 ? prepareIntegratedTankJouleBackup(system.backup, system.generatorId) : null);
  return Object.freeze({ ...storage.common, position: storage.position,
    initialCheckpoint: storage.initialCheckpoint,
    planHour: storage.planHour as (input: IndirectHpStoragePlanInput) => ThermodynamicWaterHeaterStoragePlan,
    finishHour: storage.finishHour as (plan: ThermodynamicWaterHeaterStoragePlan, suppliedBaseHeat: WattHours,
      unservedGeneratorCharge: WattHours) => ReturnType<typeof storage.finishHour> });
}

type BaseOnlyEcsStorageCore = IndirectHpStorageOwner & StandingLossDeclaration & {
  readonly volume: HotWaterLitres;
  readonly maximumTemperature: Kelvin;
  readonly controller: IndirectHpStorageBase['controller'];
  readonly position: IndirectHpStorageBase['position'];
};

/** ✅ §9.14 Eqs. 1810–1812: the legal hour in which a tank generator may run. The text prints selector 1 twice; night comes first. */
export function programmingAllows(programming: 'PERMANENT' | 'NIGHT_ONLY' | 'DAY_ONLY', legalHour: number): boolean {
  if (programming === 'NIGHT_ONLY') return legalHour > 23 || legalHour < 5;
  return programming === 'PERMANENT' || (legalHour > 10 && legalHour < 17);
}
/** Shared four-zone physics; each actual generator hour owns its distinct charge correction. */
function prepareBaseOnlyEcsStorage(system: BaseOnlyEcsStorageCore, declaredRelativeHeight: number,
  labels: { readonly label: string; readonly height: string; readonly heightRange: string },
  backup: ReturnType<typeof prepareIntegratedTankJouleBackup> | ReturnType<typeof preparedBackupOf> | null, exchanger?: PreparedPlateExchanger, tankExchanger?: TankExchangerByWhatIsOwed) {
  const { label } = labels;
  const { finite, nonnegative, positive, requireTemperature, fourTemperatures, identity, mixAndCap } = storageChecks(label);
  for (const key of ['assemblyId', 'tankId', 'groupId', 'generationId', 'generatorId'] as const) {
    if (typeof system[key] !== 'string' || !system[key].trim()) throw new Error(`${label} requires ${key}.`);
  }
  // Eq. 1875: the zones of a tank of heating water are equal, so another part for the second heater is not calculated.
  if (exchanger !== undefined && backup !== null && backup.fraction !== .5) throw new Error(`${label}: the second heater of a tank of heating water warms half of it.`);
  const setpointC = exchanger?.setpointC ?? INDIRECT_HP_ECS_SETPOINT_C;
  const owner: IndirectHpStorageOwner = Object.freeze({ assemblyId: system.assemblyId, tankId: system.tankId,
    groupId: system.groupId, generationId: system.generationId, generatorId: system.generatorId });
  const volume = positive(system.volume, 'actual tank litres');
  const zoneVolume = positive(volume / ZONES, 'zone litres');
  const zoneCapacity = positive(zoneVolume * WATER_HEAT_CAPACITY, 'zone Wh/K');
  // REQ-094 ✅ A:40331, Eq1769, Eq1950: unequal type1 zones and minimum-volume draw steps.
  const zoneVolumes = backup === null ? [zoneVolume, zoneVolume, zoneVolume, zoneVolume] :
    [(1 - backup.fraction) * volume / 2, (1 - backup.fraction) * volume / 2, backup.fraction * volume / 2, backup.fraction * volume / 2];
  const capacities = zoneVolumes.map(v => positive(v * WATER_HEAT_CAPACITY, 'zone Wh/K'));
  const minimumZoneVolume = Math.min(...zoneVolumes);
  const drawIterations = backup === null ? MAX_DRAW_ITERATIONS : Math.floor(2 / Math.min(backup.fraction, 1 - backup.fraction));
  const mix = (values: readonly number[]) => {
    if (backup === null || backup.fraction === .5) return mixAndCap(values, maximum, zoneCapacity);
    const reference = celsiusToKelvin(celsius(setpointC));
    const blocks: { mean: number; volume: number; capacity: number; count: number }[] = [];
    for (let z = 0; z < ZONES; z++) {
      blocks.push({ mean: finite(values[z], 'pre-mix temperature'), volume: zoneVolumes[z], capacity: capacities[z], count: 1 });
      while (blocks.length > 1 && blocks[blocks.length - 2].mean > blocks[blocks.length - 1].mean) {
        const right = blocks.pop()!; const left = blocks.pop()!; const capacity = left.capacity + right.capacity;
        const mixedVolume = left.volume + right.volume;
        // ✅ Eq1778 uses actual V weights; rho*c cancels. Centering on Eq1948 is an arithmetic identity,
        // not a thermostat tolerance or a forced target; stratified/partial/hot/capped fields stay actual.
        blocks.push({ mean: finite(reference + ((left.mean - reference) * left.volume +
          (right.mean - reference) * right.volume) / mixedVolume, 'weighted mixed temperature'),
          volume: mixedVolume, capacity, count: left.count + right.count });
      }
    }
    const temperatures: number[] = []; let capRemoved = 0;
    for (const block of blocks) {
      const capped = Math.min(block.mean, maximum); capRemoved += (block.mean - capped) * block.capacity;
      for (let i = 0; i < block.count; i++) temperatures.push(capped);
    }
    return { temperatures: fourTemperatures(temperatures), capRemoved: finite(capRemoved, 'cap sink') };
  };
  const maximum = requireTemperature(system.maximumTemperature, 'maximum temperature');
  const maximumC = kelvinToCelsius(maximum);
  if (maximumC < 0 || maximumC > 100) {
    throw new Error(`${label} maximum must be an explicit product temperature within0..100°C.`);
  }
  const standingLoss = resolveIndirectHpStandingLoss(system, label);
  const standingLossCoefficient = standingLoss.effectiveUa;
  const relativeHeight = finite(declaredRelativeHeight, labels.height);
  if (relativeHeight < 0 || relativeHeight > 1) throw new Error(`${label} ${labels.heightRange} must be in [0,1].`);
  const sensor = system.controller?.baseSensorZone;
  if (!Number.isInteger(sensor) || sensor! < 1 || sensor! > 4) throw new Error(`${label} requires base thermostat sensor zone1..4.`);
  const programming = system.controller.programming;
  if (programming !== 'PERMANENT' && programming !== 'NIGHT_ONLY' && programming !== 'DAY_ONLY') {
    throw new Error(`${label} requires explicit base thermostat programming.`);
  }
  const hysteresis = system.controller.hysteresis;
  if (!hysteresis || (hysteresis.status !== 'ENTERED' && hysteresis.status !== 'SOURCE_DEFAULT_2K')) {
    throw new Error(`${label} requires entered or explicit source-default hysteresis status.`);
  }
  const hysteresisK = hysteresis.status === 'SOURCE_DEFAULT_2K' ? 2 : finite(hysteresis.kelvin, 'entered hysteresis');
  if (hysteresisK < 0 || hysteresisK > 20) throw new Error(`${label} hysteresis must be in [0,20]K.`);
  if (system.position?.kind !== 'HEATED_VOLUME' && system.position?.kind !== 'OUTSIDE_HEATED_VOLUME') {
    throw new Error(`${label} requires actual generation position.`);
  }
  const position = Object.freeze({ ...system.position });
  const recoveredEach = recoveredLossShare(position);
  if (system.position.kind === 'OUTSIDE_HEATED_VOLUME') indirectHpStorageAmbient(system as IndirectHpStorageSystem, {
    heatingAuthorized: false, coolingAuthorized: false, outdoorAirC: celsius(20),
  });
  const zoneLossUa = finite(standingLossCoefficient / ZONES, 'effective zone standing-loss UA');
  const zoneLossUas = backup === null ? [zoneLossUa, zoneLossUa, zoneLossUa, zoneLossUa] :
    zoneVolumes.map(v => finite(standingLossCoefficient * v / volume, 'effective zone standing-loss UA'));
  const authoredPlans = new WeakSet<object>();

  const initialCheckpoint = (firstAmbient: Kelvin): IndirectHpStorageCheckpoint => {
    const ambient = requireTemperature(firstAmbient, 'first generation ambient');
    const initial = celsiusToKelvin(celsius(INITIAL_WATER_C));
    const initialLoss = finite(zoneLossUas[sensor! - 1] * (initial - ambient), 'startup sensor standing loss');
    // AMB-316: the tank was already at 50 °C in the hour before the year. The tank behind a gas boiler does not use this heat.
    const recovered = finite(recoveredEach === 0 ? 0 : recoveredEach * standingLossCoefficient * (initial - ambient), 'startup recoverable standing loss');
    return Object.freeze({ ...owner, endHour: 0, temperatures: fourTemperatures([initial, initial, initial, initial]),
      olderSensorTemperature: initial, ...(backup === null ? {} : { olderBackupSensorTemperature: initial }), previousSensorLoss: watts(initialLoss), unservedDrawCarry: wattHours(0),
      previousDrawOccurred: false, reportEventCount: 0,
      belowSetpointHours: 0, recoveredForNextHour: Object.freeze({ convective: watts(recovered), radiative: watts(recovered) }),
      origin: 'CONVENTIONAL_START' as const });
  };

  /**
   * ✅ §9.9 Eqs. 1781–1785: the mean of the temperatures before the hour and after the draws, over the height of an exchanger from the bottom
   * of its zone up. A height of 0 is the case of an exchanger in one zone, never a missing one.
   */
  const exchangerView = (before: DhStorageTemperatures, after: DhStorageTemperatures, zone: 1 | 2 | 3 | 4, height: number): number => {
    if (height === 0) return finite((before[zone - 1]! + after[zone - 1]!) / 2, 'zone1-only exchanger view'); // Eq1783.
    const bottomOf = (z: number) => backup === null ? z / ZONES : zoneVolumes.slice(0, z).reduce((a, b) => a + b, 0) / volume;
    const from = bottomOf(zone - 1);
    let weighted = 0; let weight = 0;
    for (let z = zone - 1; z < ZONES; z++) {
      const bottom = bottomOf(z), top = backup === null ? (z + 1) / ZONES : bottom + zoneVolumes[z]! / volume;
      const overlap = Math.max(0, Math.min(from + height, top) - bottom);
      weighted += overlap * (before[z]! + after[z]!) / 2;
      weight += overlap;
    }
    return finite(weighted / positive(weight, 'charge coil span'), 'exchanger-view temperature');
  };

  type Drawn = Pick<IndirectHpStoragePlan, 'iterations' | 'heatingWater'> & { readonly temperatures: DhStorageTemperatures; readonly remaining: number; readonly delivered: number; readonly draw: number; readonly drawCap: number };
  /** The water of the hour leaves the top in passes of at most one zone, and cold water takes its place. */
  const drawWater = (previous: DhStorageTemperatures, request: number, entering: Kelvin, target: Kelvin): Drawn => {
    let remaining = request; let draw = 0; let delivered = 0; let drawCap = 0;
    let temperatures = previous;
    const iterations: IndirectHpStorageDrawIteration[] = [];
    for (let i = 1; i <= drawIterations && remaining > 0; i++) {
      if (temperatures[3] <= target) break; // ✅ Eqs1795/1798 strict top-temperature gate.
      const perLitre = positive(WATER_HEAT_CAPACITY * (temperatures[3] - entering), 'draw Wh/L');
      const volumeAvailable = finite(perLitre * minimumZoneVolume, 'iteration available Wh');
      const removed = Math.min(remaining, volumeAvailable);
      const litres = positive(Math.min(remaining / perLitre, minimumZoneVolume), 'draw litres');

      const snapshot = temperatures;
      // ✅ §9.9 Eq1773: affine form of the weighted piston draw. Equal adjacent
      // temperatures remain exactly equal for any draw fraction.
      const piston = snapshot.map((t, z) => finite(t + ((z === 0 ? entering : snapshot[z - 1]) - t) * (litres / zoneVolumes[z]),
        'piston temperature'));
      const mixed = mix(piston);
      temperatures = mixed.temperatures;
      remaining = finite(remaining - removed, 'unserved draw');
      delivered = finite(delivered + removed, 'delivered draw');
      draw = finite(draw + litres, 'total actual hot-water litres');
      drawCap = finite(drawCap + mixed.capRemoved, 'draw cap sink');
      iterations.push(Object.freeze({ iteration: i, hotWaterDraw: hotWaterLitres(litres),
        deliveredEnergy: wattHours(removed), remainingEnergy: wattHours(remaining),
        temperatures, capRemovedEnergy: wattHours(mixed.capRemoved) }));
    }
    return { temperatures, remaining, delivered, draw, drawCap, iterations };
  };
  /** AMB-499: the same through an exchanger beside the tank, and then the heat for the loop. */
  const drawThroughExchanger = (beside: PreparedPlateExchanger, previous: DhStorageTemperatures, request: number, before: IndirectHpStorageCheckpoint['heatingWater'], asked: IndirectHpStoragePlanInput['drawsOfHeatingWater'], coldC: number, departureC: number): Drawn => {
    if (asked === undefined) throw new Error(`${label}: a tank of heating water needs the water at the taps and the heat for the loop.`);
    const { flow, loopWh } = askedOfHeatingWater(tankExchanger, { requestWh: request, newLoopWh: asked.loopWh, tapLitres: asked.tapLitres, coldC, departureC, before });
    const hour = plateExchangerHour(beside, flow, request), mostPasses = tankExchanger === undefined ? drawIterations : PASSES_UNTIL_COOL;
    let temperatures = previous, remaining = Math.max(0, request - loopWh), delivered = 0, draw = 0, drawCap = 0, taken = 0;
    const iterations: IndirectHpStorageDrawIteration[] = [];
    const takeOut = (litres: number, returnC: number, deliveredWh: number, remainingWh: number) => {
      const before = temperatures, entering = celsiusToKelvin(celsius(returnC));
      const mixed = mix(before.map((t, z) => t + ((z === 0 ? entering : before[z - 1]!) - t) * (litres / zoneVolumes[z]!)));
      temperatures = mixed.temperatures;
      delivered += deliveredWh; drawCap += mixed.capRemoved; taken += WATER_HEAT_CAPACITY * litres * (before[3] - entering);
      iterations.push(Object.freeze({ iteration: iterations.length + 1, hotWaterDraw: hotWaterLitres(litres), deliveredEnergy: wattHours(deliveredWh), remainingEnergy: wattHours(remainingWh),
        temperatures, capRemovedEnergy: wattHours(mixed.capRemoved) }));
    };
    while (iterations.length < mostPasses && remaining > 0) {
      const pass = passThroughExchanger(hour, kelvinToCelsius(temperatures[3]), remaining, zoneVolume);
      if (pass.litres === 0) break;
      takeOut(pass.litres, pass.returnC, remaining - pass.missingWh, pass.missingWh);
      remaining = pass.missingWh;
      draw += pass.litres; // Eq. 1799 adds up these passes. That of the loop comes after them and does not start the heater (AMB-499).
    }
    const loop = loopAfterDraws(tankExchanger, { loopWh, returnC: asked.loopReturnC, topC: kelvinToCelsius(temperatures[3]), zoneLitres: zoneVolume, drawHours: flow.hours, loopPumpPowerW: beside.loopPumpPowerW, departureC, drawn: draw > 0, drawPumpWh: hour.pumpWh });
    if (loop.litres > 0) takeOut(loop.litres, asked.loopReturnC, loopWh - loop.missingWh, remaining);
    remaining += loop.missingWh; // Eq. 1911
    return { temperatures, remaining, delivered, draw, drawCap, iterations,
      heatingWater: Object.freeze({ pumpWh: loop.pumpWh, densityWh: taken - delivered, lastDraw: flow.last, owedHours: remaining > 0 ? (before?.owedHours ?? 0) + 1 : 0, ...('owedToLoopWh' in loop && { owedToLoopWh: loop.owedToLoopWh }) }) };
  };

  /** Plan draw and thermostat before dispatch. No supplied heat can rescue this hour’s previous draw. */
  const planHour = (input: IndirectHpStoragePlanInput): ThermodynamicWaterHeaterStoragePlan => {
    identity(input, owner); identity(input.previous, owner);
    if (!Number.isSafeInteger(input.endHour) || input.endHour < 1 || input.previous.endHour !== input.endHour - 1) {
      throw new Error(`${label} requires consecutive owned hour and checkpoint.`);
    }
    const previous = fourTemperatures(input.previous.temperatures);
    if (previous.some((t, i) => t > maximum || (i > 0 && t < previous[i - 1]))) {
      throw new Error(`${label} checkpoint must be ordered bottom-to-top and below product maximum.`);
    }
    requireTemperature(input.previous.olderSensorTemperature, 'older thermostat sensor');
    if (backup !== null) requireTemperature(input.previous.olderBackupSensorTemperature!, 'older backup thermostat sensor');
    finite(input.previous.previousSensorLoss, 'previous sensor loss');
    nonnegative(input.previous.unservedDrawCarry, 'unserved draw carry');
    if (typeof input.previous.previousDrawOccurred !== 'boolean' ||
        !Number.isSafeInteger(input.previous.reportEventCount) || input.previous.reportEventCount < 0 ||
        !Number.isSafeInteger(input.previous.belowSetpointHours) || input.previous.belowSetpointHours < 0) {
      throw new Error(`${label} checkpoint requires draw and warning predecessors.`);
    }
    for (const key of ['convective', 'radiative'] as const) finite(input.previous.recoveredForNextHour?.[key], `previous ${key} recovery`);
    const ambient = requireTemperature(input.ambient, 'generation ambient');
    const entering = requireTemperature(input.enteringWater, 'entering water');
    const target = requireTemperature(input.downstreamTarget, 'downstream distribution target');
    const fresh = nonnegative(input.freshDrawRequest, 'fresh draw request');
    if (typeof input.drawOccurred !== 'boolean') throw new Error(`${label} requires actual same-hour draw occurrence.`);
    const request = finite(fresh + input.previous.unservedDrawCarry, 'draw request including one carry');
    const lossFor = (t: Kelvin, z: number) => watts(finite(zoneLossUas[z] * (t - ambient), 'zone standing loss'));
    const loss: readonly [Watts, Watts, Watts, Watts] = Object.freeze([
      lossFor(previous[0], 0), lossFor(previous[1], 1), lossFor(previous[2], 2), lossFor(previous[3], 3),
    ]);
    const standingLoss = finite(loss.reduce((sum, value) => sum + value, 0), 'standing loss');
    const { temperatures, remaining, delivered, draw, drawCap, iterations, heatingWater } = exchanger === undefined ? drawWater(previous, request, entering, target)
      : drawThroughExchanger(exchanger, previous, request, input.previous.heatingWater, input.drawsOfHeatingWater, kelvinToCelsius(entering), kelvinToCelsius(target));
    const sensorIndex = sensor! - 1;
    const setpoint = celsiusToKelvin(celsius(setpointC));
    const priorSensor = previous[sensorIndex];
    const hleg = scenarioTime(input.endHour - 1).hourOfDay;
    const fp = programmingAllows(programming, hleg);
    const eq1813 = draw > 0 || priorSensor < setpoint - hysteresisK ||
      (setpoint - hysteresisK <= priorSensor && priorSensor < setpoint &&
        input.previous.olderSensorTemperature < priorSensor);
    const eq1814 = priorSensor < setpoint + input.previous.previousSensorLoss / capacities[sensorIndex];
    // The page adds Eq. 1814 "dans le cas d'un générateur de base seulement" (p. 1110), so a tank with a backup inside goes without it (AMB-312).
    const active = fp && eq1813 && (backup !== null || eq1814);
    const controllerRequest = active ? Math.max(0,
      (backup === null ? zoneCapacity * temperatures.reduce((sum, t) => sum + setpoint - t, 0) :
        temperatures.reduce((sum, t, z) => sum + capacities[z] * (setpoint - t), 0)) + standingLoss * TIMESTEP_HOURS) : 0;
    const view = exchangerView(previous, temperatures, 1, relativeHeight);
    // The immutable plan owns the uncorrected view/request; the actual generator hour samples its own capacity.
    const predecessor = Object.freeze({ ...input.previous, temperatures: previous,
      recoveredForNextHour: Object.freeze({ ...input.previous.recoveredForNextHour }) });
    const plan = Object.freeze({ owner, endHour: input.endHour, drawOccurred: input.drawOccurred,
      previous: predecessor, ambient,
      previousTemperatures: previous, postDrawTemperatures: temperatures, iterations: Object.freeze(iterations),
      hotWaterDraw: hotWaterLitres(draw), freshDrawRequest: wattHours(fresh), drawRequestIncludingCarry: wattHours(request),
      deliveredDrawEnergy: wattHours(delivered), unservedDrawEnergy: wattHours(remaining),
      standingLossByZone: Object.freeze(loss), standingLoss: watts(standingLoss),
      standingLossEnergy: wattHours(standingLoss * TIMESTEP_HOURS),
      controller: Object.freeze({ programmingEligible: fp, eq1813, eq1814, active, hysteresisK }),
      currentControllerChargeRequest: wattHours(controllerRequest),
      exchangerViewC: kelvinToCelsius(kelvin(view)),
      capRemovedDuringDraw: wattHours(drawCap), ...(heatingWater && { heatingWater }) });
    authoredPlans.add(plan);
    return plan;
  };

  const requireOwnedPlan = (plan: ThermodynamicWaterHeaterStoragePlan) => {
    if (!authoredPlans.has(plan)) throw new Error(`${label} requires its prepared owned draw/controller plan.`);
    identity(plan.owner, owner);
  };
  /** An element gives what it can. The boiler is asked, and works at the temperature that its exchanger needs (AMB-227). */
  const heatOfBackup = (plan: ThermodynamicWaterHeaterStoragePlan, requestedWh: number, heatOfBoiler: TankBackupHeat | undefined) => {
    if (backup === null || backup.kind === 'INTEGRATED_TANK_JOULE_BACKUP') {
      // REQ-094 Eqs1065–1070: one Joule element, efficiency1, no auxiliary, one-hour Pmax.
      const suppliedWh = Math.min(requestedWh, backup?.nominalPowerW ?? 0);
      return { suppliedWh, electricityWh: suppliedWh };
    }
    if (heatOfBoiler === undefined) throw new Error(`${label} needs the boiler that warms this tank.`);
    const viewK = exchangerView(plan.previousTemperatures, plan.postDrawTemperatures, backup.zone, backup.relativeHeight), { effectiveUa } = backup;
    return heatOfBoiler({ requestedWh, waterC: powerW => kelvinToCelsius(kelvin(viewK + Math.min(requestedWh, powerW) / effectiveUa)) });
  };
  const finishHour = (plan: ThermodynamicWaterHeaterStoragePlan, suppliedBaseHeat: WattHours, unservedGeneratorCharge: WattHours, heatOfBoiler?: TankBackupHeat) => {
    if (!authoredPlans.has(plan)) throw new Error(`${label} finish requires its prepared owned draw/controller plan.`);
    identity(plan.owner, owner);
    if (!Number.isSafeInteger(plan.endHour) || plan.previous.endHour !== plan.endHour - 1) {
      throw new Error(`${label} finish requires same owned planned hour.`);
    }
    const supplied = nonnegative(suppliedBaseHeat, 'actual supplied base heat');
    const generatorUnservedCharge = nonnegative(unservedGeneratorCharge, 'actual unserved generator charge');
    const generatorResidual = plan.currentControllerChargeRequest - supplied - generatorUnservedCharge;
    if (generatorResidual > 1e-6 || generatorResidual < -1e-6) {
      throw new Error(`${label} generator supply and unserved charge must close the controller request.`);
    }
    const heated = plan.postDrawTemperatures.map((t, z) => finite(t +
      ((z === 0 ? supplied : 0) - plan.standingLossByZone[z] * TIMESTEP_HOURS) / capacities[z], 'heated zone temperature'));
    const mixedBase = mix(heated);
    const setpoint = celsiusToKelvin(celsius(setpointC));
    const baseFinal = { ...mixedBase, temperatures: fourTemperatures(withoutRounding(mixedBase.temperatures, setpoint)) };
    let final = baseFinal;
    let integratedBackup: { controller: { programmingEligible: boolean; eq1813: boolean; active: boolean };
      requestedEnergy: WattHours; suppliedEnergy: WattHours; consumedEnergy: WattHours; remainingEnergy: WattHours } | undefined;
    if (backup !== null) {
      // REQ-094 A:41130: both histories are read at the beginning of the hour.
      const prior = plan.previousTemperatures[backup.sensorZone - 1];
      const older = requireTemperature(plan.previous.olderBackupSensorTemperature!, 'older backup thermostat sensor');
      const hleg = scenarioTime(plan.endHour - 1).hourOfDay;
      const fp = programmingAllows(backup.programming, hleg);
      const eq1813 = plan.hotWaterDraw > 0 || prior < setpoint - backup.hysteresisK ||
        (setpoint - backup.hysteresisK <= prior && prior < setpoint && older < prior);
      // AMB-065 option X: post-base deficit, without a second standing-loss request term.
      const request = fp && eq1813 ? Math.max(0, baseFinal.temperatures.reduce((sum, t, z) =>
        sum + (z >= backup.zone - 1 ? capacities[z] * (setpoint - t) : 0), 0)) : 0;
      const { suppliedWh: suppliedBackup, electricityWh } = heatOfBackup(plan, request, heatOfBoiler);
      const heatedByBackup = mix(baseFinal.temperatures.map((t, z) => t + (z === backup.zone - 1 ? suppliedBackup / capacities[z] : 0)));
      final = { ...heatedByBackup, temperatures: fourTemperatures(withoutRounding(heatedByBackup.temperatures, setpoint)) };
      integratedBackup = Object.freeze({ controller: Object.freeze({ programmingEligible: fp, eq1813, active: fp && eq1813 }),
        requestedEnergy: wattHours(request), suppliedEnergy: wattHours(suppliedBackup), consumedEnergy: wattHours(electricityWh),
        remainingEnergy: wattHours(request - suppliedBackup) });
    }
    const capRemoved = finite(plan.capRemovedDuringDraw + baseFinal.capRemoved + (backup === null ? 0 : final.capRemoved), 'total cap sink');
    const storedChange = finite(final.temperatures.reduce((sum, t, z) => sum +
      (t - plan.previousTemperatures[z]) * capacities[z], 0), 'stored energy change');
    const residual = finite(storedChange - supplied - (integratedBackup === undefined ? 0 : integratedBackup.suppliedEnergy) + plan.deliveredDrawEnergy + (plan.heatingWater?.densityWh ?? 0) + plan.standingLossEnergy + capRemoved,
      'tank conservation residual');
    const reportEventCount = plan.unservedDrawEnergy > 0 ? plan.previous.reportEventCount + 1 : plan.previous.reportEventCount;
    const belowSetpointHours = final.temperatures[3] < setpoint ?
      plan.previous.belowSetpointHours + 1 : 0;
    const recovery = recoveredEach === 0 ? 0 : recoveredEach * plan.standingLoss;
    const checkpoint: IndirectHpStorageCheckpoint = Object.freeze({ ...owner, endHour: plan.endHour,
      temperatures: final.temperatures, olderSensorTemperature: plan.previousTemperatures[sensor! - 1],
      previousSensorLoss: plan.standingLossByZone[sensor! - 1],
      ...(backup === null ? {} : { olderBackupSensorTemperature: plan.previousTemperatures[backup.sensorZone - 1] }), unservedDrawCarry: plan.unservedDrawEnergy,
      previousDrawOccurred: plan.drawOccurred, ...(plan.heatingWater && { heatingWater: { lastDraw: plan.heatingWater.lastDraw, owedHours: plan.heatingWater.owedHours, ...(plan.heatingWater.owedToLoopWh !== undefined && { owedToLoopWh: plan.heatingWater.owedToLoopWh }) } }),
      reportEventCount, belowSetpointHours, ...(plan.previous.setpointAlert || belowSetpointHours > 168 ? { setpointAlert: true } : {}),
      recoveredForNextHour: Object.freeze({ convective: watts(recovery), radiative: watts(recovery) }),
      origin: 'CALCULATED_SUCCESSOR' });
    return Object.freeze({ checkpoint, ...(integratedBackup === undefined ? {} : { integratedBackup }), suppliedBaseHeat: wattHours(supplied),
      generatorUnservedCharge: wattHours(generatorUnservedCharge),
      capRemovedEnergy: wattHours(capRemoved), standingLossEnergy: plan.standingLossEnergy,
      storedEnergyChange: wattHours(storedChange), conservationResidual: wattHours(residual),
      reportEventCount, reportAlert: reportEventCount > 24, belowSetpointHours,
      temperatureAlert: belowSetpointHours > 168, recoveredForNextHour: checkpoint.recoveredForNextHour });
  };
  return { common: { ...owner, volume: hotWaterLitres(volume), zoneVolume: hotWaterLitres(zoneVolume),
    standingLossCoefficient: wattsPerKelvin(standingLossCoefficient), standingLoss }, position,
  initialCheckpoint, planHour, finishHour, requireOwnedPlan };
}
