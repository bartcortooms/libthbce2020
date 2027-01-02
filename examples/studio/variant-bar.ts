// Over the picture: the house and its variants, each with the figure on screen. The picture is that of the one chosen. Those
// for which there is no room stand behind one word at the end.
import { isOffices } from './house-kind.ts'
import { el, h } from './dom.ts'
import type { Attrs, Child } from './dom.ts'
import { L } from './i18n.ts'
import { ahead, go, stale, state, waits } from './store.ts'
import { columnsNow } from './comparison.ts'
import type { Column } from './comparison.ts'
import { between, bothEnds, endsFor } from './ends.ts'
import { digits, figuresOf, names } from './figures.ts'
import { followed } from './hand.ts'
import { quickly } from './effects.ts'
import type { Probe } from './results.ts'
import { phone } from './screen.ts'
import { canVary, isFull, newVariant, showVariant, variantsNow } from './variant-acts.ts'

/** To a column of the table, from wherever its name stands. */
export const toColumn = ({ place }: Pick<Column, 'place'>) => showVariant(place === 'house' ? undefined : place)
/** The figure of one of them. It is a number that the page remembers: no year is kept or asked for because of it. */
function valueOf({ inputs, files, why, here }: Column) {
  if (why) return '–'
  const { fig, run } = state
  // The tab has an estimate, or the figure of the slider. Another number beside it would look like a mistake.
  if (here && (waits(fig) || (followed() && !ahead(fig)))) return '…'
  const own = here && !stale() && run ? figuresOf(run.report) : undefined
  return between(endsFor(inputs, files, fig, own), fig, digits[fig]) || '…'
}
const reach = (column: Column) => () => {
  toColumn(column)
  if (state.comparing) go({ comparing: false })
}
const spoken = ({ name }: Column, value: string) => `${name}, ${names()[state.fig].short} ${value}`
function choice(spec: string, column: Column, more: Attrs = {}) {
  const value = valueOf(column)
  return h(
    spec,
    {
      type: 'button',
      'data-place': String(column.place),
      'aria-pressed': String(column.here && !state.comparing),
      'aria-label': spoken(column, value),
      title: column.why ? column.name + L(' : ', ': ') + column.why : column.name,
      class: [column.here ? 'here' : '', column.why ? 'gone' : ''].filter(Boolean).join(' '),
      onclick: reach(column),
      ...more
    },
    h('span', column.name),
    h('b', value)
  )
}
/** Until there is a variant nothing is added to the page. */
export const hasTabs = () => canVary() && !state.describing && variantsNow().length > 0
export function houseTabs(): HTMLElement | null {
  const offices = isOffices(state.inputs)
  if (!hasTabs()) return null
  const columns = columnsNow(),
    inside: Child[] = [
      ...columns.map(column => choice('button.variant', column, { 'data-key': 'variant-' + column.place })),
      h(
        'details.pop.menuBox.otherVariants',
        { hidden: true },
        h('summary', { 'data-key': 'other-variants' }, h('span')),
        h(
          'div.menu',
          columns.map(column => choice('button.item', column))
        )
      ),
      isFull()
        ? null
        : h(
            'button.another',
            {
              type: 'button',
              'data-key': 'new-variant',
              'aria-label': L('Une autre variante', 'Another variant'),
              title: offices
                ? L('Une autre variante, à partir des bureaux', 'Another variant, starting from the offices')
                : L('Une autre variante, à partir de la maison', 'Another variant, starting from the house'),
              onclick: () => {
                newVariant()
                go({ comparing: false, ...(phone() ? { sheet: 'house' as const } : {}) })
              }
            },
            '+'
          )
    ]
  return h(
    'div.variants',
    {
      role: 'group',
      'aria-label': offices
        ? L('Les bureaux et leurs variantes', 'The offices and their variants')
        : L('La maison et ses variantes', 'The house and its variants')
    },
    inside
  )
}
/** The figure on screen of those that are not looked at: a number that is asked for once, after what the picture needs. */
export function tabProbes(): Probe[] {
  if (!hasTabs()) return []
  const probes = columnsNow()
    .filter(({ why, here }) => !why && !here)
    .flatMap(({ inputs, files }) => bothEnds(inputs).map(house => ({ inputs: house, files, fig: state.fig })))
  return [...quickly(probes), ...probes]
}
/** Figures come one by one, and the picture is not drawn again for them. */
export function fillTabs() {
  const row = el('image').querySelector<HTMLElement>('.variants')
  if (!row) return
  for (const column of columnsNow())
    for (const node of row.querySelectorAll(`[data-place="${column.place}"]`)) {
      const value = valueOf(column)
      node.querySelector('b')!.textContent = value
      node.setAttribute('aria-label', spoken(column, value))
    }
  fitTabs()
}
let at = 0
/** Puts away the tabs that have no room, the last ones first, and never the one on screen. A phone moves the row instead. */
export function fitTabs() {
  const row = el('image').querySelector<HTMLElement>('.variants')
  if (!row) return
  if (phone()) {
    row.scrollLeft = at
    row.onscroll = () => (at = row.scrollLeft)
    const here = row.querySelector<HTMLElement>('.variant.here')
    if (here && (here.offsetLeft < at || here.offsetLeft + here.offsetWidth > at + row.clientWidth))
      row.scrollLeft = here.offsetLeft - 12
    return
  }
  const tabs = [...row.querySelectorAll<HTMLElement>('.variant')],
    rest = row.querySelector<HTMLDetailsElement>('.otherVariants')!,
    items = [...rest.querySelectorAll<HTMLElement>('.item')],
    away = new Set<number>()
  const over = () => row.scrollWidth > row.clientWidth + 1
  row.classList.remove('tight')
  row.parentElement!.classList.remove('apart')
  const show = () => {
    tabs.forEach((tab, i) => (tab.hidden = away.has(i)))
    items.forEach((item, i) => (item.hidden = !away.has(i)))
    rest.hidden = !away.size
    rest.querySelector('summary span')!.textContent =
      away.size > 1 ? L(`${away.size} autres`, `${away.size} others`) : L('1 autre', '1 other')
  }
  const putAway = () => {
    away.clear()
    show()
    for (let i = tabs.length - 1; i > 0 && over(); i--) {
      if (tabs[i].classList.contains('here')) continue
      away.add(i)
      show()
    }
  }
  putAway()
  // The one on screen stays, with less of its name. Where that is not enough, the switch of the picture goes under the row.
  row.classList.toggle('tight', over())
  if (over()) {
    row.classList.remove('tight')
    row.parentElement!.classList.add('apart')
    putAway()
  }
  if (row.classList.contains('tight')) return
  // Behind a long name there can be a short one that still has room.
  for (const i of [...away].toSorted((a, b) => a - b)) {
    away.delete(i)
    show()
    if (!over()) continue
    away.add(i)
    show()
  }
}
