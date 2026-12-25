// From drawn walls to the outline of a house. The sheet is cut into fields along the faces of the walls. What the outside
// cannot reach is inside, so that inner walls need no recognising. Then the rectangle or the L that differs least from it is
// taken, and how much it differs is kept, to be said.
import { cm, next } from './plan-house.ts'
import type { XY } from './plan-house.ts'
import type { HomeWall } from './plan-import-home.ts'

/** Walls that miss each other by this much or less are taken to meet, in metres. A choice of ours. */
export const joinM = 0.3
/** A wall this near to a right angle is drawn at one, in degrees. */
const straightDeg = 2
/** The widest field. Smaller ones follow the faces of the walls. */
const fieldM = 0.25
const mostFields = 600_000,
  mostParts = 3000

/** A straight piece of a wall: its centre line, and how far it goes on beyond both ends. */
interface Part {
  a: XY
  b: XY
  thick: number
  before: number
  after: number
}
const minus = ([a, b]: XY, [c, d]: XY): XY => [a - c, b - d]
const dot = ([a, b]: XY, [c, d]: XY) => a * c + b * d
const cross = ([a, b]: XY, [c, d]: XY) => a * d - b * c
const spanOf = ({ a, b }: Pick<Part, 'a' | 'b'>) => Math.hypot(b[0] - a[0], b[1] - a[1])
const wayOf = (part: Pick<Part, 'a' | 'b'>): XY => {
  const long = spanOf(part)
  return [(part.b[0] - part.a[0]) / long, (part.b[1] - part.a[1]) / long]
}
export const turn = ([x, y]: XY, degrees: number): XY => {
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
  return [x * cos - y * sin, x * sin + y * cos]
}
/** An angle between -45° and 45°: what is left of it after quarter turns. */
const offSquare = (degrees: number) => degrees - 90 * Math.round(degrees / 90)

