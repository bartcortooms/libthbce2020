// The selected hour, where a view explains one: step by hour or day, play, or jump to a peak.
import { h } from './dom.js'
import { L, stamp } from './i18n.js'
import { state, on, selectHour, play, peak } from './store.js'

const live = new Set()

function show(item) {
  item.readout.textContent = stamp(state.hour, true)
  // A jump button stays marked while its hour is the one shown.
  for (const [button, hour] of item.jumps) button.setAttribute('aria-pressed', String(state.hour === hour))
  item.playButton.textContent = state.playing ? '❚❚' : '▶'
  item.playButton.setAttribute('aria-label', state.playing ? L('Arrêter le défilement', 'Stop playback') : L('Faire défiler les heures', 'Play through the hours'))
}
function refresh() {
  for (const item of live) {
    if (item.root.isConnected) show(item)
    else live.delete(item)
  }
}
on('hour', refresh)
on('playing', refresh)
// Playback belongs to the view that started it.
on('detail', () => { if (state.playing) play(false) })

const peaks = () => ({
  needs: [[L('chauffage', 'heating'), 'bbio', 'heating'], [L('froid', 'cooling'), 'bbio', 'cooling'], [L('inconfort', 'discomfort'), 'comfort', 'excess']],
  energy: [[L('achat au réseau', 'grid purchase'), 'energy', 'electricity'], [L('puisage', 'hot water draw'), 'energy', 'water'],
    [L('charge du ballon', 'tank charge'), 'energy', 'charge'], [L('pompe à chaleur', 'heat pump'), 'energy', 'compressor']]
})

/** A persistent bar: the caller keeps it mounted while it redraws what the hour explains. */
export function hourPicker(kind = 'needs') {
  const readout = h('strong', { 'aria-live': 'polite' })
  const step = (label, by, text) => h('button.round', { type: 'button', 'aria-label': label, title: label, onclick: () => selectHour(state.hour + by) }, text)
  const playButton = h('button.round.play', { type: 'button', onclick: () => play(!state.playing) })
  const jumps = peaks()[kind].map(([label, mode, key]) => {
    const hour = peak(mode, key)
    return hour === undefined ? null : [h('button.chip', { type: 'button', onclick: () => selectHour(hour) }, label), hour]
  }).filter(Boolean)
  const root = h('div.hourPicker',
    h('div.steps', step(L('Jour précédent', 'Previous day'), -24, '«'), step(L('Heure précédente', 'Previous hour'), -1, '‹'),
      readout, step(L('Heure suivante', 'Next hour'), 1, '›'), step(L('Jour suivant', 'Next day'), 24, '»'), playButton),
    jumps.length ? h('div.chips', h('small', L('Aller à l’heure du plus fort', 'Jump to the hour of the largest')), jumps.map(([button]) => button)) : null)
  const item = { root, readout, playButton, jumps }
  live.add(item)
  show(item)
  return root
}
