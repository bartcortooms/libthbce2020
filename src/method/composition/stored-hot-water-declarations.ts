/**
 * Check Joule tank losses (REQ-073/076) and thermodynamic water heater eligibility
 * (REQ-080–082/095) at each component's declaration path.
 */
import { resolveJouleTankStandingLoss, JouleTankLossInputError } from '../core/thermal-model/dh-joule-storage.js';
import { CetTankFieldError, prepareThermodynamicWaterHeaterStorage, type ThermodynamicWaterHeaterStorageSystem } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { AIR_OF_UNHEATED_SPACE, isAtPlace, tankPlaceIssue, type TankPlace } from '../core/thermal-model/tank-place.js';
import { isTankElement, tankElementIssue } from '../core/generation/tank-element.js';
import { idcetIdleRatioIssue } from '../core/generation/ecs-only-air-heat-pump.js';
import { extraThermodynamicWaterHeaterField } from '../simulation/thermodynamic-water-heater-tank-hour.js';
import { ConsumerInputError, sameDeclaration } from './consumer-input.js';
import type { ResidentialUnsupportedReason } from '../authoring/residential-evaluation-types.js';

/** AMB-116 and AMB-117: a separate tank, and the pipe outside the heated volume that goes with it. */
function tankPlaceReason(assembly: object, path: string): ResidentialUnsupportedReason | undefined {
  const { location, secondary } = assembly as { location?: unknown; secondary?: { outsidePipe?: unknown } | null };
  const issue = tankPlaceIssue(location, secondary?.outsidePipe);
  return issue === undefined ? undefined
    : { code: issue.missing ? 'MISSING_INPUT' : 'INVALID_DECLARATION', inputPaths: [`${path}.${issue.field}`], message: issue.message };
}

/** The place and the standing losses of an actual direct-Joule tank are checked before annual execution. */
export function requireJouleTankLoss(configuration: object, path: string): void {
  if (!('directJouleTank' in configuration) || configuration.directJouleTank === undefined) return;
  const assembly = configuration.directJouleTank;
  if (assembly === null || typeof assembly !== 'object' || !('tank' in assembly) ||
    assembly.tank === null || typeof assembly.tank !== 'object') return; // Existing assembly admission owns missing tanks.
  const place = tankPlaceReason(assembly, path);
  if (place !== undefined) throw new ConsumerInputError(place);
  const tank = assembly.tank;
  // Property-by-property boundary observation retains malformed JSON without casting it into a valid union.
  const volume = 'volume' in tank ? tank.volume : undefined;
  const lossStatus = 'lossStatus' in tank ? tank.lossStatus : undefined;
  const lossCoefficient = 'lossCoefficient' in tank ? tank.lossCoefficient : undefined;
  const orientation = 'orientation' in tank ? tank.orientation : undefined;
  try {
    resolveJouleTankStandingLoss({ volume, lossStatus, orientation,
      ...('lossCoefficient' in tank ? { lossCoefficient } : {}) });
  } catch (error) {
    if (!(error instanceof JouleTankLossInputError)) throw error;
    throw new ConsumerInputError({ code: error.code, inputPaths: [`${path}.tank.${error.operand}`], message: error.message });
  }
}

/** AMB-171 and AMB-172. The air of the machine and what belongs to it. */
function airSourceReason(generator: Record<string, unknown>, prefix: string): ResidentialUnsupportedReason | undefined {
  const { upstreamSource, extractedAir } = generator, at = `${prefix}.generator`;
  if (upstreamSource !== 'EXTERIOR_AIR' && upstreamSource !== 'EXTRACT_AIR') {
    return { code: upstreamSource === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_RESIDENTIAL_SCOPE', inputPaths: [`${at}.upstreamSource`],
      message: 'Only outdoor air (Sys_Thermo_ECS = 1, Eq. 1405) and extracted ventilation air (Sys_Thermo_ECS = 2, Eq. 1407) are calculated; ambient-air and ground or water sources are not. ' + AIR_OF_UNHEATED_SPACE };
  }
  if (upstreamSource === 'EXTERIOR_AIR') return extractedAir === undefined ? undefined
    : { code: 'INVALID_DECLARATION', inputPaths: [`${at}.extractedAir`], message: 'extractedAir belongs to a machine on extracted air only.' };
  const issue = extractedAirFieldIssue(extractedAir);
  return issue === undefined ? undefined : { code: extractedAir === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
    inputPaths: [`${at}.extractedAir${issue.field}`], message: issue.message };
}

