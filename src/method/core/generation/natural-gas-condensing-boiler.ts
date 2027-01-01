import { type Watts, type WattHours, celsius, watts, wattHours } from '../../utils/units.js';

interface BoilerOwner {
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
}
export type BoilerEfficiencyElection =
  | { readonly status: 'CERTIFIED' | 'JUSTIFIED' | 'DECLARED'; readonly valuePercentPCS: number; readonly source: string }
  | { readonly status: 'SOURCE_DEFAULT'; readonly source: string };
export type BoilerPowerElection =
  | { readonly status: 'MEASURED'; readonly value: Watts; readonly source: string }
  | { readonly status: 'SOURCE_DEFAULT'; readonly source: string };
/** What every gas boiler says of itself. */
export interface NaturalGasBoilerProduct extends BoilerOwner {
  readonly fuel: 'NATURAL_GAS';
  readonly productId: string;
  readonly source: string;
  readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';
  readonly location: 'HEATED_VOLUME' | 'UNHEATED';
  readonly nominalPower: Watts;
  readonly intermediatePower: Watts;
  readonly nominalEfficiency: BoilerEfficiencyElection;
  readonly intermediateEfficiency: BoilerEfficiencyElection;
  readonly standbyLoss: BoilerPowerElection;
  readonly standbyAuxiliary: BoilerPowerElection;
  readonly intermediateAuxiliary: BoilerPowerElection;
  readonly nominalAuxiliary: BoilerPowerElection;
  readonly wallLossCategory: 1 | 2 | 3;
  /** °C: the lowest temperature of its water, where the maker states one. The published method takes that of p. 699 for each kind of boiler. Only results closest to official ones use this one (AMB-639). */
  readonly lowestWaterC?: number;
}
/** REQ-099: one actual heating-only water boiler; elections remain visible in the frozen raw declaration. */
export interface NaturalGasCondensingBoilerDeclaration extends NaturalGasBoilerProduct {
  readonly kind: 'NATURAL_GAS_CONDENSING_BOILER';
  readonly technology: 'CONDENSING';
  readonly service: 'HEATING_ONLY';
  readonly count: 1;
}
export interface PreparedNaturalGasCondensingBoiler extends BoilerOwner {
  readonly declaration: NaturalGasCondensingBoilerDeclaration;
  readonly nominalEfficiencyPercentPCS: number;
  readonly intermediateEfficiencyPercentPCS: number;
  readonly standbyLoss: Watts;
  readonly standbyAuxiliary: Watts;
  readonly intermediateAuxiliary: Watts;
  readonly nominalAuxiliary: Watts;
  readonly oneLine?: BoilerElectricityOnOneLine;
  readonly rules?: BoilerRules;
}
/** AMB-353: the electricity follows one line from rest to full load, for a comparison with official results. */
export type BoilerElectricityOnOneLine = 'OWN_HYPOTHESIS:BOILER_ELECTRICITY_ON_ONE_LINE';
/** Two hypotheses of ours for a condensing gas boiler, for a comparison with official results (AMB-638 and AMB-639). */
export interface BoilerRules {
  /** Table 122 holds for the loss of the heating alone. What hot water and rest lose has the share of Table 121. */
  readonly heat?: 'OWN_HYPOTHESIS:BOILER_HEAT_BY_SERVICE' | undefined;
  /** How the efficiency follows the water and the load, and how large the loss at rest is. */
  readonly efficiency?: 'OWN_HYPOTHESIS:BOILER_EFFICIENCY_IN_USE' | undefined;
}
/** Electricity in Wh of a boiler that gives `supplied` Wh in `time` hours, with its powers in W corrected for the water (Eqs. 1093 and 1096, AMB-069). */
export function electricityOfWorkingBoiler(system: Pick<PreparedNaturalGasCondensingBoiler, 'standbyAuxiliary' | 'intermediateAuxiliary' | 'nominalAuxiliary' | 'oneLine'>,
  supplied: number, power: { readonly maximum: number; readonly intermediate: number }, time: number): number {
  const { standbyAuxiliary, intermediateAuxiliary, nominalAuxiliary } = system, intermediate = power.intermediate * time;
  // Eq. 1137 of the other combustion heaters, and Eq. 1148 of the 2012 method for these.
  if (system.oneLine !== undefined) return time * standbyAuxiliary + supplied / power.maximum * (nominalAuxiliary - standbyAuxiliary);
  const low = supplied <= intermediate, fraction = low ? supplied / intermediate : (supplied - intermediate) / (power.maximum * time - intermediate);
  return time * (low ? fraction * intermediateAuxiliary + (1 - fraction) * standbyAuxiliary : fraction * nominalAuxiliary + (1 - fraction) * intermediateAuxiliary);
}
export interface NaturalGasCondensingBoilerState extends BoilerOwner {
  readonly endHour: number;
  readonly suppliedEnergy: WattHours;
  /** Actual adjacent-hour water state, including off-network ambient state. */
  readonly waterTemperatureC: number;
}
export interface NaturalGasCondensingBoilerHourRequest extends BoilerOwner {
  readonly endHour: number;
  readonly enabled: boolean;
  readonly requestedEnergyIncludingCarry: WattHours;
  readonly waterTemperatureC: number;
  readonly ambientTemperatureC: number;
  readonly previous: NaturalGasCondensingBoilerState;
}
export class NaturalGasCondensingBoilerInputError extends Error {
  constructor(readonly inputPath: string, message: string) {
    super(`${inputPath}: ${message}`); this.name = 'NaturalGasCondensingBoilerInputError';
  }
}
function fail(path: string, message: string): never { throw new NaturalGasCondensingBoilerInputError(path, message); }
/** The kinds of Tables 115, 120 and 122. The first two burn gas. */
export type BoilerTechnology = 'CONDENSING' | 'NON_CONDENSING' | 'WOOD';
/** ✅ Table 120 (p. 703): the water at which each efficiency holds, and the points lost for each kelvin of warmer water. */
const EFFICIENCY_AT = {
  CONDENSING: { nominal: { waterC: 70, lostPerK: .2 }, intermediate: { waterC: 33, lostPerK: .2 } },
  NON_CONDENSING: { nominal: { waterC: 70, lostPerK: .04 }, intermediate: { waterC: 40, lostPerK: .05 } },
  WOOD: { nominal: { waterC: 70, lostPerK: 0 }, intermediate: { waterC: 70, lostPerK: 0 } }
} as const;
/** ✅ AMB-190. §8.19.3.1.2 (p. 699) and Eq. 1083: the coolest water of a boiler that works. */
export const LOWEST_BOILER_WATER_C: Readonly<Record<BoilerTechnology, number>> = { CONDENSING: 30, NON_CONDENSING: 40, WOOD: 70 };
/** The same by the rule for the efficiency: the temperature that the maker states, where there is one. */
export const lowestWaterOf = (technology: BoilerTechnology, { lowestWaterC }: Pick<NaturalGasBoilerProduct, 'lowestWaterC'>, rules: BoilerRules | undefined): number =>
  rules?.efficiency !== undefined && lowestWaterC !== undefined ? lowestWaterC : LOWEST_BOILER_WATER_C[technology];
