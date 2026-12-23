// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { resolveBayOpeningNoiseExposure } from '../dist/method/core/ventilation/bay-noise-exposure.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/noise-class-of-a-window.json', import.meta.url), 'utf8'))

/** The library has none of the tables of sheet 5.11. Whoever describes the building gives the class of each window. */
const passedOn = noiseZone => {
  const window = { id: 'w', groupId: 'g', type: 'window', aouvMaxFraction: 1, noiseZone }
  return resolveBayOpeningNoiseExposure({ id: 'b', noiseZone: { kind: 'per-bay' }, envelope: { windows: [window] } }).get(window)
}

describe('the noise class of a window', () => {
  const classes = new Set(cases.map(item => item.expect.expo_BR).filter(Boolean))

  it('has cases for all three classes', () => expect([...classes].sort()).toEqual(['BR1', 'BR2', 'BR3']))
  it.each([...classes])('is not calculated by the library, which takes the word %s as it is', word => expect(passedOn(word)).toBe(word))
  it('must be given for a window that opens', () => expect(() => passedOn(undefined)).toThrow(/noiseZone is required/))
})
