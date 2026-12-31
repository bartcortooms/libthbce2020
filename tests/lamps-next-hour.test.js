// Our own hypothesis on the hour in which lamps warm the rooms (AMB-540). The house is invented: 76 m² and lamps of 68.4 W on a dark evening.
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, simulate, siteOf, teachingClimate, withBbioProfile, withComfortProfile, withEnergyProfile } from 'libthbce2020'
import { rulesOfProfile } from '../dist/method/simulation/official-differences.js'
import { compare } from '../fast/bridge/test/compare.js'
import { compareCep } from '../fast/bridge/test/compare-cep.js'
import { compareDh } from '../fast/bridge/test/compare-dh.js'

const rule = 'hypotheses:lamps-next-hour', climate = teachingClimate(siteOf(exampleHouse('electric')))
const electric = declaration(compile(exampleHouse('electric'), climate))
const profiled = { bbio: withBbioProfile, dh: withComfortProfile, cep: withEnergyProfile }
/** Heat of people, appliances and lamps to the air, W. */
const air = row => row.internalConvectiveW ?? row.flows.internalAirW
const study = (key, profile) => profiled[key](compileDeclaration(globalThis.structuredClone(electric), climate), profile)

describe('the evening of 1 January', () => {
  // Annexe III, chapter 15 and §7.1. 1.75 + 0.3 × (0.025 × 76 − 1.75) = 1.795 adults of 90 W, asleep 63 W. Appliances 5.7 W/m², at night 1.14 W/m².
  // Lamps 0.9 W/m². Half of all this goes to the air and half is radiation.
  const awake = 1.795 * 90 + 5.7 * 76, asleep = 1.795 * 63 + 1.14 * 76, lamps = 0.9 * 76
  // The lamps burn until 22 h by the clock. Then the people sleep.
  const evening = async (key, profile) => {
    const { hours } = await simulate(study(key, profile), { indicators: [key], hours: 'all' })
    return hours[key === 'dh' ? 'comfort' : key].slice(17, 25).map(hour => key === 'dh' ? hour : hour.groups[0])
  }

  it.each(['bbio', 'dh'])('gives the heat of the lamps an hour later in %s', async key => {
    const [published, compared] = [await evening(key, 'published'), await evening(key, rule)]
    const twice = (rows, values) => values.forEach((value, i) => expect(air(rows[i]) * 2, `row ${i}`).toBeCloseTo(value, 9))
    twice(published, [awake + lamps, awake + lamps, awake + lamps, awake + lamps, asleep, asleep])
    twice(compared, [awake + lamps, awake + lamps, awake + lamps, awake + lamps, asleep + lamps, asleep])
  }, 60000)
})

describe('a year with the rule', () => {
  it.each(['bbio', 'dh', 'cep'])('belongs to the closest %s', key => expect(rulesOfProfile(key, 'closest')).toContain('LAMPS_WARM_NEXT_HOUR'))

  it('keeps the electricity of the lamps', async () => {
    const run = async profile => (await simulate(study('bbio', profile), { indicators: ['bbio'], hours: 'all' })).hours.bbio
    const [published, compared] = [await run('published'), await run(rule)]
    const lit = rows => rows.map(({ groups: [group] }) => group.lightingW)
    // The same lamps in winter. In summer the shutters follow the rooms, and the light with them.
    expect(lit(compared).slice(0, 2000)).toEqual(lit(published).slice(0, 2000))
    // What people and appliances give does not depend on the rule, so this is the same in both years.
    const rest = (rows, delay) => rows.slice(1).map(({ groups: [group] }, i) => air(group) - rows[i + 1 - delay].groups[0].lightingW / 2)
    const [with_, without] = [rest(compared, 1), rest(published, 0)]
    expect(Math.max(...with_.map((value, i) => Math.abs(value - without[i])))).toBeLessThan(1e-9)
  }, 60000)

  it.each([['bbio', compare, 1e-7], ['dh', compareDh, 1e-6], ['cep', compareCep, 1e-6]])('is the same in the fast calculation of the %s', async (key, run, tolerance) => {
    for (const profile of [rule, 'closest']) {
      const found = await run(study(key, profile), tolerance)
      expect(found.library ?? found.refused).toBeUndefined()
      expect(found.first, profile).toBeUndefined()
    }
  }, 120000)
})
