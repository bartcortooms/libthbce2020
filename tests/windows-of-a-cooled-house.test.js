// AMB-077: the windows of a cooled group stay shut in its own cooling season (Annexe III p. 255), which starts and ends at 9 h (pp. 80, 82 and 86 to 93).
import { expect, it, vi } from 'vitest'
import { compile, exampleFloorCooling, simulate, siteOf, teachingClimate } from '../dist/index.js'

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
  const house = exampleFloorCooling()
  const { hours } = await simulate(compile(house, teachingClimate(siteOf(house))), { indicators: ['cep'], hours: 'all' })
  const machine = hours.energy.map(({ coolingAuthorized }) => coolingAuthorized), windows = asked.map(({ inSeason }) => inSeason)
  expect(windows).toHaveLength(8760)
  // 9 h in summer is 7 h UTC, so the day of the machine begins 17 hours later.
  expect(machine.indexOf(true) - windows.indexOf(true)).toBe(17)
  // The season ends on 29 October, when 9 h is 8 h UTC again.
  expect(machine.lastIndexOf(true) - windows.lastIndexOf(true)).toBe(16)
  expect(asked.filter(({ inSeason, openM2 }) => inSeason && openM2 > 0)).toEqual([])
  expect(asked.some(({ openM2 }) => openM2 > 0)).toBe(true)
}, 60000)
