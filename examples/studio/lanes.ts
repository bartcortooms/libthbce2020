// Time drawn close up: stacked lanes over one time axis, all read at the same hour.
import { wholeOf } from './home-words.ts'
import { h, s, tooltip } from './dom.ts'
import { L, n, stamp, dayLabel, months, monthStart } from './i18n.ts'
import { linear, ticks, linePath } from './charts.ts'
import { palette } from './color.ts'
import { around, legal, monthOfDay, rowOf, text } from './tools.ts'
import type { HeatRun, Series, SummerCurves } from './types.ts'

const clockOf = (clock: number) => clock + L(' h', ':00')
const ignoreTouch = (act: (event: PointerEvent) => void) => (event: PointerEvent) => {
  if (event.pointerType !== 'touch') act(event)
}

type AtHour = (row: number) => number
/** A line, or a part of a stack. `v` and `was`, the house before, are read at a row of the year. */
export interface LaneItem {
  v: AtHour
  was?: AtHour | false | undefined
  colour: string
  name?: string | undefined
  /** A name for the tooltip only. */
  tip?: string | undefined
  width?: number
  dash?: boolean
}
export interface Lane {
  title: string
  unit: string
  height: number
  lines?: LaneItem[]
  stacks?: LaneItem[]
  /** The height of the whole stack in the house before. */
  wasTotal?: AtHour | undefined
  /** Fills between two curves where `when` holds. */
  fill?:
    { a: AtHour; b: AtHour; when: (row: number) => unknown; colour: string | ((row: number) => string) } | undefined
  digits?: number
  /** The axis starts at zero. */
  zero?: boolean
  /** Hours that do not count are veiled: see `off` of the chart. */
  off?: boolean
  /** A sentence of the tooltip. */
  note?: ((row: number) => string | undefined) | undefined
}
interface LanesView {
  W: number
  /** The first row, and how many. */
  from: number
  count: number
  lanes: Lane[]
  hour: number
  onPick: (hour: number) => void
  narrow: boolean
  off?: ((row: number) => boolean) | undefined
  /** Tells which hour is pointed at. */
  onPoint?: (row: number | undefined) => void
}
/** About how wide a title and its key are, in pixels. */
const wordsWide = (words: string[]) => words.reduce((acc, word) => acc + word.length * 6.9 + 27, 0)
const toneOf = (colour: string) => Object.entries(palette).find(([, value]) => value === colour)?.[0]
export function lanesChart({ W, from, count, lanes, hour, onPick, narrow, off, onPoint }: LanesView) {
  const left = narrow ? 40 : 46,
    right = 8,
    gap = 10
  // The key goes beside the title of its lane, or under it where the width is short.
  const named = (lane: Lane) => [...(lane.lines ?? []), ...(lane.stacks ?? [])].filter(item => item.name),
    apart = (lane: Lane) =>
      narrow ||
      wordsWide([lane.title, lane.unit, L('avant', 'before'), ...named(lane).map(item => item.name!)]) > W - left,
    roomOf = (lane: Lane) => (narrow || (apart(lane) && named(lane).length) ? 34 : 21),
    titleRoom = roomOf(lanes[0])
  const H = lanes.reduce((acc, lane) => acc + lane.height + roomOf(lane) + gap, 0) + 18
  // The day on which the clocks go back has 25 hours.
  const several = count > 25,
    band = (W - left - right) / count,
    x = (i: number) => left + band * (i + 0.5),
    rows = Array.from({ length: count }, (_, i) => around(from + i))
  const all = (lane: Lane) => [...(lane.lines ?? []), ...(lane.stacks ?? [])]
  const range = (item: LaneItem) => {
    const list = rows.map(item.v)
    return n(Math.min(...list), 0) + '–' + n(Math.max(...list), 0)
  }
  const svg = s('svg.lanes', {
    viewBox: `0 0 ${W} ${H}`,
    style: { 'max-width': W + 'px' },
    role: 'img',
    'aria-label':
      dayLabel(legal(from)[0]) +
      (several ? L(' au ', ' to ') + dayLabel(legal(around(from + count - 1))[0]) : '') +
      '. ' +
      lanes
        .map(
          lane =>
            lane.title +
            L(' : ', ': ') +
            all(lane)
              .map(item => [item.name, range(item)].filter(Boolean).join(' '))
              .join(', ') +
            ' ' +
            lane.unit
        )
        .join(' ; ')
  })
  let y0 = 0
  for (const lane of lanes) {
    const top = y0 + roomOf(lane),
      low = top + lane.height,
      { lines = [], stacks = [] } = lane
    // The title of a lane carries its key, so no separate legend is needed.
    const title = s(
      'text.laneTitle',
      { x: left, y: y0 + (narrow ? 12 : 13) },
      s('tspan.t', lane.title),
      lane.unit ? s('tspan.keyName', ' ' + lane.unit) : null
    )
    const keys: (Omit<LaneItem, 'v'> & { block?: boolean })[] = [...lines, ...stacks]
      .filter(item => item.name)
      .map(item => ({ ...item, block: stacks.includes(item) }))
    if ((lane.wasTotal || lines.some(line => line.was)) && keys.length)
      keys.push({ name: L('avant', 'before'), colour: palette.mark })
    const second = apart(lane) && keys.length ? s('text.laneTitle', { x: left, y: y0 + 27 }) : title
    keys.forEach((item, i) =>
      second.append(
        s(
          'tspan.key',
          { fill: item.colour, dx: second !== title ? (i ? 7 : 0) : 12 },
          item.dash ? '┅ ' : item.block ? '■ ' : '━ '
        ),
        s('tspan.keyName', item.name)
      )
    )
    svg.append(title)
    if (second !== title) svg.append(second)
    const values = [
      ...lines.flatMap(line => rows.flatMap(r => (line.was ? [line.v(r), line.was(r)] : [line.v(r)]))),
      ...(stacks.length
        ? rows.flatMap(r => [stacks.reduce((acc, item) => acc + item.v(r), 0), lane.wasTotal?.(r) ?? 0])
        : [])
    ].filter(Number.isFinite)
    let lo = lane.zero ? 0 : Math.min(...values),
      hi = Math.max(...values)
    if (!lane.zero) {
      const pad = Math.max(0.5, (hi - lo) * 0.05)
      lo -= pad
      hi += pad
    }
    if (hi - lo < 1e-6) hi = lo + 1
    const y = linear(lo, hi, low, top)
    if (lane.off)
      rows.forEach((r, i) => {
        if (off?.(r)) svg.append(s('rect.void', { x: x(i) - band / 2, y: top, width: band + 0.3, height: lane.height }))
      })
    for (const mark of ticks(lo, hi, lane.height > 90 ? 4 : 2))
      svg.append(
        s('line.grid', { x1: left, x2: W - right, y1: y(mark), y2: y(mark) }),
        text(left - 6, y(mark) + 4, n(mark, 1) + (lane.unit === '°C' ? '°' : ''), 'axis', 'end')
      )
    if (lane.fill) {
      const { a, b, when, colour } = lane.fill,
        air = band > 5 ? 0.6 : 0
      rows.forEach((r, i) => {
        if (when(r))
          svg.append(
            s('rect', {
              x: x(i) - band / 2 + air,
              y: Math.min(y(a(r)), y(b(r))),
              width: band - 2 * air,
              height: Math.max(0.5, Math.abs(y(a(r)) - y(b(r)))),
              fill: typeof colour === 'function' ? colour(r) : colour
            })
          )
      })
    }
    if (stacks.length)
      rows.forEach((r, i) => {
        let base = 0
        for (const item of stacks) {
          const value = item.v(r)
          if (value > 0)
            svg.append(
              s('rect', {
                x: x(i) - band * 0.4,
                y: y(base + value),
                width: band * 0.8,
                height: Math.max(0, y(base) - y(base + value)),
                fill: item.colour,
                'data-part': toneOf(item.colour)
              })
            )
          base += Math.max(0, value)
        }
        const was = lane.wasTotal?.(r)
        if (was! > 0)
          svg.append(s('line.before', { x1: x(i) - band * 0.5, x2: x(i) + band * 0.5, y1: y(was!), y2: y(was!) }))
      })
    for (const line of lines) {
      if (line.was) svg.append(s('path.line.before', { d: linePath(rows.map(line.was), x, y) }))
      svg.append(
        s('path.line', {
          d: linePath(rows.map(line.v), x, y),
          stroke: line.colour,
          'stroke-width': line.width ?? 1.8,
          'stroke-dasharray': line.dash ? '5 4' : undefined
        })
      )
    }
    svg.append(s('line.base', { x1: left, x2: W - right, y1: low, y2: low }))
    y0 = low + gap
  }
  const foot = y0 + 6
  rows.forEach((r, i) => {
    const [day, clock] = legal(r)
    if (clock === 0 || i === 0)
      svg.append(s('line.day', { x1: x(i) - band / 2, x2: x(i) - band / 2, y1: titleRoom - 4, y2: foot - 8 }))
    if (several && clock === (narrow ? 12 : 13)) {
      // More than three days leave no room on a phone: the date is a number, with its month at first and when it changes.
      const date = dayLabel(day),
        name = !narrow
          ? date + (count > 100 ? '' : ', ' + clockOf(13))
          : count > 100 && i > 24 && !/^1(er)? /.test(date)
            ? date.split(' ')[0]
            : date
      svg.append(text(x(i), foot + 8, name, 'axis dayName', 'middle'))
    } else if (
      (several && !narrow && band * 6 > 76 && (clock === 6 || clock === 19)) ||
      (!several && clock % (narrow ? 6 : 4) === 0)
    )
      svg.append(text(x(i), foot + 8, clockOf(clock), 'axis', 'middle'))
  })
  if (several)
    rows.forEach((r, i) => {
      const [day, clock] = legal(r)
      if (clock !== 0 && i !== 0) return
      const end = rows.findIndex((other, k) => k > i && legal(other)[0] !== day)
      svg.append(
        s('rect.spotlight', {
          'data-part': 'day-' + day,
          x: x(i) - band / 2,
          y: titleRoom - 4,
          width: ((end < 0 ? rows.length : end) - i) * band,
          height: foot - titleRoom - 4
        })
      )
    })
  const hover = s('rect.hover', { y: titleRoom - 4, width: band, height: foot - titleRoom - 4, visibility: 'hidden' }),
    i0 = rows.indexOf(hour)
  svg.append(hover)
  if (i0 >= 0) svg.append(s('line.cursor', { y1: titleRoom - 4, y2: foot - 8, x1: x(i0), x2: x(i0) }))
  const at = (event: MouseEvent) => {
    const box = svg.getBoundingClientRect()
    return Math.max(0, Math.min(count - 1, Math.floor((((event.clientX - box.left) / box.width) * W - left) / band)))
  }
  svg.addEventListener(
    'pointermove',
    ignoreTouch(event => {
      const i = at(event),
        r = rows[i]
      mark(i)
      onPoint?.(r)
      tooltip(
        event,
        h(
          'div',
          h('b', stamp(r)),
          lanes.map(lane =>
            all(lane)
              .filter(item => item.name || item.tip)
              .map(item =>
                h(
                  'div',
                  (item.name ?? item.tip) + ' ',
                  h('b', n(item.v(r), lane.digits ?? 1) + ' ' + lane.unit),
                  item.was ? h('span.muted', L(' · avant ', ' · before ') + n(item.was(r), lane.digits ?? 1)) : ''
                )
              )
          ),
          lanes.map(lane => (lane.note?.(r) ? h('div', h('b', lane.note(r))) : null)),
          h(
            'div.muted',
            several
              ? L('Cliquez pour ouvrir cette heure', 'Click to open this hour')
              : L('Cliquez pour choisir cette heure', 'Click to choose this hour')
          )
        )
      )
    })
  )
  /** The hour that is pointed at here, or in the picture beside this one. */
  function mark(i: number) {
    hover.setAttribute('x', x(Math.max(0, i)) - band / 2)
    hover.setAttribute('visibility', i < 0 ? 'hidden' : 'visible')
  }
  svg.addEventListener('pointerleave', event => {
    mark(-1)
    onPoint?.(undefined)
    tooltip(event)
  })
  svg.addEventListener('click', event => onPick(rows[at(event)]))
  return Object.assign(svg, { point: (row: number | undefined) => mark(row === undefined ? -1 : rows.indexOf(row)) })
}

