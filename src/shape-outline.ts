// The outline of a level: what the shape accepts, where it turns inwards, and where its roof has a gable. Plain geometry before rotation.
import { HouseInputError, invalid } from './input.js'
import { edgesMeet, mostCorners } from './method/authoring/residential-house-geometry.js'
import { areaBeyond, garageOn, type PlanPoint } from './shape-step.js'

const refuse = (path: string, message: string): never => { throw new HouseInputError([{ code: 'UNSUPPORTED_TOPOLOGY', path, message }]) }
const next = (points: readonly PlanPoint[], i: number) => points[(i + 1) % points.length]!
/** Above 0 where the outline turns left, below 0 in an inside corner, 0 where it goes straight on or back. */
const turnAt = (outline: readonly PlanPoint[], i: number) => {
  const here = outline[i]!, from = outline.at(i - 1)!, to = next(outline, i)
  return (here.xM - from.xM) * (to.yM - here.yM) - (here.yM - from.yM) * (to.xM - here.xM)
}

/** The inside corners of an outline: none for a rectangle, one for an L. The side with the same index starts there. */
export const insideCornersIn = (outline: readonly PlanPoint[]): number[] => outline.flatMap((_, i) => turnAt(outline, i) < 0 ? [i] : [])

/** One ring of 4 to 24 corners with right angles, counterclockwise, that does not cross or touch itself. */
export function checkOutline(outline: readonly PlanPoint[], path: string): void {
  for (const [i, corner] of outline.entries()) {
    if (!Number.isFinite(corner?.xM) || !Number.isFinite(corner?.yM)) invalid(path + '[' + i + ']', 'Declare each corner with xM and yM in metres.')
  }
  if (outline.length < 4 || outline.length > mostCorners) refuse(path, 'An outline has 4 to ' + mostCorners + ' corners. This one has ' + outline.length + '.')
  for (const [i, from] of outline.entries()) {
    const to = next(outline, i), alongX = from.yM === to.yM, alongY = from.xM === to.xM
    if (alongX && alongY) invalid(path + '[' + i + ']', 'The next corner is the same point. Leave out one of the two, also when the last repeats the first.')
    if (!alongX && !alongY) refuse(path + '[' + i + ']', 'The wall from this corner is slanted. Walls are axis-aligned before the rotation, so that they meet at right angles.')
  }
  const straight = outline.findIndex((_, i) => turnAt(outline, i) === 0)
  if (straight >= 0) refuse(path + '[' + straight + ']', 'The outline does not turn at this corner. Leave it out: one straight wall is one side.')
  if (edgesMeet(outline)) invalid(path, 'The outline crosses or touches itself. It is one ring: a court that is closed on every side is not calculated.')
  if (!(outline.reduce((sum, from, i) => sum + from.xM * next(outline, i).yM - from.yM * next(outline, i).xM, 0) > 0)) {
    invalid(path, 'List the corners counterclockwise.')
  }
}

/**
 * AMB-576. The widths of the gables of a roof of one pitch over an outline, between interior faces. A rectangle has two over its short sides, and
 * an L one at the end of each wing. In any other outline a gable stands where the hipped roof has a triangle: over a side between two
 * outside corners when the square on that side lies in the house, because the two hips then meet above its middle.
 */
export function gableWidths(outline: readonly PlanPoint[], interior: readonly PlanPoint[], lengths: readonly number[]): number[] {
  const inside = insideCornersIn(outline), [first] = inside, count = outline.length
  if (first === undefined) return Array.from({ length: 2 }, () => Math.min(...lengths))
  // Each side of the inside corner runs to the end of a wing.
  if (inside.length === 1) return [lengths.at(first - 2)!, lengths[(first + 1) % count]!]
  const gables: number[] = []
  for (let k = 0; k < count; k++) {
    const i = (first + k) % count, before = (i + count - 1) % count
    // Two sides that meet both have the square only when they are equally long. Their roof has one ridge, so one gable.
    if (inside.includes(i) || inside.includes((i + 1) % count) || gables.at(-1) === before) continue
    if (areaBeyond(garageOn(interior, i, 0, lengths[i]!, -lengths[i]!), interior) < 1e-6) gables.push(i)
  }
  return gables.map(i => lengths[i]!)
}
