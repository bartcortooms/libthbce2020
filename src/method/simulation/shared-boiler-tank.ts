/**
 * AMB-221: a tank for hot water that a shared gas boiler warms through an exchanger, beside its radiators (Annexe III §9.14, type 0, pp. 1153–1163).
 * The heat for the rooms does not pass through it.
 */
import { SHARED_LABEL, prepareIndirectHpStorage, type IndirectHpStorageCheckpoint, type IndirectHpStoragePlan, type IndirectHpStorageSystem,
  type SharedChargeExchangerDeclaration, type StandingLossDeclaration } from '../core/thermal-model/dh-indirect-hp-storage.js';
import { LONGEST_OWED_HOURS, drawersOf, preparePlateExchanger, type HotWaterPlateExchanger, type TankExchangerByWhatIsOwed } from '../core/thermal-model/heating-water-tank.js';
import { RETURN_DROP_K } from '../core/thermal-model/hot-water-loop.js';
import { WATER_HEAT_CAPACITY } from '../core/thermal-model/tank-checks.js';
import type { HotWaterLitres } from '../core/thermal-model/dh-joule-storage.js';
import { reportColdTank } from './cold-tank.js';
import { heatPumpThenSubstation, prepareHeatPumpOfTank, type AirOfTankPump, type HeatPumpOfTank } from './heat-pump-before-substation.js';
import type { SharedBoilerHour } from '../core/generation/shared-natural-gas-condensing-boiler.js';
import { celsiusToKelvin, wattHours, watts, type Celsius, type Kelvin, type WattHours, type Watts } from '../utils/units.js';

/** One of `count` equal tanks, beside the boiler: in the heated volume or in the same space outside it. */
export type SharedBoilerTank = {
  readonly tankId: string;
  /** `nb_assembl`: the number of equal tanks that divide the draws. */
  readonly count: number;
  readonly volume: HotWaterLitres;
  readonly maximumTemperature: Kelvin;
  readonly chargeExchanger: SharedChargeExchangerDeclaration;
  readonly controller: IndirectHpStorageSystem['controller'];
  /** AMB-498: heat pumps for hot water alone warm the tank first, through `chargeExchanger` and by `controller`. The substation for hot water comes after them. */
  readonly heatPump?: HeatPumpOfTank;
  /** AMB-499: the tank holds heating water, and this exchanger beside it makes the hot water. Without it the tank holds the hot water itself. */
  readonly exchangerForHotWater?: HotWaterPlateExchanger;
} & StandingLossDeclaration;

interface TankOwner { readonly kind: string; readonly hotWaterSubstation?: unknown; readonly groupId: string; readonly generationId: string; readonly generatorId: string; readonly location: 'HEATED_VOLUME' | 'UNHEATED' }

export interface SharedTankDraw {
  readonly endHour: number;
  readonly previous: IndirectHpStorageCheckpoint | undefined;
  /** The air around the boiler and the tank. */
  readonly ambientC: Celsius;
  readonly enteringC: Celsius;
  readonly coldC: Celsius;
  readonly departureC: Celsius;
  /** What all homes ask of all tanks in this hour, with the losses of the pipes behind them. */
  readonly askedWh: number;
  /** The part of it that leaves the taps, and the part that keeps the loop warm. Only an exchanger beside the tank needs them. */
  readonly tapsWh: number;
  readonly loopWh: number;
}
type FinishedTank = ReturnType<ReturnType<typeof prepareIndirectHpStorage>['finishHour']>;

const KEYS = ['tankId', 'count', 'volume', 'maximumTemperature', 'chargeExchanger', 'controller', 'standingLossStatus', 'standingLossCoefficient', 'heatPump', 'exchangerForHotWater'];
const TAP_C = 40;

