/**
 * The conventional timetables of teaching (uses 4, 5 and 7), of restaurants (13 to 16), of shops (17), of libraries (6), of crèches (12), of changing rooms (18), of school canteens (26 and 27) and of sports halls (25 and 28) of Annexe III Tableau 4 (p. 57). Written by
 * tools/timetables.py. Do not edit.
 * @source ✅ Official scenarios workbook of 29 April 2026 (docs/sources.md), one sheet for each use,
 * with the decimals that it stores. No study has checked uses 4, 5, 6, 12 to 18 and 25 to 28 (AMB-471, AMB-483, AMB-500, AMB-662, AMB-664, AMB-666).
 */
import { celsius } from '../../utils/units.js';
import type { UseTimetables } from './use-timetables.js';

// The 24 hours of a day. The first is the one from 0 to 1 h, legal time.
const day1 = [0, 0, 0, 0, 0, 0, 0, 0, 0.3, 0, 0, 0, 0.05, 0, 0, 0, 0.3, 0, 0, 0, 0, 0, 0, 0];
const day2 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day3 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const day4 = [-1, -1, -1, -1, -1, -1, -1, -1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const day5 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1, -1];
const day6 = [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1];
const day7 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1];
const day8 = [0, 0, 0, 0, 0, 0, 0, 0, 0.013888888888888888, 0.031746031746031744, 0.031746031746031744, 0.031746031746031744, 0.031746031746031744, 0.031746031746031744, 0.031746031746031744, 0.0317460317460317, 0.013888888888888888, 0, 0, 0, 0, 0, 0, 0];
const day9 = [0, 0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0.57, 1, 1, 0.57, 0, 0, 0, 0, 0, 0, 0];
const day10 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 1, 1, 1, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day11 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day12 = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1, 1, 1, 1, 1, 1, 0.5, 0, 0, 0, 0, 0, 0, 0];
const day13 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0.25, 0.25, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0];
const day14 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0];
const day15 = [0, 0, 0, 0, 0, 0, 0, 0, 0.3, 0.05, 0.05, 0.05, 0.05, 0.3, 0.1, 0.05, 0.05, 0.3, 0, 0, 0, 0, 0, 0];
const day16 = [0, 0, 0, 0, 0, 0, 0, 0, 0.3, 0, 0.05, 0.05, 0.05, 0.3, 0.1, 0.05, 0.05, 0.3, 0, 0, 0, 0, 0, 0];
const day17 = [0, 0, 0, 0, 0, 0, 0, 0, 0.3, 0, 0.05, 0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day18 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0];
const day19 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day20 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.08333333333333333, 0.08333333333333333, 0, 0, 0, 0, 0, 0];
const day21 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.08333333333333333, 0.08333333333333333, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day22 = [0, 0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0.57, 1, 1, 1, 0.57, 0, 0, 0, 0, 0, 0];
const day23 = [0, 0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day24 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 1, 1, 1, 1, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day25 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day26 = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0, 0, 0, 0, 0, 0];
const day27 = [0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day28 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day29 = [0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 1, 1, 1, 1, 1, 0.5, 0.5, 0.25, 0, 0, 0, 0, 0, 0];
const day30 = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0, 0];
const day31 = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day32 = [0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.25, 0.5, 1, 1, 1, 1, 1, 0.5, 0.5, 0.25, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111];
const day33 = [0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.25, 0.5, 0.5, 0.25, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111];
const day34 = [0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111, 0.1111];
const day35 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0];
const day36 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day37 = [0, 0, 0, 0, 0, 0, 0, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0, 0, 0, 0, 0];
const day38 = [0, 0, 0, 0, 0, 0, 0, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0.5076923076923077, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day39 = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const day40 = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day41 = [0, 0, 0, 0, 0, 0, 0, 0.0138, 0.0138, 0.0138, 0.0138, 0.0138, 0.0138, 0.0138, 0.0138, 0.0138, 0.0138, 0.0138, 0.0305, 0, 0, 0, 0, 0];
const day42 = [0, 0, 0, 0, 0, 0, 0, 0.0138, 0.0138, 0.0138, 0.0138, 0.0305, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day43 = [0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0.57, 1, 1, 1, 0.57, 0, 0, 0, 0, 0, 0, 0];
const day44 = [0, 0, 0, 0, 0, 0, 0, 0.57, 0.57, 0.57, 0.57, 0.57, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day45 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 1, 0.55, 0.55, 1, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day46 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 0.55, 0.55, 0.55, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day47 = [0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0, 0, 0, 0, 0];
const day48 = [0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0.5, 0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day49 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day50 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.25, 0.5, 0.5, 0.5, 0.25, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day51 = [0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0.57, 1, 1, 1, 1, 1, 0.57, 0, 0, 0, 0, 0];
const day52 = [0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day53 = [0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0, 0, 0, 0, 0, 0, 0];
const day54 = [0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111];
const day55 = [0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.25, 0.5, 0.5, 0.5, 0.25, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111];
const day56 = [0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111];
const day57 = [0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0.25, 0.25, 0.5, 0.5, 0.5, 0.5, 0.5, 0.25, 0, 0, 0, 0, 0];
const day58 = [0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.05, 0.05, 0.4, 0.4, 0.4, 0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day59 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day60 = [-1, -1, -1, -1, -1, -1, -1, -1, -1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day61 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1, -1, -1];
const day62 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.08, 0, 0, 0, 0.12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day63 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day64 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day65 = [0, 0, 0, 0, 0, 0, 0.05, 0.3, 0.05, 0.05, 0.05, 0.4, 0.4, 0.4, 0.05, 0.05, 0.05, 0.1, 0.4, 0.3, 0.1, 0.05, 0, 0];
const day66 = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0];
const day67 = [-1, -1, -1, -1, -1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const day68 = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const day69 = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, -1, -1, -1, -1, -1];
const day70 = [0, 0, 0, 0, 0, 0, 0, 0, 0.04, 0, 0, 0, 0.06, 0, 0, 0, 0, 0, 0, 0, 0, 0.1, 0, 0];
const day71 = [0, 0, 0, 0, 0, 0.25, 0.25, 0, 0, 0, 0.25, 0.8, 0.5, 0, 0, 0.25, 0.25, 0.25, 0.25, 0, 0, 0, 0, 0];
const day72 = [0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const day73 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0];
const day74 = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0];
const day75 = [0, 0, 0, 0, 0, 0, 0, 0, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0, 0, 0];
const day76 = [0, 0, 0, 0, 0, 0, 0, 0, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0.36363636363636365, 0, 0, 0, 0, 0, 0];
const day77 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0];
const day78 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.028, 0, 0.028, 0, 0, 0.028, 0, 0, 0.028, 0, 0, 0.035, 0, 0, 0];
const day79 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.028, 0, 0.028, 0, 0, 0.028, 0, 0, 0.035, 0, 0, 0, 0, 0, 0];
const day80 = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 0.5, 1, 0.5, 0.5, 1, 0.5, 0.5, 1, 0.5, 0.5, 1, 0, 0, 0];
const day81 = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 0.5, 1, 0.5, 0.5, 1, 0.5, 0.5, 1, 0, 0, 0, 0, 0, 0];
const day82 = [0, 0, 0, 0, 0, 0.05, 0.05, 0.4, 0.4, 0.1, 0.1, 0.1, 0.4, 0.4, 0.1, 0.1, 0.1, 0.1, 0.4, 0.4, 0.2, 0.1, 0.05, 0.05];
const day83 = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const day84 = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const day85 = [0, 0, 0, 0, 0, 0, 0, 0, 0.02857142857142857, 0, 0, 0, 0.04285714285714285, 0, 0, 0, 0, 0, 0, 0, 0, 0.07142857142857142, 0, 0];
const day86 = [0, 0, 0, 0, 0, 0.25, 0.25, 0.8, 0.8, 0.25, 0.25, 0.8, 0.8, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.8, 0.8, 0.25, 0.25, 0.25];
const day87 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const day88 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day89 = [-1, -1, -1, -1, -1, -1, -1, -1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day90 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1];
const day91 = [0, 0, 0, 0, 0, 0, 0, 0, 0.08, 0, 0, 0, 0.12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day92 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day93 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day94 = [0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.05, 0.05, 0.4, 0.4, 0.4, 0.05, 0.05, 0.05, 0.1, 0.4, 0.3, 0.1, 0.05, 0, 0];
const day95 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 0];
const day96 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0];
const day97 = [0, 0, 0, 0, 0, 0, 0, 0, 0.05714285714285714, 0, 0, 0, 0.0857142857142857, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day98 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0.8, 0.25, 0, 0, 0, 0, 0.25, 0.8, 0.8, 0.25, 0, 0];
const day99 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0];
const day100 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0];
const day101 = [0, 0, 0, 0, 0, 0, 0, 0, 0.06666666666666667, 0, 0, 0, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day102 = [0, 0, 0, 0, 0, 0, 0, 0, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.012401352874859077, 0, 0, 0];
const day103 = [0, 0, 0, 0, 0, 0, 0, 0, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.011273957158962795, 0.012401352874859077, 0, 0, 0, 0, 0, 0];
const day104 = [0, 0, 0, 0, 0, 0, 0, 0.15, 0.15, 0.2, 0.25, 0.3, 0.35, 0.35, 0.4, 0.45, 0.45, 0.4, 0.2, 0.1, 0.05, 0, 0, 0];
const day105 = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0];
const day106 = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0];
const day107 = [0, 0, 0, 0, 0, 0, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0];
const day108 = [0, 0, 0, 0, 0, 0, 0.16666666666666666, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day109 = [0, 0, 0, 0, 0, 0, 0, 0.12, 0.25, 0.35, 0.27, 0.53, 0.41, 0.43, 0.57, 0.56, 0.59, 0.47, 0.22, 0.01, 0.03, 0, 0, 0];
const day110 = [0, 0, 0, 0, 0, 0, 0, 0.14, 0.26, 0.36, 0.27, 0.54, 0.42, 0.43, 0.56, 0.56, 0.58, 0.5, 0.26, 0.04, 0.03, 0, 0, 0];
const day111 = [0, 0, 0, 0, 0, 0, 0, 0.13, 0.25, 0.37, 0.28, 0.54, 0.45, 0.53, 0.7, 0.69, 0.69, 0.53, 0.28, 0.05, 0.04, 0, 0, 0];
const day112 = [0, 0, 0, 0, 0, 0, 0, 0.15, 0.29, 0.4, 0.3, 0.56, 0.45, 0.49, 0.61, 0.59, 0.6, 0.49, 0.27, 0.05, 0.04, 0, 0, 0];
const day113 = [0, 0, 0, 0, 0, 0, 0, 0.13, 0.27, 0.39, 0.31, 0.53, 0.47, 0.53, 0.68, 0.7, 0.71, 0.56, 0.33, 0.09, 0.06, 0, 0, 0];
const day114 = [0, 0, 0, 0, 0, 0, 0, 0.07, 0.26, 0.54, 0.48, 0.47, 0.52, 0.78, 1, 1, 1, 0.71, 0.36, 0.07, 0.06, 0, 0, 0];
const day115 = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0, 0, 0];
const day116 = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0];
const day117 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0];
const day118 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.45, 0.45, 0.45, 0, 0, 0.45, 0.45, 0.45, 0.45, 0.45, 0, 0, 0, 0, 0];
const day119 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.45, 0.45, 0.45, 0, 0, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0];
const day120 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.45, 0.45, 0.45, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day121 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const day122 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0];
const day123 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.020833333333333332, 0.020833333333333332, 0.020833333333333332, 0, 0, 0.020833333333333332, 0.020833333333333332, 0.020833333333333332, 0.020833333333333332, 0.041666666666666664, 0, 0, 0, 0, 0];
const day124 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.020833333333333332, 0.020833333333333332, 0.020833333333333332, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day125 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.57, 1, 0.57, 0, 0, 0.57, 1, 1, 0.57, 0, 0, 0, 0, 0, 0];
const day126 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.57, 0.57, 0.57, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day127 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 0.55, 0.55, 1, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day128 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 0.55, 0.55, 0.11, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day129 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0];
const day130 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day131 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1, 0, 0, 1, 1, 1, 1, 0.5, 0, 0, 0, 0, 0];
const day132 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day133 = [0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.5, 1, 1, 0.111, 0.111, 1, 1, 1, 1, 0.5, 0.111, 0.111, 0.111, 0.111, 0.111];
const day134 = [0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.5, 1, 1, 0, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111, 0.111];
const day135 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0];
const day136 = [0, 0, 0, 0, 0, 0, 0, 0.3, 0, 0, 0, 0.05, 0.05, 0, 0, 0, 0.05, 0.2, 0.05, 0, 0, 0, 0, 0];
const day137 = [-1, -1, -1, -1, -1, -1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0];
const day138 = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0];
const day139 = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1];
const day140 = [0, 0, 0, 0, 0, 0, 0.005, 0.008333333333333333, 0.018666666666666665, 0.018666666666666665, 0.018666666666666665, 0.018666666666666665, 0.018666666666666665, 0.018666666666666665, 0.018666666666666665, 0.018666666666666665, 0.018666666666666665, 0.018666666666666665, 0, 0, 0, 0, 0, 0];
const day141 = [0, 0, 0, 0, 0, 0, 0, 0.57, 1, 1, 1, 0.57, 0.57, 1, 1, 1, 1, 0.57, 0, 0, 0, 0, 0, 0];
const day142 = [0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.55, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.55, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111, 0.11111];
const day143 = [0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.5, 0.25, 0.25, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0, 0];
const day144 = [0, 0, 0, 0, 0, 0, 0.25, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0.5, 0, 0, 0, 0, 0, 0];
const day145 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const day146 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0];
const day147 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
// The factor of each week: a line for each week of a month, a column for each month.
const year1 = [
  [0, 0, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 0, 1],
  [1, 0, 1, 0, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 0, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 0, 1, 0],
  [null, null, 1, null, 1, null, null, 0.5, null, null, 1, null],
];
const year2 = [
  [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1],
  [1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year3 = [
  [-1, -1, 1, 1, 1, 1, 1, 1, 1, 1, -1, 1],
  [1, -1, 1, -1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, -1, 1, 1, 1, 1, 1, 1, 1, -1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, -1, 1, -1],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year4 = [
  [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1],
  [1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year5 = [
  [0, 0, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 0, 1, 0, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 0, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 0, 1, 0],
  [null, null, 1, null, 1, null, null, 0.5, null, null, 1, null],
];
const year6 = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year7 = [
  [1.2, 1.2, 1.2, 1, 1, 1, 0.5, 0.5, 1, 1, 1.2, 1.2],
  [1.2, 1.2, 1.2, 1, 1, 1, 0.5, 0.5, 1, 1, 1.2, 1.2],
  [1.2, 1.2, 1.2, 1, 1, 1, 0.5, 0.5, 1, 1, 1.2, 1.2],
  [1.2, 1.2, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1.2, 1.2],
  [null, null, 1, null, 1, null, null, 1, null, null, 1.2, null],
];
const year8 = [
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 0.5, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 0.5],
  [null, null, 1, null, 1, null, null, 0.5, null, null, 1, null],
];
const year9 = [
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [null, null, 1, null, 1, null, null, 0.5, null, null, 1, null],
];
const year10 = [
  [0, 1, 1, 1, 1, 1, 0.5, 0.5, 0, 1, 1, 1],
  [1, 0, 1, 0, 1, 1, 0.5, 0.5, 0, 1, 1, 1],
  [1, 1, 1, 0, 1, 0, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 0, 0.5, 0.5, 1, 1, 1, 0],
  [null, null, 1, null, 1, null, null, 0.5, null, null, 1, null],
];
const year11 = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year12 = [
  [0, 0, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1],
  [1, 0, 1, 0, 1, 1, 0, 0, 1, 1, 1, 1],
  [1, 1, 1, 0, 1, 1, 0, 0, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0, 0, 1, 0, 1, 0],
  [null, null, 1, null, 1, null, null, 0, null, null, 1, null],
];
const year13 = [
  [-1, -1, 1, 1, 1, 1, -1, -1, 1, 1, 1, 1],
  [1, -1, 1, -1, 1, 1, -1, -1, 1, 1, 1, 1],
  [1, 1, 1, -1, 1, 1, -1, -1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, -1, -1, 1, -1, 1, -1],
  [null, null, 1, null, 1, null, null, -1, null, null, 1, null],
];
const year14 = [
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 0.5, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year15 = [
  [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year16 = [
  [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year17 = [
  [-1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year18 = [
  [0, 1.2, 1.1, 1, 1, 1, 1, 1, 1, 1, 1.1, 1.2],
  [1.2, 1.2, 1.1, 1, 1, 1, 1, 1, 1, 1, 1.1, 1.2],
  [1.2, 1.1, 1.1, 1, 1, 1, 1, 0.5, 1, 1.1, 1.1, 1.2],
  [1.2, 1.1, 1.1, 1, 1, 1, 1, 0.5, 1, 1.1, 1.1, 0],
  [null, null, 1.1, null, 1, null, null, 1, null, null, 1.1, null],
];
const year19 = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year20 = [
  [1.1, 1.1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1.1, 1.1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.1],
  [1.1, 1.1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.1],
  [1.1, 1.1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  [null, null, 1, null, 1, null, null, 1, null, null, 1, null],
];
const year21 = [
  [0.5, 0.5, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 0.5, 1, 0.5, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 0.5, 1, 1, 0.5, 0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 0.5, 0.5, 1, 0.5, 1, 0.5],
  [null, null, 1, null, 1, null, null, 0.5, null, null, 1, null],
];

/** Use 4 of Annexe III Tableau 4. */
export const USE_4: UseTimetables =
  // Sheet ENS_PRI: 4. Enseignement primaire
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day1, day1, day1, day1, day1, day2, day2], year: year1 },
    occupancy: { week: [day3, day3, day3, day3, day3, day2, day2], year: year2 },
    heatingState: { week: [day4, day3, day3, day3, day5, day6, day6], year: year3 },
    coolingState: { week: [day4, day3, day3, day3, day7, day6, day6], year: year3 },
    ventilation: { week: [day3, day3, day3, day3, day3, day2, day2], year: year4 },
    lighting: { week: [day3, day3, day3, day3, day3, day2, day2], year: year4 },
    hotWaterLitresPerM2AndWeek: 0.2,
    hotWater: { week: [day8, day8, day2, day8, day8, day2, day2], year: year1 },
    rooms: [
      { name: 'Bureau standard', ratLocal: 0.1, noccNomPerM2: 0.067, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day9, day9, day9, day9, day9, day2, day2], year: year1 },
        qMaxProcWPerM2: 16, equipment: { week: [day10, day10, day10, day10, day10, day11, day11], year: year1 } },
      { name: 'Circulation Accueil', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day3, day3, day3, day3, day3, day2, day2], year: year1 },
        qMaxProcWPerM2: 0, equipment: { week: [day3, day3, day3, day3, day3, day2, day2], year: year1 } },
      { name: 'Salle de classe', ratLocal: 0.55, noccNomPerM2: 0.66, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day12, day12, day2, day12, day12, day2, day2], year: year1 },
        qMaxProcWPerM2: 0, equipment: { week: [day3, day3, day2, day3, day3, day2, day2], year: year1 } },
      { name: 'Salle de réunion', ratLocal: 0.05, noccNomPerM2: 0.42, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day13, day13, day2, day13, day13, day2, day2], year: year1 },
        qMaxProcWPerM2: 10, equipment: { week: [day13, day13, day2, day13, day13, day2, day2], year: year1 } },
      { name: 'Salle de repos', ratLocal: 0.15, noccNomPerM2: 0.66, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day14, day14, day2, day14, day14, day2, day2], year: year1 },
        qMaxProcWPerM2: 0, equipment: { week: [day14, day14, day2, day14, day14, day2, day2], year: year1 } },
      { name: 'Sanitaires vestiaires', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day3, day3, day3, day3, day3, day2, day2], year: year1 },
        qMaxProcWPerM2: 0, equipment: { week: [day3, day3, day3, day3, day3, day2, day2], year: year1 } },
    ]
  };

