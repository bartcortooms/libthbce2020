/**
 * AMB-227 and AMB-282: a gas boiler as the second heater behind a shared heat pump, in its tank or in a second one, and for the rooms (Annexe III §8.17.3.7.2.2, pp. 678–681,
 * §8.19 and §9.14, types 1 and 2, pp. 1155–1163). In each hour the heat pump comes first. The boiler warms what the heat pump left of the tank, and
 * then gives the rooms what the heat pump left of them, in the part of the hour that the tank leaves (p. 667).
 */
import type { GeneratorRules } from '../core/generation/shared-heat-generator.js';
import { calculateSharedBoilersHour, partOfBoilerHour, prepareSharedNaturalGasCondensingBoiler, type SharedNaturalGasCondensingBoilerDeclaration,
  type SharedNaturalGasCondensingBoilerState } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import type { DhRecoveredWaterHeat } from '../core/thermal-model/dh-domestic-hot-water.js';
import type { IndirectHpStorageSystem } from '../core/thermal-model/dh-indirect-hp-storage.js';
import type { TankBackupHeat } from '../core/thermal-model/tank-boiler-backup.js';
import type { ResidentialFuelAnnualEnergy } from '../indicators/cep/residential-carrier-cep.js';
import { recoverGasGeneration } from './gas-radiator-heating.js';
import type { PartsOfHome } from './homes-on-heat-pump.js';
import { kelvinToCelsius, wattHours, watts, type Celsius, type Kelvin, type WattHours } from '../utils/units.js';

/** The boiler, whose `count` equal machines share its work. Its powers are those of the plant as it stands. */
export interface BoilerBehindHeatPump {
  readonly generator: SharedNaturalGasCondensingBoilerDeclaration;
  /** `id_priorite_ch` of both heaters for the rooms. The heat pump has the lower number. */
  readonly heatingPriority: { readonly heatPump: number; readonly backup: number };
}
/** Between two hours: what the boiler did, and its heat that the rooms of one home get in the next one. */
export interface BoilerBehindHeatPumpState { readonly boiler: SharedNaturalGasCondensingBoilerState; readonly recoveredForNextHour: DhRecoveredWaterHeat }

interface DeclaredPlant {
  readonly storage?: IndirectHpStorageSystem;
  readonly heatPump?: { readonly kind: string; readonly generationId: string; readonly groupId: string };
  readonly heatingBackup?: unknown;
  readonly boilerBackup?: BoilerBehindHeatPump;
}
type Issue = { readonly at: string; readonly message: string };
const isOrder = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1;

function orderIssue({ heatingPriority }: BoilerBehindHeatPump): Issue | undefined {
  const at = 'boilerBackup.heatingPriority', { heatPump, backup } = heatingPriority ?? {};
  if (!isOrder(heatPump) || !isOrder(backup)) return { at, message: 'Give the order of the heat pump and of the boiler for the rooms, each a whole number from 1 up.' };
  if (heatPump === backup) return { at, message: 'The heat pump and the boiler have the same order for the rooms. The method calls one after the other, so it needs two different numbers.' };
  return heatPump < backup ? undefined : { at, message: 'Only a boiler that comes after the heat pump is calculated.' };
}
function ownerIssue(generator: SharedNaturalGasCondensingBoilerDeclaration, storage: IndirectHpStorageSystem, heatPump: DeclaredPlant['heatPump']): Issue | undefined {
  const at = 'boilerBackup.generator';
  for (const key of ['generationId', 'groupId'] as const) {
    if (generator[key] !== heatPump?.[key]) return { at: `${at}.${key}`, message: 'The boiler belongs to the generation and the group of the heat pump.' };
  }
  if (storage.backup === 'NONE' || storage.backup.generatorId !== generator.generatorId) {
    return { at: 'storage.backup.generatorId', message: 'The tank names the boiler of boilerBackup as its second heater.' };
  }
  return (generator.location === 'HEATED_VOLUME') === (storage.position?.kind === 'HEATED_VOLUME') ? undefined
    : { at: `${at}.location`, message: 'The boiler and the tank stand in the same place, inside or outside the heated volume.' };
}
/** What is wrong with the boiler behind the heat pump, with the field to look at. */
export function boilerBehindHeatPumpIssue({ storage, heatPump, heatingBackup, boilerBackup }: DeclaredPlant): Issue | undefined {
  const inTank = storage?.kind === 'INDIRECT_SHARED_HP_ECS_TANK_WITH_BOILER_BACKUP' || storage?.kind === 'INDIRECT_SHARED_HP_ECS_TANK_WITH_SECOND_TANK';
  if (boilerBackup === undefined) return inTank ? { at: 'boilerBackup', message: 'Describe the boiler that is the second heater of the tank.' } : undefined;
  if (!inTank) return { at: 'storage.kind', message: 'A boiler behind a heat pump is calculated only if it also warms the tank.' };
  if (heatPump?.kind !== 'SHARED_AIR_OUTDOOR_WATER') return { at: 'boilerBackup', message: 'A boiler behind a heat pump on the ground is not calculated.' };
  if (heatingBackup !== undefined) return { at: 'heatingBackup', message: 'The rooms have the boiler as their second heater. An electric one beside it is not calculated.' };
  const unknown = Object.keys(boilerBackup).find(key => !['generator', 'heatingPriority'].includes(key));
  if (unknown !== undefined) return { at: `boilerBackup.${unknown}`, message: 'Unknown field for a boiler behind a heat pump.' };
  try { prepareSharedNaturalGasCondensingBoiler(boilerBackup.generator); }
  catch (error) { return { at: 'boilerBackup.generator', message: error instanceof Error ? error.message : String(error) }; }
  return orderIssue(boilerBackup) ?? ownerIssue(boilerBackup.generator, storage, heatPump);
}

