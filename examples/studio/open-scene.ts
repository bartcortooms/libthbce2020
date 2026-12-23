// The house with its roof cut back and the walls nearest the viewer cut low, so that one sees into it. It is drawn from
// the same massing as the closed house of `house-scene.ts`, with the same names for its parts, for every plan and roof.
// Beside the drawing it tells where heat can cross it: see `Stage`.
import { s } from './dom.ts'
import {
  compass,
  EAVES,
  lerp,
  line,
  normal,
  offset,
  order,
  overWings,
  path,
  PLINTH,
  PLINTH_DEPTH,
  polygonArea,
  SLAB,
  spin,
  textures
} from './house-scene.ts'
import type { Corner, Part, Side } from './house-scene.ts'
import type { Bay, Massing, Point } from './model.ts'

/** How thick a cut wall is drawn, how high the near walls stay, and how far in the roof is kept. */
const WALL = 0.34,
  STUB = 0.22,
  KEPT = 0.7,
  /** The floor between two storeys. */
  BETWEEN = 0.28

/** A place where heat crosses a side of the house, on the drawing, with the way out of the house from there. */
export interface Crossing {
  edge: number
  at: Point
  /** What one metre outwards measures on the drawing. */
  out: Point
  /** The side is cut low, between the viewer and the rooms. */
  near: boolean
}
export interface Opening extends Crossing {
  index: number
  /** The glass on the drawing. The sun behind a far wall is seen through it alone. */
  pane: Point[]
  /** Its middle lies behind the floor above. */
  hidden: boolean
  /** The way of the sun through the middle of the glass: a point outside, `metres` away, and the floor it falls on. */
  ray: (altitude: number, metres: number) => { from: Point; to: Point }
}
/** Where heat can come in and go out, on the drawing. */
export interface Stage {
  openings: Opening[]
  walls: Crossing[]
  /** Points on what is left of the roof, one for each way through it. */
  roof: Point
  duct: Point
  warmed: Point
  /** Under the slab, on it, and at the foot of an outer corner. */
  floor: Point
  mass: Point
  joints: Crossing[]
  /** The side with the most sun on its glass. */
  bright: number
  person: Point
  /** The top of the radiator. */
  heater: Point
  /** What a metre of height measures on the drawing. */
  up: number
  /** The outline of the house. */
  hull: Point[]
}

/** A plane of the roof in plan, with its height over every point. */
interface Slope {
  id: string
  plan: Point[]
  z: (p: Point) => number
  tiled: boolean
}

/** The part of a polygon that lies on the inner side of each edge of a convex one. */
function clipped(points: Point[], by: Point[]) {
  const turn = Math.sign(polygonArea(by))
  return by.reduce<Point[]>((left, a, i) => {
    const b = by[(i + 1) % by.length],
      side = ([x, y]: Point) => turn * ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]))
    return left.flatMap((p, j) => {
      const q = left[(j + 1) % left.length],
        [here, next] = [side(p), side(q)],
        cut = here * next < 0 ? [lerp(p, q, here / (here - next))] : []
      return here >= -1e-9 ? [p, ...cut] : cut
    })
  }, points)
}
/** The height of a flat face over any point, from three of its corners. */
function heightOf(corners: Corner[]) {
  const [[a, za], [b, zb]] = corners,
    [c, zc] = corners.find(([p]) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) > 1e-6)!,
    whole = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  return ([x, y]: Point) => {
    const v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / whole,
      w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / whole
    return za + v * (zb - za) + w * (zc - za)
  }
}
/** The planes of the roof, and the peak of the gable that stands on a side. */
function roofOf({ footprint, height, ridge, ridgeAxis, pitch }: Massing, orient: number) {
  const eaves = offset(footprint, EAVES, orient)
  if (ridge === undefined)
    return { slopes: [{ id: 'roof', plan: eaves, z: () => height, tiled: false }] as Slope[], peaks: [] }
  if (footprint.length > 4) {
    const planes = overWings(footprint, height, pitch!),
      same = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6
    return {
      slopes: planes
        .filter(plane => plane.down)
        .map(({ corners }, i): Slope => ({
          id: 'roof:' + i,
          plan: corners.map(([p]) => p),
          z: heightOf(corners),
          tiled: true
        })),
      peaks: planes
        .filter(plane => !plane.down)
        .map(({ corners }) => ({
          edge: footprint.findIndex((a, i) => {
            const b = footprint[(i + 1) % footprint.length]
            return [a, b].every(p => corners.slice(0, 2).some(([q]) => same(p, q)))
          }),
          z: corners[2][1]
        }))
    }
  }
  const across = ridgeAxis === 'x' ? 1 : 0,
    [low, high] = [Math.min, Math.max].map(pick => pick(...footprint.map(p => p[across]))),
    middle = (low + high) / 2,
    slant = (ridge - height) / (middle - low || 1),
    ends = [Math.min, Math.max].map(pick => pick(...eaves.map(p => p[1 - across]))),
    at = (u: number, w: number): Point => (across ? [u, w] : [w, u])
  return {
    slopes: [low - EAVES, high + EAVES].map((edge, i): Slope => ({
      id: 'roof:' + i,
      plan: [at(ends[0], edge), at(ends[1], edge), at(ends[1], middle), at(ends[0], middle)],
      z: p => ridge - Math.abs(p[across] - middle) * slant,
      tiled: true
    })),
    peaks: footprint.flatMap((a, edge) => {
      const b = footprint[(edge + 1) % footprint.length]
      return Math.abs(b[across] - a[across]) > 1e-9 ? [{ edge, z: ridge }] : []
    })
  }
}

