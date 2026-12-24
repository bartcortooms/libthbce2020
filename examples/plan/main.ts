// PROTOTYPE of a plan editor for « Décrire ma maison », to be judged and not merged. See the head of house.ts.
import { el, fill, h, s } from '../studio/dom.ts'
import { setLanguage } from '../studio/i18n.ts'
import { bbioOf, halt, insideAreas, type Bbio } from './calc.ts'
import { drawPlan, listen, onChosen } from './draw.ts'
import { floorsOf, gapsOf, glassOf, known, trouble, type House } from './house.ts'
import { beginWalk, panel } from './panel.ts'
import { canRedo, canUndo, go, house, onChange, redo, state, undo, type Tab } from './state.ts'
import { houseView, viewNotes } from './view.ts'

setLanguage('fr')
const svg = s('svg.pl-plan', { role: 'group', 'aria-label': 'Plan de la maison, vu de dessus' }),
  fields = h('div.pl-dims'),
  view = houseView({
    house,
    chosen: () => (state.chosen && 'id' in state.chosen ? keyOf(state.chosen) : state.chosen?.kind),
    choose: key => {
      if (state.walk) return
      const [level, wall] = key.split(':'),
        now = house()
      if (key === 'garage') return go({ tab: 'ground', chosen: { kind: 'garage' } })
      if (key.startsWith('roof')) return go({ tab: 'roof', chosen: undefined })
      if (now.roof.windows.some(({ id }) => id === key))
        return go({ tab: 'roof', chosen: { kind: 'roofWindow', id: key } })
      if (wall) return go({ tab: level === 'u' ? 'upper' : 'ground', chosen: { kind: 'wall', id: wall } })
      const upstairs = now.upper?.floor.openings.some(({ id }) => id === key)
      if (upstairs || now.ground.openings.some(({ id }) => id === key))
        go({ tab: upstairs ? 'upper' : 'ground', chosen: { kind: 'opening', id: key } })
    }
  })
const keyOf = ({ kind, id }: { kind: string; id: string }) =>
  kind === 'wall' ? (state.tab === 'upper' ? 'u:' : 'g:') + id : id

// ---- Bbio, for the houses that the library knows
let result: { name: string; bbio?: Bbio; failed?: boolean } | undefined,
  asked = '',
  timer = 0
const calculated = (now: House): House =>
  state.without ? ({ ...now, garage: undefined, roof: { ...now.roof, windows: [] } } as unknown as House) : now
function reckon(now: House) {
  const name = JSON.stringify([calculated(now).ground, now.upper, calculated(now).roof, now.front])
  if (name === asked) return
  asked = name
  clearTimeout(timer)
  halt()
  timer = window.setTimeout(async () => {
    try {
      const bbio = await bbioOf(calculated(now))
      if (asked !== name) return
      result = { name, bbio }
    } catch (error) {
      if (asked !== name) return
      console.warn('Bbio:', (error as Error).message)
      result = { name, failed: true }
    }
    figures()
  }, 500)
}
function bbioCell(now: House) {
  const cell = (value: string, note: unknown, kind = '') =>
      h('div.pl-figure.wide', h('span', 'Bbio'), h('b', { class: kind }, value), h('small', note as string)),
    gaps = gapsOf(now),
    left = gaps.filter(({ without }) => !(without && state.without)),
    wrong = floorsOf(now).flatMap(floor =>
      floor.openings.flatMap(
        opening =>
          trouble(state.without ? ({ ...now, garage: undefined } as unknown as House) : now, floor, opening) ?? []
      )
    )
  const leave = (words: string, without: boolean) =>
    h('button.link', { type: 'button', 'data-key': 'without', onclick: () => go({ without }) }, words)
  const names = gaps
    .filter(({ without }) => without)
    .map(({ without }) => (without === 'garage' ? 'le garage' : 'les fenêtres de toit'))
    .join(' ni ')
  const stop = (value: string, note: unknown) => {
    asked = ''
    clearTimeout(timer)
    halt()
    return cell(value, note)
  }
  if (left.length)
    return stop('–', [
      `Pas encore calculable avec ${left.map(({ what }) => what).join(', ni avec ')}. `,
      left.every(({ without }) => without) ? leave('Calculer sans ' + names, true) : null
    ])
  if (wrong.length) return stop('–', 'À corriger d’abord : ' + wrong[0].charAt(0).toLowerCase() + wrong[0].slice(1))
  if (!glassOf(now)) return stop('–', 'Posez d’abord les fenêtres.')
  reckon(now)
  const fresh = result?.name === asked,
    what = gaps.length
      ? ['Maison sans ', names, '. ', leave('Avec', false)]
      : 'Isolation, équipements et climat de Tours supposés.'
  if (fresh && result!.failed) return cell('–', 'Le calcul refuse cette maison. Vérifiez ses ouvertures.')
  if (!result?.bbio) return cell('…', 'Calcul de l’année en cours.')
  const { value, most } = result.bbio
  return cell(
    value.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    [
      fresh ? `plafond ${most.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}. ` : 'Nouveau calcul en cours. ',
      fresh ? what : null
    ],
    fresh ? '' : 'stale'
  )
}
function figures() {
  const now = house(),
    whole = (value: number, digits = 0) =>
      value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + ' m²',
    areas = insideAreas(now)
  if (state.walk) return fill(el('pl-figures'))
  fill(
    el('pl-figures'),
    h(
      'div.pl-figure',
      h('span', 'Sol, à l’intérieur'),
      h('b', whole(areas.reduce((sum, value) => sum + value, 0))),
      h('small', areas.length > 1 ? areas.map(value => whole(value)).join(' + ') : '')
    ),
    h('div.pl-figure', h('span', 'Vitrages'), h('b', whole(glassOf(now), 1)), h('small', 'portes non comptées')),
    state.pulled ? pending() : bbioCell(now)
  )
}
/** While a wall is being pulled nothing is calculated. */
const pending = () => {
  const old = el('pl-figures').querySelector('.wide')
  old?.querySelector('b')?.classList.add('stale')
  return old
}

