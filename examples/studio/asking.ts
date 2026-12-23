// « Et si… ? » in the head of the picture: the questions, the one being asked, and its answer.
import { h, el } from './dom.ts'
import { L, n, rich } from './i18n.ts'
import { state, go, draw, ask, answer, askWhy, giveBack, keepAnswer, onScreen, reference, stale } from './store.ts'
import { backTo } from './houses.ts'
import { mains, names, digits } from './figures.ts'
import { electric, question, titleOf, pairOf, offered, explain, direction, reasonFor } from './questions.ts'
import { isNarrow, phone } from './screen.ts'
import { jumps } from './jumps.ts'
import type { Asked, Computed, Figure, Guess, Judged, Pair, Run, State } from './types.ts'
import type { Child } from './dom.ts'
import type { Question } from './questions.ts'

const whatIf = () => L('Et si', 'What if')
/** The visitor's own house: the one on screen, or the one a question has set aside. */
const own = () => state.asked?.origin ?? state
const waiting = () => !own().run || stale()

function begin(item: Question) {
  ask(item.id, pairOf(item, own().inputs)!)
  go({ fig: item.fig, near: 0, side: 'after', delta: false, panel: '', sheet: '' })
}
const available = () => {
  const { inputs, run } = own()
  return run ? offered(inputs).filter(item => item.kit || run.report[item.metric]?.status === 'computed') : []
}

/** Which house a question is asked about, when it is not the one on screen. */
const small = ({ guest, from }: Pair) =>
  !guest
    ? null
    : h(
        'small',
        from === electric
          ? L('sur une maison tout électrique', 'on an all-electric house')
          : L('votre maison, avec des panneaux électriques', 'your house, with electric panels')
      )

/** Every question by figure: in a box beside the row, or in a sheet on a phone. */
export function questionList() {
  const list = available(),
    { inputs } = own()
  if (!list.length)
    return h(
      'p',
      L(
        'Il n’y a pas de question pour cette maison : ses parois et ses équipements ne se règlent pas ici.',
        'There is no question for this house: its fabric and equipment cannot be set here.'
      )
    )
  return mains

    .map((fig): [Figure, Question[]] => [fig, list.filter(item => item.fig === fig)])
    .filter(([, items]) => items.length)
    .map(([fig, items]) => [
      h('h3', names()[fig].ask + ' ', h('small', names()[fig].short)),
      h(
        'ul',
        items.map(item =>
          h(
            'li',
            h(
              'button',
              { type: 'button', 'data-key': 'ask-' + item.id, disabled: waiting(), onclick: () => begin(item) },
              titleOf(item, inputs),
              small(pairOf(item, inputs)!)
            )
          )
        )
      )
    ])
}

/** The row over the picture of the year: the reason of a change just made, then what else to try. */
export function questionRow() {
  if (phone() && !reference()) return
  const all = available(),
    list = all.filter(item => item.fig === state.fig),
    before = reference(),
    { inputs } = own()
  const reason = before && !state.asked && !stale() ? reasonFor(before, state.run!, state.fig) : undefined
  const why = reason
    ? h(
        'button.q.why',
        { type: 'button', 'data-key': 'why', onclick: () => askWhy(reason.id) },
        whyTitle(reason, before!, state.run!)
      )
    : null
  if (phone()) return why ? h('div.whatIf', why) : undefined
  if (!all.length) return
  return h(
    'div.whatIf',
    why,
    list.length
      ? [
          h('b', whatIf() + '…'),
          list
            .slice(0, why ? 2 : 3)
            .map(item =>
              h(
                'button.q',
                { type: 'button', 'data-key': 'row-' + item.id, disabled: waiting(), onclick: () => begin(item) },
                titleOf(item, inputs)
              )
            )
        ]
      : null,
    h('details.moreAsks', h('summary', L('Autres questions', 'More questions')), h('div', questionList()))
  )
}