export const holds = (shape: Point[], [x, y]: Point) =>
  shape.reduce((inside, [ax, ay], i) => {
    const [bx, by] = shape[(i + 1) % shape.length]
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside
  }, false)
/** The candidate that lies farthest from all that is taken. */
function farthest<Item>(items: Item[], distance: (item: Item) => number) {
  return items.reduce((best, item) => (distance(item) > distance(best) ? item : best))
}
const gapTo = (taken: Point[], [x, y]: Point) => Math.min(...taken.map(p => Math.hypot(p[0] - x, p[1] - y)))

/** The convex outline around some points. */
function hullOf(points: Point[]) {
  const sorted = points.toSorted((p, q) => p[0] - q[0] || p[1] - q[1]),
    half = (list: Point[]) => {
      const out: Point[] = []
      for (const p of list) {
        while (out.length > 1) {
          const [a, b] = out.slice(-2)
          if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break
          out.pop()
        }
        out.push(p)
      }
      return out.slice(0, -1)
    }
  return [...half(sorted), ...half(sorted.toReversed())]
}
/** The middle of the longest stretch of a side with no window at this height, from 0 to its length. */
function blank(length: number, bays: Bay[], low: number, high: number) {
  const busy = bays
    .filter(bay => bay.sill < high && bay.sill + bay.height > low)
    .map(({ start, width }) => [start, start + width])
    .sort((a, b) => a[0] - b[0])
  let from = 0,
    best = [0, 0]
  for (const [start, end] of [...busy, [length, length]]) {
    if (start - from > best[1] - best[0]) best = [from, start]
    from = Math.max(from, end)
  }
  return { middle: (best[0] + best[1]) / 2, room: best[1] - best[0] }
}

