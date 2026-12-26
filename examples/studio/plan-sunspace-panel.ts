// Beside the plan: the sunspace. What a drawing does not tell of it is assumed, in grey, and is changed here.
import type { Child } from './dom.ts'
import { h } from './live.ts'
import { L } from './i18n.ts'
import { addBeside, wallChoice } from './plan-beside.ts'
import { metres, Refused } from './plan-house.ts'
import { button, choice, field, head } from './plan-panel.ts'
import { remove } from './plan-pull.ts'
import { attemptOwn, seen, tried, triedValue } from './plan-state.ts'
import { behindSunspace, sunspaceFits, sunspaceHeight, sunspaceLimits, usualSunspace } from './plan-sunspace.ts'
import type { Plan, Sunspace } from './plan-house.ts'
import type { Own } from './own.ts'

const set = (patch: Partial<Sunspace>, placed = false): Own =>
  tried((_, plan) => {
    Object.assign(plan.sunspace!, patch)
    if (placed) delete plan.sunspace!.assumed
  }, true)
/** A sunspace against a wall, or against the one that looks most to the south. */
export const addSunspace = (wall?: string) =>
  addBeside('sunspace', [usualSunspace.w, 5, 3, 6, 2, 7, 8], usualSunspace.d, wall)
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
    wallChoice('sunspace', plan),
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
