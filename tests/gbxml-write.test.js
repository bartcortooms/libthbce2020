// The file that a described house is written to. That each space is closed is checked from the text of the file alone, without the reader.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { env } from 'node:process'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { exampleHouse, measureShape } from '../dist/index.js'
import { readGbxml, writeGbxml } from '../dist/gbxml/index.js'
import { parseXml } from '../dist/xml.js'

// ---- Houses
const source = 'test', wall = 0.35
const corners = points => points.map(([xM, yM]) => ({ xM, yM }))
const box = (x0, y0, x1, y1) => corners([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
const sides = (count, name = 'side', patch = {}) => Array.from({ length: count }, (_, i) => ({ id: name + i, beyond: 'OUTSIDE', ...patch[i] }))
const opening = (id, sideId, startM = 1, patch = {}) => ({ id, sideId, typeId: 'clear', startM, sillM: 0.5, widthM: 2, heightM: 1.5, ...patch })
const level = (heightM, openings, patch = {}) => ({ heightM, habitableM2: 20, mainRooms: 2, openings, ...patch })
const junction = { psiValue: 0.1, sfC: 0, sfE: 0, source }
const glass = { uValue: 2.4, solarFactor: 0.6, lightFactor: 0.65, openShare: 0.2 }
function house(shape, edit = () => {}) {
  const example = Object.fromEntries(Object.entries(exampleHouse('electric')).filter(([name]) => !['geometry', 'limits'].includes(name))), { wall, roof, slab, windowTypes: { clear } } = example.envelope
  const target = { ...example, shape: { rotationClockwiseDegrees: 0, wallThicknessM: 0.35, source, ...shape }, envelope: {
    wall, roof, slab, windowTypes: { clear, roof: { ...clear, uValue: 1.2, inSlope: { uHorizontal: 1.92 } } }, ceiling: { uValue: 0.1, source }, atticWall: { uValue: 0.2, source },
    lowerRoof: roof, lowerCeiling: { uValue: 0.1, source }, garageCeiling: { uValue: 0.2, source },
    attic: { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source }, lowerAttic: { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source },
    garage: { aueInsulation: 'NON_INSULATED', uvUe: 3, source }, sunspace: { walls: glass, roof: glass, stackHeightM: 1.5, floor: { uValue: 0.5, source }, source },
    junctions: new Proxy({}, { get: () => junction })
  } }
  edit(target)
  return target
}
const attic = { kind: 'UNHEATED_ATTIC', pitchDegrees: 35 }
const ell = [[0, 0], [10.7, 0], [10.7, 5.7], [5.7, 5.7], [5.7, 9.7], [0, 9.7]]
const you = [[0, 0], [14, 0], [14, 11], [9.4, 11], [9.4, 7], [4.7, 7], [4.7, 11], [0, 11]]
const garage = { sideId: 'side1', startM: 0, widthM: 6, depthM: 4, heightM: 2.4, outerM2: 60 }
const combined = JSON.parse(readFileSync(new URL('../examples/combined-house.json', import.meta.url), 'utf8'))
const houses = {
  'a rectangle under a flat roof': house({ outline: box(0, 0, 10, 8), sides: sides(4), levels: [level(2.5, [opening('a', 'side0'), opening('b', 'side3', 3)])], roof: { kind: 'FLAT' } }),
  'an L of two floors': house({ outline: corners(ell), sides: sides(6), levels: [level(2.5, [opening('a', 'side0'), opening('b', 'side3')]), level(2.4, [opening('c', 'side5')])], intermediateFloorM: 0.3, roof: attic }),
  'a U with an upper floor set back, turned': house({
    outline: box(0, 0, 14, 11), sides: sides(4), rotationClockwiseDegrees: 25, intermediateFloorM: 0.3, roof: attic, lowerRoof: { kind: 'FLAT' },
    levels: [level(2.5, [opening('a', 'side0'), opening('b', 'side1', 6)]), level(2.5, [opening('c', 'up4', 1.5), opening('d', 'up0', 8)], { outline: corners(you), sides: sides(8, 'up') })]
  }),
  'an upper floor in the middle of the roof below': house({
    outline: box(0, 0, 14, 11), sides: sides(4), intermediateFloorM: 0.3, roof: { ...attic, ends: 'HIPS' }, lowerRoof: { kind: 'FLAT' },
    levels: [level(2.5, [opening('a', 'side0')]), level(2.5, [opening('c', 'up2')], { outline: box(3, 3, 11, 8), sides: sides(4, 'up') })]
  }),
  'open slopes in a wing of an L': house({
    outline: corners(ell), sides: sides(6), levels: [level(2.5, [opening('a', 'side0')]), level(2.4, [opening('b', 'side1')])], intermediateFloorM: 0.3,
    roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 45, openSlopes: { outline: box(6.5, 0, 10.7, 5.7), ridgeAlong: 'x', windows: [{ id: 'r', sideId: 'side0', typeId: 'roof', startM: 7, upM: 1, widthM: 0.8, heightM: 1.2 }] } }
  }),
  'open slopes between two attics': house({
    outline: box(0, 0, 10.7, 6.7), sides: sides(4), levels: [level(2.5, [opening('a', 'side0')])], roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 40, openSlopes: { outline: box(3, 0, 7, 6.7), ridgeAlong: 'x' } }
  }),
  'rooms under the slopes': house({
    outline: box(0, 0, 10.7, 6.7), sides: sides(4), intermediateFloorM: 0.3, levels: [level(2.5, [opening('a', 'side0')]), level(1.2, [opening('b', 'side1', 2.35)])],
    roof: { kind: 'HEATED_GABLE', pitchDegrees: 45, ridgeAlong: 'x', windows: [{ id: 'r', sideId: 'side2', typeId: 'roof', startM: 2, upM: 1, widthM: 0.8, heightM: 1.2 }] }
  }),
  'rooms over the garage, soil and a joined house': house({
    outline: box(0, 0, 9, 8), intermediateFloorM: 0.3, garage: { ...garage, widthM: 8, heightM: 2.6 }, earth: { floorThicknessM: 0.4, sides: [{ sideId: 'side2', heightM: 1.1 }] }, roof: attic,
    sides: sides(4, 'side', { 3: { beyond: 'HEATED_NEIGHBOUR', neighbour: { startM: 2, widthM: 9, depthM: 8, heightM: 6 } } }),
    levels: [level(2.5, [opening('a', 'side0'), opening('b', 'side2', 3, { sillM: 1.2, heightM: 0.8 })]), level(2.5, [opening('c', 'up1')], { outline: box(0, 0, 13, 8), sides: sides(4, 'up', { 3: { beyond: 'HEATED_NEIGHBOUR', neighbour: { startM: 2, widthM: 9, depthM: 8, heightM: 6 } } }) })]
  }),
  'a garage in the corner of an L': house({ outline: corners(ell), sides: sides(6), levels: [level(2.5, [opening('a', 'side0')])], roof: attic, garage: { ...garage, sideId: 'side2', startM: 0, widthM: 5, depthM: 3 } }),
  'a sunspace': house({ outline: box(0, 0, 10, 8), sides: sides(4), levels: [level(2.5, [opening('a', 'side0', 4), opening('b', 'side0', 1)])], roof: attic,
    sunspace: { sideId: 'side0', startM: 3.5, widthM: 4, depthM: 2.5, heightM: 2.4, roofPitchDegrees: 8 } }),
  'the combined house': combined
}