/** Use 5 of Annexe III Tableau 4. */
export const USE_5: UseTimetables =
  // Sheet ENS_SEC: 5. Enseignement secondaire
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day15, day16, day16, day16, day16, day17, day2], year: year5 },
    occupancy: { week: [day18, day18, day18, day18, day18, day19, day2], year: year4 },
    heatingState: { week: [day18, day18, day18, day18, day18, day19, day2], year: year3 },
    coolingState: { week: [day18, day18, day18, day18, day18, day19, day2], year: year3 },
    ventilation: { week: [day18, day18, day18, day18, day18, day19, day2], year: year4 },
    lighting: { week: [day18, day18, day18, day18, day18, day19, day2], year: year4 },
    hotWaterLitresPerM2AndWeek: 0.2,
    hotWater: { week: [day20, day20, day20, day20, day20, day21, day2], year: year1 },
    rooms: [
      { name: 'Bureau standard', ratLocal: 0.1, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day22, day22, day22, day22, day22, day23, day2], year: year1 },
        qMaxProcWPerM2: 16, equipment: { week: [day24, day24, day24, day24, day24, day25, day11], year: year1 } },
      { name: 'Circulation Accueil', ratLocal: 0.2, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day18, day18, day18, day18, day18, day19, day2], year: year1 },
        qMaxProcWPerM2: 0, equipment: { week: [day18, day18, day18, day18, day18, day19, day2], year: year1 } },
      { name: 'Salle de classe', ratLocal: 0.25, noccNomPerM2: 0.67, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day26, day26, day26, day26, day26, day27, day2], year: year1 },
        qMaxProcWPerM2: 0, equipment: { week: [day18, day18, day18, day18, day18, day19, day2], year: year1 } },
      { name: 'Salle de réunion', ratLocal: 0.1, noccNomPerM2: 0.42, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day13, day13, day13, day13, day13, day28, day2], year: year1 },
        qMaxProcWPerM2: 10, equipment: { week: [day13, day13, day13, day13, day13, day28, day2], year: year1 } },
      { name: 'Centre de documentation', ratLocal: 0.05, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day29, day29, day29, day29, day29, day27, day2], year: year1 },
        qMaxProcWPerM2: 5, equipment: { week: [day24, day24, day24, day24, day24, day25, day11], year: year1 } },
      { name: 'Salle des professeurs', ratLocal: 0.05, noccNomPerM2: 0.67, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day30, day30, day30, day30, day30, day31, day2], year: year1 },
        qMaxProcWPerM2: 0, equipment: { week: [day18, day18, day18, day18, day18, day19, day2], year: year1 } },
      { name: 'Salle d\'enseignement informatique', ratLocal: 0.05, noccNomPerM2: 0.335, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day29, day29, day29, day29, day29, day27, day2], year: year1 },
        qMaxProcWPerM2: 25.795, equipment: { week: [day32, day32, day32, day32, day32, day33, day34], year: year1 } },
      { name: 'Salle de conférence Salle polyvalente', ratLocal: 0.15, noccNomPerM2: 0.33, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day13, day13, day13, day13, day13, day28, day2], year: year1 },
        qMaxProcWPerM2: 10, equipment: { week: [day35, day35, day35, day35, day35, day36, day2], year: year1 } },
      { name: 'Sanitaires collectifs', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day18, day18, day18, day18, day18, day19, day2], year: year1 },
        qMaxProcWPerM2: 0, equipment: { week: [day18, day18, day18, day18, day18, day19, day2], year: year1 } },
    ]
  };

