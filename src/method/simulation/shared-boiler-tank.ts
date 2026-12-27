/**
 * AMB-221: a tank for hot water that a shared gas boiler warms through an exchanger, beside its radiators (Annexe III §9.14, type 0, pp. 1153–1163).
 * The heat for the rooms does not pass through it.
 */
import { SHARED_LABEL, prepareIndirectHpStorage, type IndirectHpStorageCheckpoint, type IndirectHpStoragePlan, type IndirectHpStorageSystem,
  type SharedChargeExchangerDeclaration, type StandingLossDeclaration } from '../core/thermal-model/dh-indirect-hp-storage.js';
import type { HotWaterLitres } from '../core/thermal-model/dh-joule-storage.js';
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
} & StandingLossDeclaration;

interface TankOwner { readonly groupId: string; readonly generationId: string; readonly generatorId: string; readonly location: 'HEATED_VOLUME' | 'UNHEATED' }

export interface SharedTankDraw {
  readonly endHour: number;
  readonly previous: IndirectHpStorageCheckpoint | undefined;
  /** The air around the boiler and the tank. */
  readonly ambientC: Celsius;
  readonly enteringC: Celsius;
  readonly departureC: Celsius;
  /** What all homes ask of all tanks in this hour, with the losses of the pipes behind them. */
  readonly askedWh: number;
}
type FinishedTank = ReturnType<ReturnType<typeof prepareIndirectHpStorage>['finishHour']>;

const KEYS = ['tankId', 'count', 'volume', 'maximumTemperature', 'chargeExchanger', 'controller', 'standingLossStatus', 'standingLossCoefficient'];

export function prepareSharedBoilerTank(raw: SharedBoilerTank, { location, ...owner }: TankOwner, unheatedBufferFactor: number, boilersPower: Watts) {
  const unknown = Object.keys(raw).find(key => !KEYS.includes(key));
  if (unknown !== undefined) throw new Error(`tank.${unknown}: unknown field of the tank behind the boiler.`);
  const { count, ...tank } = raw;
  if (!Number.isInteger(count) || count < 1) throw new Error('tank.count: give the number of equal tanks, from 1 up.');
  const storage = prepareIndirectHpStorage({ ...tank, ...owner, assemblyId: `${owner.generationId}:${tank.tankId}`,
    kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK', productionType: 0, storageService: 'ECS_ONLY', backup: 'NONE', connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER',
    position: location === 'HEATED_VOLUME' ? { kind: 'HEATED_VOLUME' } : { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: unheatedBufferFactor } } as IndirectHpStorageSystem);

  /** The draws, then what the thermostat asks of the boiler and how warm the boiler works for it. */
  const plan = ({ endHour, previous, ambientC, enteringC, departureC, askedWh }: SharedTankDraw) => {
    const ambient = celsiusToKelvin(ambientC);
    const hour = storage.planHour({ assemblyId: storage.assemblyId, tankId: storage.tankId, ...owner, endHour, ambient,
      previous: previous ?? { ...storage.initialCheckpoint(ambient), endHour: endHour - 1 }, enteringWater: celsiusToKelvin(enteringC),
      downstreamTarget: celsiusToKelvin(departureC), drawOccurred: askedWh > 0, freshDrawRequest: wattHours(askedWh / count) }); // Eq. 1952
    return { hour, chargeWh: count * hour.currentControllerChargeRequest, waterC: storage.chargeTemperature(hour, watts(boilersPower / count), 1).downstreamWaterC };
  };

  /** The tanks after they got `suppliedWh` of what they asked. */
  const finish = ({ hour }: { readonly hour: IndirectHpStoragePlan }, suppliedWh: number, missingWh: number): FinishedTank => {
    // Dividing and multiplying by the number of tanks may not leave a tank a rounding short of what it asked.
    const supplied = missingWh > 0 ? Math.min(suppliedWh / count, hour.currentControllerChargeRequest) : hour.currentControllerChargeRequest;
    const finished = storage.finishHour(hour, wattHours(supplied), wattHours(hour.currentControllerChargeRequest - supplied));
    // Eq. 1959.
    if (finished.temperatureAlert) throw new Error(`${SHARED_LABEL}: the tank behind the boiler stayed below 55 °C for more than 168 hours.`);
    return finished;
  };

  /** What one home has of the hour of all tanks: `part` of the water and of all energies. */
  const ofHome = (hour: IndirectHpStoragePlan, finished: FinishedTank, part: number) => {
    const all = (energy: number): WattHours => wattHours(energy * count * part);
    return Object.freeze({
      ambient: hour.ambient, controller: hour.controller, requested: all(hour.drawRequestIncludingCarry),
      service: { ecsControllerChargeRequest: all(hour.currentControllerChargeRequest), ecsSuppliedCharge: all(finished.suppliedBaseHeat),
        ecsUnservedChargeDiagnostic: all(finished.generatorUnservedCharge), drawDelivered: all(hour.deliveredDrawEnergy), drawCarry: all(hour.unservedDrawEnergy) },
      tank: { suppliedBaseHeat: all(finished.suppliedBaseHeat), standingLossEnergy: all(finished.standingLossEnergy), capRemovedEnergy: all(finished.capRemovedEnergy),
        storedEnergyChange: all(finished.storedEnergyChange), conservationResidual: all(finished.conservationResidual), checkpoint: { temperatures: finished.checkpoint.temperatures } } });
  };
  return Object.freeze({ count, plan, finish, ofHome, heatsRooms: location === 'HEATED_VOLUME' });
}
export type PreparedSharedBoilerTank = ReturnType<typeof prepareSharedBoilerTank>;
export type SharedBoilerTankHour = ReturnType<PreparedSharedBoilerTank['ofHome']>;