/** ✅ Table 116 (p. 699): the higher over the lower heating value of what the boiler burns. */
export const HIGHER_OVER_LOWER: Readonly<Record<BoilerTechnology, number>> = { CONDENSING: 1.11, NON_CONDENSING: 1.11, WOOD: 1.08 };
/** ✅ Table 122 (p. 708): the part of its losses that a boiler that works gives to the air around it. */
export const WALL_LOSSES_AT_WORK: Readonly<Record<BoilerTechnology, number>> = { CONDENSING: .3, NON_CONDENSING: .3, WOOD: .25 };
/**
 * Annexe III Eqs. 1078 and 1079: an efficiency at the temperature of the water, for the losses and for the power.
 * @source 🔧 AMB-100. At most 100 % of the higher heating value: a boiler gives no more heat than its gas holds.
 */
export function correctedEfficiencyPercentPCS(entered: number, load: 'nominal' | 'intermediate', waterC: number, technology: BoilerTechnology = 'CONDENSING', rule?: BoilerRules['efficiency']): number {
  const at = EFFICIENCY_AT[technology][load];
  return Math.min(100, entered + at.lostPerK / (rule === undefined ? 1 : HIGHER_OVER_LOWER[technology]) * (at.waterC - waterC));
}
/**
 * What a working boiler loses in W at a load, by the rule for its efficiency. Up to the power at part load it works on and off, and above it the
 * efficiency falls in a straight line with the heat that it gives. `intermediate` is the power as entered, and the efficiencies are those at this water.
 * The line divides by the full power less the number of the efficiency at part load on the lower heating value, after the reduction for its proof and before the correction for the water: 98 for 98 % (AMB-639, AMB-651).
 */
