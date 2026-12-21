// A two-sided flow diagram: sources on the left, one central node, sinks on the right.
// Band thickness is proportional to energy and both sides share one scale.
import { h, s, tooltip, narrow } from './dom.js'
import { L, n, signed } from './i18n.js'

/** The same flows as two lists of bars on one scale, for a screen too narrow to letter a diagram. */
function flowList({ left, right, unit, digits, leftTitle, rightTitle }) {
  const top = Math.max(1e-9, ...[...left, ...right].map(item => item.value))
  const rows = items => h('ul.chain', items.map(item => h('li',
    h('span.name', item.label, item.delta !== undefined && Math.abs(item.delta) >= 0.5 * 10 ** -digits ? h('small', L('écart ', 'difference ') + signed(item.delta, digits) + ' ' + unit) : null),
    h('span.bar', h('i', { style: { width: (100 * item.value / top) + '%', background: item.colour } })),
    h('b', n(item.value, digits) + ' ' + unit))))
  return h('div.flowList', h('h3', leftTitle ?? L('Ce qui entre', 'What comes in')), rows(left), h('h3', rightTitle ?? L('Ce qui sort', 'What goes out')), rows(right))
}

export function sankey({ left, right, centre, unit, height = 430, label, digits = 0, leftTitle, rightTitle }) {
  if (narrow()) return flowList({ left, right, unit, digits, leftTitle, rightTitle })
  const width = 940, gap = 9, top = 14
  const sum = items => items.reduce((total, item) => total + item.value, 0)
  const total = Math.max(sum(left), sum(right), 1e-9)
  const room = height - top * 2 - gap * (Math.max(left.length, right.length) - 1)
  const k = room / total
  const xL = 250, xC = 462, xR = 674, block = 16
  const svg = s('svg.sankey', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': label })
  const centreHeight = total * k
  const centreTop = (height - centreHeight) / 2

  function side(items, isLeft) {
    const stack = sum(items) * k + gap * (items.length - 1)
    let y = (height - stack) / 2, c = centreTop + (centreHeight - sum(items) * k) / 2
    const labels = []
    for (const item of items) {
      const size = Math.max(0.5, item.value * k)
      const x0 = isLeft ? xL : xR, a = isLeft ? xL + block : xC + block, b = isLeft ? xC : xR
      const mid = (a + b) / 2
      const y0 = isLeft ? y : c, y1 = isLeft ? c : y
      const band = s('path.band', { fill: item.colour, d:
        `M${a} ${y0}C${mid} ${y0} ${mid} ${y1} ${b} ${y1}L${b} ${y1 + size}C${mid} ${y1 + size} ${mid} ${y0 + size} ${a} ${y0 + size}Z` })
      const rect = s('rect', { x: x0, y, width: block, height: size, rx: Math.min(3, size / 2), fill: item.colour })
      const group = s('g.flow', { 'data-id': item.id }, band, rect)
      const describe = event => tooltip(event, h('div', h('b', item.label), h('br'), n(item.value, digits) + ' ' + unit + ' · ' + n(100 * item.value / total, 0) + ' %',
        item.delta !== undefined ? h('div.muted', 'Δ ' + signed(item.delta, digits) + ' ' + unit) : null, item.note ? h('div.muted', item.note) : null))
      group.addEventListener('pointermove', describe)
      group.addEventListener('pointerleave', event => tooltip(event))
      svg.append(group)
      labels.push({ item, at: y + size / 2 })
      y += size + gap
      c += size
    }
    // Keep labels apart when blocks are thin.
    const spacing = 36, floor = height - 16
    for (let i = 1; i < labels.length; i++) labels[i].at = Math.max(labels[i].at, labels[i - 1].at + spacing)
    if (labels.length && labels.at(-1).at > floor) {
      labels.at(-1).at = floor
      for (let i = labels.length - 2; i >= 0; i--) labels[i].at = Math.min(labels[i].at, labels[i + 1].at - spacing)
    }
    for (const { item, at } of labels) {
      const x = isLeft ? xL - 12 : xR + block + 12
      const anchor = isLeft ? 'end' : 'start'
      svg.append(s('text.sName', { x, y: at - 2, 'text-anchor': anchor, class: 'sName' + (item.strong ? ' strong' : '') }, item.label),
        s('text.sValue', { x, y: at + 13, 'text-anchor': anchor }, n(item.value, digits) + ' ' + unit,
          item.delta !== undefined && Math.abs(item.delta) >= 0.5 * 10 ** -digits ? s('tspan', { class: !item.strong ? undefined : item.delta > 0 ? 'up' : 'down', dx: 8 }, 'Δ ' + signed(item.delta, digits)) : null))
    }
  }
  side(left, true)
  side(right, false)
  svg.append(s('rect.core', { x: xC, y: centreTop, width: block, height: centreHeight, rx: 4 }),
    s('text.coreLabel', { x: xC + block / 2, y: Math.max(12, centreTop - 8), 'text-anchor': 'middle' }, centre))
  return svg
}
