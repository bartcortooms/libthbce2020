// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { scenarioTime } from '../dist/method/core/calendar/conventional-calendar.js'
import { prepareDhCeilingFan } from '../dist/method/core/thermal-model/dh-ceiling-fan.js'
import { prepareOfficeCeilingFans } from '../dist/method/simulation/office-ceiling-fans.js'
import { prepareDhCeilingFanEnsemble } from '../dist/method/core/thermal-model/dh-ceiling-fan-ensemble.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/ceiling-fans.json', import.meta.url), 'utf8'))
const kelvin = celsius => celsius + 273.15
const PERIODS = { day: 'DAY', night: 'NIGHT', 'day-and-night': 'DAY_NIGHT' }
const CONTROLS = { manual: 'MANUAL', thermostat: 'THERMOSTAT', automatic: 'FULLY_AUTOMATIC' }
const SETTINGS = ['OFF', 'INTERMEDIATE', 'MAX']
const USAGES = { 1: 'INDIVIDUAL_HOUSE', 2: 'COLLECTIVE_HOUSING', 3: 3 }

/** An hour from the start of the year whose number in the library is `hour`. */
const endOf = hour => 1 + Array.from({ length: 24 }, (_, i) => i).find(i => scenarioTime(i).hourOfDay === hour % 24)

/** One type of fan. The library takes the area of a room, the specification its share of the group. */
function prepare (g, i) {
  const period = PERIODS[g.Us_p[i]]
  return prepareDhCeilingFan({
    kind: 'RESIDENTIAL_CEILING_FAN', fanTypeId: 'type', groupId: 'group', mounting: 'CEILING_FIXED', usage: USAGES[g.Usage_number], period, ...controlOf(g, i),
    count: g.N_br_p[i],
    servedRoom: { id: 'room', groupId: 'group', activity: period, area: g.Rat_br_p_fourni[i] * g.A_gr, ceilingHeight: 2.5 },
    maxFlow: g.Qv_air_br_p_max[i], maxPower: g.P_elec_br_p_max[i],
    flowStatus: g.type_Qv_air_br_p_max[i].toUpperCase(), powerStatus: g.type_P_elec_br_p_max[i].toUpperCase(),
    ...(period === 'DAY_NIGHT' ? { undividedDayNightPremises: true } : {})
  }, { groupId: 'group', area: g.A_gr, volume: g.Vol, airConditioned: g.is_climatise_gr === 1 })
}

/** The control of one type, with the settings that it has. */
const controlOf = (g, i) => {
  const control = CONTROLS[g.mode_gestion_br_p[i]]
  return {
    control,
    ...(control === 'MANUAL' ? {} : { thresholds: { stopDrop: g.Dtheta_op_1_br_p[i], maximumRise: g.Dtheta_op_2_br_p[i], startRise: g.Dtheta_op_3_br_p[i] } }),
    ...(control === 'FULLY_AUTOMATIC' ? { absoluteTrigger: kelvin(g.theta_op_dec_br_p_aut[i]) } : {})
  }
}
// The library is given kelvin and turns them back into degrees. That rounding can put a temperature equal to a limit of an automatic fan just below it: a billionth of a degree settles it.
const nudgeOf = modes => modes.includes('automatic') ? 1e-9 : 0

/** What the hour before leaves, and the hour itself. */
function hourOf (g, hour, nudge = 0) {
  const endHour = endOf(hour)
  return {
    groupId: 'group', endHour, legalHour: hour % 24, inSeason: (g.calculation === 'Th-D' ? g.is_confort_adaptatif : g.Aut_fr_pro) === 1, zoneOccupied: g.i_occ_zone === 1,
    occupiedCoolingSetpoint: kelvin(g.theta_iifr_plus), rawComfortLimit: kelvin(g.theta_iifr_plus + g.dtheta_conf_adapt),
    previousEndpoint: {
      groupId: 'group', endHour: endHour - 1,
      operativeTemperature: kelvin(g.theta_op_1 + nudge), airTemperature: kelvin(g.theta_i_1), radiantTemperature: kelvin(g.theta_rm_1)
    }
  }
}
const stateOf = (g, i, fanTypeId, hour) => ({ fanTypeId, groupId: 'group', endHour: endOf(hour) - 1, setting: SETTINGS[g.position_previous[i]] })

