// AMB-077: the windows of a cooled group stay shut in its own cooling season (Annexe III p. 255), which starts and ends at 9 h (pp. 80, 82 and 86 to 93).
import { expect, it, vi } from 'vitest'
import { compile, exampleFloorCooling, simulate, siteOf, teachingClimate, withEnergyProfile } from '../dist/index.js'
import { runningMeanByDay } from '../dist/method/core/climate/running-mean.js'
import { ResidentialThCSeason } from '../dist/method/simulation/thc-hourly-controls.js'

const { asked } = vi.hoisted(() => ({ asked: [] }))
vi.mock('../dist/method/core/ventilation/dh-bay-opening.js', async original => {
  const real = await original()
  return { ...real, prepareThCBayOpenings: (...given) => {
    const windows = real.prepareThCBayOpenings(...given)
    return windows && { ...windows, advance: input => {
      const found = windows.advance(input)
      asked[input.endHour - 1] = { inSeason: input.inCoolingSeason, openM2: found.totalOpeningArea }
      return found
    } }
  } }
})

it('shuts them from 9 h on the first day of the season to 9 h on the last, while the machine follows at midnight', async () => {
  const house = exampleFloorCooling(), climate = teachingClimate(siteOf(house)), rooms = vi.spyOn(ResidentialThCSeason.prototype, 'append')
  const { hours } = await simulate(withEnergyProfile(compile(house, climate), 'hypotheses:cooling-start'), { indicators: ['cep'], hours: 'all' })
  const machine = hours.energy.map(({ coolingAuthorized }) => coolingAuthorized), windows = asked.map(({ inSeason }) => inSeason)
  expect(windows).toHaveLength(8760)
  // 9 h in summer is 7 h UTC, so the day of the machine begins 17 hours later.
  expect(machine.indexOf(true) - windows.indexOf(true)).toBe(17)
  // The season ends on 29 October, when 9 h is 8 h UTC again.
  expect(machine.lastIndexOf(true) - windows.lastIndexOf(true)).toBe(16)
  expect(asked.filter(({ inSeason, openM2 }) => inSeason && openM2 > 0)).toEqual([])
  expect(asked.some(({ openM2 }) => openM2 > 0)).toBe(true)

  // The day itself, by our hypothesis COOLING_START_THRESHOLD (AMB-590), from the temperatures of the rooms. A reference week
  // has 132 hours with somebody home. The text gives another day here.
  const seen = rooms.mock.calls.map(([record]) => record)
  const limits = runningMeanByDay(Array.from({ length: 8760 }, (_, i) => climate.hour('Th-BC', i).outdoorC), 0).map(mean => Math.max(26, 0.33 * mean + 20.8))
  const firstDay = (days, limit, back) => {
    for (let day = 8; day < 183; day++) {
      const end = 24 * (day - 1) + (day >= 86 ? 7 : 8), home = seen.slice(Math.max(1, end - 24 * days), end).filter(({ occupied }) => occupied)
      const sum = home.reduce((total, { iteration }) => total + Math.max(0, seen[iteration - back].thetaOpZeroPowerC - limits[Math.floor(iteration / 24)]), 0)
      if (sum >= limit(home.length)) return day
    }
    return 183
  }
  const day = firstDay(27, n => 40 * Math.max(0.5, (n + 152) / 528), 1)
  expect(Math.floor(windows.indexOf(true) / 24) + 1).toBe(day)
  expect(firstDay(28, n => 40 * Math.max(0.5, n / 528), 0)).toBeLessThan(day)
}, 60000)
