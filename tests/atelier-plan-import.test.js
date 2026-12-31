// Reading a house drawn in Sweet Home 3D. Every home here is written by hand after the DTD of the program: none is a real one.
import { Buffer } from 'node:buffer'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '../examples/studio/i18n.ts'
import { compileShape, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { declare, describedInputs } from '../examples/studio/model.ts'
import { describedBy, onCompass, write } from '../examples/studio/own.ts'
import { areaOf, cutCorner, indexOf, sideOf } from '../examples/studio/plan-house.ts'
import { planBehind, withPlan } from '../examples/studio/plan-own.ts'
import { gbxmlOf, gbxmlWords } from '../examples/studio/gbxml-write.ts'
import { importSweetHome3D, planOfDrawing, planOfHome } from '../examples/studio/plan-import.ts'
import { houseOfHome, ownOf, turnTo } from '../examples/studio/plan-import-brief.ts'
import { readHome } from '../examples/studio/plan-import-home.ts'
import { holdsHome, homeXmlOf, most } from '../examples/studio/plan-import-zip.ts'
import { planText, readPlan } from '../examples/studio/plan-text.ts'
import { canBeHome, recognise } from '../examples/studio/recognise.ts'
import { readGbxml } from '../dist/gbxml/index.js'
import { isGbxml, readShape } from '../examples/studio/gbxml-file.ts'
import { homeOfShape, shapeOf } from '../examples/studio/plan-import-gbxml.ts'
import { down, file, flat, metric, upright } from './gbxml-fixture.js'
import { box, compass, home, opening, ring, room, tag, wall, zip } from './sweet-home-fixture.js'

// A worker that never answers.
const worker = vi.hoisted(() => ({ postMessage() {}, terminate: () => (worker.ended = true) }))
vi.mock('../examples/studio-worker-factory.ts', () => ({ createWorker: () => worker }))

/** French puts spaces that do not break a line before its signs. */
const plain = text => text.replace(/[\u00a0\u202f]/g, ' ')
const said = result => plain([...result.read, ...result.simplified, ...result.unused, ...result.ask].join('\n'))
const refusal = xml => {
  try {
    planOfHome(xml)
  } catch (error) {
    expect(error.constructor.name).toBe('Refused')
    return plain(error.message)
  }
  throw new Error('It was not refused.')
}

describe('the file', () => {
  const xml = home(ring(box))
  it('opens Home.xml, packed or not', async () => {
    for (const packed of [true, false])
      expect(await homeXmlOf(zip([['Home', 'java'], ['0', 'x'], ['Home.xml', xml, { packed }]]))).toBe(xml) // prettier-ignore
    expect(areaOf((await importSweetHome3D(zip([['Home.xml', xml]]))).plan.pts)).toBe(80)
  })
  it('refuses a file with only the serialised entry, and says what to do', async () => {
    await expect(homeXmlOf(zip([['Home', 'java']]))).rejects.toThrow(/5\.3.*enregistrez/)
  })
  it('refuses what is no such file', async () => {
    const good = zip([['Home.xml', xml]])
    for (const bytes of [
      new Uint8Array(0),
      new Uint8Array(500),
      zip([['other', 'x']]),
      zip([['Home.xml', xml], ['Home.xml', '<home/>']]), // prettier-ignore
      zip([['Home.xml', xml, { method: 12 }]]),
      zip([['Home.xml', xml, { packed: false, method: 8 }]]),
      zip([['Home.xml', xml]], { count: 9 }),
      good.slice(40),
      Uint8Array.from(good, (byte, i) => (i > 40 && i < 90 ? 255 - byte : byte))
    ])
      await expect(homeXmlOf(bytes)).rejects.toThrow('ne se lit pas')
  })
  it('counts what it unpacks, whatever the file states', async () => {
    const bomb = zip([['Home.xml', ' '.repeat(2e6), { stated: 10 }]])
    await expect(homeXmlOf(bomb, { ...most, xml: 1e6 })).rejects.toThrow('trop grand')
    await expect(homeXmlOf(zip([['Home.xml', xml]]), { ...most, file: 50 })).rejects.toThrow('trop grand')
    await expect(homeXmlOf(zip([['Home.xml', xml]], { count: 20_000 }))).rejects.toThrow('trop grand')
  })
  it('takes no document type, no entities and no nonsense', () => {
    for (const text of [
      '',
      'hello',
      '<home',
      '<house/>',
      `<!DOCTYPE home [<!ENTITY a SYSTEM 'file:///etc/passwd'>]>${tag('home', {}, ring(box))}`
    ])
      expect(refusal(text)).toMatch('ne se lit pas')
    expect(refusal(home(''))).toMatch('pas de murs')
    expect(refusal(home(ring(box).repeat(400)))).toMatch('trop de murs')
  })
  it('counts elements without usable measures, and reads the rest', () => {
    const odd = [
        wall('NaN', 0, 1, 1),
        wall(0, 0, 1e30, 0),
        wall(0, 0, 100, 0, { thickness: -5 }),
        wall(5, 5, 5, 5),
        wall(0, 0, 100, 0, { level: 'nowhere' }),
        opening('Door', 0, 0, 0, 200, 0),
        `<room><point x='1' y='z'/></room>`
      ].join(''),
      result = planOfHome(home(ring(box) + odd))
    expect(areaOf(result.plan.pts)).toBe(80)
    expect(said(result)).toMatch('7 éléments illisibles')
  })
  it('survives groups in groups without end', () => {
    const deep = '<furnitureGroup>'.repeat(50_000) + '</furnitureGroup>'.repeat(50_000)
    expect(areaOf(planOfHome(home(deep + ring(box))).plan.pts)).toBe(80)
  })
})

describe('the outline', () => {
  it('goes round the outside, and leaves inner walls out', () => {
    const result = planOfHome(home(ring(box) + wall(500, 10, 500, 790, { thickness: 10 }) + wall(10, 400, 500, 400)))
    expect(result.plan.pts).toEqual([
      [0, 0],
      [10, 0],
      [10, 8],
      [0, 8]
    ])
    expect(result.facts.floors).toMatchObject([{ drawnM2: expect.closeTo(80, 6), planM2: expect.closeTo(80, 6) }])
    expect(result.plan.thick).toBe(0.2)
    expect(result.facts.insideM2).toBeCloseTo(9.6 * 7.6, 6)
    expect(said(result)).toMatch('Murs extérieurs : 20 cm.')
  })
  it('takes the thickness that most outer walls have, and says when they differ', () => {
    const [front, ...others] = box.map(([x, y], i) => [x, y, ...box[(i + 1) % 4]]),
      { plan, ...mixed } = planOfHome(home(wall(...front, { thickness: 36 }) + others.map(at => wall(...at)).join('')))
    expect(plan.thick).toBe(0.2)
    expect(said(mixed)).toMatch('Murs extérieurs de 20 cm à 36 cm : 20 cm pour tous')
    expect(readPlan(planText(plan)).thick).toBe(0.2)
  })
  it('does not take the thin wall of a new file for one of a house', () => {
    const result = planOfHome(home(ring(box, { thickness: 7.5 })))
    expect(result.plan.thick).toBeUndefined()
    expect(said(result)).toMatch('35 cm supposés, pris sur l’intérieur')
    expect(said(result)).not.toMatch('Murs extérieurs : ')
  })
  it('knows the walls that stand as drawn, and not the one that was simplified', () => {
    const chamfer = [[10, 10], [990, 10], [990, 690], [890, 790], [10, 790]], // prettier-ignore
      { plan, ...rest } = planOfHome(home(ring(chamfer))),
      sure = plan.walls.map(({ given }, i) => [sideOf(plan, i), given === true])
    expect(Object.fromEntries(sure)).toEqual({ front: false, right: false, back: true, left: true })
    expect(said(rest)).toMatch('ramené à un rectangle : 0,5 m² ajoutés.')
    // 1 m each way in the place of 1.41 m, and the thickness of the walls at both ends.
    expect(said(rest)).toMatch('1 mur en biais ou courbe mis à angle droit. Tour de la maison : 35,4 m dessinés, 36,0 m')
    expect(planOfHome(home(ring(box))).plan.walls.every(({ given }) => given)).toBe(true)
  })
  it('keeps an L, whichever corner is missing', () => {
    const corners = [
      [10, 10],
      [610, 10],
      [610, 410],
      [990, 410],
      [990, 790],
      [10, 790]
    ]
    for (const [sx, sy] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1]
    ]) {
      // prettier-ignore
      const { plan, facts } = planOfHome(home(ring(corners.map(([x, y]) => [x * sx, y * sy]))))
      expect(plan.pts).toHaveLength(6)
      expect(areaOf(plan.pts)).toBeCloseTo(80 - 3.8 * 4, 6)
      expect(facts.floors[0].drawnM2).toBeCloseTo(64.8, 6)
      expect(readPlan(planText(plan)).pts).toHaveLength(6)
    }
  })
  it('joins walls that nearly meet, and says so', () => {
    const near = wall(10, 10, 990, 10) + wall(990, 35, 990, 790) + wall(970, 790, 10, 790) + wall(10, 790, 10, 40),
      result = planOfHome(home(near))
    expect(areaOf(result.plan.pts)).toBeCloseTo(80, 6)
    expect(said(result)).toMatch(/prolongé/)
  })
  it('refuses a house that stays open, and says why', () => {
    const open = wall(10, 10, 990, 10) + wall(990, 10, 990, 790) + wall(990, 790, 10, 790) + wall(10, 790, 10, 110)
    expect(refusal(home(open))).toMatch('passage de plus de 0,30 m')
    expect(refusal(home(wall(0, 0, 900, 0)))).toMatch('pas de murs qui ferment')
  })
  it('keeps a bay, a T and a U as they are drawn', () => {
    const bay = [[10, 10], [990, 10], [990, 790], [600, 790], [600, 890], [420, 890], [420, 790], [10, 790]], // prettier-ignore
      t = [[10, 10], [1200, 10], [1200, 400], [800, 400], [800, 1000], [400, 1000], [400, 400], [10, 400]], // prettier-ignore
      u = [[10, 10], [410, 10], [410, 400], [800, 400], [800, 10], [1200, 10], [1200, 1000], [10, 1000]] // prettier-ignore
    for (const [corners, areaM2] of [[bay, 82], [t, 12.1 * 4.1 + 4.2 * 6], [u, 12.1 * 10.1 - 3.7 * 3.9]]) { // prettier-ignore
      const result = planOfHome(home(ring(corners)))
      expect(result.plan.pts).toHaveLength(8)
      expect(areaOf(result.plan.pts)).toBeCloseTo(areaM2, 6)
      expect(result.simplified).toEqual([])
      expect(result.plan.walls.every(({ given }) => given)).toBe(true)
    }
  })
  it('brings nearer what the page does not calculate, and says by how much', () => {
    // Wings of 1.90 m become 2 m wide: 0.10 m over the 5 m of each.
    const wings = far => [[10, 10], [far, 10], [far, 510], [800, 510], [800, 10], [790 + far, 10], [790 + far, 1000], [10, 1000]], // prettier-ignore
      narrow = planOfHome(home(ring(wings(180))))
    expect(narrow.plan.pts).toHaveLength(8)
    expect(plain(narrow.short.join())).toMatch('8 murs à angle droit : 1,0 m² ajoutés')
    expect(plain(narrow.short.join())).toMatch('59,2 m² dans le fichier, 60,2 m² dans le plan (+1,7 %)')
    // 32 walls: the smallest courts go, up to 24.
    const comb = Array.from({ length: 8 }, (_, i) => [[10, 10], [230, 10], [230, 400], [360, 400]].map(([x, y]) => [x + 350 * i, y])).flat().slice(0, -2), // prettier-ignore
      many = planOfHome(home(ring([...comb, [2680, 1000], [10, 1000]])))
    expect(many.plan.pts).toHaveLength(24)
    expect(plain(many.short.join())).toMatch('24 murs à angle droit : 8,6 m² ajoutés')
    // A court of 3.80 m that is closed on every side.
    const court = far => ring([[10, 10], [1490, 10], [1490, 1490], [10, 1490]]) + ring([[750 - far, 750 - far], [750 + far, 750 - far], [750 + far, 750 + far], [750 - far, 750 + far]]) + // prettier-ignore
      room('Patio', [[760 - far, 760 - far], [740 + far, 760 - far], [740 + far, 740 + far], [760 - far, 740 + far]]) + room('Séjour', [[20, 20], [1480, 20], [1480, 380], [20, 380]]) // prettier-ignore
    expect(plain(planOfHome(home(court(200))).short.join())).toMatch('14 m² ajoutés, cour fermée comprise')
    expect(refusal(home(court(350)))).toMatch(/trop loin .*cour fermée comprise, soit \d+ %/)
    expect(refusal(home(ring(wings(110))))).toMatch(/trop loin \(.* m² ajoutés, soit \d+ %/)
    const circle = [100, 900].map(x => wall(x, 500, 1000 - x, 500, { arcExtent: Math.PI * 0.999 })).join('')
    expect(refusal(home(circle))).toMatch('trop loin')
  })
  it('takes a curved wall on the side that it bulges to', () => {
    // An arc over a chord of 7.80 m with a sagitta of 0.60 m or so: 3 m² more, or less.
    const extent = 0.6,
      round = way =>
        planOfHome(
          home(
            wall(10, 10, 990, 10) +
              wall(990, 10, 990, 790, { arcExtent: way * extent }) +
              wall(990, 790, 10, 790) +
              wall(10, 790, 10, 10)
          )
        ).facts.floors[0].drawnM2,
      radius = 3.9 / Math.sin(extent / 2),
      segment = (radius ** 2 * (extent - Math.sin(extent))) / 2,
      [one, other] = [round(1), round(-1)].sort((a, b) => a - b)
    expect(one).toBeGreaterThan(80 - segment - 0.6)
    expect(one).toBeLessThan(80 - segment + 0.6)
    expect(other).toBeGreaterThan(80 + segment - 0.6)
    expect(other).toBeLessThan(80 + segment + 0.6)
  })
  it('turns a house that was drawn askew, with its windows', () => {
    const lean = (25 * Math.PI) / 180,
      spin = ([x, y]) => [x * Math.cos(lean) - y * Math.sin(lean), x * Math.sin(lean) + y * Math.cos(lean)],
      [x, y] = spin([300, 790]),
      result = planOfHome(
        home(compass(10) + opening('Window', x, y, 120, 120, 90, { angle: lean }) + ring(box.map(spin)))
      )
    expect(areaOf(result.plan.pts)).toBeCloseTo(80, 1)
    expect(result.plan.openings).toMatchObject([{ kind: 'window', at: expect.closeTo(2.4, 1), w: 1.2, sill: 0.9 }])
    expect(sideOf(result.plan, indexOf(result.plan, result.plan.openings[0].wall))).toBe('front')
    // The sheet has its bottom to the south but for the 10° of the compass. The house was turned clockwise by 25° on it.
    expect(result.facts.front).toBe(15)
  })
  it('leaves out garden walls, sheds and terraces', () => {
    const garden = wall(990, 10, 2000, 10, { height: 120 }) + wall(2000, 10, 2000, 790, { height: 120 }) + wall(990, 790, 2000, 790, { height: 120 }), // prettier-ignore
      shed = ring([[1500, 200], [1800, 200], [1800, 500], [1500, 500]]), // prettier-ignore
      terrace = room('Terrasse', [[0, 800], [900, 800], [900, 1100], [0, 1100]]), // prettier-ignore
      result = planOfHome(home(ring(box) + garden + shed + terrace))
    expect(areaOf(result.plan.pts)).toBeCloseTo(80, 6)
    expect(said(result)).toMatch('3 murs bas')
    expect(said(result)).toMatch('1 partie fermée séparée')
    expect(said(result)).toMatch('« Terrasse »')
  })
})