// ---- What stands in the file
const all = (node, name) => node.children.filter(child => child.name === name)
const one = (node, ...names) => names.reduce((inside, name) => all(inside, name)[0], node)
const loopOf = node => all(node, 'CartesianPoint').map(point => all(point, 'Coordinate').map(({ text }) => Number(text)))
const minus = (a, b) => a.map((value, i) => value - b[i])
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sum = values => values.reduce((total, value) => total + value, 0)
const normalOf = points => points.reduce((total, p, i) => cross(minus(p, points[0]), minus(points[(i + 1) % points.length], points[0])).map((value, k) => total[k] + value / 2), [0, 0, 0])
const areaOf = points => Math.hypot(...normalOf(points))
function contentsOf(xml) {
  const root = parseXml(xml).children.find(({ name }) => name === 'gbXML'), campus = one(root, 'Campus')
  const surfaces = all(campus, 'Surface').map(node => ({
    id: node.attributes.id, type: node.attributes.surfaceType, construction: node.attributes.constructionIdRef, spaces: all(node, 'AdjacentSpaceId').map(({ attributes }) => attributes.spaceIdRef),
    points: loopOf(one(node, 'PlanarGeometry', 'PolyLoop')), box: one(node, 'RectangularGeometry'),
    openings: all(node, 'Opening').map(hole => ({ points: loopOf(one(hole, 'PlanarGeometry', 'PolyLoop')), box: one(hole, 'RectangularGeometry') }))
  }))
  return { root, surfaces, spaces: all(one(campus, 'Building'), 'Space') }
}

