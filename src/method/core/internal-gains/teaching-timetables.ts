/**
 * The conventional timetables of teaching (uses 4, 5 and 7) and of school canteens (26 and 27) of Annexe III Tableau 4 (p. 57). Written by
 * tools/timetables.py. Do not edit.
 * @source ✅ Official scenarios workbook of 29 April 2026 (docs/sources.md), sheets ENS_PRI, ENS_SEC, ENS_SUP, RES_SCO_1RJ_5J7 and RES_SCO_3RJ_5J7,
 * with the decimals that it stores. No study has checked uses 4, 5, 26 and 27, and the import refuses them (AMB-471, AMB-483).
 */
import { celsius } from '../../utils/units.js';
import type { UseTimetables } from './use-timetables.js';

// The 24 hours of a day. The first is the one from 0 to 1 h, legal time.
const day1 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const day2 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day3 = [-1, -1, -1, -1, -1, -1, -1, -1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const day4 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1, -1];
const day5 = [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1];
const day6 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1];
const day7 = [0, 0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0.57, 1, 1, 0.57, 0, 0, 0, 0, 0, 0, 0];
const day8 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 1, 1, 1, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day9 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day10 = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1, 1, 1, 1, 1, 1, 0.5, 0, 0, 0, 0, 0, 0, 0];
const day11 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0.25, 0.25, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0];
const day12 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0];
const day13 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0];
const day14 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day15 = [0, 0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0.57, 1, 1, 1, 0.57, 0, 0, 0, 0, 0, 0];
const day16 = [0, 0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day17 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 1, 1, 1, 1, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day18 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day19 = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0, 0, 0, 0, 0, 0];
const day20 = [0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day21 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day22 = [0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 1, 1, 1, 1, 1, 0.5, 0.5, 0.25, 0, 0, 0, 0, 0, 0];
const day23 = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0, 0];
const day24 = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day25 = [0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.25, 0.5, 1, 1, 1, 1, 1, 0.5, 0.5, 0.25, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111];
const day26 = [0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.25, 0.5, 0.5, 0.25, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111];
const day27 = [0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111];
const day28 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0];
const day29 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day30 = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const day31 = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day32 = [0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0.57, 1, 1, 1, 0.57, 0, 0, 0, 0, 0, 0, 0];
const day33 = [0, 0, 0, 0, 0, 0, 0, 0.57, 0.57, 0.57, 0.57, 0.57, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day34 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 1, 0.55, 0.55, 1, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day35 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 0.55, 0.55, 0.55, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day36 = [0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0, 0, 0, 0, 0];
const day37 = [0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0.5, 0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day38 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day39 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.25, 0.5, 0.5, 0.5, 0.25, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day40 = [0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0.57, 1, 1, 1, 1, 1, 0.57, 0, 0, 0, 0, 0];
const day41 = [0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day42 = [0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0, 0, 0, 0, 0, 0, 0];
const day43 = [0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111];
const day44 = [0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.25, 0.5, 0.5, 0.5, 0.25, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111];
const day45 = [0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111];
const day46 = [0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0.25, 0.25, 0.5, 0.5, 0.5, 0.5, 0.5, 0.25, 0, 0, 0, 0, 0];
const day47 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day48 = [-1, -1, -1, -1, -1, -1, -1, -1, -1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day49 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1, -1, -1];
const day50 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day51 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day52 = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0];
const day53 = [-1, -1, -1, -1, -1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const day54 = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const day55 = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, -1, -1, -1, -1, -1];
const day56 = [0, 0, 0, 0, 0, 0.25, 0.25, 0, 0, 0, 0.25, 0.8, 0.5, 0, 0, 0.25, 0.25, 0.25, 0.25, 0, 0, 0, 0, 0];
const day57 = [0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const day58 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0];
const day59 = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0];
// The factor of each week: a line for each week of a month, a column for each month.
const year1 = [
  [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1],
  [1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year2 = [
  [-1, -1, 1, 1, 1, 1, 1, 1, 1, 1, -1, 1],
  [1, -1, 1, -1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, -1, 1, 1, 1, 1, 1, 1, 1, -1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, -1, 1, -1],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year3 = [
  [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1],
  [1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year4 = [
  [0, 0, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 0, 1],
  [1, 0, 1, 0, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 0, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 0, 1, 0],
  [null, null, 1, null, 1, null, null, 0.5, null, null, 1, null],
];
const year5 = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year6 = [
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 0.5, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 0.5],
  [null, null, 1, null, 1, null, null, 0.5, null, null, 1, null],
];
const year7 = [
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [null, null, 1, null, 1, null, null, 0.5, null, null, 1, null],
];
const year8 = [
  [0, 1, 1, 1, 1, 1, 0.5, 0.5, 0, 1, 1, 1],
  [1, 0, 1, 0, 1, 1, 0.5, 0.5, 0, 1, 1, 1],
  [1, 1, 1, 0, 1, 0, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 0, 0.5, 0.5, 1, 1, 1, 0],
  [null, null, 1, null, 1, null, null, 0.5, null, null, 1, null],
];
const year9 = [
  [0, 0, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1],
  [1, 0, 1, 0, 1, 1, 0, 0, 1, 1, 1, 1],
  [1, 1, 1, 0, 1, 1, 0, 0, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0, 0, 1, 0, 1, 0],
  [null, null, 1, null, 1, null, null, 0, null, null, 1, null],
];
const year10 = [
  [-1, -1, 1, 1, 1, 1, -1, -1, 1, 1, 1, 1],
  [1, -1, 1, -1, 1, 1, -1, -1, 1, 1, 1, 1],
  [1, 1, 1, -1, 1, 1, -1, -1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, -1, -1, 1, -1, 1, -1],
  [null, null, 1, null, 1, null, null, -1, null, null, 1, null],
];
const year11 = [
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 0.5, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year12 = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];

/** Use 4 of Annexe III Tableau 4. */
export const USE_4: UseTimetables =
  // Sheet ENS_PRI: 4. Enseignement primaire
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    occupancy: { week: [day1, day1, day1, day1, day1, day2, day2], year: year1 },
    heatingState: { week: [day3, day1, day1, day1, day4, day5, day5], year: year2 },
    coolingState: { week: [day3, day1, day1, day1, day6, day5, day5], year: year2 },
    ventilation: { week: [day1, day1, day1, day1, day1, day2, day2], year: year3 },
    lighting: { week: [day1, day1, day1, day1, day1, day2, day2], year: year3 },
    rooms: [
      { name: 'Bureau standard', ratLocal: 0.1, noccNomPerM2: 0.067, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day7, day7, day7, day7, day7, day2, day2], year: year4 },
        qMaxProcWPerM2: 16, equipment: { week: [day8, day8, day8, day8, day8, day9, day9], year: year4 } },
      { name: 'Circulation Accueil', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day1, day1, day1, day1, day1, day2, day2], year: year4 },
        qMaxProcWPerM2: 0, equipment: { week: [day1, day1, day1, day1, day1, day2, day2], year: year4 } },
      { name: 'Salle de classe', ratLocal: 0.55, noccNomPerM2: 0.66, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day10, day10, day2, day10, day10, day2, day2], year: year4 },
        qMaxProcWPerM2: 0, equipment: { week: [day1, day1, day2, day1, day1, day2, day2], year: year4 } },
      { name: 'Salle de réunion', ratLocal: 0.05, noccNomPerM2: 0.42, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day11, day11, day2, day11, day11, day2, day2], year: year4 },
        qMaxProcWPerM2: 10, equipment: { week: [day11, day11, day2, day11, day11, day2, day2], year: year4 } },
      { name: 'Salle de repos', ratLocal: 0.15, noccNomPerM2: 0.66, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day12, day12, day2, day12, day12, day2, day2], year: year4 },
        qMaxProcWPerM2: 0, equipment: { week: [day12, day12, day2, day12, day12, day2, day2], year: year4 } },
      { name: 'Sanitaires vestiaires', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day1, day1, day1, day1, day1, day2, day2], year: year4 },
        qMaxProcWPerM2: 0, equipment: { week: [day1, day1, day1, day1, day1, day2, day2], year: year4 } },
    ]
  };

