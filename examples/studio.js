// Entry point of the Atelier: a comparison sheet, one column per house, with the chosen cell explained beside it.
import { el, h, s, fill } from './studio/dom.js'
import { L, language, setLanguage } from './studio/i18n.js'
import { state, on, emit, start, find, setFocus, setDetail, openSheet } from './studio/store.js'
import { renderHead, renderNotice, renderSheet, renderProgress, walk, headline } from './studio/sheet.js'
import { figurePanel } from './studio/explain.js'
import { settingPanel } from './studio/edit.js'
import { settingOf } from './studio/settings.js'
import { isFigure } from './studio/rows.js'
import { leversPanel } from './studio/levers.js'
import { pairs } from './studio/questions.js'
import { studyPanel } from './studio/rsee.js'
import { restoreFromLink, toggleMenu, closeMenu, jsonPanel, weatherPanel } from './studio/files.js'
import { openGlossary, refreshDrawer, closeTerm } from './studio/drawer.js'
import { renderDetail, renderHour } from './studio/detail.js'

const mark = () => s('svg', { viewBox: '0 0 40 40', width: 28, height: 28, 'aria-hidden': 'true' },
  s('path', { d: 'M5 19 20 6l15 13v15H5z', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
  s('path', { d: 'M12.5 26.5h15M12.5 26.5 20 17l7.5 9.5', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4 }),
  [[12.5, 26.5], [20, 17], [27.5, 26.5]].map(([cx, cy]) => s('circle', { cx, cy, r: 2.4, fill: 'currentColor' })))

function renderHeader() {
  document.querySelector('.skip').textContent = L('Aller au contenu', 'Skip to content')
  closeMenu()
  const files = h('button.ghost.menuButton', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'menu', onclick: () => toggleMenu(files) }, L('Fichier', 'File'), h('i.chevron', { 'aria-hidden': 'true' }))
  fill(el('top'), h('div.brand', mark(), h('div', h('strong', 'Atelier Th-BCE'), h('span', L('comprendre la RE2020 · résultats non certifiés', 'understanding RE2020 · results not certified')))),
    h('div.tools', h('button.quiet', { type: 'button', onclick: () => openGlossary() }, L('Glossaire', 'Glossary')), files,
      h('div.segment', { role: 'group', 'aria-label': L('Langue', 'Language') }, ['fr', 'en'].map(code => h('button', { type: 'button', lang: code, 'aria-pressed': String(language() === code),
        'aria-label': { fr: 'Français', en: 'English' }[code], onclick: () => { setLanguage(code); state.notice = ''; if (state.undo) state.undo.label = L('Le dernier changement peut être annulé.', 'The last change can be undone.'); emit('language') } }, code.toUpperCase()))),
      h('div#menu', { hidden: true })))
}

// ---- The panel beside the sheet ---------------------------------------------------------------

function pairsPanel() {
  return h('div', h('h2', L('Comparaisons toutes prêtes', 'Ready-made comparisons')),
    h('p', L('Deux maisons qui posent une question. Elles remplacent la feuille ; un clic suffit pour la retrouver.', 'Two houses that raise a question. They replace the sheet; one click brings it back.')),
    h('ul.further', pairs().map(({ row, title, question, base, change }) => h('li', h('button', { type: 'button', onclick: () => {
      openSheet([{ inputs: base }, { inputs: { ...base, ...change } }], { label: L('La feuille précédente a été mise de côté.', 'The previous sheet has been set aside.'), focus: row })
    } }, h('strong', title), h('small', question))))))
}

const panels = { '@levers': leversPanel, '@pairs': pairsPanel, '@study': studyPanel, '@json': jsonPanel, '@weather': weatherPanel }
// The line each of these panels opens under, when the page is too narrow to put it beside the sheet.
const places = { '@levers': '@ask', '@pairs': '@ask', '@study': '@heads', '@json': '@heads', '@weather': '@heads' }

/** Beside the sheet when both are readable, under the chosen line otherwise. */
const beside = () => innerWidth >= 1000 && innerWidth - 48 >= 190 + 134 * state.columns.length + 20 + 370

function placePanel() {
  const panel = el('panel'), { row } = state.focus, wide = beside()
  document.body.dataset.panel = wide ? 'beside' : 'under'
  if (wide) return el('work').append(panel)
  const line = el('sheet').querySelector(`[data-row="${places[row] ?? row}"]`)
  if (line) line.after(panel)
  else el('work').append(panel)
}

function renderPanel() {
  const root = el('panel'), { row, col } = state.focus, item = find(col) ?? state.base
  if (isFigure(row)) state.figure = row
  placePanel()
  root.hidden = !row
  if (!row) return root.replaceChildren()
  const content = panels[row] ? panels[row](item) : isFigure(row) ? figurePanel(row, item) : settingOf(row) && item.kind === 'house' ? settingPanel(row, item) : figurePanel(state.figure, item)
  root.setAttribute('aria-label', L('Explication', 'Explanation'))
  fill(root, document.body.dataset.panel === 'under' || panels[row] ? h('button.ghost.closePanel', { type: 'button', onclick: () => {
    setFocus(document.body.dataset.panel === 'under' ? '' : state.figure)
    el('sheet').querySelector(`[data-key="${row}|${col}"]`)?.focus({ preventScroll: true })
  } }, L('Fermer', 'Close')) : null, content)
  root.scrollTop = 0
}

let count = state.columns.length
function renderColumns() {
  renderHead()
  renderNotice()
  renderSheet()
  renderPanel()
  // A new column answers with the figures at the top of the sheet: bring them into view.
  const grown = state.columns.length > count
  count = state.columns.length
  const top = el('sheet').querySelector('[data-row="@figures"]').getBoundingClientRect().top
  if (grown && (top < 0 || top > innerHeight * 0.6)) scrollTo({ top: Math.max(0, scrollY + top - 90) })
}

function everything() {
  renderHeader()
  renderColumns()
  renderDetail()
  refreshDrawer()
}

on('language', everything)
on('columns', renderColumns)
on('focus', () => {
  if (state.detail) return setDetail(state.detail)
  renderSheet()
  renderPanel()
})
on('notice', renderNotice)
on('progress', renderProgress)
on('run', item => {
  renderHead()
  renderSheet()
  // Forms keep what the reader is typing or choosing while another column finishes.
  const { row } = state.focus
  if (isFigure(row) || row === '@levers' || row === '@study' || !row) renderPanel()
  else placePanel()
  el('live').textContent = item.status === 'error' ? L('Calcul impossible.', 'This house cannot be calculated.') : headline()
  if (state.detail && state.studied === item) renderDetail()
  refreshDrawer()
})
on('detail', () => {
  renderDetail()
  if (!state.detail) { renderSheet(); renderPanel() }
  scrollTo({ top: 0 })
})
on('hour', renderHour)
on('day', renderHour)

el('sheet').addEventListener('keydown', walk)
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || el('drawer').open) return
  if (closeTerm() || closeMenu()) return
  if (state.detail) setDetail(undefined)
})
// Turning a tablet or resizing the window moves the panel; it is only drawn again when its place changes.
addEventListener('resize', () => { if (document.body.dataset.panel !== (beside() ? 'beside' : 'under')) renderPanel() })

setLanguage(language())
// On a narrow page the explanation would push the three figures apart: it waits to be asked for.
if (!beside()) state.focus.row = ''
if (!restoreFromLink()) {
  everything()
  start()
} else if (!beside()) setFocus('')