describe('openings, storeys and orientation', () => {
  const quarter = Math.PI / 2
  it('puts each on its wall, from the left seen from outside', () => {
    const result = planOfHome(
        home(
          [
            opening('Front door', 200, 790, 90, 210, 0),
            opening('Fenêtre', 700, 790, 120, 115, 95, { catalogId: 'eTeks#window85x123' }),
            opening('Double French window', 990, 200, 180, 215, 0, { angle: quarter }),
            opening('Window', 300, 10, 100, 100, 100, { angle: Math.PI }),
            opening('Door', 500, 300, 80, 200, 0, { angle: quarter }),
            opening('Window', 500, 500, 80, 100, 90),
            opening('Window', 700, 1500, 80, 100, 90),
            opening('Window', 100, 790, 80, 100, 90, { visible: 'false' })
          ].join('') +
            ring(box) +
            wall(500, 10, 500, 400)
        )
      ),
      seen = result.plan.openings.map(({ wall, kind, at, w, h, sill }) => [sideOf(result.plan, indexOf(result.plan, wall)), kind, at, w, h, sill]) // prettier-ignore
    expect(seen).toEqual([
      ['front', 'door', 1.55, 0.9, 2.1, 0],
      ['front', 'window', 6.4, 1.2, 1.15, 0.95],
      ['right', 'bay', 5.1, 1.8, 2.15, 0],
      ['back', 'window', 6.5, 1, 1, 1]
    ])
    expect(result.plan.placed).toEqual(['ground'])
    expect(said(result)).toMatch('1 porte ou fenêtre intérieure')
    expect(said(result)).toMatch('2 ouvertures qui ne sont dans aucun mur')
    expect(said(result)).toMatch('1 élément masqué')
    expect(planText(readPlan(planText(result.plan)))).toBe(planText(result.plan))
  })
  it('uses only the part of a piece that is in the wall, also in a group and mirrored', () => {
    // Of a piece of 200 by 200 cm: half the width, from a quarter less of the left, and the height without 10 % above and 40 below.
    const part = { wallWidth: 0.5, wallLeft: 0.1, wallHeight: 0.5, wallTop: 0.1 },
      at = more =>
        planOfHome(
          home(tag('furnitureGroup', { name: 'g' }, opening('Window', 500, 790, 200, 200, 20, { ...part, ...more })) + ring(box)) // prettier-ignore
        ).plan.openings[0]
    expect(at({})).toMatchObject({ at: 4.2, w: 1, h: 1, sill: 1 })
    expect(at({ modelMirrored: 'true' })).toMatchObject({ at: 4.8 })
  })
  it('leaves the windows assumed when the plan shows none', () => {
    const result = planOfHome(home(ring(box)))
    expect(result.plan.placed).toEqual([])
    expect(result.ask.join()).toMatch('aucune fenêtre lue')
  })
  it('reads the compass, and does not take the one of a new file for an answer', () => {
    expect(planOfHome(home(compass(0) + ring(box))).facts.front).toBeUndefined()
    // North to the right of the sheet: its bottom looks east, which is 270° clockwise from the south.
    expect(planOfHome(home(compass(90) + ring(box))).facts.front).toBe(270)
  })
  it('gives the front the sun of the direction that the drawing shows', async () => {
    // North leans 25° to the right of the top of the sheet, so the
    // top looks to 25° west of north, which is 335° on a compass, and the bottom the other way, to 155°.
    const { plan, facts } = planOfHome(home(compass(25) + ring(box) + opening('Fenêtre', 300, 790, 120, 135, 90))),
      own = ownOf({ plan, facts })
    expect(onCompass(own.front)).toBe(155)
    const house = declare(describedInputs(own)),
      climate = teachingClimate(siteOf(house)),
      study = compileShape(house, climate),
      { hours } = await simulate(study, {
        indicators: ['bbio'],
        hours: Array.from({ length: 48 }, (_, i) => 4000 + i)
      }),
      off = { 155: 0, 205: 0, 335: 0 }
    let sunny = 0
    for (const { hour, groups } of hours.bbio) {
      const sun = climate.hour('Th-BC', hour),
        [height, way] = [sun.solarElevationRad, sun.solarAzimuthRad + Math.PI],
        { irradianceWm2 } = groups[0].bays.find(bay => bay.areaM2 > 1.6 && bay.areaM2 < 1.63),
        // Half the sky, and half of what a ground that reflects 0.2 sends back.
        level = sun.directNormalWm2 * Math.sin(height) + sun.diffuseHorizontalWm2,
        beam = irradianceWm2 - sun.diffuseHorizontalWm2 / 2 - 0.1 * level
      if (sun.directNormalWm2 > 100) sunny++
      for (const bearing of Object.keys(off)) {
        const facing = Math.cos(height) * Math.cos(way - (bearing * Math.PI) / 180)
        off[bearing] = Math.max(off[bearing], Math.abs(beam - sun.directNormalWm2 * Math.max(0, facing)))
      }
    }
    expect(sunny).toBeGreaterThan(5)
    expect(off[155]).toBeLessThan(1)
    expect(Math.min(off[205], off[335])).toBeGreaterThan(100)
  })
  const level = (id, name, elevation, height = 250) => tag('level', { id, name, elevation, floorThickness: 12, height })
  const on = id => ({ level: id })
  it('takes the ground floor and one upper floor', () => {
    const small = [[10, 10], [590, 10], [590, 785], [10, 785]], // prettier-ignore
      result = planOfHome(
        home(
          level('b', 'Sous-sol', -262) +
            level('g', 'Rez', 0) +
            level('u', 'Étage', 262) +
            level('a', 'Grenier', 524) +
            opening('Window', 590, 300, 100, 100, 100, { angle: quarter, ...on('u') }) +
            ['b', 'g', 'a'].map(id => ring(box, on(id))).join('') +
            ring(small, on('u'))
        )
      )
    expect(result.facts.storeys).toBe('two')
    expect(result.plan.upper.pts).toEqual([
      [0, 0],
      [6, 0],
      [6, 8],
      [0, 8]
    ])
    expect(result.plan.upper.openings).toMatchObject([{ level: 'two', at: 4.5 }])
    expect(result.plan.placed).toEqual(['two'])
    expect(said(result)).toMatch('« Sous-sol », « Grenier »')
    expect(said(result)).toMatch('à l’aplomb')
    expect(planText(readPlan(planText(result.plan)))).toBe(planText(result.plan))
  })
  it('gives an upper floor over the whole house no outline of its own', () => {
    const { plan } = planOfHome(
      home(level('g', 'Rez', 0) + level('u', 'Étage', 262) + opening('Window', 500, 790, 100, 100, 100, on('u')) + ring(box, on('g')) + ring(box, on('u'))) // prettier-ignore
    )
    expect(plan.upper).toBeUndefined()
    expect(plan.openings).toMatchObject([{ level: 'two' }])
  })
  it('takes no crawl space for a floor, no roof for a storey, and refuses a third one', () => {
    const under = level('c', 'Vide', 0, 100) + level('g', 'Rez', 100),
      crawl = ring(box, { ...on('c'), height: 90 }),
      roof = level('r', 'Toit', 362) + ring(box, { ...on('r'), height: 80 }),
      one = planOfHome(home(under + roof + crawl + ring(box, on('g'))))
    expect(one.facts.storeys).toBe('one')
    expect(said(one)).toMatch('Niveaux laissés : « Vide », « Toit »')
    const three = ['a', 'b', 'c'].map((id, i) => level(id, 'N' + i, i * 262) + ring(box, on(id))).join('')
    expect(refusal(home(three))).toMatch('des pièces plus haut (« N2 »)')
  })
  it('goes by the height of the walls, and refuses one that the page does not calculate', () => {
    expect(planOfHome(home(ring(box, { height: 280 }))).facts.ceiling).toBe(2.8)
    expect(refusal(home(ring(box, { height: 400 })))).toMatch('ce plan en a de 4,00 m')
  })
  it('carries a window over two storeys on upstairs', () => {
    const { plan } = planOfHome(
      home(level('g', 'Rez', 0) + level('u', 'Étage', 262) + opening('Window', 500, 790, 200, 380, 90, on('g')) + ring(box, on('g')) + ring(box, on('u'))) // prettier-ignore
    )
    expect(plan.openings).toMatchObject([
      { level: 'ground', sill: 0.9, h: 1.6 },
      { level: 'two', sill: 0, h: 2.08 }
    ])
  })
  it('puts frames that overlap a little side by side', () => {
    const { plan } = planOfHome(
      home(opening('Window', 500, 790, 100, 100, 100) + opening('Window', 590, 790, 100, 100, 100) + ring(box))
    )
    expect(plan.openings).toMatchObject([
      { at: 4.5, w: 1 },
      { at: 5.5, w: 0.9 }
    ])
  })
  it('refuses an upper floor above the open air', () => {
    const wide = [[10, 10], [1290, 10], [1290, 790], [10, 790]] // prettier-ignore
    expect(
      refusal(home(level('g', 'Rez', 0) + level('u', 'Étage', 262) + ring(box, on('g')) + ring(wide, on('u'))))
    ).toMatch('au-dessus du vide')
  })
})