/** Use 7 of Annexe III Tableau 4. */
export const USE_7: UseTimetables =
  // Sheet ENS_SUP: 7. Bâtiments universitaires d'enseignement et de recherche et bâtiments d’enseignements atypiques
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day37, day37, day37, day37, day37, day38, day2], year: year6 },
    occupancy: { week: [day39, day39, day39, day39, day39, day40, day2], year: year6 },
    heatingState: { week: [day39, day39, day39, day39, day39, day40, day2], year: year6 },
    coolingState: { week: [day39, day39, day39, day39, day39, day40, day2], year: year6 },
    ventilation: { week: [day39, day39, day39, day39, day39, day40, day2], year: year6 },
    lighting: { week: [day39, day39, day39, day39, day39, day40, day2], year: year6 },
    hotWaterLitresPerM2AndWeek: 0.2,
    hotWater: { week: [day41, day41, day41, day41, day41, day42, day2], year: year7 },
    rooms: [
      { name: 'Bureau standard', ratLocal: 0.1, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day43, day43, day43, day43, day43, day44, day2], year: year8 },
        qMaxProcWPerM2: 16, equipment: { week: [day45, day45, day45, day45, day45, day46, day11], year: year8 } },
      { name: 'Circulation Accueil', ratLocal: 0.15, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day39, day39, day39, day39, day39, day40, day2], year: year9 },
        qMaxProcWPerM2: 0, equipment: { week: [day39, day39, day39, day39, day39, day40, day2], year: year9 } },
      { name: 'Salle de classe', ratLocal: 0.25, noccNomPerM2: 0.67, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day47, day47, day47, day47, day47, day48, day2], year: year10 },
        qMaxProcWPerM2: 0.5, equipment: { week: [day47, day47, day47, day47, day47, day48, day2], year: year10 } },
      { name: 'Centre de documentation', ratLocal: 0.05, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day47, day47, day47, day47, day47, day48, day2], year: year9 },
        qMaxProcWPerM2: 5, equipment: { week: [day49, day49, day49, day49, day49, day50, day11], year: year9 } },
      { name: 'Salle de conférence Amphithéâtre', ratLocal: 0.15, noccNomPerM2: 0.33, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day51, day51, day51, day51, day51, day52, day2], year: year10 },
        qMaxProcWPerM2: 10, equipment: { week: [day51, day51, day51, day51, day51, day52, day2], year: year10 } },
      { name: 'Salle d\'enseignement informatique', ratLocal: 0.05, noccNomPerM2: 0.335, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day53, day53, day53, day53, day53, day48, day2], year: year10 },
        qMaxProcWPerM2: 25.795, equipment: { week: [day54, day54, day54, day54, day54, day55, day56], year: year10 } },
      { name: 'Salle de réunion', ratLocal: 0.05, noccNomPerM2: 0.42, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day57, day57, day57, day57, day57, day27, day2], year: year8 },
        qMaxProcWPerM2: 10, equipment: { week: [day57, day57, day57, day57, day57, day27, day2], year: year8 } },
      { name: 'Sanitaires collectifs', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day39, day39, day39, day39, day39, day40, day2], year: year9 },
        qMaxProcWPerM2: 0, equipment: { week: [day39, day39, day39, day39, day39, day40, day2], year: year9 } },
      { name: 'Local service', ratLocal: 0.15, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day47, day47, day47, day47, day47, day48, day2], year: year10 },
        qMaxProcWPerM2: 0, equipment: { week: [day47, day47, day47, day47, day47, day48, day2], year: year10 } },
    ]
  };

