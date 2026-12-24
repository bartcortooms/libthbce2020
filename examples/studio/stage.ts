// The large picture: the chosen figure seen as a year, as three days or as one hour. The sum under it leads to the
// figure, and the band of the year under both says when.
import { el, fill, h, tooltip } from './dom.ts'
import { L } from './i18n.ts'
import { ahead, backToShown, change, go, houseBefore, reference, retry, shown, stale, state } from './store.ts'
import { backTo } from './houses.ts'
import { beforeNote } from './before-after.ts'
import { changeOver } from './changed.ts'
import { caveats } from './changes.ts'
import { drawnEnd } from './ends.ts'
import { asOne, available, figuresOf, judges, mains, names, tightest } from './figures.ts'
import { jumps } from './jumps.ts'
import { threeDays } from './picture-days.ts'
import { oneHour } from './picture-hour.ts'
import { leave, yearOfEnergy, yearOfHeat, yearOfNeed } from './picture-year.ts'
import { fitFirstScreen, forgetWords } from './first-screen.ts'
import { ownForm } from './own-form.ts'
import { drawPlan } from './plan-editor.ts'
import { whyNodes } from './reasons.ts'
import { endReplay } from './replay.ts'
import { breadth, isNarrow, phone } from './screen.ts'
import { studyLead, studyOnScreen, studyPicture, whosePicture } from './study.ts'
import { adds } from './sum.ts'
import { movedNote } from './uncounted.ts'
import { renderYear } from './year.ts'
import type { Unavailable } from './reasons.ts'
import type { Run } from './types.ts'

/** What stands in the place of a picture that cannot be drawn. */
function absent(run: Run) {
  const { name } = names()[state.fig]
  return h(
    'div.absent',
    h('h2', name + L(' : pas calculé pour cette maison', ': not calculated for this house')),
    whyNodes(run.report[state.fig] as Unavailable | undefined, run.shell),
    run.inputs.example === 'shell'
      ? h(
          'button.primary',
          { type: 'button', onclick: () => change({ example: 'rectangle' }) },
          L('Équiper cette maison', 'Give this house its equipment')
        )
      : null
  )
}
const chooseWeather = () =>
  h(
    'button.primary',
    { type: 'button', onclick: () => go({ sheet: 'weather' }) },
    L('Choisir vos années météo…', 'Choose your weather years…')
  )
const again = () => h('button.primary', { type: 'button', onclick: retry }, L('Réessayer', 'Try again'))
const waitingWords = () =>
  state.notice ||
  L(
    '8 760 heures, trois calculs : le premier demande quelques secondes.',
    '8,760 hours, three calculations: the first one takes a few seconds.'
  )

// The year under the picture stays where it is when the picture gives way to a shorter one.
let tallest = 0,
  tallestAt = 0
function steady(root: HTMLElement) {
  const width = root.clientWidth,
    narrow = isNarrow(),
    // Its year lies right under the picture of the year: no room is kept there for the pictures of a day.
    at = width + (state.near ? 0.5 : 0)
  if (at !== tallestAt || narrow) {
    tallest = 0
    tallestAt = at
  }
  root.style.minHeight = ''
  if (narrow) return
  // The year stands at the foot of the screen under every picture, also under one that leaves room.
  const strip = document.querySelector('.strip')?.getBoundingClientRect(),
    spare = strip ? innerHeight - scrollY - strip.bottom : 0
  tallest = Math.max(tallest, root.offsetHeight + Math.max(0, Math.floor(spare)))
  root.style.minHeight = tallest + 'px'
}

