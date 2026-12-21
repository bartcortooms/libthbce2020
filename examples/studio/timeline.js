// The year under the stage. One playhead selects the hour that every view explains.
import { h, el, tooltip } from './dom.js'
import { L, months, monthStart, stamp, n } from './i18n.js'
import { state, selectHour, play, peak } from './store.js'
import { paintCarpet, hourAt } from './carpet.js'
import { temperature, heat, cold } from './color.js'

let canvas, head, readout, variable = 'outdoor'

function paint() {
  const curves = state.run?.curves.bbio
  if (!curves || !canvas) return
  if (variable === 'outdoor') paintCarpet(canvas, curves.outdoor, value => temperature(value))
  else {
    let top = 1
    for (let i = 0; i < 8760; i++) top = Math.max(top, curves.heating[i], curves.cooling[i])
    paintCarpet(canvas, curves.heating, (value, hour) => curves.cooling[hour] > 0 ? cold(0.25 + 0.75 * curves.cooling[hour] / top) : heat(value > 0 ? 0.2 + 0.8 * value / top : 0))
  }
}

export function renderTimeline() {
  const root = el('timeline')
  if (!state.run) return root.replaceChildren()
  canvas = h('canvas', { role: 'slider', tabindex: 0, 'aria-label': L('Heure de l’année', 'Hour of the year'), 'aria-valuemin': 0, 'aria-valuemax': 8759 })
  head = h('i.playhead')
  const strip = h('div.strip', canvas, head,
    h('div.monthTicks', months().map((name, month) => h('span', { style: { left: (100 * monthStart(month) / 8760) + '%' } }, name))))
  const pick = event => selectHour(hourAt(canvas, event))
  let dragging = false
  canvas.addEventListener('pointerdown', event => { dragging = true; canvas.setPointerCapture(event.pointerId); pick(event) })
  canvas.addEventListener('pointermove', event => {
    if (dragging) pick(event)
    const hour = hourAt(canvas, event)
    const curves = state.run.curves.bbio
    tooltip(event, h('div', h('b', stamp(hour)), h('br'),
      L('Extérieur ', 'Outdoor ') + n(curves.outdoor[hour], 1) + ' °C',
      curves.heating[hour] > 0 ? h('div', L('Chauffage ', 'Heating ') + n(curves.heating[hour], 0) + ' W') : null,
      curves.cooling[hour] > 0 ? h('div', L('Refroidissement ', 'Cooling ') + n(curves.cooling[hour], 0) + ' W') : null))
  })
  canvas.addEventListener('pointerup', () => { dragging = false })
  canvas.addEventListener('pointerleave', event => tooltip(event))
  canvas.addEventListener('keydown', event => {
    const step = { ArrowLeft: -24, ArrowRight: 24, ArrowUp: -1, ArrowDown: 1, PageUp: -720, PageDown: 720 }[event.key]
    if (step === undefined) return
    event.preventDefault()
    selectHour(state.hour + step)
  })
  readout = h('strong')
  const jump = (label, mode, key, title, expert = false) => {
    const hour = peak(mode, key)
    return hour === undefined ? null : h('button.chip' + (expert ? '.lv2' : ''), { type: 'button', title, onclick: () => selectHour(hour) }, label)
  }
  const playButton = h('button.round', { type: 'button', id: 'playButton', onclick: () => play(!state.playing) })
  root.replaceChildren(
    h('div.now', readout,
      h('div.steps',
        h('button.round', { type: 'button', 'aria-label': L('Jour précédent', 'Previous day'), onclick: () => selectHour(state.hour - 24) }, '«'),
        h('button.round', { type: 'button', 'aria-label': L('Heure précédente', 'Previous hour'), onclick: () => selectHour(state.hour - 1) }, '‹'),
        playButton,
        h('button.round', { type: 'button', 'aria-label': L('Heure suivante', 'Next hour'), onclick: () => selectHour(state.hour + 1) }, '›'),
        h('button.round', { type: 'button', 'aria-label': L('Jour suivant', 'Next day'), onclick: () => selectHour(state.hour + 24) }, '»'))),
    strip,
    h('div.jumps',
      h('div.segment.small', [['outdoor', L('Extérieur', 'Outdoor')], ['needs', L('Besoins', 'Needs')]].map(([key, label]) =>
        h('button', { type: 'button', 'aria-pressed': String(variable === key), onclick: () => { variable = key; renderTimeline() } }, label))),
      h('div.chips', h('small', state.level === 1 ? L('Aller à l’heure du plus fort', 'Jump to the hour of most') : L('Aller au pic de', 'Jump to peak')),
        jump(L('chauffage', 'heating'), 'bbio', 'heating', L('Plus fort besoin de chauffage Th-B', 'Largest Th-B heating need')),
        jump(L('froid', 'cooling'), 'bbio', 'cooling', L('Plus fort besoin de refroidissement Th-B', 'Largest Th-B cooling need')),
        jump(L('inconfort', 'discomfort'), 'comfort', 'excess', L('Heure la plus inconfortable Th-D', 'Most uncomfortable Th-D hour')),
        jump(L('réseau', 'grid'), 'energy', 'electricity', L('Plus fort appel au réseau électrique Th-C', 'Largest Th-C grid electricity draw'), true),
        jump(L('puisage', 'hot water'), 'energy', 'water', L('Plus fort puisage d’eau chaude', 'Largest hot water draw'), true),
        jump(L('charge ballon', 'tank charge'), 'energy', 'charge', L('Plus forte charge du ballon', 'Largest tank charge'), true),
        jump(L('PAC', 'heat pump'), 'energy', 'compressor', L('Plus forte consommation de la pompe à chaleur', 'Largest heat pump consumption'), true))))
  paint()
  updateTimeline()
}

export function updateTimeline() {
  if (!head) return
  const day = Math.floor(state.hour / 24), hour = state.hour % 24
  head.style.left = (100 * (day + 0.5) / 365) + '%'
  head.style.setProperty('--at', (100 * (hour + 0.5) / 24) + '%')
  readout.textContent = stamp(state.hour, true)
  canvas.setAttribute('aria-valuenow', state.hour)
  canvas.setAttribute('aria-valuetext', stamp(state.hour, true))
  const button = el('playButton')
  if (button) {
    button.textContent = state.playing ? '❚❚' : '▶'
    button.setAttribute('aria-label', state.playing ? L('Arrêter le défilement', 'Stop playback') : L('Faire défiler les heures', 'Play through the hours'))
  }
}