/** The outside of a space: each surface seen from there. */
const shellOf = (surfaces, id) => surfaces.flatMap(({ spaces: [first, second], points }) => first === id ? [points] : second === id ? [points.toReversed()] : [])
/** The edges that do not belong to two surfaces in opposite directions. An edge is cut where a corner of the space lies on it. */
function openEdges(shell) {
  const found = [], idOf = p => { const i = found.findIndex(q => Math.hypot(...minus(p, q)) < 2e-5); return i < 0 ? found.push(p) - 1 : i }
  shell.flat().forEach(idOf)
  const count = new Map()
  for (const points of shell) points.forEach((a, i) => {
    const way = minus(points[(i + 1) % points.length], a), length = Math.hypot(...way)
    const on = found.map((p, id) => ({ id, t: dot(minus(p, a), way) / length, off: Math.hypot(...cross(minus(p, a), way)) / length }))
      .filter(({ t, off }) => off < 2e-5 && t > -2e-5 && t < length + 2e-5).sort((p, q) => p.t - q.t)
    on.slice(1).forEach(({ id }, k) => {
      const [p, q] = [on[k].id, id], key = Math.min(p, q) + ' ' + Math.max(p, q)
      count.set(key, [...count.get(key) ?? [], p < q ? 1 : -1])
    })
  })
  return [...count].filter(([, uses]) => uses.length !== 2 || uses[0] + uses[1] !== 0)
}

