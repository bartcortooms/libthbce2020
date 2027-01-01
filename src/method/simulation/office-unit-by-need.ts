import { calculateDhMoistureHour, type DhMoistureHourInput } from '../core/thermal-model/dh-moisture.js';
import { hasCoil, isWarmed, type OfficeBalancedUnit, type OfficeVentilation, unitsOf, type OfficeVentilationHour, type OfficeVentilationResult, type prepareOfficeVentilation, warmthOfCoils } from '../core/ventilation/office-ventilation.js';
import type { CircuitsOfUnit } from './office-circuits.js';
import type { OfficeHeating, OfficeHeatingHour, OfficeHeatingNeed, PreparedOfficeHeating } from './office-heating.js';

/** The circuits of warm and of cold water to the coils of the ventilation units, in the order of `unitsOnWater`. */
export function circuitsOfUnits(heating: OfficeHeating): readonly CircuitsOfUnit[] {
  if (heating.kind === 'AIR_TO_WATER_CIRCUITS') return [heating.airUnit ?? {}, ...heating.otherAirUnits ?? []];
  return heating.kind === 'HEAT_NETWORK' || heating.kind === 'BOILER' ? [heating.airUnit, ...heating.otherAirUnits ?? []].map(warm => ({ ...(warm && { warm }) })) : [{}];
}
/** The units whose coils get their water from the heating: those with any coil behind machines that may also cool, and those with a warm one behind other heating. */
export const unitsOnWater = (ventilation: Pick<OfficeVentilation, 'unit' | 'otherUnits'>, heating: OfficeHeating) => unitsOf(ventilation).filter(heating.kind === 'AIR_TO_WATER_CIRCUITS' ? hasCoil : isWarmed);
/** ✅ Pages 568 and 615: every unit has pipes of its own, one circuit for each service (AMB-573). Gives those units. */
export function requireCircuitsOfUnits(ventilation: OfficeVentilation, heating: OfficeHeating): readonly OfficeBalancedUnit[] {
  const units = unitsOnWater(ventilation, heating), circuits = circuitsOfUnits(heating);
  if (circuits.length !== Math.max(1, units.length)) {
    throw new Error(`officeEquipment.ventilation has ${units.length} units with a coil for the water of its heating. Each has pipes of its own: give the circuits of the first in officeEquipment.heating.airUnit, and one item in otherAirUnits for each other, in the order of the units (AMB-573).`);
  }
  if (units.length > 1 && units.some(unit => unit.recirculation?.coils !== undefined)) throw new Error('A ventilation unit that heats or cools the rooms with its air, beside another unit with a coil, is not calculated yet (AMB-658).');
  return units;
}

const NOTHING_OWED = { heat: false, cold: false };
/** What a unit does for the rooms in its second calculation of an hour: the part of the hour, what they ask of it, and its air behind the coils. */
export interface RoomsByUnit { readonly timeShare: number; readonly heatWh: number; readonly coldWh: number; readonly warmAirC?: number; readonly coldAirC?: number }
/** What the coils of the ventilation units ask for in the hour, Wh. */
const coilsOf = ({ units }: OfficeVentilationResult, { withCoils }: Pick<ReturnType<typeof prepareOfficeVentilation>, 'withCoils'>): Pick<OfficeHeatingNeed, 'airUnitWh' | 'airUnitColdWh' | 'airUnits'> =>
  ({ airUnitWh: warmthOfCoils({ units }, 'onWaterW'), airUnitColdWh: units.reduce((sum, { precoolingW }) => sum + precoolingW, 0),
    ...(withCoils.length > 1 && { airUnits: withCoils.map(({ place, isWarmed }) => ({ isWarmed, warmWh: units[place]!.onWaterW, coldWh: units[place]!.precoolingW })) }) });
/** What the unit asks of its coils and its fans use, and the water that comes in, after the balance of the rooms when it heats or cools them (§6.3.3.5), in Th-D as in Th-C (p. 358). That water counts in Th-C alone: the balance of Th-D keeps `water`, the air of the first calculation (AMB-658). */
export function afterRooms(ventilation: ReturnType<typeof prepareOfficeVentilation>, supplied: OfficeVentilationResult, now: OfficeVentilationHour, { bySuppliedAir }: Pick<PreparedOfficeHeating, 'bySuppliedAir'>, rooms: { readonly heatWh: number; readonly coldWh: number; readonly meanC: number }, water: DhMoistureHourInput, owed: OfficeHeatingHour['owed'] = NOTHING_OWED) {
  const asked = { coils: coilsOf(supplied, ventilation), /** Wh of the coils with electricity, which no water brings (AMB-660). */ electricCoilsWh: warmthOfCoils(supplied, 'electricCoilsW'), fansW: supplied.fansW, water, byUnit: {} as { readonly roomsByUnit?: RoomsByUnit } };
  if (bySuppliedAir === undefined) return asked;
  // The water of the rooms with the air of the first calculation gives their mean humidity (p. 388).
  const meanHumidity = (water.previous.humidity + calculateDhMoistureHour(water).endpoint.humidity) / 2;
  const heatWh = bySuppliedAir.heat * rooms.heatWh, coldWh = bySuppliedAir.cold * rooms.coldWh, done = ventilation.work(supplied, now, { heatWh, coldWh, meanC: rooms.meanC, meanHumidity }, owed);
  if (done === undefined) return asked;
  // A unit that stood still in the first calculation, as in an empty hour without any flow, has no inlet yet.
  const first = water.inlets.find(({ id }) => id === 'supply') ?? { id: 'supply', massFlowKgPerS: 0, humidityKgPerKg: 0 }, massFlowKgPerS = first.massFlowKgPerS + done.moreAirKgPerS;
  const inlets = [...water.inlets.filter(({ id }) => id !== 'supply'), ...(massFlowKgPerS > 0 ? [{ ...first, massFlowKgPerS, humidityKgPerKg: (first.massFlowKgPerS * first.humidityKgPerKg + done.moreWaterKgPerS) / massFlowKgPerS }] : [])];
  const { timeShare, warm, cold } = done, roomsByUnit = { timeShare, heatWh, coldWh, ...(warm && { warmAirC: warm.behindCoilC }), ...(cold && { coldAirC: cold.behindCoilC }) };
  return { coils: { airUnitWh: done.heatW + done.frost.onWaterW, airUnitColdWh: done.coldW }, electricCoilsWh: done.frost.electricCoilsW, fansW: done.fansW, water: { ...water, inlets }, byUnit: { roomsByUnit } };
}
