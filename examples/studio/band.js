// The whole year of the chosen figure, one cell per hour. It stays under every picture: it says when, shows where
// the picture sits in the year, and a click goes there.
import { h, fill, tooltip } from './dom.js'
import { L, n, signed, stamp, months, monthStart } from './i18n.js'
import { heat, cold, diverging, temperature, towards, blank, uncounted, css, palette } from './color.js'
import { uses, series } from './curves.js'
import { useNames } from './energy.js'
import { legal, rowOf, monthOfDay } from './tools.js'

// Small values stay visible beside large ones.
const curve = t => Math.min(1, Math.max(0, t)) ** 0.6
const strength = towards('from-grid'),
  lower = towards('less'),
  higher = towards('more')
const inkRamp = t => strength(0.08 + 0.8 * t)
export const gradient = colour =>
  'linear-gradient(90deg,' + [0, 0.25, 0.5, 0.75, 1].map(t => css(colour(t))).join(',') + ')'

/**
 * What the band can show for a run: { read(hour), cell(value, hour, max), unit, digits, per, total, key(max), tip }.
 * `total` is the unit of the months, absent when a sum over a month means nothing.
 */
export function reading(fig, layer, run) {
  const { need, summer, energy } = run.curves
  const plain = [[css(blank), L('rien', 'nothing')]]
  if (layer.startsWith('use.')) {
    const use = layer.slice(4),
      ramp = towards('use-' + use),
      parts = ['grid.', 'gas.', 'wood.'].map(carrier => energy?.[carrier + use]).filter(Boolean)
    return {
      read: i => parts.reduce((acc, part) => acc + part[i], 0),
      cell: (v, i, max) => (v > 0.5 ? ramp(0.15 + 0.85 * curve(v / max)) : blank),
      unit: 'Wh',
      digits: 0,
      per: 1000,
      total: 'kWh',
      key: max => [
        [
          gradient(t => ramp(0.15 + 0.85 * t)),
          L('achats pour cet usage, jusqu’à ', 'bought for this use, up to ') + n(max, 0) + ' Wh'
        ]
      ],
      name: useNames()[use]
    }
  }
  if (layer) {
    const [key, name, unit, scale, note] = series()[fig].find(([id]) => id === layer),
      [mode, field] = key.split('.'),
      data = run.curves[mode][field]
    let low = Infinity,
      high = -Infinity
    for (const v of data) {
      low = Math.min(low, v)
      high = Math.max(high, v)
    }
    const reach = Math.max(Math.abs(low), Math.abs(high), 1e-6),
      digits = unit === 'W' || unit === 'Wh' ? 0 : 1
    const colour = {
      temp: v => temperature(v),
      signed: v => diverging(v / reach),
      heat: v => heat(low < 0 ? v / reach : (v - Math.min(low, 0)) / reach),
      cold: v => cold(v / reach)
    }[scale]
    return {
      read: i => data[i],
      cell: v => colour(v),
      unit,
      digits,
      name,
      note,
      key: () => [
        [
          gradient(t => colour(low + t * (high - low))),
          n(low, digits) + L(' à ', ' to ') + n(high, digits) + ' ' + unit
        ]
      ]
    }
  }
  if (fig === 'bbio')
    return {
      read: i => need.heating[i] + need.cooling[i],
      unit: 'W',
      digits: 0,
      per: 1000,
      total: 'kWh',
      cell: (v, i, max) =>
        need.heating[i] > 0 ? heat(0.12 + 0.75 * curve(v / max)) : v > 0 ? cold(0.12 + 0.75 * curve(v / max)) : blank,
      key: max => [
        [gradient(t => heat(0.12 + 0.75 * t)), L('chauffage', 'heating')],
        [gradient(t => cold(0.12 + 0.75 * t)), L('froid', 'cooling')],
        [null, L('plus foncé : jusqu’à ', 'darker: up to ') + n(max, 0) + ' W']
      ],
      tip: i =>
        need.heating[i] > 0
          ? L('Chauffage ', 'Heating ') + n(need.heating[i], 0) + ' W'
          : need.cooling[i] > 0
            ? L('Froid ', 'Cooling ') + n(need.cooling[i], 0) + ' W'
            : L('Aucun besoin', 'No need')
    }
  if (fig === 'dh')
    return {
      read: i => summer.excess[i],
      unit: '°C·h',
      digits: 1,
      per: 1,
      total: '°C·h',
      cell: (v, i, max) => (v > 0 ? heat(0.25 + (0.7 * v) / max) : summer.counted[i] ? blank : uncounted),
      key: max => [
        [
          gradient(t => heat(0.25 + 0.7 * t)),
          L('heures trop chaudes, jusqu’à ', 'hours too hot, up to ') + n(max, 1) + ' °C ' + L('de trop', 'too much')
        ],
        [css(uncounted), L('non comptées : logement vide, hors saison', 'not counted: empty dwelling, out of season')]
      ],
      tip: i =>
        summer.excess[i] > 0
          ? '+' + n(summer.excess[i], 1) + ' °C·h'
          : summer.counted[i]
            ? L('Sous la limite', 'Below the limit')
            : L('Heure non comptée', 'Hour not counted')
    }
  return {
    read: i => energy.bought[i],
    unit: 'Wh',
    digits: 0,
    per: 1000,
    total: 'kWh',
    cell: (v, i, max) => (v > 0.5 ? inkRamp(curve(v / max)) : blank),
    key: max => [
      [
        gradient(inkRamp),
        L('énergie achetée, jusqu’à ', 'energy bought, up to ') + n(max, 0) + L(' Wh dans l’heure', ' Wh in the hour')
      ],
      ...(energy.produced ? plain : [])
    ],
    tip: i => L('Achète ', 'Buys ') + n(energy.bought[i], 0) + ' Wh'
  }
}
/** Largest value over the year, for one scale shared by the houses compared. */
export const most = (...readings) => {
  let max = 1e-6
  for (const item of readings) if (item) for (let i = 0; i < 8760; i++) max = Math.max(max, item.read(i))
  return max
}