export function lossInUse(loadW: number, power: { readonly maximum: number; readonly intermediate: number }, percent: { readonly nominal: number; readonly intermediate: number }, atRestW: number, enteredPercentPCI: number): number {
  const above = loadW - power.intermediate;
  if (above <= 0) return loadW * (100 / percent.intermediate - 1) + (1 - loadW / power.intermediate) * atRestW;
  return loadW * (100 / (percent.intermediate + above / (power.maximum - enteredPercentPCI) * (percent.nominal - percent.intermediate)) - 1);
}
/** The loss at rest of Eq. 1080 as it is, or by the rule over the efficiency at full load on the lower heating value, as for the heaters of Eq. 1127. */
const lossAtRest = (enteredW: number, nominalPercentPCS: number, rules: BoilerRules | undefined) =>
  rules?.efficiency === undefined ? enteredW : enteredW * 100 / (nominalPercentPCS * PCSI);
function record(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
    (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null))
    fail(path, 'Require a plain own-data declaration.');
  const result: Record<string, unknown> = {};
  // Inspect every descriptor before any dependent discriminant or operand is read.
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string') fail(path, 'Symbol operands are unsupported.');
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !('value' in descriptor))
      fail(`${path}.${key}`, 'Require enumerable own data; accessors and hidden fields are unsupported.');
    Object.defineProperty(result, key, { value: descriptor.value, enumerable: true });
  }
  return result;
}
function keys(value: Record<string, unknown>, expected: readonly string[], path: string): void {
  for (const key of Object.keys(value)) if (!expected.includes(key)) fail(`${path}.${key}`, 'Unexpected operand.');
  for (const key of expected) if (!Object.hasOwn(value, key)) fail(`${path}.${key}`, 'Required explicit operand.');
}
function named(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim()) fail(path, 'Require a nonempty identity or source.');
  return value;
}
function number(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'Require a finite numeric value.');
  return value;
}
function nonnegative(value: unknown, path: string): number {
  const result = number(value, path); if (result < 0) fail(path, 'Require a nonnegative value.'); return result;
}
function positive(value: unknown, path: string): number {
  const result = number(value, path); if (result <= 0) fail(path, 'Require positive finite capacity or efficiency.'); return result;
}
function temperature(value: unknown, path: string): number {
  const result = number(value, path);
  if (result < -50 || result > 100) fail(path, 'Actual temperature must lie within -50 to 100 degrees Celsius.');
  return result;
}
function efficiencyElection(value: unknown, path: string): BoilerEfficiencyElection {
  const input = record(value, path);
  if (input.status === 'SOURCE_DEFAULT') {
    keys(input, ['status', 'source'], path);
    return Object.freeze({ status: 'SOURCE_DEFAULT', source: named(input.source, `${path}.source`) });
  }
  keys(input, ['status', 'valuePercentPCS', 'source'], path);
  const status = input.status;
  if (status !== 'CERTIFIED' && status !== 'JUSTIFIED' && status !== 'DECLARED') fail(`${path}.status`, 'Declare the independent efficiency status.');
  const valuePercentPCS = positive(input.valuePercentPCS, `${path}.valuePercentPCS`);
  // ✅ §8.19.3.1.3: PCS efficiency >= unity is refused BEFORE status reductions.
  if (valuePercentPCS >= 100) fail(`${path}.valuePercentPCS`, 'PCS pivot efficiency must be strictly below 100 percent before preprocessing.');
  return Object.freeze({ status, valuePercentPCS, source: named(input.source, `${path}.source`) });
}
function powerElection(value: unknown, path: string): BoilerPowerElection {
  const input = record(value, path);
  if (input.status === 'SOURCE_DEFAULT') {
    keys(input, ['status', 'source'], path);
    return Object.freeze({ status: 'SOURCE_DEFAULT', source: named(input.source, `${path}.source`) });
  }
  keys(input, ['status', 'value', 'source'], path);
  if (input.status !== 'MEASURED') fail(`${path}.status`, 'Declare MEASURED or explicitly elected SOURCE_DEFAULT.');
  return Object.freeze({ status: 'MEASURED', value: watts(nonnegative(input.value, `${path}.value`)), source: named(input.source, `${path}.source`) });
}
/** Capture without invoking getters; this raw snapshot is suitable for cross-mode identity and JSON transport. */
export function captureNaturalGasCondensingBoilerDeclaration(value: unknown): NaturalGasCondensingBoilerDeclaration {
  const path = 'boiler', input = record(value, path);
  keys(input, ['kind', 'fuel', 'technology', 'service', 'count', 'generatorId', 'generationId', 'groupId', 'productId',
    'source', 'basis', 'location', 'nominalPower', 'intermediatePower', 'nominalEfficiency', 'intermediateEfficiency',
    'standbyLoss', 'standbyAuxiliary', 'intermediateAuxiliary', 'nominalAuxiliary', 'wallLossCategory', ...('lowestWaterC' in input ? ['lowestWaterC'] : [])], path);
  if (input.kind !== 'NATURAL_GAS_CONDENSING_BOILER' || input.fuel !== 'NATURAL_GAS' || input.technology !== 'CONDENSING' ||
    input.service !== 'HEATING_ONLY' || input.count !== 1) fail(path, 'Supported scope is count 1 NATURAL_GAS CONDENSING HEATING_ONLY.');
  if (input.basis !== 'ACTUAL_DECLARATION' && input.basis !== 'REFERENCE_EQUIPMENT') fail(`${path}.basis`, 'Declare the actual product basis.');
  if (input.location !== 'HEATED_VOLUME' && input.location !== 'UNHEATED') fail(`${path}.location`, 'Declare actual installation location.');
  if (input.wallLossCategory !== 1 && input.wallLossCategory !== 2 && input.wallLossCategory !== 3)
    fail(`${path}.wallLossCategory`, 'Declare Table121 actual wall-loss property category 1, 2 or 3.');
  const nominalPower = watts(positive(input.nominalPower, `${path}.nominalPower`));
  const intermediatePower = watts(positive(input.intermediatePower, `${path}.intermediatePower`));
  if (intermediatePower >= nominalPower) fail(`${path}.intermediatePower`, 'Intermediate useful capacity must be below nominal capacity.');
  return Object.freeze({ kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING', service: 'HEATING_ONLY', count: 1,
    generatorId: named(input.generatorId, `${path}.generatorId`), generationId: named(input.generationId, `${path}.generationId`),
    groupId: named(input.groupId, `${path}.groupId`), productId: named(input.productId, `${path}.productId`),
    source: named(input.source, `${path}.source`), basis: input.basis, location: input.location,
    nominalPower, intermediatePower, wallLossCategory: input.wallLossCategory,
    nominalEfficiency: efficiencyElection(input.nominalEfficiency, `${path}.nominalEfficiency`),
    intermediateEfficiency: efficiencyElection(input.intermediateEfficiency, `${path}.intermediateEfficiency`),
    standbyLoss: powerElection(input.standbyLoss, `${path}.standbyLoss`),
    standbyAuxiliary: powerElection(input.standbyAuxiliary, `${path}.standbyAuxiliary`),
    intermediateAuxiliary: powerElection(input.intermediateAuxiliary, `${path}.intermediateAuxiliary`),
    nominalAuxiliary: powerElection(input.nominalAuxiliary, `${path}.nominalAuxiliary`),
    ...('lowestWaterC' in input ? { lowestWaterC: temperature(input.lowestWaterC, `${path}.lowestWaterC`) } : {}) });
}
const preparedObjects = new WeakSet<PreparedNaturalGasCondensingBoiler>();
const PCSI = 1.11; // ✅ §8.19 Table116, natural gas PCS/PCI.
/**
 * @source ✅ Arrêté du 4 août 2021, Annexe III §8.19.3.1.3–4, Eqs. 1072–1077 and Tables 118–119.
 * Conventional values require explicit selection. A measured zero stays zero.
 */
