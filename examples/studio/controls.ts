// Controls that look and work the same wherever they stand. What two places need is made here, once.
import { h } from './dom.ts'
import { L } from './i18n.ts'

/** Closes what it stands in, always at its top right: a sheet, a note, a panel, a word that is explained. */
export const cross = (act: () => void, key?: string, label = L('Fermer', 'Close')) =>
  h('button.close', { type: 'button', 'data-key': key, 'aria-label': label, title: label, onclick: act }, '✕')
