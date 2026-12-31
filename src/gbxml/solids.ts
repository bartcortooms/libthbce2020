// From rooms as solids to the surfaces between them. The plan is cut along every line where something changes, the same for all solids,
// so that each piece of surface is found once and has all its neighbours: the rooms are then closed. Pieces with the same rooms and the
// same meaning are joined again. Lengths in metres.
import { cornersOf, cutAlong, gridBoxes, heightAt, middleOf, type PlanXY, type Slope } from '../roof-planes.js'
import type { XYZ } from './types.js'

/** A room or an unheated space: where it is in the plan, and how high it begins and ends at a place. */
export interface Solid { space: string, heated: boolean, holds: (at: PlanXY) => boolean, low: number, high: (at: PlanXY) => Slope }
/** An upright piece as its neighbours do not tell it: what is behind it, and which wall it is. */
export interface Skin { beyond: 'outdoors' | 'ground' | 'neighbour', wall?: string }
export interface Face {
  /** One space, or the two that it separates. It is seen from outside the first: anticlockwise, with its normal away from that space. */
  spaces: [string] | [string, string]
  skin: Skin
  points: XYZ[]
  normal: XYZ
}
export interface Plan {
  /** The first one of a pair is that of the surface between them. */
  solids: readonly Solid[]
  xs: readonly number[]
  ys: readonly number[]
  /** Other lines of the plan along which it is cut. */
  lines: readonly Slope[]
  /** Heights at which an upright piece here changes, though its rooms do not. */
  heights: (at: PlanXY) => readonly number[]
  skinOf: (space: string, at: PlanXY, outward: PlanXY, z: number, other: string | undefined) => Skin
}

const near = 1e-6
const pointAt = (a: XYZ, b: XYZ, t: number): XYZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const minus = (a: XYZ, b: XYZ): XYZ => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: XYZ, b: XYZ) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: XYZ, b: XYZ): XYZ => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const long = (a: XYZ) => Math.hypot(...a)

/** Gives points that differ by rounding the same number. */
class Corners {
  private readonly known = new Map<string, number>()
  readonly points: XYZ[] = []
  id(p: XYZ): number {
    const [x, y, z] = p.map(value => Math.round(value * 1e4)) as XYZ
    for (const dx of [0, -1, 1]) for (const dy of [0, -1, 1]) for (const dz of [0, -1, 1]) {
      const found = this.known.get([x + dx, y + dy, z + dz].join())
      if (found !== undefined && long(minus(this.points[found]!, p)) < 5e-5) return found
    }
    this.known.set([x, y, z].join(), this.points.push(p) - 1)
    return this.points.length - 1
  }
}

// ---- Pieces
interface Piece extends Omit<Face, 'normal'> { key: string }
interface Layer { solid: Solid, low: Slope, high: Slope }
interface Cell { outline: PlanXY[], layers: Layer[] }
const level = (z: number): Slope => [0, 0, z]

function cellsOf({ solids, xs, ys, lines }: Plan): Cell[] {
  const boxes = gridBoxes(xs, ys).filter(([x0, x1, y0, y1]) => x1 - x0 > near && y1 - y0 > near).map(cornersOf)
  return lines.reduce((cells, line) => cutAlong(cells, line), boxes).flatMap(outline => {
    const middle = middleOf(outline), layers = solids.filter(solid => solid.holds(middle)).map(solid => ({ solid, low: level(solid.low), high: solid.high(middle) }))
    return layers.length ? [{ outline, layers: layers.sort((a, b) => a.solid.low - b.solid.low) }] : []
  })
}
/** The floors, ceilings and roofs of one cell. */
function lying({ outline, layers }: Cell, plan: Plan): Piece[] {
  const middle = middleOf(outline), raised = (plane: Slope): XYZ[] => outline.map(p => [p[0], p[1], heightAt(plane, p)])
  const meets = (a: Slope, b: Slope) => outline.every(p => Math.abs(heightAt(a, p) - heightAt(b, p)) < near)
  const piece = (first: Solid, other: Solid | undefined, plane: Slope, up: boolean): Piece => {
    const points = raised(plane), skin = plan.skinOf(first.space, middle, [0, 0], heightAt(plane, middle), other?.space)
    return { spaces: other ? [first.space, other.space] : [first.space], skin, points: up ? points : points.reverse(),
      key: [first.space, other?.space, up, ...plane.map(v => v.toFixed(5)), JSON.stringify(skin)].join('|') }
  }
  return layers.flatMap(({ solid, low, high }) => {
    const under = layers.find(layer => meets(layer.high, low))?.solid, over = layers.some(layer => meets(layer.low, high))
    // It belongs first to the heated space, and to the upper one of two.
    return [under?.heated && !solid.heated ? piece(under, solid, low, true) : piece(solid, under, low, false), ...(over ? [] : [piece(solid, undefined, high, true)])]
  })
}