describe('what is house and what is garden', () => {
  // A house of 10 by 8 m, and a wall of full height from its right side round a garden of 10 by 8 m more.
  const garden = more =>
      wall(990, 10, 1990, 10, more) + wall(1990, 10, 1990, 790, more) + wall(1990, 790, 990, 790, more),
    lounge = room('Salon', [[20, 20], [980, 20], [980, 780], [20, 780]]), // prettier-ignore
    lawn = name => room(name, [[1000, 20], [1980, 20], [1980, 780], [1000, 780]]), // prettier-ignore
    view = opening('Double French window', 990, 400, 180, 215, 0, { angle: Math.PI / 2 }),
    floorOf = xml => {
      const result = planOfHome(home(xml))
      return [Math.round(areaOf(result.plan.pts)), result.facts.doubts.map(({ counted }) => counted), said(result)]
    }
  it('drops walls of 1.80 m, and keeps those of 2 m', () => {
    expect(floorOf(ring(box) + garden({ height: 180 }))[0]).toBe(80)
    expect(floorOf(ring(box) + garden({ height: 200 }))[0]).toBe(160)
  })
  it('goes by the name of the room', () => {
    const [area, doubts, words] = floorOf(ring(box) + garden() + lounge + lawn('Jardin'))
    expect([area, doubts]).toEqual([80, []])
    expect(words).toMatch('d’après le nom de la pièce')
  })
  it('leaves out what the windows look onto, and asks', () => {
    const [area, doubts, words] = floorOf(view + ring(box) + garden() + lounge)
    expect([area, doubts]).toEqual([80, [false]])
    expect(words).toMatch('sans doute un jardin clos. Ils ne sont pas comptés. Est-ce juste ?')
    expect(words).toMatch('1 porte ou baie')
  })
  it('counts a space without a room or a window onto it, and asks', () => {
    const [area, doubts, words] = floorOf(ring(box) + garden() + lounge)
    expect([area, doubts]).toEqual([160, [true]])
    expect(words).toMatch(/n’ont pas de pièce\. Ils sont comptés dans la maison\. Est-ce juste/)
  })
  it('asks of the whole when no room is drawn', () => {
    const [area, doubts, words] = floorOf(view + ring(box) + garden())
    expect([area, doubts]).toEqual([160, [true]])
    expect(words).toMatch('aucune pièce n’est dessinée')
    expect(words).toMatch('d’un espace fermé sur un autre')
  })
  it('takes the drawn rooms for the area only when they fill the house', () => {
    const { facts } = planOfHome(home(ring(box) + lounge))
    expect(facts.roomsM2).toBeCloseTo(9.6 * 7.6, 6)
    expect(facts.insideM2).toBeCloseTo(9.6 * 7.6, 6)
    const half = planOfHome(home(ring(box) + room('Salon', [[20, 20], [500, 20], [500, 780], [20, 780]]))) // prettier-ignore
    expect(half.facts.roomsM2).toBeUndefined()
    expect(said(half)).toMatch('Quelle est la surface habitable ?')
  })
})

