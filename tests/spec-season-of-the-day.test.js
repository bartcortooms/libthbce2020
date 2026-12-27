// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { iterationAtLegalHourOfYear } from '../dist/method/core/calendar/conventional-calendar.js'
import { SeasonAuthorizationThB } from '../dist/method/core/seasonal/season-authorization-thb.js'
import { SeasonAuthorizationThD } from '../dist/method/core/seasonal/season-authorization-thd.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/season-of-the-day.json', import.meta.url), 'utf8'))

function empty (given) {
  if (given.calculation !== 'Th-D') {
    return new SeasonAuthorizationThB({ areaM2: 100, heatingSetpointC: 19, coolingSetpointC: 26, nbHOccRef: given.Nb_h_occ_ref, runningMeanC: Array(365).fill(0) })
  }
  const hour = { adaptivePeriod: given.is_confort_adaptatif === 1, heatingSetpointC: 19, coolingSetpointC: 26 }
  return new SeasonAuthorizationThD({ topology: 'ISOLATED_DIRECT_ELECTRIC_GROUP', areaM2: 100, nbHOccRef: given.Nb_h_occ_ref, hourlyControls: Array(8760).fill(hour), runningMeanC: Array(365).fill(0) })
}

/** The library works out the sums itself. So the sums of a case are written into it, and only its two decisions for day j are run. */
function library (given) {
  const season = empty(given)
  const { j } = given
  Object.assign(season, {
    lastPushedHour: iterationAtLegalHourOfYear(Math.min(24 * (j - 1) + 8, 8759)),
    autCh: given.Aut_ch_pro_1,
    autFr: given.Aut_fr_pro_1,
    mgDhCh: given.MG_dh_ch,
    nbHOccSommeCh: given.Nb_h_occ_somme_ch,
    mgDhFr: given.MG_dh_fr,
    mgDhFrStarted: true,
    nbHOccSommeFr: given.Nb_h_occ_somme_fr,
    mgBch: given.MG_bch,
    mgBfr: given.MG_bfr,
    nbRedemarrage: given.Nb_redemarrage_1,
    // Outside Th-B the restart waits for the day after the equipment has stopped.
    chStopDay: given.Aut_ch_eff_1 === 1 && given.calculation === 'Th-C' ? j : j - 10
  })
  for (let day = 1; day <= 7; day++) season.autChByDay.set(j - day, day <= given.jours_ch ? 1 : 0)
  season.decideHeating(j)
  season.decideCooling(j)
  const { heatingAuthorized, coolingAuthorized, seasonType } = season.getAuthorization()
  return { Aut_ch_pro: Number(heatingAuthorized), Aut_fr_pro: Number(coolingAuthorized), Saison_gr: seasonType, Nb_redemarrage: season.nbRedemarrage }
}

describe('the season of a day', () => {
  // The library has no group without a cooling system in Th-B, and in Th-D none whose generator is shared.
  const same = ({ given }) => given.Nb_h_occ_ref > 0 && (given.i_clim === 1 || given.calculation === 'Th-D') &&
    !(given.calculation === 'Th-D' && given.Aut_ch_eff_1 !== given.Aut_ch_pro_1)
  // In Th-D every group of the library has the cooling season (AMB-088, the reading `every-group` of the question
  // cooling-season-in-summer-comfort). A case that uses another reading is compared for the heating alone.
  const cooled = ({ given, readings = {}, intermediate = {} }) => given.calculation !== 'Th-D' ||
    ['as-in-the-project', 'every-group'].includes(readings['cooling-season-in-summer-comfort']) || intermediate.climatise === 1
  const read = ({ readings = {} }) => Object.keys(readings).every(key => key === 'cooling-season-in-summer-comfort')
  for (const item of cases.filter(found => found.expect !== 'refused' && read(found) && same(found))) {
    const { id, given, expect: { Aut_ch_pro, Nb_redemarrage, ...season } } = item
    it(`agrees on ${id}`, () => expect(library(given)).toMatchObject({ Aut_ch_pro, Nb_redemarrage, ...(cooled(item) ? season : {}) }))
  }

  it('refuses a zone where nobody ever is, for the whole year, where the specification gives a result', () => {
    const { given, expect: wanted } = cases.find(({ id }) => id === 'nobody-ever-there-spring')
    expect(wanted.Aut_ch_pro).toBe(0)
    expect(() => library(given)).toThrow('nbHOccRef')
  })
})