/** The upright pieces along one side that two cells share, or that has nothing behind it. */
function standing(a: PlanXY, b: PlanXY, left: Cell, right: Cell | undefined, plan: Plan): Piece[] {
  const middle: PlanXY = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], length = Math.hypot(b[0] - a[0], b[1] - a[1]), outward: PlanXY = [(b[1] - a[1]) / length, (a[0] - b[0]) / length]
  const ends = (plane: Slope): PlanXY => [heightAt(plane, a), heightAt(plane, b)], planes = [left, right].flatMap(cell => cell?.layers.flatMap(({ low, high }) => [low, high]) ?? [])
  const lines = [...planes.map(ends), ...plan.heights(middle).map((z): PlanXY => [z, z])]
  const crossings = lines.flatMap(([p, q], i) => lines.slice(i + 1).flatMap(([r, s]) => {
    const t = (p - r) / (p - r - q + s)
    return t > near && t < 1 - near ? [t] : []
  }))
  const cuts = [0, ...new Set(crossings.map(t => Math.round(t * 1e7) / 1e7)), 1].sort((s, t) => s - t)
  return cuts.slice(1).flatMap((end, i) => {
    const start = cuts[i]!, at = ([p, q]: PlanXY, t: number) => p + (q - p) * t, half = (start + end) / 2
    const heights = [...new Map(lines.map(line => [at(line, half).toFixed(6), line])).values()].sort((p, q) => at(p, half) - at(q, half))
    return heights.slice(1).flatMap((high, k) => {
      const low = heights[k]!, z = (at(low, half) + at(high, half)) / 2
      const inside = (cell: Cell | undefined) => cell?.layers.find(layer => at(ends(layer.low), half) < z && z < at(ends(layer.high), half))?.solid
      const [mine, its] = [inside(left), inside(right)]
      if (mine === its) return []
      const turned = !mine || (its && plan.solids.indexOf(its) < plan.solids.indexOf(mine)), [first, other] = (turned ? [its!, mine] : [mine, its]) as [Solid, Solid | undefined]
      const place = (t: number, line: PlanXY): XYZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, at(line, t)]
      const all = [place(start, low), place(end, low), place(end, high), place(start, high)], points = all.filter((p, j) => long(minus(p, all[(j + 3) % 4]!)) > near)
      const out: PlanXY = turned ? [-outward[0], -outward[1]] : outward, skin = plan.skinOf(first.space, middle, out, z, other?.space)
      return [{ spaces: other ? [first.space, other.space] : [first.space], skin, points: turned ? points.reverse() : points,
        key: [first.space, other?.space, ...out.map(v => v.toFixed(5)), (middle[0] * out[0] + middle[1] * out[1]).toFixed(5), JSON.stringify(skin)].join('|') } satisfies Piece]
    })
  })
}

