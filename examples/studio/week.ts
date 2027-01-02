// A week of described offices, hour by hour: a further view of each figure. The pictures of the year add the hours up, and
// what makes offices other than a house is when people are there.
import { palette } from './color.ts'
import { isOffices } from './house-kind.ts'
import { L, n } from './i18n.ts'
import { h, show } from './live.ts'
import { fill, s } from './dom.ts'
import { phone } from './screen.ts'
import { reference, shown, state } from './store.ts'
import type { Child } from './dom.ts'
import type { Run } from './types.ts'

type Series = ArrayLike<number>
type Colour = keyof typeof palette
interface Band {
  name: string
  colour: Colour
  values: number[]
}
interface Said {
  title: string
  words: string
  body: Child
}

const inWeek = 168
/** Offices on screen, which alone have this view. */
export const hasWeek = () => isOffices(state.inputs)
export const showsWeek = () => state.view === 'week' && hasWeek() && !state.near && Boolean(shown()?.curves.need)

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
/** Whole weeks from Monday, as the year of the method starts. In summer the clock is an hour ahead of the sun. */
const cold = { weeks: range(1, 7), ahead: 0 },
  warm = { weeks: range(26, 33), ahead: 1 }
type Season = typeof cold
const meanWeek = (of: Series, { weeks, ahead }: Season) =>
  range(0, inWeek - 1).map(
    hour => weeks.reduce((sum, week) => sum + of[week * inWeek + hour - ahead], 0) / weeks.length
  )
/** The hours with people: what they give off is above that of an empty night. */
function peopled(run: Run, season: Season) {
  const people = meanWeek(run.curves.need!.people, season),
    [most, least] = [Math.max(...people), Math.min(...people)]
  return people.map(value => value > least + 0.12 * (most - least))
}
const sumOf = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)
const added = (bands: readonly Band[]) =>
  range(0, inWeek - 1).map(hour => sumOf(bands.map(({ values }) => values[hour])))

