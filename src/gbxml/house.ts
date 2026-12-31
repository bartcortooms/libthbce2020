// A described house as closed spaces: where each begins and ends, and what stands in and behind its surfaces. Lengths and areas lie between
// interior faces, as in the calculation (Annexe IV §1.3.5), so walls and floors have no thickness here.
import type { HouseShape, ShapeOpening, ShapePoint, ShapeRoofWindow, ShapeSide } from '../any-shape.js'
import { gablesIn, grown, holdsBox, pastGables, roofPlanes, type PlanXY, type Slope } from '../roof-planes.js'
import { facesOf, turned, type Face, type Skin, type Solid } from './solids.js'
import type { XYZ } from './types.js'

export type SpaceId = 'ground' | 'upper' | 'attic' | 'attic-2' | 'garage' | 'sunspace'
/** A window in a surface. `typeId` is that of the house, or the glass of the sunspace. */
export interface Hole { typeId: string | { sunspace: 'walls' | 'roof' }, inSlope: boolean, points: XYZ[] }
export interface HouseFace extends Face { spaces: [SpaceId] | [SpaceId, SpaceId], holes: Hole[] }
export interface HouseModel {
  spaces: { id: SpaceId, heated: boolean, outline: PlanXY[], low: number }[]
  faces: HouseFace[]
}

const near = 1e-6, radians = Math.PI / 180
type Points = readonly PlanXY[]
const at = <T>(list: readonly T[], i: number) => list[(i + list.length) % list.length]!
const xy = (points: readonly ShapePoint[]): PlanXY[] => points.map(({ xM, yM }) => [xM, yM])
const long = (a: PlanXY, b: PlanXY) => Math.hypot(b[0] - a[0], b[1] - a[1])
const along = (a: PlanXY, b: PlanXY): PlanXY => [(b[0] - a[0]) / long(a, b), (b[1] - a[1]) / long(a, b)]
/** Anticlockwise, the outside is on the right. */
const outwardOf = (points: Points, i: number): PlanXY => { const [x, y] = along(at(points, i), at(points, i + 1)); return [y, -x] }
const dot = (a: PlanXY, b: PlanXY) => a[0] * b[0] + a[1] * b[1]
const flat = (z: number) => (): Slope => [0, 0, z]
const inside = (outline: Points) => ([x, y]: PlanXY) => holdsBox(outline, [x, x, y, y])
const boxOf = (points: Points) => [0, 1].map(axis => [Math.min(...points.map(p => p[axis]!)), Math.max(...points.map(p => p[axis]!))]) as [[number, number], [number, number]]

/** A level with both faces of its walls. A side has the same index in all three. */
interface Level { space: 'ground' | 'upper', outer: PlanXY[], inner: PlanXY[], sides: readonly ShapeSide[], openings: readonly ShapeOpening[], low: number, high: number }
function levelsOf({ levels, outline, sides, wallThicknessM }: HouseShape): Level[] {
  let low = 0
  return levels.map((level, i) => {
    const outer = xy(level.outline && level.sides ? level.outline : outline), begin = low
    low += level.heightM
    return { space: i ? 'upper' : 'ground', outer, inner: grown(outer, () => -wallThicknessM), sides: level.outline && level.sides ? level.sides : sides, openings: level.openings, low: begin, high: low }
  })
}

// ---- What stands beside the house
/** A rectangle on side i, from its outer face, anticlockwise as the house. */
function beside(outer: Points, i: number, startM: number, widthM: number, depthM: number): PlanXY[] {
  const a = at(outer, i), t = along(a, at(outer, i + 1)), o = outwardOf(outer, i)
  return ([[startM, 0], [startM, depthM], [startM + widthM, depthM], [startM + widthM, 0]] as const).map(([u, v]): PlanXY => [a[0] + t[0] * u + o[0] * v, a[1] + t[1] * u + o[1] * v])
}
/**
 * The garage has its outside dimensions. Its edge on a wall of the house goes on to the inner face of that wall, and the one opposite moves
 * with it. An edge in line with an outer wall of the house stays in line.
 */
