// A described house with the insulation of its walls inside or outside the masonry: one answer that changes several things.
import { describe, expect, it } from 'vitest'
import { causeOf } from '../examples/studio/causes.ts'
import { changesBetween } from '../examples/studio/changes.ts'
import { example } from '../examples/studio/example-house.ts'
import { gbxmlWords } from '../examples/studio/gbxml-write.ts'
import { n } from '../examples/studio/i18n.ts'
import { putAside, through } from '../examples/studio/lessons.ts'
import { declare, describedInputs } from '../examples/studio/model.ts'
import { choices, settingsOf, signature } from '../examples/studio/options.ts'
import { decide, describedBy, read, write } from '../examples/studio/own.ts'
import { floorEdgeInside } from '../examples/studio/panel.ts'
import { keepQuick } from '../examples/studio/quick.ts'
import { sideProbes, sideReason } from '../examples/studio/side-reason.ts'
import { state } from '../examples/studio/store.ts'
import { readStudy, snapshot } from '../examples/studio/studies.ts'
import { leanYear } from './atelier-year.js'

const mine = (own, settings = {}) => ({ ...describedInputs({ storeys: 'two', ...own }), ...settings }),
  psiOf = inputs =>
    Object.fromEntries(Object.entries(declare(inputs).envelope.junctions).map(([kind, { psiValue }]) => [kind, psiValue])),
  offered = (inputs, side) => choices('wallSide', inputs).find(({ id }) => id === side)

