// Beside the plan: the sunspace. What a drawing does not tell of it is assumed, in grey, and is changed here.
import type { Child } from './dom.ts'
import { h } from './live.ts'
import { L } from './i18n.ts'
import { along, indexOf, inner, lengthOf, metres, outward, Refused } from './plan-house.ts'
import { button, choice, field, head } from './plan-panel.ts'
import { remove } from './plan-pull.ts'
import { attemptOwn, goTo, seen, tried, triedValue } from './plan-state.ts'
import { behindSunspace, sunspaceFits, sunspaceHeight, sunspaceLimits, usualSunspace } from './plan-sunspace.ts'
import { wallName } from './plan-words.ts'
import type { Plan, Sunspace } from './plan-house.ts'
import type { Own } from './own.ts'

const set = (patch: Partial<Sunspace>, placed = false): Own =>
  tried((_, plan) => {
    Object.assign(plan.sunspace!, patch)
    if (placed) delete plan.sunspace!.assumed
  }, true)
/** The place on a wall nearest to its middle where no window is cut in two. */
function standsOn(wall: string, w: number, d: number, assumed: boolean): Own {
  const { plan } = seen(),
    spare = Math.max(0, lengthOf(plan, indexOf(plan, wall)) - w),
    places = Array.from({ length: Math.floor(spare * 10 + 1e-6) + 1 }, (_, i) => i / 10).sort(
      (a, b) => Math.abs(a - spare / 2) - Math.abs(b - spare / 2)
    )
  let why: Refused | undefined
  for (const at of places)
    try {
      return tried((_, next) => {
        next.sunspace = { ...next.sunspace, wall, at, w, d }
        if (assumed) next.sunspace.assumed = true
        else delete next.sunspace.assumed
      }, true)
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      why ??= error
    }
  throw why!
}
/** A sunspace against a wall, or against the one that looks most to the south. */
export function addSunspace(wall?: string) {
  const { plan, described } = seen(),
    turn = (described.answers.front * Math.PI) / 180,
    // The front looks down on the drawing, and `front` is counted clockwise from the south.
    south = (i: number) => {
      const [x, y] = outward(plan, i)
      return -y * Math.cos(turn) + x * Math.sin(turn)
    },
    list = plan.walls
      .map(({ id }, i) => ({ id, i }))
      .filter(({ i }) => !plan.walls[i].joined && !inner(plan, i))
      .sort((a, b) => south(b.i) - south(a.i)),
    done = attemptOwn(() => {
      let why: Refused | undefined
      for (const id of wall ? [wall] : list.map(item => item.id))
        for (const w of [usualSunspace.w, 5, 3, 6, 2, 7, 8])
          try {
            return standsOn(id, w, usualSunspace.d, true)
          } catch (error) {
            if (!(error instanceof Refused)) throw error
            why ??= error
          }
      throw why!
    })
  if (done) goTo({ chosen: { kind: 'sunspace' }, upstairs: false })
}
export function sunspacePanel(plan: Plan): Child {
  const { answers } = seen().described,
    sunspace = plan.sunspace!,
    guess = Boolean(sunspace.assumed),
    height = sunspaceHeight(sunspace, answers.ceiling),
    behind = behindSunspace(plan).length,
    number = (name: 'at' | 'w' | 'd' | 'height') => (wanted: number, place: string) =>
      attemptOwn(
        () =>
          triedValue(name === 'height' ? height : sunspace[name], wanted, value => {
            if (!sunspaceFits({ ...sunspace, [name]: value })) {
              const [least, most] = sunspaceLimits[name as 'w']
              throw new Refused(
                L(`De ${metres(least)} à ${metres(most)} m.`, `From ${metres(least)} to ${metres(most)} m.`)
              )
            }
            return set({ [name]: value }, name !== 'height')
          }),
        place
      )
  return [
    head(L('Véranda', 'Sunspace'), L('vitrée, non chauffée', 'glazed, unheated')),
    choice(
      'sunspace-wall',
      L('Contre', 'Against'),
      plan.walls.flatMap(({ id, joined }, i) =>
        joined || Math.abs(along(plan, i)[0]) + Math.abs(along(plan, i)[1]) === 0
          ? []
          : [[id, wallName(plan, i)] as const]
      ),
      sunspace.wall,
      (wall, place) => attemptOwn(() => standsOn(wall, sunspace.w, sunspace.d, false), place)
    ),
    field('sunspace-w', L('Le long du mur', 'Along the wall'), sunspace.w, 'm', number('w'), { guess }),
    field('sunspace-d', L('Profondeur', 'Depth'), sunspace.d, 'm', number('d'), { guess }),
    field(
      'sunspace-at',
      L('Du coin gauche, vu de dehors', 'From the left corner, seen from outside'),
      sunspace.at,
      'm',
      number('at'),
      { guess }
    ),
    h('p.planNote', L('Ce que le plan ne dit pas :', 'What the plan does not say:')),
    field('sunspace-height', L('Hauteur contre la maison', 'Height against the house'), height, 'm', number('height'), {
      guess: sunspace.height === undefined
    }),
    choice(
      'sunspace-blinds',
      L('Stores extérieurs', 'Outside blinds'),
      [
        ['', L('sans (supposé)', 'none (assumed)')],
        ['no', L('sans', 'none')],
        ['yes', L('avec, sur les côtés et le toit', 'yes, on the sides and the roof')]
      ],
      sunspace.blinds === undefined ? '' : sunspace.blinds ? 'yes' : 'no',
      (value, place) =>
        attemptOwn(
          () =>
            tried((_, next) => {
              if (value) next.sunspace!.blinds = value === 'yes'
              else delete next.sunspace!.blinds
            }, true),
          place
        )
    ),
    h(
      'p.planNote',
      L(
        'Supposés : un double vitrage, et des côtés dont près d’un tiers s’ouvre. ',
        'Assumed: double glazing, and sides of which almost a third opens. '
      ),
      behind
        ? L(
            'Elle prend une part du soleil des fenêtres derrière elle, et la méthode ne compte pas ces fenêtres pour rafraîchir la nuit.',
            'It takes a part of the sun of the windows behind it, and the method does not count these windows for cooling at night.'
          )
        : ''
    ),
    h(
      'div.planActs',
      guess ? button(L('C’est exact', 'This is right'), 'sunspace-sure', () => attemptOwn(() => set({}, true))) : null,
      button(L('Enlever', 'Remove'), 'sunspace-gone', () => remove('sunspace', ''), 'link')
    )
  ]
}
