// Beside the picture: the settings of the house, one of them with its choices, and the change on trial. On a phone they
// open as a sheet from the bottom bar, under the picture.
import { heldWithoutHomes, holdsNoHomes } from './offices.ts'
import { comparedOf } from './use-words.ts'
import { wholeOf } from './home-words.ts'
import { isExample } from './example-house.ts'
import { changesFoot, changesProbes } from './each-change-door.ts'
import { el } from './dom.ts'
import { h, show } from './live.ts'
import { cross, fold } from './controls.ts'
import { L, fixed, n, upper } from './i18n.ts'
import { state, go, change, startOf } from './store.ts'
import { settingsOf, titles } from './options.ts'
import { look } from './effects.ts'
import { mains } from './figures.ts'
import { contextRow, inOrder, keepOrder, leaveList, leverList } from './levers.ts'
import { backToList, panel } from './panel.ts'
import { answerLine, attend, trialPanel, whyHere } from './trial.ts'
import { studyOnScreen, studySide } from './study.ts'
import { changeList } from './changed.ts'
import { canVary } from './variant-acts.ts'
import { tabProbes } from './variant-bar.ts'
import { columnsNow, comparisonProbes } from './comparison.ts'
import { isEstimate, ownSummary, planActs } from './own-form.ts'
import { exampleChange } from './example-change.ts'
import { answerGain, gainProbes } from './answer-gain.ts'
import { rangeProbes } from './own-range.ts'
import { phone } from './screen.ts'
import { sideProbes } from './side-reason.ts'
import { addressOf } from './pieces.ts'
import { useNames, useOf } from './uses.ts'
import type { Offered } from './options.ts'
import { building, tank } from './office-values.ts'
import { isDeclaration, isDescribed, isOffices } from './house-kind.ts'
import type { Inputs } from './types.ts'

const toDeclaration = (kind: string, words: string) =>
  h('button', { type: 'button', class: kind, onclick: () => go({ sheet: 'json' }) }, words)
const studyName = () => {
  const declaration = studyOnScreen()?.study.last.declaration,
    { the } = wholeOf(declaration),
    use = useOf(declaration)
  return use ? useNames(use).inStudy : upper(the) + L(' de l’étude', ' of the study')
}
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
/** What no setting of described offices asks. */
const assumedOfOffices = () =>
  fold('office-assumed', L('Ce qui est supposé', 'What is assumed'), () => [
    h(
      'p',
      L(
        `Une étanchéité à l’air mesurée de ${fixed(building.q4PaSurf, 1)} m³/(h·m²) ; sans mesure, la méthode prend ${n(building.q4Unmeasured, 1)}. Les parts de la méthode pour les bureaux, les salles de réunion, les circulations et les sanitaires. Une construction d’inertie moyenne, et l’eau chaude d’un petit ballon électrique pour ${tank.forM2} m².`,
        `An airtightness of ${fixed(building.q4PaSurf, 1)} m³/(h·m²), measured; without a measurement the method takes ${n(building.q4Unmeasured, 1)}. The shares of the method for offices, meeting rooms, corridors and toilets. A construction of medium weight, and hot water from one small electric tank for ${tank.forM2} m².`
      )
    ),
    h(
      'p',
      L(
        'Les choix sont des valeurs courantes de bureaux neufs, pas ceux d’un vrai bâtiment.',
        'The choices are usual values of new offices, not those of a real building.'
      )
    )
  ])
