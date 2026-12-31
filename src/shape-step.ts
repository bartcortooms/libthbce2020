// Where a smaller upper floor stands on the ground floor, which part of the lower ceiling is then a roof, and which walls a
// garage touches. Plain geometry of two outlines with right angles, before rotation. Lengths and areas lie between interior faces (Annexe IV §1.3.5).
export interface PlanPoint { xM: number, yM: number }
/** One level: its exterior corners, its interior corners and, on each side, the part of the exterior edge that has rooms behind it. */
export interface LevelPlan { exterior: readonly PlanPoint[], interior: readonly PlanPoint[], opposed: readonly { startM: number, endM: number }[] }

export interface ShapeStep {
  /** The interior area of the ground floor that is not under the upper floor and its walls. */
  lowerRoofM2: number
  /** On each side of the ground floor, the length where the lower roof meets the wall. */
  lowerEdgesM: number[]
  /** The same, as stretches of the exterior side. */
  lowerSpans: { start: number, end: number }[][]
  /** On each side of the upper floor, the length that stands on the ceiling of the ground floor and not on its wall. */
  stepsM: number[]
  /** The interior area of the upper floor that is over the garage, beyond the ground floor and its walls. */
  overM2: number
  /** On each side of the upper floor, the length that stands over the garage. */
  overM: number[]
  /** On each side of the ground floor, the length that has rooms over the garage beyond its wall. */
  underM: number[]
}
export type StepFault = 'OVERHANG' | 'NO_LOWER_ROOF' | 'NARROW'

const hair = 1e-6
const next = (points: readonly PlanPoint[], i: number) => points[(i + 1) % points.length]!

/** Whether a point lies inside an outline with right angles: a ray towards x crosses an odd number of its sides. */
export function holds(outline: readonly PlanPoint[], { xM, yM }: PlanPoint): boolean {
  return outline.filter((from, i) => {
    const to = next(outline, i)
    // The two ends of an interior wall can differ in the last digit.
    return Math.abs(from.xM - to.xM) < hair && from.xM > xM && (from.yM > yM) !== (to.yM > yM)
  }).length % 2 === 1
}

const ascending = (values: number[]) => [...new Set(values)].sort((a, b) => a - b)

/** The area that lies inside the first outline and outside all the others, summed over the cells of their common grid. */
export function areaBeyond(inside: readonly PlanPoint[], ...others: (readonly PlanPoint[])[]): number {
  const all = [...inside, ...others.flat()]
  const xs = ascending(all.map(point => point.xM)), ys = ascending(all.map(point => point.yM))
  let area = 0
  for (const [i, x] of xs.slice(1).entries()) for (const [j, y] of ys.slice(1).entries()) {
    const fromX = xs[i]!, fromY = ys[j]!, middle = { xM: (fromX + x) / 2, yM: (fromY + y) / 2 }
    if (holds(inside, middle) && !others.some(other => holds(other, middle))) area += (x - fromX) * (y - fromY)
  }
  return area
}

/** The stretches of side i between two distances from its start, cut where the other outline can begin or end. */
function* stretches(outline: readonly PlanPoint[], i: number, other: readonly PlanPoint[], first: number, last: number) {
  const from = outline[i]!, to = next(outline, i), length = Math.hypot(to.xM - from.xM, to.yM - from.yM)
  const along = { x: (to.xM - from.xM) / length, y: (to.yM - from.yM) / length }
  const cuts = ascending([first, last, ...other.map(point => (point.xM - from.xM) * along.x + (point.yM - from.yM) * along.y)
    .filter(at => at > first && at < last)])
  for (const [k, end] of cuts.slice(1).entries()) {
    const start = cuts[k]!, middle = (start + end) / 2
    if (end - start < hair) continue
    // Counterclockwise, the outside is on the right.
    yield { start, end, outward: (by: number): PlanPoint => ({ xM: from.xM + along.x * middle + along.y * by, yM: from.yM + along.y * middle - along.x * by }) }
  }
}

const lengthOf = (outline: readonly PlanPoint[], i: number) => Math.hypot(next(outline, i).xM - outline[i]!.xM, next(outline, i).yM - outline[i]!.yM)

/** The interior length behind a stretch. Beside an inside corner the interior face is longer, and the rest goes with its nearest stretch. */
export function opposedLength(part: { start: number, end: number }, length: number, opposed: { startM: number, endM: number }): number {
  const start = part.start > 0 ? Math.max(part.start, opposed.startM) : opposed.startM
  return Math.max(0, (part.end < length ? Math.min(part.end, opposed.endM) : opposed.endM) - start)
}

/**
 * Compare the two plans. The upper floor stands on the ground floor, or on it and an unheated garage beside it. It steps back, or
 * goes out over the garage, by the thickness of a wall or more.
 */