/** AMB-213: the unit that feeds the machines, when the ventilation of the mean home is the sum of several. */
function ownUnitIssue(value: unknown, systemId: unknown): { field: string; message: string } | undefined {
  if (systemId !== undefined) return { field: '.ownUnit', message: 'Name one of the extraction systems with systemId, or describe one unit of the mean home with ownUnit.' };
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return { field: '.ownUnit', message: 'Describe the unit with its air, ducts and fan, or leave this out.' };
  const unit = value as Record<string, unknown>, positive = (key: string) => typeof unit[key] === 'number' && Number.isFinite(unit[key]) && (unit[key] as number) >= 0;
  if (typeof unit.unitId !== 'string' || !unit.unitId.trim()) return { field: '.ownUnit.unitId', message: 'Give the unit a name.' };
  if (unit.ofOtherHomes !== undefined && unit.ofOtherHomes !== true) return { field: '.ownUnit.ofOtherHomes', message: 'Give true for a unit that draws from other homes of the building, or leave this out.' };
  const wrong = ['roomsM3PerHour', 'fanM3PerHour', 'outsideDuctAreaM2', 'fanW'].find(key => !positive(key));
  if (wrong !== undefined) return { field: `.ownUnit.${wrong}`, message: 'Give the value of this unit divided by the number of all homes.' };
  return Number(unit.roomsM3PerHour) > 0 && Number(unit.fanM3PerHour) >= Number(unit.roomsM3PerHour) ? undefined
    : { field: '.ownUnit.fanM3PerHour', message: 'The fan moves the air of the rooms and the leaks of the ducts.' };
}

/** The first field of the native record that is missing, unknown or out of range. */
function extractedAirFieldIssue(value: unknown): { field: string; message: string } | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return { field: '', message: 'Declare the ducts and the lowest outlet temperature of the extracted air.' };
  const { systemId, ownUnit, timesMeanHome, outsideDuctResistanceM2KPerW: resistance, ductAmbientReductionFactor: b, lowestOutletC: lowest } = value as Record<string, unknown>;
  const within = (number: unknown, low: number, high: number) => typeof number === 'number' && Number.isFinite(number) && number >= low && number <= high;
  const unknown = Object.keys(value).find(key => !['systemId', 'ownUnit', 'timesMeanHome', 'outsideDuctResistanceM2KPerW', 'ductAmbientReductionFactor', 'lowestOutletC'].includes(key));
  if (unknown !== undefined) return { field: `.${unknown}`, message: 'Unknown field of the extracted air.' };
  if (systemId !== undefined && (typeof systemId !== 'string' || !systemId.trim())) return { field: '.systemId', message: 'Name an extraction system, or leave this out.' };
  const unit = ownUnit === undefined ? undefined : ownUnitIssue(ownUnit, systemId);
  if (unit !== undefined) return unit;
  if (timesMeanHome !== undefined && !within(timesMeanHome, 1, Number.MAX_VALUE)) return { field: '.timesMeanHome', message: 'Give the whole air of the unit divided by its air for the mean home: the number of homes when one unit serves them all. Or leave this out for 1.' };
  if (!within(resistance, 0, Number.MAX_VALUE)) return { field: '.outsideDuctResistanceM2KPerW', message: 'Give the thermal resistance of the ducts outside the heated volume, m²·K/W.' };
  if (!within(b, 0, 1)) return { field: '.ductAmbientReductionFactor', message: 'Give b of the space around those ducts, from 0 to 1.' };
  if (lowest !== 'NONE' && !within(lowest, -50, 100)) return { field: '.lowestOutletC', message: 'Give the lowest temperature of the air behind the machine, or NONE.' };
  return undefined;
}

type DeclaredGenerator = Record<string, unknown> & { idleRatio?: { status?: unknown; ratio?: unknown }; ecs?: unknown };