/** Use 5 of Annexe III Tableau 4. */
export const USE_5: UseTimetables =
  // Sheet ENS_SEC: 5. Enseignement secondaire
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    occupancy: { week: [day13, day13, day13, day13, day13, day14, day2], year: year3 },
    heatingState: { week: [day13, day13, day13, day13, day13, day14, day2], year: year2 },
    coolingState: { week: [day13, day13, day13, day13, day13, day14, day2], year: year2 },
    ventilation: { week: [day13, day13, day13, day13, day13, day14, day2], year: year3 },
    lighting: { week: [day13, day13, day13, day13, day13, day14, day2], year: year3 },
    rooms: [
      { name: 'Bureau standard', ratLocal: 0.1, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day15, day15, day15, day15, day15, day16, day2], year: year4 },
        qMaxProcWPerM2: 16, equipment: { week: [day17, day17, day17, day17, day17, day18, day9], year: year4 } },
      { name: 'Circulation Accueil', ratLocal: 0.2, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day13, day13, day13, day13, day13, day14, day2], year: year4 },
        qMaxProcWPerM2: 0, equipment: { week: [day13, day13, day13, day13, day13, day14, day2], year: year4 } },
      { name: 'Salle de classe', ratLocal: 0.25, noccNomPerM2: 0.67, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day19, day19, day19, day19, day19, day20, day2], year: year4 },
        qMaxProcWPerM2: 0, equipment: { week: [day13, day13, day13, day13, day13, day14, day2], year: year4 } },
      { name: 'Salle de réunion', ratLocal: 0.1, noccNomPerM2: 0.42, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day11, day11, day11, day11, day11, day21, day2], year: year4 },
        qMaxProcWPerM2: 10, equipment: { week: [day11, day11, day11, day11, day11, day21, day2], year: year4 } },
      { name: 'Centre de documentation', ratLocal: 0.05, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day22, day22, day22, day22, day22, day20, day2], year: year4 },
        qMaxProcWPerM2: 5, equipment: { week: [day17, day17, day17, day17, day17, day18, day9], year: year4 } },
      { name: 'Salle des professeurs', ratLocal: 0.05, noccNomPerM2: 0.67, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day23, day23, day23, day23, day23, day24, day2], year: year4 },
        qMaxProcWPerM2: 0, equipment: { week: [day13, day13, day13, day13, day13, day14, day2], year: year4 } },
      { name: 'Salle d\'enseignement informatique', ratLocal: 0.05, noccNomPerM2: 0.335, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day22, day22, day22, day22, day22, day20, day2], year: year4 },
        qMaxProcWPerM2: 25.795, equipment: { week: [day25, day25, day25, day25, day25, day26, day27], year: year4 } },
      { name: 'Salle de conférence Salle polyvalente', ratLocal: 0.15, noccNomPerM2: 0.33, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day11, day11, day11, day11, day11, day21, day2], year: year4 },
        qMaxProcWPerM2: 10, equipment: { week: [day28, day28, day28, day28, day28, day29, day2], year: year4 } },
      { name: 'Sanitaires collectifs', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day13, day13, day13, day13, day13, day14, day2], year: year4 },
        qMaxProcWPerM2: 0, equipment: { week: [day13, day13, day13, day13, day13, day14, day2], year: year4 } },
    ]
  };

