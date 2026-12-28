import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { compile, exampleHouse, officialDifferences, profileWords, simulate, siteOf, teachingClimate, withBbioProfile, withComfortProfile } from 'libthbce2020'
import { rulesOfProfile } from '../dist/method/simulation/official-differences.js'
import { documents, withTables } from '../tools/differences.js'

describe('the register of differences with official results', () => {
  it('writes the tables of the documents', () => {
    for (const file of documents) {
      const text = readFileSync(file, 'utf8')
      expect(text, 'run npm run differences').toBe(withTables(text))
    }
  })

  it('takes in the closest calculation only rules that it can calculate and that results support', () => {
    for (const { closest, words, confidence } of Object.values(officialDifferences)) for (const key of closest) {
      expect(words[key]).toBeTruthy()
      expect(confidence).not.toBe('UNTESTED')
    }
  })

  it('reads the names of versions before this one, which each stood for the same rules', () => {
    const cep = ['TANK_REFILLED_COLD', 'NO_HALL_LIGHT', 'AIR_BETWEEN_STOREYS', 'HOT_WATER_TIME_PER_MACHINE']
    expect(rulesOfProfile('cep', 'hypotheses:cold-water-in-tank+no-hall-light+air-between-storeys+hot-water-time-per-machine')).toEqual(cep)
    expect(rulesOfProfile('dh', 'hypotheses:opaque-sun+bridge-sun+windows+fans')).toEqual(
      ['OPAQUE_WINTER_FACTOR', 'BRIDGE_HORIZONTAL_SUN', 'WINDOWS_AT_SETPOINT', 'WINDOWS_FOLLOW_NIGHT', 'FANS_AT_SETPOINT'])
    expect(rulesOfProfile('dh', 'hypotheses:opaque-sun+bridge-sun+vent-air+tank-room')).toEqual(
      ['OPAQUE_WINTER_FACTOR', 'BRIDGE_HORIZONTAL_SUN', 'DOUBLE_FLOW_AIR_MASS', 'EXTRACT_AIR_DENSITY', 'TANK_ROOM_20C'])
  })

  it('takes any words of a calculation in any order, and no other name', () => {
    expect(rulesOfProfile('dh', 'hypotheses:fans+opaque-sun')).toEqual(['OPAQUE_WINTER_FACTOR', 'FANS_AT_SETPOINT'])
    for (const name of ['published', 'hypotheses:', 'hypotheses:fans+fans', 'hypotheses:fans+', 'fans', 'hypotheses:no-hall-light', 'constructor', undefined, 3])
      expect(rulesOfProfile('dh', name), String(name)).toBeUndefined()
    expect(profileWords('bbio')).toEqual(['windows-all-year', 'bridge-sun', 'air-between-storeys', 'roof-by-slope', 'blind-u-value', 'shutter-limits', 'cooling-start', 'opening-height', 'buffer-windows'])
  })

  it('gives the same result by the short name and by the words', async () => {
    const house = exampleHouse('electric'), study = compile(house, teachingClimate(siteOf(house)))
    const run = async (change, profile, key) => (await simulate(change(study, profile), { indicators: [key] }))[key].value
    const [bbio, sameBbio, dh, sameDh] = await Promise.all([
      run(withBbioProfile, 'closest', 'bbio'), run(withBbioProfile, 'hypotheses:air-between-storeys+windows-all-year+roof-by-slope+cooling-start+bridge-sun+opening-height+buffer-windows', 'bbio'),
      run(withComfortProfile, 'closest', 'dh'), run(withComfortProfile, 'hypotheses:opaque-sun+bridge-sun+windows+fans', 'dh')
    ])
    expect([sameBbio, sameDh]).toEqual([bbio, dh])
  }, 60000)
})
