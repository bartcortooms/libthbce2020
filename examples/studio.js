// Entry point of the Th-BCE studio. Each view explains one stage of the method on the same run.
import { el, h } from './studio/dom.js'
import { L, language, setLanguage, setPreciseTime } from './studio/i18n.js'
import { state, on, runNow } from './studio/store.js'
import { restoreFromLink } from './studio/studies.js'
import { renderBasis, renderWelcome, renderHeader, renderRail, renderGauges, renderNotice, renderLegal, refreshDrawer } from './studio/chrome.js'
import { renderPanel, renderRunBits } from './studio/panel.js'
import { renderTimeline, updateTimeline } from './studio/timeline.js'
import * as house from './studio/views/house.js'
import * as year from './studio/views/year.js'
import * as balance from './studio/views/balance.js'
import * as hour from './studio/views/hour.js'
import * as summer from './studio/views/summer.js'
import * as energy from './studio/views/energy.js'

import * as compare from './studio/views/compare.js'

const views = { house, year, balance, hour, summer, energy, compare }

function renderView() {
  const root = el('view')
  root.dataset.view = state.view
  document.body.dataset.view = state.view
  if (!state.run) {
    root.replaceChildren(h('div.loading', h('h1', L('Première année en cours de calcul…', 'Running the first year…')),
      h('p', L('8 760 heures, trois calculs. Quelques secondes.', '8,760 hours, three calculations. A few seconds.'))))
    return
  }
  if (state.run.shell && (state.view === 'summer' || state.view === 'energy')) state.view = 'balance'
  try {
    views[state.view].render(root)
  } catch (error) {
    console.error(error)
    root.replaceChildren(h('div.loading', h('h1', L('Cette vue n’a pas pu s’afficher', 'This view could not be drawn')), h('p', String(error.message ?? error))))
  }
}

function everything() {
  document.title = L('Atelier Th-BCE · libthbce2020', 'Th-BCE studio · libthbce2020')
  renderHeader()
  renderBasis()
  renderWelcome()
  renderRail()
  renderGauges()
  renderNotice()
  renderPanel()
  renderTimeline()
  renderView()
  renderLegal()
  refreshDrawer()
}

on('language', everything)
// The level changes the words of the frame as well as the depth of each view.
on('level', () => {
  setPreciseTime(state.level === 3)
  renderHeader(); renderRail(); renderGauges(); renderNotice(); renderPanel(); renderTimeline(); renderView(); renderLegal()
})
on('view', () => {
  renderRail()
  renderView()
  renderWelcome()
  el('stage').scrollTop = 0
  if (matchMedia('(max-width: 860px)').matches) {
    el('rail').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    el('stage').scrollIntoView()
  }
})
on('run', () => {
  if (state.run.shell && ['summer', 'energy'].includes(state.view)) state.view = 'balance'
  renderRail()
  renderBasis()
  renderWelcome()
  renderGauges()
  renderRunBits()
  renderTimeline()
  renderView()
  refreshDrawer(true)
})
on('progress', renderBasis)
on('error', renderBasis)
on('reference', () => { renderNotice(); renderRail(); renderGauges(); renderRunBits(); renderView() })
on('hour', () => { updateTimeline(); if (state.run) views[state.view].hour?.() })
on('day', () => { if (state.run) views[state.view].hour?.(); renderRunBits() })
on('playing', updateTimeline)
// A bulk change (an experiment, a reset) arrives without a key: the controls must show it.
on('inputs', key => { renderNotice(); renderWelcome(); if (key === undefined) renderPanel() })

document.body.dataset.level = state.level
setPreciseTime(state.level === 3)
setLanguage(language())
everything()
if (!restoreFromLink()) runNow()
