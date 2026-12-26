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
import { phone } from './screen.ts'
import type { Change } from './changes.ts'

const button = (words: string, act: () => void, key: string, title?: string) =>
  h('button.link', { type: 'button', 'data-key': key, onclick: act, title }, words)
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
    h('div.changeActs', button(L('Revenir au départ', 'Back to the start'), restart, 'restart'))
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
      yearBefore() !== state.run && !state.busy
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
