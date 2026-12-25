// Entry point of the Atelier: the house and its three figures on one side, the picture they come from on the other, with
// the year under it.
import { el, h } from './studio/dom.ts'
import { instead } from './studio/live.ts'
import { L, language, setLanguage } from './studio/i18n.ts'
import { state, on, emit, runNow, wantRecord, draw, go } from './studio/store.ts'
import { rememberOpening } from './studio/opening.ts'
import { embed } from './studio/results.ts'
import { onPhoneChange, phone } from './studio/screen.ts'
import { catchDrops, restoreFromLink } from './studio/open.ts'
import { keepLater, keepOnLeaving, restoreSession } from './studio/session.ts'
import { renderTop, renderVerdict, renderTabs } from './studio/head.ts'
import { renderToast } from './studio/houses.ts'
import { renderStage, renderBusy } from './studio/stage.ts'
import { renderSide } from './studio/side.ts'
import { renderNumbers } from './studio/numbers.ts'
import { bindLight, letGo, markRows } from './studio/light.ts'
import { keepStep, readAddress } from './studio/nav.ts'
import { renderSheet, bindSheet, bindTerms, closeTerm } from './studio/sheets.ts'

/** One part that cannot be drawn says so and leaves the others standing. */
function safely(id: string, act: () => void) {
  try {
    act()
  } catch (error) {
    console.error(error)
    instead(
      el(id),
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
  ['toast', renderToast],
  ['sheet', renderSheet]
]
let drawn: true | undefined
function everything() {
  // The full records of the hours are only worth fetching for the numbers of one hour.
  wantRecord(state.near === 2)
  closeTerm()
  letGo()
  for (const [id, act] of parts) safely(id, act)
  keepStep()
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
  safely('image', () => {
    renderNumbers()
    // The rows that came with the detail of an hour lead to the picture as well.
    if (state.view === 'calc') markRows()
  })
  safely('sheet', renderSheet)
})
// New figures come several times a second. They are drawn together. The left column keeps what is under a finger. The
// questions beside a plan are made anew, so they wait until nothing is held down: a button that is drawn again between
// the press and the release would not answer.
let pressed = false,
  late = false,
  drawing: ReturnType<typeof setTimeout> | undefined
function questions() {
  late = state.describing && pressed
  // The range of what is still to be decided stands with them.
  if (state.describing && !late) safely('image', renderStage)
}
function figuresSoon() {
  drawing ??= setTimeout(() => {
    drawing = undefined
    // The other end of automatic shutters can change what the headline says, and it says that it is on its way.
    safely('verdict', renderVerdict)
    safely('tabs', renderTabs)
    safely('aside', renderSide)
    questions()
  }, 200)
}
on('figures', figuresSoon)
addEventListener('pointerdown', () => (pressed = true), true)
for (const end of ['pointerup', 'pointercancel'])
  addEventListener(
    end,
    () => {
      pressed = false
      if (late) questions()
    },
    true
  )

// The pictures are drawn at the room they have: another width or height is another drawing.
let width = el('image').clientWidth,
  height = innerHeight
new ResizeObserver(() => {
  const now = el('image').clientWidth
  if (now && now !== width) draw()
  width = now
}).observe(el('image'))
addEventListener('resize', () => {
  // On a phone the bars of the browser come and go with every scroll.
  if (!phone() && innerHeight !== height) draw()
  height = innerHeight
})
onPhoneChange(draw)
addEventListener('hashchange', restoreFromLink)
catchDrops()
/** What lies open over the page closes on a click elsewhere or with Escape. On a phone all but the houses opens inside the page. */
const closeDetails = (except?: EventTarget | null) =>
  document.querySelectorAll('#verdict .pop[open]').forEach(node => {
    if ((phone() && !node.matches('.houses')) || node.contains(except as Node)) return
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
  if (event.key === 'Escape' && phone() && state.sheet === 'house') go({ sheet: '', panel: '' })
})

/** Everything is in place: the house of the link, that of this tab, or the example, whose year came with the page. */
function start() {
  bindLight()
  bindSheet()
  bindTerms()
  setLanguage(language())
  // A reload prefers what this tab held to the link it came from. Another link adds its house.
  readAddress()
  const link = restoreSession()
  if ((link === location.hash || !restoreFromLink()) && link === undefined) runNow()
  keepOnLeaving()
  emit('language')
}
embed()
void rememberOpening().then(start)
