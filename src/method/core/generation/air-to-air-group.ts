/**
 * AMB-261: the reversible air/air machines of one generation « sans priorité » (Annexe III §8.17.3.7.2.1, pp. 674–677). They share each
 * demand in proportion to their nominal power, and what they leave is carried over by the generation (Eq. 1028).
 */
import { type Watts, type WattHours, wattHours, watts } from '../../utils/units.js';
import {
  type AirToAirReversibleGenerator, type AirToAirReversibleHourRequest, type AirToAirReversibleHourResult, type PreparedAirToAirReversible, type StandbyOfCoolingMode,
  calculateAirToAirReversibleHour, otherMachine, prepareAirToAirReversible,
} from './air-to-air-cooling.js';
import { AIR_AIR_HEATING_MATRIX } from './air-to-air-heat-pump.js';
import { pivotCell } from './heating-thermodynamic-matrix.js';

interface MachineOfGroup {
  readonly machine: PreparedAirToAirReversible;
  /** Eqs. 1017 and 1018: the nominal power of the machine, times the number of equal ones, over that of the generation. */
  readonly shares: { readonly heating: number; readonly cooling: number };
}
export interface PreparedAirToAirGroup {
  readonly generatorId: string;
  readonly generationId: string;
  readonly groupId: string;
  readonly machines: readonly MachineOfGroup[];
}

/** The heating power at the rating point: as declared, or the product of the two cells of a full table. */
function nominalHeatingW({ declaration, heating }: PreparedAirToAirReversible): number {
  if ('performance' in declaration.heating) return declaration.heating.performance.nominalHeatingPowerAt7W;
  return pivotCell(AIR_AIR_HEATING_MATRIX, heating.cop) * pivotCell(AIR_AIR_HEATING_MATRIX, heating.absorbedPowerW);
}

export function prepareAirToAirGroup(product: AirToAirReversibleGenerator, standby?: StandbyOfCoolingMode): PreparedAirToAirGroup {
  const { generatorId, generationId, groupId, others = [] } = product;
  const machines = [product, ...others.map(other => otherMachine(product, other))].map(machine => prepareAirToAirReversible(machine, standby));
  const powers = machines.map(machine => ({ heating: nominalHeatingW(machine) * machine.identicalMachines,
    cooling: machine.cooling.nominalCoolingPowerW * machine.identicalMachines }));
  const total = (use: 'heating' | 'cooling') => powers.reduce((sum, power) => sum + power[use], 0);
  const all = { heating: total('heating'), cooling: total('cooling') };
  return { generatorId, generationId, groupId, machines: machines.map((machine, index) => ({ machine,
    shares: { heating: powers[index].heating / all.heating, cooling: powers[index].cooling / all.cooling } })) };
}

type ModeHour = AirToAirReversibleHourResult['heating'];
type Energy = { [key in keyof ModeHour]: ModeHour[key] extends WattHours ? key : never }[keyof ModeHour];

/** One mode of all machines, or of several generations (AMB-271). Energies and powers are sums, and ratios are those of the sums. */
export function addModes(modes: readonly ModeHour[], counts: readonly number[]): ModeHour {
  const [first] = modes, energy = (key: Energy) => wattHours(modes.reduce((sum, mode) => sum + mode[key], 0));
  const power = (key: 'fullLoadAbsorbedPower' | 'fullLoadSuppliedPower' | 'availablePower'): Watts =>
    watts(modes.reduce((sum, mode, index) => sum + mode[key] * counts[index], 0));
  const supplied = energy('suppliedEnergy'), consumed = energy('consumedEnergy'), full = power('fullLoadSuppliedPower'), absorbed = power('fullLoadAbsorbedPower');
  const weighted = (key: 'loadingRatio' | 'compressorRuntimeFraction') =>
    full > 0 ? modes.reduce((sum, mode, index) => sum + mode[key] * mode.fullLoadSuppliedPower * counts[index], 0) / full : 0;
  return Object.freeze({ ...first, requestedEnergy: energy('requestedEnergy'), suppliedEnergy: supplied, remainingEnergy: energy('remainingEnergy'),
    ineffectiveRequestEnergy: energy('ineffectiveRequestEnergy'), consumedEnergy: consumed, compressorEnergy: energy('compressorEnergy'),
    cyclingEnergy: energy('cyclingEnergy'), auxiliaryEnergy: energy('auxiliaryEnergy'), sourceExchangeEnergy: energy('sourceExchangeEnergy'),
    idleOnly: supplied === 0 && modes.some(mode => mode.idleOnly), outsideLimits: modes.every(mode => mode.outsideLimits),
    fullLoadPerformance: absorbed > 0 ? full / absorbed : first.fullLoadPerformance, fullLoadAbsorbedPower: absorbed, fullLoadSuppliedPower: full,
    availablePower: power('availablePower'), loadingRatio: weighted('loadingRatio'), compressorRuntimeFraction: weighted('compressorRuntimeFraction'),
    effectivePerformance: supplied > 0 ? supplied / consumed : null, electricity: Object.freeze({ ...first.electricity, energy: consumed }) });
}

/** One hour of the generation. Every machine that has cooled gives no heat in the same hour (p. 675), and a call for cold reaches them all. */
export function calculateAirToAirGroupHour(group: PreparedAirToAirGroup, request: Omit<AirToAirReversibleHourRequest, 'generatorId' | 'generationId' | 'groupId'>): AirToAirReversibleHourResult {
  const { generatorId, generationId, groupId, machines } = group;
  const hours = machines.map(({ machine, shares }) => calculateAirToAirReversibleHour(machine, { ...request,
    generatorId: machine.generatorId, generationId, groupId,
    heatingRequestIncludingCarry: wattHours(request.heatingRequestIncludingCarry * shares.heating),
    coolingRequestIncludingCarry: wattHours(request.coolingRequestIncludingCarry * shares.cooling) }));
  if (hours.length === 1) return hours[0];
  const counts = machines.map(({ machine }) => machine.identicalMachines);
  const heating = addModes(hours.map(hour => hour.heating), counts), cooling = addModes(hours.map(hour => hour.cooling), counts);
  return Object.freeze({ ...hours[0], generatorId, coolingCalled: hours.some(hour => hour.coolingCalled),
    activeMode: hours.find(hour => hour.activeMode !== null)?.activeMode ?? null,
    idleBookedMode: hours.every(hour => hour.activeMode === null) ? hours.find(hour => hour.idleBookedMode !== null)?.idleBookedMode ?? null : null,
    heating, cooling, consumedEnergy: wattHours(heating.consumedEnergy + cooling.consumedEnergy) });
}
