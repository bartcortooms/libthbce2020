// The sunspace of a drawn plan (« véranda »): an unheated glazed space against one wall of the ground floor. The method gives
// it an hourly balance of its own (Annexe III §§5.3 and 5.4). Windows and doors can stand behind it, but not halfway.
import { L } from './i18n.ts'
import { coveredBy, cornersOf, placedOn } from './plan-garage.ts'
import { boxOf, cm, ends, indexOf, inner, lengthOf, metres } from './plan-house.ts'
import type { Floor, Opening, Plan, Sunspace } from './plan-house.ts'

/** Nobody said it, so it is drawn as a guess. */
export const usualSunspace = { w: 4, d: 3, height: 2.5 }
export const sunspaceLimits = { w: [1.5, 12], d: [1, 6], height: [2.1, 3.5] } as const
/** Its roof comes down from the house. A value of our own. */
export const sunspacePitch = 8
const within = (value: number, [least, most]: readonly [number, number]) => value >= least && value <= most
export const sunspaceFits = ({ w, d, height = usualSunspace.height }: Sunspace) =>
  within(w, sunspaceLimits.w) && within(d, sunspaceLimits.d) && within(height, sunspaceLimits.height)
export const sunspaceHeight = ({ height }: Sunspace, ceiling: number) =>
  height ?? Math.min(usualSunspace.height, ceiling)
/** How high its front is, where the roof ends. */
export const frontOf = (height: number, depth: number) => height - depth * Math.tan((sunspacePitch * Math.PI) / 180)
export const sunspaceCorners = (floor: Floor) => placedOn(floor, floor.sunspace)

/** The sunspace and the pergolas stay each before its wall, and never go past its ends. */
export function settleBeside(floor: Floor, guessedOnly = false) {
  if (floor.sunspace && indexOf(floor, floor.sunspace.wall) < 0) delete floor.sunspace
  if (floor.pergolas) floor.pergolas = floor.pergolas.filter(({ wall }) => indexOf(floor, wall) >= 0)
  for (const item of [floor.sunspace, ...(floor.pergolas ?? [])])
    if (item && (!guessedOnly || item.assumed))
      item.at = cm(Math.max(0, Math.min(item.at, lengthOf(floor, indexOf(floor, item.wall)) - item.w)))
}
/** Whether an opening of the ground floor has the sunspace before it, wholly or for a part. */
const before = ({ sunspace }: Floor, { wall, at, w, level }: Opening) =>
  sunspace &&
  level === 'ground' &&
  wall === sunspace.wall &&
  at < sunspace.at + sunspace.w - 1e-6 &&
  at + w > sunspace.at + 1e-6
/** The windows and doors behind it. */
export const behindSunspace = (floor: Floor) => floor.openings.filter(opening => before(floor, opening))
/** Where it cannot stand on the ground, in words. */
function placeTrouble(plan: Plan, i: number, joined: (i: number) => boolean) {
  const corners = sunspaceCorners(plan)!,
    { at, w } = plan.sunspace!,
    { x0, x1, y0, y1 } = boxOf(corners),
    meets = (box: ReturnType<typeof boxOf>, slack: number) =>
      box.x0 < x1 + slack && box.x1 > x0 - slack && box.y0 < y1 + slack && box.y1 > y0 - slack
  if (joined(i))
    return L(
      'Ce côté touche la maison voisine : il n’y a pas de place pour une véranda.',
      'This side touches the neighbour’s house: there is no place for a sunspace.'
    )
  if (at < -1e-6 || at + w > lengthOf(plan, i) + 1e-6)
    return L('La véranda dépasserait de son mur.', 'The sunspace would go past its wall.')
  if (
    plan.pts.some((_, k) => k !== i && (coveredBy(plan, k, corners) || meets(boxOf(ends(plan, k)), -0.005))) ||
    (inner(plan, i) && plan.pts.some((_, k) => k !== i && meets(boxOf(ends(plan, k)), 0.005) && inner(plan, k)))
  )
    return L(
      'La véranda toucherait un second mur : la page ne calcule que celle qui est contre un seul.',
      'The sunspace would touch a second wall: the page calculates one that stands against a single wall only.'
    )
  const garage = cornersOf(plan)
  if (garage && meets(boxOf(garage), 0.005))
    return L('La véranda toucherait le garage.', 'The sunspace would touch the garage.')
  if (plan.walls[i].soil)
    return L(
      'Il y a de la terre contre ce mur : la véranda n’y a pas de place.',
      'There is soil against this wall: the sunspace has no place there.'
    )
}
/** Why the page cannot calculate this sunspace, in words. */
export function sunspaceTrouble(plan: Plan, joined: (i: number) => boolean, ceiling: number, upstairs: boolean) {
  const { sunspace } = plan
  if (!sunspace) return
  const why = placeTrouble(plan, indexOf(plan, sunspace.wall), joined)
  if (why) return why
  const height = sunspaceHeight(sunspace, ceiling),
    most = ceiling + (upstairs ? 0.3 : 0)
  if (height > most + 1e-6)
    return L(
      `La véranda ne monte pas plus haut que ${metres(most)} m ici.`,
      `The sunspace goes no higher than ${metres(most)} m here.`
    )
  if (frontOf(height, sunspace.d) < 1.6)
    return L(
      'Son toit descendrait trop bas devant : elle est trop profonde pour sa hauteur.',
      'Its roof would come down too low at the front: it is too deep for its height.'
    )
  for (const { at, w, sill, h } of behindSunspace(plan)) {
    if (at < sunspace.at - 1e-6 || at + w > sunspace.at + sunspace.w + 1e-6)
      return L(
        'Une fenêtre ou une porte ne serait qu’en partie derrière la véranda : la page ne le calcule pas.',
        'A window or a door would be only partly behind the sunspace: the page does not calculate that.'
      )
    if (sill + h > height + 1e-6)
      return L('Une fenêtre derrière elle monterait plus haut.', 'A window behind it would go higher.')
  }
}
/**
 * What the calculation asks of it: double glazing in frames with a thermal break, of which a third of the sides opens. Every
 * value is a mean over glass and frame, and our own. The outside blinds stay up in a wind of more than 15 m/s, as in the
 * rules of 2012: those of 2020 leave it open.
 */
export function sunspaceMade({ blinds = false }: Sunspace, source: string) {
  const part = (solarFactor: number, lightFactor: number, openShare: number) => ({
    uValue: 2,
    solarFactor,
    lightFactor,
    openShare,
    ...(blinds ? { withBlinds: { solarFactor: 0.1, lightFactor: 0.1 } } : {})
  })
  return {
    walls: part(0.5, 0.6, 0.3),
    roof: part(0.45, 0.55, 0),
    ...(blinds ? { blinds: { place: 'OUTSIDE', windLimitMetersPerSecond: 15 } } : {}),
    stackHeightM: 1.5,
    floor: { uValue: 0.5, source },
    source
  }
}
