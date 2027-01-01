/**
 * AMB-498: a tank for hot water that heat pumps for hot water alone warm first, and the substation of a heat network after them (Annexe III §9.14, type 1, pp. 1155–1163).
 * The heat for the rooms does not pass through it. One generation holds the tank and both heaters.
 */
import { calculateThermodynamicWaterHeaterHour, prepareThermodynamicWaterHeaterGenerator, type ThermodynamicWaterHeaterGenerator } from '../core/generation/ecs-only-air-heat-pump.js';
import type { HeatNetworkSubstationDeclaration } from '../core/generation/heat-network-substation.js';
import type { SharedBoilerHour } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import { densityWithVapour, type HumidityAwareAirState } from '../core/ventilation/air-state.js';
import type { prepareIndirectHpStorage, IndirectHpStoragePlan } from '../core/thermal-model/dh-indirect-hp-storage.js';
import type { TankBoilerBackup } from '../core/thermal-model/tank-boiler-backup.js';
import type { DhInstalledVentilation } from '../core/ventilation/dh-supply-flow.js';
import { prepareExtractedAir, type ExtractedAirHour } from '../core/ventilation/extracted-air.js';
import { wattHours, type Celsius } from '../utils/units.js';

/** The first heater of the tank. The substation for hot water is the second one, and `backup` says how it stands in the tank. */
export interface HeatPumpOfTank {
  readonly generator: ThermodynamicWaterHeaterGenerator;
  readonly backup: TankBoilerBackup;
}
/** The air that the machines can draw on in the hour. */
export interface AirOfTankPump { readonly outdoorC: Celsius; readonly extractedAir?: ExtractedAirHour }

type Issue = { readonly at: string; readonly message: string };
type Owner = Pick<HeatNetworkSubstationDeclaration, 'groupId' | 'generationId' | 'generatorId'> & { readonly kind: string; readonly hotWaterSubstation?: unknown };
function heatPumpOfTankIssue({ generator, backup, ...rest }: HeatPumpOfTank, tanks: number, second: Owner): Issue | undefined {
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return { at: `.${unknown}`, message: 'Unknown field for a heat pump that warms the tank.' };
  if (tanks !== 1) return { at: '', message: 'Heat pumps before a substation are calculated for one tank.' };
  if (second.kind !== 'HEAT_NETWORK_SUBSTATION' || second.hotWaterSubstation === undefined)
    return { at: '', message: 'Behind these heat pumps comes a substation for hot water alone: declare it as hotWaterSubstation, beside the one for the rooms.' };
  for (const key of ['groupId', 'generationId'] as const) if (generator?.[key] !== second[key]) return { at: `.generator.${key}`, message: 'The heat pumps belong to the generation and the group of the substation.' };
  if (generator.generatorId === second.generatorId) return { at: '.generator.generatorId', message: 'The heat pumps and the substation need names of their own.' };
  return backup?.kind === 'TANK_BACKUP_BY_BOILER' && backup.generatorId === second.generatorId ? undefined
    : { at: '.backup', message: 'Say how the substation stands in the tank as its second heater: a TANK_BACKUP_BY_BOILER with its generatorId.' };
}
export function prepareHeatPumpOfTank(heatPump: HeatPumpOfTank, tanks: number, second: Owner) {
  const issue = heatPumpOfTankIssue(heatPump, tanks, second);
  if (issue !== undefined) throw new Error(`tank.heatPump${issue.at}: ${issue.message}`);
  return prepareThermodynamicWaterHeaterGenerator(heatPump.generator);
}
export type PreparedHeatPumpOfTank = ReturnType<typeof prepareHeatPumpOfTank>;

/** The extracted air of each hour, from the rooms at the end of the hour before. Undefined for a machine on outdoor air. */
export function prepareAirOfTankPump(heatPump: HeatPumpOfTank | undefined, ventilation: DhInstalledVentilation) {
  const source = heatPump?.generator.extractedAir, air = source && prepareExtractedAir(ventilation, source);
  return (rooms: HumidityAwareAirState<'internal'>, outdoorC: Celsius): { readonly airOfTankPump?: AirOfTankPump } => heatPump === undefined ? {}
    : { airOfTankPump: { outdoorC, ...(air && { extractedAir: air({ roomC: rooms.temperature, roomDensityKgPerM3: densityWithVapour(rooms), outdoorC }) }) } };
}

/** The heat pumps give what they can of what the thermostat asks for the whole tank. The substation is then asked for what its zones still miss below 55 °C. */
export function heatPumpThenSubstation({ machine, storage, hour, air, secondPowerW, askSecond, byHourBefore = false }: {
  readonly machine: PreparedHeatPumpOfTank; readonly storage: ReturnType<typeof prepareIndirectHpStorage>; readonly hour: IndirectHpStoragePlan; readonly air: AirOfTankPump;
  readonly secondPowerW: number; readonly askSecond: (requestedWh: number, waterC: Celsius) => SharedBoilerHour;
  /** AMB-645: the water of the machine follows from the most that it could give in the hour before. */
  readonly byHourBefore?: boolean;
}) {
  const { generatorId, generationId, groupId } = machine, { mostOfHeatPumpsWh } = hour.previous;
  const pump = calculateThermodynamicWaterHeaterHour(machine, { generatorId, generationId, groupId, service: 'ECS', storageAssemblyId: storage.assemblyId, endHour: hour.endHour, outdoorAirC: air.outdoorC,
    ...(air.extractedAir && { extractedAir: air.extractedAir }), exchangerViewC: hour.exchangerViewC, requestedEnergy: hour.currentControllerChargeRequest,
    called: hour.controller.programmingEligible, condenserTransferCoefficient: storage.chargeTransferCoefficient, ...(byHourBefore && mostOfHeatPumpsWh !== undefined && { mostOfHourBefore: wattHours(mostOfHeatPumpsWh) }) });
  let whole: SharedBoilerHour | undefined;
  const warmed = storage.finishHour(hour, pump.suppliedEnergy, pump.remainingEnergy, ({ requestedWh, waterC }) => {
    whole = askSecond(requestedWh, waterC(secondPowerW));
    return { suppliedWh: whole.ecs.remainingEnergy > 0 ? Math.min(whole.ecs.suppliedEnergy, requestedWh) : requestedWh, electricityWh: whole.ecs.auxiliaryEnergy };
  });
  if (whole === undefined) throw new Error('The tank did not ask the substation behind its heat pumps.');
  const finished = byHourBefore ? { ...warmed, checkpoint: Object.freeze({ ...warmed.checkpoint, mostOfHeatPumpsWh: pump.fullLoadSuppliedPower * machine.identicalMachines }) } : warmed;
  return { pump: { requestedEnergy: pump.requestedEnergy, suppliedEnergy: pump.suppliedEnergy, consumedEnergy: pump.consumedEnergy, remainingEnergy: wattHours(pump.remainingEnergy) }, finished, whole };
}