function run (g, i, hour) {
  return prepare(g, i).evaluate({ ...hourOf(g, hour, nudgeOf([g.mode_gestion_br_p[i]])), previousState: stateOf(g, i, 'type', hour) })
}

/**
 * All types together, as a house declares them (AMB-106). The area of a type is divided over as many rooms as it has fans.
 * The group of the specification is a building of `homes` flats, and the library calculates one of them (AMB-229).
 */
function together (g, homes = 1) {
  const usage = USAGES[g.Usage_number]
  const declaration = { source: 'invented', roomSource: 'invented', basis: 'REFERENCE_EQUIPMENT' }
  const types = g.N_br_p.map((count, i) => ({
    kind: 'RESIDENTIAL_CEILING_FAN', fanTypeId: `type-${i}`, groupId: 'group', count, mounting: 'CEILING_FIXED', usage, period: PERIODS[g.Us_p[i]], ...controlOf(g, i),
    servedRooms: Array.from({ length: count }, (_, n) => ({
      id: `room-${i}-${n}`, groupId: 'group', activity: PERIODS[g.Us_p[i]], area: g.Rat_br_p_fourni[i] * g.A_gr / count, ceilingHeight: 2.5 })),
    maxFlow: g.Qv_air_br_p_max[i], maxPower: g.P_elec_br_p_max[i],
    flowStatus: g.type_Qv_air_br_p_max[i].toUpperCase(), powerStatus: g.type_P_elec_br_p_max[i].toUpperCase(), declaration
  }))
  const found = prepareDhCeilingFanEnsemble({
    kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE', ensembleId: 'fans', groupId: 'group', usage, ...(usage === 'COLLECTIVE_HOUSING' ? { homes } : {}),
    ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source: 'invented' }, types
  }, { groupId: 'group', area: g.A_gr / homes, volume: g.Vol / homes, airConditioned: false }).evaluate({
    ...hourOf(g, g.Hleg, nudgeOf(g.mode_gestion_br_p)),
    previousState: { ensembleId: 'fans', groupId: 'group', endHour: endOf(g.Hleg) - 1, types: types.map(({ fanTypeId }, i) => stateOf(g, i, fanTypeId, g.Hleg)) }
  })
  return {
    position: found.types.map(type => SETTINGS.indexOf(type.state.setting)), Qv_air_br_p: found.types.map(type => type.individualFlow),
    dtheta_op_BA: found.comfortCorrection, W_abs_BA: found.electricity * homes, phi_th_BA_vc: found.recoveredForNextHour * homes
  }
}

/** The library has one type, or one for the day and one for the night. The types are run one by one and added up here. */
function library (g, hour = g.Hleg) {
  const types = g.N_br_p.map((_, i) => run(g, i, hour))
  const sum = name => types.reduce((total, type) => total + type[name], 0)
  return {
    position: types.map(type => SETTINGS.indexOf(type.state.setting)), Qv_air_br_p: types.map(type => type.individualFlow),
    dtheta_op_BA: sum('comfortCorrection'), W_abs_BA: sum('electricity'), phi_th_BA_vc: sum('recoveredForNextHour')
  }
}

/** The library refuses a fan at full speed in the hour before if the night rules exclude it there. */
const unreachable = g => g.position_previous.some((position, i) => position === 2 && g.Us_p[i] !== 'day' && (g.Us_p[i] === 'night' || g.Hleg <= 7 || g.Hleg >= 23))