/** The opened house as SVG parts, seen from an azimuth, with the places where heat crosses it. */
export function openScene(massing: Massing, azimuth: number, uid: string, size: [width: number, height: number]) {
  const { footprint, height, windows, joined = [] } = massing,
    orient = polygonArea(footprint) >= 0 ? 1 : -1,
    [xs, ys] = [0, 1].map(axis => footprint.map(p => p[axis])),
    cx = (Math.min(...xs) + Math.max(...xs)) / 2,
    cy = (Math.min(...ys) + Math.max(...ys)) / 2,
    plan = (-massing.rotation * Math.PI) / 180,
    turn = (azimuth * Math.PI) / 180,
    storeys = [0, ...(massing.floors ?? [])],
    // From lower down one sees farther under the floor above.
    elevation = ((storeys.length > 1 ? 17 : 26) * Math.PI) / 180,
    [sinE, cosE] = [Math.sin(elevation), Math.cos(elevation)],
    toView = ([x, y]: Point) => spin(spin([x - cx, y - cy], plan), turn),
    P = (p: Point, z: number): Point => {
      const [x, y] = toView(p)
      return [x, -(z * cosE + y * sinE)]
    },
    inner = offset(footprint, -WALL, orient),
    { slopes, peaks } = roofOf(massing, orient),
    groups: Part[] = [],
    layers: SVGElement[] = [],
    seen = new Set<string>()

  const group = (id: string, kind: string) => {
      const node = s('g', { class: 'el ' + kind, 'data-id': id }) as Part
      node.parts = []
      // A wall of two storeys is one part of the house: the keyboard stops at it once.
      if (seen.has(id)) node.dataset.again = ''
      seen.add(id)
      groups.push(node)
      layers.push(node)
      return node
    },
    /** What belongs to the house and loses no heat of the rooms. */
    plain = () => {
      const node = s('g.neutral') as Part
      node.parts = []
      layers.push(node)
      return node
    },
    face = (node: Part, points: Point[], kind = 'face') => {
      node.append(s('path', { class: kind, d: path(points) }))
      node.parts.push(points)
    },
    hatch = (node: SVGElement, points: Point[], opacity = 0.5) =>
      node.append(s('path.shade', { d: path(points), fill: `url(#${uid}-hatch)`, opacity })),
    ring = (node: Part) => node.append(s('path.ring', { d: node.parts.map(path).join('') }))

  /** The sides of the plan, far to near, as they stand in the view. */
  const sides = order(
      footprint.map((a, i): Side => {
        const b = footprint[(i + 1) % footprint.length],
          n = spin(spin(normal(a, b, orient), plan), turn),
          seg: Side['seg'] = [toView(a), toView(b)]
        return { a, b, i, n, seg, depth: (seg[0][1] + seg[1][1]) / 2, facing: n[1] < -1e-9, points: [] }
      })
    ),
    far = sides.filter(side => !side.facing),
    isNear = (i: number) => sides.find(side => side.i === i)!.facing,
    lengthOf = ({ a, b }: Side) => Math.hypot(b[0] - a[0], b[1] - a[1]),
    /** A point along a side, in metres from its start and outwards from its face. */
    along = (side: Side, metres: number, outwards = 0): Point => {
      const n = normal(side.a, side.b, orient),
        [x, y] = lerp(side.a, side.b, metres / lengthOf(side))
      return [x + n[0] * outwards, y + n[1] * outwards]
    },
    outOf = (side: Side): Point => [side.n[0], -side.n[1] * sinE],
    crossing = (side: Side, metres: number, z: number): Crossing => ({
      edge: side.i,
      at: P(along(side, metres, side.facing ? 0 : -WALL), z),
      out: outOf(side),
      near: side.facing
    })

  // A frame that does not change with the azimuth, so the house turns in place.
  const plinth = offset(footprint, PLINTH, orient),
    corners = [...plinth, ...slopes.flatMap(slope => slope.plan)],
    radius = Math.max(...corners.map(p => Math.hypot(p[0] - cx, p[1] - cy))),
    top = (massing.ridge ?? height) + SLAB,
    [minX, maxX] = [-radius - 0.2, radius + 0.2],
    minY = -(top * cosE + radius * sinE * 0.8),
    maxY = PLINTH_DEPTH * cosE + radius * sinE + 0.2,
    box = [minX, minY, maxX - minX, maxY - minY] as const,
    unit = box[2] / 470

  layers.push(
    s('path.contact', {
      d: path(offset(footprint, PLINTH + 0.12, orient).map(p => P(p, -PLINTH_DEPTH))),
      filter: `url(#${uid}-blur)`
    })
  )
  // The slab on the ground: its visible sides, its top, and the floor of the rooms on it.
  const slab = group('floor', 'floor')
  for (const side of sides)
    if (side.facing) {
      const [a, b] = [plinth[side.i], plinth[(side.i + 1) % plinth.length]],
        edge = [P(a, -PLINTH_DEPTH), P(b, -PLINTH_DEPTH), P(b, 0), P(a, 0)]
      face(slab, edge)
      hatch(slab, edge, 0.7)
    }
  face(
    slab,
    plinth.map(p => P(p, 0))
  )
  slab.append(s('path.inside', { d: path(inner.map(p => P(p, 0))) }))
  ring(slab)

  /** A bay as it stands in the drawing: at the inner face of a far wall, at the outer face of a near one. */
  function openingOf(side: Side, bay: Bay, storey: number): Opening {
    const { start, width, sill, height: tall } = bay,
      depth = side.facing ? 0 : -WALL,
      [p0, p1, pm] = [start, start + width, start + width / 2].map(metres => along(side, metres, depth)),
      n = normal(side.a, side.b, orient),
      z = sill + tall / 2,
      above = storeys[storey + 1],
      at = P(pm, z)
    return {
      index: bay.index,
      edge: side.i,
      at,
      out: outOf(side),
      near: side.facing,
      hidden: above !== undefined && !side.facing && hides(at, above - BETWEEN),
      pane: [P(p0, sill), P(p1, sill), P(p1, sill + tall), P(p0, sill + tall)],
      ray(altitude, metres) {
        const [flat, steep] = [Math.cos(altitude), Math.sin(altitude)],
          to = (t: number) => P([pm[0] + n[0] * t * flat, pm[1] + n[1] * t * flat], z + t * steep)
        // It ends on the floor, or against the wall across the room.
        return { from: to(metres), to: to(-Math.min((z - storeys[storey]) / steep, 3.4 / flat)) }
      }
    }
  }
  /** Whether the floor at this height covers a point of the drawing. */
  function hides(point: Point, z: number) {
    return holds(
      footprint.map(p => P(p, z)),
      point
    )
  }

  /** The glass sits in its opening, framed, with one leaf per metre or so. */
  function drawBay(side: Side, bay: Bay, { pane }: Opening) {
    const node = group('window:' + bay.index, side.facing ? 'window cutAway' : 'window'),
      leaves = Math.min(6, Math.max(1, Math.round(bay.width / 0.95))),
      // Of a far window one sees the depth of the wall around the glass.
      back = side.facing ? 0 : -0.08,
      [low, high] = [bay.sill, bay.sill + bay.height],
      [g0, g1] = [bay.start, bay.start + bay.width].map(metres => along(side, metres, back)),
      glass = [P(g0, low), P(g1, low), P(g1, high), P(g0, high)],
      bars = Array.from({ length: leaves - 1 }, (_, k) => {
        const p = lerp(g0, g1, (k + 1) / leaves)
        return line([P(p, low), P(p, high)])
      }).join(''),
      clip = `${uid}-pane-${bay.index}`
    node.append(
      s('clipPath', { id: clip }, s('path', { d: path(pane) })),
      s('path.reveal', { d: path(pane) }),
      s(
        'g',
        { 'clip-path': `url(#${clip})` },
        s('path.face.glass', { d: path(glass) }),
        s('path.frame', { d: path(glass) + bars })
      )
    )
    node.parts.push(pane)
    ring(node)
  }

  const openings: Opening[] = []
  /** A near wall is cut low, with its outline where it would stand in the way. */
  function cutLow(node: Part, side: Side, [low, high]: Point, kind: string, peak?: number) {
    const { a, b, i } = side,
      z = low + STUB
    face(node, [P(a, low), P(b, low), P(b, z), P(a, z)], kind)
    face(node, [P(a, z), P(b, z), P(inner[(i + 1) % inner.length], z), P(inner[i], z)], 'cut')
    node.append(
      s('path.away', {
        d:
          line([P(a, z), P(a, high), ...(peak ? [P(lerp(a, b, 0.5), peak)] : []), P(b, high), P(b, z)]) +
          (peak ? line([P(a, high), P(b, high)]) : '')
      })
    )
  }
  /** Of a far wall one sees the whole inner face, and how thick it is where the wall next to it is cut away. */
  function leaveWhole(node: Part, side: Side, [low, high]: Point, kind: string, peak?: number) {
    const { i } = side,
      j = (i + 1) % inner.length,
      [p, q] = [inner[i], inner[j]],
      // Under a roof that is not heated the gable is not a loss of the rooms.
      gable = peak ? [P(p, high), P(lerp(p, q, 0.5), peak - 0.1), P(q, high)] : undefined,
      cold = gable && massing.attic,
      outline = [P(p, low), P(q, low), P(q, high), ...(gable && !cold ? [gable[1]] : []), P(p, high)]
    face(node, outline, kind)
    if (cold) node.append(s('path.unheated', { d: path(gable) }))
    if (side.n[0] > 0) hatch(node, outline)
    for (const [corner, next] of [
      [i, (i + inner.length - 1) % inner.length],
      [j, j]
    ])
      if (isNear(next))
        face(
          node,
          [
            P(footprint[corner], low + STUB),
            P(inner[corner], low + STUB),
            P(inner[corner], high),
            P(footprint[corner], high)
          ],
          'cut'
        )
  }
  /** A wall of one storey, followed by its windows. One against a heated neighbour loses nothing and has no colour. */
  function drawWall(side: Side, storey: number) {
    const span: Point = [storeys[storey], storey + 1 < storeys.length ? storeys[storey + 1] - BETWEEN : height],
      shared = joined.includes(side.i),
      peak = span[1] === height ? peaks.find(({ edge }) => edge === side.i)?.z : undefined,
      node = shared ? plain() : group('wall:' + side.i, 'wall')
    ;(side.facing ? cutLow : leaveWhole)(node, side, span, shared ? 'unheated' : 'face', peak)
    if (!shared) ring(node)
    for (const bay of windows)
      if (bay.edge === side.i && bay.sill >= span[0] - 1e-6 && bay.sill < span[1]) {
        const opening = openingOf(side, bay, storey)
        openings.push(opening)
        drawBay(side, bay, opening)
      }
  }

  /** The side with the most sun on glass: large windows, turned to the south. */
  const southOf = (side: Side) => {
      const n = spin(normal(side.a, side.b, orient), plan)
      return 1.3 - n[1]
    },
    glassOf = (side: Side) => windows.filter(bay => bay.edge === side.i).reduce((sum, bay) => sum + bay.areaM2, 0),
    bright = farthest(sides, side => glassOf(side) * southOf(side))

  /** The radiator stands against a far wall, away from the sun, where no window comes low. */
  function placeHeater(storey: number) {
    const low = storeys[storey],
      spots = far.map(side => ({
        side,
        ...blank(
          lengthOf(side),
          windows.filter(bay => bay.edge === side.i),
          low,
          low + 0.75
        )
      })),
      { side, middle } = farthest(spots, ({ side, room }) => Math.min(room, 3) + (side === bright ? 0 : 2)),
      ends = [middle - 0.7, middle + 0.7].map(metres => along(side, metres, -WALL - 0.12)),
      at = (metres: number, z: number) => P(lerp(ends[0], ends[1], metres), low + z),
      node = s('g.heater', s('path.body', { d: path([at(0, 0.12), at(1, 0.12), at(1, 0.72), at(0, 0.72)]) }))
    for (let k = 1; k < 7; k++) node.append(s('path.course', { d: line([at(k / 7, 0.18), at(k / 7, 0.66)]) }))
    return { node, at: at(0.5, 0.72) }
  }
  /** Someone in the open part of a storey, clear of the wall that is cut and of the heater. */
  function placePerson(storey: number, taken: Point[]) {
    const low = storeys[storey],
      above = storeys[storey + 1],
      [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
      room = offset(footprint, -1.1, orient),
      grid = Array.from({ length: 144 }, (_, i): Point => [
        x0 + ((x1 - x0) * ((i % 12) + 0.5)) / 12,
        y0 + ((y1 - y0) * (Math.floor(i / 12) + 0.5)) / 12
      ]).filter(p => holds(room, p) && (above === undefined || !hides(P(p, low + 1.7), above - BETWEEN))),
      free = grid.length ? grid : [[cx, cy] as Point],
      spot = farthest(free, p => Math.min(2.6, gapTo(taken, P(p, low + 0.6))) - 0.15 * Math.hypot(...toView(p))),
      mass = farthest(free, p => gapTo([...taken, P(spot, low + 0.4)], P(p, low)))
    return { at: P(spot, low), mass: P(mass, low) }
  }
  function drawPerson([x, y]: Point) {
    const tall = 1.7 * cosE,
      node = s('g.person')
    node.append(
      s('circle', { cx: x, cy: y - tall * 0.91, r: tall * 0.085 }),
      s('path', {
        d: `M${x - 0.2} ${y - tall * 0.77}Q${x} ${y - tall * 0.86} ${x + 0.2} ${y - tall * 0.77}L${x + 0.17} ${y - tall * 0.42}H${x + 0.12}V${y}H${x - 0.12}V${y - tall * 0.42}H${x - 0.17}Z`
      })
    )
    return node
  }

  const last = storeys.length - 1
  let heater: ReturnType<typeof placeHeater> | undefined, person: ReturnType<typeof placePerson> | undefined
  storeys.forEach((z, storey) => {
    if (storey) {
      // The floor between two storeys is inside: it loses nothing and has no colour.
      const node = s('g.neutral')
      for (const { a, b, facing } of sides)
        if (facing)
          node.append(s('path.between', { d: path([P(a, z - BETWEEN), P(b, z - BETWEEN), P(b, z), P(a, z)]) }))
      node.append(s('path.between', { d: path(footprint.map(p => P(p, z))) }))
      layers.push(node)
    }
    for (const side of sides) if (!side.facing) drawWall(side, storey)
    if (storey === last) {
      heater = placeHeater(storey)
      layers.push(heater.node)
    }
    if (!storey) {
      const suns = openings.filter(item => item.edge === bright.i).flatMap(({ at, ray }) => [at, ray(0.45, 0).to]),
        // Heat crosses the near walls about here.
        ways = sides.filter(side => side.facing).map(side => P(along(side, lengthOf(side) / 2), 1.2))
      person = placePerson(0, [...suns, ...ways, ...(heater ? [heater.at] : [])])
      layers.push(drawPerson(person.at))
    }
    for (const side of sides) if (side.facing) drawWall(side, storey)
  })

  // What is left of the roof lies over the far walls. The rest is a thin line.
  const outer = offset(footprint, EAVES + 0.05, orient),
    kept = offset(footprint, -KEPT, orient),
    bands = far.map(({ i }) => {
      const j = (i + 1) % footprint.length
      return { quad: [outer[i], outer[j], kept[j], kept[i]], depth: toView(lerp(kept[i], kept[j], 0.5))[1] }
    }),
    /** One layer of the roof over a far wall: its cut faces, then its top. */
    lay = (node: Part, { plan: shape, z, tiled }: Slope, quad: Point[], thick: number, kind = 'face') => {
      const piece = clipped(shape, quad)
      if (piece.length < 3 || Math.abs(polygonArea(piece)) < 1e-3) return
      const on = (p: Point, a: Point, b: Point) =>
        Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) < 1e-3
      piece.forEach((p, k) => {
        const q = piece[(k + 1) % piece.length]
        // The faces along the cut, towards the rooms and at its two ends.
        if ([1, 2, 3].some(e => on(p, quad[e], quad[(e + 1) % 4]) && on(q, quad[e], quad[(e + 1) % 4])))
          face(node, [P(p, z(p)), P(q, z(q)), P(q, z(q) + thick), P(p, z(p) + thick)], 'cut')
      })
      face(
        node,
        piece.map(p => P(p, z(p) + thick)),
        kind
      )
      if (tiled)
        hatch(
          node,
          piece.map(p => P(p, z(p) + thick)),
          0.18
        )
    },
    ceiling: Slope = { id: 'roof', plan: footprint, z: () => height, tiled: false },
    drawn = bands.toSorted((p, q) => q.depth - p.depth)
  if (massing.attic) {
    // The insulation lies on the ceiling. The slopes above it are not a loss of the rooms.
    const node = group('roof', 'roof')
    for (const { quad } of drawn) lay(node, ceiling, quad, SLAB)
    ring(node)
  }
  for (const slope of slopes) {
    const cold = massing.attic,
      node = cold ? plain() : group(slope.id, 'roof')
    for (const { quad } of drawn) lay(node, slope, quad, cold ? 0.1 : SLAB, cold ? 'unheated' : 'face')
    if (!cold) ring(node)
  }
  const cover = s('g.neutral')
  for (const { plan: shape, z } of slopes) cover.append(s('path.away', { d: path(shape.map(p => P(p, z(p) + SLAB))) }))
  layers.push(cover)

  /** Points along what is left of the roof, from one end of the far walls to the other. */
  const over = (p: Point) => Math.max(...slopes.map(({ plan: shape, z }) => (holds(shape, p) ? z(p) : -Infinity))),
    ledge = far
      .flatMap(side => [0.14, 0.26, 0.38, 0.5, 0.62, 0.74, 0.86].map(t => along(side, t * lengthOf(side), -0.15)))
      .filter(p => over(p) > 0)
      .map(p => ({ plan: p, at: P(p, over(p) + SLAB) })),
    // The sun comes over the roof here: nothing else goes up in its way.
    lit = openings
      .filter(item => item.edge === bright.i && !item.near)
      .map((item): Point => {
        const { from } = item.ray(0.7, 1),
          share = (item.at[1] - (ledge[0]?.at[1] ?? 0)) / (item.at[1] - from[1] || 1)
        return [item.at[0] + (from[0] - item.at[0]) * share, 0]
      }),
    aside = (taken: number[], x: number) => Math.min(9, ...taken.map(other => Math.abs(other - x))),
    pairs = ledge.flatMap(a => ledge.map(b => [a, b])),
    // The duct and the heat of the roof stand apart from the sun and from each other.
    [roof, duct] = farthest(pairs, ([a, b]) => {
      const suns = lit.map(p => p[0])
      return (
        Math.min(aside(suns, a.at[0]), aside(suns, b.at[0]), aside([a.at[0]], b.at[0]) * 0.8) -
        // Their names want room beside them.
        [a, b].reduce((sum, { at }) => sum + Math.max(0, Math.abs(at[0]) - radius * 0.5), 0)
      )
    }),
    warmed = farthest(ledge, item => aside([roof.at[0], duct.at[0]], item.at[0]))
  layers.push(drawDuct(duct.plan))

  /** The end of the ventilation above the roof. */
  function drawDuct([x, y]: Point) {
    const half = 0.18,
      base: Point[] = [
        [x - half, y - half],
        [x + half, y - half],
        [x + half, y + half],
        [x - half, y + half]
      ],
      node = s('g.duct'),
      foot = over([x, y]) + SLAB
    base.forEach((a, i) => {
      const b = base[(i + 1) % 4]
      if (spin(spin(normal(a, b, 1), plan), turn)[1] < 0)
        node.append(
          s('path.trim', { d: path([P(a, foot - 0.05), P(b, foot - 0.05), P(b, foot + 0.6), P(a, foot + 0.6)]) })
        )
    })
    node.append(s('path.trim', { d: path(base.map(p => P(p, foot + 0.6))) }))
    return node
  }

  // Heat through the slab leaves under the corner nearest the viewer, that of the junctions at the foot of another one.
  const feet = plinth.map((p, i) => ({ i, at: P(p, -PLINTH_DEPTH) })),
    lowest = farthest(feet, foot => foot.at[1]),
    before = feet[(lowest.i + feet.length - 1) % feet.length],
    after = feet[(lowest.i + 1) % feet.length],
    long = [before, after].reduce((p, q) =>
      Math.abs(p.at[0] - lowest.at[0]) > Math.abs(q.at[0] - lowest.at[0]) ? p : q
    ),
    walls = sides
      .filter(side => !joined.includes(side.i))
      .map(side => {
        const { middle } = blank(
          lengthOf(side),
          windows.filter(bay => bay.edge === side.i),
          0.6,
          1.8
        )
        return crossing(side, middle, 1.2)
      }),
    ends = footprint
      .map((p, i) => ({ i, at: P(p, 0.12) }))
      // At either end of the drawing, where nothing stands behind it.
      .filter(({ i }) => !joined.includes(i) || !joined.includes((i + footprint.length - 1) % footprint.length)),
    joints = [-1, 1].map((way): Crossing => {
      const { i, at } = farthest(ends, ({ at }) => way * at[0])
      return { edge: i, at, out: [way, 0.12], near: true }
    })

  layers.push(compass([minX, maxY], Math.max(box[2] / size[0], box[3] / size[1]), turn, sinE))
  return {
    viewBox: box.map(v => v.toFixed(3)).join(' '),
    nodes: [textures(uid, unit), ...layers],
    groups,
    box,
    stage: {
      openings,
      walls,
      roof: roof.at,
      duct: [duct.at[0], duct.at[1] - 0.6 * cosE],
      warmed: warmed.at,
      floor: lerp(lowest.at, long.at, 0.22),
      mass: person!.mass,
      joints,
      bright: bright.i,
      person: person!.at,
      heater: heater!.at,
      up: cosE,
      hull: hullOf([
        ...plinth.flatMap(p => [P(p, 0), P(p, -PLINTH_DEPTH)]),
        ...footprint.map((p, i) =>
          P(p, isNear(i) && isNear((i + footprint.length - 1) % footprint.length) ? 0 : height)
        )
      ])
    } as Stage
  }
}
