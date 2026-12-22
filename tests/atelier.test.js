import { describe, expect, it } from 'vitest'
import { declare, defaults } from '../examples/studio/model.js'
import { closedBehind, withGlass } from '../examples/studio/glazing.js'
import { changesBetween } from '../examples/studio/changes.js'
import { lessons } from '../examples/studio/lessons.js'
import { readStudy, snapshot } from '../examples/studio/studies.js'
import { zones, siteOfZone, withHeatwave } from '../examples/studio/weather.js'
import { withSun } from '../examples/weather/sun.js'

const baseline = { ...defaults, json: 'private draft left in editor' }
const session = {
  inputs: { ...baseline, bay: 12 }, reference: { inputs: baseline },
  level: 2, view: 'compare', hour: 4936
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
    expect(study.level).toBe(2)
  })

  it('allows private inputs only in files, on either side of the comparison', () => {
    for (const input of [
      { ...baseline, climate: 'csv' },
      { ...baseline, example: 'custom', json: JSON.stringify(declare(defaults)) }
    ]) {
      for (const variation of [{ inputs: input }, { reference: { inputs: input } }]) {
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

  it('can reopen every experiment with its original pair of declarations', () => {
    for (const lesson of lessons()) {
      const pair = { ...session, inputs: { ...lesson.base, ...lesson.change }, reference: { inputs: lesson.base }, view: lesson.view }
      const restored = readStudy(snapshot(true, pair), true)
      expect(JSON.stringify(declare(restored.current))).toBe(JSON.stringify(declare(pair.inputs)))
      expect(JSON.stringify(declare(restored.reference))).toBe(JSON.stringify(declare(lesson.base)))
    }
  })

  it('moves the closed-shutter value with the glazing and undoes both together', () => {
    expect(closedBehind(defaults, 0.9)).toBe(0.8)
    const dragged = { ...defaults }
    for (let glass = 1.2; glass > 0.89; glass -= 0.05) Object.assign(dragged, withGlass(dragged, Math.round(glass * 20) / 20))
    expect(dragged).toMatchObject({ glass: 0.9, protectedU: 0.8 })
    const [change, ...others] = changesBetween(defaults, dragged)
    expect(others).toEqual([])
    expect({ ...dragged, ...change.back }).toEqual(defaults)
    // A study saved before the two moved together goes back to exactly what it held.
    const saved = { ...defaults, glass: 0.9 }
    expect({ ...saved, ...changesBetween(defaults, saved)[0].back }).toEqual(defaults)
    expect(changesBetween(defaults, { ...dragged, protectedU: 0.7 }).map(item => item.key)).toEqual(['glass', 'protectedU'])
  })
})
