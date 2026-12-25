// An axonometric drawing of the declared massing, drawn like an architect's axonometric: a plinth on the
// ground, walls with set-back windows and a roof slab with eaves. Each loss surface is one SVG group that a
// view colours. Light is carried by hatching and shadows, never by the fills, so every surface keeps the
// legend's colour. x runs east, y north and z up, in metres.
import { blocksOf, type Block } from './shades.ts'
import { s } from './dom.ts'
import { wingsOf } from './model.ts'
import type { Massing, Point, Skylight } from './model.ts'

/** A corner in plan with its height. */
export type Corner = readonly [Point, number]
/** A part of the picture that can be pointed at, with the outlines that make it. */
export type Part = SVGElement & { parts: Point[][] }
/** A vertical face that looks at the viewer: `seg` is its foot in the view, `points` its outline on screen. */
interface Side {
  a: Point
  b: Point
  i: number
  n: Point
  seg: [Point, Point]
  depth: number
  facing: boolean
  points: Point[]
}
export const elevation = (30 * Math.PI) / 180,
  sinE = Math.sin(elevation),
  cosE = Math.cos(elevation)
export const PLINTH = 0.4,
  PLINTH_DEPTH = 0.3 // ground slab: margin beyond the walls and visible thickness
export const EAVES = 0.4,
  VERGE = 0.3,
  SLAB = 0.24 // roof overhang at the eaves and gable ends, roof thickness
export const REVEAL = 0.2 // window set back from the wall face
/** A bank of soil: how far its top goes out level from the wall. From there it falls as much as it goes out. */
export const BANK = 0.5
const SHUTTER = 0.3 // the part of a roller shutter that is always seen, under the lintel
const LIGHT = [-0.82, -0.57] // in the view plan, towards the light: from the front left
const CAST = [0.38, 0.2] // ground shadow offset per metre of height, in the view plan

export function polygonArea(points: Point[]) {
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i],
      [x2, y2] = points[(i + 1) % points.length]
    area += x1 * y2 - x2 * y1
  }
  return area / 2
}

/** Interior areas for a compact rectangle. Drawn plans use inspectDrawing's loss areas. */
export function measure(massing: Massing) {
  const { footprint, height, windows, ridge, ridgeAxis } = massing
  const walls = footprint.map(([x, y], i) => {
    const [a, b] = footprint[(i + 1) % footprint.length]
    const length = Math.hypot(a - x, b - y)
    const alongRidge = ridge !== undefined && (ridgeAxis === 'x' ? Math.abs(b - y) < 1e-9 : Math.abs(a - x) < 1e-9)
    const gable = ridge !== undefined && !alongRidge && !massing.attic ? (length * (ridge - height)) / 2 : 0
    const glazed = windows.filter(bay => bay.edge === i).reduce((sum, bay) => sum + bay.areaM2, 0)
    return length * height + gable - glazed
  })
  const area = Math.abs(polygonArea(footprint))
  return { walls, floor: area, roof: area }
}

const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/** Outward unit normal of edge a→b for a polygon of the given orientation (1 counter-clockwise). */
export function normal(a: Point, b: Point, orient: number): Point {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    length = Math.hypot(dx, dy) || 1
  return [(orient * dy) / length, (-orient * dx) / length]
}

/** Grow a polygon by a distance with mitred corners. */
export function offset(points: Point[], distance: number, orient: number) {
  return points.map((p, i): Point => {
    const prev = points[(i + points.length - 1) % points.length],
      next = points[(i + 1) % points.length]
    const n1 = normal(prev, p, orient),
      n2 = normal(p, next, orient)
    let mx = n1[0] + n2[0],
      my = n1[1] + n2[1]
    const length = Math.hypot(mx, my)
    if (length < 1e-9) [mx, my] = n1
    else {
      mx /= length
      my /= length
    }
    const scale = Math.min(3, 1 / Math.max(1e-3, mx * n1[0] + my * n1[1]))
    return [p[0] + mx * distance * scale, p[1] + my * distance * scale]
  })
}

/** Vertical faces seen from above are drawn far to near: where their spans overlap on screen, the one
 * nearer the viewer at that abscissa is in front. A topological order holds for every concave plan. */