/** How far most of the walls are turned from the sides of the sheet, anticlockwise in degrees. */
export function leaning(walls: readonly HomeWall[]) {
  const all = walls
    .filter(({ line }) => line.length === 2)
    .map(({ line: [a, b] }) => ({
      long: Math.hypot(b[0] - a[0], b[1] - a[1]),
      angle: offSquare((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI)
    }))
  let best = { long: 0, angle: 0 }
  for (const { angle } of all) {
    const near = all.filter(other => Math.abs(offSquare(other.angle - angle)) < 1),
      long = near.reduce((sum, other) => sum + other.long, 0),
      drift = near.reduce((sum, other) => sum + other.long * offSquare(other.angle - angle), 0)
    if (long > best.long + 1e-6) best = { long, angle: offSquare(angle + drift / long) }
  }
  return Math.abs(best.angle) < 0.01 ? 0 : best.angle
}

/** Puts a wall that is nearly level or upright quite so, about its middle. */
function straighten(a: XY, b: XY): [XY, XY] {
  const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
  if (Math.abs(offSquare(angle)) > straightDeg) return [a, b]
  const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  return Math.round(angle / 90) % 2
    ? [
        [x, a[1]],
        [x, b[1]]
      ]
    : [
        [a[0], y],
        [b[0], y]
      ]
}
const isSquare = ({ a, b }: Part) => Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6
function partsOf(walls: readonly HomeWall[], lean: number): Part[] {
  return walls.flatMap(({ line, thick }) => {
    const pts = line.map(point => turn(point, -lean))
    return pts.slice(1).map((end, i): Part => {
      const [a, b] = pts.length === 2 ? straighten(pts[i], end) : [pts[i], end]
      // The pieces of a curve go on a little, so that they leave no slit.
      return { a, b, thick, before: i ? thick / 4 : 0, after: i < pts.length - 2 ? thick / 4 : 0 }
    })
  })
}

/** How far an end has to go on to meet another wall and fill the corner, and the gap that this closes. */
function meeting(at: XY, way: XY, thick: number, other: Part, within: number) {
  const its = wayOf(other),
    long = spanOf(other),
    from = minus(other.a, at),
    slant = cross(way, its)
  if (Math.abs(slant) > 0.3) {
    const on = cross(from, its) / slant,
      along = cross(from, way) / slant,
      past = Math.max(0, -along, along - long) - thick / 2,
      gap = Math.max(0, on - other.thick / 2, past)
    return on > -other.thick / 2 - 0.05 && gap <= within ? { on: Math.max(0, on + other.thick / 2), gap } : undefined
  }
  const gaps = [other.a, other.b].flatMap(end => {
    const to = minus(end, at),
      on = dot(to, way)
    return on > 0 && on <= within && Math.abs(cross(way, to)) < (thick + other.thick) / 2 ? [{ on, gap: on }] : []
  })
  return gaps.sort((p, q) => p.on - q.on)[0]
}
/** Lets the walls meet. Returns how many gaps that closed, and the widest. */
function join(parts: readonly Part[], within: number) {
  const closed = { count: 0, widest: 0 },
    longer = parts.flatMap(part =>
      [false, true].flatMap(atEnd => {
        if (atEnd ? part.after : part.before) return []
        const [x, y] = wayOf(part),
          way: XY = atEnd ? [x, y] : [-x, -y],
          [near] = parts
            .flatMap(other =>
              other === part ? [] : (meeting(atEnd ? part.b : part.a, way, part.thick, other, within) ?? [])
            )
            .sort((p, q) => p.gap - q.gap || q.on - p.on)
        return near ? [{ part, atEnd, ...near }] : []
      })
    )
  for (const { part, atEnd, on, gap } of longer) {
    part[atEnd ? 'after' : 'before'] = on
    if (gap > 0.01) {
      closed.count++
      closed.widest = Math.max(closed.widest, gap)
    }
  }
  return closed
}

// ---- The fields
export interface Fields {
  xs: number[]
  ys: number[]
  /** Lines on which the outline can lie. */
  faces: [x: number[], y: number[]]
  /** Of each field, the thickness of the wall that covers it, or 0. */
  wall: Float32Array
  /** Of each field, the number of the closed space it lies in. 0 is a wall or the open air. */
  space: Int32Array
  /** The area of each closed space. The first is none. */
  areas: number[]
  closed: { count: number; widest: number }
}
const apart = (values: number[]) => {
  const list = values.sort((a, b) => a - b)
  return list.filter((value, i) => !i || value - list[i - 1] > 1e-4)
}
/** The corners of the box round a part. */
function boxed({ a, b, thick, before, after }: Part) {
  const [x, y] = wayOf({ a, b }),
    half = thick / 2,
    pts = [
      [a[0] - x * before, a[1] - y * before],
      [b[0] + x * after, b[1] + y * after]
    ].flatMap(([u, v]) => [
      [u - y * half, v + x * half],
      [u + y * half, v - x * half]
    ])
  return [0, 1].map(axis => [Math.min(...pts.map(p => p[axis])), Math.max(...pts.map(p => p[axis]))])
}
/**
 * The lines of the fields along one axis. Across a slanted wall they lie closer than it is thick: then no step from one field to
 * the next goes through it.
 */
function linesOf(boxes: number[][][], parts: readonly Part[], axis: 0 | 1, extra: readonly number[]) {
  const square = parts.map(isSquare),
    // One lattice for all of them, so that their lines fall together.
    fine = 0.6 * Math.min(...parts.filter((_, i) => !square[i]).map(({ thick }) => Math.max(thick, 0.03))),
    lattice = new Set<number>()
  boxes.forEach((box, i) => {
    if (square[i]) return
    const [from, to] = box[axis]
    for (let k = Math.floor(from / fine); k <= Math.ceil(to / fine) && lattice.size < mostFields; k++) lattice.add(k)
  })
  const faces = apart([
      ...boxes.flatMap((box, i) => (square[i] ? box[axis] : [])),
      ...[...lattice].map(k => k * fine),
      ...extra
    ]),
    [from, to] = [faces[0], faces.at(-1)!],
    step = Math.max(fieldM, (to - from) / 400),
    all = [from - 1, ...faces, to + 1],
    lines = apart(
      all.flatMap((line, i) => {
        const wide = (all[i + 1] ?? line) - line,
          count = Math.max(1, Math.ceil(wide / step))
        return Array.from({ length: count }, (_, k) => line + (wide * k) / count)
      })
    )
  return { lines, faces }
}
const placeIn = (lines: readonly number[], value: number) => {
  let [low, high] = [0, lines.length - 1]
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (lines[middle] <= value) low = middle
    else high = middle
  }
  return low
}
function cover(fields: Fields, part: Part, [[x0, x1], [y0, y1]]: number[][]) {
  const { xs, ys, wall } = fields,
    way = wayOf(part),
    long = spanOf(part),
    wide = xs.length - 1
  for (let j = placeIn(ys, y0); j < ys.length - 1 && ys[j] < y1; j++)
    for (let i = placeIn(xs, x0); i < wide && xs[i] < x1; i++) {
      const to = minus([(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2], part.a),
        on = dot(to, way)
      if (on > -part.before && on < long + part.after && Math.abs(cross(way, to)) < part.thick / 2)
        wall[j * wide + i] = Math.max(wall[j * wide + i], part.thick)
    }
}
/** The fields that can be reached from one of them without crossing what stops. */
function flood(wide: number, count: number, from: number, passes: (k: number) => boolean, visit: (k: number) => void) {
  const left = [from]
  visit(from)
  while (left.length) {
    const k = left.pop()!,
      i = k % wide
    for (const to of [i ? k - 1 : -1, i < wide - 1 ? k + 1 : -1, k - wide, k + wide])
      if (to >= 0 && to < count && passes(to)) {
        visit(to)
        left.push(to)
      }
  }
}
const areaAt = ({ xs, ys }: Pick<Fields, 'xs' | 'ys'>, k: number) => {
  const wide = xs.length - 1,
    [i, j] = [k % wide, Math.floor(k / wide)]
  return (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j])
}
/** Cuts the sheet into fields and finds the closed spaces. Nothing when there are too many walls for that. */
export function fieldsOf(
  walls: readonly HomeWall[],
  lean: number,
  extra: readonly XY[] = [],
  within = joinM
): Fields | undefined {
  const parts = partsOf(walls, lean)
  if (!parts.length || parts.length > mostParts) return
  const closed = join(parts, within),
    boxes = parts.map(boxed),
    [x, y] = ([0, 1] as const).map(axis => linesOf(boxes, parts, axis, extra.map(point => point[axis]))), // prettier-ignore
    [xs, ys] = [x.lines, y.lines],
    [wide, count] = [xs.length - 1, (xs.length - 1) * (ys.length - 1)]
  if (count > mostFields) return
  const fields: Fields = {
    ...{ xs, ys, faces: [x.faces, y.faces], closed },
    ...{ wall: new Float32Array(count), space: new Int32Array(count).fill(-1), areas: [0] }
  }
  parts.forEach((part, i) => cover(fields, part, boxes[i]))
  const { wall, space, areas } = fields,
    fill = (from: number, number: number) => {
      let area = 0
      flood(wide, count, from, k => space[k] < 0 && !wall[k], k => {
        space[k] = number
        area += areaAt(fields, k)
      }) // prettier-ignore
      return area
    }
  fill(0, 0)
  for (let k = 0; k < count; k++) {
    if (space[k] >= 0) continue
    if (wall[k]) space[k] = 0
    else areas.push(fill(k, areas.length))
  }
  return fields
}
/** The number of the field that holds a point, or -1. */
export function fieldAt({ xs, ys }: Fields, [x, y]: XY) {
  if (x <= xs[0] || y <= ys[0] || x >= xs.at(-1)! || y >= ys.at(-1)!) return -1
  return placeIn(ys, y) * (xs.length - 1) + placeIn(xs, x)
}
const isIn = (pts: readonly XY[], [x, y]: XY) =>
  pts.filter(([ax, ay], i) => {
    const [bx, by] = pts[next(i, pts.length)]
    return ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)
  }).length %
    2 ===
  1