/** Use 26 of Annexe III Tableau 4. */
export const USE_26: UseTimetables =
  // Sheet RES_SCO_1RJ_5J7: 26. Restaurants scolaires - 1 repas par jour, 5 jours sur 7
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day58, day58, day58, day58, day58, day2, day2], year: year11 },
    occupancy: { week: [day59, day59, day59, day59, day59, day2, day2], year: year12 },
    heatingState: { week: [day60, day59, day59, day59, day61, day6, day6], year: year13 },
    coolingState: { week: [day60, day59, day59, day59, day61, day6, day6], year: year13 },
    ventilation: { week: [day59, day59, day59, day59, day59, day2, day2], year: year12 },
    lighting: { week: [day59, day59, day59, day59, day59, day2, day2], year: year12 },
    hotWaterLitresPerM2AndWeek: 4.5,
    hotWater: { week: [day62, day62, day62, day62, day62, day2, day2], year: year12 },
    rooms: [
      { name: 'Salle restaurant', ratLocal: 0.7, noccNomPerM2: 0.77, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day63, day63, day63, day63, day63, day2, day2], year: year14 },
        qMaxProcWPerM2: 0, equipment: { week: [day64, day64, day64, day64, day64, day2, day2], year: year14 } },
      { name: 'Cuisine', ratLocal: 0.2, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day59, day59, day59, day59, day59, day2, day2], year: year14 },
        qMaxProcWPerM2: 0, equipment: { week: [day59, day59, day59, day59, day59, day2, day2], year: year14 } },
      { name: 'Local service', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day59, day59, day59, day59, day59, day2, day2], year: year11 },
        qMaxProcWPerM2: 0, equipment: { week: [day59, day59, day59, day59, day59, day2, day2], year: year11 } },
    ]
  };