export function stepBetween(ground: LevelPlan, upper: LevelPlan, wallThicknessM: number, garage: readonly PlanPoint[] = []): ShapeStep | StepFault {
  if (areaBeyond(upper.exterior, ground.exterior, garage) > hair) return 'OVERHANG'
  const overM2 = areaBeyond(upper.interior, ground.exterior), roofM2 = areaBeyond(ground.interior, upper.exterior)
  const lowerRoofM2 = roofM2 < hair ? 0 : roofM2
  const stepsM: number[] = [], overM: number[] = [], underM: number[] = []
  for (const [i, opposed] of upper.opposed.entries()) {
    let onCeiling = 0, overGarage = 0
    const length = lengthOf(upper.exterior, i)
    for (const part of stretches(upper.exterior, i, ground.exterior, 0, length)) {
      if (!holds(ground.exterior, part.outward(-hair))) overGarage += opposedLength(part, length, opposed)
      if (!holds(ground.exterior, part.outward(hair))) continue
      if (!holds(ground.exterior, part.outward(wallThicknessM - hair))) return 'NARROW'
      onCeiling += opposedLength(part, length, opposed)
    }
    stepsM.push(onCeiling)
    overM.push(overGarage)
  }
  for (const [i, opposed] of ground.opposed.entries()) {
    let under = 0
    const length = lengthOf(ground.exterior, i)
    for (const part of stretches(ground.exterior, i, upper.exterior, 0, length)) {
      if (!holds(upper.exterior, part.outward(hair))) continue
      if (!holds(upper.exterior, part.outward(wallThicknessM - hair))) return 'NARROW'
      under += opposedLength(part, length, opposed)
    }
    underM.push(under)
  }
  if (!lowerRoofM2 && overM2 < hair) return 'NO_LOWER_ROOF'
  const lowerSpans = ground.opposed.map((opposed, i) => [...stretches(ground.exterior, i, upper.exterior, opposed.startM, opposed.endM)]
    .filter(part => !holds(upper.exterior, part.outward(-hair))).map(({ start, end }) => ({ start, end })))
  const lowerEdgesM = lowerSpans.map(spans => spans.reduce((total, { start, end }) => total + end - start, 0))
  return { lowerRoofM2, lowerEdgesM, lowerSpans, stepsM, overM2, overM, underM }
}

/** What a garage touches of one side of the house. */
export interface GarageContact {
  /** Along the exterior side from its first vertex. */
  spans: { start: number, end: number }[]
  /** The length of the interior face behind it. */
  lengthM: number
  /** How many of its ends lie on the wall, away from the corners of the house. */
  ends: number
}

/** The corners of a garage that stands on side i, counterclockwise. */
export function garageOn(outline: readonly PlanPoint[], i: number, startM: number, widthM: number, depthM: number): PlanPoint[] {
  const from = outline[i]!, to = next(outline, i), length = lengthOf(outline, i)
  const x = (to.xM - from.xM) / length, y = (to.yM - from.yM) / length
  // Away from the house first, so that the outline of the garage turns the same way.
  return [[startM, 0], [startM, depthM], [startM + widthM, depthM], [startM + widthM, 0]]
    .map(([along, out]) => ({ xM: from.xM + x * along! + y * out!, yM: from.yM + y * along! - x * out! }))
}

/** On each side of a level, what the garage touches. Undefined when the garage would stand in the house. */
export function contactsOf(level: LevelPlan, garage: readonly PlanPoint[]): GarageContact[] | undefined {
  const { exterior, opposed } = level, outside = areaBeyond(garage, exterior)
  if (areaBeyond(garage, []) - outside > hair) return undefined
  return exterior.map((_, i) => {
    const length = lengthOf(exterior, i)
    const spans = [...stretches(exterior, i, garage, 0, length)].filter(part => holds(garage, part.outward(hair))).map(({ start, end }) => ({ start, end }))
    return { spans, lengthM: spans.reduce((total, part) => total + opposedLength(part, length, opposed[i]!), 0),
      ends: spans.flatMap(({ start, end }) => [start, end]).filter(at => at > hair && at < length - hair).length }
  })
}

/** How far a ray from a point goes before it meets the garage, or undefined when it misses. */
export function distanceTo(garage: readonly PlanPoint[], from: PlanPoint, ray: PlanPoint): number | undefined {
  const met = garage.flatMap((a, i) => {
    const b = next(garage, i), ex = b.xM - a.xM, ey = b.yM - a.yM, across = ray.xM * ey - ray.yM * ex
    if (Math.abs(across) < 1e-12) return []
    const far = ((a.xM - from.xM) * ey - (a.yM - from.yM) * ex) / across, along = ((a.xM - from.xM) * ray.yM - (a.yM - from.yM) * ray.xM) / across
    return far > hair && along >= 0 && along <= 1 ? [far] : []
  })
  return met.length ? Math.min(...met) : undefined
}
