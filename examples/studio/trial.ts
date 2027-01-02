// The last change: what it did to the figure on screen, why, in which steps, and where it is kept. It counts already, so
// nothing is asked.
import { buildingWords, heldWithoutHomes, noYearHere } from './offices.ts'
import { el } from './dom.ts'
import { h } from './live.ts'
import { L, fixed, rich, upper } from './i18n.ts'
import { canVary, forFigure, go, stale, state, yearBefore } from './store.ts'
import { canStandAlone, correct, houseItself, setApart } from './variant-acts.ts'
import { changesBetween } from './changes.ts'
import { isOffices } from './house-kind.ts'
import { isExample } from './example-house.ts'
import { causeOf } from './causes.ts'
import { fold, popover } from './controls.ts'
import { fall } from './fall.ts'
import {
  available,
  digits,
  figuresOf,
  figuresOfRun,
  incomparable,
  mains,
  names,
  tightest,
  tooLowWords
} from './figures.ts'
import { between, chosenEnds, endLine } from './ends.ts'
import { jumps } from './jumps.ts'
import { panesTitle } from './pane-words.ts'
import { direction } from './lessons.ts'
import { titles, wordsFor } from './options.ts'
import { phone } from './screen.ts'
import { wayTo } from './why.ts'
import type { Child } from './dom.ts'
import type { Look } from './lessons.ts'
import type { Cause } from './causes.ts'
import type { Way } from './why.ts'
import type { Offered } from './options.ts'
import type { Figure, Figures, Run, Trial } from './types.ts'

