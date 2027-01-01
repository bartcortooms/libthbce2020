// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { HOME_LIFT_NIGHT_S, liftYear, OFFICE_LIFT_NIGHT_S, prepareOfficeLifts, TRIPS_IN_OFFICES, TRIPS_OF_USE, yearOfZones } from '../dist/method/core/lifts.js'
import { getBureauxMovement } from '../dist/method/core/internal-gains/bureaux-scenario.js'
import { prepareLiftsOfOffices } from '../dist/method/simulation/office-lifts.js'
import { scenarioTime } from '../dist/method/core/calendar/conventional-calendar.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/lifts.json', import.meta.url), 'utf8'))
const tripsPerPerson = 1582.4

function liftOf ({ TechMac, Q, V, H, netage, Cp_connu, Cp_saisi, veille_connue, Pti_saisi, dP1_saisi, T1_saisi, dP2_saisi, T2_saisi }) {
  const first = { dropW: dP1_saisi, afterS: T1_saisi }, second = { dropW: dP2_saisi, afterS: T2_saisi }
  return {
    id: 'lift', kind: TechMac.toUpperCase(), zones: ['z'], loadKg: Q, speedMPerS: V, travelM: H, floors: netage,
    balance: TechMac === 'hydraulic' || Cp_connu === 'no' ? 'DEFAULT' : Cp_saisi,
    standby: veille_connue === 'nothing' ? 'DEFAULT' : { powerW: Pti_saisi, ...(veille_connue === 'power' ? {} : { first }), ...(veille_connue === 'both-steps' ? { second } : {}) }
  }
}
/** Eq. 2282 for zones of flats. */
const tripsOf = ({ C, Q, Q_autres, NB }) => C.reduce((sum, served, z) => sum + (served ? Q / (Q + Q_autres[z]) * tripsPerPerson * NB[z] : 0), 0)

