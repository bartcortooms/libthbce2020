// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateDhAdaptiveComfortClimate } from '../dist/method/indicators/dh/comfort-inputs.js'
import { SimulationMode } from '../dist/method/core/modes/types.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/running-mean-outdoor-temperature.json', import.meta.url), 'utf8'))
const KELVIN = 273.15

/** The library refuses temperatures outside −50 to 100 °C. */
const allowed = temperature => Math.min(100, Math.max(-50, temperature))

/**
 * Daily temperatures for the days before `yesterday` that bring the running mean from the 0 °C of day 1 to the value given for
 * the day before, or nothing if there are too few days. A day at 5 × wanted − 4 × present reaches a wanted value in one step.
 */
function daysBefore (j, wanted) {
  // The library refuses a year that never reaches 16 °C. A first day at 100 °C gives 20 °C on day 2.
  const temperatures = j > 20 ? [100] : []
  let mean = j > 20 ? 20 : 0
  while (temperatures.length < j - 2) {
    const temperature = allowed(5 * wanted - 4 * mean)
    temperatures.push(temperature)
    mean = 0.8 * mean + 0.2 * temperature
  }
  return Math.abs(mean - wanted) < 1e-12 ? temperatures : undefined
}

/** The library calculates a whole year from hourly temperatures. The rest of the year is hot. */
function library ({ j, T_e: yesterday, theta_rm_previous: before }) {
  const daily = j === 1 ? [] : [...daysBefore(j, before).map(temperature => Array(24).fill(temperature)), yesterday]
  while (daily.length < 365) daily.push(Array(24).fill(40))
  const hourlyWeather = daily.flat().map((temperature, hour) => ({ endHour: hour + 1, outdoorTemperature: temperature + KELVIN }))
  const { hourlyInputs } = calculateDhAdaptiveComfortClimate({ mode: SimulationMode.TH_D, temperatureBasis: 'SITE_CORRECTED', hourlyWeather })
  return hourlyInputs.slice(24 * (j - 1), 24 * j).map(hour => hour.rollingOutdoorTemperature - KELVIN)
}

/** It always takes 365 days of 24 hours, so a wrong day or a missing hour cannot be put to it. */
const canBeAsked = ({ id, given }) => !id.startsWith('refused') && (given.j === 1 || daysBefore(given.j, given.theta_rm_previous) !== undefined)

describe('the running mean of the outdoor temperature', () => {
  // The library follows the chosen readings. It is not compared with the other options.
  const asked = cases.filter(item => !item.readings && canBeAsked(item))

  it('compares most of the cases', () => expect(asked.length).toBeGreaterThan(20))

  for (const { id, given, expect: wanted } of asked) {
    it(`agrees on ${id}, in all 24 hours`, () => {
      const found = library(given)
      expect(found).toHaveLength(24)
      // The library works in kelvin, which costs a few digits.
      for (const value of found) expect(Math.abs(value - wanted.theta_rm)).toBeLessThan(absolute * Math.max(1, Math.abs(wanted.theta_rm)))
    })
  }
})
