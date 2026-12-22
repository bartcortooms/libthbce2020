// One hour, three ways: the three temperatures of Th-B, the thermometer of Th-D.
// `reseau` follows the network of examples/studio/views/hour.js, with plainer names.
import { s } from '../../../examples/studio/dom.js'
import { L, n, signed } from '../../../examples/studio/i18n.js'
import { temperature, css, inkOn } from '../../../examples/studio/color.js'
import { linear, ticks } from '../../../examples/studio/charts.js'
import { teintes, text } from './outils.js'

export function reseau(house, hour, narrow) {
  // Where things stand, wide or on a phone: outside box, exchange label, node, entering arrow, its details.
  const at = narrow ? { W: 358, box: [2, 50], label: 97, nx: 188, r: 32, shell: 52, from: 284, list: 290 } : { W: 760, box: [16, 70], label: 160, nx: 356, r: 37, shell: 120, from: 540, list: 552 }
  const v = key => house.s[key][hour], { airSurface, surfaceMass } = house.model
  const t = { air: v('bAir'), surface: v('bSurf'), mass: v('bMass') }, out = v('bOut')
  const svg = s('svg.reseau', { viewBox: `0 0 ${at.W} ${narrow ? 440 : 432}`, role: 'img', 'aria-label': L('La maison en trois températures : air, surfaces et masse', 'The house as three temperatures: air, surfaces and mass') })
  const nx = at.nx, ys = { air: 92, surface: 214, mass: 336 }
  const exchange = { air: v('hEi') * (out - t.air), surface: v('hEs') * (out - t.surface), mass: v('hEm') * (out - t.mass) }
  const up = { a: airSurface * (t.surface - t.air), b: surfaceMass * (t.mass - t.surface) }
  const enter = { air: v('inA'), surface: v('inS'), mass: v('inM') }
  const biggest = Math.max(400, ...[...Object.values(exchange), ...Object.values(up), ...Object.values(enter)].map(Math.abs))
  const thick = watts => 1.5 + 21 * Math.abs(watts) / biggest
  function link(x1, y1, x2, y2, watts, colour) {
    if (Math.abs(watts) < 1) return s('g')
    const [ax, ay, bx, by] = watts >= 0 ? [x1, y1, x2, y2] : [x2, y2, x1, y1]
    const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len, w = thick(watts), head = 9 + w * 0.35, half = w / 2 + 4
    const tx = bx - ux * head, ty = by - uy * head
    return s('g', s('path', { d: `M${ax} ${ay}L${tx} ${ty}`, stroke: colour, 'stroke-width': w, fill: 'none' }), s('path', { fill: colour, d: `M${bx} ${by}L${tx - uy * half} ${ty + ux * half}L${tx + uy * half} ${ty - ux * half}Z` }))
  }
  svg.append(s('path.coque', { d: `M${nx - at.shell} 408V62L${nx} 14 ${nx + at.shell} 62V408Z` }))
  const cold = '#7fb1e6', warm = '#ee9a6c', skin = temperature(out)
  svg.append(s('rect.dehors', { x: at.box[0], y: 48, width: at.box[1], height: 332, rx: 6, fill: css(skin) }), s('text.grosT', { x: at.box[0] + at.box[1] / 2, y: 220, 'text-anchor': 'middle', fill: inkOn(skin) }, n(out, 1) + '°'), text(at.box[0] + at.box[1] / 2, 38, L('Dehors', 'Outside'), 'mot', 'middle'))
  const what = { air: L('air renouvelé', 'air renewal'), surface: L('fenêtres', 'windows'), mass: narrow ? L('parois', 'fabric') : L('murs, toit, sol', 'walls, roof, floor') }
  const names = { air: L('Air', 'Air'), surface: L('Surfaces', 'Surfaces'), mass: L('Masse', 'Mass') }
  const split = { air: ['sunA', 'intA', 'inA'], surface: ['sunS', 'intS', 'inS'], mass: ['sunM', 'intM', 'inM'] }
  const system = v('bHeat') > v('bCool')
  for (const key of ['air', 'surface', 'mass']) {
    const y = ys[key], q = exchange[key], tone = temperature(t[key])
    svg.append(link(at.box[0] + at.box[1] + 2, y, nx - at.r - 3, y, q, q >= 0 ? warm : cold), text(at.label, y - 17, n(Math.abs(q), 0) + ' W', 'mot', 'middle'), text(at.label, y + 26, what[key], 'val', 'middle'))
    svg.append(link(at.from, y, nx + at.r + 3, y, enter[key], enter[key] >= 0 ? warm : cold))
    const [sun, internal] = split[key].map(name => v(name)), rest = enter[key] - sun - internal
    const parts = [[L('soleil', 'sun'), sun, teintes.soleil], [L('occupants', 'people'), internal, '#b78fb0'], [system || rest >= 0 ? L('chauffage', 'heating') : L('refroidissement', 'cooling'), rest, rest >= 0 ? teintes.chauffage : teintes.froid]]
    parts.filter(([, watts]) => Math.abs(watts) >= 1).forEach(([label, watts, colour], i, list) => { const yy = y - (list.length - 1) * 9 + i * 18; svg.append(s('rect', { x: at.list, y: yy - 6, width: 11, height: 11, rx: 2, fill: colour }), text(at.list + (narrow ? 14 : 18), yy + 4, (narrow ? '' : label + ' ') + signed(watts, 0) + ' W', 'val')) })
    svg.append(s('circle.noeud', { cx: nx, cy: y, r: at.r, fill: css(tone) }), s('text.grosT', { x: nx, y: y + 8, 'text-anchor': 'middle', fill: inkOn(tone) }, n(t[key], 1) + '°'), narrow ? text(nx + 24, y - 30, names[key], 'mot') : text(nx - 46, y - 26, names[key], 'mot', 'end'))
  }
  svg.append(link(nx, ys.surface - 38, nx, ys.air + 38, up.a, teintes.gris), text(nx + (narrow ? 14 : 24), (ys.air + ys.surface) / 2 + (narrow ? -3 : 5), n(Math.abs(up.a), 0) + ' W', 'val'), link(nx, ys.mass - 38, nx, ys.surface + 38, up.b, teintes.gris), text(nx + (narrow ? 14 : 24), (ys.surface + ys.mass) / 2 + (narrow ? -3 : 5), n(Math.abs(up.b), 0) + ' W', 'val'))
  const store = v('bStore')
  svg.append(text(nx, narrow ? 402 : 398, (store >= 0 ? L('La masse met de côté ', 'The mass stores ') : L('La masse rend ', 'The mass gives back ')) + n(Math.abs(store), 0) + ' W', 'mot', 'middle'))
  if (narrow) [[L('soleil', 'sun'), teintes.soleil], [L('occupants', 'people'), '#b78fb0'], system || v('bCool') === 0 ? [L('chauffage', 'heating'), teintes.chauffage] : [L('refroidissement', 'cooling'), teintes.froid]].forEach(([label, colour], i) => svg.append(s('rect', { x: 90 + i * 90 - (i === 0 ? 20 : 30), y: 422, width: 11, height: 11, rx: 2, fill: colour }), text(90 + i * 90 - (i === 0 ? 5 : 15), 432, label, 'val')))
  return svg
}