/** Use 27 of Annexe III Tableau 4. */
export const USE_27: UseTimetables =
  // Sheet RES_SCO_3RJ_5J7: 27. Restaurants scolaires - 3 repas par jour, 5 jours sur 7
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day65, day65, day65, day65, day65, day2, day2], year: year6 },
    occupancy: { week: [day66, day66, day66, day66, day66, day2, day2], year: year12 },
    heatingState: { week: [day67, day68, day68, day68, day69, day6, day6], year: year13 },
    coolingState: { week: [day67, day68, day68, day68, day69, day6, day6], year: year13 },
    ventilation: { week: [day68, day68, day68, day68, day68, day2, day2], year: year12 },
    lighting: { week: [day68, day68, day68, day68, day68, day2, day2], year: year12 },
    hotWaterLitresPerM2AndWeek: 9.8,
    hotWater: { week: [day70, day70, day70, day70, day70, day2, day2], year: year12 },
    rooms: [
      { name: 'Salle restaurant', ratLocal: 0.7, noccNomPerM2: 0.77, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day71, day71, day71, day71, day71, day2, day2], year: year12 },
        qMaxProcWPerM2: 0, equipment: { week: [day72, day72, day72, day72, day72, day2, day2], year: year12 } },
      { name: 'Cuisine', ratLocal: 0.2, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day73, day73, day73, day73, day73, day2, day2], year: year12 },
        qMaxProcWPerM2: 0, equipment: { week: [day73, day73, day73, day73, day73, day2, day2], year: year12 } },
      { name: 'Local service', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day74, day74, day74, day74, day74, day2, day2], year: year12 },
        qMaxProcWPerM2: 0, equipment: { week: [day74, day74, day74, day74, day74, day2, day2], year: year12 } },
    ]
  };

