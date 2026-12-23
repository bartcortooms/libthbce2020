// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { UsageType } from '../dist/method/core/building/types.js'
import {
  BUREAUX_SETPOINTS, getBureauxLightingIndicator, getBureauxSetpointScenario, getBureauxVentilationIndicator
} from '../dist/method/core/internal-gains/bureaux-scenario.js'
import {
  getThBCoolingSetpointForUsage, getThBHeatingSetpointForUsage, isZoneOccupiedForUsage, requireConventionalScenarioUsage
} from '../dist/method/core/internal-gains/conventional-scenario.js'
import { getResidentialSetpointScenario } from '../dist/method/core/internal-gains/schedule-matrices.js'
import { ResidentialSchedule } from '../dist/method/core/internal-gains/schedules.js'
import { RESIDENTIAL_SETPOINTS } from '../dist/method/utils/residential-setpoints.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/zone-schedules.json', import.meta.url), 'utf8'))
const done = cases.filter(({ expect: wanted }) => wanted !== 'refused')
const homes = new ResidentialSchedule()

/**
 * The library has the timetables of homes and offices built in, so its hour is chosen to fit a case: a Monday at 20 h or at noon, or the
 * same in the holidays of homes. Only offices have −1 in the week, on a Saturday.
 */
const DAY = 8
const SATURDAY = 13
const HOLIDAY = 360
const HOME = { usage: UsageType.SINGLE_FAMILY_HOUSE, state: getResidentialSetpointScenario, hours: { 1: 20, 0: 12 }, setpoints: RESIDENTIAL_SETPOINTS }
const OFFICE = { usage: UsageType.OFFICE, state: getBureauxSetpointScenario, setpoints: BUREAUX_SETPOINTS }

/** The hour of the library with these two factors, if its timetables have one. */
function find (year, week) {
  if (year === 1 && week === -1) return { ...OFFICE, day: SATURDAY, hour: 12 }
  const day = { 1: DAY, '-1': HOLIDAY }[year]
  return day && HOME.hours[week] && { ...HOME, day, hour: HOME.hours[week] }
}

/** Which of the three setpoints of a case applies. All three differ in every case. */
const which = (given, name, value) => ({ [given[`${name}_plus`]]: 1, [given[`${name}_0`]]: 0, [given[`${name}_minus`]]: -1 })[value]
const chosen = (setpoints, state) => setpoints[{ 1: setpoints.comfort === undefined ? 'normal' : 'comfort', 0: 'reducedShort', '-1': 'reducedLong' }[state]]

describe('what a zone does in one hour', () => {
  /** The cases that state an output and for whose two factors the library has an hour. The reader's cases state a part of the outputs. */
  const fitting = (output, year, week) => done.filter(({ expect: wanted }) => wanted[output] !== undefined)
    .map(item => ({ ...item, at: find(year(item.given), week(item.given)) })).filter(({ at }) => at)
  const heating = fitting('theta_iich', given => given.p_a_ch, given => given.p_s_ch)
  const cooling = fitting('theta_iifr', given => given.p_a_fr, given => given.p_s_fr)
  const occupation = fitting('i_occ_zone', given => given.p_a_occ || -1, given => given.p_s_occ)

  it('compares most of the cases', () => {
    for (const some of [heating, cooling, occupation]) expect(some.length).toBeGreaterThan(20)
  })

  for (const { id, given, expect: wanted, at } of heating) {
    it(`heats to the same of the three setpoints on ${id}`, () => {
      const state = which(given, 'theta_iich', wanted.theta_iich)
      expect(at.state(at.day, at.hour)).toBe(state)
      expect(getThBHeatingSetpointForUsage(at.usage, at.day, at.hour)).toBe(chosen(at.setpoints.heating, state))
    })
  }

  for (const { id, given, expect: wanted, at } of cooling) {
    it(`cools to the same of the three setpoints on ${id}`, () => {
      const state = which(given, 'theta_iifr', wanted.theta_iifr)
      expect(at.state(at.day, at.hour)).toBe(state)
      expect(getThBCoolingSetpointForUsage(at.usage, at.day, at.hour)).toBe(chosen(at.setpoints.cooling, state))
    })
  }

  for (const { id, expect: wanted, at } of occupation) {
    it(`has people at the same time on ${id}`, () => expect(isZoneOccupiedForUsage(at.usage, at.day, at.hour)).toBe(wanted.i_occ_zone === 1))
  }

  it('has lighting and ventilation as products of the year and the week', () => {
    const found = (year, week) => done.filter(({ given, expect: wanted }) => wanted.I_ecl !== undefined && given.p_a_light === year && given.p_s_light === week)
    expect(found(1, 1).length * found(0, 1).length * found(1, 0).length).toBeGreaterThan(0)
    for (const { expect: wanted } of found(1, 1)) {
      expect(homes.getSchedule(DAY, 20).lightingControl).toBe(wanted.I_ecl)
      expect(getBureauxLightingIndicator(DAY, 10)).toBe(wanted.I_ecl)
    }
    for (const { expect: wanted } of found(0, 1)) expect(homes.getSchedule(HOLIDAY, 20).lightingControl).toBe(wanted.I_ecl)
    for (const { expect: wanted } of found(1, 0)) expect(homes.getSchedule(DAY, 12).lightingControl).toBe(wanted.I_ecl)
    for (const { given, expect: wanted } of done.filter(({ given, expect: wanted }) => wanted.I_vent !== undefined && given.p_a_vent === 1 && given.p_s_vent % 1 === 0)) {
      expect(getBureauxVentilationIndicator(DAY, given.p_s_vent ? 10 : 20)).toBe(wanted.I_vent === 1)
    }
  })

  // Table 4 (p. 57) numbers offices 3. The library numbers them 16, as the method of 2012 did.
  it('numbers offices in another way than the specification', () => {
    expect(UsageType.OFFICE).toBe(16)
    expect(() => requireConventionalScenarioUsage(3, 'zone')).toThrow(/no Th-B conventional scenario/)
  })
})
