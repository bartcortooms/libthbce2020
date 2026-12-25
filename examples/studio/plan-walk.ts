// Going round a paper plan: one wall after another, a length and a direction, until the round closes.
import type { Child } from './dom.ts'
import { h } from './live.ts'
import { L } from './i18n.ts'
import { closing, isLevel, metres, walked } from './plan-house.ts'
import { typed } from './plan-lengths.ts'
import { change, desk, goTo } from './plan-state.ts'
import type { Way } from './plan-house.ts'

const arrows = (): Record<Way, [sign: string, name: string]> => ({
  left: ['←', L('vers la gauche', 'to the left')],
  up: ['↑', L('vers le haut', 'up')],
  down: ['↓', L('vers le bas', 'down')],
  right: ['→', L('vers la droite', 'to the right')]
})
const toField = () => setTimeout(() => document.getElementById('plan-leg')?.focus())
export const beginWalk = () => {
  goTo({ walk: { legs: [], draft: '' }, upstairs: false, chosen: undefined })
  toField()
}
function leg(way: Way) {
  const { legs, draft } = desk.walk!,
    length = typed(draft)
  if (length === undefined || length < 0.3 || length > 40)
    goTo({
      walk: {
        ...{ legs, draft },
        fault: L('Tapez d’abord la longueur de ce mur, en mètres.', 'First type the length of this wall, in metres.')
      }
    })
  else goTo({ walk: { legs: [...legs, { way, length: Math.round(length * 100) / 100 }], draft: '' } })
  toField()
}
function finish() {
  const { walk } = desk,
    rest = closing(walk!.legs)
  if (!rest) return
  desk.walk = undefined
  // Another outline: its windows are assumed again until they are placed.
  if (!change(plan => Object.assign(plan, walked([...walk!.legs, ...rest])))) {
    // What was typed stays, with the reason.
    const { refused } = desk
    goTo({ walk: { ...walk!, fault: refused } })
  }
}
export function walkPanel(): Child {
  const { legs, draft, fault } = desk.walk!,
    last = legs.at(-1),
    rest = closing(legs),
    names = arrows(),
    words = rest?.map(({ way, length }) => `${metres(length)} m ${names[way][1]}`) ?? [],
    turns = (way: Way) => !last || isLevel(last.way) !== isLevel(way),
    link = (text: string, key: string, onclick: () => void) =>
      h('button.link', { type: 'button', 'data-key': 'plan-' + key, onclick }, text)
  return [
    h(
      'div.planHead',
      h('h3', L('Le tour du plan papier', 'Round the paper plan')),
      h(
        'p',
        legs.length
          ? L(
              'Tapez le mur suivant, puis sa direction sur la feuille.',
              'Type the next wall, then its direction on the sheet.'
            )
          : L(
              'Partez d’un coin et suivez le mur, cotes de dehors, sans le garage. Le devant de la maison est en bas.',
              'Start at a corner and follow the wall, lengths from outside, without the garage. The front of the house is at the bottom.'
            )
      )
    ),
    h(
      'div.planLeg',
      h(
        'span.planIn',
        h('input', {
          id: 'plan-leg',
          type: 'text',
          inputmode: 'decimal',
          autocomplete: 'off',
          'aria-label': L('Longueur du mur, en mètres', 'Length of the wall, in metres'),
          placeholder: L('ex. 8,40', 'e.g. 8.40'),
          value: draft,
          oninput: event => {
            desk.walk!.draft = event.target.value
          },
          onkeydown: (event: KeyboardEvent) => {
            const way = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const)[
              event.key as 'ArrowUp'
            ]
            if (way && desk.walk!.draft) {
              event.preventDefault()
              if (turns(way)) leg(way)
            }
            if (event.key === 'Enter' && rest && !desk.walk!.draft) finish()
          }
        }),
        'm'
      ),
      (Object.keys(names) as Way[]).map(way =>
        h(
          'button.planArrow',
          {
            type: 'button',
            'data-key': 'plan-way-' + way,
            'aria-label': names[way][1],
            // A wall turns at each corner.
            disabled: !turns(way),
            onclick: () => leg(way)
          },
          names[way][0]
        )
      )
    ),
    fault ? h('p.bad', { role: 'alert' }, fault) : null,
    legs.length
      ? h(
          'ol.planLegs',
          legs.map(({ way, length }) => h('li', names[way][0] + ' ' + metres(length)))
        )
      : null,
    rest
      ? h(
          'div.planClose',
          h(
            'p',
            words.length
              ? [
                  L('Pour revenir au départ, il reste ', 'To come back to the start, there is '),
                  h('b', words.join(L(', puis ', ', then '))),
                  L('. Est-ce ce que dit votre plan ?', ' left. Is this what your plan says?')
                ]
              : L('Le tour est fermé.', 'The round is closed.')
          ),
          h(
            'button.primary',
            { type: 'button', 'data-key': 'plan-finish', onclick: finish },
            L('Fermer le tour', 'Close the round')
          )
        )
      : legs.length > 2
        ? h(
            'p.planNote',
            L(
              'D’ici, deux murs ne suffisent pas pour revenir au départ : continuez.',
              'From here two walls are not enough to come back to the start: go on.'
            )
          )
        : null,
    h(
      'div.planActs',
      legs.length
        ? link(L('Effacer le dernier mur', 'Take back the last wall'), 'leg-back', () => {
            goTo({ walk: { legs: legs.slice(0, -1), draft: metres(legs.at(-1)!.length) } })
            toField()
          })
        : null,
      link(L('Abandonner', 'Give up'), 'walk-stop', () => goTo({ walk: undefined }))
    )
  ]
}
