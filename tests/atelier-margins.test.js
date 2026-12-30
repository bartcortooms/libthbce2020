// The line under the headline with the distance to the ceilings. Under the headline of a study it says that the figures are ours.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { inspectRsee } from 'libthbce2020'
import { setLanguage } from '../examples/studio/i18n.ts'
import { adopt } from '../examples/studio/house-list.ts'
import { defaults } from '../examples/studio/model.ts'
import { readHouse } from '../examples/studio/study-read.ts'
import { electricOffice } from './rsee-office-file.js'
import { flatsInTwoParts, study as homes } from './rsee-homes.js'

const wordsOf = node =>
  node === null || node === undefined || typeof node === 'boolean'
    ? ''
    : Array.isArray(node)
      ? node.map(wordsOf).join('')
      : typeof node === 'object'
        ? wordsOf(node.props?.children)
        : String(node)
let margins,
  small = false
beforeAll(async () => {
  vi.stubGlobal('document', { documentElement: {} })
  vi.stubGlobal('Node', class {})
  vi.stubGlobal('matchMedia', () => ({ matches: small }))
  ;({ margins } = await import('../examples/studio/head.ts'))
})
const inBoth = say =>
  ['fr', 'en'].map(code => {
    setLanguage(code)
    const words = say()
    setLanguage('fr')
    return words
  })
/** A year with this Cep, under a ceiling of 100. */
const yearOf = (inputs, cep) => ({
  inputs,
  report: {
    cep: { status: 'computed', value: cep },
    limits: { maxima: { status: 'computed', value: { bbio: {}, cep: { raw: 100 }, cepNr: {} } } }
  }
})
const line = run => wordsOf(margins(run).label)

describe('the distance to the ceilings', () => {
  it.each([
    ['a house', () => homes(1)],
    ['flats in two zones', () => flatsInTwoParts()],
    ['offices', () => electricOffice]
  ])('is ours under the headline of a study: %s', (_, write) => {
    const xml = write(),
      study = readHouse(xml, inspectRsee(xml).buildings, 0),
      inputs = { ...defaults, example: 'custom', json: study.json }
    adopt({ ...{ name: 'etude.xml', origin: 'study', content: '', study, files: {} }, inputs })
    expect(inBoth(() => line(yearOf(inputs, 130)))).toEqual([
      expect.stringMatching(/^Notre calcul, dépassement · Cep 30/),
      expect.stringMatching(/^Our calculation, excess · Cep 30/)
    ])
    expect(inBoth(() => line(yearOf(inputs, 80)))).toEqual([
      expect.stringMatching(/^Notre calcul, marge · Cep 20/),
      expect.stringMatching(/^Our calculation, headroom · Cep 20/)
    ])
    // A phone has room for the share alone.
    small = true
    expect(inBoth(() => line(yearOf(inputs, 130)))).toEqual([
      'Notre calcul, dépassement · Cep 30 %',
      'Our calculation, excess · Cep 30%'
    ])
    small = false
    // Any other house has one headline, and it is ours already.
    expect(inBoth(() => line(yearOf(defaults, 130)))).toEqual([
      expect.stringMatching(/^Dépassement · Cep 30/),
      expect.stringMatching(/^Excess · Cep 30/)
    ])
  })
})
