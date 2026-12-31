// Reading the shape of a building from gbXML. Every building here is invented and written by hand after the schema: none is a real one.
import { describe, expect, it } from 'vitest'
import { readGbxml } from 'libthbce2020/gbxml'

const metric = { length: 'Meters', area: 'SquareMeters', volume: 'CubicMeters', size: 1 }
const imperial = { length: 'Feet', area: 'SquareFeet', volume: 'CubicFeet', size: 0.3048 }

/** Writes a file. Measures are given in metres and written in the units asked for. */
function file({ units = metric, storeys, spaces, surfaces, azimuth = 0, rest = '', root = '' }) {
  const n = (value, power = 1) => String(value / units.size ** power)
  const loop = points => `<PlanarGeometry><PolyLoop>${points.map(p => `<CartesianPoint>${p.map(x => `<Coordinate>${n(x)}</Coordinate>`).join('')}</CartesianPoint>`).join('')}</PolyLoop></PlanarGeometry>`
  return `<?xml version="1.0" encoding="UTF-8"?><gbXML xmlns="http://www.gbxml.org/schema" lengthUnit="${units.length}" areaUnit="${units.area}" volumeUnit="${units.volume}" ${root}><Campus id="c">
    <Location><CADModelAzimuth>${azimuth}</CADModelAzimuth></Location><Building id="b" buildingType="SingleFamily">
    ${storeys.map(([id, z]) => `<BuildingStorey id="${id}"><Name>${id}</Name><Level>${n(z)}</Level></BuildingStorey>`).join('')}
    ${spaces.map(({ id, storey, m2, m3, points }) => `<Space id="${id}" buildingStoreyIdRef="${storey}" conditionType="Heated"><Name>${id} &amp; co</Name><Area>${n(m2, 2)}</Area><Volume>${n(m3, 3)}</Volume>${points ? loop(points) : ''}</Space>`).join('')}
    </Building>${surfaces.map(({ type, rooms = [], points, holes = [] }, i) => `<Surface id="s${i}" surfaceType="${type}" constructionIdRef="k">${rooms.map(id => `<AdjacentSpaceId spaceIdRef="${id}"/>`).join('')}${loop(points)}
      ${holes.map(({ type: kind, points: hole }) => `<Opening id="o${i}" openingType="${kind}"><Name>Opening ${i}</Name>${loop(hole)}</Opening>`).join('')}</Surface>`).join('')}
    </Campus><Construction id="k"><U-value unit="WPerSquareMeterK">0.2</U-value><LayerId layerIdRef="l"/></Construction><Layer id="l"><MaterialId materialIdRef="m1"/><MaterialId materialIdRef="m2"/></Layer>
    <Material id="m1"><Thickness unit="Centimeters">20</Thickness></Material><Material id="m2"><Thickness unit="Inches">4</Thickness></Material>${rest}</gbXML>`
}
/** A standing rectangle whose outside is on the right on the way from one point to the other. */
const upright = ([ax, ay], [bx, by], low, high) => [[ax, ay, low], [bx, by, low], [bx, by, high], [ax, ay, high]]
const flat = (points, z) => points.map(([x, y]) => [x, y, z])
const down = (points, z) => flat(points, z).reverse()

const box = [[0, 0], [10, 0], [10, 8], [0, 8]]
const rectangle = {
  storeys: [['ground', 0]],
  spaces: [{ id: 'room', storey: 'ground', m2: 80, m3: 200, points: flat(box, 0) }],
  surfaces: [
    ...box.map((a, i) => ({ type: 'ExteriorWall', rooms: ['room'], points: upright(a, box[(i + 1) % 4], 0, 2.5), holes: i ? [] : [{ type: 'OperableWindow', points: upright([2, 0], [3.5, 0], 0.9, 2.1) }] })),
    { type: 'SlabOnGrade', rooms: ['room'], points: down(box, 0) },
    { type: 'Roof', rooms: ['room'], points: flat(box, 2.5) }
  ]
}

