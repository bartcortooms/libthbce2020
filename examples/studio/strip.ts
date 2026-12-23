// The year under the picture, and the one control for time. A frame lies on what is shown: its width is how much of the
// year that is, and it moves. The buttons over it name the widths, so that nobody has to find a gesture.
import { h, fill, tooltip } from './dom.ts'
import { L, monthNames, monthStart, months, n, signed, stamp } from './i18n.ts'
import { byMonth, most, paint, reading } from './band.ts'
import { palette } from './color.ts'
import { slim } from './screen.ts'
import { covers, daysShown, movedTo, peakIn, shifted, timeWords, toDays, toNext, toWidth, widthOf } from './time.ts'
import { around, legal, rowOf } from './tools.ts'
import type { Key, Reading } from './band.ts'
import type { Child } from './dom.ts'
import type { Moment, Width } from './time.ts'
import type { Figure, Run } from './types.ts'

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
const stepNames = (): Record<Exclude<Width, 'year'>, [back: string, on: string]> => ({
  season: [L('L’autre saison', 'The other season'), L('L’autre saison', 'The other season')],
  month: [L('Reculer d’un mois', 'Back one month'), L('Avancer d’un mois', 'Forward one month')],
  days: [L('Reculer d’un jour', 'Back one day'), L('Avancer d’un jour', 'Forward one day')],
  hour: [L('Reculer d’une heure', 'Back one hour'), L('Avancer d’une heure', 'Forward one hour')]
})

/** A pointer on the year. `days` gives the days asked for, from those the pointer went from and to. */
interface Drag {
  pointer: number
  x: number
  from: number
  moved: boolean
  coarse: boolean
  /** It started on an edge of the frame: without a move it asks for nothing. */
  edge: boolean
  days?: (from: number, to: number) => [from: number, to: number]
}

