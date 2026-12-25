/**
 * The ground as a source of heat, apart from the machine that uses it. It gives the temperature that a machine works
 * with and the electricity of the pump that moves the water. It knows no machine: it takes the heat that was put into
 * the ground, negative when heat is taken out. So a machine that heats and a circuit that cools can use the same one.
 *
 * ✅ Annexe III §8.26 (pp. 912–929): water with antifreeze that runs through the ground, `idamont-eau-type` 1.
 * ✅ Annexe III §8.27 (pp. 930–934): pipes with refrigerant in the soil.
 * The text tells these two apart, and not a vertical probe from a horizontal collector (AMB-133).
 */
import { type Celsius, type WattHours, celsius, wattHours } from '../../utils/units.js';
import type { GroundCoolingState } from './ground-cooling.js';

/** What both kinds of pipes in the ground need: the undisturbed ground over the year, and how well heat gets to the pipes. */
interface GroundPipes {
  /** `θmin_source` and `θmax_source` (Tables 243 and 244): the coldest and warmest month of the ground around the pipes. */
  readonly minimumGroundC: number;
  readonly maximumGroundC: number;
  /** `idmois_mini`, 1 to 12: the month with the lowest temperature of the ground. */
  readonly coldestMonth: number;
  /** `Rb` in K·m/W, for one metre of pipe or probe. */
  readonly thermalResistanceMKPerW: number;
  /** `L` in m: all probes or pipes together. */
  readonly totalLengthM: number;
  readonly source: string;
}

/**
 * Water with antifreeze in a closed circuit, in vertical probes or in a horizontal collector. Both take the same fields.
 * A horizontal collector lies in ground that changes more over the year, so its temperatures lie further apart.
 */
export interface GroundWaterCircuit extends GroundPipes {
  readonly kind: 'WATER_CIRCUIT_IN_GROUND';
  /** `ΔθEvap_CH`: how much the water cools in the machine. SOURCE_DEFAULT is the 5 K of Table 243. */
  readonly coolingOfWater: { readonly status: 'SOURCE_DEFAULT' } | { readonly status: 'DECLARED'; readonly kelvin: number };
  readonly pump: GroundPump;
}
/** Refrigerant evaporates in the pipes themselves. There is no water and no pump (Eq. 1465). */
export interface RefrigerantInGround extends GroundPipes {
  readonly kind: 'REFRIGERANT_PIPES_IN_GROUND';
}
export type GroundSourceDeclaration = GroundWaterCircuit | RefrigerantInGround;

export interface GroundPump {
  /** `idgest_captage` with `idgest_pompe_captage_cont_var`: always on, on with the machine, or following its load. */
  readonly control: 'PERMANENT' | 'ON_DEMAND' | 'ON_DEMAND_VARIABLE_SPEED';
  /** `Ppompes_captage`: only the part that the tested performance of the machine does not contain (pp. 912–915). */
  readonly powerW: number;
}

/** What the next hour needs to know. Heat put into the ground is positive, heat taken out is negative (`Φrejet`). */
export interface GroundSourceState {
  readonly heatIntoGroundWh: WattHours;
  /** Only with cooling: the part of the exchanger, already inside the sum above, and what the next hour of cooling needs. */
  readonly cooling?: GroundCoolingState;
}

export interface GroundTemperatures {
  /** `θb`: the ground of this month without the machine. */
  readonly groundC: Celsius;
  /** `θf`: the fluid that comes out of the ground. */
  readonly fluidC: Celsius;
  /** `θamont`: the temperature with which the tables of performance are read. */
  readonly sourceC: Celsius;
}

export interface GroundSource {
  readonly kind: GroundSourceDeclaration['kind'];
  /** Before the first hour of the year no heat was exchanged (Eq. 1410: Φrejet(0) = 0). */
  readonly initialState: GroundSourceState;
  /** `month` is that of the calendar, 1 to 12. */
  temperatures(month: number, previous: GroundSourceState): GroundTemperatures;
  /** Electricity in one hour of the pump. `load` is the load of the machine over the hour, `τcharge`, 0 to 1. */
  pumpElectricity(load: number): WattHours;
}

/** ✅ Table 243, p. 914: ΔθEvap_CH has 5 K as its default, and so has ΔθCond_FR. */
const DEFAULT_WATER_DIFFERENCE_K = 5;
/** ✅ Eq. 1445, p. 926: a pump of variable speed does not go below this share of its power while it runs. */
const LEAST_PUMP_SHARE = 0.3;
/** ✅ Table 245, p. 934: temperature of the soil, and of the test bath in which the machine performs the same. */
const SOIL_C: readonly number[] = [-5, 0, 5, 10];
const BATH_C: readonly number[] = [-4, 1.5, 4, 6.5];

