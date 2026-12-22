// From the meter to the rooms and the taps: what is bought, what the outside air adds, what is lost on the way.
import { h, s, tooltip } from '../../../examples/studio/dom.js'
import { L, n } from '../../../examples/studio/i18n.js'
import { spread, teintes, text } from './outils.js'

/** One set of flows, in Wh, for the whole year or for one hour. */
export function annuel(house) {
  const { uses, useful, generated, water, pipes, charge } = house.energy
  return { heat: uses.heating, ecs: uses.ecs, light: uses.lighting, vent: uses.ventilationAuxiliary + uses.distributionAuxiliary, given: generated, useful, charge: charge ?? pipes, water }
}
export function horaire(house, hour) {
  const v = key => house.s[key][hour]
  return { heat: v('eHeat'), ecs: v('eWater'), light: v('eLight'), vent: v('eVent') + v('eDist'), given: v('eGiven'), useful: v('eUseful'), charge: v('eCharge'), water: v('eDraw'), hourly: true }
}
export function energie({ narrow, f, scaleWith = [], pump, before, unit = 'kWh' }) {
  const W = narrow ? 358 : 1100, H = narrow ? 420 : 330, u = unit === 'kWh' ? 1000 : 1
  const svg = s('svg.flux.energie', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': L('De l’électricité achetée à la chaleur utile', 'From the electricity bought to useful heat') })
  const pt = (a, c) => narrow ? c.toFixed(1) + ' ' + a.toFixed(1) : a.toFixed(1) + ' ' + c.toFixed(1), across = narrow ? W : H
  const size = x => { const air = Math.max(0, x.given - x.heat) + Math.max(0, x.charge - x.ecs); return x.heat + x.ecs + x.light + x.vent + air }
  const total = Math.max(1, ...[f, ...scaleWith].map(size)), k = (narrow ? 172 : 218) / total
  const airHeat = Math.max(0, f.given - f.heat), airWater = Math.max(0, f.charge - f.ecs), grid = f.heat + f.ecs + f.light + f.vent
  const A = narrow ? { a: 58, m0: 172, m1: 216, b: 330 } : { a: 214, m0: 486, m1: 628, b: 862 }
  const gap = narrow ? 14 : 26, start = narrow ? 14 : 26
  const band = (a0, c0, a1, c1, w, colour, info, cls = '') => {
    if (w < 0.25) return
    const m = (a0 + a1) / 2, node = s('path.fil' + cls, { fill: colour, d: `M${pt(a0, c0)}C${pt(m, c0)} ${pt(m, c1)} ${pt(a1, c1)}L${pt(a1, c1 + w)}C${pt(m, c1 + w)} ${pt(m, c0 + w)} ${pt(a0, c0 + w)}Z` })
    node.addEventListener('pointermove', event => tooltip(event, h('div', h('b', info[0]), h('div', n(info[1] / u, 0) + ' ' + unit)))); node.addEventListener('pointerleave', event => tooltip(event))
    svg.append(node)
  }
  const block = (a, c, da, w, colour) => svg.append(s('rect', narrow ? { x: c, y: a, width: Math.max(1, w), height: da, fill: colour, rx: 2 } : { x: a, y: c, width: da, height: Math.max(1, w), fill: colour, rx: 2 }))
  // Left: the outside air above, the meter below. What the meter feeds directly leaves at the bottom.
  const cAir = start, wAir = (airHeat + airWater) * k, cGrid = cAir + wAir + (wAir > 1 ? gap : 0), wPump = (f.heat + f.ecs) * k
  const machine = cAir + (wAir > 1 ? gap / 2 : 0), inside = (f.heat + f.ecs + airHeat + airWater) * k
  const t = 9
  band(A.a + t, cAir, A.m0, machine, wAir, '#dae5ee', [L('Chaleur prise à l’air extérieur', 'Heat taken from the outside air'), airHeat + airWater])
  band(A.a + t, cGrid, A.m0, machine + wAir, f.heat * k, teintes.chaud, [L('Électricité pour le chauffage', 'Electricity for heating'), f.heat])
  band(A.a + t, cGrid + f.heat * k, A.m0, machine + wAir + f.heat * k, f.ecs * k, teintes.eau, [L('Électricité pour l’eau chaude', 'Electricity for hot water'), f.ecs])
  if (wAir > 0.5) block(A.a, cAir, t, wAir, '#9db6cc')
  block(A.a, cGrid, t, grid * k, teintes.encre)
  // Right: useful heat, then what is lost, then light and fans.
  // Over a year the difference between heat made and heat used is a loss. Within one hour it is not: the tank fills,
  // and heat the pump could not give is carried to the next hours. So an hour only shows where the heat is sent.
  const pipes = f.hourly ? 0 : Math.max(0, f.given - f.useful), lost = f.hourly ? 0 : Math.max(0, f.charge - f.water)
  const outs = [['heat', f.hourly ? L('Envoyé au chauffage', 'Sent to the heating') : L('Chauffage des pièces', 'Heating the rooms'), f.hourly ? L('Chauffage', 'Heating') : L('Pièces', 'Rooms'), f.hourly ? f.given : f.useful, '#e0b89c'], ['pipes', L('perdu dans les tuyaux', 'lost in the pipes'), '', pipes, '#eceef1'],
    ['water', f.hourly ? L('Mis dans le ballon', 'Put into the tank') : L('Eau chaude aux robinets', 'Hot water at the taps'), f.hourly ? L('Ballon', 'Tank') : L('Robinets', 'Taps'), f.hourly ? f.charge : f.water, '#cdb3cc'], ['lost', L('Perdu par le ballon et les tuyaux', 'Lost by the tank and pipes'), L('Pertes', 'Losses'), lost, '#dfe3e8'],
    ['light', L('Éclairage', 'Lighting'), L('Lumière', 'Light'), f.light, teintes.lumiere], ['vent', L('Ventilation et pompes', 'Fans and pumps'), L('Ventil.', 'Fans'), f.vent, teintes.air]].filter(item => item[3] * k > (narrow ? 1 : 0.4) || ['light', 'vent'].includes(item[0]) && item[3] > 0)
  const list = outs.map(item => ({ item, w: item[3] * k, room: narrow ? Math.max(52, item[3] * k + 6) : Math.max(item[0] === 'pipes' ? 20 : 37, item[3] * k + 7), at: 0 }))
  const used = list.reduce((acc, item) => acc + item.room, 0)
  let c = Math.max(4, (across - used) / 2)
  for (const item of list) { item.at = c + item.room / 2; c += item.room }
  spread(list, 2, across - 2)
  let cm = machine, cg = cGrid + wPump
  for (const entry of list) {
    const [id, name, short, value, colour] = entry.item, direct = id === 'light' || id === 'vent'
    const outer = entry.at - entry.w / 2
    if (direct) { band(A.a + t, cg, A.b, outer, entry.w, colour, [name, value]); cg += entry.w } else { band(A.m1, cm, A.b, outer, entry.w, colour, [name, value]); cm += entry.w }
    const strong = !['pipes', 'lost'].includes(id)
    if (narrow) { if (id !== 'pipes') svg.append(s('g.nom', text(Math.min(W - 26, Math.max(28, entry.at)), A.b + 18, short, 'mot', 'middle'), text(Math.min(W - 26, Math.max(28, entry.at)), A.b + 33, n(value / u, 0), 'val', 'middle'))) }
    else if (id === 'pipes') svg.append(text(A.b + 14, entry.at + 4, n(value / u, 0) + ' ' + unit + ' ' + name, 'val'))
    else svg.append(s('g.nom' + (strong ? '' : '.faible'), text(A.b + 14, entry.at - 2, name, 'mot'), s('text.val', { x: A.b + 14, y: entry.at + 14 }, n(value / u, 0) + ' ' + unit)))
  }
  // The machine sits on the flows it joins.
  const off = inside < 1
  const mw = Math.max(narrow ? 120 : 64, inside + 16), mc = machine - 8 - (mw - inside - 16) / 2
  svg.append(s('rect.machine', narrow ? { x: Math.max(1, mc), y: A.m0, width: Math.min(W - 2, mw), height: A.m1 - A.m0, rx: 6 } : { x: A.m0, y: Math.max(1, mc), width: A.m1 - A.m0, height: mw, rx: 6 }))
  const mx = narrow ? Math.max(1, mc) + Math.min(W - 2, mw) / 2 : (A.m0 + A.m1) / 2, my = narrow ? (A.m0 + A.m1) / 2 : Math.max(1, mc) + mw / 2
  svg.append(text(mx, my - (off ? -5 : 4), (pump ? L('Pompe à chaleur', 'Heat pump') : L('Panneaux et ballon', 'Panels and tank')) + (off ? L(' à l’arrêt', ' off') : ''), 'mot', 'middle'))
  const made = f.given + f.charge, eaten = f.heat + f.ecs
  if (!off && eaten > 0) svg.append(...narrow ? [text(mx, my + 13, L(`1 kWh acheté en donne ${n(made / eaten, 1)}`, `1 kWh bought gives ${n(made / eaten, 1)}`), 'val', 'middle')] : [text(mx, my + 14, L('1 kWh acheté', '1 kWh bought'), 'val', 'middle'), text(mx, my + 31, L(`en donne ${n(made / eaten, 1)}`, `gives ${n(made / eaten, 1)}`), 'val', 'middle')])
  const side = (c0, w, name, value, was) => {
    if (narrow) { const x = Math.min(W - 60, Math.max(60, c0 + w / 2)); svg.append(s('g.nom', text(x, 24, name, 'mot', 'middle'), text(x, 40, n(value / u, 0) + ' ' + unit, 'val', 'middle'))) }
    else svg.append(s('g.nom', text(A.a - 12, c0 + w / 2 - 2, name, 'mot', 'end'), s('text.val', { x: A.a - 12, y: c0 + w / 2 + 15, 'text-anchor': 'end' }, n(value / u, 0) + ' ' + unit, was !== undefined ? s('tspan.ecart', { dx: 7 }, (value > was ? '+' : '−') + n(Math.abs(value - was) / u, 0)) : '')))
  }
  if (wAir > 1) side(cAir, wAir, narrow ? L('Air extérieur', 'Outside air') : L('Pris à l’air extérieur', 'Taken from outside air'), airHeat + airWater)
  side(cGrid, grid * k, narrow ? L('Acheté', 'Bought') : L('Électricité achetée', 'Electricity bought'), grid, before ? before.heat + before.ecs + before.light + before.vent : undefined)
  if (!narrow && before && wAir <= 1) { const was = before.given - before.heat + before.charge - before.ecs; svg.append(s('g.nom', text(A.a - 12, cGrid + grid * k / 2 + 52, L('Pris à l’air extérieur', 'Taken from outside air'), 'mot', 'end'), s('text.val', { x: A.a - 12, y: cGrid + grid * k / 2 + 69, 'text-anchor': 'end' }, '0 ' + unit, was > 1 ? s('tspan.ecart', { dx: 7 }, '−' + n(was / u, 0)) : ''))) }
  return svg
}