function garageOutline(shape: HouseShape, levels: readonly Level[]): PlanXY[] | undefined {
  const { garage, sides, wallThicknessM: thick } = shape
  if (!garage) return undefined
  const box = beside(levels[0]!.outer, sides.findIndex(({ id }) => id === garage.sideId), garage.startM, garage.widthM, garage.depthM)
  const lines = levels.map(({ outer }) => outer.map((a, k) => ({ a, b: at(outer, k + 1), o: outwardOf(outer, k) })))
  const lies = (o: PlanXY, a: PlanXY, p: PlanXY) => Math.abs(dot(o, a) - dot(o, p)) < near
  const touches = box.map((p, i) => {
    const q = at(box, i + 1), o = outwardOf(box, i), t = along(p, q), length = long(p, q)
    return lines[0]!.some(line => dot(line.o, o) < -0.5 && lies(o, line.a, p) &&
      Math.min(length, Math.max(dot(t, line.a), dot(t, line.b)) - dot(t, p)) - Math.max(0, Math.min(dot(t, line.a), dot(t, line.b)) - dot(t, p)) > near)
  })
  const inLine = box.map((p, i) => { const o = outwardOf(box, i); return lines.flat().some(line => dot(line.o, o) > 0.5 && lies(o, line.a, p)) })
  return grown(box, i => touches[i] ? thick : touches[(i + 2) % 4] || inLine[i] ? -thick : 0)
}

// ---- The roof
interface Covering { attics: Solid[], lines: Slope[], xs: number[], ys: number[], top: (at: PlanXY) => Slope }
/** The sides under a gable. */
function gablesOf({ roof }: HouseShape, inner: Points): number[] {
  const ridge = roof.kind === 'HEATED_GABLE' ? roof.ridgeAlong : roof.kind === 'UNHEATED_ATTIC' && inner.length === 4 ? roof.openSlopes?.ridgeAlong : undefined
  if (roof.kind === 'UNHEATED_ATTIC' && roof.ends === 'HIPS') return []
  return ridge ? inner.flatMap((_, i) => Math.abs(outwardOf(inner, i)[ridge === 'x' ? 0 : 1]) > 0.5 ? [i] : []) : gablesIn(inner)
}
/** Whether a point lies in an outline of straight sides. */
const within = (outline: Points, [x, y]: PlanXY) => outline.filter(([ax, ay], i) => {
  const [bx, by] = at(outline, i + 1)
  return ay > y !== by > y && x < ax + (y - ay) / (by - ay) * (bx - ax)
}).length % 2 === 1

/** The slopes over the interior outline, and the lines of the plan where they meet. */
function slopesOver(inner: Points, gables: readonly number[], tan: number, low: number) {
  const parts = roofPlanes(inner, pastGables(inner, i => gables.includes(i), 0)).flatMap(({ plane: [a, b, c], outlines }) =>
    outlines.map(outline => ({ outline, slope: [a * tan, b * tan, c * tan + low] as Slope })))
  const edges = parts.flatMap(({ outline }) => outline.map((p, i): Slope => {
    const [x, y] = outwardOf(outline, i), sign = x < -near || (Math.abs(x) < near && y < 0) ? -1 : 1
    return [sign * x, sign * y, -sign * dot([x, y], p)]
  }))
  const lines = [...new Map(edges.map(line => [line.map(v => v.toFixed(5)).join(), line])).values()]
  return {
    slopeAt: (p: PlanXY) => (parts.find(({ outline }) => within(outline, p)) ?? parts[0]!).slope,
    xs: lines.filter(([, y]) => Math.abs(y) < near).map(([, , c]) => -c), ys: lines.filter(([x]) => Math.abs(x) < near).map(([, , c]) => -c),
    lines: lines.filter(([x, y]) => Math.abs(x) > near && Math.abs(y) > near)
  }
}
function coveringOf(shape: HouseShape, { inner, high }: Level): Covering {
  const { roof } = shape
  if (roof.kind === 'FLAT') return { attics: [], lines: [], xs: [], ys: [], top: flat(high) }
  const { slopeAt, xs, ys, lines } = slopesOver(inner, gablesOf(shape, inner), Math.tan(roof.pitchDegrees * radians), high), cuts = { lines, xs, ys }
  if (roof.kind === 'HEATED_GABLE') return { ...cuts, attics: [], top: slopeAt }
  const attic = (space: SpaceId, holds: Solid['holds']): Solid => ({ space, heated: false, holds: p => inside(inner)(p) && holds(p), low: high, high: slopeAt })
  if (!roof.openSlopes) return { ...cuts, attics: [attic('attic', () => true)], top: flat(high) }
  // An attic is what lies before or after the open part, along the ridge. That part is measured to the outer face of a gable.
  const axis = roof.openSlopes.ridgeAlong === 'x' ? 0 : 1, open = boxOf(xy(roof.openSlopes.outline))[axis], house = boxOf(inner)[axis]
  const from = Math.max(open[0], house[0]), to = Math.min(open[1], house[1]), before = from > house[0] + near
  return {
    lines, xs: axis ? xs : [...xs, from, to], ys: axis ? [...ys, from, to] : ys,
    attics: [...before ? [attic('attic', p => p[axis] < from)] : [], ...to < house[1] - near ? [attic(before ? 'attic-2' : 'attic', p => p[axis] > to)] : []],
    top: p => p[axis] > from && p[axis] < to ? slopeAt(p) : [0, 0, high]
  }
}

