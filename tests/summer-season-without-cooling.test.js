// Our own hypothesis SUMMER_SEASON_WITHOUT_COOLING (AMB-088): in the Cep a home without cooling has the cooling season of Annexe III §4.6.3.2, as in the DH. The house is invented.
import { expect, it, vi } from 'vitest'
import { compile, exampleHouse, simulate, siteOf, teachingClimate, withEnergyProfile } from '../dist/index.js'
import { rulesOfProfile } from '../dist/method/simulation/official-differences.js'
import { SeasonType } from '../dist/method/core/seasonal/types.js'
import { thcBayHeatingSeasonWithoutCooling } from '../dist/method/simulation/residential-thc-hour.js'
import { ResidentialThCSeason } from '../dist/method/simulation/thc-hourly-controls.js'

/** The first and the last hour of the own cooling season, by day of the year from 1, and the energy for cooling. */
async function summerOf(profile) {
  const house = exampleHouse('electric'), seasons = [], append = ResidentialThCSeason.prototype.append
  const watched = vi.spyOn(ResidentialThCSeason.prototype, 'append').mockImplementation(function (record) {
    append.call(this, record)
    seasons[record.iteration + 1] = this.getAuthorization().coolingAuthorized
  })
  const { finalEnergy } = await simulate(withEnergyProfile(compile(house, teachingClimate(siteOf(house))), profile), { indicators: ['cep', 'finalEnergy'] })
  watched.mockRestore()
  return { seasons, cooling: finalEnergy.detail.annual.electricity.consumed.cooling ?? 0 }
}
const dayOf = hour => Math.floor(hour / 24) + 1

it('gives a home without cooling the season of equations 87 to 90, in which nothing cools', async () => {
  const [published, compared] = [await summerOf('published'), await summerOf('hypotheses:summer-season')]
  // P. 90: without cooling there is no season all year.
  expect(published.seasons).not.toContain(true)
  // Eq. 89: days 183 to 245 always belong to it. Eq. 90: it ends on day 246, because the need for cold is zero. Both at 9 h legal time, 7 h UTC in summer.
  const { seasons } = compared, first = seasons.indexOf(true), last = seasons.lastIndexOf(true) + 1
  expect(first).toBeLessThanOrEqual(182 * 24 + 7)
  expect(dayOf(first)).toBeGreaterThanOrEqual(8)
  expect([dayOf(last), last % 24, first % 24]).toEqual([246, 7, 7])
  expect(seasons.slice(first, last)).not.toContain(false)
  expect(compared.cooling).toBe(published.cooling)
}, 60000)

it('leaves the windows as they are while the heating runs', () => {
  // Heating and the summer season together, season 4 of table 11. Eqs. 242 and 243: people without cooling wait for 1 °C above the setpoint, as in every heating season.
  const both = { heatingAuthorized: true, coolingAuthorized: true, seasonType: SeasonType.MIXED }
  expect([false, true].map(cooled => thcBayHeatingSeasonWithoutCooling(both, cooled))).toEqual([true, false])
})

it('belongs to the closest Cep and to no other figure', () => {
  expect(rulesOfProfile('cep', 'closest')).toContain('SUMMER_SEASON_WITHOUT_COOLING')
  for (const key of ['bbio', 'dh']) expect(rulesOfProfile(key, 'closest')).not.toContain('SUMMER_SEASON_WITHOUT_COOLING')
})