/** The change in words: « Vitrage : double → triple ». A value set by hand has no word, so its number stands there. */
function changeOf({ setting, from, to }: Trial) {
  const key = setting as Offered,
    [a, b] = [wordsFor(key, from), wordsFor(key, to)],
    at = a[0] === b[0] ? 1 : 0,
    [was, is] = (setting === 'glass' && panesTitle(from, to)) || [a[at], b[at]]
  return h('p.trialOf', titles(from)[key] + L(' : ', ': '), was, ' → ', h('b', is))
}
/** The figures of the two houses, before their years are there if they are known: one for each end of the shutters. */
function pairOf({ from, to, stage }: Trial, fig: Figure): (Figures | undefined)[][] {
  const { files } = state,
    known = (run: Run | undefined) => run && figuresOf(run.report)
  return [
    chosenEnds(from, files, fig, known(forFigure(yearBefore()))),
    chosenEnds(to, files, fig, stage === 'done' && !stale() ? known(forFigure(state.run)) : undefined)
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
    blind = incomparable(fig, ...a, ...b),
    // Each end is compared with the same end of the other house, or with its only year.
    ways = Array.from({ length: Math.max(a.length, b.length) }, (_, i) =>
      direction(values[0][i] ?? values[0][0]!, values[1][i] ?? values[1][0]!)
    ),
    same = ways.every(way => way === ways[0])
  const single = values.every(ends => ends.length === 1),
    shownAs = (value: number) => Number(value.toFixed(digits[fig]))
  return {
    /** By how much it moved, as the difference of the two figures on screen. A range has no single one. */
    by: single && !flat ? Math.abs(shownAs(values[1][0]!) - shownAs(values[0][0]!)) : undefined,
    words: blind
      ? L(`Le ${names()[fig].short} ne se compare pas`, `${names()[fig].short} cannot be compared`)
      : flat
        ? L(`Le ${names()[fig].short} ne change pas`, `${names()[fig].short} does not change`)
        : same
          ? verdictOf(fig, ways[0])
          : L(
              `Le ${names()[fig].short} dépend du réglage des volets`,
              `${names()[fig].short} depends on the shutter setting`
            ),
    from: flat ? undefined : from,
    to,
    way: same && !blind ? ways[0] : 0,
    blind,
    over: b.some(item => tightest(item!, fig).over)
  }
}
/** The way to the view where a cause shows. The peaks are those of the house before, so both houses show the same days. */
function lookAt([words, target]: Look, before: Run) {
  const { jump, ...view } = { fig: state.fig, near: 0 as const, layers: [''], ...target },
    there =
      (['fig', 'near', 'period'] as const).every(key => view[key] === undefined || state[key] === view[key]) &&
      view.layers.every(key => state.layers.includes(key))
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
const panel = (trial: Trial, ...inside: Child[]) =>
  h('section.trial', { class: trial.stage }, phone() ? null : changeOf(trial), inside)

/** The two years of the trial, once both are there. */
const landed = ({ stage }: Trial): [Run, Run] | undefined => {
  const run = forFigure(state.run),
    before = forFigure(yearBefore())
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
    heldWithoutHomes(state.inputs)
      ? noYearHere(heldWithoutHomes(state.inputs), state.fig)
      : L(
          'L’une des deux maisons n’a pas ce chiffre : sans équipements, seul le Bbio se calcule.',
          'One of the two houses does not have this figure: without equipment only Bbio is calculated.'
        )
  )
/** Of a Cep that is counted too low no cause is given: it would explain a gain that is none. */
const noCause = () => h('p.cause', tooLowWords())
/** Why, from the change to the figure: a sentence that begins with the change, then what moved, in that order. */
const because = (way: Way | undefined, cause: Cause) =>
  way
    ? h(
        'div.cause.because',
        h('p', h('b', way.change), ', ', way.then),
        h(
          'ol',
          way.steps.map(({ name, from, to, unit }) =>
            h('li', name + ' ', h('span', from + ' → ', h('b', to), unit ? ' ' + unit : ''))
          )
        ),
        cause.also ? h('p', cause.also) : null
      )
    : h('p.cause', rich(cause.words))
/** The full account with every amount, for whoever opens the steps. */
const account = (way: Way | undefined, cause: Cause) => (way ? h('p.account', rich(cause.words)) : null)
/** Where the change is: in a variant, which nobody has to keep, and beside a house that did not change. */
function where() {
  const { trial } = state
  if (!trial || state.variant === undefined) return null
  const house = houseItself().inputs,
    list = changesBetween(house, state.inputs),
    // Under the glazing any of its kinds can be what was changed.
    made = changesBetween(trial.from, trial.to),
    key = trial.setting === 'glass' && made.length === 1 ? made[0].key : trial.setting,
    named = list.find(item => item.key === key),
    link = (id: string, words: string, act: () => void) =>
      h('button.link', { type: 'button', 'data-key': id, onclick: act }, words)
  if (!named) return null
  const mine =
    isExample(house) || isOffices(house) || !canStandAlone(key)
      ? null
      : link('already-so', L('C’est déjà ainsi chez moi', 'My house already has this'), () =>
          correct(
            key,
            L('La maison est corrigée : ', 'The house is corrected: ') + `${named.label.toLowerCase()}, ${named.text}.`
          )
        )
  if (list.length > 1)
    return h(
      'p.where',
      L('S’ajoute aux autres changements de cette variante. ', 'Added to the other changes of this variant. '),
      canStandAlone(key)
        ? link('set-apart', L('L’essayer à part', 'Try it on its own'), () => {
            setApart(key)
            go({ panel: trial.setting })
          })
        : null,
      mine && ' · ',
      mine
    )
  if (!trial.first) return mine && h('p.where', mine)
  return h(
    'p.where',
    isExample(house)
      ? L(
          'L’exemple n’a pas changé : ceci est une variante, déjà gardée.',
          'The example has not changed: this is a variant, already kept.'
        )
      : L(
          `${upper(buildingWords(house).the)} n’a pas changé : ceci est une variante, déjà gardée. `,
          `${upper(buildingWords(house).the)} has not changed: this is a variant, already kept. `
        ),
    mine
  )
}
/** The steps from one figure to the other. On a phone they wait: the figures and the picture show the change already. */
const steps = (before: Run, after: Run, fig: Figure, more: Child) =>
  phone()
    ? fold('steps', L('D’où vient l’écart', 'What the change is made of'), () => [more, fall(before, after, fig)])
    : [more, fall(before, after, fig)]
/** The trial as it stands, with the settings. Without one there is nothing. */
export function trialPanel() {
  const { trial, fig } = state
  if (!trial) return null
  const line = answerLine(),
    years = landed(trial),
    both = years?.every(run => available(run, fig)) ? years : undefined,
    cause = both && causeOf(trial.setting, both[0], both[1], fig),
    way = both && wayTo(trial.setting, both[0], both[1], fig),
    see = cause?.look ? lookAt(cause.look, both![0]) : null
  return panel(
    trial,
    title(line, Boolean(years && !both)),
    line?.blind ? noCause() : cause ? because(way, cause) : years ? without() : coming(Boolean(line)),
    both ? (endLine(trial.to) ?? endLine(trial.from)) : null,
    // The buttons of a phone keep one row.
    phone() && see ? h('p.see', see) : null,
    where(),
    both ? steps(both[0], both[1], fig, account(way, cause!)) : null,
    phone() ? null : see
  )
}

/** How much it moved. The two figures stand right over it, in the tabs. */
function moved(line: NonNullable<ReturnType<typeof answerLine>>) {
  const { unit } = names()[state.fig]
  if (!line.way || line.by === undefined) return title(line, false)
  return heading(
    line.words + L(' de ', ' by '),
    h('span', { class: ['less', '', 'more'][line.way + 1] }, fixed(line.by, digits[state.fig])),
    h('span.unit', ' ' + unit)
  )
}
/**
 * On a computer, in the place of the words over the picture: what the last change did, and why. The picture under it
 * shows the same. The steps open over the page, so that nothing moves. On a low screen the way to where the cause shows
 * stands with them.
 */
export function answerOver() {
  const { trial, fig } = state
  if (!trial || state.describing || phone()) return null
  const line = answerLine(),
    years = landed(trial),
    both = years?.every(run => available(run, fig)) ? years : undefined,
    cause = both && causeOf(trial.setting, both[0], both[1], fig),
    way = both && wayTo(trial.setting, both[0], both[1], fig),
    made = both && fall(both[0], both[1], fig),
    look = () => cause?.look && lookAt(cause.look, both![0])
  return h(
    'section.trial',
    { class: trial.stage },
    h(
      'div.answerHead',
      line ? moved(line) : title(line, Boolean(years && !both)),
      look(),
      made
        ? popover(
            'steps',
            'steps',
            L('D’où vient l’écart', 'What the change is made of'),
            h('div.readings', account(way, cause!), made, h('p.lookLow', look()))
          )
        : null
    ),
    // With its choices open, the reason stands under the choice that was made: see `whyHere`.
    state.panel === trial.setting
      ? null
      : [
          line?.blind ? noCause() : cause ? because(way, cause) : years ? without() : coming(Boolean(line)),
          both ? (endLine(trial.to) ?? endLine(trial.from)) : null
        ]
  )
}
/** The three figures stand over the choices already, before and after. */
const withoutFigures = (way: Way | undefined) => {
  const shorts = Object.values(names()).map(({ short }) => short)
  return way && { ...way, steps: way.steps.filter(({ name }) => !shorts.includes(name)) }
}
/** On a computer, right under the choice that was made: why the figure moved. */
export function whyHere() {
  const { trial, fig } = state
  if (!trial || state.describing || phone() || state.panel !== trial.setting) return null
  const years = landed(trial),
    both = years?.every(run => available(run, fig)) ? years : undefined,
    cause = both && causeOf(trial.setting, both[0], both[1], fig)
  return h(
    'div.whyHere',
    answerLine()?.blind
      ? noCause()
      : cause
        ? because(withoutFigures(wayTo(trial.setting, both[0], both[1], fig)), cause)
        : years
          ? without()
          : coming(true),
    both ? (endLine(trial.to) ?? endLine(trial.from)) : null,
    where()
  )
}
/** What was changed about a study, over the answer. A house has its variants there. */
export const changedHere = () => {
  const { trial } = state
  return !trial || canVary() || phone() ? null : h('div.changedHere', changeOf(trial))
}

/**
 * After a drawing: a screen reader hears the answer from a place that stays in the page. The keyboard stays on the
 * choice, from where it goes on to the next one.
 */
export function attend() {
  const line = answerLine(),
    words = line
      ? [line.words + L(' : ', ': '), line.from, line.from && '→', line.to].filter(Boolean).join(' ')
      : arrived()
  if (el('said').textContent !== words) el('said').textContent = words
}
let waited = false,
  heard: Run | undefined
/** The figures of a year that was waited for, once it is there. Its estimates are not said. */
function arrived() {
  if (state.busy) {
    waited = true
    heard = undefined
  } else if (waited) {
    waited = false
    heard = state.run
  }
  if (!heard || heard !== state.run) return ''
  const figures = figuresOfRun(heard),
    meta = names()
  return mains
    .filter(fig => figures.values[fig] !== undefined)
    .map(fig => meta[fig].short + ' ' + fixed(figures.values[fig]!, digits[fig]))
    .join(', ')
}
