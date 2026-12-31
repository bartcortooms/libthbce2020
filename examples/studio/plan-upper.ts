// An upper floor with walls of its own, and the roof beside it. It stands on the ground floor and can go on over the garage: a
// wall of it is above a wall below, steps back, or stands out over the garage. The lower roof leans against it, and its size follows from the drawing.
import { L } from './i18n.ts'
import {
  along,
  indexOf,
  boxOf,
  cm,
  ends,
  innerOf,
  inside,
  lengthOf,
  metres,
  moveWall,
  next,
  outward,
  prev,
  reach,
  thickOf
} from './plan-house.ts'
import { cornersOf } from './plan-garage.ts'
import type { Floor, LowerRoof, Plan, XY } from './plan-house.ts'

/** How far a wall steps back at least: more than the thickness of the wall below. */
export const leastStep = (ground: Pick<Floor, 'thick'>) => cm(Math.max(0.4, thickOf(ground) + 0.05))
/** The smallest upper floor, outside: a room of 5 m² or so. */
export const leastUpperM2 = 9
type Points = readonly XY[]
const close = (a: number, b: number) => Math.abs(a - b) < 0.005

/** Whether a point lies inside an outline: a ray to the right crosses an odd number of its walls. */
const holds = (pts: Points, [x, y]: XY) =>
  pts.filter(([ax, ay], i) => {
    const [bx, by] = pts[next(i, pts.length)]
    return ax === bx && ax > x && ay > y !== by > y
  }).length %
    2 ===
  1
/** The area inside the first outline and outside the others, over the fields between the lines of all. */
export function beyond(one: Points, ...others: Points[]) {
  const lines = (axis: 0 | 1) =>
      [...new Set([...one, ...others.flat()].map(point => point[axis]))].sort((a, b) => a - b),
    [xs, ys] = [lines(0), lines(1)]
  let area = 0
  xs.slice(1).forEach((x, i) =>
    ys.slice(1).forEach((y, j) => {
      const middle: XY = [(xs[i] + x) / 2, (ys[j] + y) / 2]
      if (holds(one, middle) && !others.some(other => holds(other, middle))) area += (x - xs[i]) * (y - ys[j])
    })
  )
  return area
}

/** A part of an upper wall that steps back, and how far the ground floor goes on in front of it. */
export interface Step {
  from: number
  to: number
  depth: number
  /** Another wall of the upper floor stands opposite, as in a court. The roof there slopes from the walls that look out of it. */
  opposite?: boolean
}
/** For each wall of the upper floor, the parts that stand on the ceiling below. */
export const stepsOf = (upper: Floor, ground: Points): Step[][] =>
  upper.pts.map((a, i) => {
    const t = along(upper, i),
      o = outward(upper, i),
      length = lengthOf(upper, i),
      on = ([x, y]: XY, way: XY) => (x - a[0]) * way[0] + (y - a[1]) * way[1],
      cuts = [0, length, ...[...ground, ...upper.pts].map(point => cm(on(point, t)))]
        .filter(u => u >= 0 && u <= length)
        .sort((p, q) => p - q),
      list: Step[] = []
    cuts.slice(1).forEach((to, k) => {
      const from = cuts[k],
        middle = (from + to) / 2
      if (to - from < 0.005) return
      if (!holds(ground, [a[0] + t[0] * middle + o[0] * 0.001, a[1] + t[1] * middle + o[1] * 0.001])) return
      const far = (outline: Points) =>
          Math.min(
            ...outline.flatMap((p, j) => {
              const q = outline[next(j, outline.length)],
                [u, v] = [on(p, t), on(q, t)],
                away = on(p, o)
              return close(on(q, o), away) && away > 0.001 && Math.min(u, v) < middle && Math.max(u, v) > middle
                ? [cm(away)]
                : []
            })
          ),
        depth = far(ground),
        opposite = far(upper.pts) < depth - 0.005,
        last = list.at(-1)
      if (last && close(last.to, from) && close(last.depth, depth) && Boolean(last.opposite) === opposite) last.to = to
      else list.push({ from, to, depth, ...(opposite ? { opposite } : {}) })
    })
    return list
  })

const same = (one: Points, other: Points) =>
  one.length === other.length && one.every(([x, y]) => other.some(([u, v]) => close(x, u) && close(y, v)))
