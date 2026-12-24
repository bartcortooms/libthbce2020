// DH counts a part of the year only. From a day outside it the page goes to the peak of discomfort, says so, and gives
// the day back with the other figures. A time that the visitor chooses in DH, or that a link names, stays as it is.
import { h } from './dom.ts'
import { L } from './i18n.ts'
import { jumps } from './jumps.ts'
import { on, shown, state } from './store.ts'
import { during, movedTo, rangeOf } from './time.ts'
import { holds, legal } from './tools.ts'
import type { Moment } from './time.ts'
import type { Run } from './types.ts'

const now = (): Moment => ({ near: state.near, period: state.period, hour: state.hour })
const same = (a: Moment, b: Moment) => JSON.stringify(a) === JSON.stringify(b)
/** The moment that was left, and the one that took its place. */
let away: { from: Moment; to: Moment } | undefined

/** Whether DH counts some hour of what is shown. */
export function countsIn({ curves: { summer } }: Run, moment: Moment) {
  const days = rangeOf(moment)
  return !summer || Array.from(summer.counted).some((counted, hour) => counted && holds(days, legal(hour)[0]))
}
on('figure', () => {
  const run = shown(),
    left = away
  away = undefined
  if (state.fig !== 'dh') {
    if (left && same(left.to, now())) Object.assign(state, left.from)
    return
  }
  const from = now()
  if (!run || countsIn(run, from)) return
  Object.assign(state, movedTo(jumps(run, 'dh')[0][1], from, run, 'dh'))
  away = { from, to: now() }
})

/** Said under the words of the picture, for as long as it shows that peak. */
export function movedNote() {
  if (!away || state.fig !== 'dh' || !same(away.to, now())) return null
  const { from } = away,
    when = during(from.near ? rangeOf(from) : (from.period as Exclude<Moment['period'], 'year'>))
  return h(
    'p.ours.movedNote',
    L(
      `Le DH ne compte rien ${when} : voici le pic d’inconfort. Les autres chiffres reviennent à ce moment.`,
      `DH counts nothing ${when}: this is the peak of discomfort. The other figures go back to that time.`
    )
  )
}
