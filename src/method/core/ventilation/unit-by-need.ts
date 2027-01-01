/**
 * An air handling unit that follows the need of the rooms (types 3 and 4): what their temperature does to a variable flow while water evaporates, in the first
 * calculation of an hour, and how the unit then heats or cools them, in the second one.
 *
 * @source ✅ Annexe III to the arrêté du 4 août 2021, §6.3.3.4.3.2 and §6.3.3.4.4, Eqs. 426, 427, 449, 466 and 467, pp. 366 to 374, and §6.3.3.5, Eqs. 571 to 613,
 * pp. 387 to 395. Readings: AMB-595 and AMB-658.
 */
import { saturatedKgPerKg } from './evaporative-cooling.js';
import { VENTILATION_CONSTANTS } from './types.js';

/** ∆θi1 and ∆θi2 of Tableau 61 (p. 346): how far above the base temperature the flow starts to rise, and over how many kelvin it does so. */
export interface FlowByTemperature { readonly startsAfterK: number; readonly overK: number }

export interface SteeredFlowInput {
  /** The smallest and the largest flow of this hour, and the flow of the hour before, all positive and in one unit. */
  readonly least: number; readonly full: number; readonly before: number;
  /** Mean temperature of the rooms at the end of the hour before, and one hour earlier. */
  readonly roomsC: number; readonly roomsBeforeC: number;
  readonly baseC: number; readonly by: FlowByTemperature;
}

/** ✅ Eqs. 426, 427 and 449, Figure 73. The flow follows one line while the rooms get warmer and another while they cool down, and stays as it was in between. */
export function steeredFlow({ least, full, before, roomsC, roomsBeforeC, baseC, by: { startsAfterK, overK } }: SteeredFlowInput): number {
  if (roomsC <= baseC) return least;
  if (roomsC >= baseC + startsAfterK + overK) return full;
  const kept = Math.min(Math.max(before, least), full), onLineFrom = (fromC: number) => least + (full - least) * (roomsC - fromC) / overK;
  if (roomsC >= roomsBeforeC) return roomsC <= baseC + startsAfterK ? kept : Math.max(kept, onLineFrom(baseC + startsAfterK));
  return roomsC >= baseC + overK ? kept : Math.min(kept, onLineFrom(baseC));
}

/** ✅ Eqs. 466 and 467: the power of a fan at a flow between the least and the full one. With two equal flows it is that of the least. */
export function steeredPower(leastW: number, fullW: number, flow: number, least: number, full: number): number {
  const part = full === least ? 0 : (flow - least) / (full - least);
  return leastW + (fullW - leastW) * (0.6315 * part ** 3 + 0.1966 * part ** 2 + 0.1719 * part);
}

/** Specific heats of air and of water vapour, J/(kg·K), and the heat of condensation, J/kg (Tableau 61, p. 352). */
const CP = VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT, CPV = VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT, CONDENSATION_J_PER_KG = 2_501_000;
/** The surface of the cold coil is this much warmer than its water (Eq. 604, p. 394). */
const COIL_ABOVE_WATER_K = 2;
/** A rest below this part of what was asked comes from rounding (AMB-658). */
const ROUNDING = 1e-9;
/** isreport of Tableau 61 (p. 343): whether a generation still owes heat or cold of the hour before. */
export const isStillMissing = (askedWh: number, givenWh: number) => askedWh - givenWh > ROUNDING * askedWh;

/** What the unit blows into one of its groups. Masses of dry air in kg/s: `first` in the first calculation of the hour (Eq. 429), and at the full flow through the fan (Eq. 573) and into the rooms (Eq. 574). */
export interface RoomsOfUnit {
  /** Mean of the air of the rooms in this hour. */
  readonly meanC: number;
  readonly first: { readonly kgPerS: number; readonly suppliedC: number; readonly humidity: number };
  readonly throughFanKgPerS: number; readonly intoRoomsKgPerS: number;
  /** W/K of the supply ducts outside the heated volume, and the temperature around them. */
  readonly conductance: number; readonly aroundC: number;
}
/** The air behind the supply fan at the full flow (p. 389). */
export interface AirAtCoil { readonly temperatureC: number; readonly humidity: number }
export interface WorkOfUnitInput {
  readonly does: 'HEATING' | 'COOLING'; readonly follows: 'TEMPERATURE' | 'FLOW';
  /** What the rooms need from the unit in the hour, Wh: 0 or more for heat, 0 or less for cold. */
  readonly needWh: number;
  /** The machines still owe some of the hour before. */
  readonly owed: boolean;
  /** With `FLOW`: the temperature at the outlets that the project gives (θsou_nom). */
  readonly nominalC: number | undefined;
  readonly rooms: readonly RoomsOfUnit[]; readonly air: AirAtCoil;
}

