// Entry point of the Atelier. One house, three verdicts, and views that explain them on the same run.
import { el, h } from './studio/dom.js'
import { L, language, setLanguage, setPreciseTime } from './studio/i18n.js'
import { state, on, runNow } from './studio/store.js'
import { restoreFromLink } from './studio/studies.js'
import { renderWelcome, renderHeader, renderClimate, renderTabs, renderGauges, renderNotice, renderLegal, renderStatus, refreshDrawer } from './studio/chrome.js'
import { renderPanel, renderRunBits } from './studio/panel.js'
import * as house from './studio/views/house.js'
import * as year from './studio/views/year.js'
import * as balance from './studio/views/balance.js'
import * as hour from './studio/views/hour.js'
import * as summer from './studio/views/summer.js'
import * as energy from './studio/views/energy.js'

const views = { house, year, balance, hour, summer, energy }

function renderView() {
  const root = el('view')
  if (!state.run) {
    root.replaceChildren(h('div.loading', h('h1', L('Première année en cours de calcul…', 'Running the first year…')),
      h('p', L('8 760 heures, trois calculs. Quelques secondes.', '8,760 hours, three calculations. A few seconds.'))))
    return
  }
  if (state.run.shell && (state.view === 'summer' || state.view === 'energy')) state.view = 'balance'
  root.dataset.view = state.view
  try {
    views[state.view].render(root)
  } catch (error) {
    console.error(error)
    root.replaceChildren(h('div.loading', h('h1', L('Cette vue n’a pas pu s’afficher', 'This view could not be drawn')), h('p', String(error.message ?? error))))
  }
}

function everything() {
  document.title = 'Atelier Th-BCE · libthbce2020'
  renderHeader()
  renderGauges()
  renderWelcome()
  renderTabs()
  renderNotice()
  renderPanel()
  renderView()
  renderLegal()
  renderStatus()
  refreshDrawer()
}

on('language', everything)
on('level', () => {
  setPreciseTime(state.level === 3)
  everything()
})
on('view', () => {
  renderTabs()
  renderView()
  renderWelcome()
  el('stage').scrollTop = 0
  if (matchMedia('(max-width: 860px)').matches) el('tabs').scrollIntoView({ block: 'nearest' })
})
on('run', () => {
  renderClimate()
  renderGauges()
  renderWelcome()
  renderTabs()
  renderRunBits()
  renderView()
  refreshDrawer(true)
})
on('progress', renderStatus)
on('error', renderStatus)
on('reference', () => { renderGauges(); renderWelcome(); renderRunBits(); if (state.run) renderView() })
on('hour', () => { if (state.run) views[state.view].hour?.() })
on('day', () => { if (state.run) views[state.view].hour?.() })
// A bulk change (an experiment, a reset) arrives without a key: the controls must show it.
on('inputs', key => { renderNotice(); renderWelcome(); if (key === undefined) renderPanel() })

document.body.dataset.level = state.level
setPreciseTime(state.level === 3)
setLanguage(language())
everything()
if (!restoreFromLink()) runNow()