describe('the garage', () => {
  // 4 m more on the right, behind an inner wall.
  const long = [[10, 10], [1390, 10], [1390, 790], [10, 790]], // prettier-ignore
    walls = ring(long) + wall(990, 10, 990, 790),
    space = [[1000, 20], [1380, 20], [1380, 780], [1000, 780]] // prettier-ignore
  it('stands beside the house when a room is named so', () => {
    const result = planOfHome(home(opening('Garage door', 1200, 790, 240, 200, 0) + walls + room('Garage', space)))
    expect(areaOf(result.plan.pts)).toBeCloseTo(80, 6)
    expect(result.plan.garage).toMatchObject({ at: 0, w: 8, d: 4 })
    expect(sideOf(result.plan, indexOf(result.plan, result.plan.garage.wall))).toBe('right')
    expect(result.plan.garage).not.toHaveProperty('insulated')
    expect(said(result)).toMatch('1 porte de garage')
    expect(planText(readPlan(planText(result.plan)))).toBe(planText(result.plan))
  })
  it('is asked about only when the file gives a reason', () => {
    const asks = more => {
      const result = planOfHome(home(walls + more))
      expect(areaOf(result.plan.pts)).toBeCloseTo(112, 6)
      expect(result.plan.garage).toBeUndefined()
      expect(said(result).includes('Aucune pièce ne s’appelle « garage »')).toBe(
        result.questions.some(({ kind }) => kind === 'garage')
      )
      return result.questions.some(({ kind }) => kind === 'garage')
    }
    const living = room('Séjour', [[20, 20], [980, 20], [980, 780], [20, 780]]) // prettier-ignore
    expect(asks(living + room('Atelier', space))).toBe(false)
    expect(asks(living + room('Atelier', space) + opening('Garage door', 1200, 790, 240, 200, 0))).toBe(true)
    expect(asks(living + room('', space))).toBe(true)
    // A closed space without a room.
    expect(asks(living)).toBe(true)
  })
  it('stays in the house when no wall separates it', () => {
    const result = planOfHome(home(ring(long) + room('Garage', space)))
    expect(areaOf(result.plan.pts)).toBeCloseTo(112, 6)
    expect(result.unused.join()).toMatch('n’est pas séparé')
  })
})

