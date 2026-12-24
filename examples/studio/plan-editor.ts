// The plan editor, in the place of the questions about the visitor's house. It draws and changes the same description:
// see plan-own.ts. The three figures above it follow, by the same calculation as for the form.
import { fill, h, s } from './dom.ts'
import { L, language } from './i18n.ts'
import { go, state } from './store.ts'
import { write } from './own.ts'
import { fromFile, saidOfFile } from './plan-import-brief.ts'
import { putLengths } from './plan-lengths.ts'
import { panel } from './plan-panel.ts'
import { listen } from './plan-pull.ts'
import { drawSheet, fitFrame } from './plan-sheet.ts'
import { canRedo, canUndo, desk, goTo, redo, seen, undo } from './plan-state.ts'
import { gaveWay, greyWords, viewOf } from './own-form.ts'
import { phone } from './screen.ts'

const svg = s('svg.planDrawing', { role: 'group' }),
  lengths = h('div.planLengths'),
  sheet = h('div.planSheet', svg, lengths),
  top = h('div.ownHead'),
  bar = h('div.planBar'),
  hint = h('p.planHint', { role: 'status' }),
  view = h('div.planView'),
  side = h('div.planSide'),
  node = h('section.planEditor', top, h('div.planMain', bar, sheet, hint), h('div.planBeside', view, side))
listen(svg, () => drawAll(true))
node.addEventListener('keydown', event => {
  const typing = event.target instanceof HTMLInputElement
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !typing) {
    event.preventDefault()
    ;(event.shiftKey ? redo : undo)()
  }
  if (event.key === 'Escape' && !typing && desk.chosen) goTo({ chosen: undefined })
})
void document.fonts?.ready.then(() => {
  shownNow = ''
  if (node.isConnected) drawAll()
})

function drawTop() {
  fill(
    top,
    h('h2', { tabIndex: -1 }, L('Le plan de votre maison', 'The plan of your house')),
    h(
      'p',
      fromFile()
        ? L(
            'Il part de votre fichier. En gris : ce qui est supposé.',
            'It starts from your file. In grey: what is assumed.'
          )
        : L(
            'Il part de vos réponses. En gris : ce qui est supposé.',
            'It starts from your answers. In grey: what is assumed.'
          )
    ),
    h(
      'button.primary.toYear',
      {
        type: 'button',
        'data-key': 'plan-done',
        onclick: () => {
          go({ drawing: false })
          scrollTo(0, 0)
        }
      },
      L('Terminer le plan', 'Finish the plan')
    )
  )
  const level = (up: boolean, words: string) =>
      h(
        'button',
        {
          type: 'button',
          'data-key': up ? 'plan-upstairs' : 'plan-downstairs',
          'aria-pressed': String(desk.upstairs === up),
          disabled: Boolean(desk.walk),
          onclick: () => goTo({ upstairs: up, chosen: undefined })
        },
        words
      ),
    step = (words: string, key: string, can: boolean, act: () => void) =>
      h('button.link', { type: 'button', 'data-key': 'plan-' + key, disabled: !can, onclick: act }, words)
  fill(
    bar,
    h(
      'div.seg',
      { role: 'group', 'aria-label': L('Niveau du plan', 'Level of the plan') },
      level(false, L('Rez-de-chaussée', 'Ground floor')),
      level(true, L('Étage', 'Upper floor'))
    ),
    h(
      'div.planTurns',
      step(L('Annuler', 'Undo'), 'undo', canUndo(), undo),
      step(L('Rétablir', 'Redo'), 'redo', canRedo(), redo)
    )
  )
}
/** One line under the plan: why a change was not made, or what can be done. */
function words(): { text: string; bad?: boolean } {
  const { plan } = seen()
  // Of what was typed in a field, the field says it.
  if (desk.refused && !desk.field) return { text: desk.refused, bad: true }
  if (desk.walk)
    return {
      text:
        desk.walk.legs.length > 1
          ? L('En tirets : ce qu’il reste pour revenir au départ.', 'Dashed: what is left to come back to the start.')
          : ''
    }
  const way = gaveWay()
  if (way) return { text: way }
  const doorless = !desk.upstairs && !plan.openings.some(({ kind, level }) => kind === 'door' && level === 'ground')
  if (doorless)
    return {
      text: L(
        'Pas de porte sur le plan : une porte d’entrée courante est comptée.',
        'No door on the plan: a common entrance door is counted.'
      )
    }
  return { text: L('Tapez une longueur ou tirez un mur.', 'Type a length or pull a wall.') }
}
let sketched = '',
  shownNow = ''
function drawAll(pulling = false) {
  const { clientWidth: W, clientHeight: H } = sheet,
    { described, plan } = seen(),
    // The plan is there before anything on it is changed: what it has in grey is grey in the small house too.
    drawn = { ...described, plan },
    shutters = Boolean(state.inputs.shutters),
    sketch = JSON.stringify([write(described.own), shutters, language(), phone()]),
    now = JSON.stringify([sketch, desk, canUndo(), canRedo(), gaveWay(), saidOfFile(), W, H])
  // New figures draw the page again: what is under the pointer or being filled in stays when the plan did not change.
  if (!pulling && now === shownNow) return
  shownNow = pulling ? '' : now
  if (!pulling) fitFrame(W, H)
  svg.setAttribute('aria-label', L('Plan de la maison, vu de dessus', 'Plan of the house, seen from above'))
  drawSheet(svg)
  putLengths(lengths)
  const { text, bad } = words()
  hint.classList.toggle('bad', Boolean(bad))
  hint.textContent = text
  node.classList.toggle('walking', Boolean(desk.walk))
  if (sketch !== sketched)
    // The line under the title says what grey is. On a phone the small house stands a screen or more below it.
    fill(view, viewOf(drawn, shutters), phone() ? greyWords(drawn) : null)
  sketched = sketch
  if (pulling) return
  drawTop()
  fill(side, panel())
}
/** Puts the editor in `root`, or draws it again where it stands. */
export function drawPlan(root: HTMLElement) {
  const arrives = !node.isConnected
  if (arrives) {
    fill(root, node)
    Object.assign(desk, { chosen: undefined, walk: undefined, refused: undefined, pulled: undefined })
    shownNow = ''
  }
  drawAll()
  // The keyboard goes on from where the button was that led here.
  if (arrives) top.querySelector('h2')?.focus({ preventScroll: true })
}
