// Where to look first: the hours worth opening for a figure.
import { L } from './i18n.ts'
import { forFigure, on, state } from './store.ts'
import { legal, rowOf, top } from './tools.ts'
import type { Run, Series } from './types.ts'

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
      if (day !== hour) add(L('Le pire jour', 'The worst day'), day)
    }
  }
  if (fig === 'cep' && energy) {
    add(L('Le jour le plus froid', 'The coldest day'), peakOnDay(energy.out, energy.bought, true))
    if (energy.produced) add(L('Le plus de soleil', 'Most sun'), top(energy.produced))
    else add(L('Un jour d’été', 'A summer day'), rowOf(200, 8))
  }
  return out.length ? out : [[L('Un jour d’hiver', 'A winter day'), rowOf(20, 8)]]
}
on('hour', () => {
  const run = forFigure(state.run)
  if (run) Object.assign(state, { hour: jumps(run)[0][1], hourOf: state.fig })
})
