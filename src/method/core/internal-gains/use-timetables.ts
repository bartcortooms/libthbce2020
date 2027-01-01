/**
 * The conventional timetables of one use, as data, and what follows from them in an hour (Annexe III §4.1.3). One record holds what a sheet
 * of the official workbook has. A new use costs a record.
 */
import { conventionalMonthWeek } from '../calendar/conventional-calendar.js';
import type { Celsius } from '../../utils/units.js';
import { getDayType } from './schedule-matrices.js';

/** `week` has a row of 24 hours for each day, Monday first. `year` has the factor of each week: a row for each week of a month, a column for each month. */
export interface Timetable {
  readonly week: readonly (readonly number[])[];
  readonly year: readonly (readonly (number | null)[])[];
}

interface Setpoints { readonly normal: Celsius; readonly reducedShort: Celsius; readonly reducedLong: Celsius }

/** A room of the conventional mix (§4.1.3.5), with the names of the text. */
interface ConventionalRoom {
  readonly name: string;
  /** Rat_l: its part of the floor. */
  readonly ratLocal: number;
  readonly noccNomPerM2: number;
  readonly qMaxOccW: number;
  readonly omegaMaxOccKgPerH: number;
  readonly occupants: Timetable;
  readonly qMaxProcWPerM2: number;
  readonly equipment: Timetable;
}

export interface UseTimetables {
  readonly heating: Setpoints;
  readonly cooling: Setpoints;
  /** Mobilité: the use of the lifts (Eq. 31). */
  readonly movement: Timetable;
  readonly occupancy: Timetable;
  /** 1 normal, 0 lowered for less than 48 h, −1 for longer. */
  readonly heatingState: Timetable;
  readonly coolingState: Timetable;
  readonly ventilation: Timetable;
  readonly lighting: Timetable;
  /** Litres at 40 °C (Tableau 277), and the part of a week that each hour draws. */
  readonly hotWaterLitresPerM2AndWeek: number;
  readonly hotWater: Timetable;
  readonly rooms: readonly ConventionalRoom[];
}

/** Per m² of useful area. */
export interface UseGainsPerM2 {
  readonly occupantsWPerM2: number;
  readonly equipmentWPerM2: number;
  readonly occupantMoistureKgPerHPerM2: number;
  readonly equipmentMoistureKgPerHPerM2: number;
}

/** What the timetable of a use gives, by legal day (1 to 366) and legal hour (0 to 23), as `scenarioTime` gives them. */
export interface UseScenario {
  /** Nb_h_occ_ref, Eq. 66: the hours with people in a week. */
  readonly occupiedHoursOfWeek: () => number;
  readonly normalSetpoints: () => { readonly heating: Celsius; readonly cooling: Celsius };
  /** Iocc_zone, Eq. 49. */
  readonly isOccupied: (day: number, hour: number) => boolean;
  /** Eq. 30. */
  readonly heatingSetpoint: (day: number, hour: number) => Celsius;
  readonly coolingSetpoint: (day: number, hour: number) => Celsius;
  /** Ivent, Eq. 45. */
  /** 1 normal, 0 lowered for less than 48 h, −1 for longer. */
  readonly heatingState: (day: number, hour: number) => 1 | 0 | -1;
  /** The same for the cooling. In primary schools the cooling goes on for an hour longer on Fridays. */
  readonly coolingState: (day: number, hour: number) => 1 | 0 | -1;
  /** Ivent, Eq. 45. An hour with people for a part of it, such as 0.5 in a shop, is an hour with people (AMB-664). */
  readonly isVentilated: (day: number, hour: number) => boolean;
  /** Iecl, Eq. 54. */
  readonly lighting: (day: number, hour: number) => number;
  /** Eqs. 38 to 43. */
  readonly gains: (day: number, hour: number) => UseGainsPerM2;
  /** People per m² of useful area (Eq. 38). */
  readonly people: (day: number, hour: number) => number;
  /** Uk, Eq. 31: the use of the lifts. */
  readonly movement: (day: number, hour: number) => number;
  /** Litres at 40 °C per m² of useful area and week (Tableau 277). */
  readonly hotWaterLitresPerM2AndWeek: number;
  /** p_ECS^a and p_ECS^s, Eq. 46. */
  readonly hotWaterFactors: (day: number, hour: number) => { readonly annual: number; readonly weekly: number };
}

