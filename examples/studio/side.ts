// Beside the picture: the settings of the house, one of them with its choices, and the change on trial. On a phone they
// open as a sheet from the bottom bar, under the picture.
import { h, el, fill } from './dom.ts'
import { L } from './i18n.ts'
import { state, go, change, onScreen, startOf } from './store.ts'
import { settingsOf } from './options.ts'
import { look } from './effects.ts'
import { contextRow, inOrder, keepOrder, leaveList, leverList } from './levers.ts'
import { panel } from './panel.ts'
import { answerLine, attend, trialPanel } from './trial.ts'
import { studyOnScreen, studySide } from './study.ts'
import { describeButton, ownForm, ownSummary } from './own-form.ts'
import { rangeProbes } from './own-range.ts'
import { phone } from './screen.ts'
import type { Offered } from './options.ts'
import type { Inputs } from './types.ts'

const toDeclaration = (kind: string, words: string) =>
  h('button', { type: 'button', class: kind, onclick: () => go({ sheet: 'json' }) }, words)
const studyName = () => L('La maison de l’étude', 'The house of the study')
/** The way in for someone who has received a study. It leads to the sheet that says which file, and has an example. */
const studyButton = (kind = 'second.wide') =>
  h(
    `button.${kind}`,
    { type: 'button', 'data-key': 'study', onclick: () => go({ sheet: 'open', panel: '' }) },
    L('J’ai une étude', 'I have a study')
  )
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
  if (study) return h('section.house.ofStudy', h('h2', studyName()), study)
  const list = leverList(root)
  return h(
    'section.house',
    h('h2', L('Changer la maison', 'Change the house')),
    inputs.example === 'mine' ? ownSummary() : h('div.ways', describeButton(), studyButton()),
    contextRow(inputs),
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
    list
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
function ask(setting: Offered | 'own' | '') {
  if (!state.run) return
  const first = inOrder(state.fig)
  if (setting && setting !== 'own') look(startOf(setting), state.trial ? state : undefined, setting, first)
  else look(state, undefined, undefined, first, state.inputs.example === 'mine' ? rangeProbes(state, state.fig) : [])
}

const contentOf = (setting: Offered | 'own' | '', root: HTMLElement) =>
  setting === 'own' ? ownForm() : setting ? panel(setting) : house(root)
/** The questions stay where they are while only the range moves: a field taken out and put back loses the keyboard. */
function furnish(root: HTMLElement, body: HTMLElement, over: HTMLElement | null, answer: HTMLElement | null) {
  if (body.isConnected && !over && !answer && !root.querySelector('.trial, .pending')) return
  fill(
    root,
    h('button.close', { type: 'button', onclick: () => go({ sheet: '', panel: '' }) }, L('Fermer', 'Close')),
    h('div.sideScroll', over, body),
    answer
  )
}
export function renderSide() {
  const small = phone(),
    open = small && state.sheet === 'house',
    root = el('aside')
  document.body.dataset.sheet = open ? 'house' : ''
  const describing = state.panel === 'own' && state.inputs.example === 'mine'
  if (state.panel && !describing && !settingsOf(state.inputs).includes(state.panel as Offered)) state.panel = ''
  const setting = state.panel as Offered | 'own' | '',
    // The sheet of a phone scrolls as a whole; beside the picture the settings scroll above the answer.
    scroller = () => (small ? root : (root.querySelector('.sideScroll') ?? root)),
    at = scroller().scrollTop
  root.hidden = small && !open
  root.setAttribute('aria-label', L('Réglages', 'Settings'))
  if (setting && setting !== 'own') {
    leaveList()
    keepOrder(startOf(setting))
  }
  const answer = trialPanel(),
    // On a phone the answer comes first in the sheet, over the other choices of its setting.
    over = open && answer ? (state.trial?.setting === setting ? answer : waiting()) : null
  furnish(root, contentOf(setting, root), over, open ? null : answer)
  attend()
  const shown = over === answer && state.trial?.to
  scroller().scrollTop = scrollFor(JSON.stringify([open, setting, shown]), setting, at)
  if (!small) keepChoiceInSight(scroller())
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
const toTrial = () => go({ sheet: 'house', panel: state.trial!.setting })
/** On a phone the list has no room for the answer under it: the way back to it stands on top. */
const waiting = () => h('button.pending', { type: 'button', 'data-key': 'pending', onclick: toTrial }, answerWords())
/** The bar at the foot of a phone: the way to the settings, or to the answer of a trial that waits for one. */
function renderFoot() {
  const study = studyOnScreen()
  fill(
    el('foot'),
    h(
      'button',
      {
        type: 'button',
        'data-key': 'settings',
        onclick: state.trial ? toTrial : () => go({ sheet: 'house', panel: '' })
      },
      state.trial ? answerWords() : study ? studyName() : L('Changer la maison', 'Change the house')
    ),
    // On the first screen of a phone it is the only word about a study.
    state.trial || onScreen().origin !== 'own' ? null : studyButton('second')
  )
}
