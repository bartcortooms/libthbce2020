// The plan editor, in the place of the questions about the visitor's house. It draws and changes the same description:
// see plan-own.ts. The three figures above it follow, by the same calculation as for the form.
import { isExample } from './example-house.ts'
import { h as make, s } from './dom.ts'
import { drawn, h, show } from './live.ts'
import { L, language } from './i18n.ts'
import { go, state } from './store.ts'
import { write } from './own.ts'
import { openingsOf } from './plan-house.ts'
import { fromFile } from './plan-import-brief.ts'
import { putLengths } from './plan-lengths.ts'
import { panel } from './plan-panel.ts'
import { listen } from './plan-pull.ts'
import { drawSheet, fitFrame } from './plan-sheet.ts'
import { canRedo, canUndo, desk, goTo, redo, seen, undo } from './plan-state.ts'
import { gaveWay, greyWords, viewOf } from './own-form.ts'
import { phone } from './screen.ts'

const svg = s('svg.planDrawing', { role: 'group' }),
  lengths = make('div.planLengths'),
  sheet = make('div.planSheet', svg, lengths),
  top = make('div.ownHead'),
  bar = make('div.planBar'),
  hint = make('p.planHint', { role: 'status' }),
  view = make('div.planView'),
  side = make('div.planSide'),
  node = make('section.planEditor', top, make('div.planMain', bar, sheet, hint), make('div.planBeside', view, side))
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
  show(
    top,
    h(
      'h2',
      { tabIndex: -1 },
      isExample(state.inputs)
        ? L('Le plan de l’exemple', 'The plan of the example')
        : L('Le plan de votre maison', 'The plan of your house')
    ),
    h(
      'p',
      fromFile()
        ? L(
            'Il part de votre fichier. En gris : ce qui est supposé.',
            'It starts from your file. In grey: what is assumed.'
          )
        : isExample(state.inputs)
          ? L('Tout peut être changé.', 'Everything can be changed.')
          : L(
              'Il part de vos réponses. En gris : ce qui est supposé.',
              'It starts from your answers. In grey: what is assumed.'
            )
    ),
    state.variant === undefined
      ? null
      : h(
          'p.ofVariant',
          L(
            'Une variante est à l’écran : son plan change, celui de la maison reste.',
            'A variant is on screen: its plan changes, that of the house stays.'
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
  const level = (up: boolean, text: string) =>
      h(
        'button',
        {
          type: 'button',
          'data-key': up ? 'plan-upstairs' : 'plan-downstairs',
          'aria-pressed': String(desk.upstairs === up),
          disabled: Boolean(desk.walk),
          onclick: () => goTo({ upstairs: up, chosen: undefined })
        },
        text
      ),
    step = (text: string, key: string, can: boolean, act: () => void) =>
      h('button.link', { type: 'button', 'data-key': 'plan-' + key, disabled: !can, onclick: act }, text)
  show(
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
function hintNow(): { text: string; bad?: boolean } {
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
  const doorless =
    !desk.upstairs && !openingsOf(plan).some(({ opening: { kind, level } }) => kind === 'door' && level !== 'slopes')
  if (doorless)
    return {
      text: L(
        'Pas de porte sur le plan : une porte d’entrée courante est comptée.',
        'No door on the plan: a common entrance door is counted.'
      )
    }
  if (desk.part)
    return {
      text:
        desk.pulled && desk.said
          ? desk.said
          : L(
              'Tirez la partie marquée. Ses deux bouts glissent le long du mur.',
              'Pull the marked part. Its two ends slide along the wall.'
            )
    }
  return { text: L('Tapez une longueur ou tirez un mur.', 'Type a length or pull a wall.') }
}
let shownNow = ''
function drawAll(pulling = false) {
  const { clientWidth: W, clientHeight: H } = sheet,
    { described, plan } = seen(),
    // The plan is there before anything on it is changed: what it has in grey is grey in the small house too.
    house = { ...described, plan },
    { inputs } = state,
    sketch = JSON.stringify([
      write(described.own),
      inputs.shutters,
      inputs.wallColour,
      inputs.roofColour,
      language(),
      phone()
    ]),
    now = JSON.stringify([sketch, desk, W, H])
  // New figures draw the page again: the plan stays under the pointer when it did not change.
  if (pulling || now !== shownNow) {
    if (!pulling) fitFrame(W, H)
    svg.setAttribute('aria-label', L('Plan de la maison, vu de dessus', 'Plan of the house, seen from above'))
    drawSheet(svg)
    putLengths(lengths)
  }
  shownNow = pulling ? '' : now
  const { text, bad } = hintNow()
  hint.classList.toggle('bad', Boolean(bad))
  hint.textContent = text
  node.classList.toggle('walking', Boolean(desk.walk))
  show(
    view,
    drawn(sketch, () => viewOf(house, inputs)),
    // The line under the title says what grey is. On a phone the small house stands a screen or more below it.
    phone() ? greyWords(house) : null
  )
  if (pulling) return
  drawTop()
  show(side, panel())
}
/** Puts the editor in `root`, or draws it again where it stands. */
export function drawPlan(root: HTMLElement) {
  const arrives = !node.isConnected
  if (arrives) {
    root.replaceChildren(node)
    Object.assign(desk, { chosen: undefined, walk: undefined, refused: undefined, pulled: undefined })
    shownNow = ''
  }
  drawAll()
  // The keyboard goes on from where the button was that led here.
  if (arrives) top.querySelector('h2')?.focus({ preventScroll: true })
}
