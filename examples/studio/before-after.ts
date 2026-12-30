// The house before a change and the house after it: which of the two the picture shows, and the way to the other.
import { holdsNoHomes } from './offices.ts'
import { wholeOf } from './home-words.ts'
import { h } from './live.ts'
import { L } from './i18n.ts'
import { go, stale, state, yearBefore } from './store.ts'
import { between, endsFor } from './ends.ts'
import { figuresOf, names } from './figures.ts'
import type { Run, View } from './types.ts'

const valueOf = ({ inputs, files, report }: Run) =>
  between(endsFor(inputs, files, state.fig, figuresOf(report)), state.fig)

/** The two houses, each with the figure on screen: which one the picture shows, and the way to the other. */
export function beforeAfter() {
  const { run, side } = state,
    before = yearBefore()
  if (!before || !run || before === run) return null
  const { short } = names()[state.fig],
    sides: [View['side'], string, Run][] = [
      ['before', L('Avant', 'Before'), before],
      ['after', L('Après', 'After'), run]
    ]
  return h(
    'div.seg.beforeAfter',
    {
      role: 'group',
      'aria-label': holdsNoHomes(state.inputs)
        ? L('Bâtiment montré', 'Building shown')
        : L('Maison montrée', 'House shown')
    },
    sides.map(([id, words, house]) => {
      // While the next year is on its way its figure is not that of the picture.
      // The figure itself says both, over the picture: here they are said to who listens.
      const value = stale() ? '' : valueOf(house)
      return h(
        'button',
        {
          type: 'button',
          'data-key': 'side-' + id,
          'aria-pressed': String((side === 'before') === (id === 'before')),
          'aria-label': value ? `${words}, ${short} ${value}` : words,
          onclick: () => go({ side: id })
        },
        words
      )
    })
  )
}
/** Said over the picture while it shows the house before the change. */
export const beforeNote = () =>
  state.side === 'before' && yearBefore()
    ? h(
        'p.ours.movedNote',
        L(
          `C’est ${wholeOf(yearBefore()!.house).the} d’avant votre changement.`,
          `This is ${wholeOf(yearBefore()!.house).the} before your change.`
        )
      )
    : null
