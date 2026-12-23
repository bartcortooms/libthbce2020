// A house that is known by its surfaces alone, unfolded like a cardboard model: the roof, a wall on each side of it, and
// the floor beside it. Areas are to scale. The file of a study gives no plan, so nothing here shows a room or a shape.
import { s } from './dom.ts'
import { L } from './i18n.ts'
import type { BioclimaticDeclaration } from '../../dist/index.js'
import type { Declared } from './types.ts'

type Envelope = BioclimaticDeclaration['building']['envelope']
type Bearing = Envelope['windows'][number]['orientation']
/** Some surfaces read as one: their area, their mean U-value, and the names of the elements they are made of. */
export interface Surface {
  area: number
  u: number
  names: string[]
}
/** One side of the house. `bearing` is in degrees clockwise from north. */
export interface Side {
  bearing: number
  wall: Surface
  glass: Surface
}
export interface Unfolded {
  /** The side nearest to north first, then clockwise. A side without a wall of its own has no area. */
  sides: Side[]
  roof: Surface
  /** The windows that lie in the roof. */
  skylight: Surface
  floor: Surface
}

const letters: Record<string, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 }
/** The method counts from the south, clockwise. */
const bearingOf = (value: Bearing | undefined) =>
  typeof value === 'number' ? (value + 180) % 360 : (letters[value as string] ?? 0)

interface Piece {
  id?: string | undefined
  area: number
  uValue: number
  orientation?: Bearing
  inclination?: number | undefined
}
function gather(pieces: Piece[]): Surface {
  const area = pieces.reduce((acc, piece) => acc + piece.area, 0)
  return {
    area,
    u: area ? pieces.reduce((acc, piece) => acc + piece.area * piece.uValue, 0) / area : 0,
    names: pieces.map(({ id }) => id ?? '')
  }
}
/** The four directions of a house: those that most of its walls face. */
function turnOf(pieces: Piece[]) {
  let x = 0,
    y = 0
  for (const { area, orientation } of pieces) {
    const angle = (bearingOf(orientation) * 4 * Math.PI) / 180
    x += area * Math.cos(angle)
    y += area * Math.sin(angle)
  }
  return Math.hypot(x, y) < 1e-6 ? 0 : (Math.atan2(y, x) * 180) / Math.PI / 4
}
/** The surfaces of an expanded envelope. Undefined for a house that is declared in another way. */
export function unfold(house: Declared): Unfolded | undefined {
  const envelope = (house as Partial<BioclimaticDeclaration>).building?.envelope as
    Partial<Record<'walls' | 'windows' | 'roofs' | 'floors', Piece[]>> | undefined
  if (!envelope?.walls) return
  // A window to an unheated space is carried as a wall: here it is a window again.
  const toGarage = (piece: Piece) => /-bay-\d+$/.test(piece.id ?? ''),
    walls = envelope.walls.filter(piece => !toGarage(piece)),
    panes = [...(envelope.windows ?? []), ...envelope.walls.filter(toGarage)],
    flat = (piece: Piece) => (piece.inclination ?? 90) < 60,
    turn = turnOf(walls),
    sideOf = ({ orientation }: Piece) => (Math.round((bearingOf(orientation) - turn) / 90) + 4) % 4
  return {
    sides: [0, 1, 2, 3].map(k => ({
      bearing: (turn + 90 * k + 360) % 360,
      wall: gather(walls.filter(piece => sideOf(piece) === k)),
      glass: gather(panes.filter(piece => !flat(piece) && sideOf(piece) === k))
    })),
    roof: gather(envelope.roofs ?? []),
    skylight: gather(panes.filter(flat)),
    floor: gather(envelope.floors ?? [])
  }
}

/** The nearest of the eight directions, in words or as one or two letters. */
export const directionOf = (bearing: number, short = false) =>
  (short
    ? [L('N', 'N'), L('NE', 'NE'), L('E', 'E'), L('SE', 'SE'), L('S', 'S'), L('SO', 'SW'), L('O', 'W'), L('NO', 'NW')]
    : [
        L('nord', 'north'),
        L('nord-est', 'north-east'),
        L('est', 'east'),
        L('sud-est', 'south-east'),
        L('sud', 'south'),
        L('sud-ouest', 'south-west'),
        L('ouest', 'west'),
        L('nord-ouest', 'north-west')
      ])[Math.round(bearing / 45) % 8]

