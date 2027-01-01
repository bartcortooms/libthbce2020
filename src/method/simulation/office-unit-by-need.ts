import { calculateDhMoistureHour, type DhMoistureHourInput } from '../core/thermal-model/dh-moisture.js';
import { type OfficeVentilationHour, type OfficeVentilationResult, type prepareOfficeVentilation, warmthOfCoils } from '../core/ventilation/office-ventilation.js';
import type { OfficeHeatingHour, PreparedOfficeHeating } from './office-heating.js';

const NOTHING_OWED = { heat: false, cold: false };
/** What a unit does for the rooms in its second calculation of an hour: the part of the hour, what they ask of it, and its air behind the coils. */
export interface RoomsByUnit { readonly timeShare: number; readonly heatWh: number; readonly coldWh: number; readonly warmAirC?: number; readonly coldAirC?: number }
/** What the coils of the ventilation units ask for in the hour, Wh. */
const coilsOf = ({ units }: OfficeVentilationResult) =>
  ({ airUnitWh: warmthOfCoils({ units }), airUnitColdWh: units.reduce((sum, { precoolingW }) => sum + precoolingW, 0) });
/** What the unit asks of its coils and its fans use, and the water that comes in, after the balance of the rooms when it heats or cools them (§6.3.3.5), in Th-D as in Th-C (p. 358). */
export function afterRooms(ventilation: ReturnType<typeof prepareOfficeVentilation>, supplied: OfficeVentilationResult, now: OfficeVentilationHour, { bySuppliedAir }: Pick<PreparedOfficeHeating, 'bySuppliedAir'>, rooms: { readonly heatWh: number; readonly coldWh: number; readonly meanC: number }, water: DhMoistureHourInput, owed: OfficeHeatingHour['owed'] = NOTHING_OWED) {
  const asked = { ...coilsOf(supplied), fansW: supplied.fansW, water, byUnit: {} as { readonly roomsByUnit?: RoomsByUnit } };
  if (bySuppliedAir === undefined) return asked;
  // The water of the rooms with the air of the first calculation gives their mean humidity (p. 388).
  const meanHumidity = (water.previous.humidity + calculateDhMoistureHour(water).endpoint.humidity) / 2;
  const heatWh = bySuppliedAir.heat * rooms.heatWh, coldWh = bySuppliedAir.cold * rooms.coldWh, done = ventilation.work(supplied, now, { heatWh, coldWh, meanC: rooms.meanC, meanHumidity }, owed);
  if (done === undefined) return asked;
  // A unit that stood still in the first calculation, as in an empty hour without any flow, has no inlet yet.
  const first = water.inlets.find(({ id }) => id === 'supply') ?? { id: 'supply', massFlowKgPerS: 0, humidityKgPerKg: 0 }, massFlowKgPerS = first.massFlowKgPerS + done.moreAirKgPerS;
  const inlets = [...water.inlets.filter(({ id }) => id !== 'supply'), ...(massFlowKgPerS > 0 ? [{ ...first, massFlowKgPerS, humidityKgPerKg: (first.massFlowKgPerS * first.humidityKgPerKg + done.moreWaterKgPerS) / massFlowKgPerS }] : [])];
  const { timeShare, warm, cold } = done, roomsByUnit = { timeShare, heatWh, coldWh, ...(warm && { warmAirC: warm.behindCoilC }), ...(cold && { coldAirC: cold.behindCoilC }) };
  return { airUnitWh: done.heatW + done.frostW, airUnitColdWh: done.coldW, fansW: done.fansW, water: { ...water, inlets }, byUnit: { roomsByUnit } };
}
