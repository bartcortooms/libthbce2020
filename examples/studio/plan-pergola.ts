// The pergolas of a drawn plan, each a flat cover that does not move, before the windows of one wall of the ground floor. The
// method has one value for its shade in winter and one in summer (AMB-150 and AMB-151). A solid roof counts as an overhang.
import { L } from './i18n.ts'
import { cornersOf, placedOn } from './plan-garage.ts'
import { boxOf, ends, indexOf, lengthOf, metres } from './plan-house.ts'
import type { HouseShape } from '../../dist/index.js'
import type { Cover, Floor, Opening, Pergola, Plan } from './plan-house.ts'

/** Nobody said it, so it is drawn as a guess. */
export const usualPergola = { w: 4, d: 3, height: 2.5, cover: 'slats' as Cover }
export const pergolaLimits = { w: [1, 20], d: [0.5, 8], height: [2, 4] } as const
const within = (value: number, [least, most]: readonly [number, number]) => value >= least && value <= most
export const pergolaFits = ({ w, d, height = usualPergola.height }: Pergola) =>
  within(w, pergolaLimits.w) && within(d, pergolaLimits.d) && within(height, pergolaLimits.height)
export const pergolaHeight = ({ height }: Pergola, ceiling: number) => height ?? Math.min(usualPergola.height, ceiling)
/** So many that a plan stays one that can be read. */
export const mostPergolas = 4
export const pergolaCorners = (floor: Floor) => (floor.pergolas ?? []).flatMap(item => [placedOn(floor, item) ?? []])
/** The windows under it, wholly or for a part. The page calculates no glass in a door. */
export const underPergola = ({ openings }: Floor, pergola: Pergola): Opening[] =>
  openings.filter(
    ({ wall, at, w, level, kind }) =>
      level === 'ground' &&
      kind !== 'door' &&
      wall === pergola.wall &&
      at < pergola.at + pergola.w - 1e-6 &&
      at + w > pergola.at + 1e-6
  )
/** Where it cannot stand on the ground, in words. */
function placeTrouble(plan: Plan, pergola: Pergola, joined: (i: number) => boolean) {
  const i = indexOf(plan, pergola.wall),
    { x0, x1, y0, y1 } = boxOf(placedOn(plan, pergola)!),
    { at, w } = pergola,
    meets = (box: ReturnType<typeof boxOf>) =>
      box.x0 < x1 - 0.005 && box.x1 > x0 + 0.005 && box.y0 < y1 - 0.005 && box.y1 > y0 + 0.005
  if (joined(i))
    return L(
      'Ce côté touche la maison voisine : il n’y a pas de place pour une pergola.',
      'This side touches the neighbour’s house: there is no place for a pergola.'
    )
  if (at < -1e-6 || at + w > lengthOf(plan, i) + 1e-6)
    return L('La pergola dépasserait de son mur.', 'The pergola would go past its wall.')
  if (plan.pts.some((_, k) => meets(boxOf(ends(plan, k)))))
    return L('La pergola entrerait dans la maison.', 'The pergola would stand in the house.')
  const garage = cornersOf(plan),
    sunspace = placedOn(plan, plan.sunspace)
  if (garage && meets(boxOf(garage)))
    return L('La pergola et le garage seraient au même endroit.', 'The pergola and the garage would be in one place.')
  if (sunspace && meets(boxOf(sunspace)))
    return L(
      'La pergola et la véranda seraient au même endroit.',
      'The pergola and the sunspace would be in one place.'
    )
  if (plan.pergolas?.some(other => other !== pergola && meets(boxOf(placedOn(plan, other)!))))
    return L('Deux pergolas seraient au même endroit.', 'Two pergolas would be in one place.')
}
/** Why the page cannot calculate one of the pergolas, in words. */
export function pergolaTrouble(plan: Plan, joined: (i: number) => boolean, ceiling: number) {
  for (const pergola of plan.pergolas ?? []) {
    const why = troubleOf(plan, pergola, joined, ceiling)
    if (why) return why
  }
}
function troubleOf(plan: Plan, pergola: Pergola, joined: (i: number) => boolean, ceiling: number) {
  const why = placeTrouble(plan, pergola, joined)
  if (why) return why
  const height = pergolaHeight(pergola, ceiling),
    most = ceiling + 0.3
  if (height > most + 1e-6)
    return L(
      `La pergola ne monte pas plus haut que ${metres(most)} m ici.`,
      `The pergola goes no higher than ${metres(most)} m here.`
    )
  for (const { at, w, sill, h, shades } of underPergola(plan, pergola)) {
    if (at < pergola.at - 1e-6 || at + w > pergola.at + pergola.w + 1e-6)
      return L(
        'Une fenêtre ne serait qu’en partie sous la pergola : la méthode n’a pas de règle pour cela.',
        'A window would be only partly under the pergola: the method has no rule for that.'
      )
    if (sill + h > height + 1e-6)
      return L('Une fenêtre monterait plus haut que la pergola.', 'A window would go higher than the pergola.')
    if (pergola.cover === 'full' && shades?.over)
      return L(
        'Une fenêtre a déjà une avancée au-dessus d’elle : sous un toit plein, la méthode n’en compte qu’une. Enlevez d’abord cette avancée.',
        'A window already has an overhang above it: under a solid roof the method counts only one. Remove that overhang first.'
      )
  }
}
/**
 * What each cover lets through: values of our own. The tables of the method end at 0.2, and what is above it counts as 0.2.
 * The method has no seasons for a shade so near, so plants count with their leaves in every month or not at all.
 */
const through = (solarTransmission: number, openness: number) => ({
  ...{ solarTransmission, lightTransmission: solarTransmission, openness },
  source: 'Atelier described house — illustrative value — cover of a pergola'
})
const covers: Record<Cover, NonNullable<HouseShape['pergolas']>[number]['cover']> = {
  slats: { kind: 'SLATS', ...through(0.4, 0.4) },
  full: { kind: 'SOLID' },
  cloth: { kind: 'SHEET', ...through(0.15, 0.05) },
  leaves: { kind: 'PLANTS', counts: 'ALWAYS_IN_LEAF', ...through(0.1, 0.1) },
  none: { kind: 'PLANTS', counts: 'NOT_AT_ALL' }
}
/** The same for the library. */
export const declaredPergolas = (pergolas: Pergola[], sideOf: (wall: string) => string, ceiling: number) => ({
  pergolas: pergolas.map((pergola, i) => ({
    ...{ id: 'pergola' + (i ? '-' + (i + 1) : ''), sideId: sideOf(pergola.wall), level: 0 },
    ...{ startM: pergola.at, widthM: pergola.w, depthM: pergola.d, heightM: pergolaHeight(pergola, ceiling) },
    cover: covers[pergola.cover ?? usualPergola.cover]
  }))
})
