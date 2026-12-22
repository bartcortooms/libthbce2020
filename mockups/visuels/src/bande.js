// The whole year of the chosen figure, one cell per hour. It stays under every picture: it says when, shows where
// the picture sits in the year, and a click goes there.
import { h, tooltip } from './dom.js'
import { L, n, signed, stamp, months, monthStart } from '../../../examples/studio/i18n.js'
import { heat, cold, css } from '../../../examples/studio/color.js'
import { legal, rowOf, teintes } from './outils.js'

const hex = value => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16))
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const paper = [246, 247, 249], blank = [232, 235, 239]
const curve = t => Math.min(1, Math.max(0, t)) ** 0.6
const use = { eHeat: hex(teintes.chaud), eWater: hex(teintes.eau), eLight: hex(teintes.lumiere), eVent: hex(teintes.air) }

const kinds = {
  bbio: { read: (s, i) => s.bHeat[i] + s.bCool[i], unit: 'W', per: 1000, sumUnit: 'kWh',
    cell: (s, i, max) => s.bHeat[i] > 0 ? heat(0.12 + 0.75 * curve(s.bHeat[i] / max)) : s.bCool[i] > 0 ? cold(0.12 + 0.75 * curve(s.bCool[i] / max)) : paper,
    title: () => L('Les 8 760 heures de l’année', 'The 8,760 hours of the year'),
    key: max => [[ramp(t => heat(t ? 0.12 + 0.75 * t : 0)), L('chauffage', 'heating')], [ramp(t => cold(t ? 0.12 + 0.75 * t : 0)), L('froid', 'cooling')], [null, L('plus foncé : plus de puissance, jusqu’à ', 'darker: more power, up to ') + n(max, 0) + ' W']],
    tip: (s, i) => s.bHeat[i] > 0 ? L('Chauffage ', 'Heating ') + n(s.bHeat[i], 0) + ' W' : s.bCool[i] > 0 ? L('Froid ', 'Cooling ') + n(s.bCool[i], 0) + ' W' : L('Aucun besoin', 'No need') },
  dh: { read: (s, i) => s.dEx[i], unit: '°C·h', per: 1, sumUnit: '°C·h',
    cell: (s, i, max) => s.dEx[i] > 0 ? heat(0.25 + 0.75 * s.dEx[i] / max) : s.dCount[i] === 3 ? paper : blank,
    title: () => L('Les 8 760 heures de l’année', 'The 8,760 hours of the year'),
    key: max => [[ramp(t => heat(0.25 + 0.75 * t)), L('heures trop chaudes, jusqu’à ', 'hours too hot, up to ') + n(max, 1) + ' °C ' + L('de trop', 'too much')], [css(blank), L('heures non comptées : logement vide, ou hors saison', 'hours not counted: empty dwelling, or out of season')]],
    tip: (s, i) => s.dEx[i] > 0 ? '+' + n(s.dEx[i], 1) + ' °C·h' : s.dCount[i] === 3 ? L('Sous la limite', 'Below the limit') : L('Heure non comptée', 'Hour not counted') },
  cep: { read: (s, i) => s.eHeat[i] + s.eWater[i] + s.eLight[i] + s.eVent[i] + s.eDist[i], unit: 'Wh', per: 1000, sumUnit: 'kWh',
    cell: (s, i, max) => { let best = 'eVent'; for (const key in use) if (s[key][i] > s[best][i]) best = key; return mix(paper, use[best], 0.12 + 0.88 * curve(kinds.cep.read(s, i) / max)) },
    title: () => L('Les 8 760 heures de l’année', 'The 8,760 hours of the year'),
    key: () => [[teintes.chaud, L('chauffage', 'heating')], [teintes.eau, L('eau chaude', 'hot water')], [teintes.lumiere, L('éclairage', 'lighting')], [teintes.air, L('ventilation', 'ventilation')], [null, L('l’usage qui achète le plus ; plus foncé : plus d’achats', 'the use that buys most; darker: more bought')]],
    tip: (s, i) => L('Achète ', 'Buys ') + n(kinds.cep.read(s, i), 0) + ' Wh' }
}
const ramp = colour => 'linear-gradient(90deg,' + [0, 0.25, 0.5, 0.75, 1].map(t => css(colour(t))).join(',') + ')'
const less = hex('#0f7b52'), more = hex('#9c1f6b')
export const read = (figure, s, i) => kinds[figure].read(s, i)

export function peakOf(figure, house, floor = 0) { let max = 1; for (let i = 0; i < 8760; i++) max = Math.max(max, kinds[figure].read(house.s, i)); return Math.max(max, floor) }