/** Use 7 of Annexe III Tableau 4. */
export const USE_7: UseTimetables =
  // Sheet ENS_SUP: 7. Bâtiments universitaires d'enseignement et de recherche et bâtiments d’enseignements atypiques
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    occupancy: { week: [day30, day30, day30, day30, day30, day31, day2], year: year5 },
    heatingState: { week: [day30, day30, day30, day30, day30, day31, day2], year: year5 },
    coolingState: { week: [day30, day30, day30, day30, day30, day31, day2], year: year5 },
    ventilation: { week: [day30, day30, day30, day30, day30, day31, day2], year: year5 },
    lighting: { week: [day30, day30, day30, day30, day30, day31, day2], year: year5 },
    rooms: [
      { name: 'Bureau standard', ratLocal: 0.1, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day32, day32, day32, day32, day32, day33, day2], year: year6 },
        qMaxProcWPerM2: 16, equipment: { week: [day34, day34, day34, day34, day34, day35, day9], year: year6 } },
      { name: 'Circulation Accueil', ratLocal: 0.15, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day30, day30, day30, day30, day30, day31, day2], year: year7 },
        qMaxProcWPerM2: 0, equipment: { week: [day30, day30, day30, day30, day30, day31, day2], year: year7 } },
      { name: 'Salle de classe', ratLocal: 0.25, noccNomPerM2: 0.67, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day36, day36, day36, day36, day36, day37, day2], year: year8 },
        qMaxProcWPerM2: 0.5, equipment: { week: [day36, day36, day36, day36, day36, day37, day2], year: year8 } },
      { name: 'Centre de documentation', ratLocal: 0.05, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day36, day36, day36, day36, day36, day37, day2], year: year7 },
        qMaxProcWPerM2: 5, equipment: { week: [day38, day38, day38, day38, day38, day39, day9], year: year7 } },
      { name: 'Salle de conférence Amphithéâtre', ratLocal: 0.15, noccNomPerM2: 0.33, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day40, day40, day40, day40, day40, day41, day2], year: year8 },
        qMaxProcWPerM2: 10, equipment: { week: [day40, day40, day40, day40, day40, day41, day2], year: year8 } },
      { name: 'Salle d\'enseignement informatique', ratLocal: 0.05, noccNomPerM2: 0.335, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day42, day42, day42, day42, day42, day37, day2], year: year8 },
        qMaxProcWPerM2: 25.795, equipment: { week: [day43, day43, day43, day43, day43, day44, day45], year: year8 } },
      { name: 'Salle de réunion', ratLocal: 0.05, noccNomPerM2: 0.42, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day46, day46, day46, day46, day46, day20, day2], year: year6 },
        qMaxProcWPerM2: 10, equipment: { week: [day46, day46, day46, day46, day46, day20, day2], year: year6 } },
      { name: 'Sanitaires collectifs', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day30, day30, day30, day30, day30, day31, day2], year: year7 },
        qMaxProcWPerM2: 0, equipment: { week: [day30, day30, day30, day30, day30, day31, day2], year: year7 } },
      { name: 'Local service', ratLocal: 0.15, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day36, day36, day36, day36, day36, day37, day2], year: year8 },
        qMaxProcWPerM2: 0, equipment: { week: [day36, day36, day36, day36, day36, day37, day2], year: year8 } },
    ]
  };

