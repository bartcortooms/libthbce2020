// The walls, rooms, doors and windows of a Sweet Home 3D plan, in our metres. What the file can hold is in its DTD
// (https://www.sweethome3d.com/SweetHome3D.dtd). The rest is in the published code of its author: lengths are in centimetres and
// angles in radians, y runs down the sheet, the north turns clockwise from the top (Compass, PlanComponent), a wall is its
// centre line, and a door or window fills a part of its box (Wall3D). The format has no roof and no insulation.
import { parseXml, type XmlNode } from '../../dist/rsee-xml.js'
import { L } from './i18n.ts'
import { refuse } from './plan-house.ts'
import type { XY } from './plan-house.ts'
import type { LevelFacts, ShapeFacts } from './plan-import-gbxml.ts'

export interface HomeLevel {
  id: string | undefined
  name: string
  elevation: number
  height: number
  walls: HomeWall[]
  rooms: HomeRoom[]
  openings: HomeOpening[]
  // Only from a gbXML file:
  /** The height of its rooms. The walls there go from floor to floor. */
  ceiling?: number
  /** Rooms of it lie under a sloping roof. */
  sloped?: boolean
  said?: LevelFacts
}
export interface HomeWall {
  /** The centre line: two points, and more along a curve. */
  line: XY[]
  thick: number
  height: number
  /** Its top slopes: a gable, or a wall under a slope. */
  slanted: boolean
  /** The file does not say how thick it is. */
  guessed?: true
}
export interface HomeRoom {
  name: string
  points: XY[]
  /** The upper part of a room from below, without a floor here. */
  open?: boolean
}
export interface HomeOpening {
  /** The middle of the hole in the wall. */
  at: XY
  /** Along the wall, anticlockwise in degrees. */
  angle: number
  w: number
  h: number
  sill: number
  /** Its name, and the name of its model in the catalogue of the program. */
  words: string
  /** Glass goes on beside it: at a corner it gets narrower, and does not move. */
  held?: boolean
}
export interface Home3D {
  levels: HomeLevel[]
  /** Clockwise from the top of the sheet, in degrees. A new plan has 0, so that 0 does not say that somebody set it. */
  north: number
  /** Elements that hold no usable numbers. */
  broken: number
  /** Hidden levels and hidden doors and windows. */
  hidden: number
  /** What else was said of it, when it comes from a gbXML file and not from Sweet Home 3D. */
  shape?: ShapeFacts
}

const most = { walls: 1500, openings: 1500, points: 20_000 },
  /** A plan further from the middle of the sheet, in metres, is none. */
  far = 2000
/** A length in metres, or NaN. */
function metresOf({ attributes }: XmlNode, name: string, otherwise = NaN) {
  const value = attributes[name] === undefined ? otherwise * 100 : Number(attributes[name].trim() || NaN)
  return Math.abs(value) <= far * 100 ? value / 100 : NaN
}
function numberOf({ attributes }: XmlNode, name: string, otherwise = NaN) {
  const value = attributes[name] === undefined ? otherwise : Number(attributes[name].trim() || NaN)
  return Number.isFinite(value) ? value : NaN
}
const sound = (...values: number[]) => values.every(Number.isFinite)
/** Words of the file, short enough to stand in a sentence. */
const wordsOf = (text: string | undefined) => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)

/** A curved wall as points on its circle, in the coordinates of the file. `extent` is the angle that it covers. */
function curve(a: XY, b: XY, extent: number): XY[] {
  const chord = Math.hypot(b[0] - a[0], b[1] - a[1]),
    // How far the centre lies beside the middle of the chord.
    aside = -Math.tan((Math.abs(extent) > Math.PI ? -(Math.PI + extent) : Math.PI - extent) / 2) * (chord / 2),
    way = Math.atan2(a[0] - b[0], b[1] - a[1]),
    [x, y] = [(a[0] + b[0]) / 2 + aside * Math.cos(way), (a[1] + b[1]) / 2 + aside * Math.sin(way)],
    turned = (angle: number): XY => [
      x + (a[0] - x) * Math.cos(angle) - (a[1] - y) * Math.sin(angle),
      y + (a[0] - x) * Math.sin(angle) + (a[1] - y) * Math.cos(angle)
    ],
    miss = (angle: number) => Math.hypot(turned(angle)[0] - b[0], turned(angle)[1] - b[1]),
    whole = miss(extent) < miss(-extent) ? extent : -extent,
    count = Math.min(48, Math.max(2, Math.ceil(Math.abs(extent) / 0.15)))
  return [a, ...Array.from({ length: count - 1 }, (_, i) => turned((whole * (i + 1)) / count)), b]
}
const flip = ([x, y]: XY): XY => [x, -y]

