/**
 * AMB-282: a second tank with a heater of its own behind the tank of a heat pump (Annexe III §9.14, type 2, Table 291, pp. 1155–1163).
 * Hot water leaves the second tank at the top. Water from the top of the first one takes its place, and cold water fills the first (pp. 1161 and 1162).
 */
import { scenarioTime } from '../calendar/conventional-calendar.js';
import { celsius, celsiusToKelvin, kelvin, kelvinToCelsius, wattHours, watts, wattsPerKelvin, type Kelvin, type WattHours } from '../../utils/units.js';
import { hotWaterLitres, type DhStorageTemperatures, type HotWaterLitres } from './dh-joule-storage.js';
import { INDIRECT_HP_ECS_SETPOINT_C, INITIAL_WATER_C, SHARED_LABEL, WATER_HEAT_CAPACITY, recoveredLossShare, storageChecks, withoutRounding } from './tank-checks.js';
import { indirectHpStorageAmbient, programmingAllows, resolveIndirectHpStandingLoss, resolveSharedChargeExchanger,
  type IndirectHpStorageCheckpoint, type IndirectHpStorageDrawIteration, type IndirectHpStorageOwner, type IndirectHpStoragePlan, type IndirectHpStoragePlanInput, type IndirectHpStorageSystem,
  type SharedChargeExchangerDeclaration, type StandingLossDeclaration } from './dh-indirect-hp-storage.js';
import { prepareTankBackupControl, type TankBackupControl } from './indirect-tank-joule-backup.js';
import type { TankBackupHeat } from './tank-boiler-backup.js';

/** The second tank, and the boiler of `boilerBackup` that warms it. */
export type SecondTank = Omit<TankBackupControl, 'heatedFraction'> & StandingLossDeclaration & {
  readonly kind: 'SECOND_TANK_WITH_BOILER';
  readonly volume: HotWaterLitres;
  readonly maximumTemperature: Kelvin;
  /** `relativeHeight` counts upward from the bottom of `zone`, as a part of the height of this tank. */
  readonly chargeExchanger: SharedChargeExchangerDeclaration;
};
export type TwoTanksSystem = Extract<IndirectHpStorageSystem, { productionType: 2 }>;

const { finite, nonnegative, positive, requireTemperature, fourTemperatures, identity, mixAndCap } = storageChecks(SHARED_LABEL);
const zones = [0, 1, 2, 3] as const, setpoint = celsiusToKelvin(celsius(INDIRECT_HP_ECS_SETPOINT_C));
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const KEYS = ['kind', 'generatorId', 'volume', 'maximumTemperature', 'standingLossStatus', 'standingLossCoefficient', 'chargeExchanger', 'zone', 'sensorZone', 'programming', 'hysteresis', 'source', 'basis'];
const SYSTEM_KEYS = ['kind', 'productionType', 'storageService', 'backup', 'connection', 'volume', 'maximumTemperature', 'chargeExchanger', 'controller', 'position', 'standingLossStatus', 'standingLossCoefficient',
  'assemblyId', 'tankId', 'groupId', 'generationId', 'generatorId'];

const settled = (temperatures: readonly number[]): DhStorageTemperatures => fourTemperatures(withoutRounding(temperatures, setpoint));

/** One of the two tanks: four equal zones (Table 281), its losses and its limit. */
function tankOf(system: StandingLossDeclaration & { readonly volume: HotWaterLitres; readonly maximumTemperature: Kelvin }) {
  const loss = resolveIndirectHpStandingLoss(system, SHARED_LABEL), zoneVolume = positive(system.volume, 'actual tank litres') / 4, capacity = zoneVolume * WATER_HEAT_CAPACITY;
  const maximum = requireTemperature(system.maximumTemperature, 'maximum temperature');
  if (kelvinToCelsius(maximum) < INDIRECT_HP_ECS_SETPOINT_C || kelvinToCelsius(maximum) > 100) throw new Error(`${SHARED_LABEL}: the highest temperature of a tank lies between 55 and 100 °C.`);
  return { loss, zoneVolume, capacity, maximum,
    lossByZone: (temperatures: readonly number[], ambient: Kelvin) => temperatures.map(t => loss.effectiveUa / 4 * (t - ambient)),
    /** Eq. 1773 in one pass: `litres` enter below, and every zone passes as much on to the next. */
    pass: (temperatures: readonly number[], entering: number, litres: number) =>
      mixAndCap(zones.map(z => temperatures[z]! + ((z === 0 ? entering : temperatures[z - 1]!) - temperatures[z]!) * litres / zoneVolume), maximum, capacity),
    /** Eq. 1786: the heat in one zone, and the losses of all four. */
    heat: (temperatures: readonly number[], zone: number, heatWh: number, lossesWh: readonly number[]) =>
      mixAndCap(zones.map(z => temperatures[z]! + ((z === zone - 1 ? heatWh : 0) - lossesWh[z]!) / capacity), maximum, capacity) };
}

