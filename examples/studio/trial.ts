// A change on trial: what it is, then what it did to the figure on screen, why, in which steps, and
// whether to keep it. It stands with the settings and not over the picture, which stays where it is.
import { el, h } from './dom.ts'
import { L, rich } from './i18n.ts'
import { fromHere, giveBack, go, keep, stale, state } from './store.ts'
import { beforeAfter } from './before-after.ts'
import { causeOf } from './causes.ts'
import { fall } from './fall.ts'
import { available, figuresOf, names, tightest } from './figures.ts'
import { between, endLine, endsFor } from './ends.ts'
import { jumps } from './jumps.ts'
import { direction } from './lessons.ts'
import { titles, wordsFor } from './options.ts'
import { phone } from './screen.ts'
import type { Child } from './dom.ts'
import type { Look } from './lessons.ts'
import type { Offered } from './options.ts'
import type { Figure, Figures, Run, Trial } from './types.ts'

/** The change in words: « Vitrage : double → triple ». A value set by hand has no word, so its number stands there. */
function changeOf({ setting, from, to }: Trial) {
  const key = setting as Offered,
    [a, b] = [wordsFor(key, from), wordsFor(key, to)],
    at = a[0] === b[0] ? 1 : 0
  return h('p.trialOf', titles(from)[key] + L(' : ', ': '), a[at], ' → ', h('b', b[at]))
}
/** The figures of the two houses, before their years are there if they are known: one for each end of the shutters. */
function pairOf({ from, to, origin, stage }: Trial, fig: Figure): (Figures | undefined)[][] {
  const { files } = origin,
    known = (run: Run | undefined) => run && figuresOf(run.report)
  return [
    endsFor(from, files, fig, known(state.before)),
    endsFor(to, files, fig, stage === 'done' && !stale() ? known(state.run) : undefined)
  ]
}
const verdictOf = (fig: Figure, way: number) => {
  const { short } = names()[fig]
  return [
    L(`Le ${short} baisse`, `${short} falls`),
    L(`Le ${short} ne change presque pas`, `${short} hardly changes`),
    L(`Le ${short} monte`, `${short} rises`)
  ][way + 1]
}
/** The answer in one line, for the heading, for a screen reader and for the bar at the foot of a phone. */
export function answerLine(fig = state.fig) {
  const { trial } = state
  if (!trial) return
  const [a, b] = pairOf(trial, fig),
    values = [a, b].map(ends => ends.map(item => item?.values[fig]))
  if (values.flat().includes(undefined)) return
  const [from, to] = [a, b].map(ends => between(ends, fig)),
    flat = from === to,
    // Each end is compared with the same end of the other house, or with its only year.
    ways = Array.from({ length: Math.max(a.length, b.length) }, (_, i) =>
      direction(values[0][i] ?? values[0][0]!, values[1][i] ?? values[1][0]!)
    ),
    same = ways.every(way => way === ways[0])
  return {
    words: flat
      ? L(`Le ${names()[fig].short} ne change pas`, `${names()[fig].short} does not change`)
      : same
        ? verdictOf(fig, ways[0])
        : L(
            `Le ${names()[fig].short} dépend du réglage des volets`,
            `${names()[fig].short} depends on the shutter setting`
          ),
    from: flat ? undefined : from,
    to,
    way: same ? ways[0] : 0,
    over: b.some(item => tightest(item!, fig).over)
  }
}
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
          onclick: () => {
            if (!phone()) el('tabs').scrollIntoView({ block: 'nearest' })
            go({
              side: 'after',
              ...view,
              ...(jump ? { hour: jumps(before, view.fig).at(jump === 'last' ? -1 : 0)![1] } : {})
            })
          }
        },
        words
      )
}
const heading = (...words: Child[]) => h('h2#answer', { tabindex: -1 }, words)
const panel = (trial: Trial, ...inside: Child[]) => h('section.trial', { class: trial.stage }, changeOf(trial), inside)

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
  h('p.cause.coming', known ? L('La cause se calcule…', 'The cause is being calculated…') : null)
const without = () =>
  h(
    'p.cause',
    L(
      'L’une des deux maisons n’a pas ce chiffre : sans équipements, seul le Bbio se calcule.',
      'One of the two houses does not have this figure: without equipment only Bbio is calculated.'
    )
  )
/** The trial in two lines, under the accounts or beside the headline: what it is, what it did, keep or cancel. */
export function trialBrief() {
  const { trial } = state,
    line = answerLine()
  if (!trial) return null
  return h(
    'section.trial.brief',
    changeOf(trial),
    h(
      'p.briefLine',
      line
        ? [
            line.words + L(' : ', ': '),
            line.from ? line.from + ' → ' : null,
            h('b', { class: ['less', '', 'more'][line.way + 1] }, line.to)
          ]
        : L('Calcul de l’année…', 'Calculating the year…'),
      ' ',
      h(
        'button.link',
        { type: 'button', 'data-key': 'why', onclick: () => go({ beside: 'change', panel: trial.setting }) },
        L('Pourquoi ?', 'Why?')
      )
    ),
    phone() ? null : beforeAfter(),
    replies(null)
  )
}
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
          // While the house is being described a value is an answer, not a change to measure.
          if (state.describing) fromHere()
          else keep()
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
  const line = answerLine(),
    years = landed(trial),
    both = years?.every(run => available(run, fig)) ? years : undefined,
    cause = both && causeOf(trial.setting, both[0], both[1], fig)
  return panel(
    trial,
    title(line, Boolean(years && !both)),
    cause ? h('p.cause', rich(cause.words)) : years ? without() : coming(Boolean(line)),
    both ? (endLine(trial.to) ?? endLine(trial.from)) : null,
    both ? fall(both[0], both[1], fig) : null,
    // On a phone it stands over the picture.
    phone() ? null : beforeAfter(),
    replies(cause?.look ? lookAt(cause.look, both![0]) : null)
  )
}

let told = ''
/**
 * After a drawing: a screen reader hears the answer from a place that stays in the page. The keyboard goes to
 * the answer on a phone, where it took the place of the button that was pressed.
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
  if (!trial || !phone()) return
  if (trial.stage === 'done' && was === 'run') return
  if (el('aside').hidden) return
  el('answer')?.focus({ preventScroll: true })
}