function wallOf(node: XmlNode, usual: number): HomeWall | undefined {
  const [x0, y0, x1, y1, thick] = ['xStart', 'yStart', 'xEnd', 'yEnd', 'thickness'].map(name => metresOf(node, name)),
    height = metresOf(node, 'height', usual),
    end = metresOf(node, 'heightAtEnd', height),
    extent = numberOf(node, 'arcExtent', 0)
  if (!sound(x0, y0, x1, y1, thick, height, end, extent) || thick <= 0 || thick > 2 || Math.abs(extent) >= 2 * Math.PI)
    return
  const [a, b]: XY[] = [
    [x0, y0],
    [x1, y1]
  ]
  if (Math.hypot(x1 - x0, y1 - y0) < 0.01) return
  return {
    line: (Math.abs(extent) > 0.01 ? curve(a, b, extent) : [a, b]).map(flip),
    ...{ thick, height: Math.max(height, end), slanted: Math.abs(end - height) > 0.05 }
  }
}
function openingOf(node: XmlNode): HomeOpening | undefined {
  const [x, y, width, height] = ['x', 'y', 'width', 'height'].map(name => metresOf(node, name)),
    [w, left, h, top] = [
      numberOf(node, 'wallWidth', 1),
      numberOf(node, 'wallLeft', 0),
      numberOf(node, 'wallHeight', 1),
      numberOf(node, 'wallTop', 0)
    ],
    elevation = metresOf(node, 'elevation', 0),
    angle = numberOf(node, 'angle', 0),
    aside = (node.attributes.modelMirrored === 'true' ? 1 - left - w / 2 : left + w / 2) - 0.5
  if (!sound(x, y, width, height, w, left, h, top, elevation, angle) || !(width * w > 0 && height * h > 0)) return
  return {
    at: flip([x + aside * width * Math.cos(angle), y + aside * width * Math.sin(angle)]),
    angle: (-angle * 180) / Math.PI,
    ...{ w: width * w, h: height * h, sill: elevation + (1 - h - top) * height },
    words: wordsOf(node.attributes.name) + ' ' + wordsOf(node.attributes.catalogId)
  }
}
function roomOf(node: XmlNode): HomeRoom | undefined {
  const points = node.children
    .filter(({ name }) => name === 'point')
    .map(point => flip([metresOf(point, 'x'), metresOf(point, 'y')]))
  return points.length > 2 && points.every(point => sound(...point))
    ? { name: wordsOf(node.attributes.name), points }
    : undefined
}

const isHidden = ({ attributes }: XmlNode) => attributes.visible === 'false'
/** Doors and windows, also those in a group of furniture, with the level of their group. */
function* joinery(nodes: readonly XmlNode[], level?: string): Generator<{ node: XmlNode; level: string | undefined }> {
  // A stack and no recursion: a file can put groups in groups without end.
  const left = nodes.toReversed().map(node => ({ node, level, hidden: false }))
  while (left.length) {
    const { node, level: above, hidden } = left.pop()!,
      here = node.attributes.level ?? above,
      gone = hidden || isHidden(node)
    if (node.name === 'furnitureGroup')
      left.push(...node.children.toReversed().map(child => ({ node: child, level: here, hidden: gone })))
    else if (
      node.name === 'doorOrWindow' ||
      (node.name === 'pieceOfFurniture' && node.attributes.doorOrWindow === 'true')
    )
      yield { node: gone ? { ...node, attributes: { ...node.attributes, visible: 'false' } } : node, level: here }
  }
}

/** The house of a `Home.xml`. */
export function readHome(xml: string): Home3D {
  const unreadable = () => refuse(L('Le plan de ce fichier ne se lit pas.', 'The plan in this file cannot be read.'))
  // The program writes no document type. The parser resolves no entity but the five of XML, and one that declares others is refused.
  if (/<!(?:DOCTYPE|ENTITY)/i.test(xml)) return unreadable()
  let home: XmlNode | undefined
  try {
    home = parseXml(xml).children.find(({ name }) => name === 'home')
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
  }
  if (!home) return unreadable()
  const named = (name: string) => home.children.filter(node => node.name === name),
    [walls, pieces] = [named('wall'), [...joinery(home.children)]],
    corners = named('room').reduce((sum, room) => sum + room.children.length, 0)
  if (walls.length > most.walls || pieces.length > most.openings || corners > most.points)
    refuse(
      L(
        'Ce plan a trop de murs ou d’ouvertures pour une maison.',
        'This plan has too many walls or openings for a house.'
      )
    )
  const usual = metresOf(home, 'wallHeight', 2.5),
    out: Home3D = { levels: [], north: 0, broken: 0, hidden: 0 },
    places = new Map<string | undefined, HomeLevel | undefined>(),
    level = (id: string | undefined, name: string, elevation: number, height: number) => {
      const made: HomeLevel = { id, name, elevation, height, walls: [], rooms: [], openings: [] }
      out.levels.push(made)
      places.set(id, made)
    }
  for (const node of named('level')) {
    const [elevation, height] = [metresOf(node, 'elevation'), metresOf(node, 'height')]
    if (node.attributes.viewable === 'false') {
      out.hidden++
      places.set(node.attributes.id, undefined)
    } else if (sound(elevation, height)) level(node.attributes.id, wordsOf(node.attributes.name), elevation, height)
    else out.broken++
  }
  if (!out.levels.length) level(undefined, '', 0, usual)
  out.levels.sort((a, b) => a.elevation - b.elevation)
  /** Puts what was read on its level. What names no level is on the lowest. */
  const put = <T>(id: string | undefined, item: T | undefined, onto: (place: HomeLevel) => T[]) => {
    if (id !== undefined && places.has(id) && !places.get(id)) return
    const place = places.get(id) ?? (id === undefined ? out.levels[0] : undefined)
    if (item && place) onto(place).push(item)
    else out.broken++
  }
  for (const node of walls) put(node.attributes.level, wallOf(node, usual), place => place.walls)
  for (const node of named('room')) put(node.attributes.level, roomOf(node), place => place.rooms)
  for (const { node, level: id } of pieces)
    if (isHidden(node)) out.hidden++
    else put(id, openingOf(node), place => place.openings)
  const [compass] = named('compass'),
    turn = compass ? (numberOf(compass, 'northDirection', 0) * 180) / Math.PI : 0
  out.north = Number.isFinite(turn) ? ((turn % 360) + 360) % 360 : 0
  return out
}
