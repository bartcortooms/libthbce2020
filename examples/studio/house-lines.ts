// The house in lines, for its portrait and for a browser that cannot draw the model. It shows the pieces of the model
// itself, seen from an azimuth and drawn from the farthest to the nearest: whatever a house is made of is described once,
// in model-parts.ts. Light is carried by hatching and shadows, never by the fills, so every surface keeps the colour of
// the key. Measures are in metres.
import { ShapeUtils, Vector2 } from 'three'
import { s } from './dom.ts'
import { offset, PLINTH, PLINTH_DEPTH, polygonArea } from './house-measures.ts'
import { facing, modelOf } from './model-parts.ts'
import type { Massing, Point } from './model.ts'
import type { Piece, Vec } from './model-parts.ts'

const elevation = (30 * Math.PI) / 180,
  sinE = Math.sin(elevation),
  cosE = Math.cos(elevation),
  /** In the view plan, towards the light: from the front left. */
  light = [-0.82, -0.57],
  /** The shadow on the ground for each metre of height, in the view plan. */
  thrown = [0.38, 0.2],
  /** How far an open shutter is up: its first slats are always seen, under the lintel. */
  open = 0.87

/** A piece as it stands in the plan, with the triangles that cover it. */
interface Laid {
  piece: Piece
  way: Vec
  /** Its outline and its holes. */
  rings: Vec[][]
  corners: Vec[]
  triangles: number[][]
  /** The fine lines that lie on it. */
  courses: [Vec, Vec][]
}
/** The same in the picture: to the right, up, and towards the viewer. */
interface Seen {
  laid: Laid
  corners: Vec[]
  way: Vec
  box: [left: number, right: number, low: number, high: number]
  triangles: { corners: Vec[]; box: Seen['box'] }[]
}

/** An open shutter hangs under its lintel, in the plane of its window. */
const hung = ({ points, falls }: Piece): Vec[] =>
  falls
    ? points.map(([x, y, z]) => {
        const rises = (falls.from - z) * open,
          [dx, dy] = falls.aside ?? [0, 0]
        return [x - dx * rises, y - dy * rises, z + rises]
      })
    : points
function lay(piece: Piece): Laid {
  const way = facing(piece.points),
    rings = [hung(piece), ...(piece.holes ?? [])],
    // Seen along the axis that it faces most: its triangles are the same from everywhere.
    axis = [0, 1, 2].reduce((best, i) => (Math.abs(way[i]) > Math.abs(way[best]) ? i : best)),
    [u, v] = [0, 1, 2].filter(i => i !== axis),
    [outline, ...holes] = rings.map(ring => ring.map(p => new Vector2(p[u], p[v])))
  return {
    ...{ piece, way, rings, corners: rings.flat(), courses: [] },
    triangles: ShapeUtils.triangulateShape(outline, holes)
  }
}
const known = new WeakMap<Massing, ReturnType<typeof layOut>>()
function layOut(massing: Massing) {
  const model = modelOf(massing),
    laid = model.pieces.map(lay)
  for (const { id, points } of model.courses) {
    const on = laid.find(
      ({ piece, way }) =>
        piece.id === id &&
        piece.stuff === 'face' &&
        points.every(p => Math.abs(p.reduce((sum, value, i) => sum + (value - piece.points[0][i]) * way[i], 0)) < 0.05)
    )
    on?.courses.push(points)
  }
  return { model, laid }
}
const laidOut = (massing: Massing) => {
  const found = known.get(massing) ?? layOut(massing)
  known.set(massing, found)
  return found
}

/** What two triangles have in common in the picture: its area and its middle. */
function shared(a: Vec[], b: Vec[]) {
  let rest: Point[] = a.map(([x, y]) => [x, y])
  const turn = Math.sign((b[1][0] - b[0][0]) * (b[2][1] - b[0][1]) - (b[1][1] - b[0][1]) * (b[2][0] - b[0][0]))
  for (let i = 0; i < 3 && rest.length; i++) {
    const [p, q] = [b[i], b[(i + 1) % 3]],
      side = ([x, y]: Point) => turn * ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])),
      was = rest
    rest = was.flatMap((one, k) => {
      const other = was[(k + 1) % was.length],
        [here, there] = [side(one), side(other)],
        t = here / (here - there),
        cut: Point = [one[0] + (other[0] - one[0]) * t, one[1] + (other[1] - one[1]) * t]
      return [...(here >= 0 ? [one] : []), ...(here > 0 !== there > 0 && here !== there ? [cut] : [])]
    })
  }
  const area = rest.length > 2 ? Math.abs(polygonArea(rest)) : 0
  const mean = (axis: 0 | 1) => rest.reduce((sum, p) => sum + p[axis], 0) / rest.length,
    middle: Point = [mean(0), mean(1)]
  return { area, middle }
}
/** How near a flat piece is to the viewer at a place in the picture. */
const nearness = ({ corners: [p], way }: Seen, [x, y]: Point) =>
  p[2] - (way[0] * (x - p[0]) + way[1] * (y - p[1])) / way[2]
