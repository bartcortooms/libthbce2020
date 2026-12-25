// Beside the plan: the garage. What a drawing does not tell of it is assumed, in grey, and is changed here.
import type { Child } from './dom.ts'
import { h } from './live.ts'
import { L } from './i18n.ts'
import { garageOf } from './own.ts'
import { coveredBy, garageFits, garageLimits, heightOf, settleGarage, usualGarage } from './plan-garage.ts'
import { along, indexOf, inner, lengthOf, metres, Refused } from './plan-house.ts'
import { button, choice, field, head } from './plan-panel.ts'
import { remove } from './plan-pull.ts'
import { attemptOwn, goTo, seen, tried, triedValue } from './plan-state.ts'
import { wallName } from './plan-words.ts'
import type { Garage, Plan } from './plan-house.ts'
import type { Own } from './own.ts'

const set = (patch: Partial<Garage>, placed = false): Own =>
  tried((_, plan) => {
    Object.assign(plan.garage!, patch)
    if (placed) delete plan.garage!.assumed
  })
/** Where the garage can stand on a wall without a window or a door of the visitor behind it. */
function standsOn(wall: string, w: number, d: number, assumed: boolean): Own {
  const { plan } = seen(),
    i = indexOf(plan, wall),
    spare = Math.max(0, lengthOf(plan, i) - w),
    // From the back of the house, where a garage most often stands, to the other end.
    from = along(plan, i)[1] > 0 ? [1, 0.5, 0, 0.25, 0.75] : [0, 0.5, 1, 0.25, 0.75]
  let why: Refused | undefined
  for (const share of from)
    try {
      return tried((_, next) => {
        const { garage } = next
        next.garage = {
          ...garage,
          wall,
          at: Math.round(spare * share * 10) / 10,
          w,
          d,
          ...(assumed ? { assumed } : {})
        }
        if (!assumed) delete next.garage.assumed
        settleGarage(next)
      })
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      why ??= error
    }
  throw why!
}
/** A garage against a wall, or against the end of the house that has a place for it. */
export function addGarage(wall?: string) {
  const { plan } = seen(),
    { w, d } = usualGarage,
    list = plan.walls
      .map(({ id }, i) => ({ id, i }))
      .filter(({ i }) => !plan.walls[i].joined && !inner(plan, i))
      // The ends of the house first, then the back.
      .sort((a, b) => Math.abs(along(plan, b.i)[1]) - Math.abs(along(plan, a.i)[1])),
    tries = wall ? [wall] : list.map(({ id }) => id),
    done = attemptOwn(() => {
      let why: Refused | undefined
      for (const id of tries)
        try {
          return standsOn(id, w, d, true)
        } catch (error) {
          if (!(error instanceof Refused)) throw error
          why ??= error
        }
      throw why!
    })
  if (done) goTo({ chosen: { kind: 'garage' }, upstairs: false })
}
export function garagePanel(plan: Plan): Child {
  const { answers } = seen().described,
    garage = plan.garage!,
    guess = Boolean(garage.assumed),
    facts = garageOf(answers, plan),
    number = (name: 'at' | 'w' | 'd' | 'height') => (wanted: number, place: string) =>
      attemptOwn(
        () =>
          triedValue(name === 'height' ? heightOf(garage) : garage[name], wanted, value => {
            const next = { ...garage, [name]: value }
            if (!garageFits(next)) {
              const [least, most] = garageLimits[name as 'w']
              throw new Refused(
                L(`De ${metres(least)} à ${metres(most)} m.`, `From ${metres(least)} to ${metres(most)} m.`)
              )
            }
            return set({ [name]: value }, name !== 'height')
          }),
        place
      ),
    covered = coveredBy(plan, indexOf(plan, garage.wall)),
    pick = (patch: (value: string) => Partial<Garage>, name: 'roof' | 'insulated') => (value: string, place: string) =>
      attemptOwn(
        () =>
          tried((_, next) => {
            if (value) Object.assign(next.garage!, patch(value))
            else delete next.garage![name]
          }),
        place
      ),
    flat = facts.roof === 'flat'
  return [
    head(L('Garage', 'Garage'), L('non chauffé, contre la maison', 'unheated, against the house')),
    choice(
      'garage-wall',
      L('Contre', 'Against'),
      plan.walls.flatMap(({ id, joined }, i) => (joined ? [] : [[id, wallName(plan, i)] as const])),
      garage.wall,
      (wall, place) => attemptOwn(() => standsOn(wall, garage.w, garage.d, false), place)
    ),
    field('garage-w', L('Le long du mur', 'Along the wall'), garage.w, 'm', number('w'), { guess }),
    field('garage-d', L('Profondeur', 'Depth'), garage.d, 'm', number('d'), { guess }),
    field(
      'garage-at',
      L('Du coin gauche, vu de dehors', 'From the left corner, seen from outside'),
      garage.at,
      'm',
      number('at'),
      { guess }
    ),
    h('p.planNote', L('Ce que le plan ne dit pas :', 'What the plan does not say:')),
    field('garage-height', L('Hauteur des murs', 'Height of its walls'), facts.height, 'm', number('height'), {
      guess: garage.height === undefined
    }),
    choice(
      'garage-roof',
      L('Toit', 'Roof'),
      [
        ['', (flat ? L('plat', 'flat') : L('en pente', 'sloped')) + L(' (supposé)', ' (assumed)')],
        ['flat', L('plat', 'flat')],
        ['sloped', L('en pente', 'sloped')]
      ],
      garage.roof ?? '',
      pick(value => ({ roof: value as 'flat' }), 'roof')
    ),
    choice(
      'garage-insulated',
      L('Ses murs et son toit', 'Its walls and roof'),
      [
        ['', L('non isolés (supposé)', 'uninsulated (assumed)')],
        ['no', L('non isolés', 'uninsulated')],
        ['yes', L('isolés', 'insulated')]
      ],
      garage.insulated === undefined ? '' : garage.insulated ? 'yes' : 'no',
      pick(value => ({ insulated: value === 'yes' }), 'insulated')
    ),
    covered
      ? h(
          'p.planNote',
          L(
            `Il couvre ${metres(covered[1] - covered[0])} m de ce mur, qui y perd moins de chaleur mais ne reçoit plus de soleil.`,
            `It covers ${metres(covered[1] - covered[0])} m of this wall, which loses less heat there but gets no more sun.`
          )
        )
      : null,
    h(
      'div.planActs',
      guess ? button(L('C’est exact', 'This is right'), 'garage-sure', () => attemptOwn(() => set({}, true))) : null,
      button(L('Enlever', 'Remove'), 'garage-gone', () => remove('garage', ''), 'link')
    )
  ]
}