/** Paints one year in legal time, so that a row is the hour people live by. */
function paint(canvas, item, max, before) {
  canvas.width = 365
  canvas.height = 24
  const context = canvas.getContext('2d'),
    image = context.createImageData(365, 24)
  let gap = 1e-6
  if (before) for (let i = 0; i < 8760; i++) gap = Math.max(gap, Math.abs(item.read(i) - before.read(i)))
  for (let day = 0; day < 365; day++)
    for (let clock = 0; clock < 24; clock++) {
      const i = rowOf(day, clock),
        value = item.read(i),
        change = before && value - before.read(i)
      const colour = !before
        ? item.cell(value, i, max)
        : Math.abs(change) < 0.5 * 10 ** -item.digits
          ? blank
          : (change < 0 ? lower : higher)(0.15 + 0.85 * curve(Math.abs(change) / gap))
      image.data.set([...colour.map(Math.round), 255], 4 * (clock * 365 + day))
    }
  context.putImageData(image, 0, 0)
  return gap
}
export function byMonth(item) {
  const out = Array(12).fill(0)
  for (let i = 0; i < 8760; i++) out[monthOfDay(legal(i)[0])] += item.read(i) / (item.per ?? 1)
  return out
}
const legend = entries =>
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
const left = day => (100 * day) / 365 + '%'