export function prepareSharedBoilerTank(raw: SharedBoilerTank, second: TankOwner, unheatedBufferFactor: number, boilersPower: Watts, homes: number, tankExchanger?: TankExchangerByWhatIsOwed) {
  const unknown = Object.keys(raw).find(key => !KEYS.includes(key));
  if (unknown !== undefined) throw new Error(`tank.${unknown}: unknown field of the tank behind the boiler.`);
  const { count, heatPump, exchangerForHotWater, ...tank } = raw, { location, groupId, generationId } = second;
  if (!Number.isInteger(count) || count < 1) throw new Error('tank.count: give the number of equal tanks, from 1 up.');
  const machine = heatPump && prepareHeatPumpOfTank(heatPump, count, second), owner = { groupId, generationId, generatorId: machine?.generatorId ?? second.generatorId };
  const storage = prepareIndirectHpStorage({ ...tank, ...owner, assemblyId: `${owner.generationId}:${tank.tankId}`,
    ...(heatPump ? { kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_BOILER_BACKUP', productionType: 1, backup: heatPump.backup } : { kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK', productionType: 0, backup: 'NONE' }),
    storageService: 'ECS_ONLY', connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER',
    position: location === 'HEATED_VOLUME' ? { kind: 'HEATED_VOLUME' } : { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: unheatedBufferFactor } } as IndirectHpStorageSystem, undefined,
  exchangerForHotWater && preparePlateExchanger(exchangerForHotWater, drawersOf(homes / count, tank.volume)), exchangerForHotWater && tankExchanger);

  /** The draws, then what the thermostat asks of the boiler and how warm the boiler works for it. */
  const plan = ({ endHour, previous, ambientC, enteringC, departureC, askedWh, tapsWh, loopWh, coldC }: SharedTankDraw) => {
    const ambient = celsiusToKelvin(ambientC);
    const hour = storage.planHour({ assemblyId: storage.assemblyId, tankId: storage.tankId, ...owner, endHour, ambient,
      previous: previous ?? { ...storage.initialCheckpoint(ambient), endHour: endHour - 1 }, enteringWater: celsiusToKelvin(exchangerForHotWater ? coldC : enteringC),
      downstreamTarget: celsiusToKelvin(departureC), drawOccurred: askedWh > 0, freshDrawRequest: wattHours(askedWh / count),
      ...(exchangerForHotWater && { drawsOfHeatingWater: { tapLitres: tapsWh / (WATER_HEAT_CAPACITY * (TAP_C - coldC)) / count, loopWh: loopWh / count, loopReturnC: departureC - RETURN_DROP_K } }) }); // Eq. 1952
    return { hour, chargeWh: count * hour.currentControllerChargeRequest, waterC: storage.chargeTemperature(hour, watts(boilersPower / count), 1).downstreamWaterC };
  };

  /** The tanks after they got `suppliedWh` of what they asked. */
  const finish = ({ hour }: { readonly hour: IndirectHpStoragePlan }, suppliedWh: number, missingWh: number): FinishedTank => {
    // Dividing and multiplying by the number of tanks may not leave a tank a rounding short of what it asked.
    const supplied = missingWh > 0 ? Math.min(suppliedWh / count, hour.currentControllerChargeRequest) : hour.currentControllerChargeRequest;
    return warmEnough(storage.finishHour(hour, wattHours(supplied), wattHours(hour.currentControllerChargeRequest - supplied)));
  };
  /** Eq. 1959, whose message does not stop the year (AMB-290). Heat for hot water that stays owed does. */
  const warmEnough = (finished: FinishedTank): FinishedTank => {
    reportColdTank('A tank behind the shared boiler', finished.belowSetpointHours, exchangerForHotWater ? 'its set temperature' : undefined);
    if ((finished.checkpoint.heatingWater?.owedHours ?? 0) > LONGEST_OWED_HOURS) throw new Error(`${SHARED_LABEL}: the tank of heating water could not give all the heat for hot water for more than ${LONGEST_OWED_HOURS} hours on end (Annexe III p. 1140).`);
    return finished;
  };
  /** AMB-498: the hour of a tank that heat pumps warm before the substation. */
  const heatPumpFirst = machine && (({ hour }: { readonly hour: IndirectHpStoragePlan }, air: AirOfTankPump, askSecond: (requestedWh: number, waterC: Celsius) => SharedBoilerHour) => {
    const ran = heatPumpThenSubstation({ machine, storage, hour, air, secondPowerW: boilersPower, askSecond, byHourBefore: tankExchanger !== undefined && exchangerForHotWater !== undefined });
    return { ...ran, finished: warmEnough(ran.finished) };
  });

  /** What one home has of the hour of all tanks: `part` of the water and of all energies. */
  const ofHome = (hour: IndirectHpStoragePlan, finished: FinishedTank, part: number) => {
    const all = (energy: number): WattHours => wattHours(energy * count * part), { integratedBackup: second } = finished;
    return Object.freeze({
      ambient: hour.ambient, controller: hour.controller, requested: all(hour.drawRequestIncludingCarry),
      service: { ecsControllerChargeRequest: all(hour.currentControllerChargeRequest + (second?.requestedEnergy ?? 0)), ecsSuppliedCharge: all(finished.suppliedBaseHeat + (second?.suppliedEnergy ?? 0)),
        ecsUnservedChargeDiagnostic: all(finished.generatorUnservedCharge + (second?.remainingEnergy ?? 0)), drawDelivered: all(hour.deliveredDrawEnergy), drawCarry: all(hour.unservedDrawEnergy) },
      tank: { suppliedBaseHeat: all(finished.suppliedBaseHeat), standingLossEnergy: all(finished.standingLossEnergy), capRemovedEnergy: all(finished.capRemovedEnergy),
        storedEnergyChange: all(finished.storedEnergyChange), conservationResidual: all(finished.conservationResidual), checkpoint: { temperatures: finished.checkpoint.temperatures },
        ...(second && { integratedBackup: { controller: second.controller, requestedEnergy: all(second.requestedEnergy), suppliedEnergy: all(second.suppliedEnergy), consumedEnergy: all(second.consumedEnergy), remainingEnergy: all(second.remainingEnergy) } }) } });
  };
  return Object.freeze({ count, storage, holdsHeatingWater: exchangerForHotWater !== undefined, plan, finish, heatPumpFirst, ofHome, heatsRooms: location === 'HEATED_VOLUME' });
}
export type PreparedSharedBoilerTank = ReturnType<typeof prepareSharedBoilerTank>;
export type SharedBoilerTankHour = ReturnType<PreparedSharedBoilerTank['ofHome']>;