// ---- The page
function bar() {
  const now = house(),
    tab = (key: Tab, words: string) =>
      h(
        'button',
        {
          type: 'button',
          'data-key': 'tab-' + key,
          'aria-pressed': String(state.tab === key),
          disabled: Boolean(state.walk),
          onclick: () => go({ tab: key, chosen: undefined })
        },
        words
      )
  fill(
    el('pl-bar'),
    h(
      'div.seg',
      { role: 'group', 'aria-label': 'Niveau du plan' },
      tab('ground', 'Rez-de-chaussée'),
      tab('upper', now.upper ? 'Étage' : '+ Étage'),
      tab('roof', 'Toit')
    ),
    h(
      'div.pl-undo',
      h('button.link', { type: 'button', 'data-key': 'undo', disabled: !canUndo(), onclick: undo }, 'Annuler'),
      h('button.link', { type: 'button', 'data-key': 'redo', disabled: !canRedo(), onclick: redo }, 'Rétablir')
    )
  )
}
function hint() {
  const now = house(),
    wrong = state.walk
      ? undefined
      : floorsOf(now).flatMap(floor => floor.openings.flatMap(item => trouble(now, floor, item) ?? []))[0],
    guess = floorsOf(now).some(floor => known(floor).includes(false) || floor.openings.some(({ assumed }) => assumed)),
    words = state.refused
      ? state.refused
      : state.walk
        ? state.walk.legs.length > 1
          ? 'En tirets : ce qu’il reste pour revenir au départ.'
          : ''
        : wrong
          ? 'Une ouverture à revoir, en rouge : ' + wrong.charAt(0).toLowerCase() + wrong.slice(1)
          : state.tab === 'roof' || (state.tab === 'upper' && !now.upper)
            ? ''
            : guess
              ? 'Tapez une longueur ou tirez un mur. En gris : supposé.'
              : 'Tapez une longueur ou tirez un mur.'
  el('pl-hint').className = state.refused || wrong ? 'bad' : ''
  el('pl-hint').textContent = words
}
let sketched = ''
function draw() {
  bar()
  drawPlan(el('pl-sheet'), svg, fields)
  hint()
  figures()
  if (!state.pulled) fill(el('pl-panel'), ...panel())
  const now = JSON.stringify([house(), state.chosen, state.tab])
  document.body.classList.toggle('walking', Boolean(state.walk))
  if (now === sketched) return
  sketched = now
  view.draw()
  el('pl-notes').textContent = viewNotes(house()).join(' ')
}
/** Drawn after the event, so that a field left with the tab key has already handed the cursor on. */
let waiting = false
const soon = () => {
  if (waiting) return
  waiting = true
  setTimeout(() => {
    waiting = false
    draw()
  })
}
onChange(soon)
onChosen(soon)
el('pl-sheet').append(svg, fields)
el('pl-view').prepend(view.svg)
listen(svg, soon)
addEventListener('keydown', event => {
  const typing = event.target instanceof HTMLInputElement
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !typing) {
    event.preventDefault()
    ;(event.shiftKey ? redo : undo)()
  }
  if (event.key === 'Escape' && !typing && state.chosen) go({ chosen: undefined })
})
new ResizeObserver(draw).observe(el('pl-sheet'))
void document.fonts?.ready.then(draw)
if (location.hash === '#tour') beginWalk()
draw()
