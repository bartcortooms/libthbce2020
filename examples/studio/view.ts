// The large part of the page shows a figure in two ways: as its picture, or as the calculation behind it. Both are of the
// same house and the same moment, so the way between them changes nothing else.
import { el, h } from './dom.ts'
import { L } from './i18n.ts'
import { go, state } from './store.ts'
import type { View } from './types.ts'

export function toView(view: View['view']) {
  go({ view, sheet: '' })
  // From under a picture, or from far down a table, to the start of the other.
  queueMicrotask(() => {
    const { top } = el('stage').getBoundingClientRect()
    if (top < 0) scrollTo(0, scrollY + top)
  })
}
export const viewSwitch = () =>
  h(
    'div.seg.viewSwitch',
    { role: 'group', 'aria-label': L('Façon de voir ce chiffre', 'How to see this figure') },
    (
      [
        ['image', L('L’image', 'Picture')],
        ['calc', L('Le calcul', 'Calculation')]
      ] as const
    ).map(([view, words]) =>
      h(
        'button',
        {
          type: 'button',
          'data-key': 'view-' + view,
          'aria-pressed': String(state.view === view),
          onclick: () => toView(view)
        },
        words
      )
    )
  )
