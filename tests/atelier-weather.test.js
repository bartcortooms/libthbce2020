import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { packTable, unpackTable } from '../examples/studio/table.ts'
import { climates, figuresOf, openYears, stationOf, withHeatwave, zones } from '../examples/studio/weather.ts'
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
      const years = await openYears(zone, climate, 'text'),
        { latitude, longitude } = stationOf(zone),
        year = read(name)
      // Not `toBe` on the texts: a difference would print half a megabyte.
      expect(years.thBC.csv === withSun(year, latitude, longitude)).toBe(true)
      expect(years.thD.csv === withSun(withHeatwave(year, read(name + '.summer')), latitude, longitude)).toBe(true)
    }
  )

  it.each(zones.flatMap(zone => climates.map(climate => [zone, climate])))(
    'of %s, %s is the same for both sets of rules, but for the summer air of H1c today',
    async (zone, climate) => {
      const name = zone + (climate === 'now' ? '' : '.' + climate)
      vi.stubGlobal('document', {
        getElementById: () => ({ textContent: JSON.stringify({ [zone + '.' + climate]: packYears(name) }) })
      })
      const text = await openYears(zone, climate, 'text'),
        closest = await openYears(zone, climate, 'closest'),
        lowered = zone === 'H1c' && climate === 'now'
      expect(closest.thBC).toEqual(text.thBC)
      expect(closest.thD.id === text.thD.id).toBe(!lowered)
      const [a, b] = [text, closest].map(({ thD }) => thD.csv.trimEnd().split('\n').map(line => line.split(',')))
      expect(a[0]).toEqual(b[0])
      expect(b).toHaveLength(8761)
      const at = a[0].indexOf('te0 (C)'),
        steps = new Set(a.slice(1).map((row, i) => (Number(row[at]) - Number(b[i + 1][at])).toFixed(6)))
      // 0.005 °C per metre, for a station at 219 m.
      expect([...steps]).toEqual([lowered ? '1.095000' : '0.000000'])
      // Nothing else of the year moves.
      const rest = rows => rows.map(row => row.toSpliced(at, 1).join()).join('\n')
      expect(rest(a) === rest(b)).toBe(true)
      // The peak that the page names is that of the year it calculates with, at the altitude of the station.
      const peak = Math.max(...b.slice(1).map(row => Number(row[at])))
      if (climate === 'now') expect(figuresOf(zone, climate, 'closest').heatwaveMaxC).toBeCloseTo(peak - 0.005 * stationOf(zone).altitude, 1)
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
