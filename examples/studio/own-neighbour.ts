// How far the visitor's house stands from a joined one along the wall they share. The form and the plan ask it in the same
// words: how many metres, and once there are some, which way. The heat that is lost is the same both ways. What the other
// house shades, and how the two stand, is not.
import { h } from './live.ts'
import { L } from './i18n.ts'
import { rounded, type Answers, type SideName } from './own.ts'

export const shiftKey = (name: SideName) => `${name}Shift` as const
export const shiftQuestion = () =>
  L('De combien votre maison est-elle décalée de sa voisine ?', 'How far is your house set back from its neighbour?')
/** The two ways, the one of more than 0 first. */
const ways = (name: SideName) =>
  name === 'left' || name === 'right'
    ? [L('en retrait', 'set back'), L('en avant', 'in front')]
    : [L('vers la droite', 'to the right'), L('vers la gauche', 'to the left')]
/** The answer for so many metres, which keeps its way. */
export const shifted = (name: SideName, { [shiftKey(name)]: now }: Answers, metres: number) =>
  rounded(shiftKey(name), now < 0 ? -metres : metres)
/** Which way, once the houses are not in line. */
export function wayChoice(name: SideName, answers: Answers, id: string, give: (shift: number) => unknown) {
  const now = answers[shiftKey(name)]
  if (!now) return null
  return h(
    'select',
    {
      id,
      value: String(Number(now < 0)),
      'aria-label': L('De quel côté', 'Which way'),
      onchange: event => give(((event.target as unknown as HTMLSelectElement).selectedIndex ? -1 : 1) * Math.abs(now))
    },
    ways(name).map((words, i) => h('option', { value: String(i) }, words))
  )
}
