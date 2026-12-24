// What the visitor changed, the house before and after it, and the way to start again from here. It stands with the
// settings, or over the picture where nothing stands beside it, so that the line of the headline holds the verdict.
import { h } from './dom.ts'
import { L } from './i18n.ts'
import { beforeAfter } from './before-after.ts'
import { change, changes, fromHere, giveBack, state, undoAll } from './store.ts'
import { phone } from './screen.ts'
import { trialBrief } from './trial.ts'
import type { Change } from './changes.ts'

const button = (words: string, act: () => void, key: string, title?: string) =>
  h('button.link', { type: 'button', 'data-key': key, onclick: act, title }, words)
const item = ({ label, text, detail, back }: Change) =>
  h(
    'li',
    { title: [label, text, detail].filter(Boolean).join(' · ') },
    h('span', h('b', label), ' ', text),
    h(
      'button',
      {
        type: 'button',
        'aria-label': L('Annuler : ', 'Undo: ') + label,
        title: L('Annuler ce changement', 'Undo this change'),
        onclick: () => (state.trial ? giveBack() : change(back))
      },
      '✕'
    )
  )
/** The changes that were kept. One on trial is told by its own panel. */
export function changeBar() {
  const list = state.describing ? [] : changes()
  if (!list.length || state.trial) return null
  return h(
    'section.changes',
    beforeAfter(),
    h('ul', { 'aria-label': L('Vos changements', 'Your changes') }, list.map(item)),
    h(
      'div.changeActs',
      list.length > 1 ? button(L('Tout annuler', 'Undo all'), undoAll, 'undo-all') : null,
      state.before !== state.run && !state.busy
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
/** The same over the picture, on a phone and where no companion is open. There a trial is answered from here as well. */
export function changeOver() {
  if (state.describing || (!phone() && state.beside)) return null
  const inside = changeBar() ?? (phone() ? state.trial && beforeAfter() : trialBrief())
  return inside && h('div.changeOver', inside)
}
