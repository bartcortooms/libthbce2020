// The scale model of the Atelier: what is drawn has the sizes that the calculation counts, and the light that falls on
// it comes from where the sun stands.
import { describe, expect, it } from 'vitest'
import { defaults, declare, massing } from '../examples/studio/model.ts'
import { areaOf, facing, modelOf } from '../examples/studio/model-parts.ts'
import { pathOf, solstice, sunAt } from '../examples/studio/daylight.ts'
import { shuffle, unshuffle } from '../examples/studio/opening.ts'
import { rowOf } from '../examples/studio/tools.ts'

const model = (example, more = {}) =>
  modelOf({ ...massing(declare({ ...defaults, example })), ...more })
/** The areas of the pieces of one kind, by the part of the house they belong to. */
const areas = (pieces, stuff) =>
  Object.fromEntries(pieces.filter(piece => piece.stuff === stuff).map(piece => [piece.id, areaOf(piece)]))
const near = expected =>
  Object.fromEntries(Object.entries(expected).map(([id, value]) => [id, expect.closeTo(value, 9)]))

describe('the scale model', () => {
  it('has the walls and windows of a rectangular house', () => {
    // 10 × 8 m and 2.5 m high, less the windows of each side.
    const { pieces } = model('house')
    expect(areas(pieces, 'glass')).toEqual(near({ 'window:0': 8.5, 'window:1': 3.5, 'window:2': 3.5, 'window:3': 2.5 }))
    const walls = areas(pieces, 'face')
    expect(walls).toMatchObject(
      near({ 'wall:0': 25 - 8.5, 'wall:1': 20 - 3.5, 'wall:2': 25 - 2.5, 'wall:3': 20 - 3.5 })
    )
  })
  it('gives a gable to the wall it stands on, unless the space behind it is not heated', () => {
    // 9 × 5.4 m, 5.8 m to the eaves and 1.125 m more to the ridge.
    const gable = (5.4 * 1.125) / 2
    expect(areas(model('pitched').pieces, 'face')).toMatchObject(near({ 'wall:1': 5.4 * 5.8 + gable - 2.5 }))
    const attic = model('attic').pieces
    expect(areas(attic, 'face')).toMatchObject(near({ 'wall:1': 5.4 * 5.8 - 2.5 }))
    expect(attic.filter(({ stuff }) => stuff === 'neutral').map(areaOf)).toEqual([
      expect.closeTo(gable, 9),
      expect.closeTo(gable, 9)
    ])
  })
  it('shows every wall its outside, also around an inside corner', () => {
    for (const example of ['house', 'drawing', 'pitched', 'attic']) {
      const shape = massing(declare({ ...defaults, example })),
        walls = modelOf(shape).pieces.filter(({ id, stuff }) => stuff === 'face' && id?.startsWith('wall'))
      expect(walls.length).toBe(shape.footprint.length)
      for (const wall of walls) {
        const edge = Number(wall.id.split(':')[1]),
          [a, b] = [shape.footprint[edge], shape.footprint[(edge + 1) % shape.footprint.length]],
          long = Math.hypot(b[0] - a[0], b[1] - a[1]),
          [x, y, z] = facing(wall.points)
        // The footprint goes round counterclockwise: outside is on the right of each edge.
        expect([x, y, z]).toEqual([
          expect.closeTo((b[1] - a[1]) / long, 9),
          expect.closeTo((a[0] - b[0]) / long, 9),
          expect.closeTo(0, 9)
        ])
      }
    }
  })
  it('has a shutter for every window of a house with shutters, and none without', () => {
    const count = shutters => model('house', { shutters }).pieces.filter(({ stuff }) => stuff === 'shutter').length
    expect(count(true)).toBe(4)
    expect(count(false)).toBe(0)
  })
})

describe('the light on the model', () => {
  const run = { house: declare(defaults) }
  it('stands as high as the latitude and the season have it', () => {
    // Tours lies at 47.4° north: at the solstices the sun reaches 90 − 47.4 ± 23.4°.
    const highest = day => Math.max(...pathOf(run, day).map(([height]) => height))
    expect(highest(354)).toBeCloseTo(90 - 47.4 - 23.4, 0)
    expect(highest(171)).toBeCloseTo(90 - 47.4 + 23.4, 0)
  })
  it('comes from the west in the afternoon and from the east in the morning', () => {
    for (const season of ['winter', 'summer']) {
      const [height, west] = solstice(run, season).sun
      expect(height).toBeGreaterThan(5)
      expect(west).toBeGreaterThan(0)
    }
    expect(sunAt(run, rowOf(171, 9))[1]).toBeLessThan(0)
  })
  it('names the hour of the shadows', () => {
    expect(solstice(run, 'winter').words).toMatch(/21 déc.* 15 h/)
    expect(solstice(run, 'summer').words).toMatch(/21 juin.* 16 h/)
  })
})

it('the year in the page comes back byte for byte', () => {
  const values = Uint8Array.from({ length: 4 * 37 }, (_, i) => (i * 31) % 256)
  expect(shuffle(values)).not.toEqual(values)
  expect(unshuffle(shuffle(values))).toEqual(values)
})