// An L of two floors: 10 × 5 m with the ridge along it, and a wing of 4 × 3 m behind.
const ell = [[0, 0], [10, 0], [10, 5], [4, 5], [4, 8], [0, 8]], wide = [[0, 0], [10, 0], [10, 5], [0, 5]], wing = [[0, 5], [4, 5], [4, 8], [0, 8]]
/** A wall in pieces, each on one floor. The third is drawn 5 cm out of the line. */
const cut = (a, b, rooms, low, high) => [0, 1, 2].map(k => {
  const at = share => [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1])], long = Math.hypot(b[0] - a[0], b[1] - a[1]), off = k === 2 ? 0.05 / long : 0
  return { type: 'ExteriorWall', rooms, points: upright(...[at(k / 3), at((k + 1) / 3)].map(([x, y]) => [x + off * (b[1] - a[1]), y - off * (b[0] - a[0])]), low, high) }
})
const pitched = {
  storeys: [['up', 2.8], ['ground', 0], ['roof', 5.4]], azimuth: 30,
  spaces: [
    // The program wrote a square of the right area that is not where the room is.
    { id: 'down', storey: 'ground', m2: 62, m3: 170, points: flat([[20, 20], [27.874, 20], [27.874, 27.874], [20, 27.874]], 0) },
    { id: 'up', storey: 'up', m2: 62, m3: 200 }
  ],
  surfaces: [
    ...ell.flatMap((a, i) => cut(a, ell[(i + 1) % 6], ['down'], 0, 2.8)),
    ...ell.flatMap((a, i) => i === 1 ? [] : cut(a, ell[(i + 1) % 6], ['up'], 2.8, 5.4)),
    { type: 'ExteriorWall', rooms: ['up'], points: [[10, 0, 2.8], [10, 5, 2.8], [10, 5, 5.4], [10, 2.5, 7.9], [10, 0, 5.4]] },
    ...[wide, wing].flatMap(part => [{ type: 'SlabOnGrade', rooms: ['down'], points: down(part, 0) }, { type: 'InteriorFloor', rooms: ['down', 'up'], points: down(part, 2.8) }]),
    // The slope to the south in two pieces, one of them called a wall, and the one to the north.
    { type: 'Roof', rooms: ['up'], points: [[0, 0, 5.4], [6, 0, 5.4], [6, 2.5, 7.9], [0, 2.5, 7.9]], holes: [{ type: 'FixedSkylight', points: [[1, 1, 6.4], [2, 1, 6.4], [2, 2, 7.4], [1, 2, 7.4]] }] },
    { type: 'ExteriorWall', rooms: ['up'], points: [[6, 0, 5.4], [10, 0, 5.4], [10, 2.5, 7.9], [6, 2.5, 7.9]] },
    { type: 'Roof', rooms: ['up'], points: [[10, 5, 5.4], [0, 5, 5.4], [0, 2.5, 7.9], [10, 2.5, 7.9]] },
    { type: 'Shade', points: flat([[12, 0], [14, 0], [14, 2]], 3) }
  ]
}
const read = source => {
  const { building, ...refusal } = readGbxml(source)
  expect(refusal).toEqual({})
  return building
}
/** Rounded, and without the sign of a zero. */
const round = value => JSON.parse(JSON.stringify(value, (_, x) => typeof x === 'number' ? Math.round(x * 1e6) / 1e6 + 0 : x))
const codes = ({ notes }) => notes.map(({ code }) => code)