// ---- What each wall is
/** Where the kind of a wall changes along its side, from its first exterior corner. */
const changesOn = ({ wallParts = [] }: HouseShape, { neighbour, id }: ShapeSide) =>
  [...neighbour ? [neighbour] : [], ...wallParts.filter(({ sideId }) => sideId === id)].flatMap(({ startM, widthM }) => [startM, startM + widthM])
/** The side of a level at a place on the inner face of its wall, and how far along it. */
function sideAt({ inner, outer, sides }: Level, p: PlanXY, outward: PlanXY | undefined) {
  const i = inner.findIndex((a, k) => {
    const b = at(inner, k + 1), o = outwardOf(inner, k), t = along(a, b)
    return (!outward || dot(o, outward) > 0.5) && Math.abs(dot(o, p) - dot(o, a)) < near && dot(t, p) > dot(t, a) - near && dot(t, p) < dot(t, b) + near
  })
  return i < 0 ? undefined : { side: sides[i]!, i, alongM: dot(along(at(outer, i), at(outer, i + 1)), p) - dot(along(at(outer, i), at(outer, i + 1)), outer[i]!) }
}
function wallTypeAt({ wallParts = [] }: HouseShape, level: number, { id, wallTypeId }: ShapeSide, alongM: number): string {
  const part = wallParts.find(({ sideId, startM, widthM, level: only }) => sideId === id && (only === undefined || only === level) && alongM > startM && alongM < startM + widthM)
  return part?.wallTypeId ?? wallTypeId ?? ''
}

