// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ResidentialThCSeason } from '../dist/method/simulation/thc-hourly-controls.js'
import { captureThCSeasonalNetworkConnections } from '../dist/method/simulation/thc-seasonal-network-scope.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/running-season-of-a-group.json', import.meta.url), 'utf8'))

/** The library does not know the seasons of the group on this day, so they are written into it. Only the step from them to the seasons that really run is its own. */
function library (given) {
  const season = new ResidentialThCSeason(100, [], 0, given.i_clim === 1 ? 'COOLED' : 'UNCOOLED', Array(8760).fill(0))
  Object.assign(season, { autCh: given.Aut_ch_pro, autFr: given.Aut_fr_pro })
  return {
    Aut_ch_eff: Number(season.effectiveForNextHour().authorized),
    Aut_fr_eff: given.i_clim === 1 ? Number(season.effectiveCoolingForNextHour().authorized) : 0
  }
}

/** The library has one group. Its generations serve no other group, and all have the same kind of connection. */
const alone = ({ given: g }) => g.Aut_ch.every((on, n) => on === g.id_desservi_ch[n] * g.Aut_ch_pro) &&
  g.Aut_fr.every((on, n) => on === g.id_desservi_fr[n] * g.i_clim * g.Aut_fr_pro) &&
  g.id_raccord_reseau.every(value => value === g.id_raccord_reseau[0])

describe('the season in which the equipment of a group runs', () => {
  const known = cases.filter(item => item.expect !== 'refused' && !item.readings && alone(item))
  it('has cases that the library can take', () => expect(known.length).toBeGreaterThan(10))
  for (const { id, given, expect: wanted } of known) {
    it(`agrees on ${id}`, () => expect(library(given)).toEqual(wanted))
  }

  it('refuses mixed connections, which the specification calculates', () => {
    const owner = { seasonalNetworkConnections: { kind: 'MIXED', connection: 'PERMANENT', source: 'test' } }
    expect(() => captureThCSeasonalNetworkConnections(owner, 'heater')).toThrow('uniform')
  })
})
