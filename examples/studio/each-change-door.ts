// The way to the table with the effect of each change. Its code is a part of the page that comes when it is first asked for
// (pieces.ts), so that the page opens as fast without it.
import { fill } from './dom.ts'
import { isDeclaration } from './house-kind.ts'
import { L } from './i18n.ts'
import { h, show } from './live.ts'
import { phone } from './screen.ts'
import { canVary, draw, state } from './store.ts'
import type { Probe } from './results.ts'

/** A house whose settings can be changed one by one. A study, a declaration and a shell without equipment have no such list. */
export const hasChanges = () => canVary() && !isDeclaration(state.inputs) && state.inputs.example !== 'shell'
/** The table is on screen. */
export const showsChanges = () =>
  state.view === 'changes' &&
  !state.comparing &&
  !state.describing &&
  state.broken === undefined &&
  Boolean(state.run) &&
  hasChanges()

let view: typeof import('./each-change-view.ts') | undefined,
  coming = false,
  failed = ''
function load() {
  if (coming || failed) return
  coming = true
  import('./each-change-view.ts')
    .then(
      made => (view = made),
      (error: Error) => (failed = error.message)
    )
    .finally(() => {
      coming = false
      draw()
    })
}
/** One element that stays, made when it is first asked for: the tests read this file without a page. */
let box: HTMLElement | undefined
export function renderChanges(root: HTMLElement, top: HTMLElement) {
  box ??= Object.assign(document.createElement('section'), { className: 'eachChange' })
  if (view) view.renderTable(box)
  else {
    load()
    show(
      box,
      h('p', { role: 'status' }, failed || L('Le tableau arrive…', 'The table is on its way…')),
      failed
        ? h(
            'button.second',
            {
              type: 'button',
              onclick: () => {
                failed = ''
                draw()
              }
            },
            L('Réessayer', 'Try again')
          )
        : null
    )
  }
  fill(root, top, box)
}
/** What the table on screen still has to know. */
export const changesProbes = (): Probe[] => (view && showsChanges() ? view.tableProbes() : [])
/** The bar of a phone while changes are ticked. */
export const changesFoot = () => (view && phone() && showsChanges() ? view.footOfTable() : null)
