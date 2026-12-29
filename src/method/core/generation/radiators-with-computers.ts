/** AMB-332 to AMB-335: electric radiators that heat a room with computers (§16.14, pp. 1663–1670). */
import { type WattHours, type Watts, wattHours } from '../../utils/units.js';
import { calculateDirectJouleHour, type DirectJouleGenerator } from './direct-joule.js';

/** One sort of radiator with computers. The powers are those of one radiator, in W. */
export interface RadiatorWithComputers {
  /** Number of these radiators. The mean home of a building can have a part of one (AMB-335). */
  readonly count: number;
  /** Electricity with everything on, the electric element too (Pw_max_Qrad_pc). */
  readonly fullPower: Watts;
  /** Electricity of the computers alone, without the losses of their supply (Pw_max_CM_pc). */
  readonly computerPower: Watts;
  /** Electricity of the router and the sensors, which stay on in the heating season (Pw_Qrad_veille). */
  readonly standbyPower: Watts;
  /** Efficiency of the supply of the computers, a part of 1. */
  readonly supplyEfficiency: number;
}
export interface RadiatorsWithComputers {
  /** Part of the heated floor that they serve. The electric heaters without computers serve the rest. */
  readonly servedShare: number;
  readonly radiators: readonly RadiatorWithComputers[];
}
/** The electric heaters of the rooms. With `computers`, `nominalPower` is that of all of them together. */
export interface RoomHeaters extends DirectJouleGenerator {
  readonly computers?: RadiatorsWithComputers;
}

/** What the radiators with computers did in an hour, in Wh. The electricity of the year is the sum of standby, supplyLoss, element and interruption. */
export interface RadiatorsWithComputersHour {
  readonly requested: WattHours;
  readonly supplied: WattHours;
  readonly remaining: WattHours;
  readonly standby: WattHours;
  /** What their supply loses beyond one of 95 % (Eq. 3142). */
  readonly supplyLoss: WattHours;
  readonly element: WattHours;
  /** A thousandth of the computing, for hours without internet (Eq. 3146). */
  readonly interruption: WattHours;
  readonly consumed: WattHours;
  /** Electricity of the computing that the method counts nowhere (pp. 1667 and 1669). */
  readonly uncounted: WattHours;
}

/** Tableau 396: a supply of 95 %, and the part of the time without internet. */
const REFERENCE_EFFICIENCY = 0.95, INTERRUPTED = 0.001;
const total = (radiators: readonly RadiatorWithComputers[]) => radiators.reduce((sum, { count, fullPower }) => sum + count * fullPower, 0);
/** A difference this small between powers is rounding. */
const rounding = 1e-9;

const RADIATOR_FIELDS = ['count', 'fullPower', 'computerPower', 'standbyPower', 'supplyEfficiency'];
function requireFields(value: object, fields: readonly string[], path: string): void {
  const unknown = Object.keys(value).find(key => !fields.includes(key));
  if (unknown !== undefined) throw new Error(`${path}.${unknown}: unknown field of radiators with computers.`);
}
function requireRadiator({ count, fullPower, computerPower, standbyPower, supplyEfficiency }: RadiatorWithComputers): void {
  if (!(Number.isFinite(count) && count > 0)) throw new Error('Radiators with computers need a positive count.');
  if (!(Number.isFinite(fullPower) && fullPower > 0)) throw new Error('A radiator with computers needs a positive fullPower (W).');
  if (!(Number.isFinite(computerPower) && computerPower >= 0)) throw new Error('The computerPower of a radiator is finite and not negative (W).');
  if (!(standbyPower >= 0 && standbyPower <= fullPower)) throw new Error('The standbyPower of a radiator lies between 0 and its fullPower (W).');
  if (!(supplyEfficiency > 0 && supplyEfficiency <= 1)) throw new Error('The supplyEfficiency of a radiator is a part of 1, above 0.');
}

