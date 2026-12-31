// Writes a described house as gbXML, for a program that calculates energy or draws. Coordinates are in metres and turned to the true north, so
// that no program has to know which way an angle of the model counts. Elements and types are those of the schema that file.ts names.
import type { HouseShape, ShapedHouse, ShapeWindowType } from '../any-shape.js'
import { inclinedBayU } from '../method/core/building/inclined-bay-u.js'
import { frameM, modelOf, type HouseFace, type HouseModel, type SpaceId } from './house.js'
import { turned } from './solids.js'
import type { GbxmlExport, GbxmlExportCode, GbxmlExportNote, GbxmlExportOptions, XYZ } from './types.js'

const near = 1e-6, radians = Math.PI / 180
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
/** At most a thousandth of a millimetre, without the zeros that say nothing. */
const n = (value: number) => String(Number(value.toFixed(6)) + 0)
const escaped = (text: string) => text.replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]!)
const element = (name: string, attributes: Record<string, string | undefined>, ...inside: string[]) => {
  const said = Object.entries(attributes).flatMap(([key, value]) => value === undefined ? [] : [` ${key}="${escaped(value)}"`]).join('')
  return inside.length ? `<${name}${said}>${inside.join('')}</${name}>` : `<${name}${said}/>`
}
const text = (name: string, value: string | number, attributes: Record<string, string> = {}) => element(name, attributes, typeof value === 'number' ? n(value) : escaped(value))
const pointOf = (values: readonly number[]) => element('CartesianPoint', {}, ...values.map(value => text('Coordinate', value)))
const loop = (points: readonly XYZ[]) => element('PolyLoop', {}, ...points.map(pointOf))
const planar = (points: readonly XYZ[]) => element('PlanarGeometry', {}, loop(points))

const areaOf = (points: readonly XYZ[]) => Math.hypot(...turned(points)) / 2
const isFlat = ({ normal }: { normal: XYZ }) => Math.abs(normal[2]) > 1 - near
const isUpright = ({ normal }: { normal: XYZ }) => Math.abs(normal[2]) < near

// ---- Constructions
/** The resistances of the air on both faces together, in m²·K/W (Annexe IV §1.3.2, Table 1; beside an unheated space note 2). */
const films = { wall: 0.17, innerWall: 0.26, roof: 0.14, ceiling: 0.2, floor: 0.34 }
interface Construction { key: string, u?: number | undefined, resistance?: number | undefined, thickM?: number | undefined }
const between = (key: string, u: number | undefined, air: number, thickM?: number): Construction =>
  ({ key, u, resistance: u !== undefined && 1 / u > air ? 1 / u - air : undefined, thickM })
type House = Pick<ShapedHouse, 'shape' | 'envelope' | 'site'>

