// Entry point of the Atelier: one large picture, the figure it leads to, the year under it, the house beside it.
import { el, h } from './studio/dom.ts'
import { L, language, setLanguage } from './studio/i18n.ts'
import { state, on, emit, runNow, wantRecord, draw, go } from './studio/store.ts'
import { embed } from './studio/results.ts'
import { onPhoneChange, phone } from './studio/screen.ts'
import { catchDrops, restoreFromLink } from './studio/open.ts'
import { keepLater, keepOnLeaving, restoreSession } from './studio/session.ts'
import { renderTop, renderVerdict, renderTabs } from './studio/head.ts'
import { renderToast } from './studio/houses.ts'
import { renderStage, renderBusy } from './studio/stage.ts'
import { renderSide } from './studio/side.ts'
import { renderNumbers } from './studio/numbers.ts'
import { renderSheet, bindSheet, bindTerms, closeTerm } from './studio/sheets.ts'

/** One part that cannot be drawn says so and leaves the others standing. */
function safely(id: string, act: () => void) {
  try {
    act()
  } catch (error) {
    console.error(error)
    el(id).replaceChildren(
      h(
        'p.bad',
        L('Cette partie n’a pas pu s’afficher : ', 'This part could not be drawn: ') + (error as Error).message
      )
    )
  }
}
const parts: [id: string, act: () => void][] = [
  ['verdict', renderVerdict],
  ['tabs', renderTabs],
  ['busy', renderBusy],
  ['image', renderStage],
  ['aside', renderSide],
  ['numbers', renderNumbers],
  ['toast', renderToast],
  ['sheet', renderSheet]
]
let drawn: true | undefined
function everything() {
  // The full records of the hours are only worth fetching for the numbers of one hour.
  wantRecord(state.near === 2)
  closeTerm()
  for (const [id, act] of parts) safely(id, act)
  keepLater()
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
  el('foot').setAttribute('aria-label', L('Réglages', 'Settings'))
  renderTop()
  draw()
})
on('progress', renderBusy)
on('day', () => {
  safely('numbers', renderNumbers)
  safely('sheet', renderSheet)
})
// New figures come several times a second. They are drawn together, and never while something is held down: a button
// that is drawn again between the press and the release would not answer, and a slider would leave the hand.
let pressed = false,
  late = false,
  drawing: ReturnType<typeof setTimeout> | undefined
function figuresSoon() {
  drawing ??= setTimeout(() => {
    drawing = undefined
    late = pressed
    if (late) return
    safely('tabs', renderTabs)
    safely('aside', renderSide)
  }, 200)
}
on('figures', figuresSoon)
addEventListener('pointerdown', () => (pressed = true), true)
for (const end of ['pointerup', 'pointercancel'])
  addEventListener(
    end,
    () => {
      pressed = false
      if (late) figuresSoon()
    },
    true
  )

// The pictures are drawn at the width they have: another width is another drawing.
let width = el('image').clientWidth
new ResizeObserver(() => {
  const now = el('image').clientWidth
  if (now && now !== width) draw()
  width = now
}).observe(el('image'))
onPhoneChange(draw)
addEventListener('hashchange', restoreFromLink)
catchDrops()
/** What lies open over the page closes on a click elsewhere or with Escape. */
const closeDetails = (except?: EventTarget | null) =>
  document.querySelectorAll(phone() ? '.houses[open]' : '#verdict .pop[open]').forEach(node => {
    if (node.contains(except as Node)) return
    const held = node.contains(document.activeElement)
    ;(node as HTMLDetailsElement).open = false
    // Closed from the keyboard, it hands the focus back to its own button.
    if (held && !except) node.querySelector('summary')?.focus()
  })
document.addEventListener('pointerdown', event => closeDetails(event.target))
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeDetails()
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && state.sheet === 'house') go({ sheet: '', panel: '' })
})

embed()
bindSheet()
bindTerms()
setLanguage(language())
// A reload prefers what this tab held to the link it came from. Another link adds its house.
const link = restoreSession()
if ((link === location.hash || !restoreFromLink()) && link === undefined) runNow()
keepOnLeaving()
emit('language')
