// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { conventionalMonthWeek, scenarioTime } from '../dist/method/core/calendar/conventional-calendar.js'
import { monthOfHour } from '../dist/method/simulation/ledger/energy-ledger.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/legal-time.json', import.meta.url), 'utf8'))

/** The library counts the hours from 0, starts its week with 0 for Monday and has no month for the last day. */
function library ({ h }) {
  const time = scenarioTime(h - 1)
  const { month, weekOfMonth } = conventionalMonthWeek(time.dayOfYear) ?? { month: 0, weekOfMonth: 0 }
  return {
    EHLO: time.legalOffsetHours,
    Hleg_deb: time.hourOfDay,
    h_jour: time.cell,
    j_leg: time.dayOfYear,
    jsem: time.dayOfWeek + 1,
    m: month,
    s: weekOfMonth,
    IMOIS: monthOfHour(h - 1) + 1
  }
}

/** The library has no function for the day and hour in UTC, nor for the legal time at the end of the hour. */
const notInTheLibrary = ['j', 'IHJ', 'Hleg']

describe('legal time and the calendar of the scenarios', () => {
  // The library follows the chosen readings. It is not compared with the other options.
  for (const { id, given, expect: wanted } of cases.filter(item => !item.readings)) {
    if (id.startsWith('refused')) {
      it(`refuses ${id}`, () => expect(() => library(given)).toThrow(/integer UTC iteration from 0 to 8759/))
    } else {
      it(`agrees on ${id}`, () => {
        const known = Object.entries(wanted).filter(([name]) => !notInTheLibrary.includes(name))
        expect(known.length).toBeGreaterThan(0)
        expect(library(given)).toMatchObject(Object.fromEntries(known))
      })
    }
  }
})