/** How much of each closed space, and of the open air, drawn rooms cover together. */
export function coveredSpaces(fields: Fields, ...rooms: readonly (readonly XY[])[]) {
  const { xs, ys, wall, space } = fields,
    wide = xs.length - 1,
    found = new Map<number, number>()
  for (let j = 0; j < ys.length - 1; j++)
    for (let i = 0; i < wide; i++) {
      const k = j * wide + i
      if (wall[k]) continue
      const middle: XY = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2]
      if (!rooms.some(room => isIn(room, middle))) continue
      found.set(space[k], (found.get(space[k]) ?? 0) + areaAt(fields, k))
    }
  return found
}

/** The largest house in the drawing: closed spaces, with the walls round them. */
export interface Body {
  fields: Fields
  holds: Uint8Array
  spaces: Set<number>
  areaM2: number
}
/** Whether a wall field lies round one of the wanted spaces: no further from it than the wall is thick. */
function besides(fields: Fields, k: number, wanted: (k: number) => boolean) {
  const { xs, ys, wall } = fields,
    wide = xs.length - 1,
    reach = wall[k] - 1e-4,
    [i, j] = [k % wide, Math.floor(k / wide)],
    [x, y] = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2]
  for (let v = placeIn(ys, y - reach); v < ys.length - 1 && ys[v] < y + reach; v++)
    for (let u = placeIn(xs, x - reach); u < wide && xs[u] < x + reach; u++) if (wanted(v * wide + u)) return true
  return false
}
export function bodyOf(fields: Fields, without: ReadonlySet<number> = new Set()): Body | undefined {
  const { xs, wall, space } = fields,
    count = wall.length,
    wanted = (k: number) => space[k] > 0 && !without.has(space[k]),
    all = Uint8Array.from(wall, (thick, k) => Number(wanted(k) || (thick > 0 && besides(fields, k, wanted)))),
    seen = new Uint8Array(count)
  let best: Body | undefined
  for (let from = 0; from < count; from++) {
    if (!all[from] || seen[from]) continue
    const body: Body = { fields, holds: new Uint8Array(count), spaces: new Set(), areaM2: 0 }
    flood(xs.length - 1, count, from, k => all[k] === 1 && !seen[k], k => {
      seen[k] = body.holds[k] = 1
      body.areaM2 += areaAt(fields, k)
      if (space[k] > 0) body.spaces.add(space[k])
    }) // prettier-ignore
    if (!best || body.areaM2 > best.areaM2) best = body
  }
  return best
}

