// Rooms that go up to the slopes, beside rooms with a ceiling under an unheated attic (AMB-144). They begin at a gable of the
// top floor and reach some metres into the house. Over an L they stay in their wing (AMB-145).
import { boxOf, cm, ends, indexOf, inside, lengthOf, outward } from './plan-house.ts'
import type { Floor, OpenRooms, Plan, XY } from './plan-house.ts'

/** Outside to the wall that begins the attic, in metres. Limits of our own. */
export const openLimits = { least: 1.5, spare: 1.5 } as const
/** Nobody said it, so it is drawn as a guess. */
const usualFar = 5
/** The gables of the attic over this floor, each with how far the straight roof behind it goes. */
export function gablesOf(floor: Floor): { i: number; most: number }[] {
  if (floor.pts.length > 6) return []
  const count = floor.pts.length,
    hollow = floor.pts.findIndex((_, i) => inside(floor, i))
  if (hollow >= 0) {
    // From the free end of each wing to the inside corner.
    const before = (hollow + count - 1) % count
    return [
      { i: (hollow + count - 2) % count, most: lengthOf(floor, before) },
      { i: (hollow + 1) % count, most: lengthOf(floor, hollow) }
    ]
  }
  const { x0, x1, y0, y1 } = boxOf(floor.pts),
    along = x1 - x0 >= y1 - y0
  return floor.pts.flatMap((_, i) => (Boolean(outward(floor, i)[0]) === along ? [{ i, most: Math.max(x1 - x0, y1 - y0) }] : [])) // prettier-ignore
}
/** The farthest that the rooms reach beside an attic that keeps some room. Only a rectangle can be open as a whole. */
export const farthest = (floor: Floor, most: number) => cm(floor.pts.length > 4 ? most : most - openLimits.spare)
/** How far they reach here: the nearest that can be. Undefined where nothing fits. */
export function reachOf(floor: Floor, most: number, far = Math.min(usualFar, most / 2)): number | undefined {
  const end = farthest(floor, most)
  if (floor.pts.length === 4 && far > (end + most) / 2) return most
  return end < openLimits.least ? undefined : cm(Math.max(openLimits.least, Math.min(far, end)))
}
/** The open rooms of the floor under the roof, if there are any where they can be. */
export function openOf(floor: Floor, open: OpenRooms | undefined) {
  const gable = open && gablesOf(floor).find(({ i }) => i === indexOf(floor, open.wall)),
    far = gable && reachOf(floor, gable.most, open.far)
  if (!gable || far === undefined) return
  const [a, b] = ends(floor, gable.i),
    [x, y] = outward(floor, gable.i),
    back = ([u, v]: XY): XY => [cm(u - x * far), cm(v - y * far)]
  return {
    ...{ i: gable.i, far, most: gable.most, whole: floor.pts.length === 4 && far === gable.most },
    corners: [a, b, back(b), back(a)] as XY[],
    ridgeAlong: x ? ('x' as const) : ('y' as const)
  }
}
/** After a change of the walls: gone with its gable, and never farther than the roof goes. */
export function settleOpen(plan: Plan) {
  if (!plan.open) return
  const at = openOf(plan.upper ?? plan, plan.open)
  if (at) plan.open.far = at.far
  else delete plan.open
}
