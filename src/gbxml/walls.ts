// Whole walls from the pieces of the file. An export cuts a wall at every room behind it, every level and every change of what is
// next to it. The tolerances are our own choice.
import { contains, degrees, dot, least, most, total, turnOf } from './geometry.js'
import { byLevel, type Level } from './levels.js'
import type { Hole, Model, Surface } from './model.js'
import type { Notes } from './notes.js'
import type { GbxmlOpening, GbxmlRoom, GbxmlWall, XY, XYZ } from './types.js'

/** Pieces are in one line when they turn less than a degree from it and lie at most this far beside it. */
const [sameTurn, besideM] = [Math.cos(Math.PI / 180), 0.12]
/** A gap up to this is the end of a wall that comes from the side. The Atelier closes the same in a plan of Sweet Home 3D. */
const gapM = 0.3
/** How far beside a wall to look for a room: past half its thickness. */
const lookM = 0.5

interface Piece {
  surface: Surface
  points: XYZ[]
  areaM2: number
  /** Out of the building, level. */
  out: XY
  ends: [XY, XY]
  long: number
  inside: boolean
  beyond: GbxmlWall['beyond']
}
export type WallsOfLevel = { walls: GbxmlWall[]; openings: GbxmlOpening[] }
type Thicks = ReadonlyMap<string, number>

const rightOf = ([x, y]: XY): XY => [-y, x]
/** The two ends of a wall on the sheet, from left to right seen from outside. */
function endsOf(points: readonly XYZ[], out: XY): [XY, XY] {
  const right = rightOf(out), along = points.map(([x, y]) => dot([x, y], right)), off = total(points.map(([x, y]) => dot([x, y], out))) / points.length
  return [least(along), most(along)].map(at => [at * right[0] + off * out[0], at * right[1] + off * out[1]] as XY) as [XY, XY]
}
/** Which sides of a wall have a room of this level, at a quarter, half and three quarters of it. */
function besides([a, b]: [XY, XY], out: XY, rooms: readonly GbxmlRoom[]) {
  const has = (way: number) => [0.25, 0.5, 0.75].filter(share => {
    const p: XY = [a[0] + share * (b[0] - a[0]) + way * lookM * out[0], a[1] + share * (b[1] - a[1]) + way * lookM * out[1]]
    return rooms.some(({ points, more = [] }) => contains(points, p) || more.some(part => contains(part, p)))
  }).length >= 2
  return { front: has(1), back: has(-1) }
}
function pieceOf(surface: Surface, part: { points: XYZ[]; areaM2: number }, { label }: Level, rooms: readonly GbxmlRoom[], notes: Notes): Piece {
  const [x, y] = surface.normal, size = Math.hypot(x, y), { areaM2 } = part
  let out: XY = [x / size, y / size], ends = endsOf(part.points, out), { beyond } = surface
  const { front, back } = besides(ends, out, rooms), inside = front && back
  if (beyond !== 'space' && front && !back) {
    out = [-out[0], -out[1]]
    ends = endsOf(part.points, out)
    if (beyond !== 'unknown') notes.add('doubt', 'OUTER_WALL_TURNED', { level: label, areaM2 })
  }
  // The same room on both sides: a partition within it, or an outer wall that the program did not recognise.
  if (beyond === 'unknown' && inside) beyond = 'space'
  if (beyond === 'unknown') notes.add('doubt', 'SAME_ROOM_ON_BOTH_SIDES', { level: label, areaM2, name: surface.type })
  const misplaced = inside && beyond !== 'space'
  if (misplaced) notes.add('doubt', 'OUTER_WALL_INSIDE', { level: label, areaM2 })
  return { surface, ...part, out, ends, long: Math.hypot(ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]), inside: misplaced, beyond }
}

