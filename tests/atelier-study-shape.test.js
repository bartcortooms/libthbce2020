// The side of a building that the picture of a study shows. Every study is invented.
import { describe, expect, it } from 'vitest'
import { importRsee } from 'libthbce2020'
import { widthOf } from '../examples/studio/facade.ts'
import { firstSide, shapeOfStudy } from '../examples/studio/study-shape.ts'

// The method counts from the south.
const S = 0,
  N = 180
const wall = (orientation, area, more = {}) => ({ id: `wall-${orientation}`, orientation, inclination: 90, area, ...more })
const bay = (orientation, area) => ({ id: `bay-${orientation}`, orientation, inclination: 90, area })
/** 10 m by 8 m on two storeys of 2.5 m, which stand 5.6 m high with their floors. */
const house = ({ walls, windows, roofs, zone = {} } = {}) => ({
  building: {
    envelope: {
      walls: walls ?? [wall(S, 40), wall(N, 50), wall(90, 40), wall(270, 40)],
      windows: windows ?? [bay(S, 12), bay(S, 4), bay(N, 6)],
      roofs: roofs ?? [{ id: 'roof', orientation: 0, inclination: 0, area: 80 }],
      floors: []
    },
    zones: [{ id: 'zone', usage: 1, groups: [{ id: 'group', area: 160, volume: 400 }], infiltrationGeometry: { hZone: 5.4 }, dwellingInfo: { numberOfDwellings: 1 }, ...zone }]
  }
})
const areaOf = panes => panes.reduce((sum, { width, height }) => sum + width * height, 0)

describe('The shape of a study', () => {
  it('has the walls and windows of the file on each side', () => {
    const shape = shapeOfStudy(house())
    expect(shape.elevations).toHaveLength(4)
    const south = firstSide(shape),
      [facade] = south.facades
    expect(south.bearing).toBe(180)
    expect(south.glassM2).toBe(16)
    expect(facade.storeys).toBe(2)
    expect(facade.width * facade.height).toBeCloseTo(56, 9)
    // The one of 12 m² is drawn as two.
    expect(facade.panes).toHaveLength(3)
    expect(areaOf(facade.panes)).toBeCloseTo(16, 9)
  })
  it('keeps every window on its facade, and none over another', () => {
    for (const { facades } of shapeOfStudy(house({ windows: [bay(S, 30), bay(S, 7), bay(S, 1), bay(N, 0.4)] })).elevations)
      for (const { width, height, panes } of facades)
        panes.forEach((pane, i) => {
          expect(pane.x).toBeGreaterThanOrEqual(0)
          expect(pane.x + pane.width).toBeLessThanOrEqual(width + 1e-9)
          expect(pane.y + pane.height).toBeLessThanOrEqual(height)
          for (const other of panes.slice(i + 1))
            expect(
              pane.x + pane.width <= other.x + 1e-9 ||
                other.x + other.width <= pane.x + 1e-9 ||
                pane.y + pane.height <= other.y ||
                other.y + other.height <= pane.y
            ).toBe(true)
        })
  })
  it('takes the roof from the file, and says when it is assumed', () => {
    const kinds = value => shapeOfStudy(value).elevations.map(({ facades }) => facades[0].roof),
      pitched = [S, N].map(orientation => ({ id: `roof-${orientation}`, orientation, inclination: 35, area: 49 }))
    expect(kinds(house())).toEqual(['assumed', 'assumed', 'assumed', 'assumed'])
    expect(kinds(house({ roofs: pitched }))).toEqual(['eaves', 'gable', 'eaves', 'gable'])
    expect(new Set(kinds(house({ zone: { usage: 2 } })))).toEqual(new Set(['flat']))
  })
  it('leaves out a wall to an unheated space', () => {
    const cold = wall(S, 30, { id: 'wall-garage', declaredEffectiveBoundary: { bTherm: 0.8 } }),
      own = house(),
      more = house({ walls: [...own.building.envelope.walls, cold] })
    expect(shapeOfStudy(more)).toEqual(shapeOfStudy(own))
  })
  it('has four sides where every wall is to an unheated space', () => {
    const walls = [wall(S, 40, { declaredEffectiveBoundary: { bTherm: 0.8 } })]
    expect(shapeOfStudy(house({ walls, windows: [] })).elevations).toHaveLength(4)
  })
  it('gives each house of a row its own part of the facade', () => {
    const windows = Array.from({ length: 8 }, () => bay(S, 2)),
      [facade] = firstSide(shapeOfStudy(house({ windows, zone: { dwellingInfo: { numberOfDwellings: 4 } } }))).facades
    expect(facade.homes).toBe(4)
    for (let home = 0; home < 4; home++)
      expect(facade.panes.filter(({ x }) => Math.floor((4 * x) / facade.width) === home)).toHaveLength(2)
  })
  it('puts a higher volume behind a lower one', () => {
    const facade = (width, height) => ({ width, height, storeys: 1, roof: 'flat', rise: 0.5, panes: [], homes: 1 })
    expect(widthOf([facade(10, 9), facade(8, 18)])).toBe(10)
    expect(widthOf([facade(10, 9), facade(8, 9)])).toBeGreaterThan(18)
  })
  it('reads a study file', async () => {
    const { syntheticRsee } = await import('./rsee-fixture.js'),
      { declaration } = importRsee(syntheticRsee({ full: true })),
      shape = shapeOfStudy(declaration),
      outside = declaration.building.envelope.windows.filter(({ inclination }) => inclination >= 60)
    expect(shape.elevations.reduce((sum, { glassM2 }) => sum + glassM2, 0)).toBeCloseTo(outside.reduce((sum, { area }) => sum + area, 0), 9)
  })
})