describe('the words', () => {
  vi.stubGlobal('document', { documentElement: {} })
  afterAll(() => vi.unstubAllGlobals())
  it('never call read what the file does not hold, in both languages', () => {
    for (const [language, words] of [
      ['fr', /isolation|toit|avant/i],
      ['en', /insulation|roof|front/i]
    ]) {
      // prettier-ignore
      setLanguage(language)
      const result = planOfHome(home(ring(box)))
      expect(result.read.join()).not.toMatch(words)
      expect(result.ask.join()).toMatch(words)
    }
    setLanguage('fr')
  })
  it('reads units and axes as the program writes them', () => {
    const { levels, north } = readHome(home(compass(-90) + wall(100, 200, 300, 200)))
    expect(levels[0].walls[0].line).toEqual([
      [1, -2],
      [3, -2]
    ])
    expect(north).toBeCloseTo(270, 6)
  })
})

describe('the house that the page opens', () => {
  const lounge = room('Séjour', [[20, 20], [980, 20], [980, 780], [20, 780]]), // prettier-ignore
    drawn =
      compass(20) +
      ring(box) +
      lounge +
      opening('Fenêtre', 300, 790, 120, 135, 90) +
      opening('Porte', 990, 200, 95, 215, 0, { angle: Math.PI / 2 }),
    questions = result => result.questions.map(({ kind }) => kind)
  it('has the answers of the file, and assumes the others', () => {
    const own = ownOf(planOfHome(home(drawn)))
    expect(own).toMatchObject({ storeys: 'one', ceiling: 2.5, front: 340, area: 73 })
    expect(Object.keys(own).sort()).toEqual(['area', 'ceiling', 'front', 'plan', 'storeys'])
    expect(readPlan(own.plan).thick).toBe(0.2)
  })
  it('turns so that the front is at the bottom, and stays the same house', () => {
    const result = planOfHome(home(drawn)),
      sides = plan => plan.openings.map(({ kind, wall }) => kind + ' ' + sideOf(plan, indexOf(plan, wall)))
    expect(sides(result.plan)).toEqual(['window front', 'door right'])
    const seen = { right: ['window left', 'door front'], back: ['window back', 'door left'], left: ['window right', 'door back'] } // prettier-ignore
    for (const [side, openings] of Object.entries(seen)) {
      const plan = turnTo(result.plan, side)
      expect(sides(plan)).toEqual(openings)
      expect(areaOf(plan.pts)).toBeCloseTo(80, 6)
      // Each wall looks where it did: the window faces 340° whatever is called the front.
      const { surfaces, answers } = describedBy({ own: write(ownOf(result, side)) }),
        turns = { front: 0, left: 90, back: 180, right: 270 }
      expect((answers.front + turns[openings[0].split(' ')[1]]) % 360).toBe(340)
      expect(surfaces.windowsM2).toBeCloseTo(1.2 * 1.35, 6)
    }
    expect(turnTo(result.plan, 'front')).toBe(result.plan)
  })
  it('counts a closed space or not, as the visitor says', () => {
    const more = ring([[990, 10], [1290, 10], [1290, 790], [990, 790]]), // prettier-ignore
      xml = home(drawn.replace(/<doorOrWindow name='Porte'.*?<\/doorOrWindow>/, '') + more),
      first = planOfHome(xml)
    expect(areaOf(first.plan.pts)).toBeCloseTo(104, 6)
    const [{ key, counted }] = first.questions
    expect([key, counted]).toEqual(['down-kept', true])
    const out = planOfHome(xml, { spaces: { [key]: false } })
    expect(areaOf(out.plan.pts)).toBeCloseTo(80, 6)
    expect(out.facts.doubts).toEqual([])
    expect(questions(out)).toEqual(questions(first))
    expect(areaOf(planOfHome(xml, { spaces: { [key]: true } }).plan.pts)).toBeCloseTo(104, 6)
  })
  it('has its upper floor under the slopes when the visitor says so', () => {
    const on = id => ({ level: id }),
      floors = (upper, more = '') =>
        home(
          tag('level', { id: 'g', name: 'Rez', elevation: 0, floorThickness: 12, height: 250 }) +
            tag('level', { id: 'u', name: 'Combles', elevation: 262, floorThickness: 12, height: 250 }) +
            ring(box, on('g')) +
            ring(upper, { ...on('u'), height: 100 }) +
            room('Chambre', upper, on('u')) +
            more
        ),
      gable = opening('Fenêtre', 10, 400, 100, 120, 90, { ...on('u'), angle: Math.PI / 2 }),
      eaves = opening('Fenêtre', 500, 790, 100, 120, 90, on('u')),
      xml = floors(box, gable + eaves)
    expect(questions(planOfHome(xml))).toContain('slopes')
    const result = planOfHome(xml, { slopes: true })
    expect(result.facts.storeys).toBe('slopes')
    expect(result.plan.openings.map(({ level }) => level)).toEqual(['slopes'])
    expect(plain(result.short.join())).toMatch('Étage : 1 ouverture laissée de côté (1,2 m²).')
    expect(ownOf(result).storeys).toBe('slopes')
    const small = [[10, 10], [490, 10], [490, 790], [10, 790]] // prettier-ignore
    expect(() => planOfHome(floors(small), { slopes: true })).toThrow('un rectangle seulement')
  })
  it('leads on from a house that the page does not calculate', () => {
    const thin = [[10, 10], [110, 10], [110, 510], [800, 510], [800, 10], [900, 10], [900, 1000], [10, 1000]] // prettier-ignore
    expect(() => houseOfHome(home(ring(thin)))).toThrow(/trop loin.*dessiner un plan plus simple/)
    const open = home(ring(box).replace(/<wall.*?<\/wall>/, ''))
    expect(() => houseOfHome(open)).toThrow(/Sweet Home 3D|pas de murs/)
  })
  it('is recognised by what the file holds', () => {
    const plan = zip([['Home.xml', home(drawn)]]),
      other = zip([['a.txt', 'x']])
    expect([plan, zip([['Home', 'java']]), other, new Uint8Array(3)].map(holdsHome)).toEqual([true, true, false, false])
    expect(canBeHome('a.sh3d', '')).toBe(true)
    expect(canBeHome('a.zip', 'PK\x03\x04')).toBe(true)
    expect(canBeHome('a.docx', 'PK\x03\x04')).toBe(false)
    expect(canBeHome('a.xml', '<?xml')).toBe(false)
    expect(recognise('Home.xml', home(drawn)).kind).toBe('home')
    expect(() => recognise('Home.xml', home(drawn).slice(0, 300))).toThrow('incomplet')
  })
})

