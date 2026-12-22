// Where to look first: the hours worth opening for a figure, and the day that stands in for one DH does not count.
import { dayLabel, L } from './i18n.ts'
import { on, state } from './store.ts'
import { legal, rowOf, top } from './tools.ts'
import type { Run, Series, SummerCurves } from './types.ts'

// Rank calendar days in local time, including the short and long clock-change days.
// Open the peak hour within the chosen day so the hourly view follows the same event.
function peakOnDay(series: Series, peak: Series, cold = false) {
  const sums = new Float64Array(365),
    counts = new Uint8Array(365),
    hours: number[] = []
  for (let i = 0; i < series.length; i++) {
    const day = legal(i)[0]
    sums[day] += series[i]
    counts[day]++
    if (hours[day] === undefined || peak[i] > peak[hours[day]]) hours[day] = i
  }
  const scores = cold ? sums.map((total, day) => -total / counts[day]) : sums
  return hours[scores.indexOf(Math.max(...scores))]
}
/** The hours worth opening for a figure, the first one by default: [label, hour]. */
type Jump = [label: string, hour: number]
export function jumps(run: Run, fig = state.fig): Jump[] {
  // A link can ask for a figure that its house does not have, such as DH for an envelope without equipment.
  const { need, summer, energy } = run.curves,
    out: Jump[] = []
  const add = (label: string, hour: number | undefined) => {
    if (hour !== undefined) out.push([label, hour])
  }
  if (fig === 'bbio' && need) {
    add(L('Pic de chauffage', 'Peak heating'), top(need.heating))
    add(L('Pic de froid', 'Peak cooling'), top(need.cooling))
  }
  if (fig === 'dh' && summer) {
    const hour = top(summer.excess)
    if (hour === undefined) add(L('L’heure la plus chaude', 'The hottest hour'), top(summer.felt))
    else {
      const day = peakOnDay(summer.excess, summer.excess)
      add(L('Pic d’inconfort', 'Peak discomfort'), hour)
      if (day !== hour) add(L('Jour le plus inconfortable', 'Most uncomfortable day'), day)
    }
  }
  if (fig === 'cep' && energy) {
    add(L('Le jour le plus froid', 'The coldest day'), peakOnDay(energy.out, energy.bought, true))
    if (energy.produced) add(L('Le plus de soleil', 'Most sun'), top(energy.produced))
    else add(L('Un jour d’été', 'A summer day'), rowOf(200, 8))
  }
  return out.length ? out : [[L('Un jour d’hiver', 'A winter day'), rowOf(20, 8)]]
}
/** DH counts a part of the year only. A day outside it would show an empty picture, so the day that adds most stands in. */
export function seasonOf({ counted }: SummerCurves) {
  return [counted.findIndex(Boolean), counted.findLastIndex(Boolean)]
}
on('season', () => {
  const { moved, hour, run } = state
  if (state.fig !== 'dh') {
    if (moved && hour === moved.to) state.hour = moved.from
    state.moved = undefined
    return
  }
  if (!state.near || hour === undefined || !run!.curves.summer) return
  const [first, last] = seasonOf(run!.curves.summer)
  if (first < 0 || (hour >= first && hour <= last)) return
  state.moved = { from: hour, to: jumps(run!, 'dh')[0][1] }
  state.hour = state.moved.to
})
export const standIn = () => {
  const { moved, hour, run } = state
  if (!moved || hour !== moved.to) return ''
  const day = dayLabel(legal(moved.from)[0]),
    some = top(run!.curves.summer!.excess) !== undefined
  return L(
    `Le DH ne compte pas le ${day} : voici ${some ? 'le pic d’inconfort' : 'l’heure la plus chaude'}. `,
    `DH does not count ${day}: here is ${some ? 'the peak of discomfort' : 'the hottest hour'} instead. `
  )
}
on('hour', () => {
  const run = state.run
  if (run) state.hour = jumps(run)[0][1]
})
