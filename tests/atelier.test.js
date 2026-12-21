import { describe, expect, it } from 'vitest'
import { importRsee } from '../dist/index.js'
import { syntheticRsee } from './rsee-fixture.js'
import { declare, declared, defaults, sameHouse } from '../examples/studio/model.js'
import { candidates, elsewhere, pairs, questions } from '../examples/studio/questions.js'
import { columnName, differences, houseLine, settings, withGlass } from '../examples/studio/settings.js'
import { linkOf, readLink, readStudy, snapshot } from '../examples/studio/studies.js'
import { figures } from '../examples/studio/rows.js'
import { setLanguage } from '../examples/studio/i18n.js'
import { zones, climates, siteOfZone, withHeatwave } from '../examples/studio/weather.js'
import { withSun } from '../examples/weather/sun.js'

const baseline = { ...defaults, json: 'private draft left in editor' }
const sheetOf = (...inputs) => ({ columns: inputs.map((item, index) => ({ id: 'c' + index, kind: 'house', inputs: item, files: { bc: 'local input' } })), focus: { row: 'dh', col: 'c' + (inputs.length - 1) }, hour: 4936 })
const sheet = sheetOf(baseline, { ...baseline, bay: 12 }, { ...baseline, zone: 'H3', future: '4c' })
const imported = () => ({ ...defaults, example: 'custom', json: JSON.stringify(importRsee(syntheticRsee({ buildings: [{}] })).declaration) })
const controls = inputs => Object.fromEntries(Object.entries(inputs).filter(([key]) => key !== 'json'))

// A study written by the page as it was before the comparison sheet.
const former = { format: 'atelier-thbce/1', current: { ...controls(defaults), bay: 12 }, reference: controls(defaults), view: 'compare', hour: 4936, language: 'fr', level: 2 }

describe('Atelier sheets, files and links', () => {
  it('restores every column from its controls without sharing the editor buffer or weather', () => {
    const link = linkOf(sheet)
    expect(link).not.toContain('private')
    expect(link).not.toContain('local')
    const study = readLink(link)
    expect(study.columns.map(item => [item.bay, item.zone, item.future])).toEqual([[8.5, 'H2b', 'now'], [12, 'H2b', 'now'], [8.5, 'H3', '4c']])
    expect(study.columns.every(item => item.json === '')).toBe(true)
    expect(study).toMatchObject({ row: 'dh', selected: 2, hour: 4936 })
    expect(readLink('')).toBeUndefined()
  })

  it('keeps a full sheet of five columns inside the length a link may have', () => {
    const wide = sheetOf(...[1, 2, 3, 4, 5].map(inertia => ({ ...baseline, inertia, zone: zones[inertia], future: climates[inertia % 4], bay: 2 + inertia, wall: 0.1, roof: 0.08, glass: 0.9, q4: 0.3, system: 'electric' })))
    expect(linkOf(wide).length).toBeLessThan(8192)
    expect(readLink(linkOf(wide)).columns).toHaveLength(5)
  })

  it('allows private inputs only in files, in any column', () => {
    for (const input of [{ ...baseline, climate: 'csv' }, { ...baseline, example: 'custom', json: JSON.stringify(declare(defaults)) }]) {
      for (const list of [[input, baseline], [baseline, input]]) {
        expect(() => snapshot(sheetOf(...list), true)).toThrow()
        const file = snapshot(sheetOf(...list), false)
        expect(readStudy(file, false).columns.map(item => item.example)).toEqual(list.map(item => item.example))
        expect(() => readStudy(file, true)).toThrow()
      }
    }
  })

  it('saves the changes made to an imported study, and only within their range', () => {
    const base = imported(), variant = { ...base, edits: { wall: 0.65, glass: 0.9 } }
    const file = snapshot(sheetOf(base, variant, { ...defaults }), false)
    const study = readStudy(file, false)
    expect(study.columns[0].edits).toBeUndefined()
    expect(study.columns[1].edits).toEqual({ wall: 0.65, glass: 0.9 })
    expect(study.columns[2]).toEqual({ ...defaults })
    expect(declared(declare(study.columns[1])).wall).toBeCloseTo(0.65 * declared(declare(base)).wall, 10)
    expect(declared(declare(study.columns[1])).glass).toBeCloseTo(0.9, 10)
    file.columns[1].edits = { wall: 9 }
    expect(() => readStudy(file, false)).toThrow()
    file.columns[1].edits = { colour: 1 }
    expect(() => readStudy(file, false)).toThrow()
  })

  it('reopens a study saved by the former page as two columns', () => {
    const study = readStudy(former, true)
    expect(study.columns.map(item => item.bay)).toEqual([8.5, 12])
    expect(study).toMatchObject({ selected: 1, row: 'bbio', hour: 4936 })
    expect(readStudy({ ...former, reference: null, view: 'summer' }, true)).toMatchObject({ selected: 0, row: 'dh' })
    expect(readLink('#study=' + encodeURIComponent(JSON.stringify(former))).columns).toHaveLength(2)
    expect(() => readStudy({ ...former, view: 'unknown' }, true)).toThrow()
    expect(() => readStudy({ ...former, reference: { ...former.reference, extra: true } }, true)).toThrow()
  })

  it('reopens a study saved before the regional weather, at Tours under today’s climate', () => {
    const { zone, future, side, ...old } = former.current
    expect([zone, future, side]).toEqual(['H2b', 'now', 80])
    const [, current] = readStudy({ ...former, current: { ...old, climate: 'synthetic' } }, true).columns
    // Older studies had one opening ratio for every window.
    expect(current).toMatchObject({ climate: 'open', zone: 'H2b', future: 'now', side: old.open })
    expect(() => readStudy({ ...former, current: { ...former.current, zone: 'H9' } }, true)).toThrow()
    expect(() => readStudy({ ...former, current: { ...former.current, future: '6c' } }, true)).toThrow()
  })

  it('declares the house at the reference station of each zone', () => {
    for (const zone of zones) {
      const site = declare({ ...defaults, zone }).site
      expect(site.climateZone).toBe(zone)
      expect(site).toMatchObject(siteOfZone(zone))
    }
  })

  it('puts the heatwave hours back into the typical year', () => {
    const year = 'h,te0 (C)\n0,1.0\n1,2.0\n2,3.0\n'
    expect(withHeatwave(year, 'h,te0 (C)\n1,9.5')).toBe('h,te0 (C)\n0,1.0\n1,9.5\n2,3.0\n')
    const sunny = withSun('h,te0 (C)\n0,1.0\n12,2.0', 47.4, 0.7).split('\n')
    expect(sunny[0]).toBe('h,te0 (C),Gamma (),Psi ()')
    expect(sunny[1].split(',')).toHaveLength(4)
  })

  it('refuses invalid time, unknown lines and out-of-range controls', () => {
    const data = snapshot(sheet, true)
    for (const invalid of [{ hour: 8760 }, { row: 'unknown' }, { selected: 3 }, { columns: [] }, { format: 'atelier-thbce/3' }, { extra: 1 },
      { columns: [{ ...data.columns[0], open: 105 }] }, { columns: [data.columns[0], { colour: 'red' }] }]) expect(() => readStudy({ ...data, ...invalid }, true)).toThrow()
  })
})

