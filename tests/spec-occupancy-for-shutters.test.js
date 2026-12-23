// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { computeJourManual } from '../dist/method/core/solar/gpm-control.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/occupancy-for-shutters.json', import.meta.url), 'utf8'))

/** Eqs. 50 to 53, p. 62, as the page prints them, for a whole day. The page numbers the hours from 1. */
function printed (year, week) {
  const day = week.map(value => value === 1 ? 1 : -1)
  const p = hour => week[hour - 1]
  for (let first = 7; first <= 22; first++) {
    if (p(first) !== 0 || p(first - 1) !== 1) continue
    for (let last = first; last <= 22; last++) {
      if (p(last) !== 0 || p(last + 1) !== 1) continue
      for (let hour = first; hour <= last; hour++) day[hour - 1] = p(hour)
    }
  }
  return day.map(value => year === 1 ? value : -1)
}

describe('the occupancy for shutters', () => {
  // The library takes this indicator from its caller and never calculates it. So the cases, which use a formula for one hour, are compared
  // with the loops of the page.
  const done = cases.filter(({ expect: wanted, readings }) => wanted !== 'refused' && !readings)

  it('has cases of all three kinds', () => {
    expect(new Set(done.map(({ expect: wanted }) => wanted.i_occ_gpm))).toEqual(new Set([-1, 0, 1]))
  })

  for (const { id, given, expect: wanted } of done) {
    it(`agrees with the printed loops on ${id}`, () => {
      const week = given.h.map((_, i) => given.p_s_occ[given.h.indexOf(i + 1)])
      expect(printed(given.p_a_occ, week)[given.h_jour - 1]).toBe(wanted.i_occ_gpm)
      expect(printed(1, week)[given.h_jour - 1]).toBe(wanted.p_s_occ_gpm)
    })
  }

  it('means the same three things in the library', () => {
    expect([1, 0, -1].map(value => computeJourManual(value, 0))).toEqual([false, true, false])
    expect([1, 0, -1].map(value => computeJourManual(value, 500))).toEqual([true, true, false])
  })
})
