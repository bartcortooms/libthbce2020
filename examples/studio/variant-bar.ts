// Under the house on screen: the house as it is, its variants, and the way to see them side by side.
import { h } from './live.ts'
import { L } from './i18n.ts'
import { go, state } from './store.ts'
import { columnsNow } from './comparison.ts'
import type { Column } from './comparison.ts'
import { canVary, isFull, isLoose, isOfExample, newVariant, showVariant, variantsNow } from './variant-acts.ts'

/** To a column of the table, from wherever its name stands. */
export function toColumn({ place }: Pick<Column, 'place'>) {
  // What is being changed is on screen already.
  if (place !== 'loose') showVariant(place === 'house' ? undefined : place)
}
const chip = (column: Column) =>
  h(
    'button',
    {
      type: 'button',
      'data-key': 'variant-' + column.place,
      'aria-pressed': String(column.here && !state.comparing),
      class: column.here ? 'here' : '',
      disabled: Boolean(column.why),
      title: column.why ?? column.name,
      onclick: () => {
        toColumn(column)
        if (state.comparing) go({ comparing: false })
      }
    },
    column.name
  )
/** Where there is something to choose between. The example cannot be changed for good, so what was changed stands beside it at once. */
export const hasBar = () => canVary() && (variantsNow().length > 0 || (isOfExample() && isLoose()))
export function variantBar() {
  if (!hasBar() || state.describing) return null
  return h(
    'div.variants',
    { role: 'group', 'aria-label': L('La maison et ses variantes', 'The house and its variants') },
    columnsNow().map(chip),
    h(
      'button.compare',
      {
        type: 'button',
        'data-key': 'compare',
        'aria-pressed': String(state.comparing),
        onclick: () => go({ comparing: !state.comparing, sheet: '' })
      },
      L('Comparer', 'Compare')
    ),
    isFull()
      ? null
      : h(
          'button.another',
          {
            type: 'button',
            'data-key': 'new-variant',
            'aria-label': L('Une autre variante', 'Another variant'),
            title: L('Une autre variante, à partir de la maison', 'Another variant, starting from the house'),
            onclick: newVariant
          },
          '+'
        )
  )
}
