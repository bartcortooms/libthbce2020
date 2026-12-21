import { describe, expect, it } from 'vitest'
import { declare, defaults } from '../examples/studio/model.js'
import { lessons } from '../examples/studio/lessons.js'
import { readStudy, snapshot } from '../examples/studio/studies.js'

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
    expect(study.reference.bay).toBe(6)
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
})
