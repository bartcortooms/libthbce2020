// What the form says of a plan that says more than its questions: the lengths and the windows, in words and without
// fields that would write over them.
import { h } from './dom.ts'
import { L, n } from './i18n.ts'
import { known, metres } from './plan-house.ts'
import type { Answers, Described, SideName } from './own.ts'

/** The windows and the doors of the plan are placed: the areas by side are a result of them. */
export const placesWindows = ({ plan }: Described) => Boolean(plan?.placed.length)
/** The outside lengths, each marked when it is assumed. */
export function wallsLine({ plan, answers }: Described) {
  const { width, depth, corner } = answers,
    guess = plan && known(plan).filter(sure => !sure).length
  return h(
    'span',
    `${metres(width)} × ${metres(depth)} m`,
    corner === 'none' ? '' : L(', en L', ', an L'),
    guess
      ? h('span.guessed', L(`, ${guess} longueur${guess > 1 ? 's' : ''} supposée${guess > 1 ? 's' : ''}`, `, ${guess} assumed length${guess > 1 ? 's' : ''}`)) // prettier-ignore
      : null
  )
}
/** The windows of one side, as they stand on the plan. */
export function windowsLine(name: SideName, { shape, answers }: Described) {
  const count = shape.levels
      .flatMap(({ openings }) => openings)
      .filter(({ sideId }) => sideId.split('-')[0] === name).length,
    area = answers[`${name}Glass` as keyof Answers] as number
  return count
    ? L(`${count} fenêtre${count > 1 ? 's' : ''}, `, `${count} window${count > 1 ? 's' : ''}, `) + n(area, 1) + ' m²'
    : L('aucune', 'none')
}
/** How many lengths and openings of the plan nobody gave. */
export const guessesOf = ({ plan, answers }: Described) =>
  plan
    ? known(plan).filter(sure => !sure).length +
      plan.openings.filter(({ assumed, level }) => assumed && (level === 'ground' || level === answers.storeys)).length
    : 0
