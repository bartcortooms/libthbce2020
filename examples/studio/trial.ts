// A change on trial: what it is, perhaps a guess, then what it did to the figure on screen, why, in which steps, and
// whether to keep it. It stands with the settings and not over the picture, which stays where it is.
import { el, h } from './dom.ts'
import { L, n, rich } from './i18n.ts'
import { answer, giveBack, go, keepTrial, stale, state } from './store.ts'
import { causeOf } from './causes.ts'
import { fall } from './fall.ts'
import { available, digits, figuresOf, names, tightest } from './figures.ts'
import { figuresFor } from './results.ts'
import { jumps } from './jumps.ts'
import { direction } from './lessons.ts'
import { titles, wordsFor } from './options.ts'
import { phone } from './screen.ts'
import { skyOver } from './sky.ts'
import type { Child } from './dom.ts'
import type { Look } from './lessons.ts'
import type { Offered } from './options.ts'
import type { Figure, Figures, Guess, Run, Trial } from './types.ts'

/** The change in words: « Vitrage : double → triple ». A value set by hand has no word, so its number stands there. */
function changeOf({ setting, from, to }: Trial) {
  const key = setting as Offered,
    [a, b] = [wordsFor(key, from), wordsFor(key, to)],
    at = a[0] === b[0] ? 1 : 0
  return h('p.trialOf', titles(from)[key] + L(' : ', ': '), a[at], ' → ', h('b', b[at]))
}
/** The figures of the two houses, before their years are there if they are known. */
function pairOf({ from, to, origin, stage }: Trial, fig: Figure): (Figures | undefined)[] {
  const { files } = origin,
    known = (run: Run | undefined) => run && figuresOf(run.report)
  return [
    known(state.before) ?? figuresFor(from, files, fig),
    (stage === 'done' && !stale() ? known(state.run) : undefined) ?? figuresFor(to, files, fig)
  ]
}
const verdictOf = (fig: Figure, a: number, b: number) => {
  const { short } = names()[fig]
  return [
    L(`Le ${short} baisse`, `${short} falls`),
    L(`Le ${short} ne change presque pas`, `${short} hardly changes`),
    L(`Le ${short} monte`, `${short} rises`)
  ][direction(a, b) + 1]
}
/** The answer in one line, for the heading, for a screen reader and for the bar at the foot of a phone. */
export function answerLine(fig = state.fig) {
  const { trial } = state
  if (!trial || trial.stage === 'ask') return
  const [a, b] = pairOf(trial, fig),
    [x, y] = [a?.values[fig], b?.values[fig]],
    d = digits[fig]
  if (x === undefined || y === undefined) return
  const flat = n(x, d) === n(y, d)
  return {
    words: flat
      ? L(`Le ${names()[fig].short} ne change pas`, `${names()[fig].short} does not change`)
      : verdictOf(fig, x, y),
    from: flat ? undefined : n(x, d),
    to: n(y, d),
    way: direction(x, y),
    over: tightest(b!, fig).over
  }
}
const said = ({ guess, on }: Trial, way: number) =>
  guess === undefined || on !== state.fig
    ? null
    : h(
        'p.said',
        guess === way
          ? L('Vous l’aviez dit.', 'As you said.')
          : [
              L('Vous pensiez qu’il baisserait.', 'You thought it would fall.'),
              L('Vous pensiez qu’il ne changerait presque pas.', 'You thought it would hardly change.'),
              L('Vous pensiez qu’il monterait.', 'You thought it would rise.')
            ][guess + 1]
      )
/** The way to the view where a cause shows. The peaks are those of the house before, so both houses show the same days. */
function lookAt([words, target]: Look, before: Run) {
  const { jump, ...view } = { fig: state.fig, near: 0 as const, layer: '', ...target },
    there = (['fig', 'near', 'period'] as const).every(key => view[key] === undefined || state[key] === view[key])
  return there
    ? null
    : h(
        'button.link',
        {
          type: 'button',
          onclick: () =>
            go({
              side: 'after',
              ...view,
              ...(jump ? { hour: jumps(before, view.fig).at(jump === 'last' ? -1 : 0)![1] } : {})
            })
        },
        words
      )
}
const heading = (...words: Child[]) => h('h2#answer', { tabindex: -1 }, words)
const panel = (trial: Trial, ...inside: Child[]) => h('section.trial', { class: trial.stage }, changeOf(trial), inside)

