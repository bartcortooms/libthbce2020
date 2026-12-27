// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ResidentialThCSeason } from '../dist/method/simulation/thc-hourly-controls.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/season-of-a-generation.json', import.meta.url), 'utf8'))

/** The library has no season of a generation: it takes that of its one group. The seasons of the group on this day are written into it. */
function library ({ i_clim: [cooled], Aut_ch_pro: [heating], Aut_fr_pro: [cooling] }) {
  const season = new ResidentialThCSeason(100, [], 0, cooled === 1 ? 'COOLED' : 'UNCOOLED', Array(8760).fill(0))
  Object.assign(season, { autCh: heating, autFr: cooling })
  return { heating: Number(season.effectiveForNextHour().authorized), cooling: cooled === 1 ? Number(season.effectiveCoolingForNextHour().authorized) : 0 }
}

describe('the season of a generation', () => {
  // Services that a generation does not give are not in this part of the library.
  const known = cases.filter(({ given, expect: wanted }) => wanted !== 'refused' && given.i_clim.length === 1)
  it('has cases that the library can take', () => expect(known.length).toBeGreaterThan(10))
  for (const { id, given, expect: wanted } of known) {
    it(`agrees on ${id}`, () => {
      const found = library(given)
      if (given.id_desservi_ch[0] === 1) expect(found.heating).toBe(wanted.Aut_ch)
      if (given.id_desservi_fr[0] === 1) expect(found.cooling).toBe(wanted.Aut_fr)
    })
  }

  it('changes at the first hour of the day in UTC only', () => {
    const season = new ResidentialThCSeason(100, [], 0, 'UNCOOLED', Array(8760).fill(0))
    const before = season.effectiveForNextHour()
    season.append({ iteration: 0, occupied: true, thetaOpZeroPowerC: 19, qSysChWh: 0 })
    season.autCh = 0
    expect(before.authorized).toBe(true)
    expect(season.effectiveForNextHour()).toEqual({ utcDay: 1, authorized: true })
  })
})
