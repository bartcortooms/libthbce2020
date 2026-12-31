/**
 * AMB-171 and AMB-172. The air that leaves the fan of an extraction system, for a machine that takes its heat from it
 * (Annexe III §6.5, Eqs. 647–654, p. 408, and §8.26, Eq. 1407, p. 919).
 */
import type { DhInstalledVentilation } from './dh-supply-flow.js';
import { calculateExtractionUnits, type DhResidentialExtractionSystem } from './dh-single-flow.js';

/** What the calculation needs to know of the extracted air beside the ventilation itself. */
export interface ExtractedAirSource {
  /** `systemId` of the extraction. Only needed when the dwelling has several. */
  readonly systemId?: string;
  /** AMB-213: for a mean home whose ventilation is the sum of several units, the unit that feeds the water heater. Not with `systemId`. */
  readonly ownUnit?: ExtractionUnitOfHomes;
  /**
   * AMB-213: the whole air of the unit as a multiple of its air for the mean home, at least 1. One unit for a building of flats has the number
   * of all its homes here. Leave it out when each home has a unit of its own and all of them are the same.
   */
  readonly timesMeanHome?: number;
  /** `R_rep` (Eq. 650), thermal resistance of the ducts outside the heated volume, m²·K/W. */
  readonly outsideDuctResistanceM2KPerW: number;
  /** `b` of the space around those ducts (Eq. 649): 1 outdoors, 0 as warm as the rooms. */
  readonly ductAmbientReductionFactor: number;
  /** `Tair_lim` (Eq. 1453): the machine does not cool the air below this temperature, °C. */
  readonly lowestOutletC: number | 'NONE';
}

export interface ExtractedAirHour {
  readonly temperatureC: number;
  readonly massFlowKgPerS: number;
}

/** The rooms at the end of the hour before, and the outdoor air of this hour. */
export interface ExtractedAirConditions {
  readonly roomC: number;
  readonly roomDensityKgPerM3: number;
  readonly outdoorC: number;
}

export interface ExtractionPath {
  /** Air that leaves the rooms, and air that the fan moves with the leaks of the ducts, m³/h. Both positive. */
  readonly roomsM3PerHour: number;
  readonly fanM3PerHour: number;
  readonly outsideDuctAreaM2: number;
  readonly fanW: number;
}

/** One unit of a building, with its air, ducts and fan divided by the number of all homes, as the ventilation of the mean home is. */
export interface ExtractionUnitOfHomes extends ExtractionPath {
  readonly unitId: string;
  /**
   * AMB-286: the unit draws from other homes of the building, so it is no part of this ventilation. Its values and `timesMeanHome` are then those of its
   * own homes. Their air is taken to be as warm as that of these homes.
   */
  readonly ofOtherHomes?: true;
}

const AIR_HEAT_CAPACITY = 1006; // J/(kg·K), p. 408.
/** Eq. 650. Resistance between the outside of a duct and the air around it, m²·K/W. */
const DUCT_SURFACE_RESISTANCE = 0.02;
/** `pel` in Eq. 653: the part of the electricity of the fan that warms the air. */
const FAN_HEAT_FRACTION = 0.8;

/** Eqs. 647–654. The flows are positive here. The text prints extracted flows as negative and takes their absolute value. */
export function calculateExtractedAir({ roomsM3PerHour, fanM3PerHour, outsideDuctAreaM2, fanW }: ExtractionPath,
  { outsideDuctResistanceM2KPerW, ductAmbientReductionFactor: b }: Pick<ExtractedAirSource, 'outsideDuctResistanceM2KPerW' | 'ductAmbientReductionFactor'>,
  { roomC, roomDensityKgPerM3, outdoorC }: ExtractedAirConditions): ExtractedAirHour {
  const massFlowKgPerS = roomDensityKgPerM3 * fanM3PerHour / 3600; // Eq. 654
  const aroundC = (1 - b) * roomC + b * outdoorC; // Eq. 649
  const mixedC = (roomsM3PerHour * roomC + (fanM3PerHour - roomsM3PerHour) * aroundC) / fanM3PerHour; // Eq. 648
  const conductance = outsideDuctAreaM2 / (outsideDuctResistanceM2KPerW + DUCT_SURFACE_RESISTANCE); // Eqs. 650–651
  const capacity = AIR_HEAT_CAPACITY * massFlowKgPerS;
  const afterDuctsC = mixedC - (mixedC - aroundC) * (1 - Math.exp(-conductance / capacity)); // Eq. 647
  const temperatureC = afterDuctsC + FAN_HEAT_FRACTION * fanW / capacity; // Eq. 653
  if (!(massFlowKgPerS > 0) || !Number.isFinite(temperatureC)) throw new Error('The extracted air needs a positive flow and a finite temperature.');
  return Object.freeze({ temperatureC, massFlowKgPerS });
}

const SUPPLY_ONLY = 'Ventilation that only blows air in has no extracted air. The air leaves through outlets and leaks.';
const BALANCED = 'Balanced ventilation with a heat exchanger is not calculated as the source. Whether the machine gets the air before or after the exchanger changes the result, and the text leaves room for both.';

