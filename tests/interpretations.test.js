import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { indexFile, readEntries, writeIndex } from '../tools/interpretations.js'

describe('the index of interpretations', () => {
  const entries = readEntries(), keys = entries.map(({ key }) => key)

  it('has each AMB number explained in one place', () => {
    expect(keys.length).toBeGreaterThan(200)
    expect(keys.filter((key, index) => keys.indexOf(key) !== index)).toEqual([])
  })

  it('is written from the entries', () => {
    const index = readFileSync(indexFile, 'utf8')
    expect(index, 'run npm run interpretations').toBe(writeIndex(entries))
    // Counted by itself, so that an entry in a form that the tool does not read cannot go missing.
    expect([...index.matchAll(/^\| (AMB-\d{3}) \|/gm)].map(([, key]) => key)).toEqual(keys.toSorted())
  })

  it('names a page and a heading for each', () => {
    for (const { key, subject, page, section } of entries) {
      expect(subject, key).not.toBe('')
      expect(page, key).not.toMatch(/\.md$/)
      expect(section, key).toMatch(/^#./)
    }
  })
})
