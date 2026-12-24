// What a described house can still give: every setting that is not decided yet at its best and at its worst, one by one
// and then all together. Each end is a calculated year. Nothing here is a guess between two of them.
import { h } from './dom.ts'
import { L, n } from './i18n.ts'
import { effectOf, lacking } from './effects.ts'
import { ceilingOn, digits, names } from './figures.ts'
import { refusal } from './equipment.ts'
import { bothEnds } from './ends.ts'
import { possible } from './options.ts'
import { decisions, describedBy, type Decision } from './own.ts'
import { figuresFor } from './results.ts'
import type { Effect, Home, Point } from './effects.ts'
import type { Probe } from './results.ts'
import type { Figure, Figures, Inputs } from './types.ts'

/** The settings that are not decided and have more than one choice in this house. */
export const undecided = (inputs: Inputs): Decision[] => {
  const { decided = [] } = describedBy(inputs).own
  return decisions.filter(key => !decided.includes(key) && possible(key, inputs).length > 1)
}
/** One choice of each setting together. One that the calculation refuses beside the others stays as it is. */
const together = (inputs: Inputs, points: Point[]) =>
  points.reduce((house, { patch }) => {
    const next = { ...house, ...patch }
    return refusal(next) ? house : next
  }, inputs)
function endsOf(home: Home, fig: Figure) {
  const effects = undecided(home.inputs).map(key => effectOf(key, fig, home))
  if (!effects.length || !effects.every(item => item?.whole)) return
  const all = effects as Effect[]
  return {
    all,
    // The other end of automatic shutters belongs to the house itself, and to both of its extremes.
    ends: [
      home.inputs,
      ...(['best', 'worst'] as const).map(end =>
        together(
          home.inputs,
          all.map(item => item[end])
        )
      )
    ]
      .flatMap(bothEnds)
      .slice(1)
  }
}
/** The years that the range still needs, once the settings are known one by one. */
export const rangeProbes = (home: Home, fig: Figure): Probe[] =>
  (endsOf(home, fig)?.ends ?? []).map(inputs => ({ inputs, files: home.files, fig }))
/** Every year calculated for what this house can still be, itself first, or nothing while some are missing. */
export function yearsOf(home: Home, fig: Figure): Figures[] | undefined {
  const found = undecided(home.inputs).length ? endsOf(home, fig) : { all: [], ends: bothEnds(home.inputs).slice(1) },
    years = [home.inputs, ...(found?.ends ?? [])].map(inputs => figuresFor(inputs, home.files, fig))
  if (!found || !years.every(item => item?.values[fig] !== undefined)) return
  return [...(years as Figures[]), ...found.all.flatMap(({ best, worst }) => [best.figures, worst.figures])]
}
/** The lowest and the highest figure of them. */
function rangeOf(home: Home, fig: Figure) {
  const years = yearsOf(home, fig)
  if (!years) return
  const values = years.map(item => item.values[fig]!)
  return { low: Math.min(...values), high: Math.max(...values), own: years[0] }
}

const waiting = (years: number) => L(`Encore ${years} années à calculer.`, `${years} years still to calculate.`)
export function rangeBox(home: Home, fig: Figure) {
  const open = undecided(home.inputs),
    { short, unit } = names()[fig]
  if (!open.length)
    return h(
      'p.reach',
      L('Isolation et équipements sont décidés.', 'Insulation and equipment are decided.'),
      bothEnds(home.inputs).length > 1
        ? L(
            ' Restent les volets automatiques : chaque chiffre va d’un bout de leur réglage à l’autre.',
            ' That leaves the automatic shutters: each figure goes from one end of their setting to the other.'
          )
        : null
    )
  const range = rangeOf(home, fig),
    head = h('b', short, L(' selon ce qui reste à décider', ' depending on what is still to be decided'))
  if (!range)
    return h(
      'div.reach',
      head,
      h('span.reachTrack', { 'aria-hidden': 'true' }),
      h('small', { role: 'status' }, waiting(lacking(home, fig) + 2))
    )
  const { low, high, own } = range,
    { limit } = ceilingOn(own, fig),
    top = Math.max(high, limit ?? 0) * 1.04,
    at = (value: number) => (100 * value) / top + '%'
  return h(
    'div.reach',
    head,
    h(
      'span.reachTrack',
      { 'aria-hidden': 'true' },
      h('i.span', { style: { left: at(low), width: (100 * (high - low)) / top + '%' } }),
      limit === undefined ? null : h('i.limit', { style: { left: at(limit) } }),
      h('i.own', { style: { left: at(own.values[fig]!) } })
    ),
    h(
      'small',
      L('de ', 'from '),
      h('b', n(low, digits[fig])),
      L(' à ', ' to '),
      h('b', n(high, digits[fig])),
      ' ' + unit,
      limit === undefined ? '' : L(', plafond ', ', ceiling ') + n(limit, digits[fig])
    )
  )
}
