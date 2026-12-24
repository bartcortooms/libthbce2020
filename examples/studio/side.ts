// Beside the picture: the settings of the house, one of them with its choices, and the change on trial. On a phone they
// open as a sheet from the bottom bar, under the picture.
import { h, el, fill } from './dom.ts'
import { L } from './i18n.ts'
import { state, go, change, startOf } from './store.ts'
import { settingsOf } from './options.ts'
import { look } from './effects.ts'
import { mains } from './figures.ts'
import { contextRow, inOrder, keepOrder, leaveList, leverList } from './levers.ts'
import { panel } from './panel.ts'
import { accounts, renderNumbers } from './numbers.ts'
import { answerLine, attend, trialBrief, trialPanel } from './trial.ts'
import { studyOnScreen, studySide } from './study.ts'
import { alone, ownEntry } from './houses.ts'
import { changeBar } from './changed.ts'
import { ownSummary } from './own-form.ts'
import { rangeProbes } from './own-range.ts'
import { phone } from './screen.ts'
import type { Offered } from './options.ts'
import type { Inputs } from './types.ts'

const toDeclaration = (kind: string, words: string) =>
  h('button', { type: 'button', class: kind, onclick: () => go({ sheet: 'json' }) }, words)
const studyName = () => L('La maison de l’étude', 'The house of the study')
/** The visitor's own weather, and the way back to that of the page. */
const weatherNote = (inputs: Inputs) =>
  inputs.climate === 'csv'
    ? h(
        'p.fileNote',
        L('Météo : ', 'Weather: '),
        state.files.bc
          ? [L('votre fichier ', 'your file '), h('span.fileName', state.files.bc.name), '. ']
          : L('vos fichiers. ', 'your files. '),
        h('button.link', { type: 'button', onclick: () => go({ sheet: 'weather' }) }, L('Changer…', 'Change…')),
        ' · ',
        h(
          'button.link',
          { type: 'button', onclick: () => change({ climate: 'open' }) },
          L('Reprendre la météo fournie', 'Use the bundled weather again')
        )
      )
    : null
/** The house: what it stands in, then its settings. A house from a file has none, and says what can be asked of it. */
function house(root: HTMLElement) {
  const { inputs } = state,
    custom = inputs.example === 'custom',
    // Another type of house would take the place of the study: it is chosen on the visitor's own.
    study = studySide(
      [contextRow(inputs, ['example']), weatherNote(inputs)],
      toDeclaration('link block', L('Voir et modifier sa déclaration', 'See and edit its declaration'))
    )
  if (study) return h('section.house.ofStudy', study, ownEntry())
  const list = leverList(root)
  return h(
    'section.house',
    state.describing
      ? h(
          'p',
          L(
            'Les mêmes réglages qu’à côté des images. Ce que vous choisissez est retenu, le reste demeure supposé.',
            'The same settings as beside the pictures. What you choose here is decided, the rest stays assumed.'
          )
        )
      : inputs.example === 'mine'
        ? ownSummary()
        : null,
    // The place and the size of the visitor's house are asked beside its plan, and nowhere else.
    state.houses.length > 1 ? null : ownEntry(),
    contextRow(inputs, inputs.example === 'mine' ? ['zone', 'size'] : custom ? ['example'] : []),
    custom
      ? h(
          'p',
          L(
            'Elle vient d’un fichier : ses murs, ses fenêtres et ses équipements ne se règlent pas ici. ',
            'It comes from a file: its walls, windows and equipment cannot be set here. '
          ),
          inputs.climate === 'csv'
            ? ''
            : L(
                'Vous pouvez la placer sous un climat plus chaud, ou lire son bilan dans les images.',
                'You can put it under a warmer climate, or read its balance in the pictures.'
              )
        )
      : null,
    weatherNote(inputs),
    custom ? toDeclaration('second', L('Voir et modifier la déclaration', 'See and edit the declaration')) : null,
    list,
    state.houses.length > 1 && !state.describing ? ownEntry() : null
  )
}

let wasOpen = false,
  cameFrom = 0
/** The sheet of a phone opens and closes: the house stays in sight above it, and the page comes back to where it was. */
function turnSheet(root: HTMLElement, open: boolean, small: boolean) {
  if (open && !wasOpen) {
    requestAnimationFrame(() => (root.querySelector<HTMLElement>('.close') ?? root).focus({ preventScroll: true }))
    cameFrom = scrollY
    requestAnimationFrame(() => scrollTo(0, 0))
  }
  if (!open && wasOpen && small) requestAnimationFrame(() => scrollTo(0, cameFrom))
  wasOpen = open
  // An open sheet covers the bar, so the keyboard and a screen reader pass it by as well.
  el('foot').inert = open
}

/** What the scroll belongs to: a setting, or the list, and on a phone the answer over it. */
let last: { place: string; setting: string } | undefined,
  listAt = 0
/** A setting opens at its top, and the list comes back where it was left. */
function scrollFor(place: string, setting: string, at: number) {
  if (last && !last.setting && setting) listAt = at
  const to = last?.place === place ? at : last && !setting ? listAt : 0
  last = { place, setting }
  return to
}

let answered = ''
/** The answer takes room from the choices above it: the one that was just taken comes out from under it, once. */
function keepChoiceInSight(box: Element) {
  const { trial } = state,
    now = trial ? JSON.stringify([trial.setting, trial.to, trial.stage]) : ''
  if (now === answered) return
  answered = now
  const choice = trial && box.querySelector('.option[aria-checked="true"]')
  if (!choice) return
  const { top, bottom } = choice.getBoundingClientRect(),
    room = box.getBoundingClientRect()
  if (bottom > room.bottom) box.scrollTop += Math.min(bottom - room.bottom + 6, top - room.top)
  else if (top < room.top) box.scrollTop -= room.top - top + 6
}