describe('a building from gbXML', () => {
  // An L with a rectangle above. The lounge reaches through both floors, and a closed room upstairs has a window onto it.
  const ell = [[0, 0], [12, 0], [12, 10], [7, 10], [7, 5], [0, 5]], back = [[7, 5], [12, 5], [12, 10], [7, 10]], front = [[0, 0], [12, 0], [12, 5], [0, 5]], // prettier-ignore
    [bed, study] = [0, 8].map(x => [[x, 0], [x + 4, 0], [x + 4, 5], [x, 5]]),
    pane = (a, b, low, high) => ({ type: 'FixedWindow', points: upright(a, b, low, high) }),
    walls = (outline, low, high, rooms, holes = {}) => outline.map((a, i) => ({ type: 'ExteriorWall', rooms, points: upright(a, outline[(i + 1) % outline.length], low, high), holes: holes[i] })), // prettier-ignore
    inner = (x, rooms, holes) => ({ type: 'InteriorWall', rooms, points: upright([x, 0], [x, 5], 2.8, 5.4), holes }),
    drawn = (more = {}) => file({
      storeys: [['ground', 0], ['up', 2.8]],
      spaces: [
        { id: 'lounge', storey: 'ground', m2: 60, m3: 200, points: flat(front, 0) },
        { id: 'wing', storey: 'ground', m2: 25, m3: 62.5, points: flat(back, -0.5) },
        { id: 'bed', storey: 'up', m2: 20, m3: 50, points: flat(bed, 2.8) },
        { id: 'office', storey: 'up', m2: 20, m3: 50 }
      ],
      surfaces: [
        ...walls(ell, 0, 2.8, ['lounge'], {
          // Glass from corner to corner, in four panes and two rows.
          0: [0, 3, 6, 9].flatMap(x => [pane([x, 0], [x + 3, 0], 0, 2), pane([x, 0], [x + 3, 0], 2, 2.5)])
        }).filter((_, i) => ![2, 3].includes(i)),
        { type: 'ExteriorWall', rooms: ['wing'], points: upright([12, 10], [7, 10], -0.5, 2.8), holes: [pane([11, 10], [9, 10], -0.5, 1.6)] },
        { type: 'ExteriorWall', rooms: ['wing'], points: upright([7, 10], [7, 5], -0.5, 2.8) },
        ...walls(front, 2.8, 5.4, ['lounge']),
        inner(4, ['bed', 'lounge'], [pane([4, 1], [4, 2], 3.8, 4.8)]),
        inner(8, ['lounge', 'office'], [pane([8, 1], [8, 2], 3.8, 4.8)]),
        { type: 'SlabOnGrade', rooms: ['lounge'], points: down(front, 0) },
        { type: 'SlabOnGrade', rooms: ['wing'], points: down(back, -0.5) },
        ...[[bed, 'bed'], [study, 'office']].map(([points, id]) => ({ type: 'InteriorFloor', rooms: ['lounge', id], points: down(points, 2.8) })), // prettier-ignore
        { type: 'Roof', rooms: ['wing'], points: flat(back, 2.8) },
        { type: 'Roof', rooms: ['lounge'], points: flat(front, 5.4) }
      ],
      ...more
    }),
    reading = source => planOfDrawing(homeOfShape(shapeOf(readGbxml(source))))
  it('keeps the void over a lounge in the house, and its glass in one piece', () => {
    const result = reading(drawn()),
      { plan, facts, questions } = result
    expect(facts.storeys).toBe('two')
    expect(plan.pts).toHaveLength(6)
    expect(plan.upper.pts).toHaveLength(4)
    expect(questions.filter(({ kind }) => kind === 'space')).toEqual([])
    // 12 m of glass less the walls at its ends, in parts of 8 m at most. The window of the lower wing stands on its floor.
    const glass = plan.openings.filter(({ level }) => level === 'ground')
    expect(glass.filter(({ h }) => h === 2.5)).toHaveLength(2)
    expect(glass.find(({ h }) => h === 2.1)).toMatchObject({ w: 2, sill: 0, kind: 'bay' })
    expect(said(result)).toMatch('25 m² de sol sont 0,50 m plus bas')
    expect(said(result)).toMatch('8 vitres jointives réunies en 1 fenêtre')
    expect(said(result)).toMatch('même si le fichier donne des valeurs U')
    expect(said(result)).toMatch('Le fichier a le nord en haut, ou ne le donne pas')
    expect(said(result)).not.toMatch('Sweet Home')
  })
  it('comes back from the file that the page writes, with its outline, its openings and its garage', () => {
    const own = { width: 14, depth: 9, front: 20 },
      outline = pts => ({ pts, walls: pts.map((_, i) => ({ id: 'w' + i, given: true })), openings: [] }),
      u = back => [[0, back], [5, back], [5, 4], [10, 4], [10, back], [15, back], [15, 10], [0, 10]], // prettier-ignore
      t = [[4, 0], [9, 0], [9, 6], [14, 6], [14, 11], [0, 11], [0, 6], [4, 6]], // prettier-ignore
      z = [[0, 0], [8, 0], [8, 4], [13, 4], [13, 11], [5, 11], [5, 7], [0, 7]], // prettier-ignore
      drawn = (edit, more) => {
        const plan = planBehind(describedBy({ own: write({ ...own, ...more }) }))
        edit(plan)
        const inputs = describedInputs(withPlan({ ...own, ...more }, plan)),
          { xml, notes } = gbxmlOf(declare(inputs))
        return { plan, inputs, notes, shape: describedBy(inputs).shape, result: reading(xml) }
      },
      cases = [
        [plan => cutCorner(plan, 2)],
        [plan => Object.assign(plan, outline(u(0))), { front: 0 }],
        [plan => Object.assign(plan, outline(t))],
        [plan => Object.assign(plan, outline(z))],
        [plan => Object.assign(plan, outline(u(0)), { upper: outline(u(2)) }), { storeys: 'two' }],
        [plan => (plan.open = { wall: plan.walls[1].id, far: 5 })],
        // One end in line with the front of the house, and one in the middle of its side.
        ...[0, 1].map(at => [plan => (plan.garage = { wall: plan.walls[1].id, at, w: 5, d: 3 })])
      ]
    for (const [edit, more = {}] of cases) {
      const { plan, shape, result, inputs, notes } = drawn(edit, more),
        sizes = list => list.map(sides => sides.map(value => Math.round(value * 100)).join(' ')).sort()
      expect(new Set(result.plan.pts.map(String))).toEqual(new Set(plan.pts.map(String)))
      expect(result.plan.upper?.pts.map(String).sort()).toEqual(plan.upper?.pts.map(String).sort())
      expect(result.short.filter(words => words.includes('m²'))).toEqual([])
      // The file has north at the top, and the house stands askew in it.
      expect(result.facts.front).toBe(more.front === 0 ? undefined : 20)
      expect(result.plan.garage && [result.plan.garage.at, result.plan.garage.w, result.plan.garage.d]).toEqual(plan.garage && [plan.garage.at, 5, 3]) // prettier-ignore
      const read = [...result.plan.openings, ...(result.plan.upper?.openings ?? [])]
      expect(read).toHaveLength(shape.levels.flatMap(({ openings }) => openings).length)
      if (!plan.garage) expect(sizes(read.map(({ w, h }) => [w, h]))).toEqual(sizes(shape.levels.flatMap(({ openings }) => openings).map(({ widthM, heightM }) => [widthM, heightM]))) // prettier-ignore
      // Each code of the library has its words. The door and the place of the insulation come from the page.
      const { otherForm, leftOut } = gbxmlWords(notes, inputs)
      expect(new Set([...otherForm, ...leftOut]).size).toBe(notes.length + 2)
      expect(otherForm.at(-1)).toMatch('porte d’entrée')
    }
  })
  it('is told from a study by its root element, in each encoding', () => {
    const text = '<?xml version="1.0"?><!-- <RSET> --><g:gbXML xmlns:g="x">',
      wide = Buffer.from('\ufeff' + text, 'utf16le')
    expect([Buffer.from(text), wide, Buffer.from(wide).swap16(), Buffer.from('<RSET><gbXML/></RSET>')].map(isGbxml)).toEqual([true, true, true, false]) // prettier-ignore
    expect(recognise('etude.xml', drawn()).kind).toBe('gbxml')
  })
  it('stops a reading that takes too long, and says what to do', async () => {
    await expect(readShape(drawn(), 5)).rejects.toThrow('trop long à lire ici')
    expect(worker.ended).toBe(true)
  })
  it('says in both languages why a file is refused', () => {
    const why = source => {
        try {
          return shapeOf(readGbxml(source))
        } catch (error) {
          expect(error.constructor.name).toBe('Refused')
          return plain(error.message)
        }
      },
      nameless = drawn({ units: { ...metric, length: '' } })
    expect(why(nameless)).toMatch('dans quelle unité sont ses longueurs')
    expect(why('<!DOCTYPE a>' + drawn().replace(/^<\?.*?\?>/, ''))).toMatch('type de document')
    vi.stubGlobal('document', { documentElement: {} })
    try {
      setLanguage('en')
      expect(why(nameless)).toMatch('in which unit its lengths are')
      expect(said(reading(drawn()))).not.toMatch(/ de | les |[éèà]/)
    } finally {
      setLanguage('fr')
      vi.unstubAllGlobals()
    }
  })
})
