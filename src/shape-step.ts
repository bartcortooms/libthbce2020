// Where a smaller upper floor stands on the ground floor: which part of the lower ceiling is a roof, and along which edges.
// Plain geometry of two outlines with right angles, before rotation. Lengths and areas lie between interior faces (Annexe IV §1.3.5).
export interface PlanPoint { xM: number, yM: number }
/** One level: its exterior corners, its interior corners and, on each side, the part of the exterior edge that has rooms behind it. */
export interface LevelPlan { exterior: readonly PlanPoint[], interior: readonly PlanPoint[], opposed: readonly { startM: number, endM: number }[] }

export interface ShapeStep {
  /** The interior area of the ground floor that is not under the upper floor and its walls. */
  lowerRoofM2: number
  /** On each side of the ground floor, the length where the lower roof meets the wall. */
  lowerEdgesM: number[]
  /** On each side of the upper floor, the length that stands on the ceiling of the ground floor and not on its wall. */
  stepsM: number[]
}
export type StepFault = 'OVERHANG' | 'NO_LOWER_ROOF' | 'NARROW'

const hair = 1e-6
const next = (points: readonly PlanPoint[], i: number) => points[(i + 1) % points.length]!

/** Whether a point lies inside an outline with right angles: a ray towards x crosses an odd number of its sides. */
function holds(outline: readonly PlanPoint[], { xM, yM }: PlanPoint): boolean {
  return outline.filter((from, i) => {
    const to = next(outline, i)
    return from.xM === to.xM && from.xM > xM && (from.yM > yM) !== (to.yM > yM)
  }).length % 2 === 1
}

const ascending = (values: number[]) => [...new Set(values)].sort((a, b) => a - b)

/** The area that lies inside the first outline and outside the second, summed over the cells of their common grid. */
function areaBeyond(inside: readonly PlanPoint[], outside: readonly PlanPoint[]): number {
  const all = [...inside, ...outside]
  const xs = ascending(all.map(point => point.xM)), ys = ascending(all.map(point => point.yM))
  let area = 0
  for (const [i, x] of xs.slice(1).entries()) for (const [j, y] of ys.slice(1).entries()) {
    const fromX = xs[i]!, fromY = ys[j]!, middle = { xM: (fromX + x) / 2, yM: (fromY + y) / 2 }
    if (holds(inside, middle) && !holds(outside, middle)) area += (x - fromX) * (y - fromY)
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

/** Compare the two plans. The upper floor stands wholly on the ground floor, and steps back by the thickness of a wall or more. */
export function stepBetween(ground: LevelPlan, upper: LevelPlan, wallThicknessM: number): ShapeStep | StepFault {
  if (areaBeyond(upper.exterior, ground.exterior) > hair) return 'OVERHANG'
  const lowerRoofM2 = areaBeyond(ground.interior, upper.exterior)
  if (lowerRoofM2 < hair) return 'NO_LOWER_ROOF'
  const stepsM: number[] = []
  for (const [i, opposed] of upper.opposed.entries()) {
    // Beside an inside corner the interior face is longer than the exterior one. The rest goes with its nearest stretch.
    let onCeiling = 0
    const length = lengthOf(upper.exterior, i)
    for (const part of stretches(upper.exterior, i, ground.exterior, 0, length)) {
      if (!holds(ground.exterior, part.outward(hair))) continue
      if (!holds(ground.exterior, part.outward(wallThicknessM - hair))) return 'NARROW'
      const start = part.start > 0 ? Math.max(part.start, opposed.startM) : opposed.startM
      onCeiling += Math.max(0, (part.end < length ? Math.min(part.end, opposed.endM) : opposed.endM) - start)
    }
    stepsM.push(onCeiling)
  }
  const lowerEdgesM = ground.opposed.map((opposed, i) => {
    let covered = 0
    for (const part of stretches(ground.exterior, i, upper.exterior, opposed.startM, opposed.endM)) {
      if (holds(upper.exterior, part.outward(-hair))) covered += part.end - part.start
    }
    return opposed.endM - opposed.startM - covered
  })
  return { lowerRoofM2, lowerEdgesM, stepsM }
}
