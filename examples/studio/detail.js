// The close views of one column: they take the place of the sheet until the reader goes back to it.
import { h, el, fill } from './dom.js'
import { L, setPreciseTime } from './i18n.js'
import { state, houses, setDetail, setFocus, rebuilding, recordViews } from './store.js'
import { nameOf } from './sheet.js'
import * as follow from './views/follow.js'
import * as house from './views/house.js'
import * as balance from './views/balance.js'
import * as summer from './views/summer.js'
import * as energy from './views/energy.js'
import * as year from './views/year.js'
import * as hour from './views/hour.js'

const heat = { render(root) {
  const top = h('div'), below = h('div')
  root.append(top, below)
  house.render(top)
  balance.render(below)
}, hour: house.hour }
const views = { follow, heat, summer, energy, year, hour }
const names = () => ({ follow: L('Suivre un jour', 'Follow a day'), heat: L('La chaleur', 'The heat'), summer: L('L’été', 'Summer'), energy: L('L’énergie', 'Energy'), year: L('L’année', 'The year'), hour: L('Une heure', 'One hour') })

const closed = id => state.run.shell && (id === 'summer' || id === 'energy')

export function renderDetail() {
  const root = el('detail'), { detail, run } = state
  document.body.dataset.detail = String(Boolean(detail && run))
  root.hidden = !detail || !run
  if (root.hidden) return root.replaceChildren()
  if (closed(detail)) return setDetail('follow')
  // Only the hour itself needs the row of the weather year beside the clock.
  setPreciseTime(detail === 'hour')
  const active = document.activeElement?.closest?.('#detail nav') ? document.activeElement.dataset.key : undefined
  const others = houses().filter(item => item.run), body = h('div.view'), all = names()
  fill(root,
    h('nav', { 'aria-label': L('Vues de près', 'Close views') },
      h('button.ghost.back', { type: 'button', 'data-key': 'back', onclick: () => setDetail(undefined) }, '← ' + L('Retour à la feuille', 'Back to the sheet')),
      h('div.viewTabs', Object.keys(views).map(id => h('button', { type: 'button', 'data-key': id, disabled: closed(id), 'aria-current': id === detail ? 'page' : undefined,
        title: closed(id) ? L('Une enveloppe seule n’a ni confort d’été ni consommations.', 'A shell has no summer comfort or consumption.') : undefined, onclick: () => setDetail(id) }, all[id])))),
    h('div.viewHouse', others.length > 1 ? h('div.segment', { role: 'group', 'aria-label': L('Colonne étudiée', 'Studied column') }, others.map(item =>
      h('button', { type: 'button', 'data-key': item.id, 'aria-pressed': String(item === state.studied), onclick: () => setFocus(state.focus.row, item.id) }, nameOf(item)))) : h('strong', nameOf(state.studied)),
    h('p#records', { role: 'status' })),
    body)
  try { views[detail].render(body) } catch (error) {
    console.error(error)
    body.replaceChildren(h('h2', L('Cette vue n’a pas pu s’afficher', 'This view could not be drawn')), h('p', String(error.message ?? error)))
  }
  if (active) root.querySelector(`nav [data-key="${active}"]`)?.focus({ preventScroll: true })
  renderHour()
}

export function renderHour() {
  const { detail, run } = state
  if (!detail || !run || el('detail').hidden) return
  const waiting = rebuilding() && recordViews.includes(detail)
  el('records').textContent = waiting ? L('Le détail heure par heure de cette colonne se recalcule : quelques secondes.', 'The hour-by-hour detail of this column is being recalculated: a few seconds.') : ''
  views[detail].hour?.()
}
