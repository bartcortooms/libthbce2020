// The windows and doors of a drawn plan: how large they are, what they need around them, and why one cannot stand somewhere.
import { L } from './i18n.ts'
import { along, cm, indexOf, measuresOf, metres, reach, refuse } from './plan-house.ts'
import { coveredBy, heightOf } from './plan-garage.ts'
import type { Floor, Level, Opening, OpeningKind } from './plan-house.ts'

export const sizes: Record<OpeningKind, { w: number; h: number; sill: number }> = {
  window: { w: 1.2, h: 1.25, sill: 0.9 },
  bay: { w: 2.4, h: 2.15, sill: 0 },
  door: { w: 0.9, h: 2.15, sill: 0 }
}
/** What limits an opening besides its wall. */
export interface Room {
  ceiling: number
  /** The slope of the roof over the rooms upstairs, and the height of the wall where it begins. */
  pitch: number
  knee: number
}
/** Whether a wall upstairs goes up to the ridge, under the slopes. The ridge runs along the longer side. */
export function gable(plan: Pick<Floor, 'pts'>, i: number) {
  const { width, depth } = measuresOf(plan)
  return width >= depth === Boolean(along(plan, i)[1])
}
/** The width that an opening needs between the ends of a gable, for its top to stay under the slope. */
export const underSlope = ({ sill, h }: Pick<Opening, 'sill' | 'h'>, { pitch, knee }: Room) =>
  Math.max(0, (sill + h - knee) / Math.tan((pitch * Math.PI) / 180))
/** Two openings that take the same place. */
const meets = (one: Opening, other: Opening) =>
  other !== one &&
  other.level === one.level &&
  other.wall === one.wall &&
  one.at < other.at + other.w - 1e-6 &&
  other.at < one.at + one.w - 1e-6
function behindGarage(floor: Floor, i: number, { level, at, w, sill }: Opening) {
  const span = level === 'ground' ? coveredBy(floor, i) : undefined
  return span && at < span[1] - 1e-6 && at + w > span[0] + 1e-6 && sill < heightOf(floor.garage!) - 1e-6
}
/** What is wrong with an opening, in words. */
export function trouble(plan: Floor, opening: Opening, room: Room): string | undefined {
  const i = indexOf(plan, opening.wall),
    [from, to] = reach(plan, i),
    { at, w, h, sill, level } = opening
  if (w > to - from + 1e-6) return L('Plus large que son mur.', 'Wider than its wall.')
  if (at < from - 1e-6 || at + w > to + 1e-6) return L('Dépasse du mur.', 'Goes past the wall.')
  if (level === 'slopes') {
    if (!gable(plan, i))
      return L('Sous la pente, ce mur n’a qu’un mètre de haut.', 'Under the slope, this wall is only one metre high.')
    const clear = underSlope(opening, room)
    if (at < from + clear - 1e-6 || at + w > to - clear + 1e-6)
      return L('Dépasse de la pente du toit.', 'Goes past the slope of the roof.')
  } else if (sill + h > room.ceiling + 1e-6)
    return L(
      `Plus haut que le plafond (${metres(room.ceiling)} m).`,
      `Higher than the ceiling (${metres(room.ceiling)} m).`
    )
  if (behindGarage(plan, i, opening))
    return L(
      'Derrière le garage : la page ne calcule pas une ouverture vers un local non chauffé.',
      'Behind the garage: the page does not calculate an opening towards an unheated space.'
    )
  return plan.openings.some(other => meets(opening, other))
    ? L('Deux ouvertures se chevauchent.', 'Two openings overlap.')
    : undefined
}
/** Brings an opening back onto its wall, for a hand that pulls it. */
export function keepOn(plan: Floor, opening: Opening, room: Room) {
  const i = indexOf(plan, opening.wall),
    [from, to] = reach(plan, i),
    clear = opening.level === 'slopes' && gable(plan, i) ? underSlope(opening, room) : 0
  if (opening.assumed) opening.w = Math.min(opening.w, Math.max(0.4, cm(to - from - 2 * clear - 0.2)))
  opening.at = cm(Math.max(from + clear, Math.min(opening.at, to - clear - opening.w)))
}
/** A guess gives way to what the visitor said, and to the wall. What was placed stays where it is. */
export function settleOpenings(plan: Floor, room: Room) {
  for (const opening of plan.openings) if (opening.assumed) keepOn(plan, opening, room)
  for (const opening of plan.openings.filter(({ assumed }) => assumed))
    if (trouble(plan, opening, room)) plan.openings = plan.openings.filter(item => item !== opening)
}
/** Takes an opening as it was typed, or says why not. The guesses in its place give way. */
export function insist(plan: Floor, opening: Opening, room: Room) {
  plan.openings = plan.openings.filter(other => !other.assumed || !meets(opening, other))
  const why = trouble(plan, opening, room)
  if (why) refuse(why)
}
/** The widest free place of a wall, for something that stands on it. */
function freeOn(plan: Floor, i: number, level: Level, clear: number) {
  const { id } = plan.walls[i],
    [first, last] = reach(plan, i),
    [from, to] = [first + clear, last - clear],
    covered = level === 'ground' ? coveredBy(plan, i) : undefined,
    all = [
      ...plan.openings.filter(opening => opening.wall === id && opening.level === level),
      ...(covered ? [{ at: covered[0], w: covered[1] - covered[0] }] : [])
    ].sort((a, b) => a.at - b.at)
  let best = { from, room: 0 },
    at = from
  for (const { at: begin, w } of [...all, { at: to, w: 0 }]) {
    if (begin - at > best.room) best = { from: at, room: begin - at }
    at = Math.max(at, begin + w)
  }
  return best
}
/** Puts an opening in the widest free place of a wall. */
export function place(plan: Floor, i: number, level: Level, kind: OpeningKind, id: string, room: Room) {
  const { w, h, sill } = sizes[kind],
    clear = level === 'slopes' ? cm(underSlope({ sill, h }, room) + 0.05) : 0,
    { from, room: free } = freeOn(plan, i, level, clear),
    width = Math.min(w, Math.floor((free - 0.2) * 10) / 10)
  if (width < 0.4) refuse(L('Il n’y a plus de place sur ce mur.', 'There is no room left on this wall.'))
  plan.openings.push({ id, wall: plan.walls[i].id, level, kind, at: cm(from + (free - width) / 2), w: width, h, sill })
}