/** Use 25 of Annexe III Tableau 4. */
export const USE_25: UseTimetables =
  // Sheet GYM_MUN: 25. Etablissements sportifs municipaux ou scolaires
  {
    heating: { normal: celsius(15), reducedShort: celsius(7), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day75, day75, day75, day75, day75, day75, day76], year: year15 },
    occupancy: { week: [day77, day77, day77, day77, day77, day77, day18], year: year16 },
    heatingState: { week: [day77, day77, day77, day77, day77, day77, day18], year: year17 },
    coolingState: { week: [day77, day77, day77, day77, day77, day77, day18], year: year17 },
    ventilation: { week: [day77, day77, day77, day77, day77, day77, day18], year: year16 },
    lighting: { week: [day77, day77, day77, day77, day77, day77, day18], year: year16 },
    hotWaterLitresPerM2AndWeek: 13.2,
    hotWater: { week: [day78, day78, day78, day78, day78, day78, day79], year: year18 },
    rooms: [
      { name: 'Circulation Accueil', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 } },
      { name: 'Salle de sport', ratLocal: 0.65, noccNomPerM2: 0.1, qMaxOccW: 300, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 } },
      { name: 'Local service', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 } },
      { name: 'Sanitaires vestiaires', ratLocal: 0.15, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 } },
      { name: 'Douches collectives', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day80, day80, day80, day80, day80, day80, day81], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day80, day80, day80, day80, day80, day80, day81], year: year15 } },
    ]
  };

/** Use 13 of Annexe III Tableau 4. */
export const USE_13: UseTimetables =
  // Sheet RES_CON: 13. Restaurants - en continu, 18 heures par jour, 7 jours sur 7
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day82, day82, day82, day82, day82, day82, day82], year: year6 },
    occupancy: { week: [day83, day83, day83, day83, day83, day83, day83], year: year6 },
    heatingState: { week: [day84, day84, day84, day84, day84, day84, day84], year: year6 },
    coolingState: { week: [day84, day84, day84, day84, day84, day84, day84], year: year6 },
    ventilation: { week: [day84, day84, day84, day84, day84, day84, day84], year: year6 },
    lighting: { week: [day84, day84, day84, day84, day84, day84, day84], year: year6 },
    hotWaterLitresPerM2AndWeek: 19.5,
    hotWater: { week: [day85, day85, day85, day85, day85, day85, day85], year: year6 },
    rooms: [
      { name: 'Salle restaurant', ratLocal: 0.7, noccNomPerM2: 0.59, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day86, day86, day86, day86, day86, day86, day86], year: year6 },
        qMaxProcWPerM2: 0, equipment: { week: [day84, day84, day84, day84, day84, day84, day84], year: year6 } },
      { name: 'Cuisine', ratLocal: 0.2, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day87, day87, day87, day87, day87, day87, day87], year: year6 },
        qMaxProcWPerM2: 0, equipment: { week: [day87, day87, day87, day87, day87, day87, day87], year: year6 } },
      { name: 'Local service', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day88, day88, day88, day88, day88, day2, day2], year: year11 },
        qMaxProcWPerM2: 0, equipment: { week: [day88, day88, day88, day88, day88, day88, day88], year: year11 } },
    ]
  };

/** Use 14 of Annexe III Tableau 4. */
export const USE_14: UseTimetables =
  // Sheet RES_1RJ-5J7: 14. Restaurants - 1 repas par jour, 5 jours sur 7
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day58, day58, day58, day58, day58, day2, day2], year: year11 },
    occupancy: { week: [day59, day59, day59, day59, day59, day2, day2], year: year11 },
    heatingState: { week: [day89, day88, day88, day88, day90, day6, day6], year: year19 },
    coolingState: { week: [day89, day88, day88, day88, day90, day6, day6], year: year19 },
    ventilation: { week: [day88, day88, day88, day88, day88, day2, day2], year: year11 },
    lighting: { week: [day88, day88, day88, day88, day88, day2, day2], year: year11 },
    hotWaterLitresPerM2AndWeek: 2.2,
    hotWater: { week: [day91, day91, day91, day91, day91, day2, day2], year: year11 },
    rooms: [
      { name: 'Salle restaurant', ratLocal: 0.7, noccNomPerM2: 0.77, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day92, day92, day92, day92, day92, day2, day2], year: year14 },
        qMaxProcWPerM2: 0, equipment: { week: [day93, day93, day93, day93, day93, day2, day2], year: year14 } },
      { name: 'Cuisine', ratLocal: 0.2, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day88, day88, day88, day88, day88, day2, day2], year: year14 },
        qMaxProcWPerM2: 0, equipment: { week: [day88, day88, day88, day88, day88, day2, day2], year: year14 } },
      { name: 'Local service', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day88, day88, day88, day88, day88, day2, day2], year: year11 },
        qMaxProcWPerM2: 0, equipment: { week: [day88, day88, day88, day88, day88, day88, day88], year: year11 } },
    ]
  };

/** Use 15 of Annexe III Tableau 4. */
export const USE_15: UseTimetables =
  // Sheet RES_2RJ-7J7: 15. Restaurants - 2 repas par jour, 7 jours sur 7
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day94, day94, day94, day94, day94, day94, day94], year: year6 },
    occupancy: { week: [day95, day95, day95, day95, day95, day95, day95], year: year6 },
    heatingState: { week: [day96, day96, day96, day96, day96, day96, day96], year: year6 },
    coolingState: { week: [day96, day96, day96, day96, day96, day96, day96], year: year6 },
    ventilation: { week: [day96, day96, day96, day96, day96, day96, day96], year: year6 },
    lighting: { week: [day96, day96, day96, day96, day96, day96, day96], year: year6 },
    hotWaterLitresPerM2AndWeek: 5.3,
    hotWater: { week: [day97, day97, day97, day97, day97, day97, day97], year: year6 },
    rooms: [
      { name: 'Salle restaurant', ratLocal: 0.7, noccNomPerM2: 0.59, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day98, day98, day98, day98, day98, day98, day98], year: year6 },
        qMaxProcWPerM2: 0, equipment: { week: [day99, day99, day99, day99, day99, day99, day99], year: year6 } },
      { name: 'Cuisine', ratLocal: 0.2, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day100, day100, day100, day100, day100, day100, day100], year: year6 },
        qMaxProcWPerM2: 0, equipment: { week: [day100, day100, day100, day100, day100, day100, day100], year: year6 } },
      { name: 'Local service', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day100, day100, day100, day100, day100, day100, day2], year: year6 },
        qMaxProcWPerM2: 0, equipment: { week: [day100, day100, day100, day100, day100, day100, day2], year: year6 } },
    ]
  };

