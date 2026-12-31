// Our own hypothesis on the hour at which the season changes (AMB-542). The house is invented. 8 h UTC is 9 h by the clock in winter time and 10 h in summer time.
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, simulate, siteOf, teachingClimate, withBbioProfile, withComfortProfile, withEnergyProfile } from 'libthbce2020'
import { SeasonAuthorizationThB } from '../dist/method/core/seasonal/season-authorization-thb.js'
import { rulesOfProfile } from '../dist/method/simulation/official-differences.js'
import { compare } from '../fast/bridge/test/compare.js'
import { compareCep } from '../fast/bridge/test/compare-cep.js'
import { compareDh } from '../fast/bridge/test/compare-dh.js'

const rule = 'hypotheses:season-hour', climate = teachingClimate(siteOf(exampleHouse('electric')))
const electric = declaration(compile(exampleHouse('electric'), climate))
const profiled = { bbio: withBbioProfile, dh: withComfortProfile, cep: withEnergyProfile }
const study = (key, profile) => profiled[key](compileDeclaration(globalThis.structuredClone(electric), climate), profile)
/** The clock goes forward at 0 h UTC on day 80 and back at 0 h UTC on day 294 (§4.1.3.1). */
const summerTime = hour => hour >= 1896 && hour <= 7031

describe('the hour at which the season changes (§4.6.3)', () => {
  it.each(['bbio', 'dh'])('is 8 h UTC all year in %s, and 7 h UTC in summer time as published', async key => {
    const changes = async profile => {
      const { hours } = await simulate(study(key, profile), { indicators: [key], hours: 'all' })
      const seasons = key === 'dh' ? hours.comfort.map(({ season }) => season)
        : hours.bbio.map(({ groups: [group] }) => `${group.heatingAuthorized} ${group.coolingAuthorized}`)
      return seasons.flatMap((season, hour) => hour > 0 && season !== seasons[hour - 1] ? [hour] : [])
    }
    const [published, compared] = [await changes('published'), await changes(rule)]
    expect(published.map(hour => hour % 24)).toEqual(published.map(hour => summerTime(hour) ? 7 : 8))
    expect(compared.map(hour => hour % 24)).toEqual(compared.map(() => 8))
    // Three changes in summer time and one in winter time, on the same days.
    expect(published.map(summerTime)).toEqual([true, true, true, false])
    expect(compared.map(hour => Math.floor(hour / 24))).toEqual(published.map(hour => Math.floor(hour / 24)))
  }, 60000)

  it('ends the sums at that hour too', () => {
    // One hour at 67 °C: 41 °C·h above the limit of 26 °C, where 40 start the cooling. It is the hour from 7 to 8 h UTC on 1 May, 9 to 10 h by the clock.
    const hot = 120 * 24 + 7
    const start = seasonHour => {
      const season = new SeasonAuthorizationThB({ areaM2: 100, nbHOccRef: 168, heatingSetpointC: 19, coolingSetpointC: 26, runningMeanC: Array(365).fill(10), seasonHour })
      for (let iteration = 0; iteration < 8760; iteration++) {
        const { coolingAuthorized } = season.pushHour({ iteration, occupied: true, thetaOpZeroPowerC: iteration === hot ? 67 : 22, qSysChWh: 0, qSysFrWh: 0 })
        if (coolingAuthorized) return iteration + 1
      }
      return undefined
    }
    expect(start(undefined)).toBe(121 * 24 + 7)
    expect(start('OWN_HYPOTHESIS:SEASON_AT_8_UTC')).toBe(120 * 24 + 8)
  })
})

describe('a year with the rule', () => {
  it.each(['bbio', 'dh', 'cep'])('belongs to the closest %s', key => expect(rulesOfProfile(key, 'closest')).toContain('SEASON_AT_8_UTC'))

  it.each([['bbio', compare, 1e-7], ['dh', compareDh, 1e-6], ['cep', compareCep, 1e-6]])('is the same in the fast calculation of the %s', async (key, run, tolerance) => {
    for (const profile of [rule, 'closest']) {
      const found = await run(study(key, profile), tolerance)
      expect(found.library ?? found.refused).toBeUndefined()
      expect(found.first, profile).toBeUndefined()
    }
  }, 120000)
})