/** Pieces along one line, and then those that follow each other. */
function runsOf(pieces: readonly Piece[]): Piece[][] {
  const lines: Piece[][] = []
  for (const piece of [...pieces].sort((a, b) => b.long - a.long)) {
    const line = lines.find(([first]) => {
      const { beyond, inside, out, ends: [at] } = first!, turn = dot(out, piece.out)
      return beyond === piece.beyond && inside === piece.inside && (beyond === 'space' ? Math.abs(turn) : turn) >= sameTurn && piece.ends.every(end => Math.abs(dot([end[0] - at[0], end[1] - at[1]], out)) <= besideM)
    })
    if (line) line.push(piece)
    else lines.push([piece])
  }
  return lines.flatMap(line => {
    const runs: { pieces: Piece[]; to: number }[] = []
    for (const { piece, from, to } of line.map(piece => ({ piece, ...spanOn(line[0]!, piece) })).sort((a, b) => a.from - b.from)) {
      const last = runs.at(-1)
      if (last && from <= last.to + gapM) {
        last.pieces.push(piece)
        last.to = Math.max(last.to, to)
      } else runs.push({ pieces: [piece], to })
    }
    // The longest first: the wall takes its line.
    return runs.map(run => run.pieces.sort((a, b) => b.long - a.long))
  })
}
function spanOn(line: Piece, { ends }: Piece) {
  const right = rightOf(line.out), at = ends.map(end => dot(end, right))
  return { from: Math.min(...at), to: Math.max(...at) }
}
/** Whether the top of a wall slopes. Exports also cut a wall slantwise round its windows, so only an edge with nothing over it counts. */
function slopes(run: readonly Piece[], right: XY): boolean {
  const edges = run.flatMap(({ points }) => points.map((p, i) => {
    const q = points[(i + 1) % points.length]!
    return { s: dot([p[0], p[1]], right), z: p[2], ds: dot([q[0] - p[0], q[1] - p[1]], right), dz: q[2] - p[2] }
  })).filter(({ ds }) => Math.abs(ds) > 0.05)
  return edges.some(({ s, z, ds, dz }) => {
    if (Math.abs(dz) <= 0.05) return false
    const at = s + ds / 2, high = z + dz / 2
    return !edges.some(other => {
      const share = (at - other.s) / other.ds
      return share >= 0 && share <= 1 && other.z + share * other.dz > high + 0.03
    })
  })
}
/** The construction with the largest area on a wall. */
function mainOf(run: readonly Piece[]): string | undefined {
  const areas = new Map<string | undefined, number>()
  for (const { surface: { construction }, areaM2 } of run) areas.set(construction, (areas.get(construction) ?? 0) + areaM2)
  return [...areas].sort((a, b) => b[1] - a[1])[0]?.[0]
}
/** From a wall to the nearest edge of its rooms along it. Outlines made from the floors lie on the wall itself and say nothing. */
function toRoom([a, b]: [XY, XY], out: XY, ids: readonly string[], rooms: readonly GbxmlRoom[]): number | undefined {
  const right = rightOf(out), [from, to] = [dot(a, right), dot(b, right)], away: number[] = []
  for (const { id, points, outline } of rooms) if (outline === 'room' && ids.includes(id)) points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!, long = Math.hypot(q[0] - p[0], q[1] - p[1]), [s, t] = [dot(p, right), dot(q, right)]
    if (long < 0.3 || Math.abs(t - s) / long < sameTurn || Math.min(to, Math.max(s, t)) - Math.max(from, Math.min(s, t)) < long / 2) return
    const off = Math.abs(dot([p[0] - a[0], p[1] - a[1]], out))
    if (off <= 2 * lookM) away.push(off)
  })
  return away.length ? least(away) : undefined
}
function wallOf(run: readonly Piece[], elevation: number, azimuth: number, thicks: Thicks, rooms: readonly GbxmlRoom[]): GbxmlWall {
  const [first] = run as [Piece], { out, beyond, inside } = first, right = rightOf(out), spans = run.map(piece => spanOn(first, piece)), off = dot(first.ends[0], out)
  const line = [least(spans.map(({ from }) => from)), most(spans.map(({ to }) => to))].map(at => [at * right[0] + off * out[0], at * right[1] + off * out[1]] as XY) as [XY, XY]
  const zs = run.flatMap(({ points }) => points.map(([, , z]) => z)), bottom = least(zs), ids = [...new Set(run.flatMap(({ surface }) => surface.rooms))]
  const construction = mainOf(run), thick = thicks.get(construction ?? ''), toRoomM = toRoom(line, out, ids, rooms)
  return {
    line, height: most(zs) - bottom, bottom: bottom - elevation, slanted: slopes(run, right), beyond, areaM2: total(run.map(({ areaM2 }) => areaM2)),
    rooms: ids, pieces: run.length, stepM: most(run.flatMap(({ ends }) => ends.map(end => Math.abs(dot(end, out) - off)))),
    ...(thick === undefined ? {} : { thick }), ...(beyond === 'space' ? {} : { bearing: turnOf(degrees(Math.atan2(out[0], out[1])) + azimuth) }),
    ...(toRoomM === undefined ? {} : { toRoomM }), ...(inside ? { inside } : {}), ...(construction ? { construction } : {})
  }
}
function openingOf({ points, kind, type, words, windowType, areaM2 }: Hole, { line: [a, b] }: GbxmlWall, wall: number, elevation: number): GbxmlOpening {
  const [p, q] = [a!, b!], long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, right: XY = [(q[0] - p[0]) / long, (q[1] - p[1]) / long]
  const along = points.map(([x, y]) => dot([x - p[0], y - p[1]], right)), zs = points.map(([, , z]) => z), [from, to, low, high] = [least(along), most(along), least(zs), most(zs)], middle = (from + to) / 2
  return {
    at: [p[0] + middle * right[0], p[1] + middle * right[1]], angle: turnOf(degrees(Math.atan2(right[1], right[0]))), w: to - from, h: high - low, sill: low - elevation,
    areaM2, kind, type, wall, words, ...(windowType ? { windowType } : {})
  }
}