// ---- The drawing
const dayNames = () =>
  L(['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'], ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
/** Hours with people are light, and the others have the colour of the ground. `marks` are the heights that have a number. */
function frameOf(name: string, W: number, H: number, busy: readonly boolean[], top: number, marks: [number, string][]) {
  const plot = { left: 30, right: W - 2, top: 6, foot: H - 20 },
    X = (hour: number) => plot.left + ((plot.right - plot.left) * hour) / inWeek,
    Y = (value: number) => plot.foot - ((plot.foot - plot.top) * value) / top,
    lit = busy.map((yes, hour) => (yes ? `M${X(hour)} ${plot.top}H${X(hour + 1) + 0.3}V${plot.foot}H${X(hour)}Z` : '')),
    svg = s('svg.week', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': name })
  svg.append(
    s('rect', {
      ...{ x: plot.left, y: plot.top, width: plot.right - plot.left, height: plot.foot - plot.top },
      fill: palette.ground,
      opacity: 0.55
    }),
    s('path', { d: lit.join(''), fill: palette.paper }),
    ...dayNames().map((day, i) => s('text', { x: X(24 * i + 12), y: H - 5, 'text-anchor': 'middle' }, day)),
    ...marks.flatMap(([value, words]) => [
      s('path', { d: `M${plot.left} ${Y(value)}H${plot.right}`, stroke: palette.hair }),
      s('text', { x: plot.left - 5, y: Y(value) + 4, 'text-anchor': 'end' }, words)
    ])
  )
  return { svg, X, Y }
}
function marksTo(top: number): [number, string][] {
  const step = [0.5, 1, 2, 5, 10, 20, 50].find(size => top / size <= 4) ?? 100
  return range(1, Math.floor(top / step)).map(i => [i * step, n(i * step, step < 1 ? 1 : 0)])
}
function stacked(name: string, bands: readonly Band[], size: [number, number], busy: readonly boolean[], top: number) {
  const { svg, X, Y } = frameOf(name, ...size, busy, top, marksTo(top)),
    under = new Array<number>(inWeek).fill(0)
  for (const { values, colour } of bands) {
    const d = values.map((value, hour) => {
      const from = under[hour]
      under[hour] += value
      return value < top / 400 ? '' : `M${X(hour)} ${Y(from)}H${X(hour + 1) - 0.25}V${Y(under[hour])}H${X(hour)}Z`
    })
    svg.append(s('path', { d: d.join(''), fill: palette[colour] }))
  }
  return svg
}
const keyOf = (...items: (readonly [colour: Colour, name: string, line?: 'line' | 'dashed'] | undefined)[]) =>
  h(
    'p.weekKey',
    items.map(item => {
      if (!item) return null
      const [colour, name, line] = item
      return h('span', h(line ? 'i.' + line : 'i', { style: { color: palette[colour] } }), name)
    }),
    h('span', h('i.peopled'), L('heures avec du monde', 'hours with people'))
  )

// ---- What each figure adds up
/** The same two weeks for Bbio and for Cep: what is needed, or bought, in winter and in summer. */
function twoWeeks(run: Run, [W, H]: [number, number], unit: string, bandsOf: (season: Season, of: Run) => Band[]) {
  const before = reference(),
    seasons = [cold, warm].map(season => ({ bands: bandsOf(season, run), busy: peopled(run, season) })),
    // The scale has room for the building before the change too, so that a lower bar is a lower need.
    was = before?.curves.need ? [cold, warm].flatMap(season => added(bandsOf(season, before))) : [],
    top = 1.06 * Math.max(...seasons.flatMap(({ bands }) => added(bands)), ...was, 0.1),
    names = [L('De janvier à février', 'January and February'), L('En juillet et août', 'July and August')],
    size: [number, number] = phone() ? [W, 140] : [(W - 24) / 2, H]
  return {
    winter: seasons[0],
    body: [
      keyOf(...seasons[0].bands.map(({ colour, name }) => [colour, name] as const)),
      h(
        'div.weeks',
        seasons.map(({ bands, busy }, i) =>
          h(
            'figure',
            h('figcaption', h('b', names[i]), ' ', h('small', unit)),
            stacked(names[i], bands, size, busy, top)
          )
        )
      )
    ]
  }
}
const perM2 = (of: Series, season: Season, { inputs }: Run) =>
  meanWeek(of, season).map(value => value / inputs.officeSize)
function needWeek(run: Run, size: [number, number]): Said {
  const bandsOf = (season: Season, of: Run): Band[] => {
      const { heating, cooling, light } = of.curves.need!
      return [
        { name: L('chauffage', 'heating'), colour: 'heating', values: perM2(heating, season, of) },
        { name: L('froid', 'cooling'), colour: 'cooling', values: perM2(cooling, season, of) },
        { name: L('éclairage', 'lighting'), colour: 'use-light', values: perM2(light, season, of) }
      ]
    },
    { winter, body } = twoWeeks(run, size, L('besoin moyen, W par m²', 'mean need, W per m²'), bandsOf),
    heat = winter.bands[0].values,
    monday = sumOf(heat.slice(0, 24)),
    friday = sumOf(heat.slice(96, 120)),
    hours = winter.busy.filter(Boolean).length
  return {
    title: L('Ce que le bâtiment demande, heure par heure', 'What the building needs, hour by hour'),
    words:
      L(`Il y a du monde ${hours} heures sur 168.`, `There are people in it for ${hours} hours out of 168.`) +
      (monday > 1.15 * friday && friday > 0
        ? L(
            ` Après le week-end, le lundi demande ${n(monday / friday, 1)} fois le chauffage du vendredi.`,
            ` After the weekend, Monday needs ${n(monday / friday, 1)} times the heating of Friday.`
          )
        : ''),
    body
  }
}
function energyWeek(run: Run, size: [number, number]): Said {
  const bandsOf = (season: Season, of: Run): Band[] => {
      const energy = of.curves.energy! as Record<string, Series | undefined>
      return (
        [
          ['heating', L('chauffage', 'heating')],
          ['cooling', L('froid', 'cooling')],
          ['water', L('eau chaude', 'hot water')],
          ['fans', L('ventilateurs', 'fans')],
          ['light', L('éclairage', 'lighting')]
        ] as const
      ).flatMap(([use, name]) => {
        const values = energy['grid.' + use]
        return values ? [{ name, colour: `use-${use}` as const, values: perM2(values, season, of) }] : []
      })
    },
    { winter, body } = twoWeeks(run, size, L('électricité moyenne, W par m²', 'mean electricity, W per m²'), bandsOf),
    all = added(winter.bands),
    empty = sumOf(all.filter((_, hour) => !winter.busy[hour])) / (sumOf(all) || 1)
  return {
    title: L('L’électricité, heure par heure', 'Electricity, hour by hour'),
    words: L(
      `En hiver, ${n(100 * empty, 0)} % de l’électricité sert quand il n’y a personne.`,
      `In winter, ${n(100 * empty, 0)}% of the electricity is used while nobody is there.`
    ),
    body
  }
}
/** Of the hours of the year that are too hot, those that count and those without people. */
function hotHours({ felt, limit, excess, counted }: NonNullable<Run['curves']['summer']>) {
  let [counts, idle] = [0, 0]
  for (let hour = 0; hour < felt.length; hour++) {
    if (excess[hour] > 0 && counted[hour]) counts++
    else if (felt[hour] > limit[hour] && !counted[hour]) idle++
  }
  return { counts, idle }
}
function hotWords({ counts, idle }: ReturnType<typeof hotHours>) {
  if (!counts && !idle) return L('Aucune heure de l’année n’est trop chaude.', 'No hour of the year is too hot.')
  return (
    L(
      `Dans l’année, ${n(counts, 0)} heures trop chaudes comptent.`,
      `In the year ${n(counts, 0)} hours are too hot and count.`
    ) +
    (idle
      ? L(
          ` ${n(idle, 0)} autres ne comptent pas : il n’y a personne.`,
          ` ${n(idle, 0)} others do not count: nobody is there.`
        )
      : '')
  )
}
function heatWeek(run: Run, [W, H]: [number, number]): Said {
  const summer = run.curves.summer!,
    { felt, limit, counted } = summer,
    was = reference()?.curves.summer?.felt,
    over = (from: number) => sumOf(range(from, from + inWeek - 1).map(hour => Math.max(0, felt[hour] - limit[hour]))),
    // From Monday as the clock runs, the week with the most heat over the limit.
    first = range(20, 38)
      .map(week => week * inWeek - 1)
      .reduce((best, from) => (over(from) > over(best) ? from : best)),
    hours = range(first, first + inWeek - 1),
    low = Math.min(20, Math.floor(Math.min(...hours.map(hour => Math.min(felt[hour], was?.[hour] ?? 20))))),
    high = Math.max(30, ...hours.map(hour => Math.max(felt[hour], was?.[hour] ?? 0))) + 0.5,
    marks = range(Math.ceil(low / 5), Math.floor(high / 5)).map(i => [5 * i - low, 5 * i + '°'] as [number, string]),
    title = L('La semaine la plus chaude, heure par heure', 'The hottest week, hour by hour'),
    busy = hours.map(hour => counted[hour] > 0),
    { svg, X, Y } = frameOf(title, W, phone() ? 190 : H + 20, busy, high - low, marks),
    line = (of: Series) => hours.map((hour, i) => (i ? 'L' : 'M') + X(i + 0.5) + ' ' + Y(of[hour] - low)).join(''),
    above = (yes: boolean) =>
      hours
        .map((hour, i) =>
          felt[hour] > limit[hour] && busy[i] === yes
            ? `M${X(i)} ${Y(limit[hour] - low)}H${X(i + 1) + 0.2}V${Y(felt[hour] - low)}H${X(i)}Z`
            : ''
        )
        .join('')
  svg.append(
    s('path', { d: above(false), fill: palette['excess-pale'], opacity: 0.55 }),
    s('path', { d: above(true), fill: palette.excess }),
    s('path', { d: line(limit), fill: 'none', stroke: palette.soft, 'stroke-width': 1.3, 'stroke-dasharray': '4 3' }),
    ...(was ? [s('path', { d: line(was), fill: 'none', stroke: palette.mark, 'stroke-width': 1.3 })] : []),
    s('path', { d: line(felt), fill: 'none', stroke: palette.felt, 'stroke-width': 2 })
  )
  const cools = !['radiators', 'pump'].includes(run.inputs.plant)
  return {
    title,
    words:
      hotWords(hotHours(summer)) +
      (cools ? L(' Le DH se calcule sans la climatisation.', ' DH is calculated without the cooling.') : ''),
    body: [
      keyOf(
        ['felt', L('température ressentie', 'temperature felt'), 'line'],
        was ? ['mark', L('avant', 'before'), 'line'] : undefined,
        ['soft', L('limite de confort', 'comfort limit'), 'dashed'],
        ['excess', L('compte', 'counts')],
        ['excess-pale', L('ne compte pas', 'does not count')]
      ),
      svg
    ]
  }
}

let box: HTMLElement | undefined
export function renderWeek(root: HTMLElement, top: readonly Node[]) {
  box ??= Object.assign(document.createElement('section'), { className: 'weekView' })
  fill(root, ...top, box)
  const run = shown()!,
    size: [number, number] = [root.clientWidth, Math.max(190, Math.min(420, innerHeight - 430))],
    { title, words, body } = { bbio: needWeek, dh: heatWeek, cep: energyWeek }[state.fig](run, size)
  show(box, h('header', h('h2', title), h('p', words)), body)
}
