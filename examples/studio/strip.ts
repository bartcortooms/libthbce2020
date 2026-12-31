// The year under the picture, and the one control for time. A frame lies on what is shown. It moves, and each of its edges
// goes to the day where it is let go. The buttons over it give the usual lengths, so that nobody has to find a gesture.
import { h, fill, tooltip } from './dom.ts'
import { L, dayLabel, monthNames, monthStart, months, n, signed, stamp } from './i18n.ts'
import { byMonth, most, paint, reading } from './band.ts'
import { palette } from './color.ts'
import { look } from './look.ts'
import { slim } from './screen.ts'
import {
  covers,
  daysShown,
  edgeAt,
  isDrawn,
  movedBy,
  movedTo,
  peakIn,
  rangeOf,
  shifted,
  showDays,
  stepOf,
  timeWords,
  toNext,
  toWidth,
  widthOf,
  withEdge
} from './time.ts'
import { animate, around, ease, holds, legal, lengthOf, rowOf } from './tools.ts'
import type { Key, Reading } from './band.ts'
import type { Child } from './dom.ts'
import type { Edge, Moment, Width } from './time.ts'
import type { Figure, Range, Run } from './types.ts'

const legend = (entries: Key[]) =>
  h(
    'ul.keys',
    entries.map(([colour, label]) =>
      h(
        'li',
        colour ? h('i', { class: colour.startsWith('linear') ? 'long' : '', style: { background: colour } }) : null,
        label
      )
    )
  )
const left = (day: number) => (100 * day) / 365 + '%'
/** Each width with its whole name, and what a phone or a narrow column shows of it. */
const names = (): [Width, string, string][] => [
  ['year', L('L’année', 'The year'), L('Année', 'Year')],
  ['season', L('Une saison', 'A season'), L('Saison', 'Season')],
  ['month', L('Un mois', 'One month'), L('Mois', 'Month')],
  ['days', L('Trois jours', 'Three days'), L('3 jours', '3 days')],
  ['hour', L('Une heure', 'One hour'), L('1 heure', '1 hour')]
]
/** What the arrows beside the buttons do. */
function stepNames(now: Moment): [back: string, on: string] {
  const width = widthOf(now),
    days = stepOf(now),
    by = (name: string, english: string): [string, string] => [
      L('Reculer ', 'Back ') + L(name, english),
      L('Avancer ', 'Forward ') + L(name, english)
    ]
  if (width === 'year') return [L('Avant', 'Earlier'), L('Après', 'Later')]
  if (width === 'season') return [L('L’autre saison', 'The other season'), L('L’autre saison', 'The other season')]
  if (width === 'month') return by('d’un mois', 'one month')
  if (width === 'hour') return by('d’une heure', 'one hour')
  return days === 1 ? by('d’un jour', 'one day') : by(`de ${days} jours`, `${days} days`)
}

/** A pointer on the year. */
interface Drag {
  pointer: number
  x: number
  /** Where it went down, in days from the start of the year. */
  from: number
  moved: boolean
  coarse: boolean
  /** The edge it holds, and what was shown when it took hold. */
  edge: Edge | undefined
  start: Moment
  /** The totals are shown until it lets go: a few days do not turn into their hours and back under the pointer. */
  totals: boolean
  days?: Range
}

