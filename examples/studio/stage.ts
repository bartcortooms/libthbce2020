// The large picture: the chosen figure seen as a year, as three days or as one hour. The sum under it leads to the
// figure, and the band of the year under both says when.
import { el, fill, h, tooltip } from './dom.ts'
import { L } from './i18n.ts'
import { ahead, backToShown, change, go, houseBefore, reference, shown, stale, state } from './store.ts'
import { backTo } from './houses.ts'
import { attend, belowAnswer } from './asking.ts'
import { caveats } from './changes.ts'
import { available, names } from './figures.ts'
import { jumps, standIn } from './jumps.ts'
import { threeDays } from './picture-days.ts'
import { oneHour } from './picture-hour.ts'
import { leave, yearOfEnergy, yearOfHeat, yearOfNeed } from './picture-year.ts'
import { ranking } from './rank.ts'
import { whyNodes } from './reasons.ts'
import { endReplay } from './replay.ts'
import { breadth, isNarrow } from './screen.ts'
import { adds } from './sum.ts'
import { renderYear } from './year.ts'
import type { Unavailable } from './reasons.ts'
import type { Figure, Run } from './types.ts'

/** What stands in the place of a picture that cannot be drawn. */
function absent(run: Run) {
  const { name } = names()[state.fig as Figure]
  return h(
    'div.absent',
    h('h2', name + L(' : pas calculé pour cette maison', ': not calculated for this house')),
    whyNodes(run.report[state.fig as Figure] as Unavailable | undefined, run.shell),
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
    narrow = isNarrow()
  if (width !== tallestAt || narrow) {
    tallest = 0
    tallestAt = width
  }
  root.style.minHeight = ''
  if (narrow || state.fig === 'what') return
  tallest = Math.max(tallest, root.offsetHeight)
  root.style.minHeight = tallest + 'px'
}

export function renderStage() {
  const root = el('image'),
    run = shown(),
    before = reference()
  endReplay()
  tooltip()
  el('stage').setAttribute('aria-labelledby', 'tab-' + state.fig)
  root.dataset.narrow = isNarrow() as unknown as string
  root.dataset.near = String(state.near)
  if (state.fig === 'what') {
    leave()
    fill(root, ranking(isNarrow()))
    steady(root)
    return renderYear()
  }
  if (!run) {
    fill(
      root,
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
        state.notice ? chooseWeather() : state.error ? null : h('progress', { max: 1, value: state.progress })
      )
    )
    return renderYear()
  }
  if (!available(run, state.fig)) {
    leave()
    fill(root, absent(run))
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
  if (narrow) {
    const rest = belowAnswer()
    if (rest) parts.splice(2, 0, rest)
  }
  if (narrow && !(state.near && standIn())) {
    // Let the reader see the whole picture before the explanation on a small screen. That the day is another one is said first.
    const lead = (parts[0] as Element).querySelector('.stageHead p')
    if (lead) {
      lead.className = 'flowLead'
      parts.splice(2, 0, lead)
    }
  }
  // What a difference also includes is said under the picture it is read in.
  const notes = other ? caveats(other, run) : []
  fill(root, parts, state.near ? adds(run) : null, notes.length ? h('p.caveat', notes.join(' ')) : null)
  attend()
  steady(root)
  renderYear(run, other)
}

/** The strip over the picture while it does not match the settings beside it. */
export function renderBusy() {
  const root = el('busy'),
    late = stale(),
    known = Boolean(ahead())
  document.body.dataset.ahead = String(known)
  document.body.dataset.stale = String(late)
  root.hidden = !late
  root.classList.toggle('still', !state.busy)
  if (!late) return root.replaceChildren()
  if (state.busy) {
    const bar = root.querySelector('progress'),
      picture = known
        ? L(
            'Les chiffres sont ceux de la nouvelle maison, l’image est encore celle d’avant.',
            'The figures are those of the new house, the picture is still the previous one.'
          )
        : L(
            'L’image et les chiffres sont encore ceux d’avant.',
            'The picture and figures are still the previous ones.'
          ),
      words = L('Calcul de l’année…', 'Calculating the year…') + (state.phase ? ' ' + state.phase : '')
    if (bar) {
      bar.value = state.progress
      root.querySelector('b')!.textContent = words
      root.querySelector('span')!.textContent = picture
      return
    }
    return fill(root, h('b', words), h('span', picture), h('progress', { max: 1, value: state.progress }))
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
      earlier ? backTo(earlier) : L('Revenir à cette maison', 'Go back to that house')
    )
  )
}