export interface BoilerHourBehindHeatPump {
  readonly endHour: number;
  readonly previous: BoilerBehindHeatPumpState | undefined;
  readonly ambient: Kelvin;
  /** Whether the plant may heat rooms in this hour. */
  readonly heatingEnabled: boolean;
  /** While the heating restarts the boiler does nothing for the rooms: no heat, and no gas, electricity or losses at rest (p. 670, AMB-081). */
  readonly restarting: boolean;
  /** What the heat pump left for the rooms of all homes, and the water for them. */
  readonly heatingLeftWh: number;
  readonly heatingWaterC: Celsius;
}

export function prepareBoilerBehindHeatPump(system: DeclaredPlant, tanks: number, { oneLine, fullLoad, boiler: rules }: Omit<GeneratorRules, 'woodLoss'> = {}) {
  const issue = boilerBehindHeatPumpIssue(system);
  if (issue !== undefined) throw new Error(`Shared heat pump ${issue.at}: ${issue.message}`);
  if (system.boilerBackup === undefined) return undefined;
  const boiler = prepareSharedNaturalGasCondensingBoiler(system.boilerBackup.generator, fullLoad, oneLine, rules), { generatorId, generationId, groupId } = boiler, owner = { generatorId, generationId, groupId };
  const powerForTank = boiler.declaration.nominalPower * boiler.declaration.count / tanks;
  /** Nothing from before the first hour, as for the boiler of AMB-221. */
  const start = (ambient: Kelvin): BoilerBehindHeatPumpState => {
    const rested = Object.freeze({ suppliedEnergy: wattHours(0), waterTemperatureC: kelvinToCelsius(ambient) as number, runtimeRatio: 0 });
    return Object.freeze({ boiler: Object.freeze({ ...owner, endHour: 0, ecs: rested, heating: rested }), recoveredForNextHour: Object.freeze({ convective: watts(0), radiative: watts(0) }) });
  };
  /** The boiler works once in the hour, when the thermostat of the tank has asked for its heat. */
  const hour = ({ endHour, previous, ambient, heatingEnabled, restarting, heatingLeftWh, heatingWaterC }: BoilerHourBehindHeatPump) => {
    if (previous === undefined) throw new Error('The boiler behind the heat pump needs its state of the hour before.');
    let whole: ReturnType<typeof calculateSharedBoilersHour> | undefined;
    const heatOfTank: TankBackupHeat = ({ requestedWh, waterC }) => {
      whole = calculateSharedBoilersHour(boiler, { ...owner, endHour, heatingEnabled, ecsEnabled: true, ambientTemperatureC: kelvinToCelsius(ambient), previous: previous.boiler,
        ecs: { requestedEnergyIncludingCarry: wattHours(requestedWh * tanks), waterTemperatureC: waterC(powerForTank) },
        heating: { requestedEnergyIncludingCarry: wattHours(restarting ? 0 : heatingLeftWh), waterTemperatureC: heatingWaterC } }, restarting);
      // Dividing by the number of tanks may not leave a tank a rounding short of what it asked.
      return { suppliedWh: whole.ecs.remainingEnergy > 0 ? Math.min(whole.ecs.suppliedEnergy / tanks, requestedWh) : requestedWh, electricityWh: whole.ecs.auxiliaryEnergy / tanks };
    };
    /** The part of one home, and the state for the next hour. The heat among the rooms goes by floor area (Eq. 2362). */
    const finish = (parts: PartsOfHome | undefined) => {
      if (whole === undefined) throw new Error('The tank did not ask the boiler behind the heat pump.');
      const generation = parts === undefined ? whole : partOfBoilerHour(whole, parts), { convective, radiative } = recoverGasGeneration(generation.componentAmbientEnergy);
      const state: BoilerBehindHeatPumpState = Object.freeze({ boiler: whole.nextState, recoveredForNextHour: Object.freeze({ convective: watts(convective), radiative: watts(radiative) }) });
      return { whole, generation, state };
    };
    return { heatOfTank, finish };
  };
  return Object.freeze({ start, hour });
}

