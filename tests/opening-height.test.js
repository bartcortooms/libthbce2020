// The opening height of a house whose windows have a place (AMB-238, Annexe III §5.13.3.2.3, p. 266). The heights are added up by hand.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { bioclimaticDeclaration, compile, compileDeclaration, compileShape, declaration, declareShape, exampleAttic, exampleDrawing, exampleHouse, examplePitched, exportRsee,
  importRsee, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { openingHeightConflict, openingHeightOfHouse, openingSpanOf } from '../dist/method/core/ventilation/opening-span.js'

const text = readFileSync(new URL('../examples/combined-house.json', import.meta.url), 'utf8')
const house = (...edits) => {
  const copy = JSON.parse(text)
  for (const edit of edits) edit(copy)
  return copy
}
const climate = teachingClimate(siteOf(house()))
const window = ({ shape }, id) => shape.levels.flatMap(level => level.openings).find(one => one.id === id)
const groupOf = ({ building }) => building.zones[0].groups[0]
const heightOf = (...edits) => groupOf(declareShape(house(...edits), climate)).openingStackHeight
const real = metres => ({ kind: 'INDIVIDUAL_HOUSING', sharedDwellingOpeningSpan: expect.closeTo(metres, 6) })
const general = { kind: 'GENERAL' }, path = 'building.zones[0].groups[0].openingStackHeight', reason = 'OPENING_HEIGHT_NOT_THAT_OF_THE_WINDOWS'
const warningsOf = async study => (await simulate(study, { indicators: ['bbio'] })).assumptionWarnings

describe('the opening height of a described house', () => {
  it('is the real one above 4 m, over the windows that open', () => {
    // The living room opens at 0.10 m. The bedrooms close at 2.50 + 0.30 + 0.90 + 1.30 = 5.00 m.
    expect(heightOf()).toEqual(real(4.9))
    // The window of the landing does not open, so it may go higher.
    expect(heightOf(target => { window(target, 'landing').heightM = 1.5 })).toEqual(real(4.9))
    expect(heightOf(target => { Object.assign(window(target, 'landing'), { heightM: 1.5, typeId: 'clear' }) })).toEqual(real(5.1))
  })

  it('is 1.5 m up to 4 m', () => {
    const higher = metres => target => { for (const { openings: [...all] } of target.shape.levels.slice(0, 1)) for (const one of all) Object.assign(one, { sillM: metres, heightM: 0.9 }) }
    // From 1.00 m to 5.00 m, and from 0.99 m.
    expect(heightOf(higher(1))).toEqual(general)
    expect(heightOf(higher(0.99))).toEqual(real(4.01))
  })

  it('counts a window in a slope up to its upper edge, and none behind a sunspace', () => {
    const source = 'Invented', small = { psiValue: 0.05, sfC: 0.002, sfE: 0.002, source }
    // The slope starts at 2.50 + 0.30 + 2.50 = 5.30 m. The window ends 2.50 m along 35°: 5.30 + 1.434 = 6.734 m.
    expect(heightOf(({ shape, envelope }) => {
      const { clear } = envelope.windowTypes
      shape.roof.openSlopes = { outline: [[7.2, 0], [10.7, 0], [10.7, 6.7], [7.2, 6.7]].map(([xM, yM]) => ({ xM, yM })), ridgeAlong: 'x',
        windows: [{ id: 'skylight', sideId: 'north', typeId: 'roof', startM: 1, upM: 1.5, widthM: 0.8, heightM: 1 }] }
      envelope.windowTypes.roof = { ...clear, inSlope: { uHorizontal: 2.08, uHorizontalWithPM: 2.08 } }
      envelope.roof = { construction: 'ORDINARY_DECLARED_ASSEMBLED', uValue: 0.16, colorClass: 'MOYEN', source }
      envelope.atticWall = { uValue: 0.2, source }
      Object.assign(envelope.junctions, { ridge: small, atticWallTop: small, atticWallFoot: small })
    })).toEqual(real(5.3 + 2.5 * 0.573576436 - 0.1))
    const low = target => Object.assign(window(target, 'kitchen'), { sillM: 0, heightM: 2.1 })
    const sunspace = ({ shape, envelope }) => {
      const glass = { uValue: 2.4, solarFactor: 0.6, lightFactor: 0.65, openShare: 0.2 }
      shape.sunspace = { sideId: 'north', startM: 5, widthM: 4, depthM: 2.5, heightM: 2.4, roofPitchDegrees: 8 }
      envelope.sunspace = { walls: glass, roof: glass, stackHeightM: 1.5, floor: { uValue: 0.5, source }, source }
      envelope.junctions.sunspaceEdge = small
    }
    expect(heightOf(low)).toEqual(real(5))
    expect(heightOf(low, sunspace)).toEqual(real(4.9))
  })

  it('stays as declared, with a warning where the windows contradict it', async () => {
    const declared = height => target => { target.openingStackHeight = height }, exact = { kind: 'INDIVIDUAL_HOUSING', sharedDwellingOpeningSpan: 4.9 }
    const study = compileShape(house(declared(general)), climate), saved = declaration(study)
    expect(groupOf(saved)).toMatchObject({ openingStackHeight: general, windowSpan: expect.closeTo(4.9, 6) })
    const [warning, ...others] = await warningsOf(study)
    expect(others).toEqual([])
    expect(warning).toMatchObject({ inputPath: path, reason })
    for (const part of ['4.9 m', 'declared 1.5 m', '§5.13.3.2.3']) expect(warning.message).toContain(part)
    // A saved declaration still has it, with or without its equipment, until the height is put right.
    expect(await warningsOf(compileDeclaration(saved, climate))).toEqual([warning])
    groupOf(saved).openingStackHeight = exact
    expect(await warningsOf(compileDeclaration(saved, climate))).toEqual([])
    // The same height, declared or found, is the same house.
    for (const height of [exact, { ...exact, sharedDwellingOpeningSpan: 4.94 }]) expect(groupOf(declareShape(house(declared(height)), climate))).not.toHaveProperty('windowSpan')
    expect(await warningsOf(compileShape(house(), climate))).toEqual([])
    expect(await warningsOf(compileShape(house(declared({ ...exact, sharedDwellingOpeningSpan: 6 })), climate))).toHaveLength(1)
  })

  it('goes into a study file and comes back', () => {
    const written = exportRsee(bioclimaticDeclaration(compile(examplePitched(), climate)))
    expect(written.xml).toContain('<Httf>4.65</Httf>')
    expect(groupOf(importRsee(written.xml).declaration).openingStackHeight).toEqual({ kind: 'OFFICIAL_INPUT_FILE', enteredHttf: 4.65 })
  })
})

