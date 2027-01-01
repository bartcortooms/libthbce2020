// Entry point of the Atelier: the house and its three figures on one side, the picture they come from on the other, with
// the year under it.
import { el, h } from './studio/dom.ts'
import { code } from './studio/pieces.ts'
import { showsChanges } from './studio/each-change-door.ts'
import { instead } from './studio/live.ts'
import { L, language, setLanguage } from './studio/i18n.ts'
import { dress, onLookChange, onPrint } from './studio/look.ts'
import { state, on, emit, runNow, wantRecord, draw, go } from './studio/store.ts'
import { rememberOpening } from './studio/opening.ts'
import { rememberKept } from './studio/kept-year.ts'
import { embed } from './studio/results.ts'
import { onPhoneChange, phone } from './studio/screen.ts'
import { catchDrops, restoreFromLink } from './studio/open.ts'
import { fillTabs } from './studio/variant-bar.ts'
import { keepLater, keepOnLeaving, restoreSession } from './studio/session.ts'
import { renderBesides } from './studio/study.ts'
import { renderTop, renderVerdict, renderTabs, renderWait } from './studio/head.ts'
import { renderRules } from './studio/rules-switch.ts'
import { renderToast } from './studio/houses.ts'
import { bindUndo, record } from './studio/history.ts'
import { renderStage, renderBusy } from './studio/stage.ts'
import { renderSide } from './studio/side.ts'
import { renderNumbers } from './studio/numbers.ts'
import { bindLight, letGo, markRows } from './studio/light.ts'
import { soonNeeded } from './studio/weather-ahead.ts'
import { keepStep, readAddress } from './studio/nav.ts'
import { renderSheet, bindSheet, bindTerms, closeTerm } from './studio/sheets.ts'

// The page is a plain script, which can load no module: build.js has import() ask for its code here.
Object.assign(globalThis, { AtelierCode: code })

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
  ['rules', renderRules],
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
  record()
  renderTop()
  for (const [id, act] of parts) safely(id, act)
  keepStep()
  keepLater()
  soonNeeded()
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
  draw()
})
on('progress', () => {
  renderBusy()
  safely('tabs', renderWait)
})
on('day', () => {
  safely('image', () => {
    renderNumbers()
    // The rows that came with the detail of an hour lead to the picture as well.
    if (state.view === 'calc') markRows()
  })
  safely('sheet', renderSheet)
})
// New figures come several times a second. They are drawn together. What is under a finger stays the same element.
let drawing: ReturnType<typeof setTimeout> | undefined
function figuresSoon() {
  drawing ??= setTimeout(() => {
    drawing = undefined
    // The other end of automatic shutters can change what the headline says, and it says that it is on its way.
    safely('verdict', renderVerdict)
    safely('tabs', renderTabs)
    safely('rules', renderRules)
    safely('aside', renderSide)
    // The range of what is still to be decided stands with the questions, and the table fills as its years come.
    if (state.describing || state.comparing || showsChanges()) safely('image', renderStage)
    else safely('image', fillTabs)
  }, 200)
}
on('figures', figuresSoon)
// The figures under a slider: they alone move, while it is in the hand.
on('hand', () => {
  safely('tabs', renderTabs)
  // An estimate, and a figure that comes before the others, are for the bars of a study too.
  safely('image', renderBesides)
})

// The pictures are drawn at the room they have: another width or height is another drawing. The width is that of an empty
// line over them. The pictures themselves change in height all the time, and Safari can report an error when what is
// watched changes while it measures.
let width = el('room').clientWidth,
  height = innerHeight
new ResizeObserver(([line]) => {
  const now = Math.round(line.contentRect.width)
  if (now && now !== width) requestAnimationFrame(() => draw())
  width = now
}).observe(el('room'))
addEventListener('resize', () => {
  // On a phone the bars of the browser come and go with every scroll.
  if (!phone() && innerHeight !== height) draw()
  height = innerHeight
})
onPhoneChange(draw)
onLookChange(() => {
  dress()
  emit('language')
})
onPrint(everything)
addEventListener('hashchange', restoreFromLink)
catchDrops()
/** What lies open over the page closes on a click elsewhere or with Escape. On a phone all but a menu opens inside the page. */
const closeDetails = (except?: EventTarget | null) =>
  document.querySelectorAll(':is(#top, #verdict, #rules, #image) .pop[open], #aside .menuBox[open]').forEach(node => {
    if ((phone() && !node.matches('.houseActs, .menuBox')) || node.contains(except as Node)) return
    // What the rules change is said for the figure on screen: it stays to be read with another one.
    if (node.closest('#rules') && except instanceof Element && except.closest('#tabs, #rules')) return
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

/** Everything is in place: the house of the link, that of this tab with its year, or the example, whose year came with the page. */
function start() {
  bindLight()
  bindSheet()
  bindTerms()
  bindUndo()
  setLanguage(language())
  dress()
  // A reload prefers what this tab held to the link it came from. Another link adds its house.
  readAddress()
  const link = restoreSession()
  if ((link === location.hash || !restoreFromLink()) && link === undefined) runNow()
  keepOnLeaving()
  emit('language')
}
embed()
void Promise.all([rememberOpening(), rememberKept()]).then(start)