describe.each(Object.entries(houses))('%s as gbXML', (_, target) => {
  const measured = measureShape(target.shape), { xml } = writeGbxml(target), { surfaces, spaces } = contentsOf(xml)
  const areas = (...types) => sum(surfaces.filter(({ type }) => types.includes(type)).map(({ points }) => areaOf(points)))
  const heated = ({ spaces: [first] }) => first === 'ground' || first === 'upper'

  it('has closed spaces, with each surface once and its normal outwards', () => {
    for (const { attributes: { id }, children } of spaces) {
      const shell = shellOf(surfaces, id), stated = children.find(({ name }) => name === 'Volume')
      expect(openEdges(shell), id).toEqual([])
      // Closed with all normals inwards it would be negative.
      expect(sum(shell.map(points => dot(points[0], normalOf(points)) / 3)), id).toBeCloseTo(Number(stated.text), 3)
      expect(Number(stated.text)).toBeGreaterThan(0)
    }
    for (const { points, spaces: beside } of surfaces) {
      expect(new Set(beside).size).toBe(beside.length)
      for (const p of points) expect(Math.abs(dot(minus(p, points[0]), normalOf(points))) / areaOf(points)).toBeLessThan(1e-5)
    }
  })
  it('has the areas and the windows that are calculated', () => {
    const between = (a, b) => sum(surfaces.filter(({ spaces: [first, second] }) => a.includes(first) && second?.startsWith(b)).map(({ points }) => areaOf(points)))
    const rooms = ['ground', 'upper'], openings = surfaces.filter(heated).flatMap(surface => surface.openings)
    expect(sum(surfaces.filter(surface => heated(surface) && ['ExteriorWall', 'UndergroundWall'].includes(surface.type)).map(({ points }) => areaOf(points))) + between(rooms, 'garage') - (measured.overGarage ? between(['upper'], 'garage') : 0) + between(rooms, 'sunspace')).toBeCloseTo(measured.grossWallsM2, 3)
    expect(sum(openings.map(({ points }) => areaOf(points)))).toBeCloseTo(measured.windowsM2, 4)
    expect(sum(surfaces.filter(({ spaces: [first], type }) => first === 'ground' && /Slab|Raised/.test(type)).map(({ points }) => areaOf(points)))).toBeCloseTo(measured.footprintM2, 3)
    if (measured.atticOuterM2) expect(sum(surfaces.filter(({ spaces: [first] }) => first.startsWith('attic')).map(({ points }) => areaOf(points)))).toBeCloseTo(measured.atticOuterM2, 3)
    if (measured.sunspace) expect(sum(surfaces.filter(({ spaces: [first], type }) => first === 'sunspace' && !/Slab/.test(type)).map(({ points }) => areaOf(points)))).toBeCloseTo(measured.sunspace.outerM2, 3)
    if (measured.earth) expect(areas('UndergroundWall')).toBeCloseTo(measured.earth.wallM2, 3)
    if (measured.partyWallsM2) expect(sum(surfaces.filter(({ type, spaces: beside }) => type === 'InteriorWall' && beside.length === 1).map(({ points }) => areaOf(points)))).toBeCloseTo(measured.partyWallsM2, 3)
  })
  it('is read again with the same walls, rooms and windows', () => {
    const { building, refused } = readGbxml(xml), { shape } = target, t = shape.wallThicknessM
    expect(refused).toBeUndefined()
    expect(building.lines).toBe('inside')
    shape.levels.forEach((declared, i) => {
      const { rooms, openings, height } = building.levels[i], outline = declared.outline ?? shape.outline, area = points => Math.abs(sum(points.map(([x, y], k) => {
        const [u, v] = points[(k + 1) % points.length]
        return x * v - y * u
      }))) / 2
      // An outline moved in by t loses its perimeter × t, and gains t² for each outside corner more than there are inside corners: always four.
      const perimeter = sum(outline.map((p, k) => Math.hypot(outline[(k + 1) % outline.length].xM - p.xM, outline[(k + 1) % outline.length].yM - p.yM)))
      const [room] = rooms
      expect(room.points).toHaveLength(outline.length)
      expect(area(room.points)).toBeCloseTo(area(outline.map(({ xM, yM }) => [xM, yM])) - perimeter * t + 4 * t * t, 3)
      if (shape.roof.kind !== 'HEATED_GABLE' || !i) expect(height).toBeCloseTo(declared.heightM, 5)
      // A window over two kinds of wall is in two parts, so the widths of one height and sill are taken together.
      const sizes = list => {
        const widths = {}
        for (const [w, h, sill] of list) widths[h.toFixed(3) + ' ' + sill.toFixed(3)] = (widths[h.toFixed(3) + ' ' + sill.toFixed(3)] ?? 0) + w
        return Object.fromEntries(Object.entries(widths).map(([key, w]) => [key, w.toFixed(3)]))
      }
      // The glass of the sunspace is among those of the ground floor.
      const own = openings.filter(({ wall: at }) => building.levels[i].walls[at].rooms.includes(i ? 'upper' : 'ground'))
      expect(sizes(own.map(({ w, h, sill }) => [w, h, sill]))).toEqual(sizes(declared.openings.map(({ widthM, heightM, sillM }) => [widthM, heightM, sillM])))
    })
  })
  // The schema is not in the repository: GBXML_SCHEMA=/path/to/GreenBuildingXML_Ver7.03.xsd npx vitest run tests/gbxml-write.test.js
  it.skipIf(!env.GBXML_SCHEMA)('follows the schema', () => {
    const folder = mkdtempSync(join(tmpdir(), 'gbxml-')), path = join(folder, 'house.xml')
    try {
      writeFileSync(path, xml)
      expect(() => execFileSync('xmllint', ['--noout', '--schema', env.GBXML_SCHEMA, path], { stdio: 'pipe' })).not.toThrow()
    } finally {
      rmSync(folder, { recursive: true })
    }
  })
})

