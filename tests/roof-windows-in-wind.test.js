// Our own hypothesis on the wind at windows below 60° (AMB-622, issue 565). All values are invented.
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, simulate, siteOf, teachingClimate, withBbioProfile, withComfortProfile } from 'libthbce2020'
import { computeSors } from '../dist/method/core/ventilation/bay-opening.js'
import { rulesOfProfile } from '../dist/method/simulation/official-differences.js'
import { compare } from '../fast/bridge/test/compare.js'
import { compareDh } from '../fast/bridge/test/compare-dh.js'
import { windowsInRoof } from './turned-windows.js'

const rule = 'hypotheses:roof-windows-in-wind', climate = teachingClimate(siteOf(exampleHouse('electric')))
const electric = () => declaration(compile(exampleHouse('electric'), climate))
const profiled = { bbio: withBbioProfile, dh: withComfortProfile }
const study = (saved, key, profile) => profiled[key](compileDeclaration(globalThis.structuredClone(saved), climate), profile)
const figure = async (...asked) => (await simulate(study(...asked), { indicators: [asked[1]] }))[asked[1]].value

describe('the area that air crosses (Eqs. 252 and 253)', () => {
  // 2 m² in the south façade, 1 m² in the north façade and 3 m² in the roof, all open. The directions count from the north.
  const sors = (azimuthDeg, tiltDeg, roofs) => computeSors([{ azimuthDeg: 180, tiltDeg: 90, areaM2: 2 }, { azimuthDeg: 0, tiltDeg: 90, areaM2: 1 }, { azimuthDeg, tiltDeg, areaM2: 3 }], false, roofs)
  const of = (...sectors) => sectors.reduce((sum, a) => sum + 1 / Math.sqrt(1 / a ** 2 + 1 / (6 - a) ** 2), 0) / 4

  it('leaves a window below 60° out of the sectors, as published', () => {
    // 8/√20 and 5/√26 for sectors of 2 and 1 m² of the 6.
    expect(of(2, 1)).toBeCloseTo((1.7888544 + 0.9805807) / 4, 7)
    for (const tilt of [0, 45, 59.9]) expect(sors(180, tilt)).toBeCloseTo(of(2, 1), 12)
  })

  it('puts it in the sector of its direction with the rule', () => {
    // To the south there are 5 m² then, to the north 4, and to the east a sector of its own.
    for (const tilt of [0, 45, 59.9]) {
      expect(sors(180, tilt, true)).toBeCloseTo(of(5, 1), 12)
      expect(sors(0, tilt, true)).toBeCloseTo(of(2, 4), 12)
      expect(sors(90, tilt, true)).toBeCloseTo(of(2, 1, 3), 12)
    }
  })

  it('has no sector for a flat window without a direction, and asks for one from 60°', () => {
    expect(sors(undefined, 0, true)).toBe(sors(undefined, 0))
    expect(() => sors(undefined, 60, true)).toThrow(/azimuth/)
  })

  it('does not change a window from 60°', () => {
    for (const tilt of [60, 90]) expect(sors(90, tilt, true)).toBe(sors(90, tilt))
  })
})

// tests/fast-cep.test.js has a year of the Cep, with a window in a sloping roof.
describe('a year with the rule', () => {
  it.each([['bbio', compare, 1e-7], ['dh', compareDh, 1e-6]])('changes %s of a house with roof windows, and is the same in the fast calculation', async (key, run, tolerance) => {
    expect(rulesOfProfile(key, 'closest')).toContain('ROOF_WINDOWS_IN_WIND_SECTORS')
    const house = windowsInRoof(electric())
    expect(Math.abs(await figure(house, key, rule) - await figure(house, key, 'published'))).toBeGreaterThan(1e-4)
    // The direction of a flat window counts with the rule alone, and one without a direction has no sector.
    for (const [ofFlat, profile] of [[0, rule], ['H', rule], [0, 'published']]) {
      const found = await run(study(windowsInRoof(electric(), ofFlat), key, profile), tolerance)
      expect(found.library ?? found.refused, key).toBeUndefined()
      expect(found.first, `${key}, ${ofFlat}, ${profile}`).toBeUndefined()
    }
  }, 240000)

  it('does not change a house without roof windows, nor the published result by the direction of a flat window', async () => {
    expect(await figure(electric(), 'bbio', rule)).toBe(await figure(electric(), 'bbio', 'published'))
    expect(await figure(windowsInRoof(electric(), 90), 'bbio', 'published')).toBeCloseTo(await figure(windowsInRoof(electric(), 'H'), 'bbio', 'published'), 9)
  }, 120000)
})