/** A question is only asked and answered where its figure was calculated. */
type Answered = Computed<Judged>
const short = (item: Question) => names()[item.metric].short
const whyTitle = (item: Question, a: Run, b: Run) => {
  const up = (b.report[item.metric] as Answered).value > (a.report[item.metric] as Answered).value
  return L(
    `Pourquoi le ${short(item)} a-t-il ${up ? 'monté' : 'baissé'} ?`,
    `Why did ${short(item)} ${up ? 'rise' : 'fall'}?`
  )
}
function verdict(item: Question, a: Run, b: Run, guess: Guess | undefined) {
  const from = (a.report[item.metric] as Answered).value,
    to = (b.report[item.metric] as Answered).value,
    way = direction(from, to),
    d = digits[item.metric],
    name = short(item),
    { unit } = names()[item.metric]
  const did = [
    L(`Le ${name} baisse`, `${name} falls`),
    L(`Le ${name} ne change presque pas`, `${name} hardly changes`),
    L(`Le ${name} monte`, `${name} rises`)
  ][way + 1]
  const said =
    guess === undefined
      ? ''
      : guess === way
        ? L('Vous l’aviez dit.', 'As you said.')
        : [
            L('Vous pensiez qu’il baisserait.', 'You thought it would fall.'),
            L('Vous pensiez qu’il ne changerait presque pas.', 'You thought it would hardly change.'),
            L('Vous pensiez qu’il monterait.', 'You thought it would rise.')
          ][guess + 1]
  return [
    did + L(' : ', ': ') + n(from, d) + ' → ' + n(to, d),
    h('span.unit', ' ' + unit),
    said ? h('small', said) : null
  ]
}
/** Where the explanation can be seen. Peaks are those of the house before, so both houses show the same days. */
function look(item: Question, before: Run) {
  const [words, target] = item.look,
    { jump, ...view }: typeof target & { fig: Figure } = {
      fig: item.fig,
      near: 0,
      delta: false,
      layer: '',
      ...target
    } as typeof target & { fig: Figure }
  const there = (['fig', 'near', 'period'] as const).every(key => view[key] === undefined || state[key] === view[key])
  return there
    ? null
    : h(
        'button.primary',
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
const link = (text: string, act: () => void, cls = '') => h('button.link' + cls, { type: 'button', onclick: act }, text)
const heading = (...words: Child[]) => h('h2#asked', { tabindex: -1 }, words)

/**
 * The reason of an answer. On a phone its conclusion comes before the picture, or its first sentence, in about two
 * lines, and the rest after it: [before, after].
 */
export function inTwo(reason: string): [before: string, after: string] {
  const conclusion = /(?:^|[.] )(\*\*[^*]+\*\*)$/.exec(reason)?.[1],
    first = conclusion ?? /^.+?[.](?= \S)/.exec(reason)?.[0] ?? reason
  if (first.length > 125) return ['', reason]
  return [first, (conclusion ? reason.slice(0, -first.length) : reason.slice(first.length)).trim()]
}
/** The rest of the reason and what can be done with the answer, under the picture of a phone. */
export function belowAnswer() {
  const { asked, run, before } = state
  if (!askedHere() || !before || !run || !['done', 'why'].includes(asked!.stage) || !isNarrow()) return
  const item = question(asked!.id)!,
    [, after] = inTwo(explain(item, before, run))
  return h('section.askedRest', after ? h('p', rich(after)) : null, replies(item, before))
}
/** What can be done with an answer: see its cause, keep it or go back. */
function replies(item: Question, before: Run) {
  const asked = state.asked!
  if (asked.stage === 'why') return h('div.replies', look(item, before), link(L('Fermer', 'Close'), giveBack))
  return h(
    'div.replies',
    look(item, before),
    asked.guest
      ? link(onScreen().origin === 'own' ? L('Revenir à ma maison', 'Back to my house') : backTo(onScreen()), giveBack)
      : [
          link(item.keep(asked.to), () => {
            keepAnswer()
            draw()
          }),
          link(L('Reprendre la maison d’avant', 'Go back to the house before'), giveBack)
        ],
    asked.guest ? onGuest(asked) : null
  )
}
const onGuest = (asked: Asked) =>
  h(
    'span.onHouse',
    asked.stage !== 'why' && asked.from === electric
      ? L(
          'Sur une maison tout électrique, sans volets, à Tours. La vôtre est gardée.',
          'On an all-electric house without shutters, in Tours. Yours is kept.'
        )
      : L(
          'Sur votre maison, comme si elle avait des panneaux électriques. La vôtre est gardée.',
          'On your house, as if it had electric panels. Yours is kept.'
        ),
    asked.stage === 'ask' && state.busy ? L(' Son année se calcule…', ' Its year is being calculated…') : ''
  )

/** Whether the question on hand stands over the picture of this figure. */
export const askedHere = () => state.asked && state.fig !== 'what' && question(state.asked.id)!.fig === state.fig
/** The question, then its answer, in the place of the words over the picture. */
export function questionPanel(tools: Child) {
  const { asked, run, before } = state as State & { asked: Asked; run: Run },
    item = question(asked.id)!,
    name = short(item)
  const panel = (...inside: Child[]) => h('section.asked', { class: asked.stage, 'aria-live': 'polite' }, inside)
  if (before && (asked.stage === 'why' || asked.stage === 'done')) {
    const reason = explain(item, before, run),
      split = isNarrow(),
      words = split ? inTwo(reason)[0] : reason
    return panel(
      heading(asked.stage === 'why' ? whyTitle(item, before, run) : verdict(item, before, run, asked.guess)),
      // On a phone the way to the cause stands under the picture, and takes the place of these.
      split && look(item, before) ? null : h('div.tools', tools),
      words ? h('p', rich(words)) : null,
      split ? null : replies(item, before)
    )
  }
  if (asked.stage === 'why') return
  const running = asked.stage === 'run',
    reply = (guess: Guess, text: string) =>
      h(
        'button.second',
        {
          type: 'button',
          'data-key': 'guess' + guess,
          disabled: running,
          'aria-pressed': running ? String(asked.guess === guess) : undefined,
          onclick: () => answer(guess)
        },
        text
      )
  return panel(
    heading(whatIf() + ' ' + titleOf(item, asked.from)),
    h('div.tools', tools),
    h(
      'p',
      item.ask(asked.from, asked.to),
      ' ',
      h('strong', L(`Que fera le ${name} ?`, `What will ${name} do?`)),
      ' ',
      L('Plus il est bas, mieux c’est.', 'Lower is better.')
    ),
    h(
      'div.replies.three',
      reply(-1, L('Il baisse', 'It falls')),
      reply(0, L('Presque pareil', 'About the same')),
      reply(1, L('Il monte', 'It rises')),
      running
        ? h('span', L('Calcul de l’année… ', 'Calculating the year… '), link(L('Annuler', 'Cancel'), giveBack))
        : [
            link(L('Je ne sais pas, montrez-moi', 'I don’t know, show me'), () => answer()),
            link(L('Fermer', 'Close'), giveBack, '.end')
          ],
      asked.guest ? onGuest(asked) : null
    )
  )
}

let told = ''
/** Moves the keyboard and the reader's eye to a question that has just opened or been answered. */
export function attend() {
  const { asked } = state,
    now = asked ? asked.id + asked.stage : ''
  if (now === told) return
  const moved = asked && asked.stage !== 'run'
  told = now
  if (!moved || !askedHere()) return
  el('asked')?.focus({ preventScroll: true })
  if (phone()) requestAnimationFrame(() => el('tabs').scrollIntoView({ block: 'start' }))
}