describe('what a gbXML file says of a sunspace', () => {
  it('has a resistance beside each U, for a program that reads no U', () => {
    const { root } = contentsOf(writeGbxml(houses['a sunspace']).xml), materials = new Map(all(root, 'Material').map(node => [node.attributes.id, Number(one(node, 'R-value')?.text)]))
    const parts = all(root, 'Construction').filter(node => one(node, 'Name').text.startsWith('sunspace')).map(node => [Number(one(node, 'U-value').text), materials.get(node.attributes.id + '-material')])
    // 1 / U less the air on both faces: 0.34 for a floor, 0.14 for a roof and 0.17 for a wall.
    expect(parts.sort(([a, r], [b, s]) => a - b || r - s)).toEqual([[0.5, expect.closeTo(1.66, 5)], [2.4, expect.closeTo(1 / 2.4 - 0.17, 5)], [2.4, expect.closeTo(1 / 2.4 - 0.14, 5)]])
  })
})

describe('what a gbXML file says of a house', () => {
  const { xml, notes } = writeGbxml(combined, { names: { ground: 'Séjour & cuisine' } }), { root, surfaces, spaces } = contentsOf(xml)
  it('has the U of each wall, and its resistance without the air on its faces', () => {
    const constructions = new Map(all(root, 'Construction').map(node => [node.attributes.id, Number(one(node, 'U-value')?.text)]))
    // The east wall of the ground floor is of two kinds, and both go on behind the garage.
    const behind = surfaces.filter(({ type }) => type === 'InteriorWall').map(({ construction }) => constructions.get(construction))
    expect(behind.sort()).toEqual([0.14, 0.2])
    const wallId = surfaces.find(({ type, construction }) => type === 'ExteriorWall' && constructions.get(construction) === 0.2).construction
    const material = all(root, 'Material').find(({ attributes }) => attributes.id === wallId + '-material')
    expect(Number(one(material, 'R-value').text)).toBeCloseTo(1 / 0.2 - 0.17, 6)
    expect(Number(one(material, 'Thickness').text)).toBe(wall)
    // The walls of the garage have no U in the declaration.
    expect(surfaces.filter(({ spaces: [first] }) => first === 'garage').every(({ construction }) => Number.isNaN(constructions.get(construction)))).toBe(true)
  })
  it('has what the schema requires, also where the house says nothing', () => {
    const known = new Set(all(root, 'Construction').map(({ attributes }) => attributes.id))
    expect(surfaces.every(({ construction }) => known.has(construction))).toBe(true)
    expect(one(root, 'Campus', 'Location', 'ZipcodeOrPostalCode').text).toBe('')
    const light = all(root, 'WindowType').flatMap(type => all(type, 'Transmittance'))
    expect(light.length).toBeGreaterThan(0)
    expect(light.every(({ attributes }) => attributes.surfaceType === 'Both')).toBe(true)
  })
  it('looks where the house looks, with north at the top', () => {
    const living = surfaces.find(({ openings }) => openings.some(({ points }) => Math.abs(areaOf(points) - 6.3) < 1e-6))
    // The front of a house that is turned 15° clockwise from the south.
    expect(Number(one(living.box, 'Azimuth').text)).toBeCloseTo(195, 5)
    expect(Number(one(living.box, 'Width').text) * Number(one(living.box, 'Height').text)).toBeCloseTo(areaOf(living.points), 4)
    const { box: hole } = living.openings.find(({ points }) => Math.abs(areaOf(points) - 6.3) < 1e-6)
    // 1 m along the outer face, and 0.35 m less from the inner corner.
    expect(all(one(hole, 'CartesianPoint'), 'Coordinate').map(({ text }) => Number(text))).toEqual([expect.closeTo(0.65, 5), expect.closeTo(0.1, 5), 0])
  })
  it('names only what it is asked to, and says what is not in it', () => {
    expect(one(spaces[0], 'Name').text).toBe('Séjour & cuisine')
    expect(xml).not.toMatch(/18000|combined|living|renovated/)
    const codes = kind => notes.filter(note => note.kind === kind).map(({ code }) => code)
    expect(codes('left-out')).toEqual(['THERMAL_BRIDGES', 'EQUIPMENT', 'AIR', 'INERTIA', 'ROOMS', 'SHUTTERS', 'SHADES', 'COLOURS', 'REGULATION'])
    expect(codes('other-form')).toEqual(['INNER_FACES', 'FLOOR_THICKNESS', 'GROUND_FLOOR', 'GARAGE_BOX', 'SOLAR_FACTOR'])
  })
})