const boxOf = (points: Vec[]): Seen['box'] => {
  const [xs, ys] = [0, 1].map(axis => points.map(p => p[axis]))
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
}
const apart = (a: Seen['box'], b: Seen['box']) => a[0] >= b[1] || b[0] >= a[1] || a[2] >= b[3] || b[2] >= a[3]
/** Above zero where `a` lies before `b`, below it where it lies behind, and zero where they do not meet in the picture. */
function before(a: Seen, b: Seen) {
  if (apart(a.box, b.box)) return 0
  let sum = 0
  for (const one of a.triangles)
    for (const other of b.triangles) {
      if (apart(one.box, other.box)) continue
      const { area, middle } = shared(one.corners, other.corners)
      if (area < 1e-5) continue
      const gap = nearness(a, middle) - nearness(b, middle)
      // Where two pieces run through each other, the larger part decides.
      if (Math.abs(gap) > 1e-4) sum += area * Math.sign(gap)
    }
  return sum
}
/** From the farthest to the nearest. What belongs to one part of the house stays together where it can. */
function sorted(items: Seen[]) {
  const after = items.map((): number[] => []),
    waits = items.map(() => 0),
    deep = items.map(({ corners }) => corners.reduce((sum, p) => sum + p[2], 0) / corners.length)
  items.forEach((a, i) => {
    for (let j = i + 1; j < items.length; j++) {
      const sign = before(a, items[j])
      if (!sign) continue
      const [far, near] = sign > 0 ? [j, i] : [i, j]
      after[far].push(near)
      waits[near]++
    }
  })
  const left = new Set(items.keys()),
    result: Seen[] = []
  let last: string | undefined
  while (left.size) {
    const ready = [...left].filter(i => waits[i] <= 0),
      same = ready.filter(i => last !== undefined && items[i].laid.piece.id === last),
      from = same.length ? same : ready.length ? ready : [...left],
      pick = from.reduce((best, i) => (deep[i] < deep[best] ? i : best))
    left.delete(pick)
    for (const near of after[pick]) waits[near]--
    result.push(items[pick])
    last = items[pick].laid.piece.id
  }
  return result
}

const spots = (points: readonly (Point | Vec)[]) =>
    points.map(([x, y]) => x.toFixed(3) + ' ' + (-y).toFixed(3)).join('L'),
  path = (...rings: (Point | Vec)[][]) => rings.map(ring => 'M' + spots(ring) + 'Z').join('')
/** The outline of a piece and its holes, out of all its corners in the picture. */
function ringsOf({ rings }: Laid, corners: Vec[]) {
  let from = 0
  return rings.map(ring => corners.slice(from, (from += ring.length)))
}
/** How a piece is drawn, by what it is made of. */
const looks: Record<Piece['stuff'], string> = {
  ...{ face: 'face', glass: 'face glass', trim: 'trim', reveal: 'reveal', frame: 'frame', shutter: 'trim shutter' },
  ...{ door: 'trim door', neutral: 'unheated', soil: 'bank', seam: 'trim' }
}
const kindOf = ({ id, stuff, guess }: Piece) =>
  (id ? 'el ' + id.split(':')[0] : stuff === 'frame' ? 'frames' : stuff === 'soil' ? 'soil' : 'neutral') +
  (guess ? ' guess' : '')

/**
 * The house as SVG parts, seen from an azimuth. `uid` keeps its patterns apart from those of another drawing, and `dial`
 * moves the north out of the way of what stands around the house, in pixels. `groups` has one node for each part that can
 * be pointed at.
 */
