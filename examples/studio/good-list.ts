// The choices of the good house beside the picture. One press takes a feature away or puts it back, and the
// three figures show what that does. Nothing is promised here: the calculation says it.
import { L } from './i18n.ts'
import { h } from './live.ts'
import { features, goodInputs } from './good-house.ts'
import { defaults } from './model.ts'
import { adopt, change, onScreen, state } from './store.ts'
import { openMine } from './own-form.ts'

export const isGood = () => onScreen().origin === 'good'
/** The good house on the place of the example. That of the visitor stays where it is. */
export const openGood = () => adopt({ origin: 'good', name: '', content: 'good', inputs: goodInputs(), files: {} })
export const openTypical = () => adopt({ origin: 'own', name: '', content: '', inputs: { ...defaults }, files: {} })
/** A copy of it as it is now becomes the house of the visitor. What stood there can be taken back. */
export function startFrom() {
  adopt({ origin: 'described', name: '', content: 'described', inputs: { ...state.inputs }, files: {} })
  openMine()
}
export const goodList = () =>
  h(
    'div.good',
    h('h3', L('Ses choix', 'Its choices')),
    h(
      'p',
      L(
        'Retirez-en un : les trois chiffres montrent ce qu’il apporte, et ce qu’il coûte.',
        'Take one away: the three figures show what it brings, and what it costs.'
      )
    ),
    h(
      'ul',
      features().map(({ key, name, without, has, add, remove }) => {
        const on = has(state.inputs)
        return h(
          'li',
          h(
            'button',
            {
              type: 'button',
              role: 'switch',
              'data-key': 'good-' + key,
              'aria-checked': String(on),
              onclick: () => change((on ? remove : add)(state.inputs))
            },
            h('i'),
            h('span', name, on ? null : h('small', without))
          )
        )
      })
    ),
    h(
      'button.second',
      { type: 'button', 'data-key': 'start-from', onclick: startFrom },
      L('Partir de cette maison pour la vôtre', 'Start your own from this house')
    )
  )
