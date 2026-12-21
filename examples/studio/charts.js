// A few SVG building blocks shared by the views: scales, ticks, month bars and a hover crosshair.
import { h, s, tooltip, narrow } from './dom.js'
import { L, months, n, signed } from './i18n.js'

export const linear = (d0, d1, r0, r1) => value => r0 + (r1 - r0) * (d1 === d0 ? 0 : (value - d0) / (d1 - d0))

export function ticks(low, high, count = 4) {
  if (!(high > low)) return [low]
  const raw = (high - low) / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(k => k * power).find(k => k >= raw)
  const out = []
  for (let value = Math.ceil(low / step) * step; value <= high + step * 1e-9; value += step) out.push(Math.abs(value) < step * 1e-9 ? 0 : value)
  return out
}

export const linePath = (values, x, y) => values.map((value, index) => (index ? 'L' : 'M') + x(index).toFixed(1) + ' ' + y(value).toFixed(1)).join('')

/**
 * Twelve month columns. `stacks` are stacked segments of the current run, `reference` an optional total per month.
 * One axis, zero-based. Hover gives the month's figures and a click picks the month.
 */
export function monthBars({ stacks, reference, unit, digits = 0, selected, onPick, height = 190, label }) {
  const slim = narrow()
  const width = slim ? 400 : 720, margin = { top: 14, right: 8, bottom: 24, left: slim ? 38 : 46 }
  const totals = Array.from({ length: 12 }, (_, month) => stacks.reduce((sum, stack) => sum + Math.max(0, stack.values[month]), 0))
  const top = Math.max(1e-9, ...totals, ...(reference ?? []))
  const marks = ticks(0, top, 3)
  const y = linear(0, marks.at(-1) >= top ? marks.at(-1) : top, height - margin.bottom, margin.top)
  const band = (width - margin.left - margin.right) / 12
  const svg = s('svg.chart', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': label })
  for (const mark of marks) svg.append(s('line.grid', { x1: margin.left, x2: width - margin.right, y1: y(mark), y2: y(mark) }),
    s('text.axis', { x: margin.left - 8, y: y(mark) + 4, 'text-anchor': 'end' }, n(mark, mark < 10 && mark !== 0 ? 1 : 0)))
  svg.append(s('text.axis', { x: 4, y: 10 }, unit))
  months().forEach((name, month) => {
    const x0 = margin.left + band * month
    const group = s('g.month', { tabindex: onPick ? 0 : undefined, 'data-on': String(selected === month) })
    group.append(s('rect.hit', { x: x0, y: margin.top, width: band, height: height - margin.top - margin.bottom }))
    let base = 0
    const barWidth = reference ? band * 0.5 : band * 0.62
    const left = x0 + (band - (reference ? barWidth + band * 0.22 : barWidth)) / 2
    for (const stack of stacks) {
      const value = Math.max(0, stack.values[month])
      if (value <= 0) continue
      const y1 = y(base + value), y0 = y(base)
      const gap = base > 0 ? 2 : 0
      if (y0 - y1 - gap > 0.3) group.append(s('rect', { x: left, y: y1, width: barWidth, height: y0 - y1 - gap, rx: Math.min(3, (y0 - y1) / 2), fill: stack.colour }))
      base += value
    }
    if (reference) group.append(s('rect.refBar', { x: left + barWidth + 2, y: y(reference[month]), width: band * 0.2, height: Math.max(0, y(0) - y(reference[month])), rx: 2 }))
    group.append(s('text.axis', { x: x0 + band / 2, y: height - 7, 'text-anchor': 'middle' }, slim ? name[0].toUpperCase() : name))
    const describe = () => h('div', h('b', name), stacks.filter(stack => stacks.length === 1 || stack.values[month] > 0).map(stack =>
      h('div', h('i.dot', { style: { background: stack.colour } }), stack.label + ' ', h('b', n(stack.values[month], digits) + ' ' + unit))),
    stacks.length > 1 ? h('div', L('Total ', 'Total '), h('b', n(totals[month], digits) + ' ' + unit)) : null,
    reference ? h('div.muted', L('Maison de départ ', 'Starting house ') + n(reference[month], digits) + L(' · écart ', ' · difference ') + signed(totals[month] - reference[month], digits)) : null)
    group.addEventListener('pointermove', event => tooltip(event, describe()))
    group.addEventListener('pointerleave', event => tooltip(event))
    if (onPick) {
      group.addEventListener('click', () => onPick(month))
      group.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPick(month) } })
    }
    svg.append(group)
  })
  return svg
}

export function legend(items) {
  return h('ul.legend', items.map(([colour, label, kind]) => h('li', h('i', { class: kind ?? '', style: { background: kind === 'line' || kind === 'dash' ? 'none' : colour, 'border-color': colour } }), label)))
}

/** Signed horizontal bars around a zero line, for a handful of terms. */
export function signedBars(rows, unit, digits = 0) {
  const top = Math.max(1e-9, ...rows.map(row => Math.abs(row.value)))
  return h('div.signedBars', rows.map(row => h('div.sRow', { title: row.title },
    h('span.name', row.label),
    h('span.track', h('i', { class: row.value >= 0 ? 'pos' : 'neg', style: { width: (50 * Math.abs(row.value) / top) + '%', background: row.colour } })),
    h('span.val', signed(row.value, digits) + ' ' + unit))))
}