export interface StripView {
  fig: Figure
  /** The name of the figure, over its band when there are others. */
  name: string
  /** The series to draw, one band each: the empty key is the figure itself. */
  layers: readonly string[]
  run: Run
  before: Run | undefined
  delta: boolean
  now: Moment
  onMove: (move: Partial<Moment>) => void
  /** What stands beside the widths, then under the year. */
  peaks: Child
  /** The other series over the same year: over the bands on a computer, so that they stay in place, under them on a phone. */
  others: Child
  foot: Child
}
/** One band of the year: a series, its name and key over it, and the hour that is pointed at. */
interface Band {
  layer: string
  item: Reading
  was: Reading | undefined
  gap: number
  painted: unknown[]
  canvas: HTMLCanvasElement
  name: HTMLElement
  spot: HTMLElement
  mark: HTMLElement
  node: HTMLElement
}
const newBand = (layer: string): Band => {
  const canvas = h('canvas', { 'aria-hidden': 'true' }),
    spot = h('i.spot'),
    mark = h('i.mark', { hidden: true }),
    name = h('div.bandName')
  return {
    layer,
    item: undefined!,
    was: undefined,
    gap: 0,
    painted: [],
    canvas,
    name,
    spot,
    mark,
    node: h('div.band', name, h('div.hours', canvas, mark, spot))
  }
}
/** The months of a large building would be numbers wider than a month: they stand in MWh. On a `narrow` line four digits are too wide too. */
const unitOf = (unit: string | undefined, totals: readonly number[] | undefined, narrow: boolean) =>
  unit === 'kWh' && totals?.some(total => Math.abs(total) >= (narrow ? 999.5 : 9999.5))
    ? { by: 1000, digits: 1, unit: 'MWh' }
    : { by: 1, digits: 0, unit }
type Strip = ReturnType<typeof build>
let strip: Strip | undefined

/**
 * Draws the year, or brings it up to date. Its nodes stay from one drawing to the next: a finger that drags the frame
 * keeps hold of it, and so does the keyboard.
 */
export function yearStrip(root: HTMLElement, view: StripView) {
  if (!strip || strip.node.parentNode !== root) {
    strip = build()
    root.replaceChildren(strip.node, strip.foot)
  }
  strip.update(view)
  return strip
}