/** The days drawn: those in which DH counts hours, a little wider. */
export function warmDays(...runs: (HeatRun | undefined)[]): [first: number, end: number] {
  let first = 365,
    last = 0
  for (const run of runs)
    if (run)
      run.curves.summer.counted.forEach((counts, i) => {
        if (counts) {
          const [day] = legal(i)
          first = Math.min(first, day)
          last = Math.max(last, day)
        }
      })
  return first > last ? [120, 273] : [Math.max(0, first - 4), Math.min(365, last + 5)]
}

/** The hour of a day that exceeds the limit most among those that count, or the hottest one when none does. */
export function hottest({ curves: { summer } }: HeatRun, day: number) {
  const rows = Array.from({ length: 24 }, (_, clock) => rowOf(day, clock)),
    top = (series: Series) => rows.reduce((best, r) => (series[r] > series[best] ? r : best))
  const worst = top(summer.excess)
  return summer.excess[worst] > 0 ? worst : top(summer.felt)
}

/** The most that one day of the year adds to DH, in any of these houses. */
function mostInADay(...runs: (HeatRun | undefined)[]) {
  let most = 0
  for (const run of runs) {
    const sums = new Float64Array(365)
    run?.curves.summer.excess.forEach((value, i) => (sums[legal(i)[0]] += value))
    most = Math.max(most, ...sums)
  }
  return most
}

