// Our own hypothesis WINDOWS_WITH_BOTH_SEASONS (AMB-620): while heating is allowed windows have the limits of the heating season, also when cooling is allowed. The house is invented.
import { expect, it } from 'vitest'
import { bioclimaticDeclaration, compile, compileBioclimatic, exampleHouse, simulate, siteOf, teachingClimate, withBbioProfile } from '../dist/index.js'
import { rulesOfProfile } from '../dist/method/simulation/official-differences.js'
import { SeasonType } from '../dist/method/core/seasonal/types.js'
import { thcBayHeatingSeasonWithoutCooling, thcBayInCoolingSeason } from '../dist/method/simulation/residential-thc-hour.js'
import { climateOf } from '../fast/bridge/test/compare.js'
import { randomHouse } from '../fast/bridge/test/random-house.js'

it('opens windows in the Bbio as in the heating season for as long as heating is allowed', async () => {
  const example = exampleHouse('electric'), { house } = randomHouse(89, bioclimaticDeclaration(compile(example, teachingClimate(siteOf(example)))))
  const study = compileBioclimatic(house, await climateOf(house))
  /** What the windows do in the occupied hours with both seasons, beside the temperature that they follow, of the hour before. */
  const together = async profile => {
    const { hours } = await simulate(withBbioProfile(study, 'hypotheses:' + profile), { indicators: ['bbio'], hours: 'all' })
    return hours.bbio.flatMap(({ groups: [now] }, i, all) => i > 0 && now.occupied && now.heatingAuthorized && now.coolingAuthorized
      ? now.bays.filter(bay => bay.opening).map(({ opening: { cpr, rouv } }) => ({ cpr, rouv, before: all[i - 1].groups[0].operativeC })) : [])
  }
  const [text, compared] = [await together('windows-all-year'), await together('windows-all-year+windows-both-seasons')]
  // Table 42 for a quiet place: factor 1 outside the heating season and 0.3 in it, against burglars.
  expect(new Set(text.map(({ cpr }) => cpr))).toEqual(new Set([1]))
  expect(new Set(compared.map(({ cpr }) => cpr))).toEqual(new Set([0.3]))
  // Eq. 243 with 26 °C: windows in the heating season are shut at 24 °C and below. Outside it they open from 24 °C, and half of the people open them.
  for (const { rouv, before } of compared) if (before <= 24) expect(rouv).toBe(0)
  expect(compared.some(({ rouv }) => rouv > 0)).toBe(true)
  expect(Math.max(...compared.map(({ rouv }) => rouv))).toBeLessThanOrEqual(0.3)
  expect(Math.max(...text.map(({ rouv }) => rouv))).toBe(0.5)
}, 60000)

it('lets a cooled home open its windows in the Cep until the heating season is over', () => {
  const season = (heatingAuthorized, coolingAuthorized, seasonType) => ({ heatingAuthorized, coolingAuthorized, seasonType })
  const all = [season(true, false, SeasonType.HEATING), season(true, true, SeasonType.MIXED), season(false, true, SeasonType.COOLING), season(false, false, SeasonType.MID_SEASON)]
  const limits = rule => all.map(own => thcBayHeatingSeasonWithoutCooling(own, true, rule)), shut = (cooled, rule) => all.map(own => thcBayInCoolingSeason(own, cooled, rule))
  // Table 42 says « chauffage sans refroidissement », and p. 255 shuts the windows of a cooled building during its cooling season.
  expect([limits(false), shut(true, false)]).toEqual([[true, false, false, false], [false, true, true, false]])
  expect([limits(true), shut(true, true)]).toEqual([[true, true, false, false], [false, false, true, false]])
  // Without cooling nothing keeps them shut.
  expect([shut(false, false), shut(false, true)].flat()).not.toContain(true)
})

it('belongs to the closest Bbio and Cep, and not to the DH', () => {
  for (const key of ['bbio', 'cep']) expect(rulesOfProfile(key, 'closest')).toContain('WINDOWS_WITH_BOTH_SEASONS')
  expect(rulesOfProfile('dh', 'closest')).not.toContain('WINDOWS_WITH_BOTH_SEASONS')
})