/** Use 16 of Annexe III Tableau 4. */
export const USE_16: UseTimetables =
  // Sheet RES_2RJ-6J7: 16. Restaurants - 2 repas par jour, 6 jours sur 7
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day94, day94, day94, day94, day94, day94, day2], year: year6 },
    occupancy: { week: [day95, day95, day95, day95, day95, day95, day2], year: year6 },
    heatingState: { week: [day100, day100, day100, day100, day100, day100, day2], year: year6 },
    coolingState: { week: [day100, day100, day100, day100, day100, day100, day2], year: year6 },
    ventilation: { week: [day100, day100, day100, day100, day100, day100, day2], year: year6 },
    lighting: { week: [day100, day100, day100, day100, day100, day100, day2], year: year6 },
    hotWaterLitresPerM2AndWeek: 4.7,
    hotWater: { week: [day101, day101, day101, day101, day101, day101, day2], year: year6 },
    rooms: [
      { name: 'Salle restaurant', ratLocal: 0.7, noccNomPerM2: 0.59, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day98, day98, day98, day98, day98, day98, day2], year: year6 },
        qMaxProcWPerM2: 0, equipment: { week: [day99, day99, day99, day99, day99, day99, day2], year: year6 } },
      { name: 'Cuisine', ratLocal: 0.2, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day100, day100, day100, day100, day100, day100, day2], year: year6 },
        qMaxProcWPerM2: 0, equipment: { week: [day100, day100, day100, day100, day100, day100, day2], year: year6 } },
      { name: 'Local service', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day100, day100, day100, day100, day100, day100, day2], year: year6 },
        qMaxProcWPerM2: 0, equipment: { week: [day100, day100, day100, day100, day100, day100, day2], year: year6 } },
    ]
  };

/** Use 28 of Annexe III Tableau 4. */
export const USE_28: UseTimetables =
  // Sheet GYM_PRI: 28. Etablissements sportifs privés
  {
    heating: { normal: celsius(15), reducedShort: celsius(7), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day75, day75, day75, day75, day75, day75, day76], year: year15 },
    occupancy: { week: [day77, day77, day77, day77, day77, day77, day18], year: year16 },
    heatingState: { week: [day77, day77, day77, day77, day77, day77, day18], year: year17 },
    coolingState: { week: [day77, day77, day77, day77, day77, day77, day18], year: year17 },
    ventilation: { week: [day77, day77, day77, day77, day77, day77, day18], year: year16 },
    lighting: { week: [day77, day77, day77, day77, day77, day77, day18], year: year16 },
    hotWaterLitresPerM2AndWeek: 33.9,
    hotWater: { week: [day102, day102, day102, day102, day102, day102, day103], year: year18 },
    rooms: [
      { name: 'Circulation Accueil', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 } },
      { name: 'Salle de sport', ratLocal: 0.65, noccNomPerM2: 0.1, qMaxOccW: 300, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 } },
      { name: 'Local service', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 } },
      { name: 'Sanitaires vestiaires', ratLocal: 0.15, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 } },
      { name: 'Douches collectives', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 } },
    ]
  };

/** Use 17 of Annexe III Tableau 4. */
export const USE_17: UseTimetables =
  // Sheet COM: 17. Commeres
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day104, day104, day104, day104, day104, day104, day2], year: year6 },
    occupancy: { week: [day105, day105, day105, day105, day105, day105, day2], year: year6 },
    heatingState: { week: [day106, day106, day106, day106, day106, day106, day2], year: year6 },
    coolingState: { week: [day106, day106, day106, day106, day106, day106, day2], year: year6 },
    ventilation: { week: [day107, day107, day107, day107, day107, day107, day2], year: year6 },
    lighting: { week: [day107, day107, day107, day107, day107, day107, day2], year: year6 },
    hotWaterLitresPerM2AndWeek: 0.24,
    hotWater: { week: [day108, day108, day108, day108, day108, day108, day2], year: year6 },
    rooms: [
      { name: 'Sanitaires collectifs', ratLocal: 0.01, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day106, day106, day106, day106, day106, day106, day2], year: year6 },
        qMaxProcWPerM2: 0, equipment: { week: [day106, day106, day106, day106, day106, day106, day2], year: year6 } },
      { name: 'Douches collectives', ratLocal: 0.01, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day106, day106, day106, day106, day106, day106, day2], year: year6 },
        qMaxProcWPerM2: 0, equipment: { week: [day106, day106, day106, day106, day106, day106, day2], year: year6 } },
      { name: 'Aire de vente (supérieure à 300m²)', ratLocal: 0.25, noccNomPerM2: 0.15, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day109, day110, day111, day112, day113, day114, day2], year: year6 },
        qMaxProcWPerM2: 8, equipment: { week: [day115, day115, day115, day115, day115, day115, day2], year: year6 } },
      { name: 'Aire de vente (inférieure à 300m²)', ratLocal: 0.4, noccNomPerM2: 0.25, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day109, day110, day111, day112, day113, day114, day2], year: year6 },
        qMaxProcWPerM2: 8, equipment: { week: [day116, day116, day116, day116, day116, day116, day2], year: year6 } },
      { name: 'Circulation Accueil', ratLocal: 0.28, noccNomPerM2: 0.2, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day109, day110, day111, day112, day113, day114, day2], year: year6 },
        qMaxProcWPerM2: 8, equipment: { week: [day116, day116, day116, day116, day116, day116, day2], year: year6 } },
      { name: 'Local service', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day117, day117, day117, day117, day117, day117, day2], year: year6 },
        qMaxProcWPerM2: 0, equipment: { week: [day117, day117, day117, day117, day117, day117, day2], year: year6 } },
    ]
  };