function wallOf({ shape, envelope }: House, { spaces, skin }: HouseFace): Construction {
  if (spaces[1]?.startsWith('attic')) return between('attic-wall', envelope.atticWall?.uValue, films.innerWall)
  return between('wall:' + skin.wall, (skin.wall ? envelope.wallTypes?.[skin.wall] : envelope.wall)?.uValue, films.wall, shape.wallThicknessM)
}
function floorOf({ shape, envelope }: House, { spaces: [space, below], skin }: HouseFace): Construction | undefined {
  if (space === 'sunspace') return between('sunspace-floor', envelope.sunspace?.floor.uValue, films.floor)
  if (space === 'garage') return undefined
  if (below === 'garage') return between('garage-ceiling', envelope.garageCeiling?.uValue, films.floor)
  if (below) return { key: 'floor-between', thickM: shape.intermediateFloorM }
  if (skin.beyond !== 'ground') return undefined
  if (envelope.crawlSpace) return between('floor', (envelope.crawlSpace as { floor?: { uValue?: number } }).floor?.uValue, films.floor)
  return { key: 'slab', resistance: envelope.slab?.effectiveFloorResistance }
}
function coverOf({ shape, envelope }: House, { spaces: [space, above] }: HouseFace): Construction {
  if (above) return between('ceiling', envelope.ceiling?.uValue, films.ceiling)
  if (space === 'upper' || shape.levels.length === 1) return between('roof', envelope.roof?.uValue, films.roof)
  return envelope.lowerRoof ? between('lower-roof', envelope.lowerRoof.uValue, films.roof) : between('lower-ceiling', envelope.lowerCeiling?.uValue, films.ceiling)
}
/** The schema asks for a construction on every surface. This one has a name and says nothing else. */
const UNKNOWN: Construction = { key: 'not-declared' }
function constructionOf(house: House, face: HouseFace): Construction {
  const [space] = face.spaces, { sunspace } = house.envelope
  if (face.normal[2] < -near) return floorOf(house, face) ?? UNKNOWN
  if (space === 'sunspace') return isUpright(face) ? between('sunspace-walls', sunspace?.walls.uValue, films.wall) : between('sunspace-roof', sunspace?.roof.uValue, films.roof)
  // The walls of a garage and the slopes over an attic have no U in the declaration.
  if (space !== 'ground' && space !== 'upper') return UNKNOWN
  return isUpright(face) ? wallOf(house, face) : coverOf(house, face)
}

/** Numbers what is used, and writes it once. */
class Library<T> {
  private readonly known = new Map<string, { id: string, item: T }>()
  constructor(private readonly prefix: string) {}
  id(key: string, item: T): string {
    if (!this.known.has(key)) this.known.set(key, { id: this.prefix + '-' + (this.known.size + 1), item })
    return this.known.get(key)!.id
  }
  write(each: (id: string, item: T) => string): string { return [...this.known.values()].map(({ id, item }) => each(id, item)).join('\n') }
}
function writeConstruction(id: string, { key, u, resistance, thickM }: Construction): string {
  const name = text('Name', key.split(':')[0]! + ' ' + id), layered = resistance !== undefined || thickM !== undefined
  const material = [...resistance === undefined ? [] : [text('R-value', resistance, { unit: 'SquareMeterKPerW' })], ...thickM === undefined ? [] : [text('Thickness', thickM, { unit: 'Meters' })]]
  return element('Construction', { id }, ...u === undefined ? [] : [text('U-value', u, { unit: 'WPerSquareMeterK' })], ...layered ? [element('LayerId', { layerIdRef: id + '-layer' })] : [], name) +
    (layered ? element('Layer', { id: id + '-layer' }, element('MaterialId', { materialIdRef: id + '-material' })) + element('Material', { id: id + '-material' }, name, ...material) : '')
}

// ---- Windows
interface Glass { u: number, solar: number | undefined, light: number | undefined, opens: boolean }
const lightOf = ({ bareLight, underOverhang, besideCorner }: ShapeWindowType) => {
  const said = bareLight as { tliSp?: number, tlw?: number } | undefined
  return underOverhang?.tlw ?? besideCorner?.tlw ?? said?.tlw ?? said?.tliSp
}
function glassOf({ envelope, shape: { roof } }: House, { typeId, inSlope }: HouseFace['holes'][number]): Glass {
  if (typeof typeId !== 'string') {
    const { uValue, solarFactor, lightFactor, openShare } = envelope.sunspace![typeId.sunspace]
    return { u: uValue, solar: solarFactor, light: lightFactor, opens: openShare > 0 }
  }
  const type = envelope.windowTypes[typeId]!, winter = type.assembledSolarFactors?.c
  const u = inSlope && type.inSlope && roof.kind !== 'FLAT' ? inclinedBayU(type.uValue, type.inSlope.uHorizontal, roof.pitchDegrees) : type.uValue
  return { u, solar: winter && winter.sw1 + winter.sw2 + winter.sw3, light: lightOf(type), opens: (type.aouvMaxFraction ?? 0) > 0 }
}
const writeGlass = (id: string, { u, solar, light }: Glass) => element('WindowType', { id }, text('Name', id), text('U-value', u, { unit: 'WPerSquareMeterK' }),
  ...solar === undefined ? [] : [text('SolarHeatGainCoeff', solar, { unit: 'Fraction' })], ...light === undefined ? [] : [text('Transmittance', light, { type: 'Visible', surfaceType: 'Both', unit: 'Fraction' })])