/** The factor of the week and the cell of the hour. After the 52 weeks of the conventional year the first factor is 1, as for offices. */
function factorsAt({ week, year }: Timetable, day: number, hour: number): readonly [year: number, week: number] {
  if (!Number.isInteger(day) || day < 1 || day > 366 || !Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new RangeError(`A timetable needs a legal day from 1 to 366 and an hour from 0 to 23; received ${String(day)} and ${String(hour)}.`);
  }
  const place = conventionalMonthWeek(day), factor = place === undefined ? 1 : year[place.weekOfMonth - 1][place.month - 1];
  if (factor === null) throw new Error(`The timetable has no cell for month ${place!.month}, week ${place!.weekOfMonth} (§4.1.3.1).`);
  return [factor, week[getDayType(day)][hour]];
}
const product = (table: Timetable, day: number, hour: number): number => factorsAt(table, day, hour).reduce((a, b) => a * b);

/** ✅ Tableau 5: −1 wins from 0, and 0 from 1. A week of half strength in industry has 0.5 and is heated as any other (AMB-670). */
function stateAt(table: Timetable, day: number, hour: number): 1 | 0 | -1 {
  const state = Math.min(...factorsAt(table, day, hour));
  return state > 0 ? 1 : state === 0 ? 0 : -1;
}
function setpointAt(table: Timetable, setpoints: Setpoints, day: number, hour: number): Celsius {
  const state = stateAt(table, day, hour);
  return state === 1 ? setpoints.normal : state === 0 ? setpoints.reducedShort : setpoints.reducedLong;
}

export function scenarioOf(use: UseTimetables): UseScenario {
  /** The workbook has 0 in every hour for the lifts of changing rooms, and Eq. 2306 divides by the sum. They run when people are there (AMB-666). */
  const movement = use.movement.week.some(hours => hours.some(Boolean)) ? use.movement : use.occupancy;
  /** Half of the people come in a week of half strength in industry, so somebody is there (AMB-670). Every other use has 0 and 1 only. */
  const isOccupied = (day: number, hour: number) => product(use.occupancy, day, hour) > 0;
  /** Eq. 38 for one room. */
  const peopleIn = (room: ConventionalRoom, day: number, hour: number) => room.ratLocal * room.noccNomPerM2 * (isOccupied(day, hour) ? 1 : 0) * product(room.occupants, day, hour);
  return {
    occupiedHoursOfWeek: () => use.occupancy.week.flat().reduce((sum, cell) => sum + cell, 0),
    normalSetpoints: () => ({ heating: use.heating.normal, cooling: use.cooling.normal }),
    isOccupied,
    heatingSetpoint: (day, hour) => setpointAt(use.heatingState, use.heating, day, hour),
    coolingSetpoint: (day, hour) => setpointAt(use.coolingState, use.cooling, day, hour),
    heatingState: (day, hour) => stateAt(use.heatingState, day, hour),
    coolingState: (day, hour) => stateAt(use.coolingState, day, hour),
    people: (day, hour) => use.rooms.reduce((sum, room) => sum + peopleIn(room, day, hour), 0),
    movement: (day, hour) => product(movement, day, hour),
    isVentilated: (day, hour) => product(use.ventilation, day, hour) > 0,
    lighting: (day, hour) => product(use.lighting, day, hour),
    hotWaterLitresPerM2AndWeek: use.hotWaterLitresPerM2AndWeek,
    hotWaterFactors: (day, hour) => { const [annual, weekly] = factorsAt(use.hotWater, day, hour); return { annual, weekly }; },
    gains: (day, hour) => {
      let occupantsWPerM2 = 0, equipmentWPerM2 = 0, occupantMoistureKgPerHPerM2 = 0;
      for (const room of use.rooms) {
        const people = peopleIn(room, day, hour);
        occupantsWPerM2 += people * room.qMaxOccW; // Eq. 39
        occupantMoistureKgPerHPerM2 += people * room.omegaMaxOccKgPerH; // Eq. 40
        equipmentWPerM2 += room.ratLocal * room.qMaxProcWPerM2 * product(room.equipment, day, hour); // Eqs. 41 and 42
      }
      // No room of these uses gives off water besides that of the people (Eq. 43). The tool that writes the records checks it.
      return { occupantsWPerM2, equipmentWPerM2, occupantMoistureKgPerHPerM2, equipmentMoistureKgPerHPerM2: 0 };
    }
  };
}