/** Use 6 of Annexe III Tableau 4. */
export const USE_6: UseTimetables =
  // Sheet MED: 6. Médiathèques et bibliothèques
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day118, day118, day118, day118, day119, day120, day2], year: year11 },
    occupancy: { week: [day121, day121, day121, day121, day122, day36, day2], year: year11 },
    heatingState: { week: [day121, day121, day121, day121, day122, day36, day2], year: year19 },
    coolingState: { week: [day121, day121, day121, day121, day122, day36, day2], year: year19 },
    ventilation: { week: [day121, day121, day121, day121, day122, day36, day2], year: year11 },
    lighting: { week: [day121, day121, day121, day121, day122, day36, day2], year: year11 },
    hotWaterLitresPerM2AndWeek: 0.2,
    hotWater: { week: [day123, day123, day123, day123, day123, day124, day2], year: year20 },
    rooms: [
      { name: 'Circulation accueil', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day121, day121, day121, day121, day122, day36, day2], year: year11 },
        qMaxProcWPerM2: 0, equipment: { week: [day121, day121, day121, day121, day122, day36, day2], year: year11 } },
      { name: 'Bureau standard', ratLocal: 0.05, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day125, day125, day125, day125, day125, day126, day2], year: year11 },
        qMaxProcWPerM2: 16, equipment: { week: [day127, day127, day127, day127, day127, day128, day11], year: year11 } },
      { name: 'Sanitaires collectifs', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day121, day121, day121, day121, day122, day36, day2], year: year11 },
        qMaxProcWPerM2: 0, equipment: { week: [day121, day121, day121, day121, day122, day36, day2], year: year11 } },
      { name: 'Local service', ratLocal: 0.05, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day121, day121, day121, day121, day121, day36, day2], year: year11 },
        qMaxProcWPerM2: 0, equipment: { week: [day121, day121, day121, day121, day121, day36, day2], year: year11 } },
      { name: 'Salle de réunion', ratLocal: 0.1, noccNomPerM2: 0.42, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day129, day129, day129, day129, day129, day130, day2], year: year11 },
        qMaxProcWPerM2: 10, equipment: { week: [day129, day129, day129, day129, day129, day130, day2], year: year11 } },
      { name: 'Centre de documentation', ratLocal: 0.6, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day131, day131, day131, day131, day131, day132, day2], year: year11 },
        qMaxProcWPerM2: 5, equipment: { week: [day133, day133, day133, day133, day133, day134, day56], year: year11 } },
      { name: 'Salle multi-fonctions', ratLocal: 0.05, noccNomPerM2: 0.26, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day131, day131, day131, day131, day135, day132, day2], year: year11 },
        qMaxProcWPerM2: 10, equipment: { week: [day131, day131, day131, day131, day135, day132, day2], year: year11 } },
    ]
  };

/** Use 12 of Annexe III Tableau 4. */
export const USE_12: UseTimetables =
  // Sheet CRE: 12. Etablissements d'accueil de la petite enfance
  {
    heating: { normal: celsius(21), reducedShort: celsius(18), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day136, day136, day136, day136, day136, day2, day2], year: year21 },
    occupancy: { week: [day39, day39, day39, day39, day39, day2, day2], year: year6 },
    heatingState: { week: [day137, day138, day138, day138, day139, day6, day6], year: year6 },
    coolingState: { week: [day137, day138, day138, day138, day139, day6, day6], year: year6 },
    ventilation: { week: [day138, day138, day138, day138, day138, day2, day2], year: year6 },
    lighting: { week: [day138, day138, day138, day138, day138, day2, day2], year: year6 },
    hotWaterLitresPerM2AndWeek: 0.714,
    hotWater: { week: [day140, day140, day140, day140, day140, day2, day2], year: year21 },
    rooms: [
      { name: 'Bureau standard', ratLocal: 0.15, noccNomPerM2: 0.067, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day141, day141, day141, day141, day141, day2, day2], year: year21 },
        qMaxProcWPerM2: 16, equipment: { week: [day142, day142, day142, day142, day142, day11, day11], year: year21 } },
      { name: 'Circulation Accueil', ratLocal: 0.15, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day138, day138, day138, day138, day138, day2, day2], year: year21 },
        qMaxProcWPerM2: 0, equipment: { week: [day138, day138, day138, day138, day138, day2, day2], year: year21 } },
      { name: 'Salle de réunion', ratLocal: 0.1, noccNomPerM2: 0.42, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day143, day143, day143, day143, day143, day2, day2], year: year21 },
        qMaxProcWPerM2: 10, equipment: { week: [day143, day143, day143, day143, day143, day2, day2], year: year21 } },
      { name: 'Salle de jeux', ratLocal: 0.3, noccNomPerM2: 0.25, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day144, day144, day144, day144, day144, day2, day2], year: year21 },
        qMaxProcWPerM2: 0, equipment: { week: [day138, day138, day138, day138, day138, day2, day2], year: year21 } },
      { name: 'Salle de repos', ratLocal: 0.2, noccNomPerM2: 0.66, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day145, day145, day145, day145, day145, day2, day2], year: year21 },
        qMaxProcWPerM2: 0, equipment: { week: [day145, day145, day145, day145, day145, day2, day2], year: year21 } },
      { name: 'Sanitaires vestiaires', ratLocal: 0.1, noccNomPerM2: 0, qMaxOccW: 105, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day138, day138, day138, day138, day138, day2, day2], year: year21 },
        qMaxProcWPerM2: 0, equipment: { week: [day138, day138, day138, day138, day138, day2, day2], year: year21 } },
    ]
  };

/** Use 18 of Annexe III Tableau 4. */
export const USE_18: UseTimetables =
  // Sheet VES: 18. Vestiaires
  {
    heating: { normal: celsius(19), reducedShort: celsius(16), reducedLong: celsius(7) },
    cooling: { normal: celsius(26), reducedShort: celsius(30), reducedLong: celsius(30) },
    movement: { week: [day2, day2, day2, day2, day2, day2, day2], year: year16 },
    occupancy: { week: [day77, day77, day77, day77, day77, day77, day18], year: year16 },
    heatingState: { week: [day77, day77, day77, day77, day77, day77, day18], year: year17 },
    coolingState: { week: [day77, day77, day77, day77, day77, day77, day18], year: year17 },
    ventilation: { week: [day146, day146, day146, day146, day146, day146, day147], year: year16 },
    lighting: { week: [day77, day77, day77, day77, day77, day77, day18], year: year16 },
    hotWaterLitresPerM2AndWeek: 79,
    hotWater: { week: [day78, day78, day78, day78, day78, day78, day79], year: year18 },
    rooms: [
      { name: 'Douches collectives', ratLocal: 0.3, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day80, day80, day80, day80, day80, day80, day81], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day80, day80, day80, day80, day80, day80, day81], year: year15 } },
      { name: 'Sanitaires vestiaires', ratLocal: 0.5, noccNomPerM2: 0.1, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 } },
      { name: 'Circulation Accueil', ratLocal: 0.2, noccNomPerM2: 0, qMaxOccW: 90, omegaMaxOccKgPerH: 0.055,
        occupants: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 },
        qMaxProcWPerM2: 0, equipment: { week: [day77, day77, day77, day77, day77, day77, day18], year: year15 } },
    ]
  };