/** Eqs. 1781–1785: the mean of the temperatures before the hour and after the draws, over the height of the exchanger. */
function seenBy(before: readonly number[], after: readonly number[], zone: number, height: number): number {
  const mean = zones.map(z => (before[z]! + after[z]!) / 2), from = (zone - 1) / 4;
  return height === 0 ? mean[zone - 1]! : sum(zones.map(z => Math.max(0, Math.min(from + height, (z + 1) / 4) - Math.max(from, z / 4)) * mean[z]!)) / height;
}

/** Eq. 1813: water was drawn, or the sensor is too cool, or it is getting warmer and is not yet at 55 °C. */
const asks = (drawnLitres: number, now: number, before: number, hysteresisK: number) => drawnLitres > 0 || now < setpoint - hysteresisK || (now < setpoint && before < now);

function controllerOf({ controller }: TwoTanksSystem) {
  const { baseSensorZone: sensor, programming, hysteresis } = controller ?? {};
  if (![1, 2, 3, 4].includes(sensor)) throw new Error(`${SHARED_LABEL} requires base thermostat sensor zone1..4.`);
  if (!['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY'].includes(programming)) throw new Error(`${SHARED_LABEL} requires explicit base thermostat programming.`);
  if (hysteresis?.status !== 'ENTERED' && hysteresis?.status !== 'SOURCE_DEFAULT_2K') throw new Error(`${SHARED_LABEL} requires entered or explicit source-default hysteresis status.`);
  const hysteresisK = hysteresis.status === 'ENTERED' ? hysteresis.kelvin : 2;
  if (!(hysteresisK >= 0 && hysteresisK <= 20)) throw new Error(`${SHARED_LABEL} hysteresis must be in [0,20]K.`);
  return { sensor, programming, hysteresisK };
}
function secondOf({ backup, generatorId }: TwoTanksSystem) {
  const unknown = Object.keys(backup).find(key => !KEYS.includes(key));
  if (unknown !== undefined) throw new Error(`backup.${unknown}: unknown field of a second tank.`);
  const { hysteresisK } = prepareTankBackupControl({ ...backup, heatedFraction: { status: 'SOURCE_DEFAULT_HALF' } }, generatorId), exchanger = resolveSharedChargeExchanger(backup.chargeExchanger, backup.volume);
  // Eq. 1782.
  if ((backup.zone - 1) / 4 + exchanger.relativeHeight > 1 + 1e-9) throw new Error('backup.chargeExchanger.relativeHeight: from its zone up, the tank is lower than this exchanger.');
  return { ...tankOf(backup), zone: backup.zone, sensor: backup.sensorZone, programming: backup.programming, hysteresisK, exchanger };
}

/** AMB-380: a pass draws at most one zone of the tank that the water leaves (Eqs. 1794 and 1797), for a comparison with official results. */
export type DrawByTheSecondTank = 'OWN_HYPOTHESIS:DRAW_BY_THE_SECOND_TANK';
/** Above this the first tank would pass on so much more than a zone in one pass that its water leaves every range of temperatures. */
const MOST_ZONES_OF_THE_FIRST = 2;

