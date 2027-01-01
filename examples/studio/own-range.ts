// What a described house can still give: every setting that is not decided yet at its best and at its worst, one by one
// and then all together. Each end is a calculated year. Nothing here is a guess between two of them.
import { h } from './live.ts'
import { L, n } from './i18n.ts'
import { relevant } from './changes.ts'
import { effectOf, lackingProbes, quickly } from './effects.ts'
import { ceilingOn, digits, incomparable, names, tooLowWords } from './figures.ts'
import { refusal } from './equipment.ts'
import { bothEnds } from './ends.ts'
import { stillOpen } from './kinds.ts'
import { atAllHours, hoursOpen } from './own-water.ts'
import { decisions, describedBy, type Decision } from './own.ts'
import { signature } from './options.ts'
import { countsOf, panesOf } from './pane-words.ts'
import { chosenFigures, comesSoon, figuresFor } from './results.ts'
import type { Effect, Home, Point } from './effects.ts'
import type { Probe } from './results.ts'
import type { Figure, Figures, Inputs } from './types.ts'

/** The settings that are not decided and have more than one choice in this house. */
export const undecided = (inputs: Inputs): Decision[] => {
  const { decided = [] } = describedBy(inputs).own
  return decisions.filter(
    key =>
      relevant(key, inputs) &&
      !decided.includes(key) &&
      // The setting is that of kind A, which no window may have any more.
      !(key === 'glass' && panesOf(inputs) && !countsOf(inputs).A) &&
      stillOpen(key, inputs).length > 1
  )
}
/** One choice of each setting together. One that the calculation refuses beside the others stays as it is. */
const together = (inputs: Inputs, points: Point[]) =>
  points.reduce((house, { patch }) => {
    const next = { ...house, ...patch }
    return refusal(next) ? house : next
  }, inputs)
/**
 * One house as every year it can be: both ends of its automatic shutters, and every heating time of its tank while nobody
 * has given it. Bbio knows no hot water.
 */
const yearsIn = (inputs: Inputs, fig: Figure) => (fig === 'bbio' ? [inputs] : atAllHours(inputs)).flatMap(bothEnds)
function endsOf(home: Home, fig: Figure) {
  const effects = undecided(home.inputs).map(key => effectOf(key, fig, home, stillOpen(key, home.inputs)))
  if (!effects.every(item => item?.whole)) return
  const all = effects as Effect[],
    extremes = all.length ? (['best', 'worst'] as const) : []
  return {
    all,
    // The hours and the other end of the shutters belong to the house itself, and to both of its extremes.
    ends: [
      home.inputs,
      ...extremes.map(end =>
        together(
          home.inputs,
          all.map(item => item[end])
        )
      )
    ]
      .flatMap(inputs => yearsIn(inputs, fig))
      .slice(1)
  }
}
/** The years that the range still needs, once the settings are known one by one. */
export const rangeProbes = (home: Home, fig: Figure): Probe[] =>
  quickly((endsOf(home, fig)?.ends ?? []).map(inputs => ({ inputs, files: home.files, fig })))
/**
 * The years of a range that was shown. It rests on the fast calculation, and stands still: the library gives another DH for
 * some of them later, and a range that moves by that looks like a mistake.
 */
const settled = new Map<string, Figures[]>()
/**
 * Every year calculated for what this house can still be, itself first, or nothing while some are missing. The house
 * itself is on screen with the figures of the library, so the range waits for those and holds them.
 */
export function yearsOf(home: Home, fig: Figure): Figures[] | undefined {
  const name = [fig, signature(home.inputs, home.files), ...undecided(home.inputs)].join(),
    before = settled.get(name)
  if (before) return before
  const found = endsOf(home, fig),
    own = bothEnds(home.inputs).map(inputs => chosenFigures(inputs, home.files, fig)),
    others = found?.ends.map(inputs => figuresFor(inputs, home.files, fig)) ?? []
  if (!found || ![...own, ...others].every(item => item?.values[fig] !== undefined)) return
  const years = [
    ...(own as Figures[]),
    ...(others as Figures[]),
    ...found.all.flatMap(({ best, worst }) => [best.figures, worst.figures])
  ]
  settled.set(name, years)
  return years
}
/** The years that are missing, and how many those are. The two extremes are only known when every setting is. */
function toCome(home: Home, fig: Figure): [count: number, probes: Probe[]] {
  const open = undecided(home.inputs).length > 0
  if (endsOf(home, fig)) {
    const probes = rangeProbes(home, fig).filter(({ inputs, files }) => !figuresFor(inputs, files, fig))
    return [probes.length, probes]
  }
  const probes = lackingProbes(home, fig)
  return [probes.length + yearsIn(home.inputs, fig).length * (open ? 3 : 1) - 1, probes]
}
/** The lowest and the highest figure of them. */
export function rangeOf(home: Home, fig: Figure) {
  const years = yearsOf(home, fig)
  if (!years) return
  const values = years.map(item => item.values[fig]!)
  return {
    low: Math.min(...values),
    high: Math.max(...values),
    own: years[0],
    fast: years.some(({ fast }) => fast)
  }
}

/** What stands in the place of the range. A count of what the fast calculation gives would be over before one can read it. */
export function waiting(home: Home, fig: Figure) {
  const [years, probes] = toCome(home, fig)
  return comesSoon(probes, home, fig)
    ? L('Calcul en cours…', 'Calculating…')
    : L(
        `Encore ${years} année${years > 1 ? 's' : ''} à calculer.`,
        `${years} year${years > 1 ? 's' : ''} still to calculate.`
      )
}
export function rangeBox(home: Home, fig: Figure) {
  const open = undecided(home.inputs),
    { short, unit } = names()[fig]
  if (!open.length && !hoursOpen(home.inputs))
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
      h('small', { role: 'status' }, waiting(home, fig))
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
    ),
    incomparable(fig, own) ? h('small', tooLowWords()) : null
  )
}
