// The heat balance drawn on the house itself: what comes in on one side, what leaves on the other, every band
// on one scale. The needs Bbio counts are saturated, everything the house does by itself is pale.
import { h, s, tooltip } from '../../../examples/studio/dom.js'
import { L, n, signed } from '../../../examples/studio/i18n.js'
import { tally, over } from '../../../examples/studio/budget.js'
import { drawHouse, measure } from '../../../examples/studio/house3d.js'
import { heat, css } from '../../../examples/studio/color.js'
import { animate, ease, spread, teintes, text } from './outils.js'

const order = { left: ['sun', 'opaque', 'internal', 'storage', 'air', 'walls', 'roof', 'floor', 'windows', 'bridges', 'heating'], right: ['roof', 'air', 'windows', 'walls', 'bridges', 'floor', 'opaque', 'storage', 'cooling'] }
const pale = { sun: '#f8d27a', opaque: '#fbe3ad', internal: '#e3cfdf', storage: '#d5dae1', heating: teintes.chauffage, cooling: teintes.froid }
const names = (short, open) => ({
  sun: L('Soleil par les fenêtres', 'Sun through the windows'), opaque: L('Soleil sur murs et toit', 'Sun on walls and roof'), internal: L('Occupants et appareils', 'People and appliances'),
  heating: L('Chauffage nécessaire', 'Heating needed'), cooling: L('Froid nécessaire', 'Cooling needed'), storage: L('Masse de la maison', 'Mass of the house'),
  air: open ? L('Air et fenêtres ouvertes', 'Air and open windows') : L('Air renouvelé', 'Air renewal'), walls: L('Murs', 'Walls'), roof: L('Toit', 'Roof'), floor: L('Sol', 'Floor'),
  windows: L('Fenêtres', 'Windows'), bridges: L('Jonctions (ponts thermiques)', 'Junctions (thermal bridges)'),
  ...short ? { sun: L('Soleil', 'Sun'), opaque: L('Sur murs', 'On walls'), internal: L('Occupants', 'People'), heating: L('Chauffage', 'Heating'), cooling: L('Froid', 'Cooling'), air: L('Air', 'Air'), storage: L('Masse', 'Mass'), bridges: L('Jonctions', 'Joints') } : {}
})
const setting = { walls: 'wall', roof: 'roof', windows: 'glass', air: 'q4', sun: 'bay', cooling: 'open', storage: 'inertia', heating: 'system' }

/** Signed kWh by path for a set of months. The radiation lost through the bays is counted with the windows. */
export function balance(house, months) {
  const out = {}
  for (const path of tally(house.budget, months)) out[path.id === 'bays' ? 'windows' : path.id] = (out[path.id === 'bays' ? 'windows' : path.id] ?? 0) + path.value
  return out
}
function density(house, months) {
  const areas = measure(house.massing), rows = kind => house.lines.filter(line => line.component === kind)
  const total = list => list.reduce((acc, line) => acc + over(line, months), 0)
  const glass = house.massing.windows.reduce((acc, bay) => acc + bay.areaM2, 0)
  const out = { roof: total(rows('roof')) / areas.roof, floor: total(rows('floor')) / areas.floor, window: total([...rows('window'), ...rows('vr-box')]) / glass }
  house.massing.faces.forEach((face, i) => { out['wall:' + i] = total(rows('wall').filter(line => line.componentId?.endsWith('wall-' + face))) / areas.walls[i] })
  return out
}
const partOf = id => id.startsWith('wall') ? 'walls' : id.startsWith('window') ? 'windows' : id.startsWith('roof') ? 'roof' : 'floor'

