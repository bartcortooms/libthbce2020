// The house before a change and the house after it: which of the two the picture shows, and the way to the other.
import { h } from './live.ts'
import { L } from './i18n.ts'
import { go, stale, state } from './store.ts'
import { between, endsFor } from './ends.ts'
import { figuresOf, names } from './figures.ts'
import { phone } from './screen.ts'
import type { Run, View } from './types.ts'

const valueOf = ({ inputs, files, report }: Run) =>
  between(endsFor(inputs, files, state.fig, figuresOf(report)), state.fig)

/** The two houses, each with the figure on screen: which one the picture shows, and the way to the other. */
export function beforeAfter() {
  const { before, run, side } = state
  if (!before || !run || before === run) return null
  const { short } = names()[state.fig],
    sides: [View['side'], string, Run][] = [
      ['before', L('Avant', 'Before'), before],
      ['after', L('Après', 'After'), run]
    ]
  return h(
    'div.seg.beforeAfter',
    { role: 'group', 'aria-label': L('Maison montrée', 'House shown') },
    sides.map(([id, words, house]) => {
      // While the next year is on its way its figure is not that of the picture.
      // On a phone the figure itself says both, over the picture.
      const value = stale() || phone() ? '' : valueOf(house)
      return h(
        'button',
        {
          type: 'button',
          'data-key': 'side-' + id,
          'aria-pressed': String((side === 'before') === (id === 'before')),
          'aria-label': value ? `${words}, ${short} ${value}` : words,
          onclick: () => go({ side: id })
        },
        words,
        value ? h('b', value) : null
      )
    })
  )
}
/** Said over the picture while it shows the house before the change. */
export const beforeNote = () =>
  state.side === 'before' && state.before
    ? h('p.ours.movedNote', L('C’est la maison d’avant votre changement.', 'This is the house before your change.'))
    : null