describe('Atelier questions and comparisons', () => {
  it('asks only questions that give another valid house, named by what changed', () => {
    for (const language of ['fr', 'en']) {
      setLanguage(language)
      for (const inputs of [{ ...defaults }, { ...defaults, example: 'shell' }, { ...defaults, example: 'drawing', system: 'electric' }, { ...defaults, example: 'attic', system: 'electric', inertia: 5 }, { ...defaults, zone: 'H3', future: '27c', system: 'electric' }, imported()]) {
        const list = questions(inputs)
        expect(list.length).toBeGreaterThan(3)
        expect(new Set(list.map(item => item.id)).size).toBe(list.length)
        for (const item of list) {
          const next = { ...inputs, ...item.change }
          expect(sameHouse(inputs, next)).toBe(false)
          expect(JSON.stringify(declare(next)) !== JSON.stringify(declare(inputs)) || item.id === 'future').toBe(true)
          expect(columnName(next, inputs)).not.toMatch(/undefined|NaN|Même maison|Same house/)
          expect(differences(inputs, next).length).toBeGreaterThan(0)
          readStudy(snapshot(sheetOf(inputs, next), false), false)
        }
      }
    }
    setLanguage('fr')
    expect(candidates({ ...defaults, zone: 'H3' }).some(item => item.change.zone)).toBe(false)
    expect(elsewhere({ ...defaults, zone: 'H3', future: '27c' })).toEqual([])
  })

  it('keeps the resistance a shutter adds when the glazing changes', () => {
    const { protectedU } = withGlass(defaults, 0.9)
    expect(1 / protectedU - 1 / 0.9).toBeCloseTo(1 / defaults.protectedU - 1 / defaults.glass, 1)
    expect(protectedU).toBeLessThan(0.9)
    expect(withGlass({ ...defaults, system: 'electric' }, 0.9)).toEqual({ glass: 0.9 })
  })

  it('describes every house and every offered choice in both languages', () => {
    for (const language of ['fr', 'en']) {
      setLanguage(language)
      for (const inputs of [{ ...defaults }, { ...defaults, example: 'shell', filing: '2026-07-02' }, { ...defaults, example: 'drawing', system: 'electric' }, imported(), { ...defaults, example: 'custom', json: JSON.stringify(declare(defaults)) }]) {
        expect(houseLine(inputs)).not.toMatch(/undefined|NaN/)
        for (const setting of settings().filter(item => item.applies(inputs))) {
          const read = setting.read(inputs)
          if (read) expect(read.text + read.real).not.toMatch(/undefined|NaN/)
          for (const option of setting.options(inputs)) {
            expect(option.name + option.real).not.toMatch(/undefined|NaN/)
            declare({ ...inputs, ...option.change })
          }
        }
      }
      expect(figures().every(row => row.label && row.unit)).toBe(true)
    }
    setLanguage('fr')
  })

  it('can reopen every ready-made comparison with its pair of declarations', () => {
    for (const { base, change, row } of pairs()) {
      const variant = { ...base, ...change }
      const { columns } = readLink(linkOf(sheetOf(base, variant)))
      expect(columns.map(item => JSON.stringify(declare(item)))).toEqual([base, variant].map(item => JSON.stringify(declare(item))))
      expect(figures().some(item => item.id === row)).toBe(true)
    }
  })
})
