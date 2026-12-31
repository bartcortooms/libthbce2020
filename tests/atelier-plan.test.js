// The drawn plan of a described house: its geometry, and the one description that it shares with the short questions.
import { assumed, isEstimate } from '../examples/studio/own-form.ts'
import { asOwn, example, isExample } from '../examples/studio/example-house.ts'
import { describe, expect, it } from 'vitest'
import { compile, compileShape, declareShape, measureShape, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { offers, refusal } from '../examples/studio/equipment.ts'
import { declare, defaults, describedInputs } from '../examples/studio/model.ts'
import { choices, settingsOf, signature } from '../examples/studio/options.ts'
import { tonesOf } from '../examples/studio/colours.ts'
import { describedBy, facts, objection, read, settle, write } from '../examples/studio/own.ts'
import {
  areaOf,
  closing,
  cutCorner,
  innerOf,
  known,
  lengthOf,
  measuresOf,
  moveWall,
  nearest,
  pullWall,
  pushPart,
  setLength,
  setThick,
  sound,
  walked
} from '../examples/studio/plan-house.ts'
import { inSlope } from '../examples/studio/own-glass.ts'
import { modelOf } from '../examples/studio/model-parts.ts'
import { relevant } from '../examples/studio/changes.ts'
import { colouredRoofs } from '../examples/studio/colours.ts'
import { pergolaTrouble } from '../examples/studio/plan-pergola.ts'
import { describedMassing } from '../examples/studio/own-massing.ts'
import { sunspaceTrouble } from '../examples/studio/plan-sunspace.ts'
import { coveredBy, garageFacts, garageTrouble } from '../examples/studio/plan-garage.ts'
import { insist, inRoof, place, settleOpenings, trouble } from '../examples/studio/plan-openings.ts'
import { follow, lowerFacts, merge, raise, stepsOf, upperTrouble } from '../examples/studio/plan-upper.ts'
import { typed } from '../examples/studio/field.ts'
import { brought, planBehind, withoutPlan, withPlan } from '../examples/studio/plan-own.ts'
import { undecided } from '../examples/studio/own-range.ts'
import { bridgesOf, withPsi } from '../examples/studio/junctions.ts'
import { goneWords, pushWithOpenings } from '../examples/studio/plan-push.ts'
import { EAVES, VERGE } from '../examples/studio/house-measures.ts'
import { gablesIn, roofOver } from '../examples/studio/roof-any.ts'
import { planText, readPlan } from '../examples/studio/plan-text.ts'
import { readLink, readStudy, snapshot } from '../examples/studio/studies.ts'
import { state } from '../examples/studio/store.ts'

const copy = plan => ({
  ...plan,
  pts: [...plan.pts],
  walls: plan.walls.map(wall => ({ ...wall })),
  openings: plan.openings.map(opening => ({ ...opening }))
})
const behind = own => planBehind(describedBy({ own: write(own) }))
const lengths = plan => plan.pts.map((_, i) => lengthOf(plan, i))
const room = { ceiling: 2.5, pitch: 45, knee: 1, thick: 0.35 }
const glassOf = own => describedBy({ own: write(own) }).surfaces.windowsM2
const legs = (...list) => list.map(([way, length]) => ({ way, length }))
/** An L of 12 × 9.50 m without a corner of 3.60 × 3.20 m: 114 − 11.52 m² outside. */
const paper = legs(['right', 8.4], ['up', 3.2], ['right', 3.6], ['up', 6.3], ['left', 12], ['down', 9.5])

describe('The walls of a drawn plan', () => {
  it('take typed lengths one after the other round the house', () => {
    const plan = behind({})
    expect(lengths(plan)).toEqual([12, 9, 12, 9])
    expect(known(plan)).toEqual([false, false, false, false])
    setLength(plan, 0, 10.4)
    expect(known(plan)).toEqual([true, false, true, false])
    setLength(plan, 1, 7.25)
    expect(lengths(plan)).toEqual([10.4, 7.25, 10.4, 7.25])
    expect(known(plan)).toEqual([true, true, true, true])
    for (const wrong of [0.1, 41]) expect(() => setLength(plan, 0, wrong)).toThrow(/0,30 à 40/)
  })
  it('keep the lengths that were typed before in an L', () => {
    const plan = behind({})
    cutCorner(plan, 1)
    ;[8.4, 3.2, 3.6, 6.3].forEach((length, i) => setLength(plan, i, length))
    expect(lengths(plan)).toEqual([8.4, 3.2, 3.6, 6.3, 12, 9.5])
    expect(known(plan).every(Boolean)).toBe(true)
    expect(areaOf(plan.pts)).toBeCloseTo(114 - 11.52, 9)
  })
  it('lose one corner and get it back, wherever it is', () => {
    ;[
      [0, 'front-left'],
      [1, 'front-right'],
      [2, 'back-right'],
      [3, 'back-left']
    ].forEach(([at, corner]) => {
      const plan = behind({ width: 12, depth: 10 })
      cutCorner(plan, at)
      expect(measuresOf(plan)).toMatchObject({ width: 12, depth: 10, corner, cutWidth: 4.2, cutDepth: 3.5 })
      // What was known of the whole walls is still known.
      expect(known(plan).filter(Boolean)).toHaveLength(2)
      // The library calculates any outline with right angles, so another corner can go too.
      const more = copy(plan)
      cutCorner(
        more,
        plan.pts.findIndex((_, i) => !insideAt(plan, i) && !insideAt(plan, (i + 1) % 6) && !insideAt(plan, (i + 5) % 6))
      )
      sound(more)
      expect(more.pts).toHaveLength(8)
      cutCorner(
        plan,
        plan.pts.findIndex((_, i) => insideAt(plan, i))
      )
      expect(measuresOf(plan)).toMatchObject({ width: 12, depth: 10, corner: 'none' })
    })
  })
  it('are refused where no room would be left', () => {
    const plan = behind({})
    expect(() => moveWall(copy(plan), 0, -10)).toThrow(/mur suivant/)
    pullWall(plan, 0, -7.5)
    expect(() => sound(plan)).toThrow(/trop peu de place/)
  })
  it('come from a round of the paper plan, in either sense and from any corner', () => {
    const outline = { width: 12, depth: 9.5, corner: 'front-right', cutWidth: 3.6, cutDepth: 3.2 }
    expect(closing(paper.slice(0, 4))).toEqual(paper.slice(4))
    expect(measuresOf(walked(paper))).toEqual(outline)
    expect(measuresOf(walked([...paper.slice(3), ...paper.slice(0, 3)]))).toEqual(outline)
    const back = { left: 'right', right: 'left', up: 'down', down: 'up' }
    expect(measuresOf(walked(paper.toReversed().map(({ way, length }) => ({ way: back[way], length }))))).toEqual(
      outline
    )
    // A start in the middle of a wall leaves no corner there.
    expect(walked([{ way: 'right', length: 4 }, ...paper.slice(1), { way: 'right', length: 4.4 }]).pts).toHaveLength(6)
    expect(closing(paper.slice(0, 1))).toBeUndefined()
    const step = legs(
      ['right', 4],
      ['up', 2],
      ['right', 4],
      ['down', 2],
      ['right', 4],
      ['up', 9],
      ['left', 12],
      ['down', 9]
    )
    // A U, with its court of 4 × 2 m in front.
    expect(walked(step).pts).toHaveLength(8)
    expect(areaOf(walked(step).pts)).toBeCloseTo(12 * 9 - 4 * 2, 9)
    step[1] = { way: 'up', length: 7.5 }
    step[3] = { way: 'down', length: 7.5 }
    expect(() => walked(step)).toThrow(/trop peu de place/)
  })
  it('read a length as people write it', () => {
    expect(['8,40', '8.4', ' 8,40 m', '12', ',5'].map(typed)).toEqual([8.4, 8.4, 8.4, 12, 0.5])
    expect(['', 'abc'].map(typed)).toEqual([undefined, undefined])
  })
})
/** A rectangle of 34 × 10 m with teeth of 1 m along its front: four walls more for each. */
const comb = teeth => {
  const plan = behind({ width: 14, depth: 10 })
  setLength(plan, 0, 34)
  plan.openings = []
  for (let k = 0; k < teeth; k++) pushPart(plan, 4 * k, 2, 5, 1)
  return plan
}
describe('A part of a wall pushed in or out', () => {
  it('leaves the openings where they are, and names one that has no place left', () => {
    const plan = behind({ width: 14, depth: 10 }),
      was = copy(plan)
    plan.openings = [
      { id: 'a', wall: plan.walls[0].id, level: 'ground', kind: 'window', at: 1, w: 1.2, h: 1.25, sill: 0.9 },
      { id: 'b', wall: plan.walls[0].id, level: 'ground', kind: 'bay', at: 6, w: 2, h: 2.15, sill: 0 },
      // It stands over the end of the part, and is wider than what is left on either side.
      { id: 'c', wall: plan.walls[0].id, level: 'ground', kind: 'bay', at: 8.5, w: 4, h: 2.15, sill: 0 },
      ...plan.openings.filter(({ wall }) => wall !== plan.walls[0].id)
    ]
    const taken = pushWithOpenings(plan, 0, 5, 9.5, -3),
      place = id => {
        const { wall, at } = plan.openings.find(item => item.id === id),
          [x, y] = plan.pts[plan.walls.findIndex(item => item.id === wall)]
        return [x + at, y]
      }
    expect(plan.pts).toHaveLength(8)
    expect(areaOf(plan.pts)).toBeCloseTo(140 - 4.5 * 3, 9)
    expect(place('a')).toEqual([1, 0])
    expect(place('b')).toEqual([6, 3])
    const others = ({ openings, walls }) => openings.filter(({ wall }) => walls.slice(-3).some(({ id }) => id === wall))
    expect(others(plan)).toEqual(others(was))
    expect(taken.gone.map(({ id }) => id)).toEqual(['c'])
    expect(goneWords(was, 0, taken)).toMatch(/mur du devant.*baie coulissante de 4,00 × 2,15.m, à 8,50.m du bout gauche/)
  })
  it('gives up to 24 walls, which the text of the plan holds', () => {
    const plan = comb(5)
    plan.walls[21].u = 0.2
    plan.openings = [{ id: 'x', wall: plan.walls[20].id, level: 'ground', kind: 'window', at: 5, w: 1, h: 1, sill: 1 }]
    plan.placed = ['ground']
    sound(plan)
    // The round begins at the first tooth, which stands two walls further.
    const text = planText(plan),
      again = readPlan(text)
    expect(text).toMatch(/_i19-200_gw18-500-/)
    expect(again.pts).toHaveLength(24)
    expect(again.walls[19].u).toBe(0.2)
    expect(planText(again)).toBe(text)
    pushPart(plan, 20, 2, 5, 1)
    expect(() => sound(plan)).toThrow(/24 murs au plus/)
  })
  it('is refused in words where the library would refuse the outline', () => {
    const court = behind({ width: 14, depth: 10 })
    pushPart(court, 0, 5, 9, -8.5)
    expect(() => sound(court)).toThrow(/trop peu de place/)
    const slit = behind({ width: 14, depth: 10 })
    pushPart(slit, 0, 5, 5.8, -3)
    expect(() => sound(slit)).toThrow(/moins de 1 m entre deux murs/)
    // Two inside corners that nearly touch.
    const neck = { pts: [[0, 0], [6, 0], [6, 5], [12, 5], [12, 11], [5, 11], [5, 6], [0, 6]] } // prettier-ignore
    expect(() => sound(neck)).toThrow(/trop peu de place/)
  })
  it('leaves one lower roof in a court of the upper floor, sloping out of it', () => {
    const plan = behind({ width: 14, depth: 11, storeys: 'two' })
    raise(plan)
    plan.upper.openings = []
    pushPart(plan.upper, 0, 4.7, 9.4, -4)
    const facts = lowerFacts(plan.upper, plan, { kind: 'attic', rise: 0.8 }, {
      openings: [], ceiling: 2.5, between: 0.3, roof: 'attic', pitch: 35, joined: () => false
    }) // prettier-ignore
    // One slope over 4 m from the wall at its end, and none from the two walls that face each other.
    expect(facts.outerM2).toBeCloseTo((4 - 0.35) * 4.7 * Math.hypot(1, 0.8 / 4), 6)
    expect(facts.gableM).toBe(0)
    // Along the sides the roof rises above the floor upstairs for a part only: a triangle of 0.5 m high over 2.5 m.
    const sides = facts.hidden.filter(({ wall }) => wall !== 2)
    expect(sides).toHaveLength(2)
    for (const { areaM2 } of sides) expect(areaM2).toBeCloseTo(((4 - 0.35) * 0.5 ** 2) / (2 * 0.8), 6)
  })
  it('has the junctions of the declaration, for a U upstairs over a rectangle', () => {
    const own = { width: 14, depth: 11, storeys: 'two' },
      plan = behind(own)
    raise(plan)
    plan.upper.openings = []
    pushPart(plan.upper, 0, 4.7, 9.4, -4)
    const inputs = describedInputs(withPlan(own, plan)),
      house = declare(inputs),
      { rows, total } = bridgesOf(inputs),
      lengths = {
        // Between interior faces: around the U, around the rectangle, and six and four corners of 2.5 m.
        wallRoof: 2 * (13.3 + 10.3) + 2 * 4,
        wallFloor: 2 * (13.3 + 10.3),
        outsideCorner: (6 + 4) * 2.5,
        insideCorner: 2 * 2.5,
        // The court is 4.7 m wide between the outer faces of its walls, and 5.4 m between the inner ones.
        lowerWallRoof: 4.7,
        roofStep: 2 * 4 + 5.4,
        intermediateFloor: 2 * (13.3 + 10.3) + 2 * 4 - (2 * 4 + 5.4)
      }
    expect(Object.fromEntries(rows.map(({ kind, lengthM }) => [kind, lengthM]))).toEqual(
      Object.fromEntries(Object.entries(lengths).map(([kind, lengthM]) => [kind, expect.closeTo(lengthM, 9)]))
    )
    const { linearThermalBridges } = declareShape(house, teachingClimate(siteOf(house))).building.envelope
    expect(total).toBeCloseTo(
      linearThermalBridges.reduce((sum, { length, psiValue, bFactor }) => sum + length * psiValue * bFactor, 0),
      9
    )
  })
  it('has the roof that the library measures, with gables and with hips', () => {
    const plan = behind({ width: 14, depth: 10 })
    pushWithOpenings(plan, 0, 4.7, 9.4, -4)
    plan.placed = ['ground']
    for (const ends of ['gables', 'hips']) {
      const { shape, surfaces } = describedBy({ own: write(withPlan({ ends, pitch: 45 }, plan)) }),
        outline = shape.outline.map(({ xM, yM }) => [xM, yM]),
        gables = ends === 'hips' ? [] : gablesIn(outline),
        inner = i => lengthOf({ pts: outline }, i) - 0.7,
        triangles = gables.reduce((sum, i) => sum + inner(i) ** 2 / 4, 0),
        { slopes } = roofOver(outline, gables),
        inPlan = slopes.reduce((sum, { corners }) => sum + areaOf(corners.map(([p]) => p)), 0),
        out = i => (gables.includes(i) ? VERGE : EAVES),
        around = outline.reduce((sum, _, i) => sum + lengthOf({ pts: outline }, i) * out(i), 0),
        // At an outside corner the two overhangs meet in a small rectangle; at an inside one they overlap.
        corners = outline.reduce((sum, _, i) => sum + out(i) * out((i + 7) % 8) * (insideAt({ pts: outline }, i) ? -1 : 1), 0)
      expect(gables).toHaveLength(ends === 'hips' ? 0 : 2)
      expect(surfaces.atticOuterM2).toBeCloseTo(surfaces.footprintM2 * Math.SQRT2 + triangles, 9)
      // The picture covers the house and its overhangs, without a gap.
      expect(inPlan).toBeCloseTo(areaOf(outline) + around + corners, 6)
    }
  })
})
const insideAt = ({ pts }, i) => {
  const count = pts.length,
    [a, b, c] = [pts[(i + count - 1) % count], pts[i], pts[(i + 1) % count]]
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < 0
}

describe('The openings of a drawn plan', () => {
  it('stand between the walls, and a guess gives way to what was said', () => {
    const plan = behind({})
    plan.openings = []
    place(plan, 0, 'ground', 'bay', 'a', room)
    expect(plan.openings[0]).toMatchObject({ w: 2.4, at: 4.8 })
    place(plan, 0, 'ground', 'window', 'b', room)
    expect(plan.openings.map(opening => trouble(plan, opening, room))).toEqual([undefined, undefined])
    Object.assign(plan.openings[1], { at: 5, assumed: true })
    expect(trouble(plan, plan.openings[0], room)).toMatch(/chevauchent/)
    settleOpenings(plan, room)
    expect(plan.openings.map(({ id }) => id)).toEqual(['a'])
    expect(trouble(plan, { ...plan.openings[0], h: 2.6 }, room)).toMatch(/plafond \(2,50 m\)/)
    expect(trouble(plan, { ...plan.openings[0], w: 12 }, room)).toMatch(/Plus large/)
  })
  it('stay under the slopes, and only on the gables', () => {
    const plan = behind({ storeys: 'slopes' })
    plan.openings = []
    place(plan, 1, 'slopes', 'window', 'a', room)
    // 45° from a low wall of 1 m: a window up to 2.15 m stands at least 1.15 m from the inside of the wall.
    expect(trouble(plan, { ...plan.openings[0], at: 0.35 + 1.15 }, room)).toBeUndefined()
    expect(trouble(plan, { ...plan.openings[0], at: 0.35 + 1.1 }, room)).toMatch(/pente du toit/)
    expect(trouble(plan, { ...plan.openings[0], wall: plan.walls[0].id }, room)).toMatch(/un mètre de haut/)
  })
})

describe('One description for the questions and the plan', () => {
  const houses = [
    {},
    { width: 13.5, frontBeside: 'trees' },
    { storeys: 'two', corner: 'back-left', leftBeside: 'joined' },
    { storeys: 'slopes', width: 9, depth: 11, front: 90 }
  ]
  it('draws what the calculation has, and changes nothing by being opened', () => {
    for (const own of houses) {
      const { answers, shape, surfaces } = describedBy({ own: write(own) }),
        plan = behind(own),
        windows = plan.openings.filter(({ kind }) => kind !== 'door')
      expect(areaOf(innerOf(plan))).toBeCloseTo(surfaces.footprintM2, 6)
      expect(windows).toHaveLength(shape.levels.flatMap(level => level.openings).length)
      expect(plan.openings.every(({ assumed }) => assumed)).toBe(true)
      expect(plan.openings.filter(({ kind }) => kind === 'door')).toHaveLength(1)
      plan.openings = []
      expect(settle(withPlan(own, plan))).toEqual(answers)
    }
    expect(withPlan({ width: 13.5 }, behind({ width: 13.5 }))).toEqual({ width: 13.5 })
  })
  it('gives a rectangle back to the questions, and keeps what they cannot say', () => {
    const plan = behind({ frontGlass: 9 })
    setLength(plan, 0, 13.4)
    plan.openings = []
    expect(withPlan({ frontGlass: 9 }, plan)).toEqual({ frontGlass: 9, width: 13.4 })
    // The questions go by ten centimetres.
    setLength(plan, 0, 13.43)
    const own = withPlan({ frontGlass: 9, place: '67' }, plan)
    expect(own).toEqual({ frontGlass: 9, place: '67', plan: 'e1343k.n900.w1343.s900' })
    expect(settle(own)).toMatchObject({ width: 13.43, depth: 9, frontGlass: 9 })
    expect(withoutPlan(own)).toEqual({ frontGlass: 9, place: '67', width: 13.4 })
  })
  it('calculates the windows where they were placed', () => {
    const plan = behind({})
    plan.placed = ['ground']
    plan.openings = []
    place(plan, 1, 'ground', 'window', 'a', room)
    place(plan, 0, 'ground', 'door', 'b', room)
    plan.openings[1].w = 1
    const own = withPlan({ frontGlass: 9 }, plan),
      inputs = describedInputs(own),
      { shape, envelope } = declare({ ...inputs, shutters: false }),
      { answers, doorM2 } = describedBy(inputs)
    expect(own).not.toHaveProperty('frontGlass')
    expect(shape.levels[0].openings).toEqual([
      {
        id: 'g0',
        sideId: 'right',
        typeId: 'casement-right-120-125',
        startM: 3.9,
        sillM: 0.9,
        widthM: 1.2,
        heightM: 1.25
      }
    ])
    expect(answers).toMatchObject({ frontGlass: 0, rightGlass: 1.5, backGlass: 0, leftGlass: 0 })
    // The door that was drawn is averaged into the walls in the place of the assumed one: 2.15 m² at 1.1.
    expect(doorM2).toBeCloseTo(2.15, 9)
    const netM2 = measureShape(shape).walls.reduce((sum, wall) => sum + wall.netM2, 0)
    // Its door, and the sill of its one window of 1.20 m.
    expect(envelope.wall.uValue).toBeCloseTo(0.22 + (2.15 * (1.1 - 0.22) + 1.2 * 0.1) / netM2, 9)
  })
  it('keeps the windows of each kind of upper floor, and of a wall that is joined for a while', () => {
    const plan = behind({ storeys: 'two' })
    plan.placed = ['ground', 'two']
    const own = withPlan({ storeys: 'two' }, plan),
      all = glassOf(own)
    expect(glassOf({ ...own, storeys: 'one' })).toBeLessThan(all)
    expect(glassOf({ ...own, storeys: 'slopes' })).toBeGreaterThan(glassOf({ ...own, storeys: 'one' }))
    expect(glassOf({ ...own, leftBeside: 'joined' })).toBeLessThan(all)
    expect(read(write(own))).toEqual(own)
  })
  it('gives no figures for a house with an opening that does not fit', () => {
    const own = { plan: 'e1200k.n900k.w1200k.s900k_gw0-300-120-200-60.w1-300-120-125-90', ceiling: 2.7 }
    expect(objection(own)).toBeUndefined()
    // 0.60 + 2.00 m under a ceiling of 2.50 m.
    expect(objection({ ...own, ceiling: 2.5 })).toMatch(/^Fenêtre, mur du devant\. Plus haut que le plafond \(2,50 m\)/)
    expect(() => read(JSON.stringify({ ...own, ceiling: 2.5 }))).toThrow(/plafond/)
    expect(() => describedBy({ own: write({ ...own, ceiling: 2.5 }) })).toThrow(/plafond/)
    expect(nearest(2.7, 2.3, value => !objection({ ...own, ceiling: value }), 0.05)).toBeCloseTo(2.6, 9)
    // One that was placed does not move or shrink by itself.
    const plan = planBehind(describedBy({ own: write(own) }))
    setLength(plan, 0, 4)
    settleOpenings(plan, room)
    expect(plan.openings[0]).toMatchObject({ at: 3, w: 1.2 })
    expect(trouble(plan, plan.openings[0], room)).toMatch(/Dépasse/)
    expect(() => insist(plan, plan.openings[0], room)).toThrow(/Dépasse/)
  })
  it('assumes again what was out of sight and no longer fits', () => {
    const plan = 'e1200.n900.w1200.s900_g_tw0-300-120-200-60',
      before = { plan, ceiling: 2.5, storeys: 'one' },
      { own, words } = brought(before, { ...before, storeys: 'two' })
    expect(objection(before)).toBeUndefined()
    expect(own.plan).toBe('e1200.n900.w1200.s900_g')
    expect(words).toMatch(/de nouveau supposées/)
    expect(objection(own)).toBeUndefined()
    // What was in sight is not taken away: the answer is refused.
    const seen = { plan, ceiling: 2.7, storeys: 'two' }
    expect(objection(brought(seen, { ...seen, ceiling: 2.5 }).own)).toMatch(/étage|plafond/)
  })
  it('refuses a plan that is none', () => {
    const good = 'e1200k.n900.w1200.s900_gw0-300-120-125-90~'
    expect(planText(readPlan(good))).toBe(good)
    for (const plan of [
      'e1200.n900.w1200',
      'e1200.n900.w1100.s900',
      'e1200.s900.w1200.n900',
      'e1200.n100.w1200.s100',
      good + '_g',
      good + '.x0-1-100-100-0',
      good + '.w7-100-100-100-0',
      'n900.w1200.s900.e1200',
      4
    ])
      expect(() => read(JSON.stringify({ plan })), String(plan)).toThrow()
  })
  it('goes into a file and a link, and an older house still opens', () => {
    const plan = behind({ storeys: 'two' })
    plan.placed = ['ground', 'two']
    cutCorner(plan, 1)
    settleOpenings(plan, room)
    const inputs = describedInputs(withPlan({ storeys: 'two' }, plan)),
      session = { ...state, inputs, start: { inputs: { ...inputs, wall: 0.3 } } },
      saved = snapshot(true, session)
    expect(readStudy(JSON.parse(JSON.stringify(saved)), true).current.own).toBe(inputs.own)
    const link = '#study=' + encodeURIComponent(JSON.stringify(saved))
    expect(readLink(link).reference.own).toBe(inputs.own)
    expect(link.length).toBeLessThan(4000)
    const older = '{"width":13,"corner":"front-left","frontGlass":9,"decided":["wall"]}'
    expect(facts(older)).toBe('{"corner":"front-left","width":13,"frontGlass":9}')
  })
})

/** A house of 12 × 9 m with an upper floor of 7 × 9 m over its left end. */
const stepped = 'e1200k.n900k.w1200k.s900k_u0-0.e700k.n900.w700.s900'
describe('An upper floor smaller than the ground floor', () => {
  const above = { openings: [], ceiling: 2.5, between: 0.3, roof: 'attic', pitch: 20, joined: () => false }
  it('leaves the areas of a lean-to, by hand', () => {
    const plan = readPlan(stepped),
      { kind, rise, outerM2, hidden } = lowerFacts(plan.upper, plan, {}, above),
      tan = Math.tan((20 * Math.PI) / 180),
      // From the wall of the upper floor to the inside of the wall below, and between the two walls beside it.
      ceilingM2 = (12 - 7 - 0.35) * (9 - 0.7)
    expect(stepsOf(plan.upper, plan.pts)).toEqual([[], [{ from: 0, to: 9, depth: 5 }], [], []])
    expect(kind).toBe('attic')
    expect(rise).toBeCloseTo(5 * tan, 2)
    // One slope, and a triangle at each end of it.
    expect(outerM2).toBeCloseTo((ceilingM2 * Math.hypot(5, rise)) / 5 + 5 * rise, 9)
    // It hides the wall above the floor between the storeys.
    expect(hidden).toEqual([{ wall: 1, areaM2: expect.closeTo((9 - 0.7) * (rise - 0.3), 9) }])
    // Joined houses at both ends leave the slope alone.
    expect(lowerFacts(plan.upper, plan, {}, { ...above, joined: () => true }).outerM2).toBeCloseTo(
      (ceilingM2 * Math.hypot(5, rise)) / 5,
      9
    )
    // A window with its sill at 0.90 m keeps it at 0.90 + 0.30 − 0.05 m, and a door-high one leaves it flat.
    const window = sill => ({ ...above, pitch: 35, openings: [{ wall: 1, at: 2, w: 1, sill }] })
    expect(lowerFacts(plan.upper, plan, {}, window(0.9))).toMatchObject({ rise: 1.15, most: 1.15, kind: 'attic' })
    expect(lowerFacts(plan.upper, plan, {}, window(0))).toMatchObject({ most: 0.25, kind: 'flat' })
  })
  it('has hips round its outside corners', () => {
    const plan = readPlan('e1000.n1000.w1000.s1000_u200-200.e600.n600.w600.s600'),
      { rise, outerM2 } = lowerFacts(plan.upper, plan, { rise: 1 }, above)
    expect(rise).toBe(1)
    // The same slope of 1 in 2 on every side, over the ceiling between the walls: 9.30² − 6².
    expect(outerM2).toBeCloseTo((9.3 * 9.3 - 36) * Math.hypot(1, 0.5), 9)
  })
  it('stands on the ground floor, above its walls or well back', () => {
    const plan = readPlan(stepped),
      moved = by => {
        const next = JSON.parse(JSON.stringify(plan))
        moveWall(next.upper, 1, by)
        return upperTrouble(next)
      }
    expect(moved(0)).toBeUndefined()
    expect(moved(4.6)).toBeUndefined()
    expect(moved(4.8)).toMatch(/0,40 m/)
    expect(moved(5.2)).toMatch(/au-dessus du vide/)
  })
  it('begins as the floor below, follows its walls, and becomes one with it again', () => {
    const plan = readPlan('e1200.n900.w1200.s900_g_tw1-300-120-125-90')
    raise(plan)
    expect(upperTrouble(plan)).toBeUndefined()
    moveWall(plan.upper, 1, -5)
    expect(planText(plan)).toBe('e1200.n900.w1200.s900_u0-0.e700.n900.w700.s900_g_tw1-300-120-125-90')
    const was = JSON.parse(JSON.stringify(plan))
    // The back wall is common to both, the right one is not.
    moveWall(plan, 2, 1)
    moveWall(plan, 1, 1)
    follow(plan, was)
    expect(measuresOf(plan.upper)).toMatchObject({ width: 7, depth: 10 })
    moveWall(plan.upper, 1, 6)
    merge(plan)
    expect(plan.upper).toBeUndefined()
    expect(planText(plan)).toBe('e1300.n1000.w1300.s1000_g_tw1-300-120-125-90')
  })
  it('is calculated with its own walls, windows and roofs', () => {
    const own = { storeys: 'two', rightBeside: 'joined', plan: stepped + '_ra.h100.u200_g_tw1-300-120-125-90' },
      inputs = describedInputs(own),
      { shape, envelope } = declare(inputs),
      { step, windowsM2, habitableM2 } = measureShape(shape)
    expect(planText(readPlan(own.plan))).toBe(own.plan)
    expect(step).toMatchObject({
      upperFootprintM2: expect.closeTo(6.3 * 8.3, 9),
      lowerRoofM2: expect.closeTo(4.65 * 8.3, 9)
    })
    expect(windowsM2).toBeCloseTo(1.5, 9)
    // The joined house stands before the upper wall that steps back, and touches the one below.
    expect(shape.sides[1]).toMatchObject({ beyond: 'HEATED_NEIGHBOUR' })
    expect(shape.levels[1].sides[1]).toMatchObject({ id: 'right-up', beyond: 'OUTSIDE', obstacle: { distanceM: 5 } })
    expect(habitableM2).toBe(Math.round((11.3 * 8.3 + 6.3 * 8.3) * 0.95))
    expect(envelope.lowerCeiling.uValue).toBe(0.2)
    expect(envelope).not.toHaveProperty('lowerRoof')
    expect(objection({ ...own, plan: own.plan.replace('h100', 'h200') })).toMatch(/toit bas/)
    expect(withoutPlan(own)).not.toHaveProperty('plan')
    // Without a storey it waits, and it comes back.
    expect(measureShape(declare(describedInputs({ ...own, storeys: 'one' })).shape)).not.toHaveProperty('step')
  })
  it('has the junctions of its own outlines, under both roofs', () => {
    const of = (plan, more) => {
        const { junctions } = declare(describedInputs({ storeys: 'two', ...more, plan })).envelope
        return Object.fromEntries(Object.entries(junctions).map(([kind, { psiValue }]) => [kind, psiValue]))
      },
      between = share => expect.closeTo(0.04 + 0.03 * share, 9)
    // The upper floor is 6.3 × 8.3 m inside, with gables of 6.3 m. The lean-to has eaves of 8.3 m and two ends of 4.65 m.
    expect(of(stepped)).toMatchObject({
      wallRoof: between(12.6 / 29.2),
      lowerWallRoof: between(9.3 / (8.3 + 9.3)),
      roofStep: 0.26,
      intermediateFloor: 0.26
    })
    expect(of(stepped)).not.toHaveProperty('garageEdge')
    expect(of(stepped + '_rf').lowerWallRoof).toBe(0.18)
    // With hips all round, the whole edge lies under the eaves.
    expect(of('e1000.n1000.w1000.s1000_u200-200.e600.n600.w600.s600').lowerWallRoof).toBeCloseTo(0.04, 9)
    // An L above the same L has the ends of its two wings: 7 m in front and 5 m on the right, outside.
    expect(of('e700.n400.e500.n500.w1200.s900').wallRoof).toEqual(between((6.3 + 4.3) / (2 * (11.3 + 8.3))))
    // A rectangle over an L has the gables of a rectangle.
    expect(of('e700.n400.e500.n500.w1200.s900_u0-400.e1200.n500.w1200.s500').wallRoof).toEqual(
      between(8.6 / (2 * (11.3 + 4.3)))
    )
    expect(of('e1200.n900.w1200.s900_c1-200-600-350', { storeys: 'one' }).garageEdge).toBe(0.05)
  })
})

describe('The thickness of the outer walls', () => {
  const thick = (plan, cm) => ({ plan: plan.replace(/^[^_]+/, '$&_w' + cm) }),
    house = 'e1200k.n900k.w1200k.s900k_gw0-300-120-140-90.w1-300-120-125-90',
    of = own => describedBy({ own: write(own) })
  it('is 35 cm until somebody says so, and then goes into the text of the plan', () => {
    expect(of({ plan: house }).shape.wallThicknessM).toBe(0.35)
    expect(planText(readPlan(house))).toBe(house)
    const { plan } = thick(house, 28)
    expect(readPlan(plan).thick).toBe(0.28)
    expect(planText(readPlan(plan))).toBe(plan)
    for (const wrong of ['w14', 'w61', 'w2', 'w028', 'w28_w28'])
      expect(() => readPlan(house.replace('_', '_' + wrong + '_'))).toThrow()
  })
  it('stays with a plain rectangle, which the questions alone would lose', () => {
    const plan = behind({ width: 12, depth: 9 })
    setThick(plan, 0.28)
    const own = withPlan({ width: 12, depth: 9 }, plan)
    expect(own.plan).toMatch('_w28')
    expect(of(own).shape.wallThicknessM).toBe(0.28)
    expect(planBehind(of(withoutPlan(own))).thick).toBeUndefined()
  })
  it('has limits, and says them', () => {
    const plan = behind({})
    for (const wrong of [0.14, 0.61, 28]) expect(() => setThick(plan, wrong)).toThrow(/15 à 60 cm/)
  })
  it('takes its room from the inside, and leaves the insulation as assumed', () => {
    const [usual, thin] = [of({ plan: house }), of(thick(house, 20))]
    expect(usual.surfaces.footprintM2).toBeCloseTo(11.3 * 8.3, 6)
    expect(thin.surfaces.footprintM2).toBeCloseTo(11.6 * 8.6, 6)
    const of20 = declare(describedInputs(thick(house, 20))).envelope,
      of35 = declare(describedInputs({ plan: house })).envelope
    // The door and the boxes are shared out over a little more wall. Without them the wall is the same.
    expect(of20.wall.source.split(' averaged')[0]).toBe(of35.wall.source.split(' averaged')[0])
    expect(of20.wall.uValue).toBeCloseTo(of35.wall.uValue, 2)
    expect(of20.slab.effectiveFloorResistance).toBe(of35.slab.effectiveFloorResistance)
    expect([of20.slab.wallThickness, of35.slab.wallThickness]).toEqual([0.2, 0.35])
  })
  it('shades the windows more in a thicker wall', () => {
    const solar = cm => {
      const { windowTypes } = declare(describedInputs(thick(house, cm))).envelope
      return Object.values(windowTypes)[0].assembledSolarFactors.c.sw1
    }
    expect(solar(20)).toBeGreaterThan(solar(35))
    expect(solar(15)).toBeGreaterThan(solar(20))
    // The glazing stays 20 cm in, at the insulation.
    expect(solar(60)).toBe(solar(35))
  })
  it('is that of the upper floor too, which steps back by more', () => {
    const plan = readPlan('e1200k.n900k.w1200k.s900k_w55_u0-0.e700k.n900.w700.s900')
    expect(plan.upper.thick).toBe(0.55)
    expect(upperTrouble(plan)).toBeUndefined()
    const near = readPlan('e1200.n900.w1200.s900_w55_u0-0.e1150.n900.w1150.s900')
    expect(upperTrouble(near)).toMatch('0,60 m')
  })
  it('is where a slope begins, for a window in it', () => {
    const roof = { kind: 'roof', w: 0.78, h: 0.98, sill: 1.3 }
    expect(inRoof(roof, { ...room, thick: 0.2 }).from).toBeCloseTo(inRoof(roof, room).from - 0.15, 9)
  })
})

describe('A garage against the house', () => {
  const at = text => readPlan('e1200.n900.w1200.s900_' + text)
  it('has the free walls and the roof of the drawing', () => {
    const plan = at('c1-200-600-350'),
      open = () => false
    expect(coveredBy(plan, 1)).toEqual([2, 8])
    expect(coveredBy(plan, 0)).toBeUndefined()
    expect(garageTrouble(plan, open, 2.5, false)).toBeUndefined()
    // Three walls 2.50 m high, and a flat roof.
    expect(garageFacts(plan, { roof: 'flat', pitch: 35 }).outerM2).toBeCloseTo((6 + 3.5 + 3.5) * 2.5 + 6 * 3.5, 9)
    // At 45° its two slopes are √2 as large, and the gable at the far end is 6 × 3 / 2 m².
    expect(garageFacts(plan, { roof: 'sloped', pitch: 45 }).outerM2).toBeCloseTo(13 * 2.5 + 21 * Math.SQRT2 + 9, 9)
  })
  it('touches two walls in the hollow corner of an L', () => {
    // The hollow is 5 × 4 m, in front on the right.
    const plan = readPlan('e700.n400.e500.n500.w1200.s900_c1-0-400-300')
    expect(plan.pts.map((_, i) => coveredBy(plan, i))).toEqual([
      undefined,
      [0, 4],
      [0, 3],
      undefined,
      undefined,
      undefined
    ])
    expect(garageFacts(plan, { roof: 'flat', pitch: 0 }).outerM2).toBeCloseTo((14 - 7) * 2.5 + 12, 9)
  })
  it('says where it cannot stand', () => {
    const why = (text, joined = () => false, up = false) => garageTrouble(at(text), joined, 2.5, up)
    expect(why('c1-880-600-350')).toMatch(/ne toucherait plus/)
    expect(why('c1-200-600-350', i => i === 1)).toMatch(/maison voisine/)
    expect(why('c1-200-600-350.h300', undefined, true)).toMatch(/le long de l’étage/)
    expect(why('c1-200-600-350.h300')).toBeUndefined()
    expect(garageTrouble(readPlan('e700.n400.e500.n500.w1200.s900_c2--100-600-350'), () => false, 2.5, false)).toMatch(
      /dans la maison/
    )
  })
  it('leaves no window behind it', () => {
    const own = { plan: 'e1200.n900.w1200.s900_c1-200-600-350' },
      { shape } = declare(describedInputs(own))
    expect(measureShape(shape).garage.wallM2).toBeCloseTo(6 * 2.5, 9)
    expect(behind(own).openings.filter(({ wall, at: from, w }) => wall === 'm1' && from < 8 && from + w > 2)).toEqual(
      []
    )
    expect(objection({ plan: own.plan + '_gw1-100-150-100-90' })).toMatch(/Derrière le garage/)
    expect(objection({ plan: own.plan + '_gw1-50-150-100-90' })).toBeUndefined()
    expect(objection({ ...own, rightBeside: 'joined' })).toMatch(/maison voisine/)
  })
})

describe('The windows of the plan and those of the form', () => {
  it('give the same house', () => {
    for (const own of [{}, { storeys: 'two', corner: 'front-right' }, { front: 45, frontGlass: 12 }]) {
      const plan = behind(own),
        form = declare(describedInputs(own))
      plan.placed = ['ground', ...(own.storeys ? ['two'] : [])]
      const drawn = declare(describedInputs(withPlan(own, plan))),
        // The plan keeps whole centimetres.
        sizes = ({ shape }) =>
          shape.levels.flatMap(({ openings }) =>
            openings.map(({ sideId, startM, widthM, heightM, sillM }) => [
              sideId,
              ...[startM, widthM, heightM, sillM].map(value => Math.round(value * 100))
            ])
          )
      expect(sizes(drawn)).toEqual(sizes(form))
      // Each has the sun and the light of its own size and orientation.
      expect(Object.keys(drawn.envelope.windowTypes)).toEqual(Object.keys(form.envelope.windowTypes))
      for (const [name, type] of Object.entries(drawn.envelope.windowTypes)) {
        const same = form.envelope.windowTypes[name]
        expect(type.assembledSolarFactors.c.sw1).toBeCloseTo(same.assembledSolarFactors.c.sw1, 2)
        expect(type.besideCorner).toEqual(same.besideCorner)
        expect(Boolean(type.besideCorner)).toBe(name.includes('-corner-'))
      }
    }
  })
  it('give the same three figures', { timeout: 120000 }, async () => {
    const plan = behind({})
    plan.placed = ['ground']
    const [form, drawn] = [{}, withPlan({}, plan)].map(own => declare(describedInputs(own))),
      figures = async house => {
        const { bbio, dh, cep } = await simulate(compileShape(house, teachingClimate(siteOf(house))))
        return [bbio, dh, cep].map(({ value }) => value)
      },
      [asked, placed] = [await figures(form), await figures(drawn)]
    // The plan rounds places and sizes to whole centimetres. A year has thresholds, so what that moves varies with the house:
    // 0.02 to 0.07 % of this Bbio, for walls whose U differs by a few hundredths.
    placed.forEach((value, i) => expect(Math.abs(value / asked[i] - 1)).toBeLessThan(0.001))
  })
})

describe('The windows of a drawn roof', () => {
  const slopes = { storeys: 'slopes', width: 12, depth: 9, front: 180, pitch: 45 },
    withRoof = (...walls) => {
      const plan = behind(slopes)
      plan.placed = ['slopes']
      walls.forEach((wall, i) => place(plan, wall, 'slopes', 'roof', 'r' + i, room))
      return withPlan(slopes, plan)
    }
  it('stand in the slope over a low wall, grey until they are confirmed', () => {
    const plan = behind(slopes)
    plan.placed = ['slopes']
    place(plan, 0, 'slopes', 'roof', 'a', room)
    place(plan, 0, 'slopes', 'roof', 'b', room)
    const [one, two] = plan.openings.filter(({ kind }) => kind === 'roof')
    expect(one).toMatchObject({ level: 'slopes', w: 0.78, h: 0.98, assumed: true })
    expect(two.at + two.w <= one.at || one.at + one.w <= two.at).toBe(true)
    // At 45° the lower edge is 0.30 m above the foot of the slope, so 0.30 m inside it.
    expect(inRoof(one, room).from).toBeCloseTo(0.35 + 0.3, 9)
    expect(inRoof(one, room).top).toBeCloseTo(1.3 + 0.98 * Math.SQRT1_2, 9)
    // The text of the plan keeps them.
    expect(readPlan(planText(plan)).openings).toEqual(
      plan.openings.filter(({ level }) => level === 'slopes').map(opening => ({ ...opening, id: expect.any(String) }))
    )
    // They stay when the rest is assumed again.
    settleOpenings(plan, room)
    expect(plan.openings.filter(({ kind }) => kind === 'roof')).toHaveLength(2)
  })
  it('are refused on a gable, under the knee wall, past the ridge and on each other', () => {
    const plan = behind(slopes)
    place(plan, 0, 'slopes', 'roof', 'a', room)
    const own = plan.openings.at(-1),
      others = { ...plan, openings: [] },
      why = (patch, floor = others) => trouble(floor, { ...own, ...patch }, room)
    expect(why({})).toBeUndefined()
    expect(why({ wall: plan.walls[1].id })).toMatch(/pignon/)
    expect(why({ sill: 0.9 })).toMatch(/1,00 m du sol/)
    // The ridge is at 1 + 4.15 m.
    expect(why({ sill: 4.45 })).toBeUndefined()
    expect(why({ sill: 4.47 })).toMatch(/faîtage/)
    expect(why({ at: 11.5 })).toMatch(/pente/)
    expect(why({ at: own.at + 0.5 }, plan)).toMatch(/chevauchent/)
    // One above the other is possible.
    expect(why({ sill: 2.1 }, plan)).toBeUndefined()
  })
  it('become windows of the shape, in the slope of their side', () => {
    const own = withRoof(0),
      { shape, surfaces } = describedBy({ own: write(own) })
    expect(shape.roof.windows).toHaveLength(1)
    expect(shape.roof.windows[0]).toMatchObject({ sideId: 'front', widthM: 0.78, heightM: 0.98 })
    expect(shape.roof.windows[0].upM).toBeCloseTo(0.3 * Math.SQRT2, 9)
    expect(surfaces.roofWindowsM2).toBeCloseTo(0.7644, 9)
    expect(glassOf(own) - glassOf(withRoof())).toBeCloseTo(0.7644, 6)
  })
  it('take the values of the source by the slope and by their shutters', () => {
    const windowOf = shutters => {
        const house = declare({ ...describedInputs(withRoof(0)), shutters }),
          { envelope } = declareShape(house, teachingClimate(siteOf(house))).building
        return envelope.windows.find(({ inclination }) => inclination < 90)
      },
      open = windowOf(false),
      shut = windowOf('manual')
    // Halfway between 1.3 upright and 1.8 flat, and between 1.1 and 1.4.
    expect(open).toMatchObject({ inclination: 45, area: 0.7644 })
    expect(open.uValue).toBeCloseTo(1.55, 9)
    expect(shut.uValueWithPM).toBeCloseTo(1.25, 9)
  })
  it('are calculated beside a joined house', async () => {
    const own = { ...withRoof(0), rightBeside: 'joined' },
      house = declare(describedInputs(own)),
      { bbio, dh, cep } = await simulate(compileShape(house, teachingClimate(siteOf(house))))
    expect(describedBy({ own: write(own) }).surfaces).toMatchObject({ roofWindowsM2: expect.closeTo(0.7644, 9) })
    expect(measureShape(house.shape).partyBridgesM.wallRoof).toBeGreaterThan(0)
    for (const { value } of [bbio, dh, cep]) expect(value).toBeGreaterThan(0)
  })
  it('are calculated beside a joined house that is not in line', { timeout: 60000 }, async () => {
    const own = { ...withRoof(0), rightBeside: 'joined', rightShift: 2 },
      house = declare(describedInputs(own)),
      m = measureShape(house.shape)
    // The gable is 8.30 m wide inside. Of it 2 − 0.35 m look outdoors, up to 3.50 m at the back and 1.65 m more under the slope.
    expect(
      m.walls.filter(({ sideId }) => sideId === 'right').reduce((sum, { grossM2 }) => sum + grossM2, 0)
    ).toBeCloseTo(1.65 * 3.5 + 1.65 ** 2 / 2, 9)
    // Where the other house ends, the wall is 3.50 + 1.65 m high.
    expect(m.partyBridgesM.steps).toBeCloseTo(5.15, 9)
    expect(m.partyBridgesM.recesses).toBeCloseTo(3.5, 9)
    expect(m.partyBridgesM.wallRoof).toBeCloseTo((8.3 - 1.65) * Math.SQRT2, 9)
    expect(m.roofWindowsM2).toBeCloseTo(0.7644, 9)
    const { bbio, dh, cep } = await simulate(compileShape(house, teachingClimate(siteOf(house))))
    for (const { value } of [bbio, dh, cep]) expect(value).toBeGreaterThan(0)
  })
  it('lose light in the thickness of the roof as Annexe IV has it', () => {
    // South at 45°: K = 0.98 × 0.78 / (0.35 × 1.76) = 1.2409. Direct 0.6 × 0.68614, sky 0.4 × 0.56023, then 0.95.
    const { sun, light } = inSlope({ widthM: 0.78, heightM: 0.98, towards: 0, pitch: 45 })
    expect(sun).toBe(0.95)
    expect(light).toBeCloseTo(0.95 * (0.6 * 0.68614 + 0.4 * 0.56023), 4)
  })
})

/** 6 × 9 m of rooms beside a garage of 6 × 5 m, with 12 × 9 m of rooms above that leave nothing uncovered below. */
const overhung = 'e600k.n900k.w600k.s900k_w35_u0-0.e1100k.n900k.w1100k.s900k_c1-0-900-550.f.n_g'
describe('Rooms over the garage', () => {
  const own = { storeys: 'two', plan: overhung, place: '49' }
  it('have the floor that lies beyond the walls below', () => {
    const { surfaces, shape, lower } = describedBy({ own: write(own) })
    // The upper floor ends 5 m past the ground floor, less its own wall.
    expect(surfaces.overGarage.floorM2).toBeCloseTo((5 - 0.35) * (9 - 0.7), 9)
    expect(lower).toBeUndefined()
    expect(shape.lowerRoof).toBeUndefined()
    // Three free walls of the garage and the 0.50 m of its roof with no rooms on it.
    expect(shape.garage.outerM2).toBeCloseTo((9 + 2 * 5.5) * shape.garage.heightM + 0.5 * 9, 9)
  })
  it('are refused over the open air, too near a wall below and over a garage that ends below them', () => {
    const why = plan => objection({ ...own, plan })
    expect(why(overhung)).toBeUndefined()
    expect(why(overhung.replaceAll('1100k', '1200k'))).toMatch(/au-dessus du vide/)
    expect(why(overhung.replaceAll('1100k', '620k'))).toMatch(/0,40 m/)
    expect(why(overhung.replace('550.', '550.h200.'))).toMatch(/plancher/)
  })
  it('are calculated, with a heated floor on both storeys that loses heat to the garage', { timeout: 60000 }, async () => {
    const heated = answer => ({ ...describedInputs({ ...own, ...answer }), heat: 'ground-cooled' }),
      house = declare(heated({ heatedFloors: 'both' })),
      { floorEmitter, hp } = house.installation,
      [ground, upper] = describedBy(heated({})).floors,
      // 4.65 of the 10.30 m between the walls of the upper floor stand over the garage.
      upstairs = upper / (ground + upper),
      garage = (upstairs * 4.65) / 10.3
    expect(floorEmitter.storeyPlacement).toBeUndefined()
    expect(floorEmitter.otherFloors).toEqual([
      { servedAreaRatio: expect.closeTo(upstairs - garage, 3), backLoss: { boundary: 'HEATED_ADJACENT' } },
      { servedAreaRatio: expect.closeTo(garage, 3), backLoss: { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW: 0.25 } }
    ])
    // The ground cools both storeys. The rooms downstairs give the heat from below to a part of the floor above.
    expect(hp.groundCooling.floor.exchangeWPerK).toBeCloseTo((300 * (ground + upper)) / 76, 2)
    expect(hp.groundCooling.floor.shareFromBelow).toBeCloseTo(1 - 1 / ((1 - upstairs + garage) / 0.9 + upstairs - garage), 4)
    // Nobody said it, as in every description from before the question: the slab alone, as it always was.
    expect(declare(heated({})).installation).toEqual(declare(heated({ heatedFloors: 'slab' })).installation)
    expect(declare(heated({})).installation.floorEmitter).toMatchObject({ storeyPlacement: 'GROUND_SLAB_ONLY' })
    expect(declare(heated({})).installation.hp.groundCooling.floor).toMatchObject({ shareFromBelow: 0.1, exchangeWPerK: expect.closeTo((300 * ground) / 76, 2) })
    const
      { bbio, dh, cep } = await simulate(compileShape(house, teachingClimate(siteOf(house))))
    for (const { value } of [bbio, dh, cep]) expect(value).toBeGreaterThan(0)
  })
  it('keep an entrance door on the upper floor', () => {
    const text = overhung + '_td2-100-90-215-0'
    expect(planText(readPlan(text))).toBe(text)
    expect(objection({ ...own, plan: text })).toBeUndefined()
  })
})
describe('Soil against a wall', () => {
  const plan = 'e1000k.n800k.w1000k.s800k_w35_b2-200.3-100_g',
    own = { place: '49', plan }
  it('is kept in the text of the plan', () => {
    expect(planText(readPlan(plan))).toBe(plan)
    for (const wrong of ['b4-200', 'b2-200.2-100', 'b2-5'])
      expect(() => readPlan(plan.replace('b2-200.3-100', wrong))).toThrow(/plan/)
  })
  it('makes a part of the wall one in the ground', () => {
    const { surfaces } = describedBy({ own: write(own) })
    expect(surfaces.earth.wallM2).toBeCloseTo((10 - 0.7) * 2 + (8 - 0.7) * 1, 9)
    // Two sides of four have soil, and the slab reaches 0.25 m down everywhere.
    expect(surfaces.earth.meanDepthM).toBeCloseTo((9.3 * 2 + 7.3 * 1) / (2 * (9.3 + 7.3)) + 0.25, 9)
  })
  it('leaves no window below it and ends at the ceiling', () => {
    expect(objection(own)).toBeUndefined()
    expect(objection({ ...own, plan: plan + 'w2-300-100-100-90' })).toMatch(/sous la terre/)
    expect(objection({ ...own, plan: plan.replace('b2-200', 'b2-260') })).toMatch(/plafond/)
    // Ground level with the floor above counts up to the ceiling.
    const two = height => ({ ...own, storeys: 'two', plan: plan.replace('b2-200', 'b2-' + height) })
    expect(objection(two(280))).toBeUndefined()
    expect(objection(two(290))).toMatch(/étage/)
    expect(describedBy({ own: write(two(280)) }).surfaces.earth.wallM2).toBeCloseTo(9.3 * 2.5 + 7.3, 9)
  })
})

describe('What stands out above a window and beside it', () => {
  const window = shades => `e1000k.n800k.w1000k.s800k_gw0-300-140-125-90${shades}`,
    own = shades => ({ place: '49', plan: window(shades) }),
    houseOf = shades => declare(describedInputs(own(shades))),
    typeOf = ({ shape, envelope }) => envelope.windowTypes[shape.levels[0].openings[0].typeId]
  it('is kept in the text of the plan', () => {
    for (const shades of ['', 'o80-30', 'l50-10', 'o80-0l50-10r120-25'])
      expect(planText(readPlan(window(shades)))).toBe(window(shades))
    expect(readPlan(window('o80-30r50-10')).openings[0].shades).toEqual({
      over: { out: 0.8, gap: 0.3 },
      right: { out: 0.5, gap: 0.1 }
    })
    // Twice the same, without depth, too deep, and on a door.
    for (const shades of ['o80-30o80-30', 'o0-30', 'o501-30'])
      expect(() => readPlan(window(shades))).toThrow(RangeError)
    expect(() => readPlan(window('o80-30').replace('gw0', 'gd0'))).toThrow(RangeError)
  })
  it('reaches the calculation, with the values of the product that the method wants there', () => {
    const bare = houseOf(''),
      above = houseOf('o80-30'),
      beside = houseOf('l50-10')
    expect(above.shape.levels[0].openings[0]).toMatchObject({ overhang: { depthM: 0.8, aboveM: 0.3 } })
    expect(beside.shape.levels[0].openings[0]).toMatchObject({ fins: { left: { depthM: 0.5, besideM: 0.1 } } })
    const sun = house => Object.values(typeOf(house).assembledSolarFactors.c).reduce((sum, value) => sum + value, 0)
    // Under an overhang Fbati = Friv = 1 (Annexe IV §3.3.2.3.2): Sw is that of the product, 0.54.
    expect(sun(above)).toBeCloseTo(0.54, 9)
    expect(typeOf(above).underOverhang).toEqual({ tlw: 0.67, glazingToExteriorPlaneM: 0.2 })
    // Beside a fin only the reveal is left out. Facing south in a heated house Friv is 1 for the straight share of 0.55, and
    // 0.95 for the rest (Tables 28 and 39).
    expect(sun(beside)).toBeCloseTo(0.54 * (0.55 + 0.45 * 0.95), 9)
    expect(typeOf(beside)).toMatchObject({ besideCorner: { tlw: 0.67 } })
    expect(sun(bare)).toBeLessThan(sun(beside))
    for (const house of [above, beside]) expect(() => compileShape(house, teachingClimate(siteOf(house)))).not.toThrow()
  })
  it('gives no fin where the other wing of the house stands', () => {
    // The wall from the hollow corner on, seen from outside, has the other wing on its left.
    const plan = shades => `e1000k.n400k.w500k.n400k.w500k.s800k_gw3-100-140-125-90${shades}`,
      why = shades => objection({ place: '49', plan: plan(shades) })
    expect([why(''), why('r50-10'), why('o80-30')]).toEqual([undefined, undefined, undefined])
    expect(why('l50-10')).toMatch(/aile/)
  })
  it('takes sun from the house, in winter and in summer', { timeout: 60000 }, async () => {
    const [bare, shaded] = await Promise.all(
      ['', 'o150-20'].map(shades => {
        const house = houseOf(shades)
        return simulate(compileShape(house, teachingClimate(siteOf(house))))
      })
    )
    expect(shaded.bbio.value).toBeGreaterThan(bare.bbio.value)
  })
})

describe('The colours of walls and roof', () => {
  const colours = more => {
    const { wall, roof, wallConstructions, roofConstructions } = declare({ ...defaults, ...more }).envelope
    return [(wall ?? wallConstructions.masonry).colorClass, (roof ?? roofConstructions?.tiles)?.colorClass]
  }
  const own = (answers, more = {}) => ({ ...describedInputs(answers), ...more })
  it('stay those of the house until somebody chooses', () => {
    expect(colours({})).toEqual(['MOYEN', 'CLAIR'])
    expect(colours({ example: 'pitched' })).toEqual(['MOYEN', 'MOYEN'])
    expect(declare(defaults)).toEqual(declare({ ...defaults, wallColour: 'usual', roofColour: 'usual' }))
  })
  it('reach the declaration, also of a described house and of its lower roof', () => {
    for (const example of ['rectangle', 'shell', 'pitched'])
      expect(colours({ example, wallColour: 'CLAIR', roofColour: 'NOIR' })).toEqual(['CLAIR', 'NOIR'])
    const flat = declare(own({ roof: 'flat' }, { wallColour: 'NOIR', roofColour: 'SOMBRE' }))
    expect([flat.envelope.wall.colorClass, flat.envelope.roof.colorClass]).toEqual(['NOIR', 'SOMBRE'])
    expect(() => compileShape(flat, teachingClimate(siteOf(flat)))).not.toThrow()
  })
  it('are offered for a roof over heated rooms only', () => {
    expect(choices('roofColour', defaults).map(({ now, words: [word] }) => [word, now])).toEqual([
      ['claire', true],
      ['moyenne', false],
      ['foncée', false],
      ['noire', false]
    ])
    for (const attic of [{ ...defaults, example: 'attic' }, own({ roof: 'attic' })]) {
      expect(choices('roofColour', attic)).toEqual([])
      expect(settingsOf(attic)).toContain('wallColour')
      expect(settingsOf(attic)).not.toContain('roofColour')
    }
    expect(settingsOf(own({ roof: 'flat' }))).toContain('roofColour')
  })
  it('keep one choice in use when the type of house changes', () => {
    // Medium was chosen on a flat roof, and is what the tiles of the other house have.
    const now = choices('roofColour', { ...defaults, example: 'pitched', roofColour: 'MOYEN' }).filter(item => item.now)
    expect(now.map(({ words: [word], own: extra }) => [word, extra])).toEqual([['moyenne', undefined]])
  })
  it('are drawn once they are known', () => {
    expect(tonesOf(defaults)).toEqual({ tones: {} })
    expect(tonesOf({ ...defaults, wallColour: 'SOMBRE' })).toEqual({ tones: { wall: 'SOMBRE' } })
    // The visitor says that the assumed colour is right.
    const said = own({ roof: 'attic', decided: ['wallColour', 'roofColour'] })
    expect(tonesOf(said)).toEqual({ tones: { wall: 'MOYEN' } })
  })
  it('take in more sun when they are darker', { timeout: 60000 }, async () => {
    const [light, dark] = await Promise.all(
      ['CLAIR', 'NOIR'].map(colour => {
        const house = declare({ ...defaults, wallColour: colour, roofColour: colour })
        return simulate(compile(house, teachingClimate(siteOf(house))))
      })
    )
    expect(dark.dh.value).toBeGreaterThan(light.dh.value)
  })
})

describe('Ceiling fans', () => {
  const mine = (answers, fans = 'both') => ({ ...describedInputs(answers), fans }),
    fansOf = inputs => declare(inputs).ceilingFanEnsemble
  it('are in no house until somebody hangs them', () => {
    expect(defaults.fans).toBe('none')
    expect(declare(defaults)).not.toHaveProperty('ceilingFanEnsemble')
    // A file of before the setting.
    const saved = JSON.parse(JSON.stringify(snapshot(true, { ...state, inputs: defaults, start: undefined })))
    delete saved.current.fans
    expect(readStudy(saved, true).current.fans).toBe('none')
  })
  it('hang by day in the living room and at night in the bedrooms', () => {
    const { day, night } = fansOf(mine({ rooms: 4, area: 120 }))
    expect(day.servedRoom.kind).toBe('ENCLOSED_LIVING_ROOM')
    expect(night.servedRooms.map(({ kind }) => kind)).toEqual(Array(night.count).fill('ENCLOSED_BEDROOM'))
    expect(fansOf(mine({}, 'living'))).not.toHaveProperty('night')
    expect(fansOf(mine({}, 'bedrooms'))).not.toHaveProperty('day')
  })
  it('stay below 60 % of the area by day and 40 % at night, at 15 m² each', () => {
    for (const rooms of [2, 3, 4, 5, 6, 7])
      for (const storeys of ['one', 'two']) {
        const inputs = mine({ rooms, storeys }),
          area = describedBy(inputs).floors.reduce((sum, value) => sum + value, 0),
          { day, night } = fansOf(inputs)
        expect(Math.min(15 * day.count, day.servedRoom.area) / area).toBeLessThan(0.6)
        const bedrooms = night.servedRooms.reduce((sum, room) => sum + room.area, 0)
        expect(Math.min(15 * night.count, bedrooms) / area).toBeLessThan(0.4)
        const house = declare(inputs)
        expect(() => compileShape(house, teachingClimate(siteOf(house)))).not.toThrow()
      }
  })
  it('make a hot summer feel less hot', { timeout: 60000 }, async () => {
    const [still, moving] = await Promise.all(
      ['none', 'both'].map(fans => {
        const house = declare({ ...defaults, fans })
        return simulate(compile(house, teachingClimate(siteOf(house))))
      })
    )
    expect(moving.dh.value).toBeLessThan(still.dh.value)
    expect(moving.bbio.value).toBe(still.bbio.value)
  })
})

describe('A wall with an insulation of its own', () => {
  const walls = 'e1000k.n700k.w1000k.s700k',
    house = (own, storeys = 'one') => ({ storeys, plan: walls + own }),
    results = async (own, settings = {}) => {
      const declared = declare({ ...describedInputs(own), ...settings }),
        { bbio, dh, cepNr } = await simulate(compileShape(declared, teachingClimate(siteOf(declared))))
      return [bbio.value, dh.value, cepNr.value]
    }
  it('is kept in the text of the plan', () => {
    for (const text of ['_i1-150.3-360', '_i2-1250', '_u0-0.e700.n700.w700.s700_i0-220_j1-100'])
      expect(planText(readPlan(walls + text))).toBe(walls + text)
    for (const text of ['_i4-150', '_i1-20', '_i1-3500', '_i1-150.1-220', '_j1-150'])
      expect(() => readPlan(walls + text), text).toThrow()
  })
  it('is a type of the library on its side only', () => {
    const { shape, envelope } = declare(describedInputs(house('_i1-150')))
    expect(shape.sides.map(({ wallTypeId }) => wallTypeId)).toEqual([undefined, 'u150', undefined, undefined])
    expect(Object.keys(envelope.wallTypes)).toEqual(['u150'])
    expect(envelope.wallTypes.u150.uValue).toBeLessThan(envelope.wall.uValue)
    expect(declare(describedInputs(house(''))).envelope.wallTypes).toBeUndefined()
  })
  it('gives the figures of the setting when every wall has it', { timeout: 60000 }, async () => {
    const [all, set, one, none] = [
      await results(house('_i0-150.1-150.2-150.3-150')),
      await results(house(''), { wall: 0.15 }),
      await results(house('_i2-150')),
      await results(house(''))
    ]
    all.forEach((figure, i) => expect(figure).toBeCloseTo(set[i], 9))
    expect(one[0]).toBeLessThan(none[0])
    expect(one[0]).toBeGreaterThan(all[0])
  })
  it('leaves the setting of the walls out only where no wall takes it', () => {
    const offered = (...parts) => relevant('wall', describedInputs(house(...parts)))
    expect(offered('')).toBe(true)
    expect(offered('_i0-150.1-150.2-150')).toBe(true)
    expect(offered('_i0-150.1-150.2-150.3-150')).toBe(false)
    expect(offered('_h1-500_i0-150.1-150.2-150.3-150')).toBe(true)
  })
  it('goes up with a floor that gets walls of its own', () => {
    const plan = readPlan(walls + '_i1-150')
    raise(plan)
    expect(plan.upper.walls.map(({ u }) => u)).toEqual([undefined, 0.15, undefined, undefined])
  })
})

describe('Rooms open up to the slopes', () => {
  const walls = 'e1000k.n700k.w1000k.s700k_w35',
    hollow = 'e1200k.n500k.w700k.n500k.w500k.s1000k_w35',
    openings = '_gb0-600-240-215-0.w1-280-140-125-90',
    own = (open, outline = walls) => ({ storeys: 'one', roof: 'attic', pitch: 35, plan: outline + open + openings }),
    look = (...parts) => describedBy(describedInputs(own(...parts)))
  it('is kept in the text of the plan', () => {
    for (const text of ['_h1-500', '_h3-450~'])
      expect(planText(readPlan(walls + text + openings))).toBe(walls + text + openings)
    expect(() => readPlan(walls + '_h4-500' + openings)).toThrow()
  })
  it('stays with a plan of which nothing else is drawn', () => {
    const start = describedBy(describedInputs({})),
      plan = planBehind(start)
    plan.open = { wall: plan.walls[1].id, far: 5 }
    expect(describedBy(describedInputs(withPlan(start.own, plan))).surfaces.openSlopes).toBeDefined()
  })
  it('gives the library the part without a ceiling', () => {
    const { surfaces } = look('_h1-500'),
      // Between the walls: 4.65 m of 6.30 m wide, under slopes of 35°.
      rise = 3.15 * Math.tan((35 * Math.PI) / 180),
      { openSlopes: open } = surfaces
    expect(open.floorM2).toBeCloseTo(4.65 * 6.3, 6)
    expect(open.slopesM2).toBeCloseTo(2 * 4.65 * Math.hypot(3.15, rise), 6)
    expect(open.addedVolumeM3).toBeCloseTo((4.65 * 6.3 * rise) / 2, 6)
    expect(open.attics).toHaveLength(1)
    expect(open.attics[0].wallM2).toBeCloseTo((6.3 * rise) / 2, 6)
    expect(look('').surfaces.openSlopes).toBeUndefined()
  })
  it('begins at a gable only, and stays where one straight roof goes', () => {
    const open = (...parts) => look(...parts).surfaces.openSlopes
    // The front runs along the ridge.
    expect(open('_h0-500')).toBeUndefined()
    // The attic beside it keeps some room, or nothing is left of it.
    expect(open('_h1-880').ridgeM).toBeCloseTo(8.5 - 0.35, 6)
    expect(open('_h1-1000').attics).toEqual([])
    // Over an L no farther than the inside corner, 7 m from the end of its wing.
    expect(open('_h1-1000', hollow).ridgeM).toBeCloseTo(7 - 0.35, 6)
  })
  it('makes its gable a wall, and gives the roof a colour that counts', () => {
    const triangles = open =>
      modelOf(describedMassing(look(open))).pieces.filter(
        ({ stuff, points }) => stuff === 'neutral' && points.length === 3
      ).length
    expect([triangles(''), triangles('_h1-500'), triangles('_h1-1000')]).toEqual([2, 1, 0])
    expect(colouredRoofs(describedInputs(own(''))).main).toBe(false)
    expect(colouredRoofs(describedInputs(own('_h1-500'))).main).toBe(true)
  })
  it('needs more heat than the same rooms under a ceiling', { timeout: 60000 }, async () => {
    const [flat, part, whole] = await Promise.all(
      ['', '_h1-500', '_h1-1000'].map(async open => {
        const declared = declare(describedInputs(own(open)))
        return (await simulate(compileShape(declared, teachingClimate(siteOf(declared))))).bbio.value
      })
    )
    expect(part).toBeGreaterThan(flat)
    expect(whole).toBeGreaterThan(part)
  })
})

describe('A garage that leans against the house', () => {
  const house = (garage, upper = '') =>
      `e1000k.n800k.w1000k.s800k_w35_c1-100-500-400${garage}_gb0-300-240-215-0.w3-300-120-125-90${upper}`,
    look = (garage, storeys = 'one', upper) => describedBy(describedInputs({ storeys, plan: house(garage, upper) })),
    openings = '+0w-100-100-90-110+1g-130-240-200-0+2d-50-90-200-0'
  it('is kept in the text of the plan, with its doors and windows', () => {
    for (const text of ['.h230.l350.n', '.l', '.h230.l350.n~' + openings, '+', '.f' + openings])
      expect(planText(readPlan(house(text)))).toBe(house(text))
    expect(() => readPlan(house('.h230.l210'))).toThrow()
    expect(() => readPlan(house('+4w-100-100-90-110'))).toThrow()
  })
  it('gives the library its walls and its roof, and covers the wall of the ground floor alone', () => {
    const { garage } = look('.h230.l350').shape
    expect(garage.heightM).toBe(3.5)
    // The far wall, the two sides under the slope, and the slope. The house covers the higher wall.
    expect(garage.outerM2).toBeCloseTo(5 * 2.3 + 4 * (2.3 + 3.5) + 5 * Math.hypot(4, 1.2), 6)
    expect(look('.h230.l350', 'two').shape.garage.heightM).toBeCloseTo(2.8, 6)
    // As before under a flat roof.
    expect(look('.h230.f').shape.garage.outerM2).toBeCloseTo(13 * 2.3 + 20, 6)
  })
  it('changes no figure with its doors and windows, and shows them', () => {
    const [bare, full] = ['.h230.l350', '.h230.l350' + openings].map(text => look(text))
    expect(full.shape).toEqual(bare.shape)
    const { garage } = describedMassing(full),
      pieces = modelOf(describedMassing(full)).pieces,
      // The garage stands to the right of the house, from x = 10 on.
      middle = points => points.reduce((sum, [x]) => sum + x, 0) / points.length,
      top = Math.max(
        ...pieces.filter(({ points }) => middle(points) > 10.5).flatMap(({ points }) => points.map(p => p[2]))
      )
    expect(garage).toMatchObject({ height: 2.3, high: 3.5 })
    // The roof lies on the walls: 0.24 m thick.
    expect(top).toBeCloseTo(3.74, 6)
    // One door for a car in four panels, and one for people.
    expect(pieces.filter(({ stuff }) => stuff === 'door')).toHaveLength(5)
    expect(modelOf(describedMassing(look('+'))).pieces.filter(({ stuff }) => stuff === 'door')).toHaveLength(0)
  })
  it('is refused in words where it cannot stand', () => {
    const why = (garage, storeys = 'one', upper = '') => {
      try {
        look(garage, storeys, upper)
      } catch (error) {
        return error.message
      }
    }
    expect(why('.h230.l350' + openings)).toBeUndefined()
    expect(why('.h230.l350+1w-100-100-100-150')).toMatch(/plus haut que le mur/)
    expect(why('.h230.l350+3w-100-100-90-110')).toMatch(/contre la maison/)
    expect(why('.h230.l350+1w-100-100-90-110+1d-150-90-200-0')).toMatch(/même endroit/)
    expect(why('.h230.l450', 'two', '_tw1-300-120-125-90')).toMatch(/derrière le toit/)
    expect(why('.h230.l350', 'two', '_tw1-300-120-125-90')).toBeUndefined()
  })
})

describe('A pergola before the windows', () => {
  const house = (pergola, openings = 'b0-300-240-215-0.w1-300-120-125-90') =>
      `e1000k.n800k.w1000k.s800k_w35${pergola}_g${openings}`,
    own = (...parts) => ({ storeys: 'one', plan: house(...parts) }),
    figures = async (...parts) => {
      const declared = declare(describedInputs(own(...parts))),
        result = await simulate(compileShape(declared, teachingClimate(siteOf(declared))))
      return ['bbio', 'dh', 'cepNr'].map(key => result[key].value)
    },
    why = (text, { joined = () => false, ceiling = 2.5 } = {}) => pergolaTrouble(readPlan(text), joined, ceiling)
  it('is kept in the text of the plan', () => {
    for (const text of ['_p0-200-500-300', '_p0-200-500-90.h240.s', '_p0-200-500-300.n~'])
      expect(planText(readPlan(house(text)))).toBe(house(text))
    // Which windows lie under it has to be known.
    expect(() => readPlan('e1000k.n800k.w1000k.s800k_p0-200-500-300')).toThrow()
    expect(() => readPlan(house('_p0-200-500-300.x'))).toThrow()
  })
  it('gives the library its place, and the picture what lies on it', () => {
    const described = describedBy(describedInputs(own('_p0-200-500-300'))),
      { shape } = described
    expect(shape.pergolas).toMatchObject([
      { sideId: 'front', level: 0, startM: 2, widthM: 5, depthM: 3, heightM: 2.5, cover: { kind: 'SLATS' } }
    ])
    expect(measureShape(shape).pergolas[0].windowIds).toHaveLength(1)
    const massing = describedMassing(described)
    // Nobody said what is on it.
    expect(massing.pergolas).toMatchObject([{ height: 2.5, cover: 'slats', guess: true }])
    expect(massing.pergolas[0].corners[1]).toEqual([2, -3])
  })
  it('stands beside others, each before its own windows', async () => {
    const two = '_p0-200-500-300.s_p1-200-300-400.n',
      described = describedBy(describedInputs(own(two))),
      { shape } = described
    expect(planText(readPlan(house(two)))).toBe(house(two))
    expect(shape.pergolas.map(({ id, sideId, cover }) => [id, sideId, cover.kind])).toEqual([
      ['pergola', 'front', 'SLATS'],
      ['pergola-2', 'right', 'PLANTS']
    ])
    expect(measureShape(shape).pergolas.map(({ windowIds }) => windowIds.length)).toEqual([1, 1])
    expect(describedMassing(described).pergolas).toHaveLength(2)
    const [one, both, shaded] = await Promise.all([
      figures('_p0-200-500-300.s'),
      figures(two),
      figures('_p0-200-500-300.s_p1-200-300-400.s')
    ])
    // Plants that are not counted change nothing, whatever stands beside them; slats before the second window do.
    expect(both).toEqual(one)
    expect(shaded[1]).toBeLessThan(one[1])
    expect(why(house(two))).toBeUndefined()
    expect(why(house('_p0-200-500-300_p0-600-300-300'))).toMatch(/Deux pergolas/)
    const four = [0, 1, 2, 3].map(wall => `_p${wall}-0-100-100`).join('')
    expect(planText(readPlan(house(four)))).toBe(house(four))
    expect(() => readPlan(house(four + '_p0-300-100-100'))).toThrow()
  }, 60000)
  it('is refused in words where it cannot be calculated', () => {
    expect(why(house('_p0-200-500-300'))).toBeUndefined()
    expect(why(house('_p0-400-500-300'))).toMatch(/en partie/)
    expect(why(house('_p0-600-500-300'))).toMatch(/dépasserait/)
    expect(why(house('_p0-200-500-300'), { joined: i => i === 0 })).toMatch(/voisine/)
    expect(why(house('_c0-700-300-500_p0-200-600-300'))).toMatch(/garage/)
    expect(why(house('_v0-200-500-300_p0-200-500-300'))).toMatch(/véranda/)
    expect(why(house('_p0-200-500-300.h300'))).toMatch(/plus haut que 2,80/)
    expect(why(house('_p0-200-500-300.h210'))).toMatch(/Une fenêtre monterait/)
    const shaded = 'b0-300-240-215-0o80-30'
    expect(why(house('_p0-200-500-300.f', shaded))).toMatch(/avancée/)
    expect(why(house('_p0-200-500-300.s', shaded))).toBeUndefined()
  })
  it(
    'counts a solid roof as the overhang that it is, and plants not counted as nothing',
    { timeout: 90000 },
    async () => {
      const [none, solid, overhang, plants, slats] = await Promise.all([
        figures(''),
        figures('_p0-200-500-300.f'),
        // 2.50 m less the 2.15 m of the window.
        figures('', 'b0-300-240-215-0o300-35.w1-300-120-125-90'),
        figures('_p0-200-500-300.n'),
        figures('_p0-200-500-300.s')
      ])
      solid.forEach((value, i) => expect(value).toBeCloseTo(overhang[i], 6))
      expect(plants).toEqual(none)
      // It takes the sun of the winter and of the summer.
      expect(slats[0]).toBeGreaterThan(none[0])
      expect(slats[1]).toBeLessThan(none[1])
    }
  )
})

describe('The floors of an older house', () => {
  const mine = (answers, patch = {}) => ({ ...describedInputs(answers), ...patch }),
    envelopeOf = inputs => declare(inputs).envelope
  it('are those of a new house until somebody says otherwise, also in a file of before', () => {
    const { slab, junctions } = envelopeOf(mine({ storeys: 'two' }))
    expect(slab.effectiveFloorResistance).toBe(4.49)
    expect([junctions.wallFloor.psiValue, junctions.intermediateFloor.psiValue]).toEqual([0.16, 0.26])
    const saved = JSON.parse(JSON.stringify(snapshot(true, { ...state, inputs: mine({}), start: undefined })))
    delete saved.current.slab
    delete saved.current.joint
    // A house with the usual junctions is still written as before there were others.
    expect(saved.current).not.toHaveProperty('psi')
    const { current } = readStudy(saved, true)
    expect(current).toMatchObject({ slab: 4.49, joint: 0.26, psi: '' })
    expect(declare(current)).toEqual(declare(mine({})))
  })
  it('have the ψ that the visitor gives to a junction, and only that one', () => {
    const house = mine({ storeys: 'two' }),
      changed = { ...house, ...withPsi(house, 'wallFloor', 0.3) },
      { junctions } = envelopeOf(changed)
    expect(junctions.wallFloor.psiValue).toBe(0.3)
    expect({ ...junctions, wallFloor: undefined }).toEqual({ ...envelopeOf(house).junctions, wallFloor: undefined })
    // 31.2 m of slab edge × (0.30 − 0.16).
    expect(bridgesOf(changed).total - bridgesOf(house).total).toBeCloseTo(31.2 * 0.14, 9)
    const written = JSON.parse(JSON.stringify(snapshot(true, { ...state, inputs: changed, start: undefined })))
    expect(readStudy(written, true).current).toEqual(changed)
    for (const psi of ['wallFloor:9', 'walls:0.3', 'wallFloor:x', 5]) {
      written.current.psi = psi
      expect(() => readStudy(written, true), String(psi)).toThrow()
    }
    expect(withPsi(changed, 'wallFloor', undefined)).toEqual({ psi: '' })
    expect(withPsi(house, 'intermediateFloor', 0.5)).toEqual({ joint: 0.5 })
  })
  it('lose more at the walls when nothing insulates the slab', () => {
    const { slab, junctions } = envelopeOf(mine({}, { slab: 0.1 }))
    expect(slab.effectiveFloorResistance).toBe(0.1)
    expect(junctions.wallFloor.psiValue).toBe(0.31)
    expect(envelopeOf(mine({}, { slab: 2 })).junctions.wallFloor.psiValue).toBe(0.16)
  })
  it('are asked only where they are', () => {
    expect(settingsOf(mine({ storeys: 'two' }))).toEqual(expect.arrayContaining(['slab', 'joint']))
    // One level has no floor above it, and a light construction no concrete in its floor.
    const light = mine({ storeys: 'two' }, { inertia: 2, joint: 0.75 })
    // Its other junctions are there all the same: the setting has no choice then, and its exact values.
    for (const inputs of [mine({ storeys: 'one' }), light]) {
      expect(settingsOf(inputs)).toContain('joint')
      expect(choices('joint', inputs)).toEqual([])
    }
    // What is not in the list is no open question either.
    for (const inputs of [mine({ storeys: 'one' }), light]) expect(undecided(inputs)).not.toContain('joint')
    expect(undecided(mine({ storeys: 'two' }))).toContain('joint')
    expect(envelopeOf(light).junctions.intermediateFloor.psiValue).toBe(0.16)
    expect(settingsOf(defaults)).not.toContain('slab')
  })
  it('raise the need for heat, each by itself', { timeout: 60000 }, async () => {
    const [now, bare, solid] = await Promise.all(
      [{}, { slab: 0.1 }, { joint: 0.75 }].map(patch => {
        const house = declare(mine({ storeys: 'two' }, patch))
        return simulate(compileShape(house, teachingClimate(siteOf(house))))
      })
    )
    expect(bare.bbio.value).toBeGreaterThan(now.bbio.value)
    expect(solid.bbio.value).toBeGreaterThan(now.bbio.value)
  })
})

describe('Certified electric heaters', () => {
  it('use less than the same heaters without a certificate', { timeout: 60000 }, async () => {
    const [plain, certified] = await Promise.all(
      ['panels', 'panels-certified'].map(heat => {
        const house = declare({ ...defaults, heat, water: 'tank' })
        return simulate(compile(house, teachingClimate(siteOf(house))))
      })
    )
    expect(certified.cep.value).toBeLessThan(plain.cep.value)
    expect(certified.bbio.value).toBe(plain.bbio.value)
  })
})

describe('Soil against a wall of a plan without other changes', () => {
  it('stays with the plan', () => {
    const start = describedBy(describedInputs({})),
      plan = planBehind(start)
    plan.walls[2].soil = 0.5
    expect(describedBy(describedInputs(withPlan(start.own, plan))).shape.earth).toBeDefined()
  })
})

describe('A sunspace against the house', () => {
  const house = (sunspace, openings = 'b0-300-240-215-0.w1-300-120-125-90') =>
      `e1000k.n800k.w1000k.s800k_w35${sunspace}_g${openings}`,
    own = sunspace => ({ storeys: 'one', plan: house(sunspace) }),
    why = (text, { joined = () => false, ceiling = 2.5, up = false } = {}) =>
      sunspaceTrouble(readPlan(text), joined, ceiling, up)
  it('is kept in the text of the plan', () => {
    for (const text of ['_v0-200-500-300', '_v0-200-500-300.h240.b', '_v0-200-500-300.n~'])
      expect(planText(readPlan(house(text)))).toBe(house(text))
    // Which windows stand behind it has to be known.
    expect(() => readPlan('e1000k.n800k.w1000k.s800k_v0-200-500-300')).toThrow()
  })
  it('gives the library its place, and takes the window behind it', () => {
    const { shape } = describedBy(describedInputs(own('_v0-200-500-300')))
    expect(shape.sunspace).toMatchObject({ sideId: 'front', startM: 2, widthM: 5, depthM: 3, heightM: 2.5 })
    const { sunspace } = measureShape(shape)
    expect(sunspace.floorM2).toBeCloseTo(15, 9)
    // 5 m of wall up to the ceiling, without the window of 2.40 × 2.15 m.
    expect(sunspace.wallM2).toBeCloseTo(5 * 2.5 - 2.4 * 2.15, 6)
    expect(sunspace.windowIds).toHaveLength(1)
  })
  it('is refused in words where the library refuses it', () => {
    expect(why(house('_v0-200-500-300'))).toBeUndefined()
    expect(why(house('_v0-400-500-300'))).toMatch(/en partie/)
    expect(why(house('_v0-600-500-300'))).toMatch(/dépasserait/)
    expect(why(house('_v0-200-500-300'), { joined: i => i === 0 })).toMatch(/voisine/)
    expect(why(house('_b0-100_v0-200-500-300'))).toMatch(/terre/)
    expect(why(house('_c0-700-300-500_v0-200-500-300'))).toMatch(/garage/)
    expect(why(house('_v0-200-500-300.h300'))).toMatch(/plus haut/)
    expect(why(house('_v0-200-500-600.h210'))).toMatch(/trop bas/)
  })
  it('changes the three figures, and more in summer without blinds', { timeout: 90000 }, async () => {
    const [none, bare, blinds] = await Promise.all(
      ['', '_v0-200-500-300', '_v0-200-500-300.b'].map(text => {
        const declared = declare(describedInputs(own(text)))
        return simulate(compileShape(declared, teachingClimate(siteOf(declared))))
      })
    )
    for (const figure of ['bbio', 'dh', 'cepNr']) expect(bare[figure].value).not.toBe(none[figure].value)
    expect(blinds.dh.value).toBeLessThan(bare.dh.value)
  })
  it('goes with every heating and hot water that the page offers, beside a garage too', { timeout: 90000 }, () => {
    const seen = new Set()
    for (const garage of ['', '_c2-0-600-350']) {
      const start = describedInputs(own(garage + '_v0-200-500-300'))
      for (const { patch: warm } of offers('heat', start))
        for (const { patch } of offers('water', { ...start, heat: warm.heat })) {
          const inputs = { ...start, ...warm, ...patch },
            { heat, water } = inputs
          if (refusal(inputs)) continue
          const declared = declare(inputs)
          expect(() => compileShape(declared, teachingClimate(siteOf(declared))), heat + ' ' + water).not.toThrow()
          seen.add(heat).add(water)
        }
    }
    for (const name of ['pump', 'air-living', 'solar', 'tank-garage', 'heat-pump-garage']) expect(seen).toContain(name)
  })
})

describe('The example that the page opens with', () => {
  it('has an answer to every question, so that nothing in it is assumed', () => {
    const { answers, own } = describedBy(example)
    expect(own.decided).toHaveLength(17)
    expect(assumed(example)).toBe(0)
    expect(isEstimate(example)).toBe(false)
    expect(answers).toMatchObject({ area: 105, storeys: 'two', rooms: 5 })
    expect(refusal(example)).toBeUndefined()
  })
  it('stays clearly under all its ceilings', { timeout: 60000 }, async () => {
    const house = declare(example),
      { bbio, cep, cepNr, dh, limits } = await simulate(compileShape(house, teachingClimate(siteOf(house)))),
      { bbio: a, cep: b, cepNr: c } = limits.maxima.value
    expect(bbio.value).toBeLessThan(0.8 * a.raw)
    expect(cep.value).toBeLessThan(0.8 * b.raw)
    expect(cepNr.value).toBeLessThan(0.8 * c.raw)
    expect(dh.value).toBeLessThan(0.5 * 1250)
  })
  it('is known again from a file, and is an estimate as soon as an answer is open', () => {
    const { current } = readStudy(
      JSON.parse(JSON.stringify(snapshot(true, { inputs: example, start: undefined, fig: 'dh', near: 0 }))),
      true
    )
    expect(isExample(current)).toBe(true)
    expect(signature(current)).toBe(signature(example))
    const open = { ...current, own: write({ ...read(current.own), rooms: undefined }) }
    expect(isEstimate(open)).toBe(true)
  })
  it('is a house of the visitor once it is copied, with the same figures and the words of an estimate', () => {
    const mine = asOwn(example)
    expect(isExample(mine)).toBe(false)
    expect(isEstimate(mine)).toBe(true)
    expect(declare(mine)).toEqual(declare(example))
  })
  it('leaves the plain house of before as it was, for the files that hold it', () => {
    expect(isEstimate(defaults)).toBe(false)
    expect(isExample(defaults)).toBe(false)
  })
})