// ---- Joining them again
/** The outlines of touching pieces of one plane. One that runs the other way is a hole. */
function ringsOf(pieces: readonly XYZ[][], normal: XYZ): XYZ[][] {
  const corners = new Corners(), loops = pieces.map(points => points.map(p => corners.id(p))), { points } = corners, edges = new Map<number, Set<number>>()
  const cut = (from: number, to: number) => {
    const a = points[from]!, way = minus(points[to]!, a), length = long(way)
    const between = points.flatMap((p, i) => {
      const t = dot(minus(p, a), way) / length
      return t > near && t < length - near && long(minus(p, pointAt(a, points[to]!, t / length))) < 5e-5 ? [{ i, t }] : []
    }).sort((p, q) => p.t - q.t)
    return [from, ...between.map(({ i }) => i), to]
  }
  for (const loop of loops) for (const [i, from] of loop.entries()) {
    const to = loop[(i + 1) % loop.length]!
    if (from === to) continue
    const stops = cut(from, to)
    stops.slice(1).forEach((b, k) => {
      const a = stops[k]!
      if (!edges.get(b)?.delete(a)) edges.set(a, (edges.get(a) ?? new Set()).add(b))
    })
  }
  const take = (from: number, way: XYZ | undefined) => {
    // Where two outlines touch in a corner, the one furthest to the left stays with its own.
    const angle = (to: number) => { const next = minus(points[to]!, points[from]!); return way ? Math.atan2(dot(normal, cross(way, next)), dot(way, next)) : 0 }
    const to = [...edges.get(from) ?? []].sort((p, q) => angle(q) - angle(p))[0]
    if (to !== undefined) edges.get(from)!.delete(to)
    return to
  }
  const rings: XYZ[][] = []
  for (const start of edges.keys()) while (edges.get(start)!.size) {
    const ring = [start]
    for (let to = take(start, undefined); to !== undefined && to !== start; to = take(to, minus(points[to]!, points[ring.at(-2)!]!))) ring.push(to)
    const outline = ring.map(i => points[i]!)
    rings.push(outline.filter((p, i) => {
      const a = minus(p, outline.at(i - 1)!), b = minus(outline[(i + 1) % outline.length]!, p)
      return long(cross(a, b)) > near * long(a) * long(b)
    }))
  }
  return rings
}
/** Twice the area, as a direction. */
export const turned = ([o, ...rest]: readonly XYZ[]): XYZ => rest.slice(1).reduce<XYZ>((sum, p, i) => {
  const [x, y, z] = cross(minus(rest[i]!, o!), minus(p, o!))
  return [sum[0] + x, sum[1] + y, sum[2] + z]
}, [0, 0, 0])
/** An outline cannot say a hole. A surface with one is cut in two beside it. */
function whole(pieces: readonly XYZ[][], normal: XYZ): XYZ[][] {
  const rings = ringsOf(pieces, normal), hole = rings.find(ring => dot(turned(ring), normal) < 0)
  if (!hole) return rings
  const axis = Math.abs(normal[0]) > 0.99 ? 1 : 0, at = Math.min(...hole.map(p => p[axis])), before = (points: XYZ[]) => points.every(p => p[axis] < at + near)
  return [pieces.filter(before), pieces.filter(points => !before(points))].flatMap(part => whole(part, normal))
}

/** Every surface of the solids: between two of them once, and the rest of each. */
export function facesOf(plan: Plan): Face[] {
  const cells = cellsOf(plan), corners = new Corners(), pieces = cells.flatMap(cell => lying(cell, plan)), sides = new Map<string, { from: PlanXY, to: PlanXY, cell: Cell }>()
  for (const cell of cells) for (const [i, from] of cell.outline.entries()) {
    const to = cell.outline[(i + 1) % cell.outline.length]!, [a, b] = [from, to].map(([x, y]) => corners.id([x, y, 0]))
    const other = sides.get(b + ' ' + a)
    if (a === b) continue
    if (other) {
      sides.delete(b + ' ' + a)
      pieces.push(...standing(other.from, other.to, other.cell, cell, plan))
    } else sides.set(a + ' ' + b, { from, to, cell })
  }
  for (const { from, to, cell } of sides.values()) pieces.push(...standing(from, to, cell, undefined, plan))
  const groups = new Map<string, Piece[]>()
  for (const piece of pieces) groups.set(piece.key, [...groups.get(piece.key) ?? [], piece])
  return [...groups.values()].flatMap(group => {
    const [{ spaces, skin }] = group as [Piece], size = turned(group.reduce((a, b) => long(turned(a.points)) > long(turned(b.points)) ? a : b).points)
    const normal = size.map(v => v / long(size)) as XYZ
    return whole(group.map(({ points }) => points), normal).map(points => ({ spaces, skin, points, normal }))
  })
}