/**
 * ✅ Eqs. 571 and 582 to 595, pp. 387 to 392: for which part of the hour the unit heats or cools, and how warm the air must then be behind its coil.
 * Eq. 592 prints a plus before PZN. We subtract it, as Eq. 586 does for heating. The other choices are in AMB-658 too.
 */
export function workOfUnit({ does, follows, needWh, owed, nominalC, rooms, air }: WorkOfUnitInput): { readonly timeShare: number; readonly outletsC: number; readonly behindCoilC: number } {
  const sum = (of: (room: RoomsOfUnit) => number) => rooms.reduce((total, room) => total + of(room), 0);
  const intoRooms = sum(room => room.intoRoomsKgPerS), throughFan = sum(room => room.throughFanKgPerS);
  const firstW = sum(({ first, meanC }) => (CP + CPV * first.humidity) * first.kgPerS * (first.suppliedC - meanC)); // Eq. 571
  const roomsC = sum(room => room.intoRoomsKgPerS * room.meanC) / intoRooms, perKelvin = (CP + CPV * air.humidity) * intoRooms;
  const byNeedC = roomsC + (needWh + firstW) / perKelvin; // Eqs. 583 and 584
  const keeps = (room: RoomsOfUnit) => room.throughFanKgPerS > 0 ? Math.exp(-room.conductance / (CP * room.throughFanKgPerS)) : 1; // Eq. 589
  let timeShare = 1, outletsC = byNeedC;
  if (follows === 'FLOW') {
    if (nominalC === undefined) throw new Error('A unit whose flow follows the need of the rooms needs the temperature of its air at the outlets.');
    const withoutCoilC = sum(room => room.throughFanKgPerS * (room.aroundC + (air.temperatureC - room.aroundC) * keeps(room))) / throughFan; // Eq. 590
    const chosenC = does === 'COOLING' ? Math.min(withoutCoilC, nominalC) : nominalC, mostW = perKelvin * (chosenC - roomsC) - firstW; // Eqs. 585, 586, 591 and 592
    // Eqs. 587, 588, 593 and 594. The powers are compared instead of divided, so air that does not help works for the whole hour too.
    if (!owed && (does === 'COOLING' ? needWh > mostW : needWh < mostW)) { timeShare = needWh / mostW; outletsC = chosenC; }
  }
  const wantedC = sum(room => room.throughFanKgPerS * (outletsC - room.aroundC * (1 - keeps(room))) / keeps(room)) / throughFan; // Eq. 595
  // Where the air is cold enough without the coil (Eq. 590), Eq. 595 gives the air in front of it again. Rounding must not leave a trace of cold there, for which a pump would run.
  return { timeShare, outletsC, behindCoilC: Math.abs(wantedC - air.temperatureC) < 1e-9 ? air.temperatureC : wantedC };
}

/** ✅ Eqs. 596 to 612, pp. 393 and 394: the heat or the cold of the coil in the hour, Wh of 0 or more, and the water of the air behind it. Nothing without a need of this hour. */
export function coilOfUnit({ does, needWh, air, throughFanKgPerS, coilWaterC }: Pick<WorkOfUnitInput, 'does' | 'needWh' | 'air'> & { readonly throughFanKgPerS: number; /** θdim,fr, for a coil that cools. */ readonly coilWaterC?: number | undefined },
  { timeShare, behindCoilC }: Pick<ReturnType<typeof workOfUnit>, 'timeShare' | 'behindCoilC'>): { readonly heatWh: number; readonly coldWh: number; readonly humidity: number } {
  const warmedWh = timeShare * (CP + CPV * air.humidity) * throughFanKgPerS * (behindCoilC - air.temperatureC); // Eqs. 598 and 602
  if (does === 'HEATING') return { heatWh: needWh > 0 ? Math.max(0, warmedWh) : 0, coldWh: 0, humidity: air.humidity };
  const cooledWh = needWh < 0 ? Math.max(0, -warmedWh) : 0;
  if (cooledWh === 0) return { heatWh: 0, coldWh: 0, humidity: air.humidity };
  if (coilWaterC === undefined) throw new Error('A coil that cools the rooms needs the temperature of its water.');
  const coilC = coilWaterC + COIL_ABOVE_WATER_K, past = air.temperatureC > coilC ? Math.min(1, (behindCoilC - coilC) / (air.temperatureC - coilC)) : 1; // Eqs. 604 and 606
  const dried = Math.min(saturatedKgPerKg(coilC) - air.humidity, 0) * (1 - past); // Eqs. 607 and 608
  return { heatWh: 0, coldWh: cooledWh - timeShare * throughFanKgPerS * CONDENSATION_J_PER_KG * dried, humidity: air.humidity + dried }; // Eqs. 609 to 611
}