export function prepareNaturalGasCondensingBoiler(value: unknown, oneLine?: BoilerElectricityOnOneLine, rules?: BoilerRules): PreparedNaturalGasCondensingBoiler {
  const declaration = captureNaturalGasCondensingBoilerDeclaration(value);
  const pnKW = declaration.nominalPower / 1000, pintKW = declaration.intermediatePower / 1000;
  function efficiency(election: BoilerEfficiencyElection, nominal: boolean): number {
    if (election.status === 'SOURCE_DEFAULT') {
      const base = nominal ? (pnKW <= 400 ? 94 : 96.6) : (pnKW <= 400 ? 103 : 105.6);
      return (base + (pnKW <= 400 ? Math.log10(pnKW) : 0)) / PCSI;
    }
    const factor = election.status === 'CERTIFIED' ? 1 : election.status === 'JUSTIFIED' ? .9 : .8;
    return election.valuePercentPCS * factor;
  }
  function power(election: BoilerPowerElection, sourceValue: number): Watts {
    return watts(nonnegative(election.status === 'MEASURED' ? election.value : sourceValue, 'boiler.preparedPower'));
  }
  /**
   * 🔧 The printed Th-BCE 2020 Eq. 1074, 1000·c5·Pn^c6·Pn, gives
   * about 25.6 kW of standby loss at 22 kW. This model therefore uses
   * Th-BCE 2012 §10.18.3 Eq. 1188 as an engineering convention.
   * Qp0 = Pn × (E + F × log10 Pn) / 100, with both powers in kW.
   * The fan descriptions in Table 121 identify the matching 2020 categories.
   * Category 1 without a fan uses E = 2.5 and F = −0.8. Category 2 with a fan
   * uses E = 1.75 and F = −0.55. A flue damper (category 3) needs a measured
   * value. Above 400 kW, the text leaves open whether the percentage or Qp0
   * stays constant, so a measured value is required there too.
   */
  function defaultStandbyLoss(): number {
    if (declaration.wallLossCategory === 3) fail('boiler.standbyLoss',
      'No attributable default stand-by loss for wall category 3 (flue damper); declare a measured Q_po_30.');
    if (pnKW > 400) fail('boiler.standbyLoss',
      'The default stand-by loss above 400 kW is unresolved; declare a measured Q_po_30.');
    const row = declaration.wallLossCategory === 1 ? { e: 2.5, f: -.8 } : { e: 1.75, f: -.55 };
    return 1000 * pnKW * (row.e + row.f * Math.log10(pnKW)) / 100;
  }
  const nominalEfficiencyPercentPCS = positive(efficiency(declaration.nominalEfficiency, true), 'boiler.nominalEfficiency');
  const result: PreparedNaturalGasCondensingBoiler = Object.freeze({ declaration,
    generatorId: declaration.generatorId, generationId: declaration.generationId, groupId: declaration.groupId,
    nominalEfficiencyPercentPCS,
    intermediateEfficiencyPercentPCS: positive(efficiency(declaration.intermediateEfficiency, false), 'boiler.intermediateEfficiency'),
    standbyLoss: watts(lossAtRest(power(declaration.standbyLoss, declaration.standbyLoss.status === 'MEASURED' ? 0 : defaultStandbyLoss()), nominalEfficiencyPercentPCS, rules)),
    standbyAuxiliary: power(declaration.standbyAuxiliary, 20),
    intermediateAuxiliary: power(declaration.intermediateAuxiliary, 15 * pintKW ** .48),
    nominalAuxiliary: power(declaration.nominalAuxiliary, 45 * pnKW ** .48), ...(oneLine === undefined ? {} : { oneLine }), ...(rules === undefined ? {} : { rules }) });
  preparedObjects.add(result); return result;
}
/**
 * @source ✅ Annexe III §8.19.3.2/.4/.6, Eqs. 1078–1080, 1086–1088, 1099–1109 and 1116–1118,
 * Tables 120–122. For heating only, Rpuisdispo = 1.
 * 🔧 AMB-069/070, DEC007: unequal standby→intermediate→nominal auxiliary interpolation corrects printed 1093/1096;
 * active gas=(supplied+modeledLoss)/PCSI, idle gas=modeledLoss retains printed 1098/1108.
 * Signed thermalLossEnergy is a source-modeled term, not physical certification.
 * Component ambient output is NOT generation recovery: caller owns §11.1 allocation and h+1 injection.
 */
