// What stays around the text: the header, the contents that carry the three figures, the bar that carries
// them on a phone, the sheet for files, and the definition that opens beside a word.
import { h, s, el, clamp, fill } from './dom.js'
import { L, language, setLanguage, n } from './i18n.js'
import { state, on, emit, undo, undoAll, reference, startFrom, same } from './store.js'
import { define } from './glossary.js'
import { indicators, shownKeys, figure } from './indicators.js'
import { changesBetween } from './changes.js'
import { chapters, annexes, goTo } from './sections.js'
import { gaugeOf, move, pair } from './parts.js'
import { filesContent, leaveFiles } from './files.js'

const mark = () => s('svg', { viewBox: '0 0 40 40', width: 26, height: 26, 'aria-hidden': 'true' },
  s('path', { d: 'M5 19 20 6l15 13v15H5z', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
  s('path', { d: 'M12.5 26.5h15M12.5 26.5 20 17l7.5 9.5', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4 }),
  [[12.5, 26.5], [20, 17], [27.5, 26.5]].map(([cx, cy]) => s('circle', { cx, cy, r: 2.4, fill: 'currentColor' })))

export function renderHeader() {
  document.querySelector('.skip').textContent = L('Aller au contenu', 'Skip to content')
  el('top').replaceChildren(
    h('div.brand', mark(), h('strong', 'Atelier Th-BCE'), h('span', L('Comprendre la RE2020 · outil d’étude, résultats non certifiés', 'Understanding RE2020 · study tool, results not certified'))),
    h('button.quiet.wide', { type: 'button', onclick: () => goTo('glossary') }, L('Glossaire', 'Glossary')),
    h('button.button', { type: 'button', id: 'files', 'aria-haspopup': 'dialog', onclick: openFiles }, L('Ouvrir · Enregistrer', 'Open · Save')),
    h('div.segment', { role: 'group', 'aria-label': 'Langue · Language' }, ['fr', 'en'].map(code =>
      h('button', { type: 'button', lang: code, title: code === 'fr' ? 'Français' : 'English', 'aria-pressed': String(language() === code), onclick: () => { setLanguage(code); emit('language') } }, code.toUpperCase()))))
}

/** The contents: each chapter that explains a figure carries it, with its ceiling and what the reader's changes did to it. */
export function renderContents() {
  const { run } = state, was = reference(), meta = indicators(), shown = shownKeys(run)
  const link = item => h('a', { href: '#' + item.id, 'data-to': item.id, 'aria-current': state.section === item.id ? 'true' : undefined, onclick: event => { event.preventDefault(); goTo(item.id) } }, (() => {
    if (!item.figure) return h('span', item.mark ? item.mark + ' · ' + item.title : item.title)
    const { name, short, digits } = meta[item.figure], value = figure(run, item.figure), both = was && pair(was, run, item.figure)
    return [h('span.figure', h('span', item.mark + ' · ' + name), h('b.live', value ? n(value.value, digits) : '–')),
      value ? gaugeOf(value, both?.before.value) : null,
      h('small', value ? [both ? [move(both.delta, digits), L(' · départ ', ' · start ') + n(both.before.value, digits)] : short + (value.maximum !== undefined ? L(' · plafond ', ' · ceiling ') + n(value.maximum, digits) : ''),
        value.over ? [' · ', h('span', { 'data-tone': 'over' }, L('au-dessus', 'above'))] : null] : run ? shown.includes(item.figure) ? L('non calculable ici', 'not computable here') : L('sans objet : enveloppe seule', 'not applicable: shell only') : short)]
  })())
  const moved = changesBetween(state.start, state.inputs)
  fill(el('contents'), h('div.contentsHead', h('h2', L('Sommaire', 'Contents')), h('button.button.shut', { type: 'button', onclick: () => { document.body.dataset.contents = ''; el('bar').querySelector('.more')?.focus() } }, L('Fermer', 'Close'))),
    h('nav', { 'aria-label': L('Sommaire', 'Contents') }, chapters().map(link), h('h2', L('Annexes', 'Annexes')), annexes().map(link)),
    moved.length ? h('section.changed', h('h3', moved.length > 1 ? L(`Vous avez changé ${moved.length} lignes`, `You changed ${moved.length} lines`) : L('Vous avez changé 1 ligne', 'You changed 1 line')),
      h('ul', moved.map(item => h('li', h('span', item.label + L(' : ', ': ') + item.text), h('button.link', { type: 'button', 'data-focus': 'side-' + item.label, 'aria-label': L('Annuler : ', 'Undo: ') + item.label, onclick: () => undo(item.back) }, L('annuler', 'undo'))))),
      h('button.link', { type: 'button', onclick: undoAll }, L('Revenir à la maison de départ', 'Back to the starting house')),
      h('button.link', { type: 'button', title: L('Les prochains écarts se mesureront depuis la maison actuelle.', 'The next differences will be measured from the present house.'), onclick: () => startFrom() }, L('Prendre cette maison comme départ', 'Make this the starting house'))) : null,
    // The header has scrolled away by then: the same sheet stays one press from anywhere.
    h('button.button.away', { type: 'button', onclick: openFiles }, L('Ouvrir · Enregistrer', 'Open · Save')),
    h('p.small.calculating', { role: 'status' }))
  renderBar(moved.length)
  renderProgress()
}

/** The three figures on a phone, always within reach of the thumb. */
function renderBar(count) {
  const { run } = state, was = reference(), meta = indicators()
  el('bar').replaceChildren(...shownKeys(run).map(key => {
    const value = figure(run, key), { short, digits, name, chapter } = meta[key], both = was && pair(was, run, key)
    return h('button', { type: 'button', 'aria-label': name + ' ' + (value ? n(value.value, digits) : '–'), onclick: () => goTo(chapter) }, h('small', short), h('b.live', value ? n(value.value, digits) : '–'), both ? move(both.delta, digits) : null, value ? gaugeOf(value, both?.before.value) : null)
  }), h('button.more', { type: 'button', 'aria-expanded': String(document.body.dataset.contents === 'open'), onclick: () => { document.body.dataset.contents = 'open'; el('contents').querySelector('.shut').focus() } },
    L('Sommaire', 'Contents'), count ? h('small', count > 1 ? L(`${count} lignes changées`, `${count} lines changed`) : L('1 ligne changée', '1 line changed')) : null))
}

/** What is running, or what went wrong. A finished calculation needs no message: the figures have changed. */
export function renderProgress() {
  const { busy, progress, error, run } = state
  const notice = state.notice || (state.unread ? L('Le lien d’étude de cette adresse est illisible : la maison d’exemple est affichée.', 'The study link in this address could not be read: the example house is shown.') : '')
  document.body.dataset.busy = String(busy)
  document.body.style.setProperty('--progress', (busy ? Math.max(4, 100 * progress) : 0) + '%')
  const text = el('contents').querySelector('.calculating')
  if (text) text.textContent = busy ? L('Calcul de l’année en cours…', 'Calculating the year…') : ''
  const alert = el('alert')
  alert.dataset.tone = error ? 'error' : 'note'
  const known = run && !same(run.inputs, state.inputs)
  alert.replaceChildren(...error ? [h('b', L('Cette maison n’a pas pu être calculée. ', 'This house could not be calculated. ')), known ? L('Les chiffres affichés sont ceux de la maison précédente. ', 'The figures shown are those of the previous house. ') : '',
    known ? h('button.link', { type: 'button', onclick: () => undo({ ...run.inputs }) }, L('Revenir à la maison précédente', 'Back to the previous house')) : '',
    h('details', h('summary', L('Message du calcul', 'Message from the calculation')), h('p', error))] : notice ? [notice] : [])
}

/** Mark in the contents the part being read. */
export function spy() {
  const parts = [...chapters(), ...annexes()].map(item => el(item.id)).filter(Boolean)
  const line = innerHeight * 0.3
  let here = parts[0]
  for (const part of parts) if (part.getBoundingClientRect().top <= line) here = part
  if (!here || here.id === state.section) return
  state.section = here.id
  for (const link of el('contents').querySelectorAll('a')) {
    if (link.dataset.to === here.id) link.setAttribute('aria-current', 'true')
    else link.removeAttribute('aria-current')
  }
}

// --- The file sheet ---
export function openFiles() {
  const dialog = el('sheet'), { scrollTop } = dialog
  hideTerm()
  dialog.setAttribute('aria-label', L('Ouvrir · Enregistrer', 'Open · Save'))
  dialog.replaceChildren(h('header', h('h2', L('Ouvrir · Enregistrer', 'Open · Save')), h('button.button', { type: 'button', onclick: () => dialog.close() }, L('Fermer', 'Close'))),
    filesContent(() => dialog.close(), refreshFiles))
  if (dialog.open) dialog.scrollTop = scrollTop
  else dialog.showModal()
}
export const refreshFiles = () => { if (el('sheet').open) openFiles() }
on('files', refreshFiles)
el('sheet').addEventListener('close', leaveFiles)
el('sheet').addEventListener('click', event => { if (event.target === el('sheet')) el('sheet').close() })

// --- A dotted word opens its definition beside it ---
let pop
function hideTerm() {
  pop?.remove()
  pop = undefined
}
function showTerm(anchor, key) {
  const again = pop?.anchor === anchor
  hideTerm()
  const entry = define(key)
  if (again || !entry) return
  pop = h('div.defPop', { role: 'status' }, h('strong', entry.title), h('p', entry.body))
  pop.anchor = anchor
  ;(anchor.closest('dialog') ?? document.body).append(pop)
  const box = anchor.getBoundingClientRect(), size = pop.getBoundingClientRect()
  const below = box.bottom + 8 + size.height < innerHeight || box.top < size.height + 16
  pop.style.left = clamp(box.left, 12, Math.max(12, innerWidth - size.width - 12)) + 'px'
  pop.style.top = (below ? box.bottom + 8 : box.top - size.height - 8) + 'px'
}
document.addEventListener('click', event => {
  const term = event.target.closest?.('.term[data-term]')
  if (term) showTerm(term, term.dataset.term)
  else if (pop && !pop.contains(event.target)) hideTerm()
})
document.addEventListener('scroll', event => { if (pop && !pop.contains(event.target)) hideTerm() }, { capture: true, passive: true })
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  if (pop) { const { anchor } = pop; event.preventDefault(); hideTerm(); anchor.focus?.() }
  else if (document.body.dataset.contents === 'open') { document.body.dataset.contents = ''; el('bar').querySelector('.more')?.focus() }
})