function order(items: Side[]) {
  const depthAt = ([a, b]: Side['seg'], x: number) =>
    Math.abs(b[0] - a[0]) < 1e-9 ? Math.min(a[1], b[1]) : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])
  const before = items.map(() => new Set<number>())
  items.forEach((p, i) =>
    items.forEach((q, j) => {
      if (j <= i) return
      const lo = Math.max(Math.min(p.seg[0][0], p.seg[1][0]), Math.min(q.seg[0][0], q.seg[1][0]))
      const hi = Math.min(Math.max(p.seg[0][0], p.seg[1][0]), Math.max(q.seg[0][0], q.seg[1][0]))
      if (hi - lo < 1e-6) return
      const dp = depthAt(p.seg, (lo + hi) / 2),
        dq = depthAt(q.seg, (lo + hi) / 2)
      if (Math.abs(dp - dq) < 1e-6) return
      if (dp < dq) before[i].add(j)
      else before[j].add(i)
    })
  )
  const done = new Set<number>(),
    result: Side[] = []
  while (result.length < items.length) {
    const open = items.map((_, i) => i).filter(i => !done.has(i))
    const ready = open.filter(i => [...before[i]].every(j => done.has(j)))
    const pick = (ready.length ? ready : open).reduce((a, b) => (items[b].depth > items[a].depth ? b : a))
    done.add(pick)
    result.push(items[pick])
  }
  return result
}

export const path = (points: Point[]) => 'M' + points.map(p => p[0].toFixed(3) + ' ' + p[1].toFixed(3)).join('L') + 'Z'
const line = (points: Point[]) => 'M' + points.map(p => p[0].toFixed(3) + ' ' + p[1].toFixed(3)).join('L')

/** One plane of the roof over an L, or a free gable, as corners on the drawing. */
export interface Plane {
  corners: Corner[]
  /** The way down, in plan. A gable has none: it faces the way of its wing. */
  down?: Point
  /** The wider wing is the first one. */
  wing: 0 | 1
}
/**
 * Two ridges over an L with one pitch: a hip over the outer corner, a valley over the inner one, and a gable at the end
 * of each wing. `u` runs from the outer corner along the wider wing, `w` along the other one.
 */
export function overWings(footprint: Point[], height: number, pitch: number): Plane[] {
  const { corner, ends, widths } = wingsOf(footprint),
    // The wing along x is the wider one, or the axes change places.
    along = widths[0] >= widths[1] ? 0 : 1,
    [a, b] = along ? [widths[1], widths[0]] : widths,
    sign = [Math.sign(ends[0] - corner[0]), Math.sign(ends[1] - corner[1])],
    long = Math.abs(ends[along] - corner[along]),
    short = Math.abs(ends[1 - along] - corner[1 - along]),
    plan = (u: number, w: number): Point =>
      along ? [corner[0] + sign[0] * w, corner[1] + sign[1] * u] : [corner[0] + sign[0] * u, corner[1] + sign[1] * w],
    way = (u: number, w: number): Point => (along ? [sign[0] * w, sign[1] * u] : [sign[0] * u, sign[1] * w]),
    at = (u: number, w: number, over: number): Corner => [plan(u, w), height + over * pitch],
    e = EAVES,
    [U, W] = [long + VERGE, short + VERGE],
    top = at(a / 2, a / 2, a / 2),
    meet = at(b / 2, a - b / 2, b / 2),
    valley = at(b + e, a + e, -e)
  return [
    { wing: 1, corners: [at(0, short, 0), at(b, short, 0), at(b / 2, short, b / 2)] },
    { wing: 1, corners: [at(-e, W, -e), at(-e, -e, -e), top, meet, at(b / 2, W, b / 2)], down: way(-1, 0) },
    { wing: 1, corners: [valley, at(b + e, W, -e), at(b / 2, W, b / 2), meet], down: way(1, 0) },
    { wing: 0, corners: [at(long, 0, 0), at(long, a, 0), at(long, a / 2, a / 2)] },
    { wing: 0, corners: [at(-e, -e, -e), at(U, -e, -e), at(U, a / 2, a / 2), top], down: way(0, -1) },
    { wing: 0, corners: [at(U, a + e, -e), valley, meet, top, at(U, a / 2, a / 2)], down: way(0, 1) }
  ]
}

/**
 * The house as SVG parts, seen from an azimuth. `uid` keeps its patterns apart from those of another drawing, and `dial`
 * moves the north out of the way of what stands around the house, in pixels.
 */