export function prepareTwoTanks(system: TwoTanksSystem, hypothesis?: DrawByTheSecondTank) {
  const unknown = Object.keys(system).find(key => !SYSTEM_KEYS.includes(key));
  if (unknown !== undefined) throw new Error(`${SHARED_LABEL}: ${unknown} is not a field of a tank with a second one behind it.`);
  const { assemblyId, tankId, groupId, generationId, generatorId } = system, owner: IndirectHpStorageOwner = Object.freeze({ assemblyId, tankId, groupId, generationId, generatorId });
  if (Object.values(owner).some(id => typeof id !== 'string' || !id.trim())) throw new Error(`${SHARED_LABEL} requires the names of its tank and its owners.`);
  const first = tankOf(system), second = secondOf(system), control = controllerOf(system), exchanger = resolveSharedChargeExchanger(system.chargeExchanger, system.volume);
  // Checks the place too.
  const position = Object.freeze({ ...system.position }), ambientAt = (flags: Parameters<typeof indirectHpStorageAmbient>[1]) => indirectHpStorageAmbient({ ...system, position }, flags);
  ambientAt({ heatingAuthorized: false, coolingAuthorized: false, outdoorAirC: celsius(20) });
  // Eqs. 1949 and 1950.
  const smallestZone = Math.min(first.zoneVolume, second.zoneVolume), passes = Math.floor((system.volume + system.backup.volume) / smallestZone + 1e-9);
  const mostLitres = hypothesis !== undefined && second.zoneVolume <= MOST_ZONES_OF_THE_FIRST * first.zoneVolume ? second.zoneVolume : smallestZone;
  const share = recoveredLossShare(position), inRooms = (lossW: number) => { const part = share === 0 ? 0 : share * lossW; return Object.freeze({ convective: watts(part), radiative: watts(part) }); };
  const plans = new WeakSet<object>();

  const initialCheckpoint = (firstAmbient: Kelvin): IndirectHpStorageCheckpoint => {
    const ambient = requireTemperature(firstAmbient, 'first generation ambient'), start = celsiusToKelvin(celsius(INITIAL_WATER_C)), temperatures = fourTemperatures([start, start, start, start]);
    return Object.freeze({ ...owner, endHour: 0, temperatures, secondTemperatures: temperatures, olderSensorTemperature: start, olderBackupSensorTemperature: start,
      previousSensorLoss: watts(first.loss.effectiveUa / 4 * (start - ambient)), unservedDrawCarry: wattHours(0), previousDrawOccurred: false, reportEventCount: 0, belowSetpointHours: 0,
      recoveredForNextHour: inRooms((first.loss.effectiveUa + second.loss.effectiveUa) * (start - ambient)), origin: 'CONVENTIONAL_START' });
  };

  /** The passes for hot water (Eqs. 1794–1798 and 1949). Both tanks move by the same water, from the temperatures that the pass before left. */
  const drawFrom = (previous: IndirectHpStorageCheckpoint, requestWh: number, entering: Kelvin, target: Kelvin) => {
    let one = previous.temperatures, two = previous.secondTemperatures!, remaining = requestWh, litresDrawn = 0, capWh = 0;
    const iterations: IndirectHpStorageDrawIteration[] = [];
    for (let i = 1; i <= passes && remaining > 0 && two[3] > target; i++) {
      const perLitre = positive(WATER_HEAT_CAPACITY * (two[3] - entering), 'draw Wh/L'), litres = Math.min(remaining / perLitre, mostLitres), deliveredWh = Math.min(remaining, perLitre * mostLitres);
      const cold = first.pass(one, entering, litres), warm = second.pass(two, one[3], litres);
      one = cold.temperatures; two = warm.temperatures;
      remaining -= deliveredWh; litresDrawn += litres; capWh += cold.capRemoved + warm.capRemoved;
      iterations.push(Object.freeze({ iteration: i, hotWaterDraw: hotWaterLitres(litres), deliveredEnergy: wattHours(deliveredWh), remainingEnergy: wattHours(remaining), temperatures: two,
        capRemovedEnergy: wattHours(cold.capRemoved + warm.capRemoved) }));
    }
    return { one, two, remaining, litresDrawn, capWh, iterations };
  };

  const planHour = (input: IndirectHpStoragePlanInput): IndirectHpStoragePlan => {
    const { previous, endHour } = input;
    identity(input, owner); identity(previous, owner);
    if (!Number.isSafeInteger(endHour) || endHour < 1 || previous.endHour !== endHour - 1) throw new Error(`${SHARED_LABEL} requires consecutive owned hour and checkpoint.`);
    if (previous.secondTemperatures === undefined || previous.olderBackupSensorTemperature === undefined) throw new Error(`${SHARED_LABEL} requires the state of the second tank.`);
    const ambient = requireTemperature(input.ambient, 'generation ambient'), entering = requireTemperature(input.enteringWater, 'entering water');
    const fresh = nonnegative(input.freshDrawRequest, 'fresh draw request'), request = finite(fresh + nonnegative(previous.unservedDrawCarry, 'unserved draw carry'), 'draw request including one carry');
    const lossByZone = first.lossByZone(previous.temperatures, ambient), secondLossByZone = second.lossByZone(previous.secondTemperatures, ambient), standingLoss = sum(lossByZone) + sum(secondLossByZone);
    const { one, two, remaining, litresDrawn, capWh, iterations } = drawFrom(previous, request, entering, requireTemperature(input.downstreamTarget, 'downstream distribution target'));
    const sensed = previous.temperatures[control.sensor - 1]!, programmingEligible = programmingAllows(control.programming, scenarioTime(endHour - 1).hourOfDay);
    // The heat pump warms the first tank alone, so Eq. 1814 holds for it as for a tank without a backup (p. 1110).
    const eq1813 = asks(litresDrawn, sensed, previous.olderSensorTemperature, control.hysteresisK), eq1814 = sensed < setpoint + previous.previousSensorLoss / first.capacity, active = programmingEligible && eq1813 && eq1814;
    const plan: IndirectHpStoragePlan = Object.freeze({ owner, endHour, drawOccurred: input.drawOccurred, previous, ambient, previousTemperatures: previous.temperatures, postDrawTemperatures: one,
      second: Object.freeze({ postDrawTemperatures: two, standingLossByZone: Object.freeze(secondLossByZone) }), iterations: Object.freeze(iterations),
      hotWaterDraw: hotWaterLitres(litresDrawn), freshDrawRequest: wattHours(fresh), drawRequestIncludingCarry: wattHours(request), deliveredDrawEnergy: wattHours(request - remaining), unservedDrawEnergy: wattHours(remaining),
      standingLossByZone: Object.freeze([watts(lossByZone[0]!), watts(lossByZone[1]!), watts(lossByZone[2]!), watts(lossByZone[3]!)] as const), standingLoss: watts(standingLoss), standingLossEnergy: wattHours(standingLoss),
      controller: Object.freeze({ programmingEligible, eq1813, eq1814, active, hysteresisK: control.hysteresisK }),
      // Eq. 1815.
      currentControllerChargeRequest: wattHours(active ? Math.max(0, sum(one.map(t => first.capacity * (setpoint - t))) + sum(lossByZone)) : 0),
      exchangerViewC: kelvinToCelsius(kelvin(seenBy(previous.temperatures, one, 1, exchanger.relativeHeight))), capRemovedDuringDraw: wattHours(capWh) });
    plans.add(plan);
    return plan;
  };
  const requireOwnedPlan = (plan: IndirectHpStoragePlan) => { if (!plans.has(plan)) throw new Error(`${SHARED_LABEL} requires its prepared owned draw/controller plan.`); };

  /** The boiler brings the water from its zone up to 55 °C and makes up for what that water loses in the hour (Eqs. 1813 and 1815). */
  const warmSecond = ({ previous, second: state, hotWaterDraw, endHour }: IndirectHpStoragePlan, heatOfBoiler: TankBackupHeat | undefined) => {
    if (heatOfBoiler === undefined) throw new Error(`${SHARED_LABEL} needs the boiler that warms its second tank.`);
    const { postDrawTemperatures: drawn, standingLossByZone: losses } = state!, before = previous.secondTemperatures!;
    const programmingEligible = programmingAllows(second.programming, scenarioTime(endHour - 1).hourOfDay), eq1813 = asks(hotWaterDraw, before[second.sensor - 1]!, previous.olderBackupSensorTemperature!, second.hysteresisK), active = programmingEligible && eq1813;
    const requestedWh = active ? Math.max(0, sum(zones.map(z => z >= second.zone - 1 ? second.capacity * (setpoint - drawn[z]!) + losses[z]! : 0))) : 0, view = seenBy(before, drawn, second.zone, second.exchanger.relativeHeight);
    const { suppliedWh, electricityWh } = heatOfBoiler({ requestedWh, waterC: powerW => kelvinToCelsius(kelvin(view + Math.min(requestedWh, powerW) / second.exchanger.effectiveUa)) });
    return { ...second.heat(drawn, second.zone, suppliedWh, losses), suppliedWh,
      ledger: Object.freeze({ controller: Object.freeze({ programmingEligible, eq1813, active }), requestedEnergy: wattHours(requestedWh), suppliedEnergy: wattHours(suppliedWh), consumedEnergy: wattHours(electricityWh),
        remainingEnergy: wattHours(requestedWh - suppliedWh) }) };
  };

  const finishHour = (plan: IndirectHpStoragePlan, suppliedBaseHeat: WattHours, unservedGeneratorCharge: WattHours, heatOfBoiler?: TankBackupHeat) => {
    requireOwnedPlan(plan);
    const { previous } = plan, supplied = nonnegative(suppliedBaseHeat, 'actual supplied base heat'), missing = nonnegative(unservedGeneratorCharge, 'actual unserved generator charge');
    if (Math.abs(plan.currentControllerChargeRequest - supplied - missing) > 1e-6) throw new Error(`${SHARED_LABEL} generator supply and unserved charge must close the controller request.`);
    const one = first.heat(plan.postDrawTemperatures, 1, supplied, plan.standingLossByZone), two = warmSecond(plan, heatOfBoiler);
    const temperatures = settled(one.temperatures), secondTemperatures = settled(two.temperatures), capRemoved = plan.capRemovedDuringDraw + one.capRemoved + two.capRemoved;
    const storedChange = sum(zones.map(z => first.capacity * (temperatures[z] - previous.temperatures[z]) + second.capacity * (secondTemperatures[z] - previous.secondTemperatures![z])));
    const residual = finite(storedChange - supplied - two.suppliedWh + plan.deliveredDrawEnergy + plan.standingLossEnergy + capRemoved, 'tank conservation residual');
    const reportEventCount = previous.reportEventCount + (plan.unservedDrawEnergy > 0 ? 1 : 0), belowSetpointHours = secondTemperatures[3] < setpoint ? previous.belowSetpointHours + 1 : 0;
    const checkpoint: IndirectHpStorageCheckpoint = Object.freeze({ ...owner, endHour: plan.endHour, temperatures, secondTemperatures, olderSensorTemperature: previous.temperatures[control.sensor - 1]!,
      olderBackupSensorTemperature: previous.secondTemperatures![second.sensor - 1]!, previousSensorLoss: plan.standingLossByZone[control.sensor - 1]!, unservedDrawCarry: plan.unservedDrawEnergy,
      previousDrawOccurred: plan.drawOccurred, reportEventCount, belowSetpointHours, recoveredForNextHour: inRooms(plan.standingLoss), origin: 'CALCULATED_SUCCESSOR' });
    return Object.freeze({ checkpoint, integratedBackup: two.ledger, suppliedBaseHeat: wattHours(supplied), generatorUnservedCharge: wattHours(missing), capRemovedEnergy: wattHours(capRemoved),
      standingLossEnergy: plan.standingLossEnergy, storedEnergyChange: wattHours(storedChange), conservationResidual: wattHours(residual), reportEventCount, reportAlert: reportEventCount > 24,
      belowSetpointHours, temperatureAlert: belowSetpointHours > 168, recoveredForNextHour: checkpoint.recoveredForNextHour });
  };
  return { common: { ...owner, volume: system.volume, zoneVolume: hotWaterLitres(first.zoneVolume), standingLossCoefficient: wattsPerKelvin(first.loss.effectiveUa), standingLoss: first.loss }, position,
    initialCheckpoint, planHour, finishHour, requireOwnedPlan };
}