function build() {
  let view: StripView,
    bands: Band[] = [],
    drag: Drag | undefined,
    late: number | undefined
  // The bands of the year. Together they are one slider: the frame goes through all of them.
  const canvas = h('div#year-band.bands', {
      role: 'slider',
      tabindex: 0,
      'aria-valuemin': 0,
      'aria-valuemax': 8759
    }),
    clock = h('div.clocks', { 'aria-hidden': 'true' }),
    shades = [0, 1, 2].map(() => h('i.shade')),
    frames = [0, 1].map(() => h('i.frame')),
    grips = (['start', 'end'] as const).map(edge =>
      h('i.grip', { role: 'slider', tabindex: 0, 'data-edge': edge, 'aria-valuemin': 1, 'aria-valuemax': 365 })
    ),
    line = h('i.line', { hidden: true }),
    veil = h('i.veil', { hidden: true }),
    sweep = h('i.sweep', { hidden: true }),
    // As high as the year with one band: see first-screen.ts.
    track = h('div.canvas', h('i.oneBand'), canvas, ...shades, line, veil, sweep, ...frames, ...grips),
    list = h('div.months'),
    head = h('div.timeHead'),
    others = h('div.others'),
    foot = h('div.stripFoot'),
    node = h('section.strip', head, others, h('div.bandBody', clock, track), list)

  let unwrite: (() => void) | undefined
  function upTo(day: number | undefined) {
    veil.hidden = sweep.hidden = day === undefined
    if (day !== undefined) veil.style.left = sweep.style.left = left(day)
  }
  const words = ({ item }: Band, i: number) =>
    item.tip ? item.tip(i) : item.name + ' ' + n(item.read(i), item.digits) + ' ' + item.unit
  /** The hour that is pointed at, marked in every band. */
  function mark(i?: number) {
    line.hidden = i === undefined || bands.length < 2
    if (i !== undefined) line.style.left = left(legal(i)[0] + 0.5)
    for (const band of bands) {
      band.mark.hidden = i === undefined || bands.length < 2
      if (i === undefined) continue
      const [day, clock] = legal(i)
      band.mark.style.left = left(day + 0.5)
      band.mark.style.top = (100 * (clock + 0.5)) / 24 + '%'
    }
  }
  const across = (event: MouseEvent) => {
    const box = canvas.getBoundingClientRect()
    return (365 * (event.clientX - box.left)) / box.width
  }
  const heldIn = (value: number, count: number) => Math.max(0, Math.min(count - 1, Math.floor(value)))
  /** The hour under the pointer. A finger is too large for one: it keeps the hour of the day, or finds the peak. */
  function at(event: MouseEvent, coarse: boolean) {
    const day = heldIn(across(event), 365),
      { near, hour } = view.now
    if (coarse) return near ? rowOf(day, legal(hour!)[1]) : peakIn(view.run, view.fig, other => other === day)
    // The band under the pointer, or the next one when the pointer is on a name.
    const boxes = bands.map(band => band.canvas.getBoundingClientRect()),
      box = boxes.find(({ bottom }) => event.clientY < bottom) ?? boxes.at(-1)!
    return rowOf(day, heldIn((24 * (event.clientY - box.top)) / box.height, 24))
  }
  const same = (move: Partial<Moment>) =>
    (Object.keys(move) as (keyof Moment)[]).every(key => JSON.stringify(move[key]) === JSON.stringify(view.now[key]))
  /** Several moves of one frame are drawn once. */
  function move(next: Partial<Moment>) {
    cancelAnimationFrame(late!)
    if (!same(next)) late = requestAnimationFrame(() => view.onMove(next))
  }
  /** A click looks closer at what is shown, or moves the frame there when it lies elsewhere. */
  const goal = (event: MouseEvent, coarse: boolean): Partial<Moment> => {
    const hour = at(event, coarse),
      { now, run, fig } = view,
      inside = covers(now, legal(hour)[0])
    if (now.near && (inside || !isDrawn(now))) return { hour }
    return inside ? { near: 1, hour } : movedTo(hour, now, run, fig)
  }
  /** What a drag asks for where the pointer is now. */
  function pulled(event: PointerEvent, held: Drag): Partial<Moment> {
    const { run, fig, now } = view,
      { start, edge, from } = held,
      to = across(event)
    if (edge || widthOf(start) === 'year') {
      const shown = rangeOf(start),
        // An edge keeps the distance it had from the pointer. In the whole year the days passed over are chosen.
        days = edge
          ? withEdge(edge, edgeAt((edge === 'start' ? shown.first : shown.last + 1) + to - from), shown)
          : { first: heldIn(Math.min(from, to), 365), last: heldIn(Math.max(from, to), 365) }
      held.days = days
      held.totals ||= lengthOf(days) > 7
      return showDays(days, now, run, fig, held.totals)
    }
    if (start.near === 2) return { hour: at(event, held.coarse) }
    if (!holds(rangeOf(start), heldIn(from, 365))) return movedTo(at(event, held.coarse), now, run, fig)
    return movedBy(Math.round(to - from), start, run, fig, held.totals)
  }

  const gripOf = (event: Event) => (event.target as HTMLElement).closest<HTMLElement>('.grip')
  // Otherwise the browser selects text along the way, and the next drag carries that text off instead of the frame.
  track.addEventListener('mousedown', event => {
    event.preventDefault()
    ;(gripOf(event) ?? canvas).focus({ preventScroll: true })
  })
  track.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || !event.isPrimary) return
    const { near, period, hour } = view.now
    drag = {
      pointer: event.pointerId,
      x: event.clientX,
      from: across(event),
      moved: false,
      coarse: event.pointerType === 'touch' || bands[0].canvas.offsetHeight < 60,
      edge: gripOf(event)?.dataset.edge as Edge | undefined,
      start: { near, period, hour },
      totals: !near
    }
    track.setPointerCapture(event.pointerId)
    tooltip(event)
  })
  track.addEventListener('pointermove', event => {
    if (!drag) return event.pointerType === 'touch' ? undefined : say(event)
    if (drag.pointer !== event.pointerId || (!drag.moved && Math.abs(event.clientX - drag.x) < 5)) return
    drag.moved = true
    move(pulled(event, drag))
  })
  const stop = (event: PointerEvent) => {
    if (drag?.pointer !== event.pointerId) return
    const { moved, coarse, edge, days } = drag,
      { now, run, fig } = view
    // Once let go, a few days show their hours.
    drag.totals = false
    const last = !moved
      ? edge || event.type !== 'pointerup'
        ? {}
        : goal(event, coarse)
      : event.type === 'pointerup'
        ? pulled(event, drag)
        : days
          ? showDays(days, now, run, fig)
          : {}
    drag = undefined
    if (!moved || Object.keys(last).length) move(last)
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) track.addEventListener(type, stop)
  /** What every band says of the hour that is pointed at. */
  function say(event: MouseEvent) {
    const i = at(event, false)
    mark(i)
    tooltip(
      event,
      h(
        'div',
        h('b', stamp(i)),
        bands.map(band => [
          h('div', band.layer || bands.length < 2 ? words(band, i) : view.name + ' · ' + words(band, i)),
          band.was
            ? h('div.muted', L('avant ', 'before ') + n(band.was.read(i), band.item.digits) + ' ' + band.item.unit)
            : null
        ])
      )
    )
  }
  track.addEventListener('pointerleave', event => {
    mark()
    tooltip(event)
  })
  for (const grip of grips)
    grip.addEventListener('keydown', event => {
      const { now, run, fig } = view,
        edge = grip.dataset.edge as Edge,
        shown = rangeOf(now),
        place = edge === 'start' ? shown.first : shown.last + 1,
        by = event.shiftKey ? 7 : 1
      const to = {
        ArrowLeft: place - by,
        ArrowDown: place - by,
        ArrowRight: place + by,
        ArrowUp: place + by,
        // As far as the other edge or the end of the year.
        Home: -365,
        End: 730
      }[event.key]
      if (to === undefined) return
      event.preventDefault()
      const days = withEdge(edge, to, shown)
      if (lengthOf(days) !== lengthOf(shown)) view.onMove(showDays(days, now, run, fig))
    })
  canvas.addEventListener('keydown', event => {
    const { now, run, fig } = view,
      hours = (by: number) => (now.near ? { hour: around(now.hour! + by) } : undefined)
    const next = {
      ArrowLeft: () => (now.near ? movedBy(-1, now, run, fig) : shifted(-1, now, run, fig)),
      ArrowRight: () => (now.near ? movedBy(1, now, run, fig) : shifted(1, now, run, fig)),
      ArrowUp: () => hours(-1) ?? toNext(-1, now, run, fig),
      ArrowDown: () => hours(1) ?? toNext(1, now, run, fig),
      PageUp: () => toNext(-1, now, run, fig),
      PageDown: () => toNext(1, now, run, fig),
      Enter: () => toNext(1, now, run, fig),
      Home: () => toWidth('year', now, run, fig),
      End: () => toWidth('hour', now, run, fig)
    }[event.key]
    if (!next) return
    event.preventDefault()
    view.onMove(next())
  })

  /** The amounts beside the months, as long as none is cut: else in MWh, and where that is too wide as well there are none. */
  function drawMonths() {
    const isCut = () =>
      [...list.children].some(month => {
        const end = month.getBoundingClientRect().right - 1
        return [...month.children].some(word => word.getBoundingClientRect().right > end)
      })
    list.classList.remove('bare')
    fill(list, monthRow(false))
    if (isCut()) fill(list, monthRow(true))
    list.classList.toggle('bare', isCut())
  }
  function monthRow(narrow: boolean) {
    // Under several bands the totals would seem to be those of the last one: they stand under one alone.
    const [{ item, was }] = bands as [Band],
      totals = item.total && bands.length === 1 ? byMonth(item) : undefined,
      then = totals && was && byMonth(was),
      change = view.delta && then,
      small = slim(),
      { by, digits, unit } = unitOf(item.total, totals, narrow),
      say = (value: number, write: typeof n) =>
        Math.abs(value) < (0.5 * by) / 10 ** digits ? '' : write(value / by, digits),
      { period, near } = view.now
    return [
      ...months().map((name, m) => {
        const total = totals?.[m],
          d = then ? total! - then[m] : 0,
          box = { style: { flex: (m === 11 ? 8760 : monthStart(m + 1)) - monthStart(m) } }
        // On a phone a month is narrower than a finger: it is chosen with the buttons, and the frame is dragged to it.
        if (small) return h('div', { ...box, 'aria-hidden': 'true' }, h('b', name[0].toUpperCase()))
        const amount = !totals ? '' : change ? say(d, signed) : say(total!, n)
        const pressed = !near && period === m
        return h(
          'button',
          {
            type: 'button',
            ...box,
            'data-key': 'month' + m,
            'aria-pressed': String(pressed),
            'aria-label': monthNames()[m] + (amount ? ', ' + amount + ' ' + unit : ''),
            onclick: () => view.onMove({ near: 0, period: pressed ? 'year' : m })
          },
          h('b', name),
          totals ? h(change ? 'em' : 'span', amount || '·') : null
        )
      }),
      totals && !small ? h('small', unit) : null
    ]
  }

  /** Beside a long date there is less room for the names of the peaks: one that would be cut is left out, the last one first. */
  function onlyWhole(head: HTMLElement) {
    const chips = [...head.querySelectorAll<HTMLElement>('.peaks .jump')]
    while (chips.some(chip => chip.scrollWidth > chip.clientWidth + 1)) chips.pop()!.hidden = true
  }
  /** What the colours of a band mean. */
  function keyOf({ item, gap }: Band, max: number, change: boolean): Key[] {
    if (!change) return item.key(max)
    return [
      [palette.less, L('moins qu’avant', 'less than before')],
      [palette.more, L('plus qu’avant', 'more than before')],
      [null, L('jusqu’à ', 'up to ') + n(gap, item.digits) + ' ' + item.unit]
    ]
  }
  const titleOf = ({ item, layer }: Band) => item.name ?? (layer ? '' : view.name)
  /** The bands that are asked for, painted where something changed. Gives the key of each. */
  function drawBands() {
    const { fig, layers, run, before, delta } = view,
      several = layers.length > 1
    if (layers.length !== bands.length || layers.some((layer, i) => layer !== bands[i].layer)) {
      bands = layers.map(layer => bands.find(band => band.layer === layer) ?? newBand(layer))
      canvas.replaceChildren(...bands.map(({ node }) => node))
      mark()
    }
    node.dataset.several = String(several)
    node.dataset.many = String(layers.length > 4)
    node.style.setProperty('--bands', String(bands.length))
    return bands.map(band => {
      const item = (band.item = reading(fig, band.layer, run)),
        was = (band.was = before && reading(fig, band.layer, before)),
        max = most(item, was),
        change = Boolean(delta && was),
        picture = [fig, run, before, change, look()]
      if (picture.some((part, i) => part !== band.painted[i]))
        band.gap = paint(band.canvas, item, max, change ? was : undefined)
      band.painted = picture
      const key = keyOf(band, max, change)
      band.name.hidden = !several
      fill(band.name, several ? [h('b', titleOf(band)), legend(key)] : null)
      return key
    })
  }
  /** The hours of the day, beside each band. */
  const clocks = () =>
    bands.map(() =>
      h(
        'div.clock',
        // A low band has room for two of them.
        (bands.length > 1 ? [0, 12] : [0, 6, 12, 18]).map(o =>
          h('span', { style: { top: (100 * o) / 24 + '%' } }, o + L(' h', ':00'))
        )
      )
    )
  function update(next: StripView) {
    view = next
    const { now, onMove, peaks } = view,
      width = widthOf(now),
      small = slim(),
      { near, hour } = now
    const keys = drawBands(),
      [first] = bands as [Band]

    const pieces = daysShown(now)
    frames.forEach((frame, i) => {
      frame.hidden = !pieces[i]
      if (!pieces[i]) return
      const [from, end] = pieces[i]
      frame.style.left = left(from)
      frame.style.width = left(end - from)
      // The winter is one frame around the end of the year: it is open there.
      frame.dataset.open = pieces.length < 2 ? '' : i ? 'end' : 'start'
    })
    const edges = [0, ...pieces.flat(), 365]
    shades.forEach((shade, i) => {
      const [from, to] = [edges[2 * i], edges[2 * i + 1]]
      shade.hidden = to === undefined || to - from <= 0
      if (shade.hidden) return
      shade.style.left = left(from)
      shade.style.width = left(to - from)
    })
    const shown = rangeOf(now),
      short = lengthOf(shown) <= 7
    node.dataset.width = width ?? 'days-chosen'
    // The edges of a few days stand beside them, so that the days stay free to be taken hold of.
    track.classList.toggle('short', short)
    grips.forEach((grip, i) => {
      const day = i ? shown.last : shown.first
      grip.style.left = left(i ? day + 1 : day)
      grip.setAttribute(
        'aria-label',
        i ? L('Dernier jour montré', 'Last day shown') : L('Premier jour montré', 'First day shown')
      )
      grip.setAttribute('aria-valuenow', String(day + 1))
      grip.setAttribute('aria-valuetext', dayLabel(day))
    })
    for (const { spot } of bands) {
      spot.hidden = !near
      if (!near) continue
      const [day, o] = legal(hour!)
      spot.style.left = left(day + 0.5)
      spot.style.top = (100 * (o + 0.5)) / 24 + '%'
    }
    canvas.setAttribute(
      'aria-label',
      L(
        'Le moment montré sur l’année. Flèches : le déplacer. Page suivante : voir de plus près. Page précédente : voir plus large. Début : l’année entière.',
        'The time shown on the year. Arrows move it. Page down looks closer, page up wider. Home is the whole year.'
      )
    )
    canvas.setAttribute('aria-valuenow', near ? hour! : 24 * shown.first)
    canvas.setAttribute(
      'aria-valuetext',
      timeWords(now) + (near ? ', ' + [stamp(hour!), ...bands.map(band => words(band, hour!))].join(', ') : '')
    )
    clock.replaceChildren(...clocks())
    drawMonths()
    const step = (way: 1 | -1) =>
      h(
        'button.round',
        {
          type: 'button',
          'data-key': 'step' + way,
          disabled: width === 'year',
          'aria-label': stepNames(now)[way > 0 ? 1 : 0],
          onclick: () => onMove(shifted(way, view.now, view.run, view.fig))
        },
        way > 0 ? '›' : '‹'
      )
    fill(
      head,
      // The year says the time itself while it has the keyboard.
      h('h2', { 'aria-live': track.contains(document.activeElement) ? 'off' : 'polite' }, timeWords(now)),
      // On a phone they would take a row of the picture: they stand under the year.
      small ? null : h('div.peaks', peaks),
      h(
        'div.stepper',
        step(-1),
        h(
          'div.seg.widths',
          { role: 'group', 'aria-label': L('Durée montrée', 'Time shown') },
          names().map(([id, name, short]) =>
            h(
              'button',
              {
                type: 'button',
                'data-key': 'width-' + id,
                'aria-label': name,
                'aria-pressed': String(id === width),
                onclick: () => onMove(toWidth(id, view.now, view.run, view.fig))
              },
              h('span.long', name),
              h('span.short', short)
            )
          )
        ),
        step(1)
      )
    )
    onlyWhole(head)
    fill(others, small ? null : view.others)
    fill(
      foot,
      h(
        'div.bandHead',
        // Several bands have their name and key over each.
        bands.length > 1
          ? null
          : [
              h('b', first.item.name ?? L('Les 8 760 heures de l’année', 'The 8,760 hours of the year')),
              legend(keys[0])
            ],
        // On a computer a change adds no row under the year.
        small ? null : view.foot,
        h(
          'span.how',
          L('Tirez les bords du cadre jusqu’aux jours voulus.', 'Drag the edges of the frame to the days you want.')
        )
      ),
      small ? h('div.peaks', peaks) : null,
      small ? [view.foot, view.others] : null,
      bands.length > 1
        ? h(
            'ul.bandNotes',
            bands.filter(({ item }) => item.note).map(band => h('li', h('b', titleOf(band)), ' ', band.item.note))
          )
        : h('p.bandNote', first.item.note ?? '')
    )
  }
  return {
    node,
    foot,
    update,
    /** The year as far as a day, for the replay. */
    sweep(day: number | undefined) {
      unwrite?.()
      unwrite = undefined
      upTo(day)
    },
    /** A year that has just been calculated is written once, from January to December. */
    write() {
      unwrite?.()
      // Without motion it is there at once.
      unwrite = animate(
        800,
        t => upTo(365 * ease(t)),
        () => upTo(undefined)
      )
    }
  }
}