describe('the shape of a building', () => {
  it('reads a rectangle in metres', () => {
    const { levels: [level, ...others], roofs, north, thermal } = read(file(rectangle)), { walls, rooms, openings, floors } = round(level)
    expect(others).toEqual([])
    expect(level).toMatchObject({ id: 'ground', elevation: 0, height: 2.5 })
    expect(walls.map(({ line, bearing, areaM2, beyond }) => ({ line, bearing, areaM2, beyond }))).toEqual(expect.arrayContaining([
      { line: [[0, 0], [10, 0]], bearing: 180, areaM2: 25, beyond: 'outdoors' }, { line: [[10, 0], [10, 8]], bearing: 90, areaM2: 20, beyond: 'outdoors' }]))
    expect(walls).toHaveLength(4)
    expect(walls[0].thick).toBe(0.3016)
    expect(rooms).toEqual([{ id: 'room', name: 'room & co', points: box, outline: 'room', areaM2: 80, volumeM3: 200, bottom: 0, top: 2.5, condition: 'Heated' }])
    expect(openings).toMatchObject([{ at: [2.75, 0], angle: 0, w: 1.5, h: 1.2, sill: 0.9, areaM2: 1.8, kind: 'window', type: 'OperableWindow' }])
    expect(walls[openings[0].wall].bearing).toBe(180)
    expect(floors).toMatchObject([{ below: 'ground', areaM2: 80, room: 'room' }])
    expect(roofs).toMatchObject([{ tilt: 0, areaM2: 80, beyond: 'outdoors' }])
    expect(north).toBe(0)
    expect(thermal.constructions[0].u).toEqual({ value: 0.2, unit: 'WPerSquareMeterK' })
  })

  const building = read(file(pitched)), [ground, upper] = building.levels
  it('joins the pieces of an L of two floors into its walls', () => {
    expect(building.levels.map(({ id, height }) => [id, height.toFixed(3)])).toEqual([['ground', '2.800'], ['up', '5.100']])
    for (const { walls } of building.levels) expect(walls.map(({ line: [a, b] }) => Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))).sort((a, b) => a - b)).toEqual([3, 4, 5, 6, 8, 10])
    // The perimeter of 36 m, 2.8 m high.
    expect(ground.walls.reduce((sum, { areaM2 }) => sum + areaM2, 0)).toBeCloseTo(36 * 2.8, 6)
    expect(ground.walls.every(({ pieces, stepM, slanted }) => pieces === 3 && Math.abs(stepM - 0.05) < 1e-6 && !slanted)).toBe(true)
    expect(upper.walls.filter(({ slanted }) => slanted).map(({ bearing }) => Math.round(bearing))).toEqual([120])
    expect(codes(building)).toEqual(expect.arrayContaining(['WALLS_JOINED', 'WALLS_STEPPED', 'LEVELS_WITHOUT_ROOMS', 'NORTH_TURNED', 'CONDITION_NOT_CHECKED']))
  })
  it('takes the outline of a room from its floors when its own lies elsewhere', () => {
    expect(ground.rooms[0].outline).toBe('floors')
    expect(round(ground.rooms[0].points)).toHaveLength(6)
    expect(round(ground.rooms[0].points)).toEqual(expect.arrayContaining(ell))
    expect(upper.floors).toMatchObject([{ below: 'space', room: 'up', roomBelow: 'down' }])
  })
  it('gives each slope of the roof once, with its bearing from the north', () => {
    const slope = 10 * Math.hypot(2.5, 2.5)
    expect(round(building.roofs).map(({ tilt, bearing, openings }) => ({ tilt, bearing, openings: openings.length })).sort((a, b) => a.bearing - b.bearing)).toEqual([{ tilt: 45, bearing: 30, openings: 0 }, { tilt: 45, bearing: 210, openings: 1 }])
    for (const { areaM2 } of building.roofs) expect(areaM2).toBeCloseTo(slope, 6)
    expect(building.north).toBe(330)
    expect(building.shades).toHaveLength(1)
  })
  it('gives the same description from feet, and from UTF-16', () => {
    const feet = file({ ...pitched, units: imperial }), wide = new Uint8Array(new Uint16Array([0xfeff, ...[...feet].map(sign => sign.charCodeAt(0))]).buffer)
    expect(round(read(feet))).toEqual(round(building))
    expect(round(read(wide))).toEqual(round(building))
  })
  it('places an opening measured from the corner of its wall', () => {
    const local = file(rectangle).replace(/<Opening [\s\S]*?<\/Opening>/, '<Opening id="o" openingType="SlidingDoor" coordinatesAbsolute="false"><RectangularGeometry><CartesianPoint><Coordinate>2</Coordinate><Coordinate>0.9</Coordinate></CartesianPoint><Height>1.2</Height><Width>1.5</Width></RectangularGeometry></Opening>')
    expect(round(read(local).levels[0].openings)).toMatchObject([{ at: [2.75, 0], w: 1.5, h: 1.2, sill: 0.9, kind: 'door' }])
  })
  it('says that an outer wall may hide behind one with the same room on both sides', () => {
    const [first, ...rest] = rectangle.surfaces, { levels: [{ walls }], notes } = read(file({ ...rectangle, surfaces: [{ ...first, type: 'InteriorWall', rooms: ['room', 'room'] }, ...rest] }))
    expect(walls.filter(({ beyond }) => beyond === 'unknown')).toHaveLength(1)
    expect(notes).toContainEqual({ kind: 'doubt', code: 'SAME_ROOM_ON_BOTH_SIDES', level: 'ground', count: 1, areaM2: 25, names: ['InteriorWall'] })
  })
})

describe('a file that is refused', () => {
  const good = file(rectangle), nested = '<a>'.repeat(100) + '</a>'.repeat(100)
  it.each([
    ['no length unit', good.replace(/lengthUnit="\w+"/, ''), 'UNIT', { quantity: 'length', found: '' }],
    ['an area unit that is not in the schema', good.replace('SquareMeters', 'Acres'), 'UNIT', { quantity: 'area', found: 'Acres' }],
    ['a volume in a unit of length', good.replace('CubicMeters', 'Meters'), 'UNIT', { quantity: 'volume', found: 'Meters' }],
    ['an unknown unit on one element', good.replace('<Level>', '<Level unit="Cubits">'), 'UNIT', { quantity: 'length', found: 'Cubits' }],
    ['a coordinate that is not finite', good.replace('<Coordinate>10<', '<Coordinate>1e999<'), 'COORDINATE', { found: '1e999' }],
    ['an empty coordinate', good.replace('<Coordinate>10<', '<Coordinate><'), 'COORDINATE', { found: '' }],
    ['a document type', good.replace('<gbXML', '<!DOCTYPE gbXML [<!ENTITY a "b">]><gbXML'), 'DOCTYPE', {}],
    ['tags that do not close', good.slice(0, -30), 'MALFORMED', {}],
    ['a comment that does not close', good + '<!-- ', 'MALFORMED', {}],
    ['deep nesting', file({ ...rectangle, rest: nested }), 'TOO_DEEP', {}],
    ['another format', '<project/>', 'NOT_GBXML', { found: 'project' }],
    ['no walls', file({ ...rectangle, surfaces: [] }), 'NO_WALLS', {}],
    ['bytes that are no text', new Uint8Array([0x3c, 0xff, 0xff]), 'ENCODING', {}],
    ['nothing', '', 'MALFORMED', {}]
  ])('%s', (_, source, refused, facts) => expect(readGbxml(source)).toMatchObject({ refused, facts }))
})