/** Check the radiators, and give the power of the heaters without computers. */
export function powerBesideComputers({ nominalPower, computers }: RoomHeaters): number {
  if (computers === undefined) return nominalPower;
  const { servedShare, radiators } = computers;
  requireFields(computers, ['servedShare', 'radiators'], 'computers');
  if (!Array.isArray(radiators) || radiators.length === 0) throw new Error('computers.radiators lists at least one sort of radiator.');
  radiators.forEach((radiator: RadiatorWithComputers) => { requireFields(radiator, RADIATOR_FIELDS, 'computers.radiators'); requireRadiator(radiator); });
  if (!(servedShare > 0 && servedShare <= 1)) throw new Error('computers.servedShare is a part of the heated floor, above 0 and at most 1.');
  const rest = nominalPower - total(radiators), none = Math.abs(rest) <= rounding * nominalPower;
  if (servedShare === 1 ? !none : none || rest < 0) {
    throw new Error('nominalPower is that of all heaters: more than the radiators with computers when others serve a part of the floor, and the same when none do.');
  }
  return none ? 0 : rest;
}

/**
 * @source ✅ Annexe III §16.14.4, Eqs. 3134–3146, pp. 1668–1670: equal radiators in one complete hour.
 * 🔧 AMB-332: Eq. 3139 is read as the electricity of the standby and not as heat.
 */
export function calculateRadiatorWithComputersHour(radiator: RadiatorWithComputers, requested: number, inSeason: boolean): RadiatorsWithComputersHour {
  requireRadiator(radiator);
  if (!Number.isFinite(requested) || requested < 0) throw new Error('Radiators with computers need a finite demand that is not negative (Wh).');
  if (!inSeason && requested > 0) throw new Error('Outside the heating season nothing is asked of radiators with computers (p. 677).');
  const { count, fullPower, computerPower, standbyPower, supplyEfficiency } = radiator;
  const standby = inSeason ? count * standbyPower : 0; // Eq. 3134
  const withoutElement = standby + count * computerPower / supplyEfficiency; // Eq. 3136
  const supplied = Math.min(requested, count * fullPower); // Eqs. 3135 and 3137
  // Eqs. 3141 and 3144: the computers take what is left after the standby, up to their power.
  const computing = supplied <= standby ? 0 : Math.min(count * computerPower, supplyEfficiency * (supplied - standby));
  const supplyLoss = Math.max(0, 1 / supplyEfficiency - 1 / REFERENCE_EFFICIENCY) * computing; // Eq. 3142
  const element = supplied <= standby ? 0 : Math.max(0, supplied - withoutElement); // Eqs. 3143 and 3145
  const interruption = INTERRUPTED * computing;
  const consumed = standby + supplyLoss + element + interruption; // Eq. 3146
  return { requested: wattHours(requested), supplied: wattHours(supplied), remaining: wattHours(requested - supplied), // Eq. 3138
    standby: wattHours(standby), supplyLoss: wattHours(supplyLoss), element: wattHours(element), interruption: wattHours(interruption),
    consumed: wattHours(consumed), uncounted: wattHours(computing / supplyEfficiency - supplyLoss - interruption) };
}

const LEDGER = ['requested', 'supplied', 'remaining', 'standby', 'supplyLoss', 'element', 'interruption', 'consumed', 'uncounted'] as const;
/** Several sorts in one generation without priority share the demand by their power (Tableau 110, Eqs. 1025 and 1026, pp. 676 and 677). */
function shareAmong(radiators: readonly RadiatorWithComputers[], requested: number, inSeason: boolean): RadiatorsWithComputersHour {
  const power = total(radiators);
  const hours = radiators.map(radiator => calculateRadiatorWithComputersHour(radiator, requested * radiator.count * radiator.fullPower / power, inSeason));
  return Object.fromEntries(LEDGER.map(key => [key, wattHours(hours.reduce((sum, hour) => sum + hour[key], 0))])) as unknown as RadiatorsWithComputersHour;
}

/** What the heaters still owe from the hour before. `withComputers` is the part that the radiators with computers owe. */
export interface HeatersCarry { readonly remainingEnergy: WattHours; readonly withComputers?: WattHours }