// ---- The nearest rectangle or L
type Corner = readonly [right: boolean, back: boolean]
export interface Fit {
  /** The box, and where the missing corner begins. */
  x: [number, number]
  y: [number, number]
  cut?: { corner: Corner; x: number; y: number }
}
export interface Change {
  added: number
  removed: number
}
/** Measures how much a shape differs from the drawn house. */
export function against({ fields: { xs, ys }, holds, areaM2 }: Body) {
  const wide = xs.length,
    sums = new Float64Array(wide * ys.length)
  for (let j = 1; j < ys.length; j++)
    for (let i = 1; i < wide; i++) {
      const area = holds[(j - 1) * (wide - 1) + i - 1] * (xs[i] - xs[i - 1]) * (ys[j] - ys[j - 1])
      sums[j * wide + i] = area + sums[(j - 1) * wide + i] + sums[j * wide + i - 1] - sums[(j - 1) * wide + i - 1]
    }
  // Lines lie on the fields, so that the nearest one is the line itself.
  const spot = (lines: number[], value: number) => {
      const i = placeIn(lines, value)
      return lines[i + 1] - value < value - lines[i] ? i + 1 : i
    },
    inBox = ([x0, x1]: readonly number[], [y0, y1]: readonly number[]) => {
      const [i, k, j, l] = [spot(xs, x0), spot(xs, x1), spot(ys, y0) * wide, spot(ys, y1) * wide]
      return sums[l + k] - sums[j + k] - sums[l + i] + sums[j + i]
    }
  return ({ x, y, cut }: Fit): Change => {
    let shape = (x[1] - x[0]) * (y[1] - y[0]),
      both = inBox(x, y)
    if (cut) {
      const [u, v] = [cut.corner[0] ? [cut.x, x[1]] : [x[0], cut.x], cut.corner[1] ? [cut.y, y[1]] : [y[0], cut.y]]
      shape -= (u[1] - u[0]) * (v[1] - v[0])
      both -= inBox(u, v)
    }
    return { added: Math.max(0, shape - both), removed: Math.max(0, areaM2 - both) }
  }
}
export const sizeOf = ({ added, removed }: Change) => added + removed
/** Moves one line after another to where the shape differs least, until none helps. */
function improve(start: Fit, faces: Fields['faces'], cost: (fit: Fit) => number) {
  let [fit, now] = [start, cost(start)]
  const tries: ((line: number) => Fit)[][] = [
    [
      line => ({ ...fit, x: [line, fit.x[1]] }),
      line => ({ ...fit, x: [fit.x[0], line] }),
      ...(start.cut ? [(line: number) => ({ ...fit, cut: { ...fit.cut!, x: line } })] : [])
    ],
    [
      line => ({ ...fit, y: [line, fit.y[1]] }),
      line => ({ ...fit, y: [fit.y[0], line] }),
      ...(start.cut ? [(line: number) => ({ ...fit, cut: { ...fit.cut!, y: line } })] : [])
    ]
  ]
  for (let round = 0; round < 12; round++) {
    const before = now
    tries.forEach((list, axis) => {
      for (const make of list)
        for (const line of faces[axis]) {
          const other = make(line)
          if (!stands(other)) continue
          const its = cost(other)
          if (its < now - 1e-6) [fit, now] = [other, its]
        }
    })
    if (now >= before - 1e-6) break
  }
  return fit
}
/** A shape with a width and a depth, and a missing corner inside it. */
const stands = ({ x, y, cut }: Fit) =>
  x[1] - x[0] > 0.5 &&
  y[1] - y[0] > 0.5 &&
  (!cut || (cut.x > x[0] + 0.3 && cut.x < x[1] - 0.3 && cut.y > y[0] + 0.3 && cut.y < y[1] - 0.3))
