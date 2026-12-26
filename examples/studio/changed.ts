// What the visitor changed, the house before and after it, and the way to start again from here. It stands with the
// settings, or over the picture where nothing stands beside it, so that the line of the headline holds the verdict.
import { h } from './live.ts'
import { L } from './i18n.ts'
import { beforeAfter } from './before-after.ts'
import {
  allChanges,
  change,
  changes,
  fromHere,
  giveBack,
  restart,
  state,
  takeBack,
  undoAll,
  yearBefore
} from './store.ts'
import { phone, toHeadline } from './screen.ts'
import { canVary, isLoose, isOfExample, keepVariant, makeItMine, makeItTheHouse } from './variant-acts.ts'
import type { Change } from './changes.ts'

const button = (words: string, act: () => void, key: string, title?: string) =>
  h('button.link', { type: 'button', 'data-key': key, onclick: act, title }, words)
/** What becomes of the changes: a variant beside the house, or the house itself. */
function outcomes() {
  if (!canVary() || (!isLoose() && state.variant === undefined)) return []
  return [
    isLoose()
      ? h(
          'button.second',
          { type: 'button', 'data-key': 'keep-variant', onclick: keepVariant },
          L('Garder en variante', 'Keep as a variant')
        )
      : null,
    isOfExample()
      ? button(
          L('En faire ma maison', 'Make it my house'),
          () => {
            makeItMine()
            toHeadline()
          },
          'make-mine',
          L('Une copie à vous. L’exemple reste ce qu’il est.', 'A copy of your own. The example stays what it is.')
        )
      : button(
          L('Mettre à jour la maison', 'Update the house'),
          () => makeItTheHouse(L('La maison a changé.', 'The house has changed.')),
          'update-house',
          L('La maison devient comme à l’écran.', 'The house becomes as it is on screen.')
        )
  ]
}
const item = (made: Change, undo: (made: Change) => void) => {
  const { key, label, text, detail } = made
  return h(
    'li',
    { key, title: [label, text, detail].filter(Boolean).join(' · ') },
    h('span', h('b', label), ' ', text),
    h(
      'button',
      {
        type: 'button',
        'aria-label': L('Annuler : ', 'Undo: ') + label,
        title: L('Annuler ce changement', 'Undo this change'),
        'data-key': 'undo-' + key,
        onclick: () => undo(made)
      },
      '✕'
    )
  )
}
/**
 * Beside the picture of a computer: every change since the starting house, the last one included. A choice counts at
 * once, so nothing asks whether to keep it: a cross takes it back.
 */
export function changeList() {
  const list = state.describing ? [] : allChanges()
  if (!list.length) return null
  return h(
    'section.changes',
    h(
      'ul',
      { 'aria-label': L('Vos changements', 'Your changes') },
      list.map(made => item(made, takeBack))
    ),
    h('div.changeActs', outcomes(), button(L('Revenir au départ', 'Back to the start'), restart, 'restart'))
  )
}
/** On a phone, the changes that were kept. One on trial is told by its own panel. */
export function changeBar() {
  const list = state.describing ? [] : changes()
  if (!list.length || state.trial) return null
  return h(
    'section.changes',
    beforeAfter(),
    h(
      'ul',
      { 'aria-label': L('Vos changements', 'Your changes') },
      list.map(made => item(made, ({ back }) => (state.trial ? giveBack() : change(back))))
    ),
    h(
      'div.changeActs',
      list.length > 1 ? button(L('Tout annuler', 'Undo all'), undoAll, 'undo-all') : null,
      outcomes(),
      !canVary() && yearBefore() !== state.run && !state.busy
        ? button(
            L('Repartir d’ici', 'Start from here'),
            fromHere,
            'from-here',
            L(
              'Les prochains écarts se mesureront depuis cette maison.',
              'The next differences will be measured from this house.'
            )
          )
        : null
    )
  )
}
/** The same over the picture of a phone. */
export function changeOver() {
  if (state.describing || !phone()) return null
  const inside = changeBar() ?? (state.trial && beforeAfter())
  return inside && h('div.changeOver', inside)
}
