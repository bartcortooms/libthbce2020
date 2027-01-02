// The large part of the page shows a figure as its picture, or as the calculation behind it. Both are of the same house and
// the same moment, so the way between them changes nothing else. A third view lists what each change would do to the three
// figures. A house with variants can also be compared with them.
import { el, h } from './dom.ts'
import { hasChanges } from './each-change-door.ts'
import { L } from './i18n.ts'
import { phone } from './screen.ts'
import { go, state } from './store.ts'
import { hasWeek } from './week.ts'
import { hasTabs } from './variant-bar.ts'
import type { View } from './types.ts'

export function toView(view: View['view']) {
  // A week stands for the year, and not for the days or the hour on screen.
  go({ view, comparing: false, sheet: '', ...(view === 'week' ? { near: 0 as const } : {}) })
  // From under a picture, or from far down a table, to the start of the other.
  queueMicrotask(() => {
    const { top } = el('stage').getBoundingClientRect()
    if (top < 0) scrollTo(0, scrollY + top)
  })
}
/** To the house and its variants side by side. On a phone it stands at the end of their row. */
export const toTable = () =>
  h(
    'button.compare',
    {
      type: 'button',
      'data-key': 'compare',
      'aria-pressed': String(state.comparing),
      onclick: () => go({ comparing: true, sheet: '' })
    },
    L('Comparer', 'Compare')
  )
export const viewSwitch = () =>
  h(
    'div.seg.viewSwitch',
    { role: 'group', 'aria-label': L('Façon de voir ce chiffre', 'How to see this figure') },
    (
      [
        ['image', L('L’image', 'Picture')],
        ['week', L('La semaine', 'The week')],
        ['calc', L('Le calcul', 'Calculation')],
        ['changes', L('Les changements', 'Changes')]
      ] as const
    )
      .filter(([view]) => (view !== 'changes' || hasChanges()) && (view !== 'week' || hasWeek()))
      .map(([view, words]) =>
        h(
          'button',
          {
            type: 'button',
            'data-key': 'view-' + view,
            'aria-pressed': String(state.view === view && !state.comparing),
            onclick: () => toView(view)
          },
          words
        )
      ),
    hasTabs() && !phone() ? toTable() : null
  )
