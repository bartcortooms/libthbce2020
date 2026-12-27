// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { iterationAtLegalHourOfYear } from '../dist/method/core/calendar/conventional-calendar.js'
import { SeasonAuthorizationThB } from '../dist/method/core/seasonal/season-authorization-thb.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/season-running-sums.json', import.meta.url), 'utf8'))

/**
 * The library keeps every hour of the year and works out the sums itself. So the state it would have reached is written into it, with
 * the total of each day in one hour of that day, and only its own steps for day j are run.
 */
function library (given) {
  const { j } = given
  const season = new SeasonAuthorizationThB({ areaM2: given.A_gr, heatingSetpointC: 19, coolingSetpointC: 26, nbHOccRef: 100, runningMeanC: Array(365).fill(0) })
  const permission = new Map(given.age.map((age, i) => [j - 1 - age, given.Aut_ch_pro[i]]))
  given.age.forEach((age, i) => {
    const hour = iterationAtLegalHourOfYear(24 * (j - 2 - age) + 9) + 5
    season.iocc[hour] = given.Nb_h_occ_jour[i]
    season.dhCh[hour] = given.DH_ch_jour[i]
    season.dhFr[hour] = given.DH_fr_jour[i]
    season.qCh[hour] = given.B_ch_jour[i]
    season.qFr[hour] = given.B_fr_jour[i]
  })
  const days = [...permission.keys()].sort((a, b) => a - b)
  const changes = days.filter(day => permission.has(day - 1) && permission.get(day - 1) !== permission.get(day))
  const last = value => changes.filter(day => permission.get(day) === value).at(-1)
  season.autCh = permission.get(j - 1) ?? 1
  season.chStopDay = last(0)
  season.chRestartDay = given.Nb_redemarrage_1 > 0 ? last(1) : undefined
  season.nbRedemarrage = given.Nb_redemarrage_1
  season.mgBch = given.MG_bch_1
  season.mgBchNbHours = given.Nb_h_total_somme_ch_1
  season.mgBchInitialized = j > 57
  season.updateMgDhCh(j)
  season.updateMgDhFr(j)
  season.updateMgBch(j)
  season.updateMgBfr(j)
  return season
}

const near = (found, wanted) => expect(Math.abs(found - wanted)).toBeLessThan(1e-8 * Math.max(1, Math.abs(wanted)))
const done = cases.filter(({ expect: wanted, readings }) => wanted !== 'refused' && !readings)

describe('the sums behind the seasons', () => {
  it.each(done.filter(({ expect: wanted }) => wanted.Nb_h_total_somme_ch > 0))('agrees on the mean heating need of $id', ({ given, expect: wanted }) => {
    const { mgBch, mgBchNbHours } = library(given)
    near(mgBch, wanted.MG_bch)
    expect(mgBchNbHours).toBe(wanted.Nb_h_total_somme_ch)
  })

  it.each(done.filter(({ expect: wanted }) => wanted.Nb_h_total_somme_fr > 0))('agrees on the mean cooling need of $id', ({ given, expect: wanted }) => {
    near(library(given).mgBfr, wanted.MG_bfr)
  })

  it.each(done.filter(({ given }) => given.j >= 253))('agrees on the cold sum in autumn of $id', ({ given, expect: wanted }) => {
    // On its first day the library starts the sum anew. After that it counts back from day 253.
    const found = library(given)
    near(found.mgDhCh, wanted.MG_dh_ch)
    near(found.nbHOccSommeCh, wanted.Nb_h_occ_somme_ch)
  })

  // The library starts the warm sum with one day and lets it grow until day 35, so both are equal from then on.
  it.each(done.filter(({ given, expect: wanted }) => given.j >= 35 && given.j <= 182 && wanted.MG_dh_fr !== undefined))('agrees on the warm sum of $id', ({ given, expect: wanted }) => {
    const found = library(given)
    near(found.mgDhFr, wanted.MG_dh_fr)
    near(found.nbHOccSommeFr, wanted.Nb_h_occ_somme_fr)
  })

  it('starts the cold sum one day earlier than the specification after a stop in spring', () => {
    const day = name => done.find(({ id }) => id === name)
    expect(day('day-after-the-stop').expect.Nb_j_integration_ch).toBe(0)
    const { given } = day('day-after-the-stop')
    expect(library(given).mgDhCh).toBe(given.DH_ch_jour[0])
  })
})