/** The rooms over the garage, in m² of floor: what of the upper floor lies beyond the walls below. */
export const overGarage = ({ pts, upper }: Plan) => (upper ? beyond(innerOf(upper), pts) : 0)
/** Why the page cannot calculate this upper floor, in words. */
export function upperTrouble(plan: Plan) {
  const { pts, upper } = plan
  if (!upper) return
  if (beyond(upper.pts, pts, cornersOf(plan) ?? []) > 1e-6)
    return plan.garage
      ? L(
          'L’étage dépasserait du rez-de-chaussée et du garage : la page ne calcule pas de pièces au-dessus du vide.',
          'The upper floor would go past the ground floor and the garage: the page does not calculate rooms above the open air.'
        )
      : L(
          'L’étage dépasserait du rez-de-chaussée : la page ne calcule pas de pièces au-dessus du vide, sauf au-dessus d’un garage.',
          'The upper floor would go past the ground floor: the page does not calculate rooms above the open air, except over a garage.'
        )
  // A wall that stands out over the garage keeps the same distance from the wall below.
  const near = (one: Floor, other: Points) =>
    stepsOf(one, other).some(list => list.some(({ depth }) => depth < leastStep(plan) - 0.005))
  if (near(upper, pts) || near(plan, upper.pts))
    return L(
      `Un mur de l’étage est au-dessus du mur du bas, ou à ${metres(leastStep(plan))} m de lui au moins.`,
      `A wall of the upper floor stands above the wall below, or ${metres(leastStep(plan))} m from it at least.`
    )
}

// ---- One outline for both floors, or two
/** Gives the upper floor walls of its own. They begin above those of the ground floor. */
export function raise(plan: Plan) {
  if (plan.upper) return
  const isUp = ({ level }: { level: string }) => level === 'two'
  plan.upper = {
    pts: [...plan.pts],
    walls: plan.walls.map(({ id, given, u }) => ({ id, ...(given ? { given } : {}), ...(u ? { u } : {}) })),
    openings: plan.openings.filter(isUp),
    ...(plan.thick === undefined ? {} : { thick: plan.thick })
  }
  plan.openings = plan.openings.filter(opening => !isUp(opening))
}
/** An upper floor over the whole house has the walls of the ground floor again. */
export function merge(plan: Plan, always = false) {
  const { upper } = plan
  if (!upper || !(always || same(upper.pts, plan.pts))) return
  for (const opening of upper.openings) {
    const i = upper.walls.findIndex(({ id }) => id === opening.wall),
      [a, b] = ends(upper, i),
      home = plan.pts.findIndex((p, k) => same([p, plan.pts[next(k, plan.pts.length)]], [a, b]))
    if (home >= 0) plan.openings.push({ ...opening, wall: plan.walls[home].id })
  }
  // The rooms without a ceiling keep their gable.
  if (plan.open) {
    const [a, b] = ends(upper, Math.max(0, indexOf(upper, plan.open.wall))),
      home = plan.pts.findIndex((p, k) => same([p, plan.pts[next(k, plan.pts.length)]], [a, b]))
    if (home >= 0) plan.open.wall = plan.walls[home].id
  }
  if (!always)
    upper.pts.forEach((p, i) => {
      const home = plan.pts.findIndex(q => same([p], [q]))
      if (upper.walls[i].given && home >= 0) plan.walls[home].given = true
    })
  delete plan.upper
  delete plan.lower
}
/** Walls of the upper floor that stood on a wall below go with it. */
export function follow(plan: Plan, was: Pick<Floor, 'pts' | 'walls'>) {
  const { upper } = plan
  if (!upper) return
  const moves = was.walls.flatMap(({ id }, k) => {
    const i = plan.walls.findIndex(wall => wall.id === id),
      o = outward(was, k),
      axis = o[0] ? 0 : 1,
      by = i < 0 ? 0 : (plan.pts[i][axis] - was.pts[k][axis]) * o[axis],
      under = boxOf(ends(was, k))
    if (Math.abs(by) < 0.005) return []
    return upper.pts.flatMap((p, j) => {
      const mine = outward(upper, j),
        box = boxOf(ends(upper, j)),
        meets = Math.min(box.x1, under.x1) - Math.max(box.x0, under.x0) + Math.min(box.y1, under.y1) - Math.max(box.y0, under.y0) // prettier-ignore
      return mine[0] === o[0] && mine[1] === o[1] && close(p[axis], was.pts[k][axis]) && meets > 0.005
        ? [{ j, by }]
        : []
    })
  })
  // First outwards, so that no wall meets another on the way.
  for (const { j, by } of moves.sort((a, b) => b.by - a.by)) moveWall(upper, j, by)
}