/** The question before the answer, when the visitor wants to guess. */
function asking(trial: Trial) {
  const { short } = names()[state.fig]
  return panel(
    trial,
    heading(L(`Que fera le ${short} ?`, `What will ${short} do?`)),
    h('p', L('Plus il est bas, mieux c’est.', 'Lower is better.')),
    h(
      'div.guesses',
      (
        [
          [-1, L('Il baisse', 'It falls')],
          [0, L('Presque pareil', 'About the same')],
          [1, L('Il monte', 'It rises')]
        ] as [Guess, string][]
      ).map(([way, text]) =>
        h('button.second', { type: 'button', 'data-key': 'guess' + way, onclick: () => answer(way) }, text)
      )
    ),
    h(
      'div.replies',
      h(
        'button.link',
        { type: 'button', onclick: () => answer() },
        L('Je ne sais pas, montrez-moi', 'I don’t know, show me')
      ),
      h('button.link', { type: 'button', onclick: giveBack }, L('Annuler', 'Cancel'))
    )
  )
}
/** The two years of the trial, once both are there. */
const landed = ({ stage }: Trial): [Run, Run] | undefined => {
  const { before, run } = state
  return stage === 'done' && !stale() && before && run && before !== run ? [before, run] : undefined
}
/** The figure before and after as a title, or what stands in its place. */
function title(line: ReturnType<typeof answerLine>, missing: boolean) {
  const { short, unit } = names()[state.fig]
  if (line)
    return heading(
      line.words + L(' : ', ': '),
      line.from ? line.from + ' → ' : null,
      h('span', { class: ['less', '', 'more'][line.way + 1] }, line.to),
      h('span.unit', ' ' + unit)
    )
  return heading(
    missing
      ? L(`Pas de ${short} à comparer`, `No ${short} to compare`)
      : L('Calcul de l’année…', 'Calculating the year…')
  )
}
const coming = (known: boolean) =>
  h(
    'p.cause.coming',
    known ? L('La cause se calcule…', 'The cause is being calculated…') : null,
    // On a phone this sheet lies over the year.
    phone() ? skyOver() : null
  )
const without = () =>
  h(
    'p.cause',
    L(
      'L’une des deux maisons n’a pas ce chiffre : sans équipements, seul le Bbio se calcule.',
      'One of the two houses does not have this figure: without equipment only Bbio is calculated.'
    )
  )
/** Keep it, cancel it, or go and see. */
const replies = (look: Child) =>
  h(
    'div.replies',
    h(
      'button.primary',
      {
        type: 'button',
        'data-key': 'keep',
        onclick: () => {
          keepTrial()
          // The list comes back in the order of the new house.
          go({ panel: '' })
        }
      },
      L('Garder', 'Keep')
    ),
    h('button.second', { type: 'button', 'data-key': 'giveback', onclick: giveBack }, L('Annuler', 'Cancel')),
    look
  )
/** The trial as it stands, with the settings. Without one there is nothing. */
export function trialPanel() {
  const { trial, fig } = state
  if (!trial) return null
  if (trial.stage === 'ask') return asking(trial)
  const line = answerLine(),
    years = landed(trial),
    both = years?.every(run => available(run, fig)) ? years : undefined,
    cause = both && causeOf(trial.setting, both[0], both[1], fig)
  return panel(
    trial,
    title(line, Boolean(years && !both)),
    line ? said(trial, line.way) : null,
    cause ? h('p.cause', rich(cause.words)) : years ? without() : coming(Boolean(line)),
    both ? fall(both[0], both[1], fig) : null,
    replies(cause?.look ? lookAt(cause.look, both![0]) : null)
  )
}

let told = ''
/**
 * After a drawing: a screen reader hears the answer from a place that stays in the page. The keyboard goes to the
 * question, or to the answer where it took the place of the button that was pressed.
 */
export function attend() {
  const { trial } = state,
    line = answerLine(),
    now = trial ? [trial.stage, trial.setting, JSON.stringify(trial.to)].join() : ''
  el('said').textContent = line
    ? [line.words + L(' : ', ': '), line.from, line.from && '→', line.to].filter(Boolean).join(' ')
    : ''
  if (now === told) return
  const [was] = told.split(',')
  told = now
  if (!trial || (trial.stage !== 'ask' && was !== 'ask' && !phone())) return
  if (trial.stage === 'done' && was === 'run') return
  if (el('aside').hidden) return
  el('answer')?.focus({ preventScroll: true })
}