/** The extraction of the flats, also when a balanced unit for other rooms stands beside it (AMB-434). */
const extractionIn = (system: DhInstalledVentilation): DhInstalledVentilation => system.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW' ? system.besideExtraction ?? system : system;

/** Why this ventilation cannot feed the machine, with the field to look at. */
export function extractedAirIssue(ventilation: DhInstalledVentilation, source: Pick<ExtractedAirSource, 'systemId' | 'ownUnit'>): { readonly at: 'ventilation' | 'systemId' | 'ownUnit'; readonly message: string } | undefined {
  const { systemId, ownUnit } = source, system = extractionIn(ventilation);
  if (system.kind === 'FIXED_RESIDENTIAL_SINGLE_FLOW_SUPPLY') return { at: 'ventilation', message: SUPPLY_ONLY };
  if (system.kind === 'FIXED_RESIDENTIAL_DOUBLE_FLOW') return { at: 'ventilation', message: BALANCED };
  const others = system.kind === 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION' ? system.otherSystems ?? [] : [];
  const names = [system, ...others].map(unit => unit.systemId);
  if (systemId === undefined) return names.length === 1 ? ownUnit && ownUnitIssue(system, ownUnit)
    : { at: 'systemId', message: `Name the extraction system that feeds the machine: ${names.join(', ')}.` };
  return names.includes(systemId) ? undefined
    : { at: 'systemId', message: `The dwelling has no extraction system ${systemId}. It has: ${names.join(', ')}.` };
}

/** Not the area of the ducts: that of a mean unit stands for the leaks of ducts of several classes (AMB-189). */
const pathKeys = ['roomsM3PerHour', 'fanM3PerHour', 'fanW'] as const;

/** The whole path of the extraction that feeds the machine, for the mean home. */
export function extractionPathOf(system: DhResidentialExtractionSystem, { systemId }: Pick<ExtractedAirSource, 'systemId'> = {}): ExtractionPath {
  const units = calculateExtractionUnits(system), { extractMouth, extractFanW } = units.find(unit => unit.systemId === systemId) ?? units[0];
  return { roomsM3PerHour: extractMouth.groupFlow, fanM3PerHour: extractMouth.fanFlow,
    outsideDuctAreaM2: extractMouth.outsideHeatedVolumeDuctAreaM2, fanW: extractFanW };
}

function ownUnitIssue(system: DhResidentialExtractionSystem, ownUnit: ExtractionUnitOfHomes) {
  if (ownUnit.ofOtherHomes) return undefined;
  const whole = extractionPathOf(system), larger = pathKeys.find(key => ownUnit[key] > whole[key] * (1 + 1e-6));
  return larger === undefined ? undefined : { at: 'ownUnit' as const, message: `The unit ${ownUnit.unitId} is a part of the ventilation, and its ${larger} is larger than that of the whole.` };
}

/**
 * The air of the whole unit, which every machine on it gets (AMB-213): Eq. 1453 (p. 929) divides it by `Rdim` only, the equal machines of one
 * generator, and here a generator has one. One function per year, because the flows and the fan are weekly means (Eqs. 403 and 641).
 */
export function prepareExtractedAir(system: DhInstalledVentilation, source: Omit<ExtractedAirSource, 'lowestOutletC'>): (conditions: ExtractedAirConditions) => ExtractedAirHour {
  const issue = extractedAirIssue(system, source);
  if (issue !== undefined) throw new Error(issue.message);
  const home = source.ownUnit ?? extractionPathOf(extractionIn(system) as DhResidentialExtractionSystem, source), { timesMeanHome: times = 1 } = source;
  const unit = { roomsM3PerHour: times * home.roomsM3PerHour, fanM3PerHour: times * home.fanM3PerHour, outsideDuctAreaM2: times * home.outsideDuctAreaM2, fanW: times * home.fanW };
  return conditions => calculateExtractedAir(unit, source, conditions);
}

/**
 * AMB-173. The most heat that the machine can give when its air may not become colder than `lowestOutletC`
 * (Eqs. 1453–1455, p. 929). `heatW` and `electricityW` are those of full load. A machine that gives no more heat than it uses
 * electricity takes nothing from the air, so its own heat comes back.
 */
export function mostHeatFromExtractedAir(heatW: number, electricityW: number, { temperatureC, massFlowKgPerS }: ExtractedAirHour, lowestOutletC: number | 'NONE'): number {
  if (heatW <= electricityW) return heatW;
  const fromAirW = massFlowKgPerS * AIR_HEAT_CAPACITY * Math.max(0, temperatureC - (lowestOutletC === 'NONE' ? NO_LIMIT_C : lowestOutletC));
  return fromAirW * heatW / (heatW - electricityW);
}

/** The text gives −99 °C to a machine without such a limit (p. 1708, for another sort of machine on extracted air). */
const NO_LIMIT_C = -99;