describe('Walls insulated on the outside', () => {
  it('have their own junctions, window edges and depth of the glass', () => {
    const house = mine({}),
      outside = { ...house, wallSide: 'outside' },
      [a, b] = [house, outside].map(inputs => declare(inputs)),
      openings = a.shape.levels.flatMap(level => level.openings),
      along = openings.reduce((sum, { widthM }) => sum + widthM, 0),
      up = openings.reduce((sum, { heightM }) => sum + 2 * heightM, 0),
      area = describedBy(house).surfaces.walls.reduce((sum, { netM2 }) => sum + netM2, 0)
    // The gables are 14.6 m of an edge of 31.2 m: eaves 0.05 and gable 0.30.
    expect(psiOf(outside)).toEqual({ wallFloor: 0.28, intermediateFloor: 0.07, outsideCorner: 0.11, insideCorner: 0.03, wallRoof: expect.closeTo(0.05 + (0.25 * 14.6) / 31.2, 9), ridge: 0.05 }) // prettier-ignore
    // Sill 0.20 and lintel 0.05 in place of 0.10 and 0, and jambs 0.03.
    expect((b.envelope.wall.uValue - a.envelope.wall.uValue) * area).toBeCloseTo(0.15 * along + 0.03 * up, 9)
    // The glass stands nearer to the outer face, so its frame of wall takes less of the sun.
    for (const [name, { assembledSolarFactors }] of Object.entries(b.envelope.windowTypes))
      expect(assembledSolarFactors.c.sw1).toBeGreaterThanOrEqual(a.envelope.windowTypes[name].assembledSolarFactors.c.sw1)
    expect(b.shape).toEqual(a.shape)
    // The question about thermal breaks is gone, and the answer to it waits.
    expect(choices('joint', outside)).toEqual([])
    expect(psiOf({ ...outside, joint: 0.75 })).toEqual(psiOf(outside))
    // A ψ that the visitor gave stays.
    expect(psiOf({ ...outside, psi: 'wallFloor:0.4' }).wallFloor).toBe(0.4)
    expect(declare(mine({ roof: 'flat' }, { wallSide: 'outside' })).envelope.junctions.wallRoof).toMatchObject({ psiValue: 0.18, source: expect.stringMatching(/our own.*0\.77.*p\. 59/) }) // prettier-ignore
  })
  it('make the construction a class heavier while nobody has chosen it, as one change', () => {
    const house = mine({}),
      { patch } = offered(house, 'outside'),
      after = { ...house, ...patch },
      [change, ...others] = changesBetween(house, after)
    expect(patch).toEqual({ wallSide: 'outside', inertia: 4 })
    expect(others).toEqual([])
    expect(change).toMatchObject({ key: 'wallSide', back: { wallSide: 'inside', inertia: 3 }, detail: 'construction moyenne → lourde' }) // prettier-ignore
    expect(offered(after, 'inside').patch).toEqual({ wallSide: 'inside', inertia: 3 })
    const chosen = { ...house, own: decide(house.own, 'inertia') }
    expect(offered(chosen, 'outside').patch).toEqual({ wallSide: 'outside' })
  })
  it('are compared with the upper floor as it is inside, with thermal breaks or without', () => {
    for (const wallSide of ['inside', 'outside']) {
      expect(floorEdgeInside(mine({}, { wallSide }))).toContain('compté avec des rupteurs')
      expect(floorEdgeInside(mine({}, { wallSide, joint: 0.75 }))).toContain('compté sans rupteurs')
      expect(floorEdgeInside(mine({}, { wallSide, psi: 'intermediateFloor:0.4' }))).toBe('')
      expect(floorEdgeInside(mine({ storeys: 'one' }, { wallSide }))).toBe('')
    }
  })
  it('say where the junctions lose more, and what the assumed edge of the slab can make of the result', () => {
    const said = (inputs, ...more) => sideReason(inputs, {}, ...more).join(' '),
      one = mine({ storeys: 'one' })
    // 39.2 m × 0.16 and × 0.28 along the slab, and no upper floor.
    expect(said(one)).toMatch(/perdent 18\sW\/K, et 9 côté intérieur.*murs et du sol, 11,0 au lieu de 6,3.*pas de plancher d’étage.*0,28 est supposé\s: de 0,16 à 0,40/)
    expect(said({ ...one, wallSide: 'outside', inertia: 4 })).toBe(said(one))
    expect(said(mine({}))).not.toContain('pas de plancher d’étage')
    // Without thermal breaks the insulation outside saves more at the upper floor than it loses elsewhere.
    expect(said(mine({}, { joint: 0.75 }))).not.toContain('W/K')
    expect(said({ ...one, psi: 'wallFloor:0.2' })).not.toContain('supposé')
    expect(said(mine({}, { inertia: 2 }))).toBe('')
    const bbio = (own, low, high) => {
      const home = mine({ storeys: 'one', place: '37' }, { width: 10 })
      for (const [{ inputs }, value] of sideProbes(home, {}).map((probe, i) => [probe, [own, low, high][i]]))
        keepQuick(signature(inputs, {}), { bbio: { values: { bbio: value }, limits: { bbio: 70 }, over: {} } })
      return said(home)
    }
    expect(bbio(60, 59, 66)).toMatch(/de 59,0 à 66,0, contre 60,0 côté intérieur\s: ce détail peut donc changer le résultat/)
  })
  it('have no effect on a light construction, which is not asked', () => {
    const light = mine({}, { inertia: 2 })
    expect(settingsOf(light)).not.toContain('wallSide')
    expect(declare({ ...light, wallSide: 'outside' })).toEqual(declare(light))
    // An answer from before it was light can still be seen, and taken back.
    expect(settingsOf({ ...light, wallSide: 'outside' })).toContain('wallSide')
  })
  it('are in a file only where they are, and every value of the example stays given', () => {
    const saved = inputs => JSON.parse(JSON.stringify(snapshot(true, { ...state, inputs, start: undefined }))),
      outside = mine({}, { wallSide: 'outside' })
    expect(saved(mine({})).current).not.toHaveProperty('wallSide')
    expect(readStudy(saved(mine({})), true).current.wallSide).toBe('inside')
    expect(readStudy(saved(outside), true).current).toEqual(outside)
    const wrong = saved(outside)
    wrong.current.wallSide = 'middle'
    expect(() => readStudy(wrong, true)).toThrow()
    const older = saved(example),
      own = read(older.current.own)
    older.current.own = write({ ...own, decided: own.decided.filter(key => key !== 'wallSide') })
    expect(readStudy(older, true).current).toEqual(example)
    expect(gbxmlWords([], outside).leftOut.join()).toContain('côté extérieur')
  })
  it('are explained by what the two years show', { timeout: 120000 }, async () => {
    const own = mine({}).own,
      [a, b] = await Promise.all(
        [{}, { wallSide: 'outside', inertia: 4 }].map(patch => leanYear({ ...describedInputs({}), own, ...patch }))
      ),
      bbio = causeOf('wallSide', a, b, 'bbio').words
    for (const path of ['bridges', 'walls'])
      expect(bbio).toContain(`**${n(through(b, path), 0)} kWh** au lieu de ${n(through(a, path), 0)}`)
    expect(bbio).toContain(`**${n(putAside(b), 0)} kWh** au lieu de ${n(putAside(a), 0)}`)
    expect(causeOf('wallSide', a, b, 'dh').words).toMatch(/^Du côté des pièces/)
  })
})
