// The timetables of a zone, in the form that the engine reads (`schedule::read`): those of other uses than homes are the ones of the library.
// The timetables of a home with a part of its zone for halls and stairs, in the form that the engine reads (`schedule::read`). The engine has the same
// ones built in for a zone without such a part (`engine/src/timetables.json`), and a test holds the two together.

import * as lib from './library.js'
import { refuse } from './refusal.js'

const week = (workday, wednesday, weekend) => [workday, workday, wednesday, workday, workday, weekend, weekend]
/** One value for each week of the 12 months. The last week of the year is a holiday. */
const year = (last, of = () => 1) => [4, 4, 5, 4, 5, 4, 4, 5, 4, 4, 5, 4].map((weeks, month) => Array.from({ length: weeks }, (_, k) => month === 11 && k === 3 ? last : of(month, k)))

/** Hour by hour in legal time, from midnight: people sleep, are up, or are out. On Wednesday they are back at 13 h, and at weekends they stay. */
const hours = (night, up, out) => {
  const evening = [...Array(5).fill(up), night, night], morning = [...Array(6).fill(night), up, up, up]
  return week([...morning, ...out, ...evening], [...morning, ...out.slice(0, 4), up, up, up, up, ...evening], [...morning, ...Array(8).fill(up), ...evening])
}
const present = { week: hours(1, 1, Array(8).fill(0)), year: year(0) }, setpoint = { week: present.week, year: year(-1) }
const appliances = { week: hours(0.2, 1, Array(8).fill(0.2)), year: year(0) }
const nothing = Array(7).fill(0)
const hotWater = [...nothing, 0.028, 0.029, ...nothing, 0, 0.00716666666, 0.0215, 0.0215, 0.0215, 0.014, 0, 0]
const tables = {
  p_occ: present, p_ch: setpoint, p_fr: setpoint,
  p_light: { week: hours(0, 1, Array(8).fill(0)), year: year(0) },
  p_ECS: { week: week(hotWater, hotWater,
    [...nothing, 0.028, 0.029, ...nothing, 0, 0.01146666666, 0.01146666666, 0.0286666666, 0.022, 0.01146666666, 0, 0]),
  year: year(0, (month, k) => month < 3 || month > 8 ? 1.05 : month === 3 && k === 0 ? 1 : 0.95) },
  t_occ: { week: hours(0.7, 1, [0.05, 0.05, 0.1, 0.15, 0.05, 0.05, 0.05, 0.1]), year: year(0) },
  t_ch: appliances, t_w: appliances
}
/** How much people move about in the halls and stairs of flats: for their light and the lifts, so for the Cep alone. */
const nights = Array(7).fill(0), movedOnWorkdays = [...nights, 0.3, 0.1, 0.05, 0.05, 0.1, 0.15, 0.05, 0.05, 0.05, 0.1, 0.2, 0.1, 0.05, 0.05, 0.05, 0, 0]
const moved = { week: week(movedOnWorkdays, movedOnWorkdays, [...nights, 0.2, 0.2, 0.1, 0.1, 0.1, 0.15, 0.05, 0.05, 0.05, 0.1, 0.1, 0.1, 0.1, 0.05, 0.05, 0, 0]), year: year(0) }

/** `dwellings`: the part of the zone that the homes themselves take (Rat_hab). Nobody lives in the rest, and nothing there gives heat. Flats draw hot water at other hours than houses (AMB-181). `moving`: also how much people move about, which the engine asks for in the Cep. */
export function timetablesOf(dwellings, flats = false, moving = false) {
  const movement = moving ? { p_mob: moved } : {}
  const one = dwellings === 1, of = home => one ? [home] : [home, 0]
  const shares = one ? {} : { Rat_loc: [dwellings, 1 - dwellings], is_hab: [1, 0] }
  return { values: { theta_iich_plus: 19, theta_iich_0: 16, theta_iich_minus: 16, theta_iifr_plus: 26, theta_iifr_0: 30, theta_iifr_minus: 30, ...shares,
    Q_max_occ: of(90), w_max_occ: of(0.055), Q_max_proc: of(5.7), w_max_proc: of(0) }, tables: { ...tables, ...(flats ? { p_ECS: lib.FLAT_ECS } : {}), ...movement } }
}

