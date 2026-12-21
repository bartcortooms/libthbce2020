// Entry point of the Atelier: a document about one house. Each part writes itself from the run on screen.
import { el } from './studio/dom.js'
import { L, language, setLanguage } from './studio/i18n.js'
import { state, on, runNow } from './studio/store.js'
import { restoreFromLink } from './studio/studies.js'
import { renderHeader, renderContents, renderProgress, openFiles, refreshFiles, spy } from './studio/frame.js'
import { title, house } from './studio/title.js'
import * as balance from './studio/views/balance.js'
import * as summer from './studio/views/summer.js'
import * as energy from './studio/views/energy.js'
import * as compare from './studio/views/compare.js'
import * as elsewhere from './studio/views/elsewhere.js'
import { annex, followHour } from './studio/views/annexes.js'

/** Write parts of the page again without moving what the reader is looking at, nor losing the keyboard focus. */
function steady(write) {
  const focus = document.activeElement?.dataset?.focus
  const line = Math.min(innerHeight * 0.4, 300)
  const spots = () => document.querySelectorAll('main > section[id], main .entry, main .fold[data-fold]')
  let spot
  if (scrollY > 0) for (const node of spots()) { const { top, height } = node.getBoundingClientRect(); if (height && top <= line) spot = { id: node.id, fold: node.dataset.fold, top } }
  write()
  if (spot) {
    const now = spot.id ? el(spot.id) : document.querySelector(`[data-fold="${spot.fold}"]`)
    if (now) { const by = now.getBoundingClientRect().top - spot.top; if (Math.abs(by) > 1) scrollBy({ top: by, behavior: 'instant' }) }
  }
  if (focus && !document.activeElement?.dataset?.focus) document.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true })
}

const parts = {
  title: () => title(openFiles),
  house: () => house(() => steady(() => write('house')), openFiles),
  balance: () => state.run && balance.chapter(),
  summer: () => state.run && summer.chapter(),
  energy: () => state.run && energy.chapter(),
  compare: () => state.run && compare.chapter(() => steady(() => write('compare'))),
  elsewhere: () => state.run && elsewhere.chapter(),
  ...Object.fromEntries(['hour', 'year', 'origin', 'glossary'].map(id => [id, () => state.run && annex(id)]))
}
function write(...ids) {
  for (const id of ids) {
    try {
      el(id).replaceChildren(...[parts[id]()].flat().filter(Boolean))
    } catch (error) {
      console.error(error)
      const failed = document.createElement('p')
      failed.textContent = L('Cette partie n’a pas pu s’afficher : ', 'This part could not be drawn: ') + (error.message ?? error)
      el(id).replaceChildren(failed)
    }
  }
}
const all = () => steady(() => { renderContents(); write(...Object.keys(parts)) })

on('language', () => { document.title = 'Atelier Th-BCE'; renderHeader(); all(); refreshFiles() })
on('run', () => { all(); refreshFiles(); compare.search(); elsewhere.search() })
on('inputs', () => steady(() => { renderContents(); write('house', ...{ place: ['elsewhere'], levers: ['compare'] }[state.last?.place] ?? [], ...state.run ? [] : ['title']) }))
on('versions', () => { if (state.run) steady(() => write('compare', 'house')) })
on('progress', () => { renderProgress(); if (!state.run && !state.busy) write('title') })
on('error', () => { renderProgress(); steady(() => write('house', ...state.run ? ['compare', 'elsewhere'] : ['title'])) })
// A house calculated in the background: only the parts that list other houses have something new to say.
let waiting
on('known', () => {
  if (state.run) waiting ??= requestAnimationFrame(() => { waiting = undefined; steady(() => write('house', 'compare', 'elsewhere')) })
})
// The starting house of a reopened study is calculated after the document: every difference waits for it.
on('reference', all)
on('open', id => { if (state.run) write(id) })
on('hour', () => { if (state.run) { followHour(); summer.hour() } })
on('day', () => { if (state.run) { followHour(); summer.hour() } })
matchMedia('(max-width: 900px)').addEventListener('change', all)
addEventListener('scroll', spy, { passive: true })

setLanguage(language())
renderHeader()
all()
compare.watch()
elsewhere.watch()
if (!restoreFromLink()) runNow()