describe('lifts', () => {
  // The library follows the chosen readings, and has the nights and the trips of flats only.
  const compared = cases.filter(({ readings, given, expect: wanted }) => !readings && wanted !== 'refused' && given.Usage.every((usage, z) => usage === '2' || !given.C[z]))

  it('compares enough cases', () => expect(compared.length).toBeGreaterThan(20))
  it.each(compared.map(item => ({ name: item.id, ...item })))('agrees on $name', ({ given, expect: wanted }) => {
    const year = liftYear(liftOf(given), tripsOf(given))
    for (const [ours, theirs] of [[year.starts, wanted.Ndem], [year.movingHoursPerDay, wanted.Tmobh], [year.movingWh, wanted.Etm], [year.stillWh, wanted.Eti]]) {
      expect(Math.abs(ours - theirs)).toBeLessThan(absolute * Math.max(1, Math.abs(theirs)))
    }
  })
  // A lift of offices, also one of several.
  const ofOffices = cases.filter(({ readings, given, expect: wanted }) => !readings && wanted !== 'refused' && given.Usage.every((usage, z) => usage === '3' || !given.C[z]) && given.C.filter(Boolean).length === 1)
  it('compares enough cases of offices', () => expect(ofOffices.length).toBeGreaterThan(4))
  it.each(ofOffices.map(item => ({ name: item.id, ...item })))('agrees in offices on $name', ({ given, expect: wanted }) => {
    const z = given.C.findIndex(Boolean), part = given.Q / (given.Q + given.Q_autres[z]), year = liftYear(liftOf(given), part * TRIPS_IN_OFFICES * given.NB[z], OFFICE_LIFT_NIGHT_S)
    for (const [ours, theirs] of [[year.starts, wanted.Ndem], [year.movingHoursPerDay, wanted.Tmobh], [year.movingWh, wanted.Etm], [year.stillWh, wanted.Eti]]) {
      expect(Math.abs(ours - theirs)).toBeLessThan(absolute * Math.max(1, Math.abs(theirs)))
    }
    if (given.Q_autres[z] || wanted.Pcab === undefined) return
    // The year of the case has its own sum of the use of lifts, so hour 0 has the use of the case and hour 1 the rest.
    const hour = prepareOfficeLifts([liftOf(given)], given.NB[z], i => i === 0 ? given.Uk[z] : i === 1 ? given.Uk_annuel[z] - given.Uk[z] : 0).hour(0).liftsWh
    expect(Math.abs(hour - wanted.Pcab)).toBeLessThan(absolute * Math.max(1, Math.abs(wanted.Pcab)))
  })

  // A lift of several uses, such as flats above offices (AMB-652): the trips of each use, and the mean of their nights.
  const ofUses = cases.filter(({ readings, given, expect: wanted }) => !readings && wanted !== 'refused' && given.Usage.every((usage, z) => TRIPS_OF_USE[usage] || !given.C[z]) && new Set(given.Usage.filter((_, z) => given.C[z])).size > 1)
  it('compares enough cases of several uses', () => expect(ofUses.length).toBeGreaterThan(3))
  it.each(ofUses.map(item => ({ name: item.id, ...item })))('agrees for several uses on $name', ({ given, expect: wanted }) => {
    const served = given.Usage.flatMap((usage, z) => given.C[z] ? [{ part: given.Q / (given.Q + given.Q_autres[z]), trips: TRIPS_OF_USE[usage] * given.NB[z], nightsS: usage === '2' ? HOME_LIFT_NIGHT_S : OFFICE_LIFT_NIGHT_S }] : [])
    const year = yearOfZones(liftOf(given), served)
    for (const [ours, theirs] of [[year.starts, wanted.Ndem], [year.movingHoursPerDay, wanted.Tmobh], [year.movingWh, wanted.Etm], [year.stillWh, wanted.Eti]]) {
      expect(Math.abs(ours - theirs)).toBeLessThan(absolute * Math.max(1, Math.abs(theirs)))
    }
  })

  const plain = { id: 'a', kind: 'GEARLESS', loadKg: 630, speedMPerS: 1, travelM: 6, floors: 2, balance: 0.5, standby: { powerW: 100 } }
  it('gives each of two lifts the whole night', () => {
    // By hand: 42,000 trips a year, 21,000 for each lift, are 21,000 × 75 / (630 × 0.2) = 12,500 starts of 4.95 + 2 = 6.95 s. So 31,536,000 - 86,875 = 31,449,125 s of standstill.
    // The nights have 7,092 h or 25,531,200 s. By day a stop is shorter than the 600 s of the step. By night 60 W go off, but for 600 s of each of 365 nights:
    // (100 × 31,449,125 - 60 × (25,531,200 - 219,000)) / 3600 = 451,716.8 Wh for each lift.
    const busy = { ...plain, zones: ['z'], standby: { powerW: 100, first: { dropW: 60, afterS: 600 } } }, year = liftYear(busy, 21000, OFFICE_LIFT_NIGHT_S)
    expect(year.stillWh).toBeCloseTo(451716.8, 1)
    const { liftsWh } = prepareOfficeLifts([busy, { ...busy, id: 'b' }], 42000, i => i === 1 ? 1 : 0, 1).hour(0)
    expect(liftsWh).toBeCloseTo(2 * 451716.8 / (31449125 / 3600), 4)
  })
  const sumOf = of => Array.from({ length: 8760 }, (_, i) => of(i)).reduce((sum, value) => sum + value, 0)
  it('spreads the year over the hours of offices', () => {
    // Table 4: 0.605 m² of desks with 0.1 person and 0.105 m² of meeting rooms with 0.42, at the busiest hour of the week.
    const people = 1000 * (0.605 * 0.1 + 0.105 * 0.42), hour = prepareLiftsOfOffices([plain], 1000), year = liftYear({ ...plain, zones: ['z'] }, TRIPS_IN_OFFICES * people, OFFICE_LIFT_NIGHT_S)
    const total = sumOf(hour), most = year.movingWh + year.stillWh
    expect(total).toBeLessThanOrEqual(most * (1 + 1e-9))
    expect(total).toBeGreaterThan(most * 0.7)
  })
  it('moves as the timetable says, less in August and not at the weekend', () => {
    const rows = Array.from({ length: 8760 }, (_, i) => { const { dayOfYear, hourOfDay } = scenarioTime(i); return { dayOfYear, hourOfDay, moves: getBureauxMovement(dayOfYear, hourOfDay) } })
    // 3.4 on a weekday. Weeks at half: one in April, four in August and one in December. Days 365 and 366 have no week.
    const full = 52 * 5 * 3.4 - 6 * 5 * 1.7, whole = rows.filter(row => row.dayOfYear <= 364).reduce((sum, { moves }) => sum + moves, 0)
    expect(whole).toBeCloseTo(full, 6)
  })
  it('refuses a lift with one floor above the lowest stop', () => {
    expect(() => prepareLiftsOfOffices([{ ...plain, floors: 1 }], 1000)).toThrow(/number of floors/)
  })
})