// ---- Windows
/** The windows of a level, each on the surfaces that it lies in: one over two kinds of wall is divided where they meet. */
function placeOpenings(level: Level, faces: readonly HouseFace[]) {
  for (const { sideId, typeId, startM, sillM, widthM, heightM } of level.openings) {
    const i = level.sides.findIndex(({ id }) => id === sideId), a = at(level.outer, i), t = along(a, at(level.outer, i + 1)), o = outwardOf(level.outer, i), wall = dot(o, level.inner[i]!)
    const place = (u: number, z: number): XYZ => { const from = dot(t, a) + u; return [t[0] * from + o[0] * wall, t[1] * from + o[1] * wall, level.low + z] }
    for (const face of faces) {
      const [p] = face.points as [XYZ], { normal: [x, y] } = face
      if (face.spaces[0] !== level.space || dot([x, y], o) < 0.5 || Math.abs(dot(o, [p[0], p[1]]) - wall) > near) continue
      const drawn = face.points.map(([px, py, z]): PlanXY => [dot(t, [px, py]) - dot(t, a), z - level.low]), us = drawn.map(([u]) => u)
      const from = Math.max(startM, Math.min(...us)), to = Math.min(startM + widthM, Math.max(...us)), low = sillM, high = sillM + heightM
      if (to - from > near && within(drawn, [(from + to) / 2, (low + high) / 2])) face.holes.push({ typeId, inSlope: false, points: [place(from, low), place(to, low), place(to, high), place(from, high)] })
    }
  }
}
function placeRoofWindows(windows: readonly ShapeRoofWindow[], level: Level, pitchDegrees: number, faces: readonly HouseFace[]) {
  const [cos, sin] = [Math.cos(pitchDegrees * radians), Math.sin(pitchDegrees * radians)]
  for (const { sideId, typeId, startM, upM, widthM, heightM } of windows) {
    const i = level.sides.findIndex(({ id }) => id === sideId), a = at(level.outer, i), t = along(a, at(level.outer, i + 1)), o = outwardOf(level.outer, i), wall = dot(o, level.inner[i]!)
    const place = (u: number, up: number): XYZ => { const from = dot(t, a) + u, out = wall - up * cos; return [t[0] * from + o[0] * out, t[1] * from + o[1] * out, level.high + up * sin] }
    const points = [place(startM, upM), place(startM + widthM, upM), place(startM + widthM, upM + heightM), place(startM, upM + heightM)]
    const middle: PlanXY = [(points[0]![0] + points[2]![0]) / 2, (points[0]![1] + points[2]![1]) / 2]
    faces.find(({ spaces, normal: [x, y, z], points: outline }) => spaces[0] === level.space && z > near && z < 1 - near && dot([x, y], o) > near && within(outline.map(([u, v]) => [u, v]), middle))?.holes.push({ typeId, inSlope: true, points })
  }
}
/** The edge that is left round the glass of a sunspace, so that there is a surface with a window in it. Our own choice. */
export const frameM = 0.05
/** An outline without hollow corners, moved in by the same distance everywhere. */
function insetBy(points: readonly XYZ[], normal: XYZ, byM: number): XYZ[] {
  const unit = (v: XYZ): XYZ => v.map(value => value / Math.hypot(...v)) as XYZ, minus = (a: XYZ, b: XYZ): XYZ => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  return points.map((p, i) => {
    const before = unit(minus(p, at(points, i - 1))), after = unit(minus(at(points, i + 1), p))
    // Inwards from an edge is its normal in the plane. The corner moves so that it lies this far from both edges.
    const across = (e: XYZ): XYZ => [normal[1] * e[2] - normal[2] * e[1], normal[2] * e[0] - normal[0] * e[2], normal[0] * e[1] - normal[1] * e[0]]
    const [m, n] = [across(before), across(after)], share = byM / (1 + m[0] * n[0] + m[1] * n[1] + m[2] * n[2])
    return p.map((value, k) => value + share * (m[k]! + n[k]!)) as XYZ
  })
}

// ---- All of it
function sunspaceOf({ sunspace, sides, wallThicknessM, levels }: HouseShape, ground: Level): { outline: PlanXY[], solid: Solid } | undefined {
  if (!sunspace) return undefined
  // Its inside dimensions, from the inner face of the wall: its floor and its glass keep their areas.
  const i = sides.findIndex(({ id }) => id === sunspace.sideId), o = outwardOf(ground.outer, i), { startM, widthM, depthM, heightM, roofPitchDegrees } = sunspace
  const outline = beside(ground.outer, i, startM, widthM, depthM).map(([x, y]): PlanXY => [x - o[0] * wallThicknessM, y - o[1] * wallThicknessM])
  const tan = Math.tan(roofPitchDegrees * radians), top = levels.length > 1 ? Math.min(heightM, ground.high) : heightM, slope: Slope = [-o[0] * tan, -o[1] * tan, top + dot(o, outline[0]!) * tan]
  return { outline, solid: { space: 'sunspace', heated: false, holds: inside(outline), low: 0, high: () => slope } }
}
const isUpright = ({ normal }: Face) => Math.abs(normal[2]) < near

