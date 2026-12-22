// Time drawn close up: stacked lanes over one time axis, all read at the same hour.
import { h, s, tooltip } from '../../../examples/studio/dom.js'
import { L, n, stamp, dayLabel, months, monthStart } from '../../../examples/studio/i18n.js'
import { linear, ticks, linePath } from '../../../examples/studio/charts.js'
import { legal, rowOf, teintes, text } from './outils.js'

/**
 * lanes: [{ title, unit, height, lines: [{ name, v, was, colour, width, dash }], fill: { top, base, colour, when }, stacks: [{ name, v, colour }], digits, zero }]
 * v and was are functions of the row of the year.
 */
export function pistes({ W, from, count, lanes, hour, onPick, narrow, off, before }) {
  const left = narrow ? 40 : 46, right = 8, titleRoom = narrow ? 30 : 21, gap = 10
  const H = lanes.reduce((acc, lane) => acc + lane.height + titleRoom + gap, 0) + 18
  const svg = s('svg.pistes', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': lanes.map(lane => lane.title).join(', ') })
  const band = (W - left - right) / count, x = i => left + band * (i + 0.5), rows = Array.from({ length: count }, (_, i) => from + i)
  let y0 = 0
  const marks = s('g')
  for (const lane of lanes) {
    const top = y0 + titleRoom, low = top + lane.height
    // The lane's title carries its key, so no separate legend is needed.
    const title = s('text.titre', { x: left, y: y0 + 13 }, s('tspan.t', lane.title))
    const keys = [...lane.lines ?? [], ...lane.stacks ?? [], ...lane.keys ?? []].filter(item => item.name)
    if ((lane.wasTotal || lane.lines?.some(line => line.was)) && keys.length) keys.push({ name: L('avant', 'before'), colour: '#8a94a3' })
    const second = narrow && keys.length ? s('text.titre', { x: left, y: y0 + 26 }) : title
    keys.forEach((item, i) => second.append(s('tspan.cle', { fill: item.colour, dx: narrow ? i ? 7 : 0 : 12 }, item.dash ? '┅ ' : item.v && lane.stacks?.includes(item) || item.block ? '■ ' : '━ '), s('tspan.nomcle', item.name)))
    svg.append(title)
    if (second !== title) svg.append(second)
    const values = [...(lane.lines ?? []).flatMap(line => rows.flatMap(r => line.was ? [line.v(r), line.was(r)] : [line.v(r)])), ...lane.stacks ? rows.flatMap(r => [lane.stacks.reduce((acc, item) => acc + item.v(r), 0), lane.wasTotal?.(r) ?? 0]) : []].filter(Number.isFinite)
    let lo = lane.zero ? 0 : Math.min(...values), hi = Math.max(...values)
    if (!lane.zero) { const pad = Math.max(0.5, (hi - lo) * 0.05); lo -= pad; hi += pad }
    if (hi - lo < 1e-6) hi = lo + 1
    if (lane.floor !== undefined) hi = Math.max(hi, lane.floor)
    const y = linear(lo, hi, low, top)
    for (let i = 0; i < count; i++) if (off?.(rows[i]) && lane.off) svg.append(s('rect.vide', { x: x(i) - band / 2, y: top, width: band + 0.3, height: lane.height }))
    for (const mark of ticks(lo, hi, lane.height > 90 ? 4 : 2)) svg.append(s('line.grille', { x1: left, x2: W - right, y1: y(mark), y2: y(mark) }), text(left - 6, y(mark) + 4, n(mark, 1) + (lane.unit === '°C' ? '°' : ''), 'axe', 'end'))
    if (lane.fill) {
      const { a, b, when, colour } = lane.fill
      const on = rows.map(r => when(r))
      for (let i = 0; i < count; i++) if (on[i]) svg.append(s('rect', { x: x(i) - band / 2 + (band > 5 ? 0.6 : 0), y: Math.min(y(a(rows[i])), y(b(rows[i]))), width: band - (band > 5 ? 1.2 : 0), height: Math.max(0.5, Math.abs(y(a(rows[i])) - y(b(rows[i])))), fill: typeof colour === 'function' ? colour(rows[i]) : colour }))
    }
    if (lane.stacks) rows.forEach((r, i) => {
      let base = 0
      for (const item of lane.stacks) { const value = item.v(r); if (value > 0) svg.append(s('rect', { x: x(i) - band * 0.4, y: y(base + value), width: band * 0.8, height: Math.max(0, y(base) - y(base + value)), fill: item.colour })); base += value }
      const was = lane.wasTotal?.(r)
      if (was > 0) svg.append(s('line.avant', { x1: x(i) - band * 0.5, x2: x(i) + band * 0.5, y1: y(was), y2: y(was) }))
    })
    for (const line of lane.lines ?? []) {
      if (line.was) svg.append(s('path.trait.avant', { d: linePath(rows.map(line.was), x, y) }))
      svg.append(s('path.trait', { d: linePath(rows.map(line.v), x, y), stroke: line.colour, 'stroke-width': line.width ?? 1.8, 'stroke-dasharray': line.dash ? '5 4' : undefined }))
    }
    svg.append(s('line.base', { x1: left, x2: W - right, y1: low, y2: low }))
    y0 = low + gap
  }
  const foot = y0 + 6
  rows.forEach((r, i) => {
    const [day, clock] = legal(r)
    if (clock === 0 || i === 0) svg.append(s('line.jour', { x1: x(i) - band / 2, x2: x(i) - band / 2, y1: titleRoom - 4, y2: foot - 8 }))
    if (count > 24 ? clock === (narrow ? 12 : 13) : false) svg.append(text(x(i), foot + 8, dayLabel(day) + (narrow ? '' : L(', 13 h', ', 13:00')), 'axe jourN', 'middle'))
    else if (count > 24 && !narrow && (clock === 6 || clock === 19)) svg.append(text(x(i), foot + 8, clock + L(' h', ':00'), 'axe', 'middle'))
    else if (count === 24 && clock % (narrow ? 6 : 4) === 0) svg.append(text(x(i), foot + 8, clock + L(' h', ':00'), 'axe', 'middle'))
  })
  const cursor = s('line.curseur', { y1: titleRoom - 4, y2: foot - 8 }), hover = s('rect.survol', { y: titleRoom - 4, width: band, height: foot - titleRoom - 4, visibility: 'hidden' })
  marks.append(hover, cursor)
  svg.append(marks)
  const place = at => { const i = at - from; cursor.setAttribute('visibility', i >= 0 && i < count ? 'visible' : 'hidden'); cursor.setAttribute('x1', x(i)); cursor.setAttribute('x2', x(i)) }
  place(hour)
  const at = event => { const box = svg.getBoundingClientRect(); return Math.max(0, Math.min(count - 1, Math.floor(((event.clientX - box.left) / box.width * W - left) / band))) }
  svg.addEventListener('pointermove', event => {
    const i = at(event), r = rows[i]
    hover.setAttribute('x', x(i) - band / 2); hover.setAttribute('visibility', 'visible')
    tooltip(event, h('div', h('b', stamp(r)), lanes.map(lane => [...lane.lines ?? [], ...lane.stacks ?? []].filter(item => item.name || item.tip).map(item =>
      h('div', (item.name ?? item.tip) + ' ', h('b', n(item.v(r), lane.digits ?? 1) + ' ' + lane.unit), item.was ? h('span.muted', L(' · avant ', ' · before ') + n(item.was(r), lane.digits ?? 1)) : ''))),
    lanes.map(lane => lane.note?.(r) ? h('div', h('b', lane.note(r))) : null), h('div.muted', count > 24 ? L('Cliquez pour ouvrir cette heure', 'Click to open this hour') : L('Cliquez pour choisir cette heure', 'Click to choose this hour'))))
  })
  svg.addEventListener('pointerleave', event => { hover.setAttribute('visibility', 'hidden'); tooltip(event) })
  svg.addEventListener('click', event => onPick(rows[at(event)]))
  return { svg, place }
}

/** The days drawn: those in which DH counts hours, a little wider. */
export function chaude(...houses) {
  let first = 365, last = 0
  for (const house of houses) if (house) for (let i = 0; i < 8760; i++) if (house.s.dCount[i] === 3) { const [day] = legal(i); first = Math.min(first, day); last = Math.max(last, day) }
  return [Math.max(0, first - 4), Math.min(365, last + 5)]
}
/** Every day of the warm season: how hot it felt against the limit, and what each day adds to DH. */
export function saison({ W, H, house, before, hour, onPick, narrow }) {
  const [first, last] = chaude(house, before), count = last - first, left = narrow ? 30 : 46, right = 8
  const day = (series, d, how) => { let out = how === 'sum' ? 0 : -Infinity; for (let c = 0; c < 24; c++) { const v = series[rowOf(d, c)]; out = how === 'sum' ? out + v : Math.max(out, v) } return out }
  const list = (item, key, how) => Array.from({ length: count }, (_, i) => day(item.s[key], first + i, how))
  const felt = list(house, 'dOp', 'max'), out = list(house, 'dOut', 'max'), limit = list(house, 'dLim', 'max'), dh = list(house, 'dEx', 'sum')
  const was = before && list(before, 'dOp', 'max'), dhWas = before && list(before, 'dEx', 'sum')
  const top = 26, low = H - 22, mid = low - (narrow ? 62 : 76)
  const x = i => left + (W - left - right) * (i + 0.5) / count, band = (W - left - right) / count
  const lo = Math.min(...felt, ...out) - 0.5, hi = Math.max(...felt, ...out, ...was ?? []) + 0.8, y = linear(lo, hi, mid - 14, top)
  const peak = Math.max(...dh, ...dhWas ?? [], 1), yd = linear(0, peak, low, mid + 8)
  const svg = s('svg.pistes.saison', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': L('La saison chaude, jour par jour : température ressentie, limite et degrés-heures', 'The warm season day by day: felt temperature, limit and degree-hours') })
  for (const mark of ticks(lo, hi, 4)) svg.append(s('line.grille', { x1: left, x2: W - right, y1: y(mark), y2: y(mark) }), text(left - 6, y(mark) + 4, n(mark, 0) + '°', 'axe', 'end'))
  months().forEach((name, m) => { const i = monthStart(m) / 24 - first; if (i >= 0 && i < count) svg.append(s('line.jour', { x1: x(i) - band / 2, x2: x(i) - band / 2, y1: top - 4, y2: low }), text(x(i) - band / 2 + 5, low + 16, name, 'axe')) })
  // The excess is filled day by day, only where the day adds something.
  felt.forEach((value, i) => { if (dh[i] > 0 && value > limit[i]) svg.append(s('rect', { x: x(i) - band / 2, y: y(value), width: band + 0.3, height: y(limit[i]) - y(value), fill: teintes.chaud, opacity: 0.75 })) })
  svg.append(s('path.trait', { d: linePath(out, x, y), stroke: teintes.froid, 'stroke-width': 1.3 }))
  if (was) svg.append(s('path.trait.avant', { d: linePath(was, x, y) }))
  svg.append(s('path.trait', { d: linePath(limit, x, y), stroke: teintes.encre, 'stroke-width': 1.6, 'stroke-dasharray': '6 4' }), s('path.trait', { d: linePath(felt, x, y), stroke: teintes.ressentie, 'stroke-width': 2.4 }))
  dh.forEach((value, i) => {
    if (value > 0) svg.append(s('rect', { x: x(i) - band * 0.4, y: yd(value), width: band * 0.8, height: Math.max(0.6, low - yd(value)), fill: teintes.chaud }))
    if (dhWas?.[i] > 0) svg.append(s('line.avant', { x1: x(i) - band * 0.5, x2: x(i) + band * 0.5, y1: yd(dhWas[i]), y2: yd(dhWas[i]) }))
  })
  svg.append(s('line.base', { x1: left, x2: W - right, y1: low, y2: low }))
  const best = dh.indexOf(Math.max(...dh))
  let a = best, b = best
  while (a > 0 && dh[a - 1] > 0) a--
  while (b < count - 1 && dh[b + 1] > 0) b++
  const wave = dh.slice(a, b + 1).reduce((p, q) => p + q, 0), total = dh.reduce((p, q) => p + q, 0)
  if (!narrow) {
    svg.append(text(left + 4, 13, L('Maximum de chaque jour :', 'Maximum of each day:'), 'nomcle'),
      s('text.titre', { x: left + 158, y: 13 }, s('tspan.cle', { fill: teintes.ressentie }, '━ '), s('tspan.nomcle', L('ressenti dans la maison', 'felt in the house')), s('tspan.cle', { fill: teintes.encre, dx: 12 }, '┅ '), s('tspan.nomcle', L('limite de confort', 'comfort limit')), s('tspan.cle', { fill: teintes.froid, dx: 12 }, '━ '), s('tspan.nomcle', L('dehors', 'outside')), before ? [s('tspan.cle', { fill: teintes.gris, dx: 12 }, '━ '), s('tspan.nomcle', L('maison de départ', 'starting house'))] : ''),
      text(left + 4, mid + 6, L('Degrés-heures ajoutés par jour', 'Degree-hours added per day'), 'nomcle'))
  } else svg.append(s('text.titre', { x: left, y: 11 }, s('tspan.cle', { fill: teintes.ressentie }, '━ '), s('tspan.nomcle', L('ressenti', 'felt')), s('tspan.cle', { fill: teintes.encre, dx: 8 }, '┅ '), s('tspan.nomcle', L('limite', 'limit')), s('tspan.cle', { fill: teintes.froid, dx: 8 }, '━ '), s('tspan.nomcle', L('dehors', 'outside')), s('tspan.cle', { fill: teintes.chaud, dx: 8 }, '■ '), s('tspan.nomcle', L('DH du jour', 'DH of the day'))))
  if (total > 0) {
    const share = L(`${b - a + 1} jours font ${n(100 * wave / total, 0)} % du total`, `${b - a + 1} days make ${n(100 * wave / total, 0)}% of the total`)
    svg.append(s('path.accolade', { d: `M${x(a) - band / 2} ${mid + 2}V${mid - 4}H${x(b) + band / 2}V${mid + 2}` }), text((x(a) + x(b)) / 2, mid - 9, share, 'note', narrow ? 'end' : 'middle'))
  }
  const veil = s('rect.voile', { x: W, y: top - 6, width: 0, height: low - top + 6 })
  svg.append(veil)
  const today = legal(hour)[0] - first
  if (today >= 0 && today < count) svg.append(s('line.curseur', { x1: x(today), x2: x(today), y1: top - 4, y2: low }))
  const at = event => { const box = svg.getBoundingClientRect(); return Math.max(0, Math.min(count - 1, Math.floor(((event.clientX - box.left) / box.width * W - left) / band))) }
  svg.addEventListener('pointermove', event => { const i = at(event); tooltip(event, h('div', h('b', dayLabel(first + i)), h('div', L('Ressenti max ', 'Peak felt ') + n(felt[i], 1) + ' °C'), h('div', L('Limite ', 'Limit ') + n(limit[i], 1) + ' °C'), h('div', L('Dehors max ', 'Peak outside ') + n(out[i], 1) + ' °C'), h('div', L('Ajoute ', 'Adds '), h('b', n(dh[i], 1) + ' °C·h'), dhWas ? h('span.muted', L(' · avant ', ' · before ') + n(dhWas[i], 1)) : ''), h('div.muted', L('Cliquez pour ouvrir ce jour', 'Click to open this day')))) })
  svg.addEventListener('pointerleave', event => tooltip(event))
  svg.addEventListener('click', event => { const d = first + at(event); let best = rowOf(d, 0); for (let c = 0; c < 24; c++) if (house.s.dOp[rowOf(d, c)] > house.s.dOp[best]) best = rowOf(d, c); onPick(best) })
  return { svg, grow(day) { const i = Math.max(0, Math.min(count, day - first)); veil.setAttribute('x', left + band * i); veil.setAttribute('width', Math.max(0, W - left - band * i)) } }
}