// ---- Surfaces
const typeOf = ({ spaces, skin, normal, points }: HouseFace, buried: boolean, crawl: boolean) => {
  if (Math.abs(normal[2]) < near) return spaces[1] || skin.beyond === 'neighbour' ? 'InteriorWall' : skin.beyond === 'ground' ? 'UndergroundWall' : 'ExteriorWall'
  if (normal[2] > 0) return spaces[1] ? 'Ceiling' : 'Roof'
  if (spaces[1]) return 'InteriorFloor'
  const heated = spaces[0] === 'ground' || spaces[0] === 'upper'
  if (points[0]![2] > near || (heated && crawl)) return 'RaisedFloor'
  return heated && buried ? 'UndergroundSlab' : 'SlabOnGrade'
}
/** The directions to the right and up along a surface, seen from outside. For a flat one x, and y as it is seen from there. */
function axesOf(face: HouseFace): { right: XYZ, up: XYZ } {
  const [x, y, z] = face.normal, long = Math.hypot(x, y)
  return isFlat(face) ? { right: [1, 0, 0], up: [0, z > 0 ? 1 : -1, 0] } : { right: [-y / long, x / long, 0], up: [(-z * x) / long, (-z * y) / long, long] }
}
const measure = (points: readonly XYZ[], way: XYZ) => { const all = points.map(p => sum(p.map((value, i) => value * way[i]!))); return { low: Math.min(...all), high: Math.max(...all) } }
/** The size of a surface as a rectangle: as wide as it is, and as high as its area gives. An opening is placed from the corner of its surface. */
function rectangular(face: HouseFace, points: readonly XYZ[], relative: boolean): string {
  const { right, up } = axesOf(face), [across, along] = [measure(points, right), measure(points, up)], [x, y, z] = face.normal, width = across.high - across.low
  const [left, bottom] = [measure(face.points, right).low, measure(face.points, up).low], off = sum(face.points[0]!.map((value, i) => value * face.normal[i]!))
  const corner = relative ? [across.low - left, along.low - bottom, 0] : [0, 1, 2].map(i => across.low * right[i]! + along.low * up[i]! + off * face.normal[i]!)
  const azimuth = isFlat(face) ? 0 : (Math.atan2(x, y) / radians + 360) % 360
  return element('RectangularGeometry', {}, text('Azimuth', azimuth), pointOf(corner), text('Tilt', Math.acos(Math.max(-1, Math.min(1, z))) / radians), text('Height', areaOf(points) / width), text('Width', width))
}

class Surfaces {
  readonly constructions = new Library<Construction>('construction')
  readonly glass = new Library<Glass>('window')
  constructor(private readonly house: House) {}
  private opening(face: HouseFace, hole: HouseFace['holes'][number], id: string): string {
    const glass = glassOf(this.house, hole), kind = (glass.opens ? 'Operable' : 'Fixed') + (isUpright(face) ? 'Window' : 'Skylight')
    return element('Opening', { id, openingType: kind, windowTypeIdRef: this.glass.id(JSON.stringify([hole.typeId, hole.inSlope]), glass) }, rectangular(face, hole.points, true), planar(hole.points))
  }
  write(face: HouseFace, id: string): string {
    const construction = constructionOf(this.house, face), { shape, envelope } = this.house, type = typeOf(face, shape.earth !== undefined, envelope.crawlSpace !== undefined)
    const outside = type === 'ExteriorWall' || type === 'Roof'
    return element('Surface', { id, surfaceType: type, constructionIdRef: this.constructions.id(construction.key, construction), exposedToSun: String(outside) },
      ...face.spaces.map(space => element('AdjacentSpaceId', { spaceIdRef: space })), rectangular(face, face.points, false), planar(face.points),
      ...face.holes.map((hole, i) => this.opening(face, hole, id + '-opening-' + (i + 1))))
  }
}