export interface StripView {
  fig: Figure
  layer: string
  run: Run
  before: Run | undefined
  delta: boolean
  now: Moment
  onMove: (move: Partial<Moment>) => void
  /** What stands beside the widths, then under the year. */
  peaks: Child
  foot: Child
}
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
    item: Reading,
    was: Reading | undefined,
    painted: unknown[] = [],
    gap = 0,
    drag: Drag | undefined,
    late: number | undefined
  const canvas = h('canvas#year-band', { role: 'slider', tabindex: 0, 'aria-valuemin': 0, 'aria-valuemax': 8759 }),
    clock = h('div.clock', { 'aria-hidden': 'true' }),
    shades = [0, 1, 2].map(() => h('i.shade')),
    frames = [0, 1].map(() => h('i.frame', h('i.grip', { 'data-edge': 'start' }), h('i.grip', { 'data-edge': 'end' }))),
    dot = h('i.spot'),
    veil = h('i.veil', { hidden: true }),
    sweep = h('i.sweep', { hidden: true }),
    track = h('div.canvas', canvas, ...shades, veil, sweep, ...frames, dot),
    list = h('div.months'),
    head = h('div.timeHead'),
    foot = h('div.stripFoot'),
    node = h('section.strip', head, h('div.bandBody', clock, track), list)

  const words = (i: number) =>
    item.tip ? item.tip(i) : item.name + ' ' + n(item.read(i), item.digits) + ' ' + item.unit
  const across = (event: MouseEvent) => {
    const box = canvas.getBoundingClientRect()
    return (365 * (event.clientX - box.left)) / box.width
  }
  const held = (value: number, count: number) => Math.max(0, Math.min(count - 1, Math.floor(value)))
  /** The hour under the pointer. A finger is too large for one: it keeps the hour of the day, or finds the peak. */
  function at(event: MouseEvent, coarse: boolean) {
    const day = held(across(event), 365),
      { near, hour } = view.now
    if (coarse) return near ? rowOf(day, legal(hour!)[1]) : peakIn(view.run, view.fig, other => other === day)
    const box = canvas.getBoundingClientRect()
    return rowOf(day, held((24 * (event.clientY - box.top)) / box.height, 24))
  }
  const same = (move: Partial<Moment>) =>
    (Object.keys(move) as (keyof Moment)[]).every(key => move[key] === view.now[key])
  /** Several moves of one frame are drawn once. */
  function move(next: Partial<Moment>) {
    cancelAnimationFrame(late!)
    if (!same(next)) late = requestAnimationFrame(() => view.onMove(next))
  }
  /** A click goes to those days, or moves the frame there when it lies elsewhere. */
  const goal = (event: MouseEvent, coarse: boolean): Partial<Moment> => {
    const hour = at(event, coarse),
      { now } = view
    if (now.near) return { hour }
    return covers(now, legal(hour)[0]) ? { near: 1, hour } : movedTo(hour, now)
  }

  /** What a drag that starts here asks for: an edge of the frame moved, or days passed over in the whole year. */
  function asked(event: PointerEvent): Drag['days'] {
    const grip = (event.target as HTMLElement).closest<HTMLElement>('.grip')
    if (!grip) return widthOf(view.now) === 'year' ? (from, to) => [Math.min(from, to), Math.max(from, to)] : undefined
    const [first, end] = daysShown(view.now)[frames.indexOf(grip.parentElement!)]
    return grip.dataset.edge === 'start'
      ? (from, to) => [first + to - from, end]
      : (from, to) => [first, end + to - from]
  }
  // Otherwise the browser selects text along the way, and the next drag carries that text off instead of the frame.
  track.addEventListener('mousedown', event => {
    event.preventDefault()
    canvas.focus({ preventScroll: true })
  })
  track.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || !event.isPrimary) return
    const days = asked(event)
    drag = {
      pointer: event.pointerId,
      x: event.clientX,
      from: across(event),
      moved: false,
      edge: Boolean((event.target as HTMLElement).closest('.grip')),
      coarse: event.pointerType === 'touch' || track.offsetHeight < 60,
      ...(days ? { days } : {})
    }
    track.setPointerCapture(event.pointerId)
    tooltip(event)
  })
  track.addEventListener('pointermove', event => {
    if (!drag) return event.pointerType === 'touch' ? undefined : say(event)
    if (drag.pointer !== event.pointerId || (!drag.moved && Math.abs(event.clientX - drag.x) < 5)) return
    drag.moved = true
    const { now, run, fig } = view
    if (drag.days) return move(toDays(...drag.days(drag.from, across(event)), now, run, fig))
    // The frame follows, at the width it has.
    move(movedTo(at(event, drag.coarse), now))
  })
  const stop = (event: PointerEvent) => {
    if (drag?.pointer !== event.pointerId) return
    const { moved, coarse, edge } = drag
    drag = undefined
    if (event.type === 'pointerup' && !moved && !edge) move(goal(event, coarse))
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) track.addEventListener(type, stop)
  function say(event: MouseEvent) {
    const i = at(event, false)
    tooltip(
      event,
      h(
        'div',
        h('b', stamp(i)),
        h('div', words(i)),
        was ? h('div.muted', L('avant ', 'before ') + n(was.read(i), item.digits) + ' ' + item.unit) : null
      )
    )
  }
  track.addEventListener('pointerleave', event => tooltip(event))
  canvas.addEventListener('keydown', event => {
    const { now, run, fig } = view,
      hours = (by: number) => (now.near ? { hour: around(now.hour! + by) } : undefined)
    const next = {
      ArrowLeft: () => hours(-24) ?? shifted(-1, now),
      ArrowRight: () => hours(24) ?? shifted(1, now),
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

  function monthRow() {
    const totals = item.total ? byMonth(item) : undefined,
      then = totals && was && byMonth(was),
      change = view.delta && then,
      small = slim(),
      { period, near } = view.now
    return [
      ...months().map((name, m) => {
        const total = totals?.[m],
          d = then ? total! - then[m] : 0,
          box = { style: { flex: (m === 11 ? 8760 : monthStart(m + 1)) - monthStart(m) } }
        // On a phone a month is narrower than a finger: it is chosen with the buttons, and the frame is dragged to it.
        if (small) return h('div', { ...box, 'aria-hidden': 'true' }, h('b', name[0].toUpperCase()))
        const amount = !totals ? '' : change ? (Math.abs(d) < 0.5 ? '' : signed(d, 0)) : total! < 0.5 ? '' : n(total, 0)
        const pressed = !near && period === m
        return h(
          'button',
          {
            type: 'button',
            ...box,
            'data-key': 'month' + m,
            'aria-pressed': String(pressed),
            'aria-label': monthNames()[m] + (amount ? ', ' + amount + ' ' + item.total : ''),
            onclick: () => view.onMove({ near: 0, period: pressed ? 'year' : m })
          },
          h('b', name),
          totals ? h(change ? 'em' : 'span', amount || '·') : null
        )
      }),
      item.total && !small ? h('small', item.total) : null
    ]
  }

  function update(next: StripView) {
    view = next
    const { fig, layer, run, before, delta, now, onMove, peaks } = view,
      width = widthOf(now),
      small = slim(),
      { near, hour } = now
    item = reading(fig, layer, run)
    was = before && reading(fig, layer, before)
    const max = most(item, was),
      change = delta && was,
      picture = [fig, layer, run, before, change ? 1 : 0]
    if (picture.some((part, i) => part !== painted[i])) gap = paint(canvas, item, max, change ? was : undefined)
    painted = picture

    const pieces = daysShown(now)
    frames.forEach((frame, i) => {
      frame.hidden = !pieces[i]
      if (!pieces[i]) return
      const [first, end] = pieces[i]
      frame.style.left = left(first)
      frame.style.width = left(end - first)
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
    node.dataset.width = width
    dot.hidden = !near
    if (near) {
      const [day, o] = legal(hour!)
      dot.style.left = left(day + 0.5)
      dot.style.top = (100 * (o + 0.5)) / 24 + '%'
    }
    canvas.setAttribute(
      'aria-label',
      L(
        'Le moment montré sur l’année. Flèches : le déplacer. Page suivante : voir de plus près. Page précédente : voir plus large. Début : l’année entière.',
        'The time shown on the year. Arrows move it. Page down looks closer, page up wider. Home is the whole year.'
      )
    )
    canvas.setAttribute('aria-valuenow', near ? hour! : 24 * pieces.at(-1)![0])
    canvas.setAttribute('aria-valuetext', timeWords(now) + (near ? ', ' + stamp(hour!) + ', ' + words(hour!) : ''))
    clock.replaceChildren(
      ...[0, 6, 12, 18].map(o => h('span', { style: { top: (100 * o) / 24 + '%' } }, o + L(' h', ':00')))
    )
    fill(list, monthRow())
    const step = (way: 1 | -1) =>
      h(
        'button.round',
        {
          type: 'button',
          'data-key': 'step' + way,
          disabled: width === 'year',
          'aria-label':
            width === 'year'
              ? way > 0
                ? L('Après', 'Later')
                : L('Avant', 'Earlier')
              : stepNames()[width][way > 0 ? 1 : 0],
          onclick: () => onMove(shifted(way, view.now))
        },
        way > 0 ? '›' : '‹'
      )
    fill(
      head,
      h('h2', { 'aria-live': 'polite' }, timeWords(now)),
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
    const key: Key[] = change
      ? [
          [palette.less, L('moins qu’avant', 'less than before')],
          [palette.more, L('plus qu’avant', 'more than before')],
          [null, L('jusqu’à ', 'up to ') + n(gap, item.digits) + ' ' + item.unit]
        ]
      : item.key(max)
    fill(
      foot,
      h(
        'div.bandHead',
        h('b', item.name ?? L('Les 8 760 heures de l’année', 'The 8,760 hours of the year')),
        legend(key),
        h(
          'span.how',
          L(
            'Choisissez un moment sur l’année, ou tirez les bords du cadre.',
            'Pick a time on the year, or drag the edges of the frame.'
          )
        )
      ),
      small ? h('div.peaks', peaks) : null,
      view.foot,
      h('p.bandNote', item.note ?? '')
    )
  }
  return {
    node,
    foot,
    update,
    /** The year as far as a day, for the replay. */
    sweep(day: number | undefined) {
      veil.hidden = sweep.hidden = day === undefined
      if (day !== undefined) veil.style.left = sweep.style.left = left(day)
    }
  }
}