export function scene(
  massing: Massing,
  azimuth: number,
  uid: string,
  size: [width: number, height: number],
  dial: [right: number, down: number] = [0, 0],
  /** How far the picture has to reach from the middle of this volume, where others stand with it. */
  least = { radius: 0, top: 0 }
) {
  const { footprint, height, windows, ridge, ridgeAxis, first = 0, guess } = massing
  const orient = polygonArea(footprint) >= 0 ? 1 : -1
  const xs = footprint.map(p => p[0]),
    ys = footprint.map(p => p[1])
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys)
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2
  const plan = (-(massing.rotation ?? 0) * Math.PI) / 180,
    turn = (azimuth * Math.PI) / 180
  const spin = ([x, y]: Point, angle: number): Point => [
    x * Math.cos(angle) - y * Math.sin(angle),
    x * Math.sin(angle) + y * Math.cos(angle)
  ]
  // Plan about its centre, then the whole site to the viewing azimuth. Larger view y is farther away.
  const toView = ([x, y]: Point) => spin(spin([x - cx, y - cy], plan), turn)
  const screen = ([x, y]: Point, z: number): Point => [x, -(z * cosE + y * sinE)]
  const P = (p: Point, z: number) => screen(toView(p), z)
  const viewNormal = (n: Point) => spin(spin(n, plan), turn)
  const shadeOf = (n: Point) => clamp((0.45 - (n[0] * LIGHT[0] + n[1] * LIGHT[1])) / 0.85, 0, 1)
  const ground = -PLINTH_DEPTH

  const groups: Part[] = [],
    layers: (SVGElement & { parts?: Point[][] })[] = []
  const group = (id: string, kind: string) => {
    const node = s('g', { class: 'el ' + kind, 'data-id': id }) as Part
    node.parts = []
    groups.push(node)
    return node
  }
  const face = (node: Part, points: Point[], kind = 'face') => {
    node.append(s('path', { class: kind, d: path(points) }))
    node.parts.push(points)
  }
  const shade = (node: Part, points: Point[], amount: number) => {
    if (amount > 0.04)
      node.append(s('path.shade', { d: path(points), fill: `url(#${uid}-hatch)`, opacity: amount.toFixed(2) }))
  }
  const ring = (node: Part) => node.append(s('path.ring', { d: node.parts.map(path).join('') }))

  // Vertical faces of an extruded polygon between two heights, keyed for sorting.
  const sides = (points: Point[], zLow: number, zHigh: number) =>
    points
      .map((a, i): Side => {
        const b = points[(i + 1) % points.length]
        const n = viewNormal(normal(a, b, orient))
        const va = toView(a),
          vb = toView(b)
        return {
          a,
          b,
          i,
          n,
          seg: [va, vb],
          depth: (va[1] + vb[1]) / 2,
          facing: n[1] < -1e-9,
          points: [P(a, zLow), P(b, zLow), P(b, zHigh), P(a, zHigh)]
        }
      })
      .filter(side => side.facing)

  // Roof outline in plan with the height of each corner, used for the extent and the cast shadow.
  let roofCorners: Corner[]
  const planes = ridge !== undefined && footprint.length > 4 ? overWings(footprint, height, massing.pitch!) : undefined,
    gabled = ridge !== undefined && !planes
  const across = ridgeAxis === 'x' ? 1 : 0 // the plan axis that slopes
  const flatRoof = offset(footprint, EAVES, orient)
  const roofTop = height + SLAB
  const halfSpan = across ? (y1 - y0) / 2 : (x1 - x0) / 2
  const rise = gabled ? ridge - height : 0
  const eavesZ = height - (EAVES * rise) / (halfSpan || 1)
  const uv = (u: number, w: number): Point => (across ? [u, w] : [w, u])
  const [u0, u1] = across ? [x0, x1] : [y0, y1],
    [w0, w1] = across ? [y0, y1] : [x0, x1],
    wm = (w0 + w1) / 2
  if (gabled) {
    roofCorners = [
      [uv(u0 - VERGE, w0 - EAVES), eavesZ],
      [uv(u1 + VERGE, w0 - EAVES), eavesZ],
      [uv(u1 + VERGE, wm), ridge],
      [uv(u1 + VERGE, w1 + EAVES), eavesZ],
      [uv(u0 - VERGE, w1 + EAVES), eavesZ],
      [uv(u0 - VERGE, wm), ridge]
    ]
  } else if (planes) roofCorners = planes.flatMap(plane => plane.corners)
  else roofCorners = flatRoof.map((p): Corner => [p, height])

  /** How far back in the view a block stands. */
  const back = ({ outline }: Block) => Math.max(...outline.map(p => toView(p)[1]))
  /** What stands out of the wall at a window: its faces that look this way, and its top. */
  const putBlock = (node: SVGElement, { outline, low, high }: Block) => {
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length]
      if (viewNormal(normal(p, q, 1))[1] >= 0) return
      node.append(s('path.trim', { d: path([P(p, low), P(q, low), P(q, high), P(p, high)]) }))
    })
    node.append(s('path.trim', { d: path(outline.map(p => P(p, high))) }))
  }

  // A frame that does not change with the azimuth, so the house turns in place.
  const plinth = offset(footprint, PLINTH, orient)
  const radius = Math.max(
    least.radius,
    // What stands out over the windows.
    ...windows
      .flatMap(bay => {
        const [a, b] = [footprint[bay.edge - first], footprint[(bay.edge - first + 1) % footprint.length]]
        return bay.shades && a && b ? blocksOf(bay, a, b, normal(a, b, orient)) : []
      })
      .flatMap(({ outline }) => outline.map(p => Math.hypot(p[0] - cx, p[1] - cy))),
    ...[...plinth, ...roofCorners.map(c => c[0])].map(p => Math.hypot(p[0] - cx, p[1] - cy))
  )
  const top = Math.max(least.top, ridge === undefined ? roofTop : ridge + SLAB)
  const reach = Math.max(radius, radius + CAST[0] * (top - ground) * 0.75)
  const minX = -reach - 0.3,
    maxX = reach + 0.3
  const minY = -(top * cosE + radius * sinE) - 0.5,
    maxY = -ground * cosE + radius * sinE + 0.5
  const width = maxX - minX
  const unit = width / 470 // about one screen pixel at the drawing's usual width

  // Shadows on the ground: one cast to the back right, one soft contact shadow under the plinth.
  const castPoint = (p: Point, z: number) => {
    const [x, y] = toView(p)
    return screen([x + CAST[0] * (z - ground), y + CAST[1] * (z - ground)], ground)
  }
  const cast = s('g.cast', { filter: `url(#${uid}-soft)` })
  footprint.forEach((a, i) => {
    const b = footprint[(i + 1) % footprint.length]
    cast.append(
      s('path', { d: path([castPoint(a, ground), castPoint(b, ground), castPoint(b, height), castPoint(a, height)]) })
    )
  })
  if (gabled) {
    const [e0, e1, r1, f1, f0, r0] = roofCorners
    for (const slope of [
      [e0, e1, r1, r0],
      [f0, f1, r1, r0]
    ])
      cast.append(s('path', { d: path(slope.map(([p, z]) => castPoint(p, z + SLAB))) }))
  } else if (planes)
    for (const { corners } of planes)
      cast.append(s('path', { d: path(corners.map(([p, z]) => castPoint(p, z + SLAB))) }))
  else cast.append(s('path', { d: path(flatRoof.map(p => castPoint(p, roofTop))) }))
  const contact = s('path.contact', {
    d: path(offset(footprint, PLINTH + 0.12, orient).map(p => P(p, ground))),
    filter: `url(#${uid}-blur)`
  })
  layers.push(cast, contact)

  // Ground floor: the plinth's visible sides, then its top.
  const floor = group('floor', 'floor')
  for (const side of order(sides(plinth, ground, 0))) {
    face(floor, side.points)
    shade(floor, side.points, shadeOf(side.n))
  }
  face(
    floor,
    plinth.map(p => P(p, 0))
  )
  ring(floor)
  layers.push(floor)

  /** The soil against a wall: its top and its slope, with the end that is seen. */
  const bank = (i: number) => {
    for (const { from, to, height: high } of (massing.soil ?? []).filter(item => item.edge === first + i)) {
      const a = footprint[i],
        b = footprint[(i + 1) % footprint.length],
        length = Math.hypot(b[0] - a[0], b[1] - a[1]),
        out = normal(a, b, orient),
        spot = (u: number, v: number, z: number) => {
          const [x, y] = lerp(a, b, u / length)
          return P([x + out[0] * v, y + out[1] * v], z)
        },
        reach = BANK + high - ground,
        [n, t] = [viewNormal(out), viewNormal([(b[0] - a[0]) / length, (b[1] - a[1]) / length])],
        node = s('g.soil'),
        put = (points: Point[], amount: number) => {
          node.append(s('path.bank', { d: path(points) }))
          shade(node as Part, points, amount)
        },
        end = (u: number) => [spot(u, 0, ground), spot(u, 0, high), spot(u, BANK, high), spot(u, reach, ground)]
      if (t[1] > 1e-9) put(end(from), shadeOf([-t[0], -t[1]]))
      if (t[1] < -1e-9) put(end(to), shadeOf(t))
      put([spot(from, 0, high), spot(to, 0, high), spot(to, BANK, high), spot(from, BANK, high)], 0)
      // At this elevation a slope of one in one is seen unless it falls straight away from the viewer.
      if (sinE - n[1] * cosE > 0)
        put(
          [spot(from, BANK, high), spot(to, BANK, high), spot(to, reach, ground), spot(from, reach, ground)],
          shadeOf(n) * 0.5
        )
      layers.push(node)
    }
  }
  // Behind the house first.
  footprint.forEach((a, i) => {
    if (viewNormal(normal(a, footprint[(i + 1) % footprint.length], orient))[1] >= -1e-9) bank(i)
  })
  // Walls, each followed by its windows.
  const gableEnd = (a: Point, b: Point) =>
    gabled && (across ? Math.abs(b[1] - a[1]) > 1e-9 : Math.abs(b[0] - a[0]) > 1e-9)
  for (const side of order(sides(footprint, 0, height))) {
    const { a, b, i, n } = side
    const span = massing.joinedSpan?.get(first + i),
      reach = Math.hypot(b[0] - a[0], b[1] - a[1]),
      part = span && ([Math.max(0, span[0]), Math.min(reach, span[1])] as const)
    if (massing.joined?.includes(first + i) && !part) {
      // A wall against a heated neighbour loses nothing: it stays neutral and is not selectable.
      const peak: Corner[] = gableEnd(a, b) ? [[lerp(a, b, 0.5), ridge!]] : []
      layers.push(
        s(
          'g.neutral',
          { 'data-edge': first + i },
          s('path.unheated', {
            d: path(([[a, 0], [b, 0], [b, height], ...peak, [a, height]] as Corner[]).map(([p, z]) => P(p, z)))
          })
        )
      )
      continue
    }
    const wall = group('wall:' + (first + i), 'wall' + (guess?.walls?.has(first + i) ? ' guess' : ''))
    wall.dataset.edge = String(first + i)
    const peak: Corner | undefined = gableEnd(a, b) ? [lerp(a, b, 0.5), ridge!] : undefined
    const outline = [P(a, 0), P(b, 0), P(b, height), ...(peak && !massing.attic ? [P(...peak)] : []), P(a, height)]
    face(wall, outline)
    // Above an unheated attic the gable is not a loss surface. It stays neutral and is not selectable.
    const attic = peak && massing.attic ? [P(a, height), P(b, height), P(...peak)] : undefined
    if (attic) wall.append(s('path.unheated', { d: path(attic) }))
    const amount = shadeOf(n)
    shade(wall, [...outline.slice(0, 3), ...(attic ? [attic[2]] : []), outline.at(-1)!], amount)
    // The shadow of the eaves along the top of the wall.
    if (amount < 0.6) {
      const edge: Corner[] = peak
        ? [[a, height], peak, [b, height]]
        : [
            [a, height],
            [b, height]
          ]
      const band = [...edge.map(([p, z]) => P(p, z)), ...edge.reverse().map(([p, z]) => P(p, z - 0.5))]
      shade(wall, band, 0.85 - amount)
    }
    for (const z of massing.floors ?? []) wall.append(s('path.course', { d: line([P(a, z), P(b, z)]) }))
    ring(wall)
    layers.push(wall)

    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    // A joined house that ends before this one leaves a part of the wall outdoors. The rest is neutral, as above.
    if (part) {
      const top = (at: number): Corner => [
          lerp(a, b, at / length),
          peak && !massing.attic ? height + (ridge! - height) * (1 - Math.abs((2 * at) / length - 1)) : height
        ],
        middle = peak && !massing.attic && part[0] < length / 2 && part[1] > length / 2 ? [top(length / 2)] : [],
        foot = part.map((at): Corner => [lerp(a, b, at / length), 0]),
        covered = [...foot, top(part[1]), ...middle, top(part[0])]
      layers.push(s('g.neutral', s('path.unheated', { d: path(covered.map(([p, z]) => P(p, z))) })))
    }
    const out = normal(a, b, orient)
    const inset = (p: Point): Point => [p[0] - out[0] * REVEAL, p[1] - out[1] * REVEAL]
    for (const bay of windows.filter(item => item.edge === first + i)) {
      const p0 = lerp(a, b, bay.start / length),
        p1 = lerp(a, b, (bay.start + bay.width) / length)
      const zLow = bay.sill,
        zHigh = bay.sill + bay.height
      const opening = [P(p0, zLow), P(p1, zLow), P(p1, zHigh), P(p0, zHigh)]
      const g0 = inset(p0),
        g1 = inset(p1)
      const pane = [P(g0, zLow), P(g1, zLow), P(g1, zHigh), P(g0, zHigh)]
      const node = group('window:' + bay.index, 'window' + (guess?.windows?.has(bay.index) ? ' guess' : ''))
      const clip = `${uid}-bay-${bay.index}`
      node.append(s('clipPath', { id: clip }, s('path', { d: path(opening) })))
      node.append(s('path.reveal', { d: path(opening) }))
      // The glass sits back in the opening, framed, with one leaf per metre or so.
      const leaves = clamp(Math.round(bay.width / 0.95), 1, 4)
      const bars = Array.from({ length: leaves - 1 }, (_, k) => {
        const p = lerp(g0, g1, (k + 1) / leaves)
        return line([P(p, zLow), P(p, zHigh)])
      })
      node.append(
        s(
          'g',
          { 'clip-path': `url(#${clip})` },
          s('path.face.glass', { d: path(pane) }),
          s('path.frame', { d: path(pane) + bars.join('') })
        )
      )
      if (massing.shutters) {
        // Its first slats, a little in front of the glass: with them the house has shutters, without them it has none.
        const front = (p: Point): Point => [p[0] - out[0] * 0.05, p[1] - out[1] * 0.05],
          [s0, s1] = [front(p0), front(p1)],
          low = zHigh - Math.min(SHUTTER, bay.height / 3)
        node.append(
          s(
            'g',
            { 'clip-path': `url(#${clip})` },
            s('path.trim.shutter', { d: path([P(s0, low), P(s1, low), P(s1, zHigh), P(s0, zHigh)]) }),
            s('path.course', {
              d: [1, 2]
                .map(k => line([P(s0, low + ((zHigh - low) * k) / 3), P(s1, low + ((zHigh - low) * k) / 3)]))
                .join('')
            })
          )
        )
      }
      node.parts.push(opening)
      if (bay.sill > 0.3) {
        const dir: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
        const s0: Point = [p0[0] - dir[0] * 0.06, p0[1] - dir[1] * 0.06],
          s1: Point = [p1[0] + dir[0] * 0.06, p1[1] + dir[1] * 0.06]
        const lip = (p: Point): Point => [p[0] + out[0] * 0.06, p[1] + out[1] * 0.06]
        node.append(s('path.trim.sill', { d: path([P(s0, zLow), P(s1, zLow), P(lip(s1), zLow), P(lip(s0), zLow)]) }))
      }
      for (const block of blocksOf(bay, a, b, out).toSorted(
        (p, q) => p.low + p.high - q.low - q.high || back(q) - back(p)
      ))
        putBlock(node, block)
      ring(node)
      layers.push(node)
    }
    bank(i)
  }

  const roofKind = guess?.roof ? 'roof guess' : 'roof'
  const drawPlanes = (list: Plane[]) => {
    const { corner, ends, widths } = wingsOf(footprint),
      wide = widths[0] >= widths[1] ? 0 : 1,
      far = (wing: 0 | 1) => {
        const axis = wing ? 1 - wide : wide
        return toView(axis ? [corner[0], ends[1]] : [ends[0], corner[1]])[1]
      },
      depth = ({ corners }: Plane) => corners.reduce((sum, [p]) => sum + toView(p)[1], 0) / corners.length
    /** The way out at the end of a wing, seen in the view. */
    const away = (p: Point, q: Point) =>
      viewNormal(p[0] === q[0] ? [Math.sign(p[0] - corner[0]), 0] : [0, Math.sign(p[1] - corner[1])])
    // The wing behind is drawn first. In each one its gable, then the slopes that lie over it.
    const sorted = list.toSorted(
      (p, q) => far(q.wing) - far(p.wing) || Number(Boolean(p.down)) - Number(Boolean(q.down)) || depth(q) - depth(p)
    )
    for (const plane of sorted) {
      const { corners, down } = plane
      if (!down) {
        const n = away(corners[0][0], corners[1][0]),
          node = s('g.neutral') as Part
        if (n[1] >= 0) continue
        const outline = corners.map(([p, z]) => P(p, z))
        node.append(s('path.unheated', { d: path(outline) }))
        shade(node, outline, shadeOf(n))
        layers.push(node)
        continue
      }
      const roof = group('roof:' + list.filter(item => item.down).indexOf(plane), roofKind),
        outward = viewNormal(down),
        pitch = Math.atan(massing.pitch!),
        lifted = corners.map(([p, z]) => P(p, z + SLAB)),
        dropped = corners.map(([p, z]) => P(p, z)),
        low = Math.min(...corners.map(([, z]) => z))
      // Of a slope that is turned away only its thickness along the verge is seen.
      if (Math.cos(pitch) * sinE - outward[1] * Math.sin(pitch) * cosE > 0) face(roof, lifted)
      corners.forEach(([p, z], i) => {
        const j = (i + 1) % corners.length,
          [q, zq] = corners[j],
          eaves = z === low && zq === low,
          verge = end(p) && end(q)
        if (!eaves && !verge) return
        const out = eaves ? outward : away(p, q)
        if (out[1] >= 0) return
        const edge = [dropped[i], dropped[j], lifted[j], lifted[i]]
        roof.append(s('path.trim', { d: path(edge) }))
        roof.parts.push(edge)
      })
      ring(roof)
      layers.push(roof)
    }
    /** Beyond the end of a wing, where the roof stops in a verge. */
    function end([x, y]: Point) {
      return Math.abs(Math.abs(x - ends[0]) - VERGE) < 1e-6 && (x - ends[0]) * (ends[0] - corner[0]) > 0
        ? true
        : Math.abs(Math.abs(y - ends[1]) - VERGE) < 1e-6 && (y - ends[1]) * (ends[1] - corner[1]) > 0
    }
  }
  // Roof slab: edge faces, then the top. Nothing stands above it, so it is always drawn last.
  if (planes) drawPlanes(planes)
  else if (!gabled) {
    const roof = group('roof', roofKind)
    for (const side of order(sides(flatRoof, height, roofTop))) {
      roof.append(s('path.trim', { d: path(side.points) }))
      shade(roof, side.points, shadeOf(side.n) * 0.7)
      roof.parts.push(side.points)
    }
    const surface = flatRoof.map(p => P(p, roofTop))
    face(roof, surface)
    // A hairline where the membrane turns up the edge, so the slab reads as a roof and not a lid.
    roof.append(s('path.course', { d: path(offset(flatRoof, -0.28, orient).map(p => P(p, roofTop))) }))
    ring(roof)
    layers.push(roof)
  } else {
    const pitch = Math.atan2(rise, halfSpan),
      skylights = massing.skylights ?? []
    const slopeOf = ({ edge }: Skylight) => (footprint[edge][across] + footprint[(edge + 1) % footprint.length][across] < 2 * wm ? 0 : 1) // prettier-ignore
    /** A window in the plane of the roof, a little above the tiles. */
    const skylight = ({ index, edge, start, width: wide, from, to }: Skylight) => {
      const [a, b] = [footprint[edge], footprint[(edge + 1) % footprint.length]],
        length = Math.hypot(b[0] - a[0], b[1] - a[1]),
        out = normal(a, b, orient),
        // Metres along the wall below, and from it into the house.
        at = (u: number, v: number, over = 0.06) => {
          const [x, y] = lerp(a, b, u / length)
          return P([x - out[0] * v, y - out[1] * v], height + (v * rise) / halfSpan + SLAB + over)
        },
        box = (grow: number, end = to, over?: number) =>
          [
            [start - grow, from - grow],
            [start + wide + grow, from - grow],
            [start + wide + grow, end + grow],
            [start - grow, end + grow]
          ].map(([u, v]) => at(u, v, over)),
        node = group('window:' + index, 'window' + (guess?.windows?.has(index) ? ' guess' : '')),
        rail = to - (to - from) / 4
      node.append(
        s('path.reveal', { d: path(box(0.07)) }),
        s('path.face.glass', { d: path(box(0)) }),
        s('path.frame', { d: path(box(0)) })
      )
      if (massing.shutters)
        node.append(s('path.trim.shutter', { d: path([at(start, rail), at(start + wide, rail), at(start + wide, to), at(start, to)]) })) // prettier-ignore
      node.parts.push(box(0.07))
      ring(node)
      return node
    }
    const slopes = [
      [w0 - EAVES, -1],
      [w1 + EAVES, 1]
    ]
      .map(([we, sign], index) => {
        const outward = viewNormal(across ? [0, sign] : [sign, 0])
        const corner = (u: number, w: number, z: number): Corner => [uv(u, w), z]
        const eaves = [corner(u0 - VERGE, we, eavesZ), corner(u1 + VERGE, we, eavesZ)]
        const crest = [corner(u1 + VERGE, wm, ridge), corner(u0 - VERGE, wm, ridge)]
        const lift = ([p, z]: Corner) => P(p, z + SLAB),
          drop = ([p, z]: Corner) => P(p, z)
        const surface = [...eaves, ...crest].map(lift)
        // Seen when the slope's normal points towards the viewer, who looks down at the elevation angle.
        const visible = Math.cos(pitch) * sinE - outward[1] * Math.sin(pitch) * cosE > 0
        const edges: Point[][] = []
        if (outward[1] < 0) edges.push([drop(eaves[0]), drop(eaves[1]), lift(eaves[1]), lift(eaves[0])])
        const end = viewNormal(across ? [1, 0] : [0, 1])
        for (const [sign, e, c] of [
          [1, eaves[1], crest[0]],
          [-1, eaves[0], crest[1]]
        ] as const)
          if (sign * end[1] < 0) edges.push([drop(e), drop(c), lift(c), lift(e)])
        // Faint courses of tiles, parallel to the eaves.
        const courses = Array.from({ length: Math.floor((EAVES + halfSpan) / 0.42) }, (_, k) => {
          const t = ((k + 1) * 0.42) / (EAVES + halfSpan)
          return line([lerp(surface[0], surface[3], t), lerp(surface[1], surface[2], t)])
        }).join('')
        return { index, surface, edges, visible, courses, depth: toView(eaves[0][0])[1] + toView(eaves[1][0])[1] }
      })
      .sort((p, q) => q.depth - p.depth)
    for (const slope of slopes) {
      const roof = group('roof:' + slope.index, roofKind)
      for (const points of slope.edges) {
        roof.append(s('path.trim', { d: path(points) }))
        roof.parts.push(points)
      }
      if (slope.visible) {
        face(roof, slope.surface)
        roof.append(s('path.course.tiles', { d: slope.courses }))
      }
      ring(roof)
      layers.push(roof)
      if (slope.visible) for (const item of skylights) if (slopeOf(item) === slope.index) layers.push(skylight(item))
    }
  }

  // North on a small dial in the corner, turning with the site. It has one size on the screen, whatever the house.
  const px = Math.max(width / size[0], (maxY - minY) / size[1]),
    r = 17 * px
  const centre = [minX + r + (12 + dial[0]) * px, maxY - r * sinE - (11 - dial[1]) * px]
  const north = spin([0, 1], turn)
  const at = (along: number, side: number): Point => [
    centre[0] + (north[0] * along + north[1] * side) * r,
    centre[1] - (north[1] * along - north[0] * side) * r * sinE
  ]
  layers.push(
    s(
      'g.compass',
      { 'aria-hidden': 'true' },
      s('ellipse', { cx: centre[0], cy: centre[1], rx: r, ry: r * sinE }),
      s('path.needle', { d: path([at(1, 0), at(0, 0.22), at(-0.55, 0), at(0, -0.22)]) }),
      s('path.tip', { d: path([at(1, 0), at(0, 0.22), at(0, -0.22)]) }),
      s(
        'text',
        {
          x: at(1.55, 0)[0],
          y: at(1.55, 0)[1] + 4 * px,
          'text-anchor': 'middle',
          style: { 'font-size': 12 * px + 'px' }
        },
        'N'
      )
    )
  )

  const defs = s(
    'defs',
    s(
      'pattern',
      { id: `${uid}-hatch`, patternUnits: 'userSpaceOnUse', width: 2.8 * unit, height: 10 * unit },
      s('rect', { x: 0, y: 0, width: 0.75 * unit, height: 10 * unit })
    ),
    s(
      'filter',
      { id: `${uid}-soft`, x: '-20%', y: '-20%', width: '140%', height: '140%' },
      s('feGaussianBlur', { stdDeviation: 0.09 })
    ),
    s(
      'filter',
      { id: `${uid}-blur`, x: '-20%', y: '-20%', width: '140%', height: '140%' },
      s('feGaussianBlur', { stdDeviation: 0.16 })
    )
  )
  // A slope turned away from the viewer leaves nothing to select.
  const drawn = layers.filter(node => !node.parts || node.parts.length)
  return {
    viewBox: [minX, minY, width, maxY - minY].map(v => v.toFixed(3)).join(' '),
    nodes: [defs, ...drawn],
    groups: groups.filter(node => node.parts.length)
  }
}