export function linesOf(
  massing: Massing,
  azimuth: number,
  uid: string,
  size: [width: number, height: number],
  dial: [right: number, down: number] = [0, 0]
) {
  const { model, laid } = laidOut(massing),
    turn = ((azimuth - (massing.rotation ?? 0)) * Math.PI) / 180,
    [cos, sin] = [Math.cos(turn), Math.sin(turn)],
    spin = ([x, y]: Point | Vec): Point => [x * cos - y * sin, x * sin + y * cos],
    /** To the right, up, and towards the viewer. */
    look = ([x, y]: Point, z: number): Vec => [x, z * cosE + y * sinE, z * sinE - y * cosE],
    view = ([x, y]: Point | Vec) => spin([x - model.centre[0], y - model.centre[1]]),
    ground = -PLINTH_DEPTH,
    { radius, top } = model,
    // A frame that does not change with the azimuth, so the house turns in place.
    reach = radius + thrown[0] * (top - ground) * 0.75,
    [minX, minY] = [-reach - 0.3, -(top * cosE + radius * sinE) - 0.5],
    [width, height] = [2 * reach + 0.6, -ground * cosE + radius * sinE + 0.5 - minY],
    unit = width / 470

  const items = laid.flatMap((item): Seen[] => {
    const way = look(spin(item.way), item.way[2])
    if (way[2] < 1e-6) return []
    const corners = item.corners.map(p => look(view(p), p[2])),
      triangles = item.triangles.map(numbers => {
        const own = numbers.map(i => corners[i])
        return { corners: own, box: boxOf(own) }
      })
    return [{ laid: item, corners, way, box: boxOf(corners), triangles }]
  })
  const nodes: SVGElement[] = [],
    main = new Map<string, { node: SVGElement; area: number }>()
  let node: SVGElement | undefined,
    last = ''
  for (const { laid: item, corners } of sorted(items)) {
    const { piece, way } = item,
      { id, stuff } = piece,
      kind = kindOf(piece)
    if (!node || last !== kind + id) {
      nodes.push((node = s('g', { class: kind, ...(id ? { 'data-id': id } : {}) })))
      last = kind + id
    }
    const d = path(...ringsOf(item, corners))
    node.append(s('path', { class: looks[stuff], d }), ...linesOn(item, d, hatching(piece, spin(way), way[2])))
    if (!id || (stuff !== 'face' && stuff !== 'glass')) continue
    node.append(s('path.ring', { d }))
    const area = Math.abs(polygonArea(corners.slice(0, item.rings[0].length).map(([x, y]): Point => [x, y])))
    if (area > (main.get(id)?.area ?? 0)) main.set(id, { node, area })
  }

  // Shadows on the ground: one cast to the back right, one soft contact shadow under the plinth.
  const cast = s('g.cast', { filter: `url(#${uid}-soft)` }),
    orient = polygonArea(massing.footprint) >= 0 ? 1 : -1,
    fall = (p: Vec) => {
      const [x, y] = view(p),
        high = p[2] - ground
      return look([x + thrown[0] * high, y + thrown[1] * high], ground)
    }
  for (const { piece, rings, way } of laid)
    if (piece.stuff === 'face' || piece.stuff === 'neutral' || (piece.stuff === 'frame' && !piece.id))
      if (way[2] >= 0) cast.append(s('path', { d: path(...rings.map(ring => ring.map(fall))) }))
  const contact = s('path.contact', {
    d: path(offset(massing.footprint, PLINTH + 0.12, orient).map(p => look(view(p), ground))),
    filter: `url(#${uid}-blur)`
  })
  return {
    viewBox: [minX, minY, width, height].map(value => value.toFixed(3)).join(' '),
    nodes: [defsOf(uid, unit), cast, contact, ...nodes, compass()],
    groups: [...main.values()].map(item => item.node)
  }

  /** The hatching over a piece, and the fine lines that lie on it. */
  function linesOn({ courses }: Laid, d: string, dark: number) {
    const lines = courses.map(ends => 'M' + spots(ends.map(p => look(view(p), p[2])))).join('')
    return [
      ...(dark > 0.04
        ? [s('path.shade', { d, fill: `url(#${uid}-hatch)`, opacity: Math.min(1, dark).toFixed(2) })]
        : []),
      ...(lines ? [s('path.course', { d: lines })] : [])
    ]
  }
  /** North on a small dial in the corner, turning with the site. It has one size on the screen, whatever the house. */
  function compass() {
    const px = Math.max(width / size[0], height / size[1]),
      r = 17 * px,
      [cx, cy] = [minX + r + (12 + dial[0]) * px, minY + height - r * sinE - (11 - dial[1]) * px],
      angle = (azimuth * Math.PI) / 180,
      north = [-Math.sin(angle), Math.cos(angle)],
      at = (along: number, side: number): Point => [
        cx + (north[0] * along + north[1] * side) * r,
        -cy + (north[1] * along - north[0] * side) * r * sinE
      ],
      [x, y] = at(1.55, 0)
    return s(
      'g.compass',
      { 'aria-hidden': 'true' },
      s('ellipse', { cx, cy, rx: r, ry: r * sinE }),
      s('path.needle', { d: path([at(1, 0), at(0, 0.22), at(-0.55, 0), at(0, -0.22)]) }),
      s('path.tip', { d: path([at(1, 0), at(0, 0.22), at(0, -0.22)]) }),
      s('text', { x, y: 4 * px - y, 'text-anchor': 'middle', style: { 'font-size': 12 * px + 'px' } }, 'N')
    )
  }
}
/** How dark a standing face is, from the way it looks in the view. */
function hatching({ id, stuff }: Piece, [x, y]: Point, z: number) {
  const takes = stuff === 'face' || stuff === 'neutral' || stuff === 'soil' || (stuff === 'trim' && id === 'floor')
  if (!takes || (stuff === 'soil' ? z > 0.9 : z > 0.1)) return 0
  const dark = (0.45 - (x * light[0] + y * light[1])) / 0.85
  return stuff === 'soil' ? dark * 0.6 : dark
}
const defsOf = (uid: string, unit: number) =>
  s(
    'defs',
    s(
      'pattern',
      { id: `${uid}-hatch`, patternUnits: 'userSpaceOnUse', width: 2.8 * unit, height: 10 * unit },
      s('rect', { x: 0, y: 0, width: 0.75 * unit, height: 10 * unit })
    ),
    ...[
      ['soft', 0.09],
      ['blur', 0.16]
    ].map(([name, wide]) =>
      s(
        'filter',
        { id: `${uid}-${name}`, x: '-20%', y: '-20%', width: '140%', height: '140%' },
        s('feGaussianBlur', { stdDeviation: wide })
      )
    )
  )
