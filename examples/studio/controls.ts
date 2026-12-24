// Controls that look and work the same wherever they stand. What two places need is made here, once.
//
// How something opens can be seen before it does: an arrow down opens over the page, an arrow to the right goes to a
// panel of its own, and + unfolds in place. What stands in a box can be changed there.
import { el, h, s } from './dom.ts'
import type { Child } from './dom.ts'
import { L } from './i18n.ts'

/** Closes what it stands in, always at its top right: a sheet, a note, a panel, a word that is explained. */
export const cross = (act: () => void, key?: string, label = L('Fermer', 'Close')) =>
  h('button.close', { type: 'button', 'data-key': key, 'aria-label': label, title: label, onclick: act }, '✕')

/** Opens over the page, under its own words. It stays open while the page is drawn again, and closes as studio.ts says. */
export const popover = (key: string, cls: string, words: Child, ...inside: Child[]) =>
  h(
    'details.pop',
    {
      class: cls,
      open: el('verdict').querySelector<HTMLDetailsElement>(`.pop[data-pop="${key}"]`)?.open,
      'data-pop': key
    },
    h('summary', { 'data-key': key }, words),
    ...inside
  )

const lines = {
  chosen: 'M3 8.5l3.2 3.2L13 4.8',
  write: 'M3 13l.7-3L10.6 3.1l2.3 2.3L6 12.3zM9.2 4.5l2.3 2.3',
  add: 'M2.5 7.6L8 3l5.5 4.6M4 6.8V13h8V6.8M8 7.6v3.6M6.2 9.4h3.6',
  file: 'M4 2.5h5L12 5.5v8H4zM9 2.5v3h3M6 8.5h4M6 11h4',
  back: 'M6 4L3 7l3 3M3.2 7H10a3 3 0 0 1 0 6H7'
}
export interface Item {
  key: string
  name: Child
  words?: Child
  /** What an action does, as a small drawing. A choice has none: the chosen one is ticked. */
  icon?: Exclude<keyof typeof lines, 'chosen'>
  chosen?: boolean
  act: () => void
}
const drawing = (name: keyof typeof lines | undefined) =>
  s('svg.icon', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, name ? s('path', { d: lines[name] }) : null)
const itemOf = ({ key, name, words, icon, chosen, act }: Item) =>
  h(
    'button.item',
    {
      type: 'button',
      'data-key': key,
      class: icon ? 'does' : '',
      'aria-current': chosen ? 'true' : undefined,
      onclick: event => {
        ;(event.currentTarget as Element).closest('details')?.removeAttribute('open')
        act()
      }
    },
    drawing(chosen ? 'chosen' : icon),
    h('span', h('b', name), words ? h('small', words) : null)
  )
/** A box with what is chosen, which opens the other choices and, under a line, what else can be done. */
export const menu = (key: string, cls: string, face: Child, ...groups: Item[][]) =>
  popover(
    key,
    'menuBox ' + cls,
    face,
    h('div.menu', ...groups.filter(({ length }) => length).map(items => h('div', ...items.map(itemOf))))
  )