/** The library keeps the factor of each week in a row for each week of a month, and the engine in a list for each month. */
const byMonth = table => table[0].map((_, month) => table.flatMap(row => row[month] ?? []))
const turned = ({ week, year }) => ({ week, year: byMonth(year) })
const pair = (week, year) => turned({ week, year })
/** The first legal day of each week of the year, by month, and the seven days of a week. */
const firstDays = () => {
  const months = Array.from({ length: 12 }, () => [])
  for (let day = 1; day <= 364; day++) {
    const { month, weekOfMonth } = lib.conventionalMonthWeek(day)
    months[month - 1][weekOfMonth - 1] ??= day
  }
  return months
}
/** Offices keep their tables in a file of their own in the library (AMB-472). That of the hot water gives an hour only. */
function ofOffices() {
  const of = lib.offices, water = lib.useScenario(3).hotWaterFactors, monday = Array.from({ length: 7 }, (_, k) => k + 1).find(day => lib.getDayType(day) === 0)
  const state = pair(of.BUREAUX_ZONE_SETPOINT_SCENARIO_MATRIX, of.BUREAUX_ZONE_SETPOINT_ANNUAL)
  return { heating: of.BUREAUX_SETPOINTS.heating, cooling: of.BUREAUX_SETPOINTS.cooling,
    occupancy: pair(of.BUREAUX_ZONE_OCCUPANCY_MATRIX, of.BUREAUX_ZONE_OCCUPANCY_ANNUAL), heatingState: state, coolingState: state,
    ventilation: pair(of.BUREAUX_ZONE_VENTILATION_MATRIX, of.BUREAUX_ZONE_VENTILATION_ANNUAL), lighting: pair(of.BUREAUX_ZONE_LIGHTING_MATRIX, of.BUREAUX_ZONE_LIGHTING_ANNUAL),
    hotWater: { week: Array.from({ length: 7 }, (_, day) => Array.from({ length: 24 }, (_, hour) => water(monday + day, hour).weekly)), year: firstDays().map(weeks => weeks.map(day => water(day, 0).annual)) },
    rooms: of.BUREAUX_LOCALS.map(room => ({ ...room, occupants: pair(room.occupantRateWeekly, room.occupantRateAnnual), equipment: pair(room.equipmentRatioWeekly, room.equipmentRatioAnnual) })) }
}
/** The movement of people through the year: the week in which they move most, and each week as a part of it. */
function movementOf(usage) {
  const { movement } = lib.useScenario(usage)
  const weekFrom = first => Array.from({ length: 7 }, (_, day) => Array.from({ length: 24 }, (_, hour) => movement(first + day, hour)))
  const total = first => weekFrom(first).flat().reduce((sum, value) => sum + value, 0), starts = firstDays(), most = starts.flat().reduce((best, first) => total(first) > total(best) ? first : best)
  return { week: weekFrom(most), year: starts.map(weeks => weeks.map(first => total(first) / total(most))) }
}
const ofOthers = use => ({ ...use, ...Object.fromEntries(['occupancy', 'heatingState', 'coolingState', 'ventilation', 'lighting', 'hotWater'].map(name => [name, turned(use[name])])),
  rooms: use.rooms.map(room => ({ ...room, occupants: turned(room.occupants), equipment: turned(room.equipment) })) })

/** The timetables of a use that is not a home, with the rooms of its zone. `lifts`: also how much people move about. */
export function timetablesOfUse(usage, lifts = false) {
  refuse(usage !== 3 && !Object.hasOwn(lib.timetablesOfUses, usage), 'NOT_A_HOUSE', 'use ' + usage + ' of Annexe III Tableau 4')
  const use = usage === 3 ? ofOffices() : ofOthers(lib.timetablesOfUses[usage]), { heating, cooling, rooms } = use, each = of => rooms.map(of), several = tables => ({ rooms: tables })
  const equipment = several(each(room => room.equipment))
  return { values: { theta_iich_plus: heating.normal, theta_iich_0: heating.reducedShort, theta_iich_minus: heating.reducedLong,
    theta_iifr_plus: cooling.normal, theta_iifr_0: cooling.reducedShort, theta_iifr_minus: cooling.reducedLong,
    Rat_loc: each(room => room.ratLocal), is_hab: each(() => 0), N_occ_nom: each(room => room.noccNomPerM2), Q_max_occ: each(room => room.qMaxOccW), w_max_occ: each(room => room.omegaMaxOccKgPerH),
    Q_max_proc: each(room => room.qMaxProcWPerM2), w_max_proc: each(() => 0) },
  tables: { p_occ: use.occupancy, p_ch: use.heatingState, p_fr: use.coolingState, p_light: use.lighting, p_vent: use.ventilation, p_ECS: use.hotWater,
    t_occ: several(each(room => room.occupants)), t_ch: equipment, t_w: equipment, ...(lifts ? { p_mob: movementOf(usage) } : {}) } }
}
