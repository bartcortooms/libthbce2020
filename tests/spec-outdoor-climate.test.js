// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyAltitudeCorrections, calculateAltitudeCorrection } from '../dist/method/core/climate/climate-data.js'
import { resolveSiteExteriorBaseTemperature } from '../dist/method/core/climate/site-base-temperature.js'
import { sourceTe0, validatedConventionalWeatherHour } from '../dist/method/core/climate/weather-source-boundary.js'
import { sourceWe0, sourceWe0ToHumidityRatio } from '../dist/method/core/climate/weather-humidity.js'
import { CVENT_LOCAL_WIND_CORRECTION } from '../dist/method/core/solar/gpm-constants.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/outdoor-climate.json', import.meta.url), 'utf8'))

/** The library's names for one hour of weather, and for the site. */
function library (given) {
  const correction = calculateAltitudeCorrection(given.Alt)
  const hour = applyAltitudeCorrections(validatedConventionalWeatherHour({
    hour: 0,
    temperature: sourceTe0(given.Te0, 'in a case'),
    humidityRatio: sourceWe0ToHumidityRatio(sourceWe0(given.we0)),
    coldWaterTemperature: given.Teau0,
    skyTemperature: given.T_eciel_0,
    directNormalRadiation: given.RdirnDn,
    diffuseHorizontalRadiation: given.Rdiff,
    windSpeed: given.Vent
  }), correction)
  const site = { department: given.departement, altitude: given.Alt }
  return {
    T_e: hour.temperature,
    theta_e: hour.temperature,
    theta_ext: hour.temperature,
    we: hour.humidityRatio,
    theta_cw: hour.coldWaterTemperature,
    theta_base_ext: resolveSiteExteriorBaseTemperature({ kind: 'SOURCE_DEPARTMENT_ALTITUDE' }, site).baseTemperature,
    I_Dn: hour.directNormalRadiation,
    I_di: hour.diffuseHorizontalRadiation,
    T_eciel: hour.skyTemperature,
    // The library multiplies where the wind is used, with this constant and no function of its own.
    V_ventc: hour.windSpeed * CVENT_LOCAL_WIND_CORRECTION
  }
}

/** Every case that the library must refuse, with the reason that it must give. Any other refusal fails. */
const refusals = {
  'refused-negative-humidity-in-the-file': /we0/,
  'refused-unknown-departement': /no printed department row for '20'/,
  // The library enforces every limit of Table 1. The specification calculates these three.
  'reader-alt-below-0': /altitude/i,
  'below-sea-level': /altitude/i,
  'beyond-the-limits-of-table-1': /Te0/
}

/** The library checks wind and sunlight where a weather file is read, before the functions that are called here. */
const checkedElsewhere = ['refused-negative-wind', 'refused-negative-direct-sunlight', 'refused-negative-diffuse-sunlight']

describe('the outdoor climate at the site', () => {
  // The library follows the chosen readings, except on the limits of Table 1. It is not compared with the other options.
  const chosen = cases.filter(item => !item.readings)

  it('has a refusal only where one is meant', () => {
    const refused = chosen.filter(item => item.expect === 'refused').map(item => item.id)
    expect(refused.filter(id => !(id in refusals) && !checkedElsewhere.includes(id))).toEqual([])
    expect(Object.keys(refusals).filter(id => !chosen.some(item => item.id === id))).toEqual([])
  })

  for (const { id, given, expect: wanted } of chosen.filter(item => !checkedElsewhere.includes(item.id))) {
    if (id in refusals) {
      it(`refuses ${id}`, () => expect(() => library(given)).toThrow(refusals[id]))
    } else {
      it(`agrees on ${id}`, () => {
        const found = library(given)
        expect(Object.keys(wanted).length).toBeGreaterThan(0)
        for (const [name, value] of Object.entries(wanted)) {
          expect(Math.abs(found[name] - value), name).toBeLessThan(absolute * Math.max(1, Math.abs(value)))
        }
      })
    }
  }
})
