import { describe, expect, it } from 'vitest'
import { declare, defaults } from '../examples/studio/model.js'
import { readStudy, snapshot, linkFragment, canShare } from '../examples/studio/studies.js'
import { keyOf, same, maxVersions } from '../examples/studio/store.js'
import { lines } from '../examples/studio/fiche.js'
import { changesBetween, withGlass } from '../examples/studio/changes.js'
import { candidates } from '../examples/studio/views/compare.js'
import { houses, systemKeys, isDrawn } from '../examples/studio/model.js'
import { zones, siteOfZone, withHeatwave } from '../examples/studio/weather.js'
import { withSun } from '../examples/weather/sun.js'

const baseline = { ...defaults, json: 'private draft left in editor' }
const session = {
  inputs: { ...baseline, bay: 12 }, start: baseline, versions: [], section: 'compare', hour: 4936
}

describe('Atelier study files and links', () => {
  it('restores a comparison from controls without sharing the editor buffer or weather', () => {
    const data = snapshot(true, { ...session, files: { bc: 'local input' } })
    const encoded = encodeURIComponent(JSON.stringify(data))
    expect(encoded).not.toContain('private')
    expect(encoded).not.toContain('local')
    const study = readStudy(JSON.parse(decodeURIComponent(encoded)), true)
    expect(study.current.bay).toBe(12)
    expect(study.reference.bay).toBe(defaults.bay)
    expect(study.current.json).toBe('')
    expect(study.view).toBe('compare')
    expect(study.hour).toBe(4936)
    expect(study.versions).toEqual([])
  })

  it('allows private inputs only in files, on either side of the comparison', () => {
    for (const input of [
      { ...baseline, climate: 'csv' },
      { ...baseline, example: 'custom', json: JSON.stringify(declare(defaults)) }
    ]) {
      for (const variation of [{ inputs: input }, { start: input }, { versions: [input] }]) {
        const privateStudy = { ...session, ...variation }
        expect(() => snapshot(true, privateStudy)).toThrow()
        const file = snapshot(false, privateStudy)
        expect(readStudy(file, false).hour).toBe(4936)
        expect(() => readStudy(file, true)).toThrow()
      }
    }
  })

  it('reopens a study saved before the regional weather, at Tours under today’s climate', () => {
    const data = snapshot(true, session)
    const { zone, future, ...old } = data.current
    expect([zone, future]).toEqual(['H2b', 'now'])
    const study = readStudy({ ...data, current: { ...old, climate: 'synthetic' } }, true)
    expect(study.current).toMatchObject({ climate: 'open', zone: 'H2b', future: 'now' })
    expect(() => readStudy({ ...data, current: { ...data.current, zone: 'H9' } }, true)).toThrow()
    expect(() => readStudy({ ...data, current: { ...data.current, future: '6c' } }, true)).toThrow()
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

  it('refuses invalid time, unknown settings and out-of-range controls', () => {
    const data = snapshot(true, session)
    for (const invalid of [{ hour: 8760 }, { view: 'unknown' },
      { current: { ...data.current, open: 105 } }, { reference: { ...data.reference, extra: true } }]) {
      expect(() => readStudy({ ...data, ...invalid }, true)).toThrow()
    }
  })

  it('reopens a link made by an earlier edition of the page, reading level and all', () => {
    const { versions, ...data } = snapshot(true, session)
    expect(versions).toBeUndefined()
    for (const view of ['house', 'balance', 'summer', 'energy', 'year', 'hour', 'compare']) {
      const study = readStudy({ ...data, view, level: 3, reference: null }, true)
      expect(study.view).toBe(view)
      expect(study.reference).toBeNull()
    }
  })

  it('keeps the versions side by side, in a link that stays under its limit', () => {
    const versions = [0, 1, 2, 3].map(index => ({ ...baseline, wall: 0.1 + index / 100, zone: 'H3' }))
    const full = { ...session, versions }
    expect(readStudy(snapshot(true, full), true).versions.map(item => item.wall)).toEqual(versions.map(item => item.wall))
    expect(linkFragment(full).length).toBeLessThan(4096)
    expect(canShare(full)).toBe(true)
    expect(() => snapshot(true, { ...session, versions: Array(maxVersions + 1).fill(baseline) })).toThrow()
  })

  it('says that a study shows its starting house when nothing the calculation uses differs', () => {
    // A rectangular house has no rotation: a value left there is not a change.
    expect(same(baseline, { ...baseline, turn: 90 })).toBe(true)
    expect(keyOf(baseline)).not.toBe(keyOf({ ...baseline, wall: 0.15 }))
    expect(snapshot(true, { ...session, inputs: { ...baseline, turn: 90 } }).reference).toBeNull()
  })
})

describe('Atelier choices', () => {
  const kinds = houses().map(([id]) => id).filter(id => id !== 'custom')

  it('offers only options a study can be saved with, and that the library accepts', () => {
    for (const example of kinds) {
      const inputs = { ...baseline, example, system: isDrawn(example) ? 'electric' : baseline.system }
      for (const line of lines(inputs).flatMap(group => group[1])) for (const { patch } of line.options ?? []) {
        const house = { ...inputs, ...patch }
        expect(() => readStudy(snapshot(true, { ...session, inputs: house }), true), example + ' ' + line.id).not.toThrow()
      }
    }
  }, 60_000)

  it('keeps the resistance of the shutter when the glazing behind it changes', () => {
    expect(withGlass(baseline, 0.9)).toEqual({ glass: 0.9, protectedU: 0.8 })
    // There and back again gives the starting pair, whatever the step in between was rounded to.
    for (const glass of [0.7, 0.9, 1.8, 3]) {
      const other = { ...baseline, ...withGlass(baseline, glass, baseline) }
      expect(withGlass(other, 1.25, baseline)).toEqual({ glass: 1.25, protectedU: 1.06 })
      const [change, ...others] = changesBetween(baseline, other)
      expect(others).toEqual([])
      expect({ ...other, ...change.back }).toEqual(baseline)
    }
    // A closed value typed by the visitor is a change of its own, and a saved study keeps the pair it holds.
    const typed = { ...baseline, glass: 0.9, protectedU: 1.06 }
    expect(changesBetween(baseline, typed).map(item => item.key)).toEqual(['glass'])
    expect(changesBetween(baseline, { ...typed, protectedU: 0.7 }).map(item => item.key)).toEqual(['glass', 'protectedU'])
    expect(readStudy(snapshot(true, { ...session, inputs: typed }), true).current).toMatchObject({ glass: 0.9, protectedU: 1.06 })
    expect(candidates(baseline).find(item => item.patch.glass).patch).toEqual({ glass: 0.9, protectedU: 0.8 })
  })

  it('ranks only changes that stay inside those ranges', () => {
    for (const example of kinds) for (const system of isDrawn(example) ? ['electric'] : systemKeys) {
      const inputs = { ...baseline, example, system, bay: 3.5, wall: 0.11, roof: 0.09 }
      for (const { patch } of candidates(inputs)) {
        expect(same(inputs, { ...inputs, ...patch })).toBe(false)
        expect(() => snapshot(true, { ...session, inputs: { ...inputs, ...patch } })).not.toThrow()
      }
    }
  }, 60_000)
})