/** Use 26 of Annexe III Tableau 4. */
export const USE_26: UseTimetables =
  // Sheet RES_SCO_1RJ_5J7: 26. Restaurants scolaires - 1 repas par jour, 5 jours sur 7
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    occupancy: { week: [day47, day47, day47, day47, day47, day2, day2], year: year9 },
    heatingState: { week: [day48, day47, day47, day47, day49, day5, day5], year: year10 },
    coolingState: { week: [day48, day47, day47, day47, day49, day5, day5], year: year10 },
    ventilation: { week: [day47, day47, day47, day47, day47, day2, day2], year: year9 },
    lighting: { week: [day47, day47, day47, day47, day47, day2, day2], year: year9 },
    rooms: [
      { name: 'Salle restaurant', ratLocal: 0.7, noccNomPerM2: 0.77, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day50, day50, day50, day50, day50, day2, day2], year: year11 },
        qMaxProcWPerM2: 0, equipment: { week: [day51, day51, day51, day51, day51, day2, day2], year: year11 } },
      { name: 'Cuisine', ratLocal: 0.2, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day47, day47, day47, day47, day47, day2, day2], year: year11 },
        qMaxProcWPerM2: 0, equipment: { week: [day47, day47, day47, day47, day47, day2, day2], year: year11 } },
      { name: 'Local service', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day47, day47, day47, day47, day47, day2, day2], year: year12 },
        qMaxProcWPerM2: 0, equipment: { week: [day47, day47, day47, day47, day47, day2, day2], year: year12 } },
    ]
  };

/** Use 27 of Annexe III Tableau 4. */
export const USE_27: UseTimetables =
  // Sheet RES_SCO_3RJ_5J7: 27. Restaurants scolaires - 3 repas par jour, 5 jours sur 7
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    occupancy: { week: [day52, day52, day52, day52, day52, day2, day2], year: year9 },
    heatingState: { week: [day53, day54, day54, day54, day55, day5, day5], year: year10 },
    coolingState: { week: [day53, day54, day54, day54, day55, day5, day5], year: year10 },
    ventilation: { week: [day54, day54, day54, day54, day54, day2, day2], year: year9 },
    lighting: { week: [day54, day54, day54, day54, day54, day2, day2], year: year9 },
    rooms: [
      { name: 'Salle restaurant', ratLocal: 0.7, noccNomPerM2: 0.77, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day56, day56, day56, day56, day56, day2, day2], year: year9 },
        qMaxProcWPerM2: 0, equipment: { week: [day57, day57, day57, day57, day57, day2, day2], year: year9 } },
      { name: 'Cuisine', ratLocal: 0.2, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day58, day58, day58, day58, day58, day2, day2], year: year9 },
        qMaxProcWPerM2: 0, equipment: { week: [day58, day58, day58, day58, day58, day2, day2], year: year9 } },
      { name: 'Local service', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day59, day59, day59, day59, day59, day2, day2], year: year9 },
        qMaxProcWPerM2: 0, equipment: { week: [day59, day59, day59, day59, day59, day2, day2], year: year9 } },
    ]
  };