type Box = [x: number, y: number, width: number, height: number]
interface Face {
  id: string
  box: Box
  glass?: boolean
  label?: { x: number; y: number; words: string }
}
/** Every surface as a rectangle in metres, and the size of the whole. */
function layout({ sides, roof, skylight, floor }: Unfolded) {
  const top = roof.area + skylight.area,
    edge = Math.sqrt(top || floor.area || 100),
    deep = sides.map(({ wall, glass }) => (wall.area + glass.area) / edge),
    [north, east, south, west] = deep,
    faces: Face[] = [],
    x = west,
    y = north
  /** A window of the right area in the middle of its wall, in the proportions of the wall. */
  const pane = ([left, up, w, h]: Box, whole: number, glass: number): Box => {
    const k = Math.sqrt(glass / whole)
    return [left + (w * (1 - k)) / 2, up + (h * (1 - k)) / 2, w * k, h * k]
  }
  const put = (id: string, box: Box, whole: number, glass: number, paneId: string) => {
    if (!(whole > 0)) return
    faces.push({ id, box })
    if (glass > 0) faces.push({ id: paneId, box: pane(box, whole, glass), glass: true })
  }
  if (top) put('roof', [x, y, edge, edge], top, skylight.area, 'window:roof')
  const boxes: Box[] = [
    [x, y - north, edge, north],
    [x + edge, y, east, edge],
    [x, y + edge, edge, south],
    [x - west, y, west, edge]
  ]
  sides.forEach(({ wall, glass }, k) => put('wall:' + k, boxes[k], wall.area + glass.area, glass.area, 'window:' + k))
  const across = west + edge + east,
    ground = Math.sqrt(floor.area)
  if (ground) put('floor', [across, y + (edge - ground) / 2, ground, ground], floor.area, 0, '')
  return { faces, boxes, edge, x, y, width: across + ground, height: north + edge + south, ground }
}

interface Look {
  /** Its room on the screen, in pixels. */
  size: [width: number, height: number]
  paint: (id: string) => { colour: string }
  onHover?: (id: string | undefined, event: PointerEvent) => void
  label: string
}
/** Draws the surfaces in the place of a house: what is pointed at and how it is coloured is that of the house. */
export function drawUnfolded(net: Unfolded, { size: [W, H], paint, onHover, label }: Look) {
  const { faces, boxes, edge, x, y, width, height, ground } = layout(net),
    // The letters of the directions stand outside the walls.
    margin = 15,
    // The floor stands apart, with room for the letter of the side next to it.
    gap = ground ? 24 : 0,
    k = Math.min((W - 2 * margin - gap) / width, (H - 2 * margin) / height),
    left = (W - k * width - gap) / 2,
    up = (H - k * height) / 2,
    X = (value: number) => left + k * value,
    Y = (value: number) => up + k * value
  const word = (at: number, down: number, words: string, room = Infinity) =>
    words.length * 6.6 > room ? null : s('text', { x: at, y: down + 4, 'text-anchor': 'middle' }, words)
  const marks = net.sides.map(({ bearing, wall, glass }, side) => {
    if (!(wall.area + glass.area > 0)) return null
    const [a, b, w, h] = boxes[side],
      out = 8,
      middle = [X(a + w / 2), Y(b + h / 2)]
    const [mx, my] = [
      [middle[0], Y(b) - out],
      [X(a + w) + out + 2, middle[1]],
      [middle[0], Y(b + h) + out],
      [X(a) - out - 2, middle[1]]
    ][side]
    return word(mx, my, directionOf(bearing, true))
  })
  const nodes = faces.map(({ id, box: [a, b, w, h], glass }) => {
    const node = s('rect', {
      class: glass ? 'face pane' : 'face',
      'data-id': id,
      x: X(a) + (id === 'floor' ? gap : 0),
      y: Y(b),
      width: k * w,
      height: k * h
    })
    for (const type of ['pointerenter', 'pointermove'])
      node.addEventListener(type, event => onHover?.(id, event as PointerEvent))
    node.addEventListener('pointerleave', event => onHover?.(undefined, event as PointerEvent))
    return node
  })
  const repaint = () => {
    for (const node of nodes) node.style.setProperty('--element-colour', paint(node.dataset.id!).colour)
  }
  // A window in the roof takes the middle.
  const roofWord = word(X(x + edge / 2), Y(y + edge * (net.skylight.area ? 0.2 : 0.5)), L('toit', 'roof'), k * edge),
    floorWord = ground ? word(X(width - ground / 2) + gap, Y(y + edge / 2), L('sol', 'floor'), k * ground) : null
  const svg = s(
    'svg.unfolded',
    { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label },
    ...nodes,
    ...marks,
    roofWord,
    floorWord
  )
  repaint()
  return {
    svg,
    repaint,
    /** It lies flat: there is nothing to turn. */
    face: () => {}
  }
}
