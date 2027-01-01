import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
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

  it('has every rule and the same counts on the French page', () => {
    const [english, french] = ['official-results.md', 'official-results.fr.md'].map(name => readFileSync(new URL('../docs/' + name, import.meta.url), 'utf8'))
    const listed = [...french.matchAll(/<!-- ([A-Z0-9_]+) -->/g)].map(([, id]) => id)
    expect(listed.toSorted()).toEqual(Object.keys(officialDifferences).filter(id => officialDifferences[id].confidence !== 'UNTESTED').toSorted())
    // The rows of the tables of counts, without their names and empty cells.
    const counts = (text, names) => text.split('\n').filter(row => names.test(row)).map(row => row.split('|').map(cell => cell.trim()).filter(cell => /^\d+( %)?$/.test(cell)))
    const wanted = counts(english, /^\| (Published|With the rules for) /)
    expect(wanted).toHaveLength(6)
    expect(counts(french, /\| (Selon le texte|Au plus proche) \|/)).toEqual(wanted)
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
    expect(profileWords('bbio')).toEqual(['windows-all-year', 'windows-on-return', 'no-horizon-on-walls', 'bridge-sun', 'air-density', 'air-between-storeys', 'crossing', 'roof-by-slope', 'room-daylight', 'meeting-room-light', 'blind-u-value', 'shutter-limits', 'cooling-start', 'heating-start', 'opening-height', 'buffer-windows', 'wind-sector-limit', 'roof-windows-in-wind', 'lamps-next-hour', 'windows-both-seasons', 'season-hour'])
  })

  it('gives the same result by the short name and by the words', async () => {
    const house = exampleHouse('electric'), study = compile(house, teachingClimate(siteOf(house)))
    const run = async (change, profile, key) => (await simulate(change(study, profile), { indicators: [key] }))[key].value
    const [bbio, sameBbio, dh, sameDh] = await Promise.all([
      run(withBbioProfile, 'closest', 'bbio'), run(withBbioProfile, 'hypotheses:air-between-storeys+windows-all-year+windows-on-return+roof-by-slope+cooling-start+heating-start+air-density+bridge-sun+opening-height+buffer-windows+lamps-next-hour+season-hour', 'bbio'),
      run(withComfortProfile, 'closest', 'dh'), run(withComfortProfile, 'hypotheses:opaque-sun+bridge-sun+air-density+windows+fans+window-sun+lamps-next-hour+season-hour', 'dh')
    ])
    expect([sameBbio, sameDh]).toEqual([bbio, dh])
  }, 60000)
})