describe('the opening height of a drawing', () => {
  it('is compared with its windows, and an example has the right one', async () => {
    // From 0.20 m to 2.80 + 0.80 + 1.25 = 4.85 m. The L has one storey, and the windows of a compact house have no place.
    for (const example of [examplePitched, exampleAttic]) {
      expect(example().openingStackHeight).toEqual(real(4.65))
      expect(await warningsOf(compile(example(), climate))).toEqual([])
      const [warning] = await warningsOf(compile({ ...example(), openingStackHeight: general }, climate))
      expect(warning).toMatchObject({ inputPath: path, reason })
      expect(warning.message).toContain('4.65 m')
    }
    for (const example of [exampleDrawing(), exampleHouse('electric')]) expect(await warningsOf(compile(example, climate))).toEqual([])
    const [low] = await warningsOf(compile({ ...exampleDrawing(), openingStackHeight: { kind: 'INDIVIDUAL_HOUSING', sharedDwellingOpeningSpan: 5 } }, climate))
    expect(low.message).toContain('an opening height of 1.5 m')
  })
})

describe('the rule itself', () => {
  it('stops at 15 m, needs a window, and leaves flats alone', () => {
    expect(openingSpanOf([])).toBeUndefined()
    expect([undefined, 4].map(openingHeightOfHouse)).toEqual([general, general])
    const group = { id: 'g', windowSpan: 16, openingStackHeight: { kind: 'INDIVIDUAL_HOUSING', sharedDwellingOpeningSpan: 15 } }
    expect(openingHeightConflict(1, group)).toBeUndefined()
    expect(openingHeightConflict(1, { ...group, openingStackHeight: general })).toEqual({ span: 16, asked: 15, declared: 1.5 })
    expect(openingHeightConflict(2, { ...group, openingStackHeight: general })).toBeUndefined()
  })
})
