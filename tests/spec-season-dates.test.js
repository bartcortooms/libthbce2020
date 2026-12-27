// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SeasonAuthorizationThB } from '../dist/method/core/seasonal/season-authorization-thb.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/season-dates.json', import.meta.url), 'utf8'))

/** Permissions day by day whose last changes before day j are on the two given dates. Undefined if there are none. */
function history (j, start, end, yesterday) {
  const days = new Map()
  const put = (day, value) => {
    if ((days.get(day) ?? value) !== value || day < 1) return false
    return days.set(day, value)
  }
  const fits = (!start || (put(start - 1, 0) && put(start, 1))) && (!end || (put(end - 1, 1) && put(end, 0))) && (j === 1 || put(j - 1, yesterday))
  return fits ? days : undefined
}

function library (given) {
  const { j } = given
  const heating = history(j, given.j_debut_ch_1, given.j_fin_ch_1, given.Aut_ch_pro_1)
  const cooling = history(j, given.j_debut_fr_1, given.j_fin_fr_1, given.Aut_fr_pro_1)
  if (!heating || !cooling) return undefined
  const season = new SeasonAuthorizationThB({ areaM2: 100, heatingSetpointC: 19, coolingSetpointC: 26, nbHOccRef: 100, runningMeanC: Array(365).fill(0) })
  const sorted = (days, today) => new Map([...days.set(j, today)].sort(([a], [b]) => a - b))
  season.autChByDay = sorted(heating, given.Aut_ch_pro)
  season.autFrByDay = sorted(cooling, given.Aut_fr_pro)
  const { heatingStartDay = 0, heatingEndDay = 0, coolingStartDay = 0, coolingEndDay = 0 } = season.getSeasonDates()
  return { j_debut_ch: heatingStartDay, j_fin_ch: heatingEndDay, j_debut_fr: coolingStartDay, j_fin_fr: coolingEndDay }
}

describe('the dates of the seasons', () => {
  // The library reads its dates from a year of permissions. Random dates that no year can have are left out.
  const possible = cases.filter(item => item.expect !== 'refused' && !item.readings && library(item.given))
  it('compares the cases chosen for a reason', () => expect(possible.length).toBeGreaterThanOrEqual(8))
  it.each(possible)('agrees on $id', ({ given, expect: wanted }) => expect(library(given)).toEqual(wanted))
})