// ---- Spaces
/** The faces of a space with their outside on the right side for it. */
const around = (faces: readonly HouseFace[], space: SpaceId) => faces.flatMap((face, i) =>
  face.spaces[0] === space ? [{ id: surfaceId(i), points: face.points }] : face.spaces[1] === space ? [{ id: surfaceId(i), points: [...face.points].reverse() }] : [])
const surfaceId = (i: number) => 'surface-' + (i + 1)
/** What a closed surface holds, by its faces. */
const volumeOf = (shell: readonly { points: XYZ[] }[]) => sum(shell.map(({ points }) => { const [x, y, z] = turned(points), [a, b, c] = points[0]!; return (a * x + b * y + c * z) / 6 }))
const english = { ground: 'Ground floor', upper: 'Upper floor', attic: 'Attic', garage: 'Garage', sunspace: 'Sunspace' }
const kindOf = (space: SpaceId) => space === 'attic-2' ? 'attic' : space
const storeyOf = (space: SpaceId) => 'storey-' + (kindOf(space) === 'attic' ? 'attic' : space === 'upper' ? 'upper' : 'ground')

function writeBuilding({ spaces, faces }: HouseModel, names: Record<keyof typeof english, string>): string {
  const storeys = [...new Map(spaces.map(space => [storeyOf(space.id), space])).entries()].map(([id, { low }]) =>
    element('BuildingStorey', { id }, text('Name', names[id.slice(7) as keyof typeof english]), text('Level', low)))
  const measured = spaces.map(space => {
    const shell = around(faces, space.id), areaM2 = sum(shell.map(({ points }) => { const [x, y, z] = turned(points); return z < 0 && Math.hypot(x, y) < near ? -z / 2 : 0 }))
    return { ...space, shell, areaM2 }
  })
  return element('Building', { id: 'building', buildingType: 'SingleFamily' }, text('Area', sum(measured.map(({ heated, areaM2 }) => heated ? areaM2 : 0))), ...storeys,
    ...measured.map(({ id, heated, outline, low, shell, areaM2 }) => element('Space', { id, buildingStoreyIdRef: storeyOf(id), conditionType: heated ? 'Heated' : 'Unconditioned' },
      text('Name', names[kindOf(id)] + (id === 'attic-2' ? ' 2' : '')), text('Area', areaM2), text('Volume', volumeOf(shell)),
      planar(outline.map(([x, y]) => [x, y, low])), element('ShellGeometry', { id: id + '-shell' }, element('ClosedShell', {}, ...shell.map(({ points }) => loop(points)))),
      ...shell.map(({ id: surface, points }) => element('SpaceBoundary', { isSecondLevelBoundary: 'false', surfaceIdRef: surface }, planar(points))))))
}