/** The part of an earlier shortage that the radiators with computers owe. A start that does not name it follows the floor area. */
export function owedByComputers({ computers }: RoomHeaters, { remainingEnergy, withComputers }: HeatersCarry): number {
  if (computers === undefined) return 0;
  const owed = withComputers ?? remainingEnergy * computers.servedShare;
  if (!Number.isFinite(owed) || owed < 0 || owed > remainingEnergy * (1 + rounding)) {
    throw new Error('The shortage of the radiators with computers is a part of that of all heaters.');
  }
  return Math.min(owed, remainingEnergy);
}

/**
 * One hour of the electric heaters of the rooms.
 * @source ✅ Eq. 810 (p. 524): each heater gets the part of the demand that its floor has. Eqs. 1014 and 1028: each generation has its own shortage to carry over to the next hour.
 * ✅ §8.17.3.7.2: outside the season nothing works and the demand stays.
 */
export function calculateRoomHeatersHour(heaters: RoomHeaters, hour: { readonly endHour: number; readonly fresh: WattHours; readonly previous: HeatersCarry; readonly authorized: boolean }) {
  const { computers, ...plain } = heaters, { endHour, fresh, previous, authorized } = hour;
  const requestedEnergy = wattHours(fresh + previous.remainingEnergy);
  if (computers === undefined) {
    const generated = calculateDirectJouleHour(plain, { ...plain, endHour, requestedEnergyIncludingCarry: authorized ? requestedEnergy : wattHours(0) });
    return authorized ? { ...generated, authorized } : { ...generated, authorized, requestedEnergy, remainingEnergy: requestedEnergy };
  }
  const beside = powerBesideComputers(heaters), owed = owedByComputers(heaters, previous);
  const asked = fresh * computers.servedShare + owed, others = beside === 0 ? 0 : fresh * (1 - computers.servedShare) + previous.remainingEnergy - owed;
  const worked = shareAmong(computers.radiators, authorized ? asked : 0, authorized);
  const withComputers: RadiatorsWithComputersHour = authorized ? worked : { ...worked, requested: wattHours(asked), remaining: wattHours(asked) };
  const ordinary = beside === 0 ? undefined : calculateDirectJouleHour({ ...plain, nominalPower: beside as Watts },
    { ...plain, endHour, requestedEnergyIncludingCarry: wattHours(authorized ? others : 0) });
  const suppliedEnergy = wattHours(withComputers.supplied + (ordinary?.suppliedEnergy ?? 0));
  const consumedEnergy = wattHours(withComputers.consumed + (ordinary?.consumedEnergy ?? 0));
  return { ...calculateDirectJouleHour(plain, { ...plain, endHour, requestedEnergyIncludingCarry: wattHours(0) }), authorized,
    requestedEnergy, suppliedEnergy, consumedEnergy,
    remainingEnergy: wattHours(withComputers.remaining + (authorized ? ordinary?.remainingEnergy ?? 0 : others)),
    loadingRatio: suppliedEnergy / plain.nominalPower,
    // The heat for each Wh that counts. It can be far above 1, since most of the computing is not counted.
    efficiency: consumedEnergy > 0 ? suppliedEnergy / consumedEnergy : 0,
    electricity: { endUse: 'HEATING' as const, sourceUse: 1 as const, carrier: 'ELECTRICITY' as const, sourceCarrier: 50 as const, energy: consumedEnergy },
    withComputers };
}

/** Totals over a month or the year. All but `uncounted` is already in the heating and its electricity. */
export type RadiatorsWithComputersPeriod = { -readonly [key in Exclude<keyof RadiatorsWithComputersHour, 'requested' | 'remaining'>]: WattHours };
/** Add an hour to a period. */
export function accumulateRadiatorsWithComputers(period: { radiatorsWithComputers?: RadiatorsWithComputersPeriod }, row: { readonly radiatorsWithComputers?: RadiatorsWithComputersHour }): void {
  if (row.radiatorsWithComputers === undefined) return;
  const { requested: _, remaining: __, ...hour } = row.radiatorsWithComputers, sum = period.radiatorsWithComputers;
  period.radiatorsWithComputers = sum === undefined ? hour
    : Object.fromEntries(Object.entries(hour).map(([key, value]) => [key, wattHours(value + sum[key as keyof typeof hour])])) as unknown as RadiatorsWithComputersPeriod;
}