/** What the figure on screen judges stands over its picture: the tabs keep to the figures. */
function judgesHere() {
  const figures = shown() && figuresOf(shown()!.report),
    key = state.fig === 'cep' && figures && asOne(figures) ? tightest(figures, 'cep').key : state.fig
  return h('p.judgesHere', L('Le ', ''), h('b', names()[key].short), ' ', judges()[key].join(''), '.')
}
export function renderStage() {
  const root = el('image'),
    run = shown(),
    before = reference()
  endReplay()
  forgetWords()
  tooltip()
  el('stage').setAttribute('aria-labelledby', 'tab-' + state.fig)
  root.dataset.near = String(state.near)
  document.body.dataset.near = String(state.near)
  root.dataset.narrow = isNarrow() as unknown as string
  document.body.dataset.describing = String(state.describing)
  document.body.dataset.drawing = String(state.describing && state.drawing)
  if (state.describing && state.drawing) {
    leave()
    root.style.minHeight = ''
    drawPlan(root)
    return renderYear()
  }
  if (state.describing) {
    leave()
    const form = ownForm()
    root.style.minHeight = ''
    if (!form.isConnected) fill(root, form)
    return renderYear()
  }
  const study = studyOnScreen()
  if (study && state.fig !== 'bbio') {
    leave()
    fill(root, studyPicture(state.fig))
    steady(root)
    return renderYear()
  }
  if (!run) {
    fill(
      root,
      studyLead(),
      h(
        'div.absent.first',
        h(
          'h2',
          state.error
            ? L('La première année n’a pas pu être calculée', 'The first year could not be calculated')
            : state.notice
              ? L('Il manque un fichier météo', 'A weather file is missing')
              : L('L’année se calcule', 'The year is being calculated')
        ),
        h('p', state.error || waitingWords()),
        state.notice ? chooseWeather() : state.error ? again() : h('progress.unseen', { max: 1, value: state.progress })
      )
    )
    return renderYear()
  }
  if (!available(run, state.fig)) {
    leave()
    fill(root, changeOver(), absent(run))
    return renderYear(run)
  }
  if (state.near && state.hour === undefined) state.hour = jumps(run)[0][1]
  const narrow = isNarrow(),
    W = breadth(narrow),
    other = before && available(before, state.fig) ? before : undefined
  if (state.fig !== 'bbio' || state.near) leave()
  const parts: Node[] =
    state.near === 2
      ? oneHour(run, other, narrow, W)
      : state.near === 1
        ? threeDays(run, other, narrow, W)
        : { bbio: yearOfNeed, dh: yearOfHeat, cep: yearOfEnergy }[state.fig](run as never, other as never, narrow, W)
  if (narrow || study) {
    // Let the reader see the whole picture before the explanation on a small screen, and under the words of a study.
    const lead = (parts[0] as Element).querySelector('.stageHead p')
    if (lead) {
      lead.className = 'flowLead'
      parts.splice(2, 0, lead)
    }
    if (study) (parts[0] as Element).querySelector('h2')?.after(whosePicture())
  }
  const notes = [movedNote(), beforeNote()].filter(note => note !== null)
  ;(parts[0] as Element).querySelector('div')?.append(...notes)
  // What a difference also includes is said under the picture it is read in.
  const under = [
    ...(other ? caveats(other, run) : []),
    drawnEnd(run.inputs) || (other ? drawnEnd(other.inputs) : '')
  ].filter(Boolean)
  // On a computer it stands beside the title: a change leaves the picture where it is.
  const over = changeOver()
  if (over && !phone()) (parts[0] as Element).append(over)
  fill(
    root,
    judgesHere(),
    phone() ? over : null,
    studyLead(),
    parts,
    state.near ? adds(run) : null,
    under.length ? h('p.caveat', under.join(' ')) : null
  )
  renderYear(run, other)
  if (state.near || !fitFirstScreen(root)) steady(root)
}

let leaving: ReturnType<typeof setTimeout> | undefined, coming: ReturnType<typeof setTimeout> | undefined
/** A year that is there within this time changes the figures without a flicker. */
const patience = 500
/** Each figure is a calculation of its own: the line in its tab fills while it is made. See `.tab::after`. */
function showWork() {
  const { dataset } = document.body
  for (const key of mains) el('tabs').style.setProperty('--' + key, String(state.busy ? (state.done[key] ?? 0) : 1))
  if (state.busy) {
    clearTimeout(leaving)
    leaving = undefined
    if (dataset.work !== 'on') coming ??= setTimeout(renderSlow, patience)
    return
  }
  clearTimeout(coming)
  coming = undefined
  if (dataset.work === 'on') {
    dataset.work = 'done'
    leaving = setTimeout(() => delete dataset.work, 600)
  }
}
function renderSlow() {
  coming = undefined
  if (!state.busy) return
  document.body.dataset.work = 'on'
  renderBusy()
}
/** The strip over the picture while it does not match the settings beside it. */
export function renderBusy() {
  showWork()
  const root = el('busy'),
    late = stale(),
    known = Boolean(ahead())
  document.body.dataset.ahead = String(known)
  document.body.dataset.stale = String(late)
  document.body.dataset.pale = String(late && (!state.busy || document.body.dataset.work === 'on'))
  root.hidden = !late
  root.classList.toggle('still', !state.busy)
  if (!late) return root.replaceChildren()
  if (state.busy) {
    const picture = state.describing
        ? known
          ? ''
          : L('Les chiffres sont encore ceux d’avant.', 'The figures are still the previous ones.')
        : known
          ? L(
              'Les chiffres sont ceux de la nouvelle maison, l’image est encore celle d’avant.',
              'The figures are those of the new house, the picture is still the previous one.'
            )
          : L(
              'L’image et les chiffres sont encore ceux d’avant.',
              'The picture and figures are still the previous ones.'
            ),
      words = L('Calcul de l’année…', 'Calculating the year…')
    // Said once, and again when the figures come before the picture. The page shows it by what is pale.
    if (root.textContent === words + picture) return
    return fill(root, h('b', words), h('span', picture))
  }
  const earlier = houseBefore()
  fill(
    root,
    h(
      'b',
      { class: state.error ? 'bad' : '' },
      state.error
        ? L('Cette maison n’a pas pu être calculée', 'This house could not be calculated')
        : L('Il manque un fichier météo', 'A weather file is missing')
    ),
    h(
      'span',
      state.error || state.notice,
      ' ',
      L('L’image est celle de la maison d’avant.', 'The picture is that of the previous house.')
    ),
    state.notice
      ? h('button.link', { type: 'button', onclick: () => go({ sheet: 'weather' }) }, L('Choisir…', 'Choose…'))
      : null,
    h(
      'button.link',
      { type: 'button', onclick: backToShown },
      earlier ? backTo(earlier) : L('Revenir à la maison d’avant', 'Go back to the previous house')
    )
  )
}