let azimuth = -34
export function flux({ narrow, onPick }) {
  const W = narrow ? 358 : 1100, H = narrow ? 412 : 356
  const across = narrow ? W : H, along = narrow ? H : W
  const svg = s('svg.flux', { viewBox: `0 0 ${W} ${H}`, role: 'img' })
  const pt = (a, c) => narrow ? c.toFixed(1) + ' ' + a.toFixed(1) : a.toFixed(1) + ' ' + c.toFixed(1)
  const from = narrow ? 52 : 218, mid = narrow ? 206 : 548, to = narrow ? 352 : 866, tip = narrow ? 9 : 12
  const bands = s('g'), labels = s('g'), top = s('g')
  svg.append(bands, top, labels)
  let house, months = [], before, current = {}, target = {}, stop, scale, hovered, dens, densMax, drawing, growing = false

  function mount() {
    drawing = drawHouse(house.massing, { azimuth, label: L('La maison. Faites glisser pour la tourner, choisissez une paroi pour la changer.', 'The house. Drag to turn it, choose a part to change it.'),
      paint(id) {
        const value = dens?.[id.startsWith('window') ? 'window' : id.startsWith('roof') ? 'roof' : id] ?? 0
        return { label: names(false)[partOf(id)], colour: css(heat(densMax ? 0.06 + 0.8 * Math.max(0, value) / densMax : 0)), selected: false }
      },
      onHover(id, event) {
        if (!id) { light(); return tooltip(event) }
        const part = partOf(id), value = dens[id.startsWith('window') ? 'window' : id.startsWith('roof') ? 'roof' : id]
        light(part)
        tooltip(event, h('div', h('b', names(false)[part]), h('div', n(value, 0) + ' ' + L('kWh perdus par m²', 'kWh lost per m²')), part === 'windows' ? h('div.muted', L('moyenne des quatre fenêtres', 'mean of the four windows')) : null, setting[part] ? h('div.muted', L('Cliquez pour changer', 'Click to change')) : null))
      },
      onSelect: id => { const part = partOf(id); if (setting[part]) onPick(setting[part]) }, onTurn: next => { azimuth = next } })
    const size = narrow ? [252, 166, 53, 118] : [416, 274, 340, 52]
    for (const [key, value] of [['width', size[0]], ['height', size[1]], ['x', size[2]], ['y', size[3]]]) drawing.svg.setAttribute(key, value)
    top.replaceChildren(drawing.svg)
  }
  function light(part) {
    if (part === hovered) return
    hovered = part
    svg.classList.toggle('lit', Boolean(part))
    svg.querySelectorAll('[data-part]').forEach(node => node.classList.toggle('on', node.dataset.part === part))
  }

  function paint(values) {
    const short = narrow, open = months.length !== 7
    const words = names(short, open), sides = { left: [], right: [] }
    for (const side of ['left', 'right']) for (const id of order[side]) {
      const value = side === 'left' ? Math.max(0, values[id] ?? 0) : Math.max(0, -(values[id] ?? 0))
      if (value > scale.total * 0.004) sides[side].push({ id, value, size: value * scale.k, room: narrow ? 0 : Math.max(34, value * scale.k + 6) })
    }
    bands.replaceChildren()
    labels.replaceChildren()
    for (const side of ['left', 'right']) {
      const list = sides[side], left = side === 'left', whole = list.reduce((acc, item) => acc + item.size, 0)
      if (narrow) for (const item of list) item.room = Math.max((W - 4) / Math.max(list.length, 5), item.size + 4)
      let inner = (narrow ? W / 2 : H / 2 + 8) - whole / 2, outer = 0
      const used = list.reduce((acc, item) => acc + item.room, 0)
      outer = (across - used) / 2
      for (const item of list) { item.at = Math.max(item.room / 2, outer + item.room / 2); outer += item.room; item.inner = inner; inner += item.size }
      spread(list, 2, across - 2)
      for (const item of list) {
        const strong = item.id === 'heating' || item.id === 'cooling'
        const colour = pale[item.id] ?? '#bcd3ea'
        const c0 = item.at - item.size / 2, c1 = item.inner, w = item.size
        const [a, b] = left ? [from, mid] : [mid, to], [y0, y1] = left ? [c0, c1] : [c1, c0], m = left ? a + (b - a) * 0.5 : a + (b - a) * 0.62
        const end = left ? '' : `L${pt(b + Math.min(tip, 4 + w / 2), y1 + w / 2)}`
        const node = s('g.bande' + (strong ? '.forte' : ''), { 'data-part': item.id },
          s('path', { fill: colour, d: `M${pt(a, y0)}C${pt(m, y0)} ${pt(m, y1)} ${pt(b, y1)}${end}L${pt(b, y1 + w)}C${pt(m, y1 + w)} ${pt(m, y0 + w)} ${pt(a, y0 + w)}Z` }))
        node.addEventListener('pointerenter', () => light(item.id))
        node.addEventListener('pointermove', event => tooltip(event, h('div', h('b', names(false, open)[item.id]), h('div', n(item.value, 0) + ' kWh · ' + n(100 * item.value / scale.sum, 0) + ' %'))))
        node.addEventListener('pointerleave', event => { light(); tooltip(event) })
        if (setting[item.id]) node.addEventListener('click', () => onPick(setting[item.id]))
        bands.append(node)
        const was = before ? Math.abs(before[item.id] ?? 0) : undefined, delta = was === undefined ? 0 : item.value - was
        const label = s('g.nom' + (strong ? '.forte' : ''), { 'data-part': item.id })
        const word = !left && ['heating', 'cooling'].includes(item.id) || left ? words[item.id] : words[item.id]
        const entering = left && ['air', 'walls', 'roof', 'floor', 'windows', 'bridges'].includes(item.id)
        const value = n(item.value, 0) + (narrow ? '' : ' kWh')
        if (narrow) {
          const x = Math.min(W - 26, Math.max(26, item.at)), y = left ? 14 : H - 32
          label.append(text(x, y, word, 'mot', 'middle'), text(x, y + 14, value, 'val', 'middle'))
          if (Math.abs(delta) >= 1 && !growing) label.append(text(x, y + 28, signed(delta, 0), 'ecart', 'middle'))
        } else {
          const x = left ? from - 12 : to + 22, anchor = left ? 'end' : 'start'
          label.append(text(x, item.at - 2, word + (entering ? L(' (entre)', ' (coming in)') : ''), 'mot', anchor))
          label.append(s('text.val', { x, y: item.at + 14, 'text-anchor': anchor }, value, Math.abs(delta) >= 1 ? s('tspan.ecart', { dx: 7 }, signed(delta, 0)) : ''))
        }
        labels.append(label)
      }
    }
    svg.setAttribute('aria-label', L('Bilan de chaleur : ', 'Heat balance: ') + [...sides.left, ...sides.right].map(item => names(false, open)[item.id] + ' ' + n(item.value, 0) + ' kWh').join(', '))
  }
  const blend = (a, b, t) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(id => [id, (a[id] ?? 0) + ((b[id] ?? 0) - (a[id] ?? 0)) * t]))

  return { svg, light,
    /** Shows a house over some months. `reference` is the starting house, `scaleWith` keeps two houses on one scale. */
    show(next, nextMonths, reference, scaleWith = []) {
      const samePlan = house && JSON.stringify(house.massing) === JSON.stringify(next.massing), sameMonths = String(months) === String(nextMonths)
      house = next; months = nextMonths; growing = false
      const all = [next, ...scaleWith].map(item => balance(item, months))
      const total = Math.max(...all.map(values => Object.values(values).reduce((acc, value) => acc + Math.max(0, value), 0)))
      scale = { total, sum: Object.values(all[0]).reduce((acc, value) => acc + Math.max(0, value), 0), k: (narrow ? 150 : 176) / total }
      const both = [next, ...scaleWith].map(item => density(item, months))
      dens = both[0]; densMax = Math.max(1e-6, ...both.flatMap(Object.values))
      before = reference ? balance(reference, months) : undefined
      target = all[0]
      if (!samePlan) mount(); else drawing.repaint()
      stop?.()
      if (!Object.keys(current).length || !sameMonths) { current = target; paint(current); return }
      const start = current
      stop = animate(700, t => { current = blend(start, target, ease(t)); paint(current) })
    },
    /** The year adding up: finished months plus the elapsed share of the running one. */
    grow(house, month, share) {
      stop?.()
      growing = true
      const done = balance(house, Array.from({ length: month }, (_, i) => i)), running = balance(house, [month])
      current = Object.fromEntries(Object.keys(target).map(id => [id, (done[id] ?? 0) + (running[id] ?? 0) * share]))
      paint(current)
    },
    turn: degrees => drawing.rotateBy(degrees), ramp: () => [densMax, dens] }
}
