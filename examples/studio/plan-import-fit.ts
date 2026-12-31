// The plan that is nearest to a drawn house. It begins as the exact outline of what the walls close. Walls go out of it as long as
// that changes less than they are worth, and until the page can calculate it. How much it differs is kept, to be said.
import { areaOf, boxOf, closest, cm, narrowest, next, prev } from './plan-house.ts'
import { fieldAt, placeIn, slantedWalls } from './plan-import-outline.ts'
import type { XY } from './plan-house.ts'
import type { Body } from './plan-import-outline.ts'

/** Corners counterclockwise from the left end of the lowest wall, in the coordinates of the sheet. */
export type Points = readonly XY[]
export interface Change {
  added: number
  removed: number
}
export const sizeOf = ({ added, removed }: Change) => added + removed
/** What a step in the outline has to explain, in m². Below it the outline goes straight on. A choice of ours. */
const worthM2 = 0.1
/** The same where walls stand at no right angle: a slanted wall becomes a few steps, and not many. */
const worthSlantedM2 = 1
/** From here on every way to take walls out is weighed. Before that the smallest steps go first. */
const fewWalls = 40
const mostTries = 400

// ---- Measuring
/** Measures how much an outline differs from the drawn house. */
export function against({ fields: { xs, ys }, holds, areaM2 }: Body) {
  const wide = xs.length,
    sums = new Float64Array(wide * ys.length)
  for (let j = 1; j < ys.length; j++)
    for (let i = 1; i < wide; i++) {
      const area = holds[(j - 1) * (wide - 1) + i - 1] * (xs[i] - xs[i - 1]) * (ys[j] - ys[j - 1])
      sums[j * wide + i] = area + sums[(j - 1) * wide + i] + sums[j * wide + i - 1] - sums[(j - 1) * wide + i - 1]
    }
  // How far a value is between two lines. A field is all house or none of it, so what lies before that place follows exactly.
  const spot = (lines: readonly number[], value: number) => {
      const i = placeIn(lines, value)
      return { i, part: Math.min(1, Math.max(0, (value - lines[i]) / (lines[i + 1] - lines[i]))) }
    },
    before = ([x, y]: XY) => {
      const { i, part: u } = spot(xs, x),
        { i: j, part: v } = spot(ys, y),
        k = j * wide + i
      return (1 - v) * ((1 - u) * sums[k] + u * sums[k + 1]) + v * ((1 - u) * sums[k + wide] + u * sums[k + wide + 1])
    }
  return (pts: Points): Change => {
    // Below a wall that runs to the left lies house, and below one that runs to the right what is no house.
    const both = pts.reduce((sum, p, i) => {
      const q = pts[next(i, pts.length)]
      return p[1] === q[1] ? sum + before(p) - before(q) : sum
    }, 0)
    return { added: Math.max(0, areaOf(pts) - both), removed: Math.max(0, areaM2 - both) }
  }
}

// ---- Outlines
const same = (a: XY, b: XY) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6
/** Without the corners at which it does not turn, or turns back. */
function turning(list: Points): XY[] {
  const pts = [...list]
  for (let i = 0; i < pts.length && pts.length > 3; i++) {
    const [a, p, b] = [pts[prev(i, pts.length)], pts[i], pts[next(i, pts.length)]],
      on = [0, 1].some(axis => Math.abs(a[axis] - p[axis]) < 1e-6 && Math.abs(p[axis] - b[axis]) < 1e-6)
    if (!on && !same(p, b)) continue
    pts.splice(i, 1)
    i = Math.max(-1, i - 3)
  }
  return pts
}
function fromFront(pts: Points): XY[] {
  const first = pts.reduce((best, [x, y], i) => {
    const [u, v] = pts[best]
    return y < v - 1e-6 || (y < v + 1e-6 && x < u) ? i : best
  }, 0)
  return [...pts.slice(first), ...pts.slice(0, first)]
}
/** The outline of the house along the fields. A court that is closed on every side is filled. */
export function outlineOf({ fields: { xs, ys }, holds }: Body): XY[] {
  const wide = xs.length - 1,
    held = (i: number, j: number) => i >= 0 && j >= 0 && i < wide && j < ys.length - 1 && holds[j * wide + i] === 1,
    start = holds.indexOf(1),
    from = [start % wide, Math.floor(start / wide)],
    ways = [[1, 0], [0, 1], [-1, 0], [0, -1]], // prettier-ignore
    // The fields on the left and on the right of a step from a corner.
    beside = [[[0, 0], [0, -1]], [[-1, 0], [0, 0]], [[-1, -1], [-1, 0]], [[0, -1], [-1, -1]]], // prettier-ignore
    pts: XY[] = []
  let [i, j] = from,
    way = 0
  do {
    pts.push([xs[i], ys[j]])
    i += ways[way][0]
    j += ways[way][1]
    // To the right where it can: two fields that touch at a corner are one house.
    way = [3, 0, 1].map(turn => (way + turn) % 4).find(to => {
      const [[a, b], [c, d]] = beside[to]
      return held(i + a, j + b) && !held(i + c, j + d)
    })! // prettier-ignore
  } while (i !== from[0] || j !== from[1] || way !== 0)
  return fromFront(turning(pts))
}
/** Which coordinate a wall keeps. */
const axisOf = (pts: Points, i: number) => (Math.abs(pts[i][1] - pts[next(i, pts.length)][1]) < 1e-6 ? 1 : 0)
/** Puts a wall on another line. The walls beside it get longer or shorter, or go when nothing is left of them. */
export function slide(pts: Points, i: number, line: number): XY[] {
  const axis = axisOf(pts, i),
    far = next(i, pts.length)
  return pts.map((p, k): XY => (k !== i && k !== far ? p : axis ? [p[0], line] : [line, p[1]]))
}
/** Every way to have fewer walls: one goes to the line of the next but one, and the wall between them goes. */
const fewer = (pts: Points) =>
  pts.length < 5
    ? []
    : pts.flatMap((_, i) => {
        const axis = axisOf(pts, i),
          count = pts.length
        return [pts[prev(i, count)], pts[(i + 2) % count]].map(p => ({ i, line: p[axis] }))
      })
