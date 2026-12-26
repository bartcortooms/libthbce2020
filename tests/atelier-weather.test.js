import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { packTable, unpackTable } from '../examples/studio/table.ts'
import { climates, openYears, stationOf, withHeatwave, zones } from '../examples/studio/weather.ts'
import { packYears } from '../examples/weather/pack.js'
import { withSun } from '../examples/weather/sun.ts'

afterEach(() => vi.unstubAllGlobals())

describe('The weather in the page', () => {
  it.each(zones.flatMap(zone => climates.map(climate => [zone, climate])))(
    'of %s, %s is the text of its files, to the last sign',
    async (zone, climate) => {
      const name = zone + (climate === 'now' ? '' : '.' + climate),
        read = file => gunzipSync(readFileSync(new URL(`../examples/weather/${file}.csv.gz`, import.meta.url))).toString()
      vi.stubGlobal('document', {
        getElementById: () => ({ textContent: JSON.stringify({ [zone + '.' + climate]: packYears(name) }) })
      })
      const years = await openYears(zone, climate),
        { latitude, longitude } = stationOf(zone),
        year = read(name)
      // Not `toBe` on the texts: a difference would print half a megabyte.
      expect(years.thBC.csv === withSun(year, latitude, longitude)).toBe(true)
      expect(years.thD.csv === withSun(withHeatwave(year, read(name + '.summer')), latitude, longitude)).toBe(true)
    }
  )

  it('keeps -0.0 beside 0.0, small negative numbers and the end of the text', () => {
    for (const csv of ['h,a,b\n0,-0.0,0.05\n1,0.0,-0.05\n2,-0.1,12.30\n', 'h,a\n7,-12.3\n9,0.4']) {
      const { bytes, ...table } = packTable(csv)
      expect(unpackTable(table, bytes)).toBe(csv)
    }
  })

  it('refuses a table that would not come back as it was', () => {
    for (const csv of ['h,a\n0,1.5\n1,2', 'h,a\n0,1e3', 'h,a\n0,+1.5', 'h,a\n0,'])
      expect(() => packTable(csv)).toThrow('come back')
  })
})