/** Every day of the warm season: how hot it felt against the limit, and what each day adds to DH. */
interface SeasonView {
  W: number
  H: number
  run: HeatRun
  before: HeatRun | undefined
  hour: number | undefined
  onPick: (hour: number) => void
  narrow: boolean
  /** Other days than those of the warm season, in the order they are read. */
  days?: number[] | undefined
}
/** The same in words, for who cannot see it. */
function seasonWords(shown: number[], dh: number[]) {
  const hot = dh.filter(value => value > 0).length,
    many = hot > 1 ? 's' : '',
    most = Math.max(...dh),
    [first, last, worst] = [shown[0], shown.at(-1)!, shown[dh.indexOf(most)]].map(dayLabel)
  return L(
    `Jour par jour, du ${first} au ${last} : ` +
      (hot ? `${hot} jour${many} de degrés-heures, au plus ${n(most, 0)} °C·h le ${worst}.` : 'aucun degré-heure.'),
    `Day by day, ${first} to ${last}: ` +
      (hot ? `${hot} day${many} of degree-hours, at most ${n(most, 0)} °C·h on ${worst}.` : 'no degree-hour.')
  )
}
/** The room that the name of the bars takes at their left, on a computer. */
const barsName = 210
/**
 * What the lines and the colours mean. A brace that starts over the name of the bars would cross it: that name then
 * stands above it, in line with the words of the brace.
 */