type Reason = (code: ResidentialUnsupportedReason['code'], paths: string[], message: string) => ResidentialUnsupportedReason;
const reasonAt = (prefix: string): Reason => (code, paths, message) => ({ code, inputPaths: paths.map(path => `${prefix}${path}`), message });

/** The season, the number, the performance and the power at rest of the machine. */
function performanceReason(generator: DeclaredGenerator, prefix: string): ResidentialUnsupportedReason | undefined {
  const reason = reasonAt(prefix);
  if (generator.seasonalOperation !== 'ALL_YEAR') {
    return reason(generator.seasonalOperation === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_RESIDENTIAL_SCOPE',
      ['.generator.seasonalOperation'], 'Declare the generator season by meaning; only ALL_YEAR is admitted for the separate CET tank.');
  }
  if (generator.identicalMachines !== 1) {
    return reason('INVALID_DECLARATION', ['.generator.identicalMachines'], 'A thermodynamic water heater has Rdim = 1 (one unit per house).');
  }
  if (generator.ecs === undefined) {
    return reason('MISSING_INPUT', ['.generator.ecs'], 'Supply the ECS performance declaration with its status.');
  }
  if (!['CERTIFIED', 'JUSTIFIED', 'SOURCE_DEFAULT', 'THAT_OF_THE_ROOM_MACHINE'].includes(String(generator.idleRatio?.status))) {
    return reason('MISSING_INPUT', ['.generator.idleRatio'], 'Declare Taux with CERTIFIED, JUSTIFIED or elected SOURCE_DEFAULT status.');
  }
  const performance = (generator.ecs as { performance?: { kind?: unknown; status?: unknown } } | null)?.performance;
  if (performance?.kind === 'MEASURED_PIVOT' && generator.idleRatio?.status !== 'THAT_OF_THE_ROOM_MACHINE' && (performance.status === 'CERTIFIED' || performance.status === 'JUSTIFIED')) {
    // REQ-081 / §9.22.3.5.1–2 (Eqs2250/2251): an IdCET unit's Taux follows I_aux; only its two pairs are admitted.
    const issue = idcetIdleRatioIssue(generator.idleRatio as { status: string; ratio?: unknown }, performance.status);
    if (issue) return reason('INVALID_DECLARATION', [`.generator.idleRatio.${issue.field}`], issue.message);
  }
  return undefined;
}

/** What heats the tank: a machine, or an electric element alone (AMB-345). */
function heaterReason(generator: DeclaredGenerator | undefined, tank: Record<string, unknown>, prefix: string): ResidentialUnsupportedReason | undefined {
  const reason = reasonAt(prefix);
  if (isTankElement(generator)) {
    const issue = tankElementIssue(generator);
    if (tank.productionType !== 0) return reason('INVALID_DECLARATION', ['.tank.productionType'], 'A tank that an electric element alone heats has no backup: declare type 0.');
    return issue && reason('INVALID_DECLARATION', ['.generator' + issue.at], issue.message);
  }
  if (!generator || typeof generator !== 'object' || Array.isArray(generator) || generator.kind !== 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER') {
    return reason('MISSING_INPUT', ['.generator'], 'Supply the actual thermodynamic generator declaration.');
  }
  const air = airSourceReason(generator, prefix);
  if (air !== undefined) return air;
  if (generator.ducting !== 'NON_DUCTED') {
    return reason(generator.ducting === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_RESIDENTIAL_SCOPE', ['.generator.ducting'],
      'Only non-ducted units (Eq1442) are admitted.');
  }
  if (generator.compressorControl !== 'ON_OFF' && generator.compressorControl !== 'VARIABLE') {
    return reason(generator.compressorControl === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_RESIDENTIAL_SCOPE',
      ['.generator.compressorControl'], 'Declare Fonc_compr explicitly: ON_OFF (2, the IdCET value) or VARIABLE (1).');
  }
  if ((generator.compressorControl === 'VARIABLE') !== (generator.continuous !== undefined)) {
    return reason(generator.continuous === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', ['.generator.continuous'],
      'A compressor of variable speed, and no other, declares its lowest load without stops (LRcontmin, CcpLRcontmin) or takes the default.');
  }
  return performanceReason(generator, prefix);
}

