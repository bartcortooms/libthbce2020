// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SimulationMode } from '../dist/method/core/modes/types.js'
import { calculateDhAdaptiveComfortClimate } from '../dist/method/indicators/dh/comfort-inputs.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/adaptive-comfort-period.json', import.meta.url), 'utf8'))
const KELVIN = 273.15

/** The running means in the order of the days. A list in the vectors can have any order. */
const inOrder = ({ j, theta_rm: means }) => j.map((day, index) => [day, means[index]]).sort((a, b) => a[0] - b[0]).map(pair => pair[1])

/**
 * The library starts from hourly temperatures, so weather is built that gives these running means: the day before a day must
 * have 5 × its mean − 4 × the mean before. A billionth of a degree is added, because rounding could otherwise bring an exact 16 °C below 16.
 */
function library (given) {
  const means = inOrder(given).map((mean, index) => index === 0 ? mean : mean + 1e-9)
  const daily = means.map((mean, index) => index < 364 ? 5 * means[index + 1] - 4 * mean : 0)
  const hourlyWeather = daily.flatMap(temperature => Array(24).fill(temperature + KELVIN))
    .map((outdoorTemperature, hour) => ({ endHour: hour + 1, outdoorTemperature }))
  const found = calculateDhAdaptiveComfortClimate({ mode: SimulationMode.TH_D, temperatureBasis: 'SITE_CORRECTED', hourlyWeather })
  return {
    premier_jour: found.firstAdaptiveUtcDay,
    dernier_jour: found.lastAdaptiveUtcDay,
    hours: found.hourlyInputs.map(hour => Number(hour.adaptiveComfortPeriod))
  }
}

describe('the adaptive comfort period', () => {
  // The library follows the chosen readings, except in a year without a warm day. It is not compared with the other options.
  // It numbers the days itself, so a missing or repeated day cannot be put to it. Its mean is always 0 °C on day 1.
  const asked = cases.filter(item => !item.readings && !item.id.startsWith('refused') && inOrder(item.given)[0] === 0)

  it('compares most of the cases', () => expect(asked.length).toBeGreaterThan(15))

  for (const { id, given, expect: wanted } of asked) {
    if (Math.max(...given.theta_rm) < 16) {
      it(`refuses ${id}, for which the specification gives an empty period`, () => {
        expect(Math.max(...wanted.is_confort_adaptatif)).toBe(0)
        expect(() => library(given)).toThrow(/no UTC day reaches/)
      })
    } else {
      it(`agrees on ${id}, in every hour`, () => {
        const found = library(given)
        expect([found.premier_jour, found.dernier_jour]).toEqual([wanted.premier_jour, wanted.dernier_jour])
        const marks = inOrder({ j: given.j, theta_rm: wanted.is_confort_adaptatif })
        expect(found.hours).toEqual(marks.flatMap(mark => Array(24).fill(mark)))
      })
    }
  }
})
