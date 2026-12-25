// Controls that look and work the same wherever they stand. What two places need is made here, once.
//
// How something opens can be seen before it does: an arrow down opens over the page, an arrow to the right goes to a
// panel of its own, and + unfolds in place. What stands in a box can be changed there.
import { useState } from 'preact/hooks'
import { h, part } from './live.ts'
import type { Child } from './dom.ts'
import { L } from './i18n.ts'

/** Closes what it stands in, always at its top right: a sheet, a note, a panel, a word that is explained. */
export const cross = (act: () => void, key?: string, label = L('Fermer', 'Close')) =>
  h('button.close', { type: 'button', 'data-key': key, 'aria-label': label, title: label, onclick: act }, '✕')

/** Opens over the page, under its own words. It closes as studio.ts says. */
export const popover = (key: string, cls: string, words: Child, ...inside: Child[]) =>
  h('details.pop', { key, class: cls }, h('summary', { 'data-key': key }, words), ...inside)

interface Fold {
  id: string
  title: Child
  /** Beside its title: what is found in it. */
  hint?: Child
  /** Built when it is seen. */
  inside: () => Child
  /** Open until the visitor closes it. */
  open?: boolean
  /** Built when it is opened, for what is long. The search of the browser does not find it before. */
  late?: boolean
  /** Told of every turn, whoever gives this keeps `open` as well. */
  turned?: (open: boolean) => void
}
/** What the visitor opened or closed. It comes back that way. */
const folds = new Map<string, boolean>()
const Fold = ({ id, title, hint, inside, open: first = false, late, turned }: Fold) => {
  const [, again] = useState({}),
    open = turned ? first : (folds.get(id) ?? first)
  return h(
    'details.fold',
    {
      open,
      ontoggle: (event: Event): void => {
        const { open: now } = event.currentTarget as HTMLDetailsElement
        if (now === open) return
        if (turned) return turned(now)
        folds.set(id, now)
        again({})
      }
    },
    h('summary', { 'data-key': id }, h('b', title), hint ? h('span', hint) : null),
    // There while it is closed as well: the search of the browser finds it and opens it.
    late && !open ? null : h('div.foldIn', inside())
  )
}
/** Unfolds in place, under its title. */
export const fold = (
  id: string,
  title: Child,
  inside: () => Child,
  more: Pick<Fold, 'hint' | 'open' | 'late' | 'turned'> = {}
) => part(Fold, { key: id, id, title, inside, ...more })

export interface Item {
  key: string
  name: Child
  words?: Child
  act: () => void
}
const itemOf = ({ key, name, words, act }: Item) =>
  h(
    'button.item',
    {
      type: 'button',
      'data-key': key,
      onclick: event => {
        ;(event.currentTarget as Element).closest('details')?.removeAttribute('open')
        act()
      }
    },
    h('b', name),
    words ? h('small', words) : null
  )
/** What can be done with what it stands on. */
export const menu = (key: string, cls: string, face: Child, items: Item[]) =>
  popover(key, 'menuBox ' + cls, face, h('div.menu', ...items.map(itemOf)))