/** Paints one year in legal time, so that a row is the hour people live by. */
export function peindre(canvas, figure, house, max, before) {
  canvas.width = 365; canvas.height = 24
  const context = canvas.getContext('2d'), image = context.createImageData(365, 24), kind = kinds[figure]
  let gap = 1
  if (before) for (let i = 0; i < 8760; i++) gap = Math.max(gap, Math.abs(kind.read(house.s, i) - kind.read(before.s, i)))
  for (let day = 0; day < 365; day++) for (let clock = 0; clock < 24; clock++) {
    const i = rowOf(day, clock)
    let colour
    if (before) { const d = kind.read(house.s, i) - kind.read(before.s, i); colour = Math.abs(d) < 0.5 * (figure === 'dh' ? 0.1 : 1) ? paper : mix(paper, d < 0 ? less : more, 0.15 + 0.85 * curve(Math.abs(d) / gap)) }
    else colour = kind.cell(house.s, i, max)
    const at = 4 * (clock * 365 + day)
    image.data[at] = colour[0]; image.data[at + 1] = colour[1]; image.data[at + 2] = colour[2]; image.data[at + 3] = 255
  }
  context.putImageData(image, 0, 0)
  return gap
}
export const cles = (figure, max) => h('ul.cles', kinds[figure].key(max).map(([colour, label]) => h('li', colour ? h('i', { class: colour.startsWith('linear') ? 'long' : '', style: { background: colour } }) : null, label)))

export function parMois(figure, house) {
  const out = Array(12).fill(0)
  for (let i = 0; i < 8760; i++) { const [day] = legal(i); let m = 0; while (m < 11 && day * 24 >= monthStart(m + 1)) m++; out[m] += kinds[figure].read(house.s, i) / kinds[figure].per }
  return out
}

export function bande({ figure, house, before, max, delta, span, spot, onPick, onMonth, month, actions, narrow }) {
  const canvas = h('canvas', { role: 'img', tabindex: 0, 'aria-label': L('L’année heure par heure : une colonne par jour, de minuit en haut à 23 h en bas', 'The year hour by hour: one column per day, midnight at the top, 23:00 at the bottom') })
  const gap = peindre(canvas, figure, house, max, delta ? before : undefined)
  const frame = h('i.cadre'), dot = h('i.point'), veil = h('i.rideau'), head = h('i.tete')
  if (span) { frame.style.left = 100 * span[0] / 365 + '%'; frame.style.width = 100 * (span[1] - span[0]) / 365 + '%' } else frame.hidden = true
  if (spot !== undefined) { const [day, clock] = legal(spot); dot.style.left = 100 * (day + 0.5) / 365 + '%'; dot.style.top = 100 * (clock + 0.5) / 24 + '%' } else dot.hidden = true
  veil.hidden = head.hidden = true
  const at = event => { const box = canvas.getBoundingClientRect(); return rowOf(Math.max(0, Math.min(364, Math.floor(365 * (event.clientX - box.left) / box.width))), Math.max(0, Math.min(23, Math.floor(24 * (event.clientY - box.top) / box.height)))) }
  const kind = kinds[figure]
  canvas.addEventListener('pointermove', event => { const i = at(event); tooltip(event, h('div', h('b', stamp(i)), h('div', kind.tip(house.s, i)), before ? h('div.muted', L('avant ', 'before ') + n(kind.read(before.s, i), figure === 'dh' ? 1 : 0) + ' ' + kind.unit) : null, h('div.muted', L('Cliquez pour voir ces jours', 'Click to see these days')))) })
  canvas.addEventListener('pointerleave', event => tooltip(event))
  canvas.addEventListener('click', event => onPick(at(event)))
  canvas.addEventListener('keydown', event => { const step = { ArrowLeft: -24, ArrowRight: 24, ArrowUp: -1, ArrowDown: 1 }[event.key]; if (step) { event.preventDefault(); onPick((spot ?? 4000) + step) } })
  const totals = parMois(figure, house), was = before && parMois(figure, before)
  const key = delta ? h('ul.cles', h('li', h('i', { style: { background: '#0f7b52' } }), L('moins qu’avant', 'less than before')), h('li', h('i', { style: { background: '#9c1f6b' } }), L('plus qu’avant', 'more than before')), h('li', L('jusqu’à ', 'up to ') + n(gap, figure === 'dh' ? 1 : 0) + ' ' + kind.unit)) : cles(figure, max)
  const node = h('section.bande', h('div.bTete', h('h2', kind.title()), key, h('div.bActions', actions)),
    h('div.bCorps', h('div.heures', ['0 h', '6 h', '12 h', '18 h'].map((label, i) => h('span', { style: { top: 25 * i + '%' } }, L(label, label.replace(' h', ':00'))))), h('div.toile', canvas, veil, head, frame, dot)),
    h('div.mois', months().map((name, m) => {
      const value = totals[m], d = was ? value - was[m] : 0
      const inside = [h('b', narrow ? name[0].toUpperCase() : name), delta && was ? h('em', Math.abs(d) < 0.5 ? '·' : signed(d, 0)) : h('span', value < 0.5 ? '·' : n(value, 0))]
      const box = { style: { flex: (m === 11 ? 8760 : monthStart(m + 1)) - monthStart(m) } }
      return onMonth ? h('button', { type: 'button', ...box, 'aria-pressed': String(month === m), title: L('Voir ce mois sur la maison', 'See this month on the house'), onclick: () => onMonth(m) }, inside) : h('div', box, inside)
    }), h('small', kind.sumUnit)))
  return { node, sweep(day) { veil.hidden = head.hidden = day === undefined; if (day !== undefined) { veil.style.left = 100 * day / 365 + '%'; head.style.left = 100 * day / 365 + '%' } } }
}