/**
 * REQ-080–082: pure admission of one declared CET before any simulation. Out-of-family
 * installations are refused at their own path; nothing is defaulted or substituted.
 */
export function assessThermodynamicWaterHeaterDeclaration(system: unknown, prefix: string): ResidentialUnsupportedReason | undefined {
  const reason = reasonAt(prefix);
  if (system === null || typeof system !== 'object' || Array.isArray(system)) {
    return reason('MISSING_INPUT', [''], 'Supply the complete installed thermodynamic water heater declaration.');
  }
  const cet = system as Record<string, unknown> & { tank?: Record<string, unknown> & { position?: { kind?: unknown };
    controller?: Record<string, unknown>; condenser?: { relativeHeight?: unknown } };
    generator?: Record<string, unknown> & { idleRatio?: { status?: unknown; ratio?: unknown }; ecs?: unknown };
    condenserCorrection?: { kind?: unknown } };
  if (cet.kind !== 'SINGLE_HOUSE_EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER') {
    return reason('EQUIPMENT_SCENARIO_MISMATCH', ['.kind'], 'Only a separate single-house thermodynamic water heater is admitted.');
  }
  // REQ-095 / AMB-066 T1: IdCET describes the base; the installed element is never ignored.
  const declaredTank = cet.tank;
  if (!declaredTank || typeof declaredTank !== 'object' || Array.isArray(declaredTank))
    return reason(declaredTank === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', ['.tank'], 'Supply the explicit type0 or type1 CET tank.');
  if (declaredTank.productionType === 0) {
    if (declaredTank.kind !== 'BASE_ONLY_THERMODYNAMIC_WATER_HEATER_TANK' || cet.backup !== 'NONE' || declaredTank.backup !== 'NONE')
      return reason(cet.backup === undefined || declaredTank.backup === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
        ['.backup', '.tank.backup', '.tank.productionType'], 'AMB-066: type0 CET must attest no integrated element on both assembly and tank.');
  } else if (declaredTank.productionType === 1) {
    if (declaredTank.kind !== 'THERMODYNAMIC_WATER_HEATER_TANK_WITH_INTEGRATED_JOULE')
      return reason('INVALID_DECLARATION', ['.tank.kind', '.tank.productionType'], 'REQ-095: type1 CET requires the integrated-Joule tank kind.');
    for (const [path, value] of [['.backup', cet.backup], ['.tank.backup', declaredTank.backup]] as const) {
      if (!value || typeof value !== 'object' || Array.isArray(value))
        return reason(value === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', [path], 'AMB-066 T1 requires the complete installed Joule element; NONE cannot omit an existing backup.');
      for (const key of ['kind', 'generatorId', 'nominalPowerW', 'identicalGenerators', 'zone', 'sensorZone',
        'relativeHeight', 'programming', 'hysteresis', 'heatedFraction', 'source', 'basis']) {
        if (!Object.hasOwn(value, key) || (value as Record<string, unknown>)[key] === undefined)
          return reason('MISSING_INPUT', [`${path}.${key}`], 'REQ-095: every backup operand must be declared.');
      }
      const backup = value as Record<string, unknown>;
      if (!['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY'].includes(backup.programming as string))
        return reason('UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.programming`], 'AMB-066 / REQ-095: the element runs PERMANENT, NIGHT_ONLY or DAY_ONLY (Eqs. 1810 to 1812). The optimised control of §9.10.3.3 is not calculated.');
      for (const field of ['hysteresis', 'heatedFraction']) {
        const operand = backup[field];
        if (!operand || typeof operand !== 'object' || Array.isArray(operand) || !Object.hasOwn(operand, 'status') ||
            (operand as Record<string, unknown>).status === undefined)
          return reason('MISSING_INPUT', [`${path}.${field}.status`], 'REQ-095: an explicit entered/elected backup status is required.');
        const declared = operand as Record<string, unknown>;
        const enteredKey = field === 'hysteresis' ? 'kelvin' : 'fraction';
        if (declared.status === 'ENTERED' && declared[enteredKey] === undefined)
          return reason('MISSING_INPUT', [`${path}.${field}.${enteredKey}`], 'REQ-095: an entered backup status requires its entered value.');
      }
    }
    if (!sameDeclaration(cet.backup, declaredTank.backup))
      return reason('INVALID_DECLARATION', ['.backup', '.tank.backup'], 'REQ-095: assembly and tank backup declarations must match, independent of JSON key order.');
  } else return reason(declaredTank.productionType === undefined ? 'MISSING_INPUT' : 'UNSUPPORTED_RESIDENTIAL_SCOPE',
    ['.tank.productionType'], 'AMB-066 / REQ-095: declare type0 without an element or type1 with a complete integrated Joule element.');
  const extra = extraThermodynamicWaterHeaterField(cet);
  if (extra !== undefined) return reason('INVALID_DECLARATION', [`.${extra}`], 'REQ-082/095: the CET assembly declaration is closed.');
  const place = tankPlaceReason(cet, prefix);
  if (place !== undefined) return place;
  if (!isAtPlace(cet.tank?.position, cet.location as TankPlace))
    return reason('INVALID_DECLARATION', ['.location', '.tank.position'], 'The water heater and its tank must stand in the same place.');
  const heater = heaterReason(cet.generator, declaredTank, prefix);
  if (heater !== undefined) return heater;
  const generator = cet.generator!;
  const owners = [['assemblyId', cet.assemblyId, declaredTank.assemblyId],
    ['generatorId', generator.generatorId, declaredTank.generatorId],
    ['generationId', generator.generationId, declaredTank.generationId],
    ['groupId', generator.groupId, declaredTank.groupId]] as const;
  for (const [key, left, right] of owners) if (typeof left !== 'string' || !left.trim() || left !== right)
    return reason('INVALID_DECLARATION', [`.tank.${key}`], 'REQ-082/095: CET assembly, base generator and tank must have matching explicit ownership.');
  const lossStatus = declaredTank.standingLossStatus;
  if (lossStatus !== 'CERTIFIED' && lossStatus !== 'JUSTIFIED' && lossStatus !== 'SOURCE_DEFAULT_OTHER_TANK') {
    return reason('MISSING_INPUT', ['.tank.standingLossStatus'],
      'Declare the tank loss status: CERTIFIED or JUSTIFIED with its UA, or the explicitly elected SOURCE_DEFAULT_OTHER_TANK row.');
  }
  if (lossStatus !== 'SOURCE_DEFAULT_OTHER_TANK' && typeof declaredTank.standingLossCoefficient !== 'number') {
    return reason('MISSING_INPUT', ['.tank.standingLossCoefficient'], 'A certified or justified tank loss status requires its UA.');
  }
  if (typeof declaredTank.condenser?.relativeHeight !== 'number') {
    return reason('MISSING_INPUT', ['.tank.condenser.relativeHeight'], 'Declare the condenser height (IdCET h_rel_ech_base).');
  }
  const controller = declaredTank.controller;
  if (controller === null || (controller !== undefined && (typeof controller !== 'object' || Array.isArray(controller)))) {
    return reason('INVALID_DECLARATION', ['.tank.controller'], 'The base thermostat must be a complete declaration.');
  }
  if (controller === undefined || controller.programming === undefined || controller.hysteresis === undefined ||
      controller.baseSensorZone === undefined) {
    return reason('MISSING_INPUT', ['.tank.controller'], 'Declare the base thermostat sensor zone, programming and hysteresis status.');
  }
  try { prepareThermodynamicWaterHeaterStorage(declaredTank as unknown as ThermodynamicWaterHeaterStorageSystem); }
  catch (error) {
    const path = error instanceof CetTankFieldError ? `.tank.${error.field}` : '.tank';
    return reason('INVALID_DECLARATION', [path], error instanceof Error ? error.message : String(error));
  }
  const correction = cet.condenserCorrection?.kind;
  if (correction !== 'AMB_063_CONVENTIONAL_UAHX' && correction !== 'DECLARED_PRODUCT_UA') {
    return reason('MISSING_INPUT', ['.condenserCorrection'],
      'Select the AMB-063 conventional condenser correction or an attributable declared product UA; zero correction is not admitted.');
  }
  return undefined;
}