/** Ways to give a narrow wing or a narrow court the width that it needs. */
function wider(pts: Points, thick: number) {
  const outline = { pts: [...pts], thick },
    list: XY[][] = []
  for (const across of ['rooms', 'court'] as const) {
    const least = across === 'rooms' ? narrowest(outline) : 1,
      { far, between } = closest(outline, across)
    if (!between || far >= least - 1e-6) continue
    for (const i of between) {
      const axis = axisOf(pts, i),
        [a, b] = [pts[i], pts[next(i, pts.length)]],
        out = axis ? -Math.sign(b[0] - a[0]) : Math.sign(b[1] - a[1])
      list.push(slide(pts, i, a[axis] + (across === 'rooms' ? out : -out) * (least - far)))
    }
  }
  return list
}

// ---- The search
export interface Wanted {
  /** Whether the page calculates it. */
  works: (pts: Points) => boolean
  thick: number
  /** Where to begin: the outline as drawn, if nothing else. */
  from?: Points
  mostWalls?: number
  /** Lines that a wall may go to as well. */
  lines?: readonly [x: readonly number[], y: readonly number[]]
}
/** Lets the smallest steps go until few walls are left, by the area that each takes or gives. */
function coarser(pts: Points) {
  let now = [...pts]
  while (now.length > fewWalls) {
    const area = ({ i, line }: { i: number; line: number }) => {
        const [a, b] = [now[i], now[next(i, now.length)]]
        return (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])) * Math.abs(line - a[axisOf(now, i)])
      },
      least = fewer(now).reduce((best, one) => (area(one) < area(best) ? one : best)),
      after = turning(slide(now, least.i, least.line))
    if (after.length < 4) break
    now = after
  }
  return now
}
/** Moves one wall after another to the line where the outline differs least. None goes past the next one. */
function improve(
  start: XY[],
  lines: readonly (readonly number[])[],
  cost: (pts: Points) => number,
  works: Wanted['works']
) {
  let [pts, now] = [start, cost(start)]
  for (let round = 0; round < 6; round++) {
    const was = now
    for (let i = 0; i < pts.length; i++) {
      const axis = axisOf(pts, i),
        here = pts[i][axis],
        ends = [pts[prev(i, pts.length)][axis], pts[(i + 2) % pts.length][axis]],
        [low, high] = [Math.max(-Infinity, ...ends.filter(end => end < here)), Math.min(Infinity, ...ends.filter(end => end > here))]
      for (const line of lines[axis]) {
        if (line <= low + 0.05 || line >= high - 0.05) continue
        const other = slide(pts, i, line),
          its = cost(other)
        if (its < now - 1e-6 && works(other)) [pts, now] = [other, its]
      }
    } // prettier-ignore
    if (now > was - 1e-6) break
  }
  return pts
}
/** The outline that differs least from the drawn house, among those that work. Nothing when none was found. */
export function nearest(body: Body, { works, thick, from, mostWalls = 24, lines }: Wanted) {
  const { faces } = body.fields,
    measure = against(body),
    worth = slantedWalls(body).count ? worthSlantedM2 : worthM2,
    differs = (pts: Points) => sizeOf(measure(pts)),
    cost = (pts: Points) => differs(pts) + (worth * pts.length) / 2,
    good = (pts: Points) => pts.length <= mostWalls && works(pts),
    // Enough lines to choose from.
    some = faces.map((list, axis) => [...list.filter((_, i) => i % Math.ceil(list.length / 150) === 0), ...(lines?.[axis] ?? [])]), // prettier-ignore
    weighed = (pts: XY[]) => ({ pts, cost: cost(pts) }),
    ways = (pts: Points, all: boolean) =>
      [
        ...fewer(pts).map(({ i, line }) => slide(pts, i, line)),
        ...(all ? wider(pts, thick) : []),
        ...(all && lines ? pts.flatMap((_, i) => lines[axisOf(pts, i)].map(line => slide(pts, i, line))) : [])
      ]
        .map(turning)
        .filter(list => list.length >= 4 && areaOf(list) > 1)
        .map(weighed)
        .sort((a, b) => a.cost - b.cost)
  let now = weighed(from ? [...from] : improve(coarser(outlineOf(body)), some, differs, () => true))
  while (!from) {
    const [best] = ways(now.pts, false)
    if (!best || best.cost > now.cost - 1e-9) break
    now = weighed(improve(best.pts, some, differs, () => true))
  }
  const left = [now],
    seen = new Set<string>()
  let found: XY[] | undefined
  for (let tries = 0; left.length && tries < mostTries && !found; tries++) {
    const one = left.shift()!,
      key = fromFront(one.pts).map(p => p.map(value => value.toFixed(3)).join()).join(' ') // prettier-ignore
    if (seen.has(key)) continue
    seen.add(key)
    if (good(one.pts)) found = one.pts
    else {
      left.push(...ways(one.pts, true))
      left.sort((a, b) => a.cost - b.cost)
    }
  }
  // Too much is wrong with it to weigh everything: the smallest steps go until it works.
  for (let rest = now.pts; !found && rest.length > 4;) {
    const [best] = ways(rest, false)
    if (!best) break
    rest = best.pts
    if (good(rest)) found = rest
  }
  if (!found) return
  const pts = fromFront(improve(found, some, differs, good))
  return { fit: pts, change: measure(pts) }
}
/** The walls that stand no further from a wall below than this, looking the same way, go right above it. */
export function above(pts: Points, below: Points, least: number) {
  const way = (list: Points, i: number) => {
      const [a, b] = [list[i], list[next(i, list.length)]]
      return [Math.sign(cm(b[0] - a[0])), Math.sign(cm(b[1] - a[1]))]
    },
    box = (list: Points, i: number) => boxOf([list[i], list[next(i, list.length)]])
  let moved = 0,
    now = [...pts]
  pts.forEach((p, i) => {
    const axis = axisOf(pts, i),
      [u, v] = way(pts, i),
      mine = box(pts, i),
      [near] = below
        .flatMap((q, k) => {
          const [s, t] = way(below, k),
            its = box(below, k),
            over = axis ? Math.min(mine.x1, its.x1) - Math.max(mine.x0, its.x0) : Math.min(mine.y1, its.y1) - Math.max(mine.y0, its.y0), // prettier-ignore
            off = Math.abs(q[axis] - p[axis])
          return s === u && t === v && over > 0.05 && off < least ? [{ line: q[axis], off }] : []
        })
        .sort((a, b) => a.off - b.off)
    if (!near) return
    moved = Math.max(moved, near.off)
    now = slide(now, i, near.line)
  })
  return { pts: fromFront(turning(now)), moved }
}
export const rounded = (pts: Points, [x0, y0]: XY): XY[] => pts.map(([x, y]) => [cm(x - x0), cm(y - y0)])
/** How far it is round the house, in metres: as drawn, and along an outline. */
export function roundM(body: Body, pts: Points) {
  const long = (list: Points) =>
    list.reduce((sum, [x, y], i) => {
      const [u, v] = list[next(i, list.length)]
      return sum + Math.abs(u - x) + Math.abs(v - y)
    }, 0)
  return { drawn: long(outlineOf(body)) - slantedWalls(body).longerM, plan: long(pts) }
}
/** The area of a court that is closed on every side, which a plan cannot have. */
export const courtM2 = (body: Body) => areaOf(outlineOf(body)) - body.areaM2
/** The walls of a shape that stand where the drawing has them, from corner to corner. */
export function asDrawn({ fields, holds }: Body, pts: Points): boolean[] {
  const near = 0.04,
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