// ---- What the file does not say, or says otherwise
function notesOf({ shape, envelope }: House, { faces }: HouseModel): GbxmlExportNote[] {
  const { levels, roof, lowerRoof, garage, sunspace, sides, pergolas } = shape, openings = levels.flatMap(level => level.openings), parties = [...sides, ...levels.flatMap(level => level.sides ?? [])]
  const types = Object.values(envelope.windowTypes)
  const notes: [GbxmlExportNote['kind'], GbxmlExportCode, boolean, number?][] = [
    ['other-form', 'INNER_FACES', true, shape.wallThicknessM],
    ['other-form', 'FLOOR_THICKNESS', levels.length > 1, shape.intermediateFloorM],
    ['other-form', 'GROUND_FLOOR', !envelope.crawlSpace],
    ['other-form', 'CRAWL_SPACE', envelope.crawlSpace !== undefined],
    ['other-form', 'PARTY_WALL', faces.some(({ skin }) => skin.beyond === 'neighbour')],
    ['other-form', 'GARAGE_BOX', garage !== undefined],
    ['other-form', 'LOWER_ATTIC_FLAT', lowerRoof?.kind === 'UNHEATED_ATTIC'],
    ['other-form', 'ATTIC_FROM_PITCH', roof.kind === 'UNHEATED_ATTIC' && roof.outerM2 !== undefined],
    ['other-form', 'SOLAR_FACTOR', faces.some(({ holes }) => holes.length > 0)],
    ['other-form', 'SUNSPACE_FRAME', sunspace !== undefined, frameM],
    ['left-out', 'THERMAL_BRIDGES', true], ['left-out', 'EQUIPMENT', true], ['left-out', 'AIR', true], ['left-out', 'INERTIA', true],
    ['left-out', 'ROOMS', true],
    ['left-out', 'SHUTTERS', types.some(type => type.hasSecondPM || type.uValueWithPM !== undefined) || Boolean(envelope.sunspace?.blinds)],
    ['left-out', 'SHADES', Boolean(pergolas?.length) || parties.some(({ obstacle, neighbour }) => obstacle || neighbour) || openings.some(({ overhang, fins, fixedSlats }) => overhang || fins || fixedSlats)],
    ['left-out', 'COLOURS', true], ['left-out', 'REGULATION', true]
  ]
  return notes.flatMap(([kind, code, holds, metres]) => holds ? [{ kind, code, ...metres === undefined ? {} : { metres } }] : [])
}

/** Turns the model to the true north. */
function turnedTo(model: HouseModel, { rotationClockwiseDegrees }: HouseShape): HouseModel {
  const cos = Math.cos(rotationClockwiseDegrees * radians), sin = Math.sin(rotationClockwiseDegrees * radians)
  const turn = ([x, y, z]: XYZ): XYZ => [x * cos + y * sin, y * cos - x * sin, z]
  return {
    spaces: model.spaces.map(space => ({ ...space, outline: space.outline.map(([x, y]) => { const [u, v] = turn([x, y, 0]); return [u, v] }) })),
    faces: model.faces.map(face => ({ ...face, points: face.points.map(turn), normal: turn(face.normal), holes: face.holes.map(hole => ({ ...hole, points: hole.points.map(turn) })) }))
  }
}

/**
 * A described house as a gbXML file, with the list of what the file says in another form or not at all. It expects a house that
 * `measureShape` accepts, and checks nothing itself. The file holds no names, no address and no postal code.
 */
export function writeGbxml(house: House, { names = {} }: GbxmlExportOptions = {}): GbxmlExport {
  const { shape, site } = house, model = turnedTo(modelOf(shape), shape), surfaces = new Surfaces(house), said = { ...english, ...names }
  const written = model.faces.map((face, i) => surfaces.write(face, surfaceId(i))), { latitude, longitude, altitude } = site
  // The schema asks for a postal code. It stays empty, because the declaration has none.
  const location = element('Location', {}, text('ZipcodeOrPostalCode', ''), text('Longitude', longitude), text('Latitude', latitude), text('Elevation', altitude), text('CADModelAzimuth', 0))
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` + element('gbXML', {
    xmlns: 'http://www.gbxml.org/schema', version: '7.03', useSIUnitsForResults: 'true', temperatureUnit: 'C', lengthUnit: 'Meters', areaUnit: 'SquareMeters', volumeUnit: 'CubicMeters',
    SurfaceReferenceLocation: 'InteriorSurface'
  }, '\n', element('Campus', { id: 'campus' }, location, '\n', writeBuilding(model, said), '\n', written.join('\n'), '\n'), '\n',
  surfaces.constructions.write(writeConstruction), '\n', surfaces.glass.write(writeGlass), '\n') + '\n'
  return { xml, notes: notesOf(house, model) }
}