describe('the ceiling fans of a group', () => {
  // Th-D runs fans in the adaptive comfort period, and Th-C in a cooling season (AMB-049). The library takes the rules for the night from the use, so a home that does not count as lodging cannot be given to it. In offices it has fans for the day only (AMB-659).
  const homes = cases.filter(({ given, readings, expect: wanted }) => !readings && wanted !== 'refused' && USAGES[given.Usage_number] && ['Th-D', 'Th-C'].includes(given.calculation) && (given.Usage_number === '3' ? given.Us_p.length > 0 && given.Us_p.every(period => period === 'day') : given.i_hebergement === 1))
  const usual = homes.filter(({ given, expect: wanted }) => Object.keys(wanted).length > 0 && !unreachable(given))

  it('compares enough cases', () => expect(usual.length).toBeGreaterThan(45))
  it('compares the energy calculation too', () => expect(usual.filter(({ given }) => given.calculation === 'Th-C').length).toBeGreaterThan(5))

  // The number of the hour is given to the library as the specification counts it, at the end. The last test shows the difference.
  const compare = (found, wanted) => {
    for (const [name, value] of Object.entries(wanted)) {
      const pairs = Array.isArray(value) ? value.map((v, i) => [found[name][i], v]) : [[found[name], value]]
      for (const [ours, theirs] of pairs) expect(Math.abs(ours - theirs), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(theirs)))
    }
  }
  for (const { id, given, expect: wanted } of usual) {
    it(`agrees on ${id}`, () => compare(library(given), wanted))
  }

  // A house without fans declares none.
  const declarable = usual.filter(({ given: g }) => g.N_br_p.length > 0 && g.is_climatise_gr === 0 && !g.Us_p.includes('day-and-night'))
  it('compares enough cases with the fans of a house or flats together', () => {
    expect(declarable.filter(({ given }) => given.Usage_number === '2').length).toBeGreaterThan(0)
    expect(declarable.length).toBeGreaterThan(40)
    expect(declarable.filter(({ given }) => given.N_br_p.length > 1).length).toBeGreaterThan(4)
    for (const mode of ['thermostat', 'automatic']) expect(declarable.filter(({ given }) => given.mode_gestion_br_p.includes(mode)).length, mode).toBeGreaterThan(2)
  })
  for (const { id, given, expect: wanted } of declarable) {
    it(`agrees on ${id} with the fans together in several rooms`, () => compare(together(given), wanted))
    if (given.Usage_number === '2') it(`agrees on ${id} with one of three flats`, () => compare(together(given, 3), wanted))
  }

  it('compares the fans of offices', () => expect(declarable.filter(({ given }) => given.Usage_number === '3').length).toBeGreaterThan(2))
  // Table 257, pp. 995 and 996, copied from the page.
  it.each([[3, 0.7], [4, 0.85], [5, 0.75], [7, 0.75], [25, 0.75], [26, 0.7], [27, 0.7]])('may hang in as many rooms of use %i as are in use by day: %d of the floor', (usage, share) => {
    const fans = roomsAreaM2 => () => prepareOfficeCeilingFans([{ id: 'fans', count: 10, roomsAreaM2, ceilingHeightM: 2.7, maxFlowM3PerHour: 9000, maxPowerW: 40, flowStatus: 'CERTIFIED', powerStatus: 'CERTIFIED', control: 'MANUAL' }],
      { id: 'group', area: 100, volume: 270 }, usage, 165 * 3600)
    expect(fans(100 * share)).not.toThrow()
    expect(fans(100 * share + 0.1)).toThrow()
  })

  it('accepts rooms larger than the occupied area if there are few fans, which the specification refuses', () => {
    const { given, expect: wanted } = cases.find(({ id }) => id === 'refused-too-large-rooms-with-few-fans')
    expect(wanted).toBe('refused')
    expect(library(given).position).toEqual([1])
  })

  it('counts the hour at its start, so that its night comes an hour later', () => {
    const { given, expect: wanted } = cases.find(({ id }) => id === 'day-and-night-types-at-22-to-23')
    expect(wanted.position).toEqual([0, 1])
    expect(library(given, given.Hleg_deb).position).toEqual([1, 0])
    // The calendar of the library, which the fan checks its hour against: in winter 21 to 22 h in UTC is 22 to 23 h legal time.
    expect(scenarioTime(21).hourOfDay).toBe(22)
  })
})
