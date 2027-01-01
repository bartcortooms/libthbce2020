// What an answer about a described house brought: the range of one figure before it and after it, in one line where the
// question was asked. Both ranges are of calculated years. The next question is one step away.
import { h } from './live.ts'
import { L, n } from './i18n.ts'
import { bothEnds } from './ends.ts'
import { stillOpen } from './kinds.ts'
import { digits, incomparable, names, sameDh, tooLowWords } from './figures.ts'
import { standOf } from './estimate.ts'
import { canAnswer, openNext, questionHere } from './next-question.ts'
import { rangeOf, rangeProbes, undecided, waiting, yearsOf } from './own-range.ts'
import { state } from './store.ts'
import type { Home } from './effects.ts'
import type { Probe } from './results.ts'
import type { Figure } from './types.ts'

interface Range {
  low: number
  high: number
  /** Some of it is of the fast calculation. */
  fast?: boolean
}
/** The line. Without `before` the range was not complete when the question was asked. One that is no narrower is said to be so. */
export function gainWords(fig: Figure, before: Range | undefined, after: Range) {
  const { short, unit } = names()[fig],
    shown = (value: number) => n(value, digits[fig]),
    size = ({ low, high }: Range) => Number((high - low).toFixed(digits[fig])),
    from = ({ low, high }: Range) =>
      shown(low) === shown(high)
        ? shown(low)
        : L(`de ${shown(low)} à ${shown(high)}`, `from ${shown(low)} to ${shown(high)}`),
    now = short + L(' : ', ': ') + from(after) + ' ' + unit + '.'
  if (!before) return L('Avec votre réponse, ', 'With your answer, ') + now
  // The fast calculation cannot tell such a small step of DH from none.
  const small = (step: number) => Math.abs(step) <= sameDh,
    [atLow, atHigh] = [after.low - before.low, after.high - before.high]
  if (fig === 'dh' && (before.fast || after.fast) && ((small(atLow) && small(atHigh)) || small(atHigh - atLow)))
    return L('Avec votre réponse, ', 'With your answer, ') + now
  if (from(before) === from(after))
    return L('Votre réponse ne change pas la fourchette. ', 'Your answer does not change the range. ') + now
  return (
    (size(after) < size(before)
      ? L('Votre réponse resserre la fourchette. ', 'Your answer narrows the range. ')
      : L('Votre réponse ne resserre pas la fourchette. ', 'Your answer does not narrow the range. ')) +
    now +
    L(' Avant : ', ' Before: ') +
    from(before) +
    '.'
  )
}
/** Every year that the range of this house rests on: the open settings one by one, then all together. */
const yearsBehind = (home: Home, fig: Figure): Probe[] => [
  { ...home, fig, quick: 'beside' },
  ...undecided(home.inputs)
    .flatMap(key => {
      const houses = stillOpen(key, home.inputs).map(({ patch }) => ({ ...home.inputs, ...patch }))
      // Automatic shutters are one choice and two years.
      return key === 'shutters' ? houses.flatMap(bothEnds) : houses
    })
    .map(inputs => ({ inputs, files: home.files, fig, quick: true as const })),
  ...rangeProbes(home, fig)
]
/** What has to be calculated for the line. The house as it is now comes first. */
export function gainProbes(): Probe[] {
  const asked = questionHere()
  if (!asked) return []
  const { fig, inputs } = asked,
    now = yearsBehind(state, fig)
  return asked.answered ? [...now, ...yearsBehind({ inputs, files: state.files }, fig)] : now
}
/** Beside the choices of the question, always in sight. It keeps its height, so that an answer moves no choice. */
export function answerGain() {
  const asked = questionHere()
  if (!asked) return null
  const { fig, figs, inputs, answered } = asked,
    now = rangeOf(state, fig),
    { short, unit } = names()[fig],
    // Once every ceiling can be judged, no question is needed any more.
    more = canAnswer(state) && figs.some(key => standOf(key, yearsOf(state, key), canAnswer(state, key)) === 'open')
  return h(
    'div.answerGain',
    h(
      'p',
      { role: 'status' },
      !now
        ? L(`Fourchette de ${short}. `, `Range of ${short}. `) + waiting(state, fig)
        : answered
          ? gainWords(fig, rangeOf({ inputs, files: state.files }, fig), now)
          : L(
              `${short} : de ${n(now.low, digits[fig])} à ${n(now.high, digits[fig])} ${unit}, selon ce qui reste à décider.`,
              `${short}: from ${n(now.low, digits[fig])} to ${n(now.high, digits[fig])} ${unit}, depending on what is still to be decided.`
            ),
      now && incomparable(fig, now.own) ? ' ' + tooLowWords() : null
    ),
    more
      ? h(
          'button.link',
          { type: 'button', 'data-key': 'after-answer', onclick: () => openNext(figs) },
          answered
            ? L('Question suivante', 'Next question')
            : L('Je ne sais pas, question suivante', 'I don’t know, next question')
        )
      : null
  )
}
