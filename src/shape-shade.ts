// AMB-575. What of the house itself stands before a wall or a window of a plan with several inside corners, as a horizon of 36 sectors.
import type { HouseShape } from './any-shape.js'
import { insideCornersIn } from './shape-outline.js'
import { distanceTo, holds, type PlanPoint } from './shape-step.js'

/** Something that stands on the plan, up to a height above the inside of the ground floor. */
export interface Box { corners: readonly PlanPoint[], heightM: number }

const radians = Math.PI / 180, hair = 1e-6
/** Annexe III §3.2.3.14, Figure 10: 36 sectors of 10°, clockwise from the normal, each read in its middle. */
export const sectors = (normal: PlanPoint, angle: (ray: PlanPoint) => number) => Array.from({ length: 36 }, (_, i) => {
  const turn = (-175 + 10 * i) * radians, cos = Math.cos(turn), sin = Math.sin(turn)
  return angle({ xM: normal.xM * cos + normal.yM * sin, yM: normal.yM * cos - normal.xM * sin })
})

/** The house itself: each level up to its ceiling, on its own outline. */
export function houseBoxes({ outline, levels, intermediateFloorM = 0 }: HouseShape): Box[] {
  let elevation = 0
  return levels.map(level => {
    const heightM = elevation + level.heightM
    elevation = heightM + intermediateFloorM
    return { corners: level.outline ?? outline, heightM }
  })
}

/** A hair longer at both ends, so that a direction towards the very corner counts as meeting this wall. */
function longer(from: PlanPoint, to: PlanPoint): PlanPoint[] {
  const length = Math.hypot(to.xM - from.xM, to.yM - from.yM), x = (to.xM - from.xM) / length * hair, y = (to.yM - from.yM) / length * hair
  return [{ xM: from.xM - x, yM: from.yM - y }, { xM: to.xM + x, yM: to.yM + y }]
}

/** Seen from a point of side i of a level, `alongM` from its first corner and `centreM` above the inside of the ground floor. */
export type HouseShade = (level: number, i: number, alongM: number, centreM: number) => object[]

/**
 * AMB-575. The walls that meet the side in an inside corner are its lateral masks already (Annexe III §3.2.3.11), endless upwards.
 * A direction that first meets one of them therefore has no horizon. In a rectangle and in an L no other wall stands before a side.
 */
export function houseShade(shape: HouseShape): HouseShade {
  const boxes = houseBoxes(shape)
  if (boxes.every(({ corners }) => insideCornersIn(corners).length < 2)) return () => []
  return (level, i, alongM, centreM) => {
    const own = boxes[level]!.corners, count = own.length, end = (i + 1) % count, from = own[i]!, to = own[end]!, inside = insideCornersIn(own)
    const length = Math.hypot(to.xM - from.xM, to.yM - from.yM), x = (to.xM - from.xM) / length, y = (to.yM - from.yM) / length
    const normal = { xM: y, yM: -x }, eye = { xM: from.xM + x * alongM, yM: from.yM + y * alongM }, before = { xM: eye.xM + y * hair, yM: eye.yM - x * hair }
    const masks = [...inside.includes(i) ? [longer(own.at(i - 1)!, from)] : [], ...inside.includes(end) ? [longer(to, own[(end + 1) % count]!)] : []]
    // Rooms that go out over this place, above a garage, are no wall before it.
    const seen = boxes.filter(({ corners, heightM }) => heightM > centreM && !holds(corners, before))
    const horizon = sectors(normal, ray => {
      if (ray.xM * normal.xM + ray.yM * normal.yM <= hair) return 0
      const wall = distanceTo(own, eye, ray), mask = Math.min(...masks.map(edge => distanceTo(edge, eye, ray) ?? Infinity))
      if (wall !== undefined && mask <= wall + hair) return 0
      return Math.max(0, ...seen.map(({ corners, heightM }) => {
        const far = distanceTo(corners, eye, ray)
        return far === undefined ? 0 : Math.atan((heightM - centreM) / far) / radians
      }))
    })
    return horizon.some(angle => angle > 0) ? [{ kind: 'permanent', horizon }] : []
  }
}