/** What the rooms get of the boiler in the next hour. */
export const recoveredFromBoiler = (checkpoint: { readonly boiler?: BoilerBehindHeatPumpState } | undefined): { readonly convective: number; readonly radiative: number } =>
  checkpoint?.boiler?.recoveredForNextHour ?? { convective: 0, radiative: 0 };

type Uses = { heating: WattHours; ecs: WattHours };
type BoilerHour = ReturnType<typeof calculateSharedBoilersHour>;
/** The boiler behind the heat pump over a month or a year, in Wh for one home. Its electricity is inside that of the heating and the hot water. */
export interface BoilerBackupPeriod {
  gas: ResidentialFuelAnnualEnergy<'NATURAL_GAS', 'heating' | 'ecs'>;
  details: { supplied: Uses; auxiliary: Uses; thermalLoss: WattHours; componentAmbient: WattHours; workingHours: { heating: number; ecs: number } };
}
const none = (): Uses => ({ heating: wattHours(0), ecs: wattHours(0) });
const gasOf = (consumed: Uses): BoilerBackupPeriod['gas'] => {
  const total = wattHours(consumed.heating + consumed.ecs);
  return { carrier: 'NATURAL_GAS', consumed, imported: { ...consumed }, totalConsumed: total, totalImported: total };
};
export const beginBoilerBackup = (): BoilerBackupPeriod => ({ gas: gasOf(none()),
  details: { supplied: none(), auxiliary: none(), thermalLoss: wattHours(0), componentAmbient: wattHours(0), workingHours: { heating: 0, ecs: 0 } } });
/** Adds an hour. A period and its hours both have the boiler, or neither has it. */
export function addBoilerBackup(period: { boilerBackup?: BoilerBackupPeriod['details']; boilerBackupGas?: BoilerBackupPeriod['gas'] }, hour: BoilerHour | undefined): void {
  const { boilerBackup: details, boilerBackupGas: gas } = period;
  if (details === undefined && gas === undefined && hour === undefined) return;
  if (details === undefined || gas === undefined || hour === undefined) throw new Error('Th-C period and hour must agree on the boiler behind the heat pump.');
  period.boilerBackupGas = gasOf({ heating: wattHours(gas.consumed.heating + hour.heating.gasEnergy), ecs: wattHours(gas.consumed.ecs + hour.ecs.gasEnergy) });
  for (const use of ['heating', 'ecs'] as const) {
    details.supplied[use] = wattHours(details.supplied[use] + hour[use].suppliedEnergy);
    details.auxiliary[use] = wattHours(details.auxiliary[use] + hour[use].auxiliaryEnergy);
    if (hour[use].suppliedEnergy > 0) details.workingHours[use]++;
  }
  details.thermalLoss = wattHours(details.thermalLoss + hour.thermalLossEnergy);
  details.componentAmbient = wattHours(details.componentAmbient + hour.componentAmbientEnergy);
}
