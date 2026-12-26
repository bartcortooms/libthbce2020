// Beside the plan: the doors and windows of the garage. The method takes a garage as one unheated space, whatever is in its
// walls, so they are for the picture alone, and the page says so.
import type { Child } from './dom.ts'
import { garageDoor } from './doors.ts'
import { h } from './live.ts'
import { L, lower } from './i18n.ts'
import { describedMassing } from './own-massing.ts'
import { garageOpeningFits, openingLimits, sideLength } from './plan-garage.ts'
import { cm, metres, Refused } from './plan-house.ts'
import { button, choice, field, head } from './plan-panel.ts'
import { attemptOwn, goTo, seen, tried, triedValue } from './plan-state.ts'
import type { GarageOpening, Plan } from './plan-house.ts'
import type { Own } from './own.ts'

type Kind = GarageOpening['kind']
const usual: Record<Kind, Pick<GarageOpening, 'w' | 'h' | 'sill'>> = {
    window: { w: 1, h: 0.9, sill: 1.1 },
    door: { w: 0.9, h: 2, sill: 0 },
    gate: { w: 2.4, h: 2, sill: 0 }
  },
  nameOf = (kind: Kind) =>
    ({
      window: L('Fenêtre', 'Window'),
      door: L('Porte', 'Door'),
      gate: L('Porte de garage', 'Garage door')
    })[kind],
  sideNames = () => [
    L('À gauche', 'On the left'),
    L('Au bout', 'At the far end'),
    L('À droite', 'On the right'),
    L('Côté maison', 'On the side of the house')
  ]

/** Those of the visitor, or else the door that the page placed. */
export const openingsIn = (plan: Plan): GarageOpening[] =>
  plan.garage?.openings ??
  garageDoor(describedMassing(seen().described)).map(({ edge, start, width, height }) => ({
    ...{ kind: 'gate', side: edge, at: cm(start), w: cm(width), h: cm(height), sill: 0 }
  }))
const put = (list: GarageOpening[]): Own =>
  tried((_, next) => {
    next.garage!.openings = list
  })
/** The first free place for a new one: at the far end, then on the sides, from the middle of the wall. */
function add(kind: Kind) {
  const { plan } = seen(),
    list = openingsIn(plan),
    done = attemptOwn(() => {
      let why: Refused | undefined
      for (const side of [1, 0, 2, 3]) {
        const spare = sideLength(plan.garage!, side) - usual[kind].w,
          places = Array.from({ length: Math.max(0, Math.floor(spare * 5 + 1e-6)) + 1 }, (_, i) => i / 5)
        for (const at of places.toSorted((a, b) => Math.abs(a - spare / 2) - Math.abs(b - spare / 2)))
          try {
            return put([...list, { kind, side, at: cm(at), ...usual[kind] }])
          } catch (error) {
            if (!(error instanceof Refused)) throw error
            why ??= error
          }
      }
      throw why!
    })
  if (done) goTo({ chosen: { kind: 'garage', opening: list.length } })
}
/** The list, in the panel of the garage. */
export function garageOpenings(plan: Plan): Child {
  const guess = !plan.garage!.openings
  return [
    h(
      'p.planNote',
      L('Ses portes et ses fenêtres ne changent que le dessin.', 'Its doors and windows change the picture only.')
    ),
    ...openingsIn(plan).map((item, opening) =>
      h(
        'div.planLine',
        h('span', h('b', nameOf(item.kind)), ', ' + lower(sideNames()[item.side])),
        button(
          `${metres(item.w)} × ${metres(item.h)} m`,
          'garage-opening-' + opening,
          () => goTo({ chosen: { kind: 'garage', opening } }),
          guess ? 'setting.guess' : 'setting'
        )
      )
    ),
    h(
      'div.planActs',
      (['window', 'door', 'gate'] as const).map(kind =>
        button('+ ' + nameOf(kind), 'garage-add-' + kind, () => add(kind), 'link')
      )
    )
  ]
}
/** One of them. */
export function garageOpeningPanel(plan: Plan, n: number): Child {
  const list = openingsIn(plan),
    own = list[n],
    guess = !plan.garage!.openings,
    change = (patch: Partial<GarageOpening>) => put(list.map((item, i) => (i === n ? { ...item, ...patch } : item))),
    number = (name: 'at' | 'w' | 'h' | 'sill') => (wanted: number, place: string) =>
      attemptOwn(
        () =>
          triedValue(own[name], wanted, value => {
            if (!garageOpeningFits({ ...own, [name]: value })) {
              const [least, most] = name === 'at' ? [0, sideLength(plan.garage!, own.side)] : openingLimits[name]
              throw new Refused(
                L(`De ${metres(least)} à ${metres(most)} m.`, `From ${metres(least)} to ${metres(most)} m.`)
              )
            }
            return change({ [name]: value })
          }),
        place
      )
  return [
    head(nameOf(own.kind), L('du garage, pour le dessin seulement', 'of the garage, for the picture only')),
    choice(
      'garage-opening-side',
      L('Mur', 'Wall'),
      sideNames().map((name, side) => [String(side), name] as const),
      String(own.side),
      (side, place) =>
        attemptOwn(() => {
          const spare = Math.max(0, sideLength(plan.garage!, Number(side)) - own.w)
          return change({ side: Number(side), at: cm(Math.min(own.at, spare)) })
        }, place)
    ),
    field('garage-opening-w', L('Largeur', 'Width'), own.w, 'm', number('w'), { guess }),
    field('garage-opening-h', L('Hauteur', 'Height'), own.h, 'm', number('h'), { guess }),
    own.kind === 'window'
      ? field('garage-opening-sill', L('Du sol au bas', 'From the floor to its foot'), own.sill, 'm', number('sill'), {
          guess
        })
      : null,
    field(
      'garage-opening-at',
      L('Du coin gauche, vu de dehors', 'From the left corner, seen from outside'),
      own.at,
      'm',
      number('at'),
      { guess }
    ),
    h(
      'div.planActs',
      button(L('Le garage', 'The garage'), 'garage-back', () => goTo({ chosen: { kind: 'garage' } })),
      button(
        L('Enlever', 'Remove'),
        'garage-opening-gone',
        () => {
          if (attemptOwn(() => put(list.filter((_, i) => i !== n)))) goTo({ chosen: { kind: 'garage' } })
        },
        'link'
      )
    )
  ]
}
