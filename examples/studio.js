// Entry point of the Atelier: one large picture, the figure it leads to, the year under it, the house beside it.
import { el, h } from './studio/dom.js'
import { L, language, setLanguage } from './studio/i18n.js'
import { state, on, emit, runNow, wantRecord, draw, go } from './studio/store.js'
import { embed } from './studio/results.js'
import { catchDrops, restoreFromLink } from './studio/files.js'
import { renderTop, renderVerdict, renderTabs } from './studio/head.js'
import { renderStage, renderBusy } from './studio/stage.js'
import { renderSide } from './studio/side.js'
import { renderNumbers } from './studio/numbers.js'
import { renderSheet, bindSheet, bindTerms, closeTerm } from './studio/sheets.js'

/** One part that cannot be drawn says so and leaves the others standing. */
function safely(id, act) {
  try {
    act()
  } catch (error) {
    console.error(error)
    el(id).replaceChildren(
      h('p.bad', L('Cette partie n’a pas pu s’afficher : ', 'This part could not be drawn: ') + error.message)
    )
  }
}
const parts = [
  ['verdict', renderVerdict],
  ['tabs', renderTabs],
  ['busy', renderBusy],
  ['image', renderStage],
  ['aside', renderSide],
  ['numbers', renderNumbers],
  ['sheet', renderSheet]
]
let drawn
function everything() {
  // The full records of the hours are only worth fetching for the numbers of one hour.
  wantRecord(state.near === 2 && state.fig !== 'what')
  closeTerm()
  for (const [id, act] of parts) safely(id, act)
}
/** Several changes of one gesture are drawn together. */
on('draw', () => {
  drawn ??=
    queueMicrotask(() => {
      drawn = undefined
      everything()
    }) ?? true
})
on('language', () => {
  document.title = 'Atelier Th-BCE · libthbce2020'
  el('skip').textContent = L('Aller à l’image', 'Go to the picture')
  el('tabs').setAttribute('aria-label', L('Les trois résultats', 'The three results'))
  el('foot').setAttribute('aria-label', L('Questions et réglages', 'Questions and settings'))
  renderTop()
  draw()
})
on('progress', renderBusy)
on('day', () => {
  safely('numbers', renderNumbers)
  safely('sheet', renderSheet)
})
// A slider being dragged is left alone: the next drawing brings the figures beside it up to date.
on('figures', () => {
  safely('tabs', renderTabs)
  if (!el('aside').querySelector('input:active')) safely('aside', renderSide)
  if (state.fig === 'what') safely('image', renderStage)
})

let width = el('stage').clientWidth
addEventListener('resize', () => {
  const now = el('stage').clientWidth
  if (now !== width && (now < 880 || width < 880 || state.fig === 'what')) draw()
  width = now
})
matchMedia('(max-width: 1180px)').addEventListener('change', draw)
addEventListener('hashchange', restoreFromLink)
catchDrops()
/** What lies open over the page closes on a click elsewhere or with Escape. */
const closeDetails = except =>
  document
    .querySelectorAll(matchMedia('(min-width: 1181px)').matches ? '#verdict .pop[open], .moreAsks[open]' : '#none')
    .forEach(node => {
      if (!node.contains(except)) node.open = false
    })
document.addEventListener('pointerdown', event => closeDetails(event.target))
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeDetails()
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && ['ask', 'house'].includes(state.sheet)) go({ sheet: '', panel: '' })
})

embed()
bindSheet()
bindTerms()
setLanguage(language())
if (!restoreFromLink()) runNow()
emit('language')