export function band(
  root,
  { fig, layer, run, before, delta, span, spot, onPick, onMonth, month, actions, layers, narrow }
) {
  const item = reading(fig, layer, run),
    was = before && reading(fig, layer, before),
    max = most(item, was),
    change = delta && was
  const value = i => n(item.read(i), item.digits) + ' ' + item.unit,
    words = i => (item.tip ? item.tip(i) : item.name + ' ' + value(i))
  const canvas = h('canvas#year-band', {
    role: 'slider',
    tabindex: 0,
    'aria-label': L(
      'L’année heure par heure. Flèches gauche et droite : un jour, haut et bas : une heure.',
      'The year hour by hour. Left and right arrows: one day, up and down: one hour.'
    ),
    'aria-valuemin': 0,
    'aria-valuemax': 8759,
    'aria-valuenow': spot ?? 0,
    'aria-valuetext':
      spot === undefined ? L('aucune heure choisie', 'no hour chosen') : stamp(spot) + ', ' + words(spot)
  })
  const gap = paint(canvas, item, max, change ? was : undefined)
  const frame = h('i.frame', { hidden: !span }),
    dot = h('i.spot', { hidden: spot === undefined }),
    veil = h('i.veil', { hidden: true }),
    head = h('i.sweep', { hidden: true })
  if (span) {
    frame.style.left = left(span[0])
    frame.style.width = left(span[1] - span[0])
  }
  if (spot !== undefined) {
    const [day, clock] = legal(spot)
    dot.style.left = left(day + 0.5)
    dot.style.top = (100 * (clock + 0.5)) / 24 + '%'
  }
  const at = event => {
    const box = canvas.getBoundingClientRect(),
      into = (x, size, count) => Math.max(0, Math.min(count - 1, Math.floor((count * x) / size)))
    return rowOf(into(event.clientX - box.left, box.width, 365), into(event.clientY - box.top, box.height, 24))
  }
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return
    const i = at(event)
    tooltip(
      event,
      h(
        'div',
        h('b', stamp(i)),
        h('div', words(i)),
        was ? h('div.muted', L('avant ', 'before ') + n(was.read(i), item.digits) + ' ' + item.unit) : null,
        h('div.muted', L('Cliquez pour voir ces jours', 'Click to see these days'))
      )
    )
  })
  canvas.addEventListener('pointerleave', event => tooltip(event))
  canvas.addEventListener('click', event => onPick(at(event)))
  canvas.addEventListener('keydown', event => {
    const step = { ArrowLeft: -24, ArrowRight: 24, ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (step) {
      event.preventDefault()
      onPick(Math.max(0, Math.min(8759, (spot ?? 4000) + step)))
    }
  })
  const totals = item.total && byMonth(item),
    then = totals && was && byMonth(was)
  const key = change
    ? [
        [palette.less, L('moins qu’avant', 'less than before')],
        [palette.more, L('plus qu’avant', 'more than before')],
        [null, L('jusqu’à ', 'up to ') + n(gap, item.digits) + ' ' + item.unit]
      ]
    : item.key(max)
  fill(
    root,
    h(
      'div.bandHead',
      h('h2', item.name ?? L('Les 8 760 heures de l’année', 'The 8,760 hours of the year')),
      legend(key),
      h('div.bandActions', actions)
    ),
    h(
      'div.strip',
      h(
        'div.bandBody',
        h(
          'div.clock',
          [0, 6, 12, 18].map(clock => h('span', { style: { top: (100 * clock) / 24 + '%' } }, clock + L(' h', ':00')))
        ),
        h('div.canvas', canvas, veil, head, frame, dot)
      ),
      h(
        'div.months',
        months().map((name, m) => {
          const total = totals?.[m],
            d = then ? total - then[m] : 0
          const inside = [
            h('b', narrow ? name[0].toUpperCase() : name),
            !totals
              ? null
              : change
                ? h('em', Math.abs(d) < 0.5 ? '·' : signed(d, 0))
                : h('span', total < 0.5 ? '·' : n(total, 0))
          ]
          const box = { style: { flex: (m === 11 ? 8760 : monthStart(m + 1)) - monthStart(m) } }
          return onMonth
            ? h(
                'button',
                {
                  type: 'button',
                  ...box,
                  'aria-pressed': String(month === m),
                  title: L('Voir ce mois sur la maison', 'See this month on the house'),
                  onclick: () => onMonth(m)
                },
                inside
              )
            : h('div', box, inside)
        }),
        item.total ? h('small', item.total) : null
      )
    ),
    layers,
    h('p.bandNote', item.note ?? '')
  )
  return {
    sweep(day) {
      veil.hidden = head.hidden = day === undefined
      if (day !== undefined) veil.style.left = head.style.left = left(day)
    }
  }
}
/** Everything else that can be laid over the same year: the uses that buy energy, then the series behind the figure. */
export function layersOf(fig, run) {
  const { curves } = run
  const all = series(),
    list = all[fig]
      .filter(([key]) => {
        const [mode, field] = key.split('.')
        return curves[mode]?.[field]
      })
      .map(([key, name]) => [key, name])
  return [
    ...(fig === 'cep'
      ? uses
          .filter(use => ['grid.', 'gas.', 'wood.'].some(carrier => curves.energy[carrier + use]))
          .map(use => ['use.' + use, useNames()[use]])
      : []),
    ...list
  ]
}