/** The spaces of a house and every surface between and around them. */
export function modelOf(shape: HouseShape): HouseModel {
  const levels = levelsOf(shape), ground = levels[0]!, top = levels.at(-1)!, covering = coveringOf(shape, top), { garage, earth } = shape
  const garageBox = garageOutline(shape, levels), sunspace = sunspaceOf(shape, ground), inHouse = inside(ground.inner)
  // Under a second level the garage ends at its floor: that floor has no thickness here.
  const garageTop = garage && (levels.length > 1 ? Math.min(garage.heightM, ground.high) : garage.heightM)
  const solids: Solid[] = [
    ...levels.map((level): Solid => ({ space: level.space, heated: true, holds: inside(level.inner), low: level.low, high: level === top ? covering.top : flat(level.high) })),
    ...covering.attics,
    ...garageBox ? [{ space: 'garage', heated: false, holds: (p: PlanXY) => inside(garageBox)(p) && !inHouse(p), low: 0, high: flat(garageTop!) }] : [],
    ...sunspace ? [sunspace.solid] : []
  ]
  const outlines = [...levels.map(({ inner }) => inner), ...garageBox ? [garageBox] : [], ...sunspace ? [sunspace.outline] : []].flat()
  const changes = levels.flatMap(level => level.sides.flatMap((side, i) => {
    const a = at(level.outer, i), t = along(a, at(level.outer, i + 1))
    return changesOn(shape, side).map((u): PlanXY => [a[0] + t[0] * u, a[1] + t[1] * u]).map(p => ({ axis: Math.abs(t[0]) > 0.5 ? 0 : 1, p }))
  }))
  const cutsAlong = (axis: 0 | 1) => [...outlines.map(p => p[axis]), ...changes.filter(change => change.axis === axis).map(({ p }) => p[axis])]
  const soil = (side: ShapeSide | undefined) => earth?.sides.find(({ sideId }) => sideId === side?.id)?.heightM ?? 0
  const skinOf = (space: string, p: PlanXY, outward: PlanXY, z: number, other: string | undefined): Skin => {
    const i = levels.findIndex(level => level.space === space), found = i < 0 || (!outward[0] && !outward[1]) ? undefined : sideAt(levels[i]!, p, outward)
    if (!found) return { beyond: !other && z < near ? 'ground' : 'outdoors' }
    const { side, alongM } = found, { neighbour, beyond } = side, wall = wallTypeAt(shape, i, side, alongM)
    if (other) return { beyond: 'outdoors', wall }
    const joined = beyond === 'HEATED_NEIGHBOUR' && (!neighbour || (alongM > neighbour.startM && alongM < neighbour.startM + neighbour.widthM))
    return { beyond: joined ? 'neighbour' : !i && z < soil(side) ? 'ground' : 'outdoors', wall }
  }
  const faces = facesOf({
    solids, skinOf, lines: covering.lines, xs: snapped([...covering.xs, ...cutsAlong(0)]), ys: snapped([...covering.ys, ...cutsAlong(1)]),
    heights: p => { const height = soil(sideAt(ground, p, undefined)?.side); return height ? [height] : [] }
  }).map((face): HouseFace => ({ ...face, spaces: face.spaces as HouseFace['spaces'], holes: [] }))
  for (const level of levels) placeOpenings(level, faces.filter(isUpright))
  const { roof } = shape, windows = roof.kind === 'HEATED_GABLE' ? roof.windows : roof.kind === 'UNHEATED_ATTIC' ? roof.openSlopes?.windows : undefined
  if (windows && roof.kind !== 'FLAT') placeRoofWindows(windows, top, roof.pitchDegrees, faces)
  for (const face of faces) if (face.spaces[0] === 'sunspace' && face.normal[2] > -near) face.holes.push({ typeId: { sunspace: isUpright(face) ? 'walls' : 'roof' }, inSlope: !isUpright(face), points: insetBy(face.points, face.normal, frameM) })
  const floorOf = (space: string) => faces.filter(({ spaces, normal }) => spaces[1] === space && normal[2] > 1 - near).map(({ points }) => points)
    .reduce((a, b) => turned(b)[2] > turned(a)[2] ? b : a).map(([x, y]): PlanXY => [x, y])
  const drawn: Partial<Record<string, PlanXY[]>> = { ...Object.fromEntries(levels.map(({ space, inner }) => [space, inner])), garage: garageBox, sunspace: sunspace?.outline }
  return { faces, spaces: solids.map(({ space, heated, low }) => ({ id: space as SpaceId, heated, low, outline: drawn[space] ?? floorOf(space) })) }
}
/** Lines nearer than a hundredth of a millimetre are one. */
const snapped = (values: readonly number[]) => [...values].sort((a, b) => a - b).filter((value, i, all) => !i || value - all[i - 1]! > 1e-5)
