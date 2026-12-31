// The roof of one pitch over any right-angled outline as the picture shows it: with its eaves and verges. The library knows its slopes.
import { gablesIn, grown, heightAt, pastGables, roofPlanes } from '../../dist/roof-planes.js'
import { EAVES, VERGE } from './house-measures.ts'
import type { Point } from './model.ts'

export { gablesIn }
interface Slope {
  /** Corners in plan with their height above the walls, for a pitch of 1. */
  corners: [Point, number][]
}
const made = new Map<string, { slopes: Slope[]; top: number }>()
export function roofOver(pts: readonly Point[], gables: readonly number[]) {
  const key = JSON.stringify([pts, gables]),
    known = made.get(key)
  if (known) return known
  const isGable = (i: number) => gables.includes(i),
    planes = roofPlanes(
      grown(pts, i => (isGable(i) ? VERGE : EAVES)),
      pastGables(pts, isGable, EAVES)
    ),
    slopes = planes.flatMap(({ plane, outlines }) =>
      outlines.map(ring => ({ corners: ring.map((p): [Point, number] => [p, heightAt(plane, p) - EAVES]) }))
    ),
    result = { slopes, top: Math.max(...slopes.flatMap(({ corners }) => corners.map(([, z]) => z))) }
  if (made.size > 60) made.delete(made.keys().next().value!)
  made.set(key, result)
  return result
}