export function wallsOf({ surfaces }: Model, levels: readonly Level[], rooms: readonly GbxmlRoom[][], thicks: Thicks, azimuth: number, notes: Notes): WallsOfLevel[] {
  const pieces: Piece[][] = levels.map(() => []), standing = surfaces.filter(({ role }) => role === 'wall')
  for (const surface of standing) {
    const parts = byLevel(surface.points, surface.low, surface.high, levels)
    if (parts.length > 1) notes.add('joined', 'WALLS_CUT_AT_LEVELS', { areaM2: surface.areaM2, metres: surface.high - surface.low })
    for (const { level, ...part } of parts) pieces[level]!.push(pieceOf(surface, part, levels[level]!, rooms[level]!, notes))
  }
  return levels.map(({ elevation, label }, i) => {
    const runs = runsOf(pieces[i]!), walls = runs.map(run => wallOf(run, elevation, azimuth, thicks, rooms[i]!)), openings: GbxmlOpening[] = []
    walls.forEach((wall, k) => {
      const { pieces: count, stepM: metres, areaM2, thick, beyond } = wall
      if (count > 1) notes.add('joined', 'WALLS_JOINED', { level: label, count, areaM2 })
      if (metres > 0.01) notes.add('joined', 'WALLS_STEPPED', { level: label, metres, areaM2 })
      if (thick === undefined && beyond !== 'space') notes.add('doubt', 'NO_THICKNESS', { level: label, areaM2 })
      if (disagree(wall)) notes.add('doubt', 'THICKNESS_AGAINST_ROOMS', { level: label, areaM2, metres: wall.toRoomM! })
      for (const { surface, points } of runs[k]!) for (const hole of surface.holes) if (holds(points, hole, surface)) openings.push(openingOf(hole, wall, k, elevation))
    })
    return { walls, openings }
  })
}
/** The line of a wall is its inner face, its middle or its outer face. The way to the room is then nothing, half its thickness or all of it. */
const disagree = ({ thick, toRoomM, beyond }: GbxmlWall) =>
  beyond !== 'space' && thick !== undefined && toRoomM !== undefined && ![0, thick / 2, thick].some(away => Math.abs(away - toRoomM) <= 0.03)
/** Whether an opening belongs to this part of a surface that was cut at a level: the part that has its middle. */
function holds(part: readonly XYZ[], { points }: Hole, { low, high }: Surface): boolean {
  const heights = (list: readonly XYZ[]) => { const zs = list.map(([, , z]) => z); return [least(zs), most(zs)] as const }
  const [from, to] = heights(part), [a, b] = heights(points), middle = (a + b) / 2
  return (from <= low || middle >= from) && (to >= high || middle < to)
}