/** What is seen is calculated first. The list of a computer is always there; that of a phone is likely to be asked for. */
function ask(setting: Offered | '') {
  if (!state.run) return
  const first = inOrder(state.fig)
  if (setting) look(startOf(setting), state.trial ? state : undefined, setting, first)
  // The headline judges every figure of a described house by all it can still be.
  else
    look(
      state,
      undefined,
      undefined,
      first,
      state.inputs.example === 'mine'
        ? [state.fig, ...mains.filter(key => key !== state.fig)].flatMap(fig => rangeProbes(state, fig))
        : []
    )
}

/** One companion at a time, for the same house and the same moment: what can be changed, or the calculation. */
export const companions = (kind = '') =>
  (
    [
      [
        'change',
        studyOnScreen()
          ? studyName()
          : state.describing
            ? L('Isolation et équipements', 'Insulation, equipment')
            : L('Changer la maison', 'Change the house')
      ],
      ['calc', L('Le calcul', 'Calculation')]
    ] as const
  ).map(([key, words]) =>
    h(
      'button' + kind,
      {
        type: 'button',
        'data-key': 'beside-' + key,
        'aria-pressed': String(state.beside === key),
        onclick: () =>
          go({
            beside: key,
            panel: state.trial && key === 'change' ? state.trial.setting : '',
            describing: state.describing && key === 'change',
            sheet: phone() ? 'house' : ''
          })
      },
      words
    )
  )
const shut = () => go(phone() ? { sheet: '', panel: '' } : { beside: '', panel: '' })
/** Beside the picture, or as a sheet over the foot of a phone. */
function place(small: boolean, open: boolean) {
  const root = el('aside')
  document.body.dataset.sheet = open ? 'house' : ''
  document.body.dataset.beside = small ? '' : state.beside
  root.hidden = small ? !open : !state.beside
  root.setAttribute(
    'aria-label',
    state.beside === 'calc' ? L('Le calcul', 'The calculation') : L('Réglages', 'Settings')
  )
  return root
}
const choice = (small: boolean) =>
  h(
    'div.companion',
    companions(),
    h(
      'button.close',
      { type: 'button', 'aria-label': L('Fermer', 'Close'), title: L('Fermer', 'Close'), onclick: shut },
      small ? L('Fermer', 'Close') : '✕'
    )
  )
/** The accounts, under the entry to the visitor's house. On a phone the bar at the foot has that entry. */
const accountsHere = (small: boolean) => [small || !alone() ? null : h('section.entryHere', ownEntry()), accounts]
/** What was changed, over the list and over the accounts. On a phone it stands over the picture, which stays in sight. */
const changesHere = (small: boolean, setting: string) => (small || setting ? null : changeBar())
export function renderSide() {
  const small = phone(),
    open = small && state.sheet === 'house',
    calc = state.beside === 'calc',
    root = place(small, open)
  if (state.panel && !settingsOf(state.inputs).includes(state.panel as Offered)) state.panel = ''
  const setting = (calc ? '' : state.panel) as Offered | '',
    // The sheet of a phone scrolls as a whole; beside the picture the settings scroll above the answer.
    scroller = () => (small ? root : (root.querySelector('.sideScroll') ?? root)),
    at = scroller().scrollTop
  if (setting) {
    leaveList()
    keepOrder(startOf(setting))
  }
  if (calc) renderNumbers()
  const answer = calc ? trialBrief() : trialPanel(),
    // On a phone the answer comes first in the sheet, over the other choices of its setting.
    over = open && answer ? (calc || state.trial?.setting === setting ? answer : waiting()) : null
  fill(
    root,
    choice(small),
    changesHere(small, setting),
    h('div.sideScroll', over, calc ? accountsHere(small) : setting ? panel(setting) : house(root)),
    open ? null : answer
  )
  attend()
  const shown = over === answer && state.trial?.to
  scroller().scrollTop = scrollFor(JSON.stringify([open, state.beside, setting, shown]), setting, at)
  if (!small && !calc) keepChoiceInSight(scroller())
  turnSheet(root, open, small)
  renderFoot()
  ask(setting)
}
/** The answer of a trial in one line, for the places that have room for no more. */
const answerWords = () => {
  const line = answerLine()
  return line
    ? [
        line.words + L(' : ', ': '),
        line.from ? line.from + ' → ' : null,
        line.to,
        h('small', L(' · garder ou annuler', ' · keep or cancel'))
      ]
    : L('Un changement est à l’essai', 'A change is on trial')
}
const toTrial = () => go({ sheet: 'house', beside: 'change', panel: state.trial!.setting })
/** On a phone the list has no room for the answer under it: the way back to it stands on top. */
const waiting = () => h('button.pending', { type: 'button', 'data-key': 'pending', onclick: toTrial }, answerWords())
/** The bar at the foot of a phone: the two companions and the visitor's own house, or the answer of a trial that waits for one. */
function renderFoot() {
  fill(
    el('foot'),
    state.trial
      ? h('button', { type: 'button', 'data-key': 'settings', onclick: toTrial }, answerWords())
      : [
          companions(),
          alone()
            ? h(
                'button',
                { type: 'button', 'data-key': 'own-entry', onclick: () => go({ sheet: 'own' }) },
                L('Votre maison', 'Your house')
              )
            : null
        ]
  )
}
