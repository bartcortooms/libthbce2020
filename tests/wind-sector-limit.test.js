// Our own hypothesis on a window that stands exactly on the limit of two wind sectors (AMB-520, issue 500). All values are invented.
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, simulate, siteOf, teachingClimate, withBbioProfile, withComfortProfile, withEnergyProfile } from 'libthbce2020'
import { computeSors } from '../dist/method/core/ventilation/bay-opening.js'
import { rulesOfProfile } from '../dist/method/simulation/official-differences.js'
import { compare } from '../fast/bridge/test/compare.js'
import { compareCep } from '../fast/bridge/test/compare-cep.js'
import { compareDh } from '../fast/bridge/test/compare-dh.js'
import { turnWindows } from './turned-windows.js'

const rule = 'hypotheses:wind-sector-limit', climate = teachingClimate(siteOf(exampleHouse('electric')))
const electric = () => declaration(compile(exampleHouse('electric'), climate))
const profiled = { bbio: withBbioProfile, dh: withComfortProfile, cep: withEnergyProfile }
const study = (saved, key, profile) => profiled[key](compileDeclaration(globalThis.structuredClone(saved), climate), profile)
const figure = async (...asked) => (await simulate(study(...asked), { indicators: [asked[1]] }))[asked[1]].value

describe('the area that air crosses (Eqs. 252 and 253)', () => {
  // Windows of 1, 1, 2, 1 and 3 m² that are open, so 8 m² in all. One sector of a m² gives 1 / √(1/a² + 1/(8−a)²), and Sors is a quarter of the sum.
  const areas = [1, 1, 2, 1, 3], sors = (directions, before) => computeSors(directions.map((azimuthDeg, i) => ({ azimuthDeg, tiltDeg: 90, areaM2: areas[i] })), before)
  const of = (...sectors) => sectors.reduce((sum, a) => sum + 1 / Math.sqrt(1 / a ** 2 + 1 / (8 - a) ** 2), 0) / 4
  const directions = [75, 165, 255, 270, 345]

  it('has the values that were worked out by hand', () => {
    // 7/√50, 12/√40, 15/√34 and 16/√32 for sectors of 1, 2, 3 and 4 m².
    expect(of(1, 1, 3, 3)).toBeCloseTo((2 * 0.9899495 + 2 * 2.5724788) / 4, 7)
    expect(of(1, 1, 2, 4)).toBeCloseTo((2 * 0.9899495 + 1.8973666 + 2.8284271) / 4, 7)
  })

  it.each([['the grid that is turned by 45°', 0], ['the grid of north, east, south and west', 45], ['the first grid, a quarter turn on', 90], ['the second grid, past the north', 315]])('puts a window on a limit of %s in one sector or the other', (_, turn) => {
    const turned = directions.map(direction => direction + turn)
    // By the text 270° goes with 345°: 1, 1, 2 and 4 m². The other grid has 1, 1, 3 and 3, which is more, and the smaller one counts.
    expect(sors(turned)).toBeCloseTo(of(1, 1, 2, 4), 12)
    // By the rule it goes with 255°: 1, 1, 3 and 3 m² in both grids.
    expect(sors(turned, true)).toBeCloseTo(of(1, 1, 3, 3), 12)
  })

  it('takes a calculated angle beside the limit as one on it', () => {
    for (const almost of [269.99999, 270 - 1e-12, 270 + 1e-12, 270.00001]) expect(sors(directions.with(3, almost), true), String(almost)).toBeCloseTo(of(1, 1, 3, 3), 12)
    expect(sors(directions.with(3, 270.01), true)).toBeCloseTo(of(1, 1, 2, 4), 12)
  })

  it.each([false, true])('has 0 and 360° in the same place in both grids (limits turned round: %s)', before => {
    for (const turn of [90, 45]) for (const past of [0, 1e-5, -1e-5]) {
      const found = [-360, 0, 360].map(circle => sors(directions.map(direction => direction + turn + circle + past), before))
      expect(found[0]).toBe(found[1])
      expect(found[2]).toBe(found[1])
    }
  })

  it('does not change where all façades stand at right angles', () => {
    for (const turn of [0, 45, 90, 20]) {
      const square = [0, 90, 180, 270, 90].map(direction => direction + turn)
      // The very same, because a last digit can grow in a year.
      expect(sors(square, true)).toBe(sors(square))
    }
  })
})

describe('a year with the rule', () => {
  it.each(['bbio', 'dh', 'cep'])('changes %s of a house with such a window, and not of one at right angles', async key => {
    expect(rulesOfProfile(key, 'closest')).toContain('WIND_SECTOR_LIMIT')
    const turned = turnWindows(electric()), [published, compared] = [await figure(turned, key, 'published'), await figure(turned, key, rule)]
    expect(Math.abs(compared - published)).toBeGreaterThan(1e-4)
    expect(await figure(electric(), key, rule)).toBe(await figure(electric(), key, 'published'))
  }, 120000)

  // 90.00001 and 89.99999 from the south are the 270° of the west with the last digits of a calculation.
  // 180 from the south is the north, at 0 and at 360°. The Bbio tries every angle; one engine opens the windows of all three.
  it.each([90, 90.00001, 89.99999, 180, 180.00001, 179.99999, 0, 360])('is the same in the fast calculation, with a window at %s° from the south', async direction => {
    const turned = turnWindows(electric(), direction)
    const figures = [['bbio', compare, 1e-7], ['dh', compareDh, 1e-6], ['cep', compareCep, 1e-6]].slice(0, [90, 0].includes(direction) ? 3 : 1)
    for (const profile of ['published', 'closest']) for (const [key, run, tolerance] of figures) {
      const found = await run(study(turned, key, profile), tolerance)
      expect(found.library ?? found.refused, key).toBeUndefined()
      expect(found.first, `${key}, ${profile}`).toBeUndefined()
    }
  }, 240000)
})
