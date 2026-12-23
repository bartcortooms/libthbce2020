import { expect, test } from 'vitest'
import { captureOwnData, captureOwnedField, OwnDataInputError } from '../dist/method/core/own-data.js'

const refusal = run => {
  try { run() } catch (error) { return error }
  throw new Error('The declaration was accepted.')
}

test('a captured declaration is a frozen copy', () => {
  const shared = { power: 3 }
  const input = { rows: [shared, shared], name: 'stove', on: true }
  const captured = captureOwnData(input, 'stove')
  expect(captured).toEqual(input)
  shared.power = 9
  expect(captured.rows[0].power).toBe(3)
  expect(Object.isFrozen(captured) && Object.isFrozen(captured.rows[0])).toBe(true)
  expect(Object.isFrozen(input)).toBe(false)
})

test('a refused declaration names the field to correct', () => {
  const cyclic = {}
  cyclic.self = cyclic
  const cases = [
    [{ a: [1, NaN] }, 'x.a.1', 'must be finite.'],
    [{ a: undefined }, 'x.a', 'must be explicit JSON data.'],
    [{ a: null }, 'x.a', 'must be explicit JSON data.'],
    [cyclic, 'x.self', 'contains cyclic data.'],
    [{ a: new Date(0) }, 'x.a', 'requires own plain data.'],
    [{ a: { [Symbol('s')]: 1 } }, 'x.a', 'contains hidden, symbolic or accessor operands.']
  ]
  for (const [input, inputPath, message] of cases) {
    const error = refusal(() => captureOwnData(input, 'x'))
    expect(error).toBeInstanceOf(OwnDataInputError)
    expect(error).toMatchObject({ inputPath, message: `${inputPath} ${message}` })
  }
})

test('accessors and inherited fields are refused unread', () => {
  let reads = 0
  const owner = { get power() { reads++; return 3 } }
  expect(refusal(() => captureOwnData(owner, 'x')).inputPath).toBe('x')
  expect(refusal(() => captureOwnedField(owner, 'power', 'x.power')).inputPath).toBe('x.power')
  expect(refusal(() => captureOwnedField(Object.create({ power: 3 }), 'power', 'x.power')).inputPath).toBe('x.power')
  expect(reads).toBe(0)
  expect(captureOwnedField({ power: 3 }, 'power', 'x.power')).toBe(3)
})
