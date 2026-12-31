// Beside the plan, on a gable: the rooms behind it that have no ceiling under the slopes.
import type { Child } from './dom.ts'
import { h } from './live.ts'
import { L } from './i18n.ts'
import { metres, Refused } from './plan-house.ts'
import { farthest, gablesOf, openLimits, openOf, reachOf } from './plan-open.ts'
import { button, field } from './plan-panel.ts'
import { attemptOwn, desk, seen, tried, triedValue } from './plan-state.ts'
import type { Floor, OpenRooms } from './plan-house.ts'

const give = (open: OpenRooms | undefined) =>
  tried((_, plan) => {
    if (open) plan.open = open
    else delete plan.open
  })
/** Only under a roof with an unheated attic, on the floor that it lies on. */
export function openFields(floor: Floor, i: number): Child {
  const { described, plan } = seen(),
    { storeys, roof, ends } = described.answers,
    gable = gablesOf(floor).find(item => item.i === i),
    onTop = storeys === 'one' || (storeys === 'two' && desk.upstairs)
  // Behind a hip there is no gable that they could begin at.
  if (roof !== 'attic' || !onTop || !gable || ends === 'hips') return null
  const { id } = floor.walls[i],
    { most } = gable,
    now = plan.open?.wall === id ? openOf(floor, plan.open) : undefined
  if (!now) {
    const far = reachOf(floor, most)
    return far === undefined
      ? null
      : h(
          'div.planActs',
          button(
            L('Pièces ouvertes jusqu’au toit, derrière ce mur', 'Rooms open up to the roof, behind this wall'),
            'open-here',
            () => attemptOwn(() => give({ wall: id, far, assumed: true }), 'open-here'),
            'link'
          )
        )
  }
  return [
    field(
      'open-far',
      L('Ouvert jusqu’au toit, depuis ce mur, sur', 'Open up to the roof, from this wall, over'),
      now.far,
      'm',
      (wanted, place) =>
        attemptOwn(
          () =>
            triedValue(now.far, wanted, far => {
              const last = farthest(floor, most),
                whole = floor.pts.length === 4 && Math.abs(far - most) < 0.005
              if (!whole && (far < openLimits.least - 1e-6 || far > last + 1e-6))
                throw new Refused(
                  L(
                    `De ${metres(openLimits.least)} à ${metres(last)} m`,
                    `From ${metres(openLimits.least)} to ${metres(last)} m`
                  ) +
                    (floor.pts.length === 4
                      ? L(`, ou ${metres(most)} m pour tout l’étage.`, `, or ${metres(most)} m for the whole floor.`)
                      : L(' : pas plus loin que l’angle rentrant.', ': no farther than the inside corner.'))
                )
              return give({ wall: id, far: whole ? most : far })
            }),
          place
        ),
      { guess: Boolean(plan.open!.assumed) }
    ),
    h(
      'p.planNote',
      now.whole
        ? L('Aucune pièce n’a de plafond sous ce toit.', 'No room has a ceiling under this roof.')
        : L(
            'Mesuré de dehors jusqu’au mur des combles, supposé aussi isolé que les murs. Les autres pièces gardent leur plafond.',
            'Measured from outside to the wall of the attic, assumed as well insulated as the walls. The other rooms keep their ceiling.'
          )
    ),
    h(
      'div.planActs',
      plan.open!.assumed
        ? button(L('C’est exact', 'This is right'), 'open-sure', () =>
            attemptOwn(() => give({ wall: id, far: now.far }))
          )
        : null,
      button(
        L('Remettre le plafond', 'Put the ceiling back'),
        'open-gone',
        () => attemptOwn(() => give(undefined)),
        'link'
      )
    )
  ]
}