/** The hour of Th-D read as a thermometer set across a section of the house. */
export function thermometre(house, hour, narrow, before) {
  const v = key => house.s[key][hour], out = v('dOut'), felt = v('dOp'), limit = v('dLim'), counts = v('dCount') === 3 && felt > limit
  const W = narrow ? 358 : 640, H = 420, all = [out, felt, limit, v('dAir'), v('dRad'), v('dMass'), before?.s.dOp[hour] ?? felt]
  const lo = Math.min(...all, limit - 2) - 1.5, hi = Math.max(...all) + 1.5, y = linear(lo, hi, H - 26, 34)
  const x0 = narrow ? 104 : 190, x1 = narrow ? 350 : 600, svg = s('svg.thermo', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': L('Les températures de cette heure, dehors et dans la maison', 'The temperatures of this hour, outside and in the house') })
  svg.append(s('path.coque', { d: `M${x0} ${H - 14}V26L${(x0 + x1) / 2} 4 ${x1} 26V${H - 14}Z` }))
  for (const mark of ticks(lo, hi, 7)) svg.append(s('line.grille', { x1: 34, x2: x1, y1: y(mark), y2: y(mark) }), text(28, y(mark) + 4, n(mark, 0) + '°', 'axe', 'end'))
  if (counts) svg.append(s('rect', { x: x0 + 1, y: y(felt), width: x1 - x0 - 2, height: y(limit) - y(felt), fill: teintes.chaud, opacity: 0.28 }), 
    s('path.mesure', { d: `M${x1 - 16} ${y(felt)}V${y(limit)}` }), text(x1 - 24, (y(felt) + y(limit)) / 2 + 5, '+' + n(felt - limit, 2) + ' °C', 'fort', 'end'), text(x1 - 24, (y(felt) + y(limit)) / 2 + 22, L('pendant une heure', 'for one hour'), 'val', 'end'))
  svg.append(s('line', { x1: x0, x2: x1, y1: y(limit), y2: y(limit), stroke: teintes.encre, 'stroke-width': 2, 'stroke-dasharray': '6 4' }), text(x1 - 8, y(limit) + 17, L('limite ', 'limit ') + n(limit, 1) + ' °C', 'mot', 'end'),
    s('line', { x1: x0, x2: x1, y1: y(felt), y2: y(felt), stroke: teintes.ressentie, 'stroke-width': 3 }))
  if (before && Math.abs(before.s.dOp[hour] - felt) > 0.05) { const w = before.s.dOp[hour]; svg.append(s('line.avant', { x1: x0, x2: x1, y1: y(w), y2: y(w) }), text(x1 - 8, y(w) - 6, L('avant ', 'before ') + n(w, 1) + ' °C', 'val', 'end')) }
  svg.append(text(x1 - 8, y(felt) - 8, L('ressentie ', 'felt ') + n(felt, 1) + ' °C', 'fort chaudT', 'end'))
  const dots = [[narrow ? 68 : 110, out, L('Dehors', 'Outside')], [x0 + (narrow ? 26 : 50), v('dAir'), L('Air', 'Air')], [x0 + (narrow ? 70 : 125), v('dRad'), L('Parois', 'Walls')], [x0 + (narrow ? 116 : 205), v('dMass'), L('Masse', 'Mass')]]
  for (const [x, value, label] of dots) {
    const below = label !== dots[0][2] && value < felt - 0.4
    svg.append(s('circle.noeud', { cx: x, cy: y(value), r: 9, fill: css(temperature(value)) }), text(x, y(value) + (below ? 25 : -28), label, 'mot', 'middle'), text(x, y(value) + (below ? 39 : -14), n(value, 1) + '°', 'val', 'middle'))
  }
  return svg
}