/** The house: what it stands in, then its settings. A house from a file has none, and says what can be asked of it. */
function house(root: HTMLElement) {
  const { inputs } = state,
    custom = isDeclaration(inputs),
    // Another type of house would take the place of the study: it is chosen on the visitor's own.
    study = studySide(
      [contextRow(inputs, ['example']), weatherNote(inputs)],
      toDeclaration('link block', L('Voir et modifier sa déclaration', 'See and edit its declaration'))
    )
  if (study) return h('section.house.ofStudy', study)
  const list = leverList(root)
  return h(
    'section.house',
    state.describing
      ? h(
          'p',
          isExample(inputs)
            ? L('Les mêmes réglages qu’à côté des images.', 'The same settings as beside the pictures.')
            : L(
                'Les mêmes réglages qu’à côté des images. Ce que vous choisissez est retenu, le reste demeure supposé.',
                'The same settings as beside the pictures. What you choose here is decided, the rest stays assumed.'
              )
        )
      : isDescribed(inputs) && !isExample(inputs)
        ? ownSummary()
        : null,
    exampleChange(),
    isDescribed(inputs) && !state.describing ? planActs() : null,
    // The place and the size of the visitor's house are asked beside its plan, and nowhere else.
    contextRow(
      inputs,
      isExample(inputs) ? ['size'] : isDescribed(inputs) ? ['zone', 'size'] : custom ? ['example'] : []
    ),
    custom
      ? h(
          'p',
          L(
            'Ce fichier est une déclaration, écrite pour le calcul : ses murs, ses fenêtres et ses équipements ne se règlent pas ici. Une maison décrite dans l’Atelier, puis enregistrée, se modifie entièrement. ',
            'This file is a declaration, written for the calculation: its walls, windows and equipment cannot be set here. A house described in the Atelier and then saved can be changed in full. '
          ),
          inputs.climate === 'csv'
            ? ''
            : holdsNoHomes(inputs)
              ? L(
                  'Vous pouvez placer ce bâtiment sous un climat plus chaud, ou lire son bilan dans les images.',
                  'You can put this building under a warmer climate, or read its balance in the pictures.'
                )
              : L(
                  'Vous pouvez placer celle-ci sous un climat plus chaud, ou lire son bilan dans les images.',
                  'You can put this one under a warmer climate, or read its balance in the pictures.'
                )
        )
      : null,
    // A study says it beside its figures.
    holdsNoHomes(inputs) ? h('p', comparedOf(heldWithoutHomes(inputs), 'bbio')?.few) : null,
    weatherNote(inputs),
    custom ? toDeclaration('second', L('Voir et modifier la déclaration', 'See and edit the declaration')) : null,
    list,
    isOffices(inputs) ? assumedOfOffices() : null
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
function scrollFor(scroller: Element, place: string, setting: string, at: number) {
  if (last?.place === place) return
  if (last && !last.setting && setting) listAt = at
  scroller.scrollTop = last && !setting ? listAt : 0
  last = { place, setting }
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
  const { top } = choice.getBoundingClientRect(),
    // The reason under it belongs to it.
    { bottom } = (choice.parentElement!.querySelector('.whyHere') ?? choice).getBoundingClientRect(),
    room = box.getBoundingClientRect()
  if (bottom > room.bottom) box.scrollTop += Math.min(bottom - room.bottom + 6, top - room.top)
  else if (top < room.top) box.scrollTop -= room.top - top + 6
}

/** What is seen is calculated first. The list of a computer is always there; that of a phone is likely to be asked for. */
function ask(setting: Offered | '') {
  if (!state.run) return
  const first = inOrder(state.fig)
  // The table is on screen as a whole: its years come before those behind the list.
  if (state.comparing) return look(state, undefined, setting || undefined, first, [], comparisonProbes(columnsNow()))
  const { inputs, files } = startOf('wallSide'),
    tried = state.trial?.setting === 'wallSide' ? state.trial.to : undefined,
    seen = [...changesProbes(), ...tabProbes(), ...(setting === 'wallSide' ? sideProbes(inputs, files, tried) : [])]
  if (setting) look(startOf(setting), state.trial ? state : undefined, setting, first, gainProbes(), seen)
  // The headline judges every figure of a described house by all it can still be.
  else
    look(
      state,
      undefined,
      undefined,
      first,
      isEstimate(state.inputs)
        ? [state.fig, ...mains.filter(key => key !== state.fig)].flatMap(fig => rangeProbes(state, fig))
        : [],
      seen
    )
}

const settingsName = () =>
  studyOnScreen()
    ? studyName()
    : state.broken !== undefined
      ? L('La variante', 'The variant')
      : state.describing
        ? L('Isolation et équipements', 'Insulation, equipment')
        : L('Essayer un changement', 'Try a change')
/** The way to the settings of a phone. */
const toSettings = () =>
  h(
    'button',
    {
      type: 'button',
      'data-key': 'settings',
      onclick: () => go({ panel: state.trial?.setting ?? '', sheet: 'house' })
    },
    settingsName()
  )
const shut = () => go({ sheet: '', panel: '' })
/** Beside the picture, or as a sheet over the foot of a phone. */
function place(small: boolean, open: boolean) {
  const root = el('aside')
  document.body.dataset.sheet = open ? 'house' : ''
  // The list takes the room under the figures; a setting leaves the picture in sight.
  root.classList.toggle('whole', open && !state.panel)
  if (open) root.style.setProperty('--tabs', el('tabs').offsetHeight + 'px')
  root.hidden = small && !open
  root.setAttribute('aria-label', settingsName())
  return root
}
/** The name of what is open. On a phone a setting has one line for the way back, its name and the way out. */
const choice = (small: boolean, setting: Offered | '') =>
  h(
    'div.sideHead',
    small && setting ? [backToList('‹'), h('h2', titles(startOf(setting).inputs)[setting])] : h('h2', settingsName()),
    small ? cross(shut) : null
  )
/** What was changed, over the settings and their choices. */
const changesHere = (small: boolean) => (small && !canVary() ? null : changeList())
export function renderSide() {
  if (state.panel && !settingsOf(state.inputs).includes(state.panel as Offered)) state.panel = ''
  const small = phone(),
    open = small && state.sheet === 'house',
    root = place(small, open)
  const setting = state.panel as Offered | '',
    // The sheet of a phone scrolls as a whole; beside the picture the settings scroll above the answer.
    scroller = () => (small ? root : (root.querySelector('.sideScroll') ?? root)),
    at = scroller().scrollTop
  if (setting) {
    leaveList()
    keepOrder(startOf(setting))
  }
  // On a computer the answer stands over the picture that shows it. While a house is described there is none.
  const answer = small || state.describing ? trialPanel() : null,
    // On a phone the answer comes right under the choices of its setting, and over the list one line leads to it.
    here = open && state.trial?.setting === setting,
    over = open && answer && !here ? waiting() : null
  // Beside the picture what an answer brought stands where that of a change does, in sight while the choices scroll.
  const [first, under] = small ? [answerGain()] : [null, answerGain()]
  show(
    root,
    choice(small, setting),
    changesHere(small),
    first,
    // What does not go with the house any more has no settings: those of the house would not be about it.
    state.broken !== undefined
      ? null
      : h('div.sideScroll', over, setting ? panel(setting, here ? answer : null, whyHere()) : house(root)),
    open ? null : answer,
    under
  )
  attend()
  scrollFor(scroller(), JSON.stringify([open, setting, here && state.trial?.to]), setting, at)
  if (!small) keepChoiceInSight(scroller())
  turnSheet(root, open, small)
  renderFoot()
  show(el('source'), sourceLine())
  ask(setting)
}
/** The answer of a trial in one line, for the places that have room for no more. */
const answerWords = () => {
  const line = answerLine()
  return line
    ? [line.words + L(' : ', ': '), line.from ? line.from + ' → ' : null, line.to]
    : L('Le changement se calcule', 'The change is being calculated')
}
const toTrial = () => go({ sheet: 'house', panel: state.trial!.setting })
/** On a phone the list has no room for the answer under it: the way back to it stands on top. */
const waiting = () => h('button.pending', { type: 'button', 'data-key': 'pending', onclick: toTrial }, answerWords())
const repository = 'https://github.com/bartcortooms/libthbce2020'
const outside = (address: string, words: string) =>
  h('a.link', { href: address, target: '_blank', rel: 'noopener' }, words)
/** The last line of the page: where the code is, and where to say that something is wrong. */
const sourceLine = (offline = addressOf('offline')) => [
  h(
    'span',
    L('Projet open source : ', 'Open source project: '),
    outside(repository, L('code sur GitHub', 'code on GitHub'))
  ),
  outside(repository + '/issues', L('Signaler un problème', 'Report a problem')),
  offline ? h('a.link', { href: offline, download: '' }, L('Version hors ligne', 'Offline version')) : null
]
/** The bar at the foot of a phone: the settings, or the answer of a trial that waits for one. */
function renderFoot() {
  const ticked = changesFoot()
  show(
    el('foot'),
    ticked ??
      (state.trial
        ? h('button', { type: 'button', 'data-key': 'settings', onclick: toTrial }, answerWords())
        : [toSettings()])
  )
}
