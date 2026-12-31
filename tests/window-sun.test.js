// Our own hypothesis on the solar factor of windows outside the adaptive comfort period, in DH (AMB-541). The house is invented.
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, simulate, siteOf, teachingClimate, withComfortProfile } from 'libthbce2020'
import { rulesOfProfile } from '../dist/method/simulation/official-differences.js'
import { compareDh } from '../fast/bridge/test/compare-dh.js'

const rule = 'hypotheses:window-sun', climate = teachingClimate(siteOf(exampleHouse('electric')))
/** Every window lets in a quarter more short-wave sun in winter, as one below an overhang can, and no more of the rest. */
const saved = (() => {
  const own = declaration(compile(exampleHouse('electric'), climate))
  for (const window of own.building.envelope.windows) window.assembledSolarFactors = { c: { sw1: 0.5, sw2: 0.08, sw3: 0 }, e: { sw1: 0.4, sw2: 0.08, sw3: 0 } }
  return own
})()
const study = profile => withComfortProfile(compileDeclaration(globalThis.structuredClone(saved), climate), profile)
const hoursOf = async profile => (await simulate(study(profile), { indicators: ['dh'], hours: 'all' })).hours.comfort

describe('sun through windows in DH (Eq. 224)', () => {
  it('takes the factor of winter outside the adaptive comfort period, and that of summer in it', async () => {
    const [published, compared] = [await hoursOf('published'), await hoursOf(rule)]
    let summer = 0, winter = 0
    published.forEach((hour, i) => {
      const before = hour.solar.fs1W, now = compared[i].solar.fs1W
      // Where the shutters stand the same.
      if (before < 1 || JSON.stringify(hour.bays.map(bay => bay.shade?.rprot)) !== JSON.stringify(compared[i].bays.map(bay => bay.shade?.rprot))) return
      expect(now / before, `hour ${hour.hour}`).toBeCloseTo(hour.adaptiveComfortPeriod ? 1 : 0.5 / 0.4, 9)
      if (hour.adaptiveComfortPeriod) summer++
      else winter++
    })
    expect(Math.min(summer, winter)).toBeGreaterThan(1000)
  }, 60000)

  it('belongs to the closest DH, and changes nothing where both factors are the same', async () => {
    expect(rulesOfProfile('dh', 'closest')).toContain('WINDOW_FACTORS_BY_SEASON')
    const same = globalThis.structuredClone(saved)
    for (const { assembledSolarFactors: factors } of same.building.envelope.windows) factors.c = { ...factors.e }
    const [published, compared] = await Promise.all(['published', rule].map(profile =>
      simulate(withComfortProfile(compileDeclaration(globalThis.structuredClone(same), climate), profile), { indicators: ['dh'] })))
    expect(compared.dh.value).toBe(published.dh.value)
  }, 60000)

  it('is the same in the fast calculation', async () => {
    // One after the other at the same place: what is kept of one rule may not count for the next.
    for (const profile of ['published', rule, 'closest', 'published']) {
      const found = await compareDh(study(profile), 1e-6)
      expect(found.library ?? found.refused).toBeUndefined()
      expect(found.first, profile).toBeUndefined()
    }
  }, 60000)
})