// ---- The roof beside it
export interface LowerFacts {
  kind: 'flat' | 'attic'
  /** How far it rises against the upper floor, and the most it can: under the windows, and no steeper than the main roof. */
  rise: number
  most: number
  outerM2: number
  /** Of its edge along the outer walls, inside, what does not lie under the eaves but along an open end of the slopes. */
  gableM: number
  /** For each upper wall that steps back, the part of it that this roof hides. */
  hidden: { wall: number; areaM2: number }[]
}
interface Above {
  /** The openings of the upper floor, by the index of their wall. */
  openings: readonly { wall: number; at: number; w: number; sill: number }[]
  ceiling: number
  between: number
  /** The main roof, which the lower one resembles. */
  roof: 'flat' | 'attic'
  pitch: number
  /** Whether a neighbour's house stands against an end of the roof that looks this way. */
  joined: (way: XY, at: XY) => boolean
}
/** What the calculation asks of the lower roof. Every slope of it goes from the eaves below to one height at the upper floor. */
export function lowerFacts(upper: Floor, ground: Floor, lower: LowerRoof, above: Above): LowerFacts {
  const steps = stepsOf(upper, ground.pts),
    { openings, ceiling, between, roof, pitch } = above,
    walls = steps.flat(),
    // Behind a hook of the upper floor no wall may look out. Then every stretch counts.
    free = walls.filter(({ opposite }) => !opposite),
    all = free.length ? free : walls,
    sills = openings
      .filter(({ wall, at, w }) => steps[wall].some(({ from, to }) => at < to && at + w > from))
      .map(({ sill }) => sill),
    most = Math.floor(100 * (between + Math.min(ceiling, ...sills.map(sill => sill - 0.05))) + 1e-6) / 100,
    even = Math.min(...all.map(({ depth }) => depth)) * Math.tan((pitch * Math.PI) / 180),
    rise = lower.rise ?? Math.max(0.1, cm(Math.min(most, even))),
    // Tiles need a slope. Where the windows leave none, a flat roof is the better guess.
    steep = rise / Math.max(...all.map(({ depth }) => depth)) >= 0.1,
    kind = lower.kind ?? (roof === 'attic' && steep ? 'attic' : 'flat'),
    slant = (depth: number) => Math.hypot(1, rise / depth)
  let covered = 0,
    slopes = 0,
    gables = 0,
    gableM = 0
  const cover = (area: number, depth: number) => {
    covered += area
    slopes += area * slant(depth)
  }
  steps.forEach((list, i) => {
    const count = upper.pts.length,
      length = lengthOf(upper, i),
      after = steps[next(i, count)][0],
      hip = (end: Step | undefined) =>
        end !== undefined && !end.opposite && !inside(upper, next(i, count)) && end.from < 0.005
    list.forEach(({ from, to, depth, opposite }, k) => {
      if (opposite) return
      cover((to - from) * depth, depth)
      const [a] = ends(upper, i),
        t = along(upper, i),
        end = (u: number, way: XY, beside: Step | undefined) => {
          const at: XY = [a[0] + t[0] * u, a[1] + t[1] * u],
            corner = u < 0.005 || u > length - 0.005,
            free = !corner || !turns(upper, steps, i, u > 0.005)
          // Beside a part that goes less far, only the difference is seen.
          if (!free) return
          if (corner && above.joined(way, at)) return
          gableM += Math.max(0, depth - (beside?.depth ?? thickOf(ground)))
          gables += (Math.max(0, depth - (beside?.depth ?? 0)) * rise) / 2
        }
      end(from, [-t[0], -t[1]], close(list[k - 1]?.to ?? -1, from) ? list[k - 1] : undefined)
      end(to, t, close(list[k + 1]?.from ?? -1, to) ? list[k + 1] : undefined)
    })
    // Round an outside corner the two slopes meet in a hip.
    const last = list.at(-1)
    if (last && !last.opposite && after && close(last.to, length) && hip(after)) {
      cover((last.depth * after.depth) / 2, last.depth)
      cover((last.depth * after.depth) / 2, after.depth)
    }
  })
  const areaM2 = beyond(innerOf(ground), upper.pts)
  return {
    kind,
    rise,
    most,
    outerM2: areaM2 * (covered ? slopes / covered : 1) + gables,
    gableM,
    hidden: steps.flatMap((list, wall) => {
      if (!list.length) return []
      const [first, last] = reach(upper, wall),
        length = lengthOf(upper, wall),
        thick = thickOf(upper),
        begins = inside(upper, wall) ? -thick : thick,
        stops = length + (inside(upper, next(wall, upper.pts.length)) ? thick : -thick),
        long = list.reduce((sum, { from, to }) => sum + Math.max(0, Math.min(to, last) - Math.max(from, first)), 0),
        // Inside, a wall is longer beside an inside corner. A step before nothing but the end of the next wall hides no room.
        behind = list.some(({ from, to }) => {
          const start = from > 0 ? Math.max(from, begins) : begins,
            end = to < length ? Math.min(to, stops) : stops
          return end - start > 1e-9
        })
      const over = Math.max(0, rise - between),
        // Along the side of a court the roof falls from its highest to its lowest point.
        high = list.some(({ opposite }) => !opposite) ? over : over ** 2 / (2 * rise)
      return behind ? [{ wall, areaM2: long * Math.min(ceiling, high) }] : []
    })
  }
}
/** Whether the lower roof goes on round this end of an upper wall, or meets a wall of the upper floor there. */
export function turns(upper: Floor, steps: Step[][], i: number, atEnd: boolean) {
  const count = upper.pts.length,
    corner = atEnd ? next(i, count) : i,
    beside = atEnd ? next(i, count) : prev(i, count),
    edge = atEnd ? 0 : lengthOf(upper, beside)
  return (
    inside(upper, corner) || steps[beside].some(({ from, to, opposite }) => !opposite && close(atEnd ? from : to, edge))
  )
}