function seasonKeys(
  W: number,
  { left, mid, brace }: { left: number; mid: number; brace: number },
  narrow: boolean,
  compared: string | undefined
) {
  const key = (colour: string, name: string, mark = '━ ', dx = narrow ? 8 : 12) => [
    s('tspan.key', { fill: colour, dx }, mark),
    s('tspan.keyName', name)
  ]
  if (narrow)
    return [
      s(
        'text.laneTitle',
        { x: left, y: 12 },
        key(palette.felt, L('ressenti', 'felt'), '━ ', 0),
        key(palette.ink, L('limite', 'limit'), '┅ '),
        key(palette.cooling, L('dehors', 'outside')),
        key(palette.excess, L('compté', 'counted'), '■ ')
      )
    ]
  return [
    s(
      'text.laneTitle',
      { x: left + 4, y: 13 },
      s('tspan.keyName', L('Maximum de chaque jour :', 'Maximum of each day:')),
      key(palette.felt, W < 960 ? L('ressenti', 'felt') : L('ressenti dedans', 'felt indoors')),
      key(palette.ink, W < 960 ? L('limite', 'limit') : L('limite de confort', 'comfort limit'), '┅ '),
      key(palette.cooling, L('dehors', 'outside')),
      key(palette.excess, L('plus grand excès compté', 'largest counted excess'), '■ '),
      compared ? key(palette.mark, compared) : ''
    ),
    text(
      left + 4,
      brace < left + barsName ? mid - 9 : mid + 6,
      L('Degrés-heures ajoutés par jour', 'Degree-hours added per day'),
      'keyName'
    )
  ]
}
export function season({ W, H, run, before, hour, onPick, narrow, days }: SeasonView) {
  const [first, last] = warmDays(run, before),
    shown = days ?? Array.from({ length: last - first }, (_, i) => first + i),
    count = shown.length,
    left = narrow ? 30 : 46,
    right = 8
  const daily = (item: HeatRun, key: keyof SummerCurves, sum?: boolean) =>
    Array.from({ length: count }, (_, i) => {
      let out = sum ? 0 : -Infinity
      for (let c = 0; c < 24; c++) {
        const v = item.curves.summer[key][rowOf(shown[i], c)]
        out = sum ? out + v : Math.max(out, v)
      }
      return out
    })
  const felt = daily(run, 'felt'),
    out = daily(run, 'out'),
    limit = daily(run, 'limit'),
    dh = daily(run, 'excess', true),
    worst = Array.from({ length: count }, (_, i) => hottest(run, shown[i]))
  const was = before && daily(before, 'felt'),
    dhWas = before && daily(before, 'excess', true)
  const top = 26,
    low = H - 22,
    mid = low - (narrow ? 62 : 76)
  const band = (W - left - right) / count,
    x = (i: number) => left + band * (i + 0.5)
  const lo = Math.min(...felt, ...out, ...(was ?? [])) - 0.5,
    // In a cold month the limit stands above everything else.
    hi = Math.max(...felt, ...out, ...limit, ...(was ?? [])) + 0.8,
    y = linear(lo, hi, mid - 14, top)
  // What a day adds keeps the scale of the year, so that a mild month does not look like the heatwave.
  const most = days ? mostInADay(run, before) : Math.max(...dh, ...(dhWas ?? []))
  const yd = linear(0, Math.max(most, 1), low, mid + 8)
  const total = dh.reduce((p, q) => p + q, 0)
  /** Days on which nothing can count are grey, as in the three days and the hour. */
  const uncounted = () =>
    shown.flatMap((day, i) =>
      Array.from({ length: 24 }, (_, c) => run.curves.summer.counted[rowOf(day, c)]).some(Boolean)
        ? []
        : s('rect.void', { x: x(i) - band / 2, y: top - 4, width: band + 0.3, height: low - top + 4 })
    )
  function dates() {
    // A few weeks can hold no first of a month: they are dated through.
    const step = Math.ceil(count / (narrow ? 4 : 8)),
      dated = days && count <= 45,
      name = (i: number, word: string) => text(x(i) - band / 2 + 5, low + 16, word, 'axis')
    return [
      ...(dated ? shown.flatMap((day, i) => (i % step ? [] : name(i, dayLabel(day)))) : []),
      ...months().flatMap((word, m) => {
        const i = shown.indexOf(monthStart(m) / 24)
        if (i < 0) return []
        const line = s('line.day', { x1: x(i) - band / 2, x2: x(i) - band / 2, y1: top - 4, y2: low })
        return count - i > 12 && !dated ? [line, name(i, word)] : line
      })
    ]
  }
  /** The brace, and where it starts. */
  function brace() {
    // In a mild part of the year no run of days stands out: a brace over a hundredth of the figure says nothing.
    if (total < (days ? Math.max(1, run.report.dh.value / 10) : 1)) return { from: W, parts: [] }
    // The longest-lasting contribution: the run of days around the worst one.
    const best = dh.indexOf(Math.max(...dh))
    let a = best,
      b = best
    while (a > 0 && dh[a - 1] > 0) a--
    while (b < count - 1 && dh[b + 1] > 0) b++
    const share = n((100 * dh.slice(a, b + 1).reduce((p, q) => p + q, 0)) / (days ? run.report.dh.value : total), 0),
      long = b - a + 1,
      whole = days ? L('de l’année', 'of the year') : L('du total', 'of the total')
    const words =
      long === 1
        ? L(`1 jour fait ${share} % ${whole}`, `1 day makes ${share}% ${whole}`)
        : L(`${long} jours de suite font ${share} % ${whole}`, `${long} days in a row make ${share}% ${whole}`)
    const centre = (x(a) + x(b)) / 2,
      half = words.length * 3.4,
      anchor =
        centre + half > W - right ? 'end' : centre - half < (narrow ? left : left + barsName) ? 'start' : 'middle'
    const from = x(a) - band / 2,
      parts = [
        s('path.brace', { d: `M${from} ${mid + 2}V${mid - 4}H${x(b) + band / 2}V${mid + 2}` }),
        text(
          anchor === 'middle'
            ? centre
            : anchor === 'end'
              ? Math.max(x(b) + band / 2, centre)
              : Math.max(x(a), narrow ? left : left + barsName),
          mid - 9,
          words,
          'note',
          anchor
        )
      ]
    return { from, parts }
  }
  const svg = s('svg.lanes.season', {
    viewBox: `0 0 ${W} ${H}`,
    style: { 'max-width': W + 'px' },
    role: 'img',
    'aria-label': seasonWords(shown, dh)
  })
  if (days) svg.append(...uncounted())
  const light = (name: string, from: number, to: number) =>
    from >= 0 &&
    svg.append(
      s('rect.spotlight', {
        'data-part': name,
        x: x(from) - band / 2,
        y: top - 4,
        width: (to - from + 1) * band,
        height: low - top + 4
      })
    )
  for (let m = 0; m < 12; m++) {
    const of = shown.flatMap((day, i) => (monthOfDay(day) === m ? [i] : []))
    if (of.length) light('month-' + m, of[0], of.at(-1)!)
  }
  if (days) shown.forEach((day, i) => light('day-' + day, i, i))
  for (const mark of ticks(lo, hi, 4))
    svg.append(
      s('line.grid', { x1: left, x2: W - right, y1: y(mark), y2: y(mark) }),
      text(left - 6, y(mark) + 4, n(mark, 1) + '°', 'axis', 'end')
    )
  svg.append(...dates())
  // The excess is filled at the hour of the day that counts most. The lines are daily maxima, empty hours included.
  worst.forEach((r, i) => {
    if (dh[i] <= 0) return
    const { felt: values, limit: limits } = run.curves.summer
    svg.append(
      s('rect.counted', {
        x: x(i) - band / 2,
        y: y(values[r]),
        width: band + 0.3,
        height: y(limits[r]) - y(values[r]),
        fill: palette.excess,
        opacity: 0.75,
        'data-excess': values[r] - limits[r]
      })
    )
  })
  const line = (values: number[], colour: string, width: number, dash?: string) =>
    s('path.line', { d: linePath(values, x, y), stroke: colour, 'stroke-width': width, 'stroke-dasharray': dash })
  svg.append(line(out, palette.cooling, 1.3))
  if (was) svg.append(s('path.line.before', { d: linePath(was, x, y) }))
  svg.append(line(limit, palette.ink, 1.6, '6 4'), line(felt, palette.felt, 2.4))
  dh.forEach((value, i) => {
    if (value > 0)
      svg.append(
        s('rect', {
          x: x(i) - band * 0.4,
          y: yd(value),
          width: band * 0.8,
          height: Math.max(0.6, low - yd(value)),
          fill: palette.excess
        })
      )
    if ((dhWas?.[i] as number) > 0)
      svg.append(
        s('line.before', { x1: x(i) - band * 0.5, x2: x(i) + band * 0.5, y1: yd(dhWas![i]), y2: yd(dhWas![i]) })
      )
  })
  svg.append(s('line.base', { x1: left, x2: W - right, y1: low, y2: low }))
  const { from, parts } = brace()
  svg.append(...seasonKeys(W, { left, mid, brace: from }, narrow, before && wholeOf(before.house).before))
  svg.append(...parts)
  const veil = s('rect.unread', { x: W, y: top - 6, width: 0, height: low - top + 6 }),
    today = hour === undefined ? -1 : shown.indexOf(legal(hour)[0])
  svg.append(veil)
  if (today >= 0 && today < count) svg.append(s('line.cursor', { x1: x(today), x2: x(today), y1: top - 4, y2: low }))
  const at = (event: MouseEvent) => {
    const box = svg.getBoundingClientRect()
    return Math.max(0, Math.min(count - 1, Math.floor((((event.clientX - box.left) / box.width) * W - left) / band)))
  }
  svg.addEventListener(
    'pointermove',
    ignoreTouch(event => {
      const i = at(event)
      tooltip(
        event,
        h(
          'div',
          h('b', dayLabel(shown[i])),
          h('div', L('Ressenti au plus chaud ', 'Peak felt ') + n(felt[i], 1) + ' °C'),
          h('div', L('Limite ', 'Limit ') + n(limit[i], 1) + ' °C'),
          h('div', L('Dehors au plus chaud ', 'Peak outside ') + n(out[i], 1) + ' °C'),
          h(
            'div',
            L('Ajoute ', 'Adds '),
            h('b', n(dh[i], 1) + ' °C·h'),
            dh[i] > 0
              ? L(', au plus ', ', at most ') +
                  n(run.curves.summer.excess[worst[i]], 1) +
                  L(' °C de trop à ', ' °C too much at ') +
                  clockOf(legal(worst[i])[1])
              : '',
            dhWas ? h('span.muted', L(' · avant ', ' · before ') + n(dhWas[i], 1)) : ''
          ),
          h('div.muted', L('Cliquez pour ouvrir ces jours', 'Click to open these days'))
        )
      )
    })
  )
  svg.addEventListener('pointerleave', event => tooltip(event))
  svg.addEventListener('click', event => {
    onPick(worst[at(event)])
  })
  return {
    svg,
    grow(day: number) {
      const i = Math.max(0, Math.min(count, day - first))
      veil.setAttribute('x', left + band * i)
      veil.setAttribute('width', Math.max(0, W - left - band * i))
    }
  }
}
