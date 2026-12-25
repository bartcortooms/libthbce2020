// What moved a figure, as steps from the house before to the house after: each part of the figure that changed is a bar
// that starts where the one before it ended.
import { h } from './live.ts'
import { L, fixed, n } from './i18n.ts'
import { ceilingOn, digits, figuresOf, visible } from './figures.ts'
import { partsOf } from './sum.ts'
import { legal } from './tools.ts'
import type { Figure, HeatRun, Run, ShownRun } from './types.ts'

/** How many days make the heatwave of a year: the hottest ones outside. */
const heatwave = 10
/** DH in three parts: the hottest days, their nights, and the rest of the year. Its months would say less of a change. */
function heatParts(run: HeatRun): [name: string, size: number][] {
  const { out, excess } = run.curves.summer,
    sums = new Float64Array(365)
  out.forEach((value, hour) => {
    sums[legal(hour)[0]] += value
  })
  const hottest = new Set([...sums.keys()].sort((a, b) => sums[b] - sums[a]).slice(0, heatwave))
  let day = 0,
    night = 0,
    rest = 0
  excess.forEach((value, hour) => {
    const [date, clock] = legal(hour)
    if (!hottest.has(date)) rest += value
    else if (clock >= 8 && clock < 22) day += value
    else night += value
  })
  return [
    [L('canicule, le jour', 'heatwave, by day'), day],
    [L('canicule, la nuit', 'heatwave, by night'), night],
    [L('reste de l’été', 'rest of the summer'), rest]
  ]
}
export const partsFor = (run: Run, fig: Figure): [name: string, size: number][] =>
  fig === 'dh' ? heatParts(run as HeatRun) : partsOf(run as ShownRun, fig).map(([size, , name]) => [name, size])

/** The steps from `before` to `after`, or nothing where no part moved. */
export function fall(before: Run, after: Run, fig: Figure) {
  const A = new Map(partsFor(before, fig)),
    B = new Map(partsFor(after, fig)),
    d = digits[fig],
    [from, to] = [before, after].map(run => figuresOf(run.report)),
    [a, b] = [from.values[fig]!, to.values[fig]!],
    ruler = ceilingOn(to, fig),
    { limit } = ruler,
    old = ceilingOn(from, fig),
    was = old.key === ruler.key ? old.limit : undefined
  const steps = [...new Set([...A.keys(), ...B.keys()])]
    .map((name): [string, number] => [name, (B.get(name) ?? 0) - (A.get(name) ?? 0)])
    .filter(([, delta]) => visible(fig, delta))
  if (!steps.length) return null
  let at = a
  const lines = steps.map(([name, delta]) => {
    const start = at
    at += delta
    return { name, delta, start, end: at }
  })
  const points = [a, b, ...lines.map(line => line.end)],
    low = Math.min(...points),
    high = Math.max(...points),
    span = Math.max(high - low, high * 0.02),
    // The ceiling is drawn when it is near enough for the steps to stay readable.
    near = limit !== undefined && limit - low < span * 6 && limit > low - span ? limit : undefined
  const top = Math.max(high, near ?? 0),
    floor = Math.min(low, near ?? low),
    reach = Math.max(top - floor, 0.12 * top, 1e-9),
    // The whole bars are cut at their foot, where they would leave no room for the steps.
    start = floor - reach * 0.55 < 0.12 * top ? 0 : floor - reach * 0.55,
    end = top + reach * 0.06,
    x = (value: number) => (100 * (value - start)) / (end - start)
  const row = (cls: string, name: string, [one, other]: [number, number], text: string) =>
    h(
      'div.step',
      { class: cls },
      h('span', name),
      h(
        'div.stepTrack',
        near === undefined ? null : h('i.stepLimit', { style: { left: x(near) + '%' } }),
        h('i.stepBar', {
          style: {
            left: x(Math.min(one, other)) + '%',
            width: Math.max(0.5, x(Math.max(one, other)) - x(Math.min(one, other))) + '%'
          }
        })
      ),
      h('b', text)
    )
  const torn = start ? ' torn' : ''
  return h(
    'div.fall',
    {
      role: 'img',
      'aria-label':
        L(`De ${n(a, d)} à ${n(b, d)} : `, `From ${n(a, d)} to ${n(b, d)}: `) +
        steps.map(([name, delta]) => name + ' ' + fixed(delta, d, true)).join(', ')
    },
    row('whole' + torn, L('avant', 'before'), [start, a], n(a, d)),
    lines.map(({ name, delta, start: p, end: q }) =>
      row(delta < 0 ? 'down' : 'up', name, [p, q], fixed(delta, d, true))
    ),
    row('whole after' + torn, L('après', 'after'), [start, b], n(b, d)),
    near === undefined
      ? null
      : h(
          'div.step.stepScale',
          h('span'),
          h(
            'div.stepTrack',
            h(
              'em',
              { class: x(near) > 60 ? 'end' : '', style: { left: x(near) + '%' } },
              (ruler.key === 'cepNr' ? L('plafond Cep,nr ', 'Cep,nr ceiling ') : L('plafond ', 'ceiling ')) + n(near, d)
            )
          ),
          h('b')
        ),
    fig === 'dh'
      ? h('p.moves', L(`Canicule : les ${heatwave} jours les plus chauds.`, `Heatwave: the ${heatwave} hottest days.`))
      : null,
    limit !== undefined && was !== undefined && visible(fig, limit - was)
      ? h(
          'p.moves',
          L(
            `Le plafond change aussi : ${n(was, d)} → ${n(limit, d)}.`,
            `The ceiling changes too: ${n(was, d)} → ${n(limit, d)}.`
          )
        )
      : null
  )
}
