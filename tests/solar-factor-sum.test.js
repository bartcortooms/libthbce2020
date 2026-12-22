import { expect, test } from 'vitest'
import { validateSwComponents } from '../dist/method/core/solar/sw-components.js'

test('accepts solar factors that sum to exactly one', () => {
  const factors = { sw1: 0.75, sw2: 0.125, sw3: 0.125 }
  expect(validateSwComponents(factors, 'south bay')).toEqual(factors)
})

test('names each solar factor when their sum exceeds one', () => {
  expect(() => validateSwComponents({ sw1: 0.9, sw2: 0.18, sw3: 0 }, 'south bay'))
    .toThrow('Sw1=0.9, Sw2=0.18, Sw3=0 give global Sw=1.08')
})
