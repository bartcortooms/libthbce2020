// AMB-164: hours in which a generation does not meet its demand (Eqs. 1059–1061, p. 688).
import { describe, expect, it } from 'vitest'
import { compile, exampleCombi, exampleHouse, siteOf, teachingClimate } from 'libthbce2020'
import { weatherFor } from '../dist/climate.js'
import { planOf } from '../dist/study.js'
import { evaluateComposedResidential } from '../dist/method/authoring/residential-composed-evaluation.js'
import { countUndersizedHours, undersizingOf } from '../dist/method/core/generation/undersized-hours.js'

const climate = teachingClimate(siteOf(exampleHouse('electric')))
async function yearOf(house) {
  const { request, plan } = planOf(compile(house, climate))
  const result = await evaluateComposedResidential({ ...request, requestedIndicators: ['FINAL_ENERGY'] }, weatherFor(climate),
    { source: 'LIBRARY', packageVersion: 'test' }, plan)
  return result.finalEnergy.value.hourly
}
const counts = hour => [hour.undersizing.heating.consecutiveHours, hour.undersizing.ecs.consecutiveHours]
const isShort = (hour, service) => hour.services[service].remainingEnergy > 0

describe('hours in a row in which the demand is not met', () => {
  it('counts heating and hot water together, and starts again after a restart', () => {
    // Four hours without enough heat, then four without enough hot water: eight in a row, so a warning from the seventh.
    // Two separate counts would stay at four. Heating restarts in the ninth hour, and the tenth is the first of a new row.
    const hours = [...Array(4).fill([[90, 0], false]), ...Array(4).fill([[0, 50], false]), [[90, 50], true], [[90, 0], false], [[0, 0], false]]
    let count = 0
    const found = hours.map(([unmet, restarts]) => (count = countUndersizedHours(count, unmet, restarts)))
    expect(found).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 0])
    expect(found.map(hour => undersizingOf(hour).shortThresholdExceeded)).toEqual([...Array(6).fill(false), true, true, false, false, false])
    expect([72, 73].map(hour => undersizingOf(hour).longThresholdExceeded)).toEqual([false, true])
  })

  it('has one count for a boiler that is too small for the house and its hot water', async () => {
    const house = exampleCombi()
    const boiler = house.installation.sharedGasHeatingInstallation.generator
    boiler.nominalPower = 1260
    boiler.intermediatePower = 378
    const year = await yearOf(house)
    for (const [i, hour] of year.entries()) {
      const isCounted = hour.restartHeatingTarget === 0 && (isShort(hour, 'heating') || isShort(hour, 'ecs'))
      const count = isCounted ? (i === 0 ? 0 : counts(year[i - 1])[0]) + 1 : 0
      expect(counts(hour)).toEqual([count, count])
    }
    expect(year.some(hour => hour.restartHeatingTarget !== 0 && isShort(hour, 'heating'))).toBe(true)
    expect(year.some(hour => hour.undersizing.ecs.longThresholdExceeded)).toBe(true)
  })

  it('leaves out the hot water that a small tank did not deliver', async () => {
    const house = exampleHouse('air-water')
    house.installation.tank.volume = 20
    const year = await yearOf(house)
    const short = year.filter(hour => isShort(hour, 'ecs') && !isShort(hour, 'heating'))
    expect(short.length).toBeGreaterThan(0)
    for (const hour of short) expect(counts(hour)).toEqual([0, 0])
  })
})