/** The least that a missing corner has to explain, in m². Below it the rectangle is taken. */
const worthM2 = 0.5
/** Enough lines to begin from. The search goes on over all of them. */
const some = (lines: number[]) => lines.filter((_, i) => i % Math.ceil(lines.length / 80) === 0)
export function fitOf(body: Body): { fit: Fit; change: Change } {
  const { faces, xs, ys } = body.fields,
    coarse = faces.map(some),
    measure = against(body),
    cost = (fit: Fit) => sizeOf(measure(fit)),
    wide = xs.length - 1,
    box = [Infinity, -Infinity, Infinity, -Infinity]
  body.holds.forEach((held, k) => {
    if (!held) return
    const [i, j] = [k % wide, Math.floor(k / wide)]
    box[0] = Math.min(box[0], xs[i])
    box[1] = Math.max(box[1], xs[i + 1])
    box[2] = Math.min(box[2], ys[j])
    box[3] = Math.max(box[3], ys[j + 1])
  })
  const whole: Fit = { x: [box[0], box[1]], y: [box[2], box[3]] },
    plain = improve(whole, faces, cost)
  let best = plain
  for (const start of [whole, plain])
    for (const right of [false, true])
      for (const back of [false, true]) {
        let first: Fit | undefined,
          least = Infinity
        for (const x of coarse[0])
          for (const y of coarse[1]) {
            const fit: Fit = { ...start, cut: { corner: [right, back], x, y } }
            if (!stands(fit)) continue
            const its = cost(fit)
            if (its < least) [first, least] = [fit, its]
          }
        if (!first) continue
        const fit = improve(first, faces, cost)
        if (cost(fit) < cost(best) - (best.cut ? 1e-6 : worthM2)) best = fit
      }
  return { fit: best, change: measure(best) }
}
/** The corners of a fit, counterclockwise from the left end of the front. */
export function cornersOfFit({ x: [x0, x1], y: [y0, y1], cut }: Fit): XY[] {
  const all: { corner: Corner; at: XY }[] = [
    { corner: [false, false], at: [x0, y0] },
    { corner: [true, false], at: [x1, y0] },
    { corner: [true, true], at: [x1, y1] },
    { corner: [false, true], at: [x0, y1] }
  ]
  return all.flatMap(({ corner, at }): XY[] => {
    if (!cut || cut.corner[0] !== corner[0] || cut.corner[1] !== corner[1]) return [at]
    const [level, upright]: XY[] = [
        [cut.x, at[1]],
        [at[0], cut.y]
      ],
      hollow: XY = [cut.x, cut.y]
    // The front right and back left corners are reached along a level wall.
    return corner[0] !== corner[1] ? [level, hollow, upright] : [upright, hollow, level]
  })
}
export const rounded = (pts: readonly XY[], [x0, y0]: XY): XY[] => pts.map(([x, y]) => [cm(x - x0), cm(y - y0)])
/** The walls of a shape that stand where the drawing has them, from corner to corner. */
export function asDrawn({ fields, holds }: Body, fit: Fit): boolean[] {
  const pts = cornersOfFit(fit),
    near = 0.04,
    held = (x: number, y: number) => {
      const k = fieldAt(fields, [x, y])
      return k >= 0 && Boolean(holds[k])
    },
    way = (i: number): XY => {
      const [[ax, ay], [bx, by]] = [pts[i], pts[next(i, pts.length)]]
      return [Math.sign(bx - ax), Math.sign(by - ay)]
    }
  return pts.map(([ax, ay], i) => {
    const [bx, by] = pts[next(i, pts.length)],
      [tx, ty] = way(i),
      long = Math.abs(bx - ax) + Math.abs(by - ay),
      // Just inside the line and just outside it. Outside is to the right of the way round.
      along = (on: number, out: number) => held(ax + tx * on + ty * out, ay + ty * on - tx * out),
      [before, after] = [way((i + pts.length - 1) % pts.length), way(next(i, pts.length))],
      leftTurn = (a: XY, b: XY) => a[0] * b[1] - a[1] * b[0] > 0,
      steps = Math.max(2, Math.ceil(long / 0.1))
    for (let step = 0; step <= steps; step++) {
      const on = near + ((long - 2 * near) * step) / steps
      if (!along(on, -near) || along(on, near)) return false
    }
    // It ends where the plan has its corners.
    return (
      !(leftTurn(before, [tx, ty]) && along(-near, -near)) && !(leftTurn([tx, ty], after) && along(long + near, -near))
    )
  })
}