export function calculateNaturalGasCondensingBoilerHour(system: PreparedNaturalGasCondensingBoiler, value: NaturalGasCondensingBoilerHourRequest) {
  if (!preparedObjects.has(system)) fail('boiler', 'Use the prepared immutable boiler, not a forged or JSON-cloned prepared object.');
  const input = record(value, 'request');
  keys(input, ['generatorId', 'generationId', 'groupId', 'endHour', 'enabled', 'requestedEnergyIncludingCarry',
    'waterTemperatureC', 'ambientTemperatureC', 'previous'], 'request');
  const previous = record(input.previous, 'request.previous');
  keys(previous, ['generatorId', 'generationId', 'groupId', 'endHour', 'suppliedEnergy', 'waterTemperatureC'], 'request.previous');
  for (const key of ['generatorId', 'generationId', 'groupId'] as const) {
    if (input[key] !== system[key]) fail(`request.${key}`, 'Request must belong to the actual prepared boiler.');
    if (previous[key] !== system[key]) fail(`request.previous.${key}`, 'Adjacent state must belong to the same boiler.');
  }
  const endHour = number(input.endHour, 'request.endHour');
  if (!Number.isSafeInteger(endHour) || endHour < 1) fail('request.endHour', 'Require a complete positive safe-integer hour.');
  if (previous.endHour !== endHour - 1) fail('request.previous.endHour', 'Require the actual adjacent predecessor, including explicit startup hour zero.');
  if (typeof input.enabled !== 'boolean') fail('request.enabled', 'Declare actual generation authorization.');
  const requestedEnergy = wattHours(nonnegative(input.requestedEnergyIncludingCarry, 'request.requestedEnergyIncludingCarry'));
  const requestedWaterC = temperature(input.waterTemperatureC, 'request.waterTemperatureC');
  const lowestWaterC = lowestWaterOf('CONDENSING', system.declaration, system.rules);
  // ✅ AMB-190. §8.19.3.1.2 and Eq1083: a condensing boiler that works has water of at least 30 °C.
  const waterTemperatureC = input.enabled && requestedEnergy > 0 ? celsius(Math.max(lowestWaterC, requestedWaterC)) : requestedWaterC;
  const ambientTemperatureC = temperature(input.ambientTemperatureC, 'request.ambientTemperatureC');
  const previousSupplied = nonnegative(previous.suppliedEnergy, 'request.previous.suppliedEnergy');
  const previousWater = temperature(previous.waterTemperatureC, 'request.previous.waterTemperatureC');
  if (previousSupplied > 0 && previousWater < lowestWaterC) fail('request.previous.waterTemperatureC', 'Actual prior active boiler water must have at least the lowest temperature of its water.');
  const d = system.declaration, efficiencyRule = system.rules?.efficiency;
  function standbyLoss(water: number): number {
    // ✅ Eq1080 physical nonnegative temperature difference; avoids negative fractional powers/NaN.
    return nonnegative(system.standbyLoss * (Math.max(0, water - ambientTemperatureC) / 30) ** 1.25, 'boiler.hour.standbyLoss');
  }
  let maximumPower = watts(0), intermediatePower = watts(0), suppliedEnergy = wattHours(0);
  let thermalLossEnergy = wattHours(0), auxiliaryEnergy = wattHours(0), gasEnergy = wattHours(0);
  let nominalEfficiencyPercentPCS: number | undefined, intermediateEfficiencyPercentPCS: number | undefined;
  if (input.enabled) {
    auxiliaryEnergy = wattHours(system.standbyAuxiliary);
    if (requestedEnergy > 0) {
      nominalEfficiencyPercentPCS = positive(correctedEfficiencyPercentPCS(system.nominalEfficiencyPercentPCS, 'nominal', waterTemperatureC, 'CONDENSING', efficiencyRule), 'boiler.hour.nominalEfficiency');
      intermediateEfficiencyPercentPCS = positive(correctedEfficiencyPercentPCS(system.intermediateEfficiencyPercentPCS, 'intermediate', waterTemperatureC, 'CONDENSING', efficiencyRule), 'boiler.hour.intermediateEfficiency');
      maximumPower = watts(positive(d.nominalPower * nominalEfficiencyPercentPCS / system.nominalEfficiencyPercentPCS, 'boiler.hour.maximumPower'));
      intermediatePower = watts(positive(d.intermediatePower * intermediateEfficiencyPercentPCS / system.intermediateEfficiencyPercentPCS, 'boiler.hour.intermediatePower'));
      // AMB-574: warm water can make the power at part load the larger one. The boiler then cycles at every load.
      suppliedEnergy = wattHours(Math.min(requestedEnergy, maximumPower));
      const nominalLoss = maximumPower * (100 / nominalEfficiencyPercentPCS - 1);
      const intermediateLoss = intermediatePower * (100 / intermediateEfficiencyPercentPCS - 1);
      const lower = suppliedEnergy <= intermediatePower;
      const fraction = lower ? suppliedEnergy / intermediatePower : (suppliedEnergy - intermediatePower) / (maximumPower - intermediatePower);
      thermalLossEnergy = wattHours(efficiencyRule !== undefined ? lossInUse(suppliedEnergy, { maximum: maximumPower, intermediate: d.intermediatePower }, { nominal: nominalEfficiencyPercentPCS, intermediate: intermediateEfficiencyPercentPCS }, standbyLoss(waterTemperatureC), system.intermediateEfficiencyPercentPCS * PCSI)
        : lower ? fraction * intermediateLoss + (1 - fraction) * standbyLoss(waterTemperatureC)
        : fraction * nominalLoss + (1 - fraction) * intermediateLoss);
      // AMB-069, DEC007 explicit correction assumption, not an official erratum or a Waux_min invention.
      auxiliaryEnergy = wattHours(electricityOfWorkingBoiler(system, suppliedEnergy, { maximum: maximumPower, intermediate: intermediatePower }, 1));
      gasEnergy = wattHours(nonnegative((suppliedEnergy + thermalLossEnergy) / PCSI, 'boiler.hour.gasEnergy'));
    } else {
      // ✅ Eqs1105/1107: only h-1 supplied heat matters; never cache the last active event.
      thermalLossEnergy = wattHours(previousSupplied > 0 ? standbyLoss(previousWater) : 0);
      gasEnergy = thermalLossEnergy; // AMB-070, DEC007 printed idle branch, intentionally NOT divided by PCSI.
    }
  }
  number(thermalLossEnergy, 'boiler.hour.thermalLossEnergy');
  number(auxiliaryEnergy, 'boiler.hour.auxiliaryEnergy');
  const wallShare = suppliedEnergy > 0 ? .3 : d.wallLossCategory === 1 ? .5 : d.wallLossCategory === 2 ? .75 : 1;
  const componentAmbientEnergy = wattHours(number(d.location === 'HEATED_VOLUME' ? wallShare * thermalLossEnergy + auxiliaryEnergy : 0, 'boiler.hour.componentAmbientEnergy'));
  const state: NaturalGasCondensingBoilerState = Object.freeze({ generatorId: system.generatorId, generationId: system.generationId,
    groupId: system.groupId, endHour, suppliedEnergy, waterTemperatureC });
  return Object.freeze({ generatorId: system.generatorId, generationId: system.generationId, groupId: system.groupId,
    service: 'HEATING_ONLY' as const, endHour, enabled: input.enabled, requestedEnergy, maximumPower, intermediatePower,
    maximumEnergy: wattHours(maximumPower), availableEnergy: wattHours(maximumPower), suppliedEnergy,
    remainingEnergy: wattHours(requestedEnergy - suppliedEnergy), thermalLossEnergy, gasEnergy, auxiliaryEnergy, componentAmbientEnergy,
    loadingRatio: maximumPower > 0 ? suppliedEnergy / maximumPower : 0,
    efficiency: gasEnergy > 0 ? suppliedEnergy / gasEnergy : 0,
    correctedEfficiencies: Object.freeze({ nominalPercentPCS: nominalEfficiencyPercentPCS, intermediatePercentPCS: intermediateEfficiencyPercentPCS }),
    gas: Object.freeze({ endUse: 'HEATING' as const, sourceUse: 1 as const, carrier: 'NATURAL_GAS' as const, sourceCarrier: 10 as const, energy: gasEnergy }),
    electricity: Object.freeze({ endUse: 'HEATING' as const, sourceUse: 1 as const, carrier: 'ELECTRICITY' as const, sourceCarrier: 50 as const, energy: auxiliaryEnergy }),
    state, nextState: state });
}