/** Keeps the address of the refused field, below the declaration of the source. */
export class GroundSourceInputError extends Error {
  constructor(readonly field: string, message: string, subject = 'Ground source') {
    super(`${subject}${field === '' ? '' : ` ${field}`}: ${message}`);
    this.name = 'GroundSourceInputError';
  }
}
function requireField(ok: boolean, field: string, message: string): asserts ok {
  if (!ok) throw new GroundSourceInputError(field, message);
}
const within = (value: unknown, low: number, high: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;

const PIPE_FIELDS = ['kind', 'minimumGroundC', 'maximumGroundC', 'coldestMonth', 'thermalResistanceMKPerW', 'totalLengthM', 'source'];

function requireFields(value: object, fields: readonly string[], prefix = ''): void {
  for (const key of Object.keys(value)) requireField(fields.includes(key), prefix + key, 'unknown field.');
}
const isObject = (value: unknown): value is object => value !== null && typeof value === 'object' && !Array.isArray(value);

function validatePipes(pipes: GroundSourceDeclaration): void {
  // The method has no default for any of these (Tables 243 and 244): the designer of the probes knows them.
  requireField(within(pipes.minimumGroundC, -50, 100), 'minimumGroundC', 'declare the ground in its coldest month in °C.');
  requireField(within(pipes.maximumGroundC, pipes.minimumGroundC, 100), 'maximumGroundC',
    'declare the ground in its warmest month in °C, not below the coldest.');
  requireField(within(pipes.coldestMonth, 1, 12) && Number.isInteger(pipes.coldestMonth), 'coldestMonth', 'declare a month from 1 to 12.');
  requireField(within(pipes.thermalResistanceMKPerW, 0, Number.MAX_VALUE), 'thermalResistanceMKPerW', 'declare Rb in K·m/W, 0 or more.');
  requireField(within(pipes.totalLengthM, Number.MIN_VALUE, Number.MAX_VALUE), 'totalLengthM', 'declare the length of all probes or pipes in m, above 0.');
  requireField(typeof pipes.source === 'string' && pipes.source.trim() !== '', 'source', 'say where the values come from.');
}

function validateCircuit({ coolingOfWater, pump }: GroundWaterCircuit): void {
  requireField(isObject(coolingOfWater) && ['SOURCE_DEFAULT', 'DECLARED'].includes(coolingOfWater.status), 'coolingOfWater',
    'choose SOURCE_DEFAULT or declare the difference in kelvin.');
  requireFields(coolingOfWater, coolingOfWater.status === 'DECLARED' ? ['status', 'kelvin'] : ['status'], 'coolingOfWater.');
  requireField(coolingOfWater.status === 'SOURCE_DEFAULT' || within(coolingOfWater.kelvin, 0, 50), 'coolingOfWater.kelvin', 'declare 0 to 50 K.');
  requireField(isObject(pump), 'pump', 'declare the control and the power of the pump.');
  requireFields(pump, ['control', 'powerW'], 'pump.');
  requireField(['PERMANENT', 'ON_DEMAND', 'ON_DEMAND_VARIABLE_SPEED'].includes(pump.control), 'pump.control',
    'choose PERMANENT, ON_DEMAND or ON_DEMAND_VARIABLE_SPEED.');
  requireField(within(pump.powerW, 0, Number.MAX_VALUE), 'pump.powerW', 'declare the power in W, 0 or more.');
}

/** Refuse a declaration that cannot be calculated. Other sources of water (types 2 to 5 of Table 243) are not in the library. */
export function validateGroundSource(declaration: GroundSourceDeclaration): void {
  requireField(isObject(declaration), 'kind', 'declare the pipes in the ground.');
  const water = declaration.kind === 'WATER_CIRCUIT_IN_GROUND';
  requireField(water || declaration.kind === 'REFRIGERANT_PIPES_IN_GROUND', 'kind',
    'choose WATER_CIRCUIT_IN_GROUND or REFRIGERANT_PIPES_IN_GROUND. Ground water that is pumped up and water loops are not calculated.');
  requireFields(declaration, water ? [...PIPE_FIELDS, 'coolingOfWater', 'pump'] : PIPE_FIELDS);
  validatePipes(declaration);
  if (water) validateCircuit(declaration);
}

/** ✅ Eqs. 1408–1409 (p. 920) and 1461–1462 (pp. 933–934): a sine over the year, lowest in the coldest month. */
export function groundTemperatureOfMonth(pipes: Pick<GroundPipes, 'minimumGroundC' | 'maximumGroundC' | 'coldestMonth'>, month: number): number {
  const mean = (pipes.minimumGroundC + pipes.maximumGroundC) / 2;
  const swing = (pipes.maximumGroundC - pipes.minimumGroundC) / 2;
  return mean + swing * Math.sin(2 * Math.PI * month / 12 + Math.PI * (3 / 2 - pipes.coldestMonth / 6));
}

/** ✅ Table 245, p. 934: straight lines between the columns. 🔧 AMB-136: outside the table the last value is kept. */
export function bathTemperatureOfSoil(soilC: number): number {
  const last = SOIL_C.length - 1;
  if (soilC <= SOIL_C[0]!) return BATH_C[0]!;
  if (soilC >= SOIL_C[last]!) return BATH_C[last]!;
  const upper = SOIL_C.findIndex(value => soilC <= value);
  const share = (soilC - SOIL_C[upper - 1]!) / (SOIL_C[upper]! - SOIL_C[upper - 1]!);
  return BATH_C[upper - 1]! + share * (BATH_C[upper]! - BATH_C[upper - 1]!);
}

/** ✅ Eqs. 1427 (p. 923) and 1440 (p. 926). 🔧 AMB-134: no difference after an hour in which no heat was exchanged. */
function meanOfWater(fluidC: number, heatIntoGround: number, coolingK: number, warmingK: number): number {
  if (heatIntoGround === 0) return fluidC;
  return fluidC + (heatIntoGround < 0 ? -coolingK : warmingK) / 2;
}

/** ✅ Eqs. 1441, 1444, 1445 and 1448, pp. 926–927. 🔧 AMB-135: a permanent pump runs all year with a machine for hot water. */
function pumpPower({ control, powerW }: GroundPump, load: number): number {
  if (control === 'PERMANENT') return powerW;
  if (load === 0) return 0;
  return control === 'ON_DEMAND' ? powerW : powerW * Math.max(load, LEAST_PUMP_SHARE);
}

/** `warmingOfWaterK` is `ΔθCond_FR`: how much the water warms where it takes heat out of the house. */
export function prepareGroundSource(declaration: GroundSourceDeclaration, warmingOfWaterK = DEFAULT_WATER_DIFFERENCE_K): GroundSource {
  validateGroundSource(declaration);
  const { thermalResistanceMKPerW, totalLengthM } = declaration;
  const circuit = declaration.kind === 'WATER_CIRCUIT_IN_GROUND' ? declaration : undefined;
  const coolingK = circuit?.coolingOfWater.status === 'DECLARED' ? circuit.coolingOfWater.kelvin : DEFAULT_WATER_DIFFERENCE_K;
  return Object.freeze({
    kind: declaration.kind,
    initialState: Object.freeze({ heatIntoGroundWh: wattHours(0) }),
    temperatures(month: number, previous: GroundSourceState): GroundTemperatures {
      if (!Number.isInteger(month) || month < 1 || month > 12) throw new RangeError(`The ground needs a month from 1 to 12, not ${month}.`);
      const heat = previous.heatIntoGroundWh;
      if (!Number.isFinite(heat)) throw new Error('The ground needs the heat that was exchanged in the hour before.');
      const groundC = groundTemperatureOfMonth(declaration, month);
      // ✅ Eqs. 1410 (p. 920) and 1463 (p. 934). The heat of one hour in Wh is its mean power in W.
      const fluidC = groundC + heat * thermalResistanceMKPerW / totalLengthM;
      if (fluidC < -50 || fluidC > 100) {
        throw new Error(`The fluid would leave the ground at ${fluidC.toFixed(1)} °C. Check totalLengthM and thermalResistanceMKPerW against the power of the machine.`);
      }
      const sourceC = circuit === undefined ? bathTemperatureOfSoil(fluidC) : meanOfWater(fluidC, heat, coolingK, warmingOfWaterK);
      return { groundC: celsius(groundC), fluidC: celsius(fluidC), sourceC: celsius(sourceC) };
    },
    pumpElectricity(load: number): WattHours {
      if (!Number.isFinite(load) || load < 0) throw new Error('The pump of the ground needs a load of 0 or more.');
      return wattHours(circuit === undefined ? 0 : pumpPower(circuit.pump, load));
    }
  });
}

/** What one machine for heating and hot water did in an hour, in the terms of §8.17.3.7. */
export interface LoadOfHour {
  /** `Rfonct,ecs`: part of the hour that hot water took at full power. */
  readonly hotWaterFraction: number;
  /** `Rpui_dispo`: part of the hour that was left for heating. 0 outside the heating season. */
  readonly heatingAvailableFraction: number;
  /** `τcharge,ch`: load of heating within that part. */
  readonly heatingLoad: number;
  readonly heatingAuthorized: boolean;
}

/** `τcharge`, pp. 677 and 680: the load of heating counts for the time that hot water left. */
export function loadOfHour(hour: LoadOfHour): number {
  return hour.hotWaterFraction + hour.heatingAvailableFraction * hour.heatingLoad;
}

/**
 * ✅ Eq. 1055, p. 687: the electricity of the source goes to hot water by its share of the time, and the rest to heating.
 * Without load it goes to heating in the heating season, and to hot water outside it.
 * 🔧 AMB-135: the page prints the cell of cooling for that rest, although the machine heats.
 */
export function splitSourceElectricity(energy: WattHours, hour: LoadOfHour): { readonly heating: WattHours; readonly ecs: WattHours } {
  const load = loadOfHour(hour);
  const share = load > 0 ? hour.hotWaterFraction / load : hour.heatingAuthorized ? 0 : 1;
  const ecs = wattHours(energy * share);
  return { heating: wattHours(energy - ecs), ecs };
}
