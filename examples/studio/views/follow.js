// One change followed through three days: the same hours, from the weather outside to the figure it moves.
// Each lane is one step of the chain, drawn for the studied house and for the first house of the sheet.
import { h, s, fill, narrow, clamp } from '../dom.js'
import { L, n, signed, stamp, dayLabel } from '../i18n.js'
import { state, selectHour } from '../store.js'
import { linear, ticks, linePath, legend } from '../charts.js'
import { rootOf } from '../rows.js'
import { shutterSystems } from '../model.js'

const span = 72, mine = '#1d4f91', first = '#6b7684', shade = '#f47230'
let root, mode, lanes = [], readout, placed

// key: curve of the run; effect: the lane whose sum is the figure itself.
const chains = () => ({
  bbio: { figure: 'Bbio', source: 'Th-B', title: L('Hiver et besoins', 'Winter and needs'), sum: ['heating', 'cooling'], lanes: [
    ['outdoor', L('Il fait dehors', 'Outside it is'), '°C'], ['solar', L('Le soleil entre par les fenêtres', 'The sun comes in through the windows'), 'W'],
    ['transmission', L('La chaleur sort par les parois', 'Heat leaves through the envelope'), 'W'], ['ventilation', L('La chaleur sort avec l’air', 'Heat leaves with the air'), 'W'],
    ['mass', L('La masse de la maison garde la chaleur', 'The mass of the house holds heat'), '°C'],
    ['heating', L('Il faut chauffer', 'Heating is needed'), 'W', true], ['cooling', L('Il faut refroidir', 'Cooling is needed'), 'W', true]] },
  comfort: { figure: 'DH', source: 'Th-D', title: L('Été sans climatisation', 'Summer without air conditioning'), sum: ['excess'], lanes: [
    ['outdoor', L('Il fait dehors', 'Outside it is'), '°C'], ['solar', L('Le soleil entre par les fenêtres', 'The sun comes in through the windows'), 'W'],
    ['opening', L('Les occupants ouvrent les fenêtres', 'The occupants open the windows'), 'm²'], ['mass', L('La masse de la maison garde la chaleur', 'The mass of the house holds heat'), '°C'],
    ['operative', L('On ressent, face à la limite de confort', 'What is felt, against the comfort limit'), '°C'], ['excess', L('Les degrés de trop s’ajoutent aux DH', 'The excess degrees add to DH'), '°C·h', true]] },
  energy: { figure: 'Cep', source: 'Th-C', title: L('Énergie achetée', 'Energy bought'), sum: ['imports'], lanes: [
    ['operative', L('Il fait dedans', 'Inside it is'), '°C'], ['heating', L('Les pièces reçoivent du chauffage', 'The rooms receive heating'), 'Wh'], ['water', L('On puise de l’eau chaude', 'Hot water is drawn'), 'Wh'],
    ['charge', L('Le ballon se recharge', 'The tank recharges'), 'Wh'], ['compressor', L('La pompe à chaleur consomme', 'The heat pump consumes'), 'Wh'], ['production', L('Les panneaux solaires produisent', 'The solar panels produce'), 'Wh'],
    ['imports', L('La maison achète', 'The house buys'), 'Wh', true]] }
})
const modeOf = key => ({ bbio: 'bbio', dh: 'comfort' })[rootOf(key)] ?? 'energy'

const total = (curves, keys, from, to) => keys.reduce((sum, key) => { const series = curves[key]; for (let hour = from; hour < to; hour++) sum += series[hour]; return sum }, 0)
const startOf = hour => clamp((Math.floor(hour / 24) - 1) * 24, 0, 8760 - span)

/** The day to look at first: where the two houses differ most, or where the figure itself is largest. */
function telling(run, before, keys) {
  let best = 1, most = -1
  for (let day = 0; day < 365; day++) {
    const amount = total(run.curves[mode], keys, day * 24, day * 24 + 24)
    const size = before ? Math.abs(amount - total(before.curves[mode], keys, day * 24, day * 24 + 24)) : amount
    if (size > most) { most = size; best = day }
  }
  return best
}
function hourOf(run, day, keys) {
  let best = day * 24
  for (let hour = day * 24; hour < day * 24 + 24; hour++) if (keys.reduce((sum, key) => sum + run.curves[mode][key][hour], 0) > keys.reduce((sum, key) => sum + run.curves[mode][key][best], 0)) best = hour
  return best
}
function extreme(run, sign) {
  const { outdoor } = run.curves[mode === 'energy' ? 'bbio' : mode]
  let best = 0
  for (let hour = 1; hour < 8760; hour++) if (sign * outdoor[hour] > sign * outdoor[best]) best = hour
  return best
}

/** The same sun, the same windows and the same shutters: then only the hours at which the shutters close can differ. */
function sameSun() {
  const a = state.studied.inputs, b = state.base.inputs
  return a.example === b.example && a.example !== 'custom' && shutterSystems.includes(a.system) &&
    ['system', 'zone', 'future', 'climate', 'glass', 'protectedU', 'bay', 'width', 'turn'].every(key => a[key] === b[key])
}

function lane([key, label, unit, effect], run, before, from) {
  const take = (source, name = key) => source?.curves[mode]?.[name] && Array.from(source.curves[mode][name].subarray(from, from + span))
  const a = take(run), b = take(before), limit = key === 'operative' && mode === 'comfort' ? take(run, 'limit') : undefined
  const series = a ?? b
  if (!series) return null
  const all = [...(a ?? []), ...(b ?? []), ...(limit ?? [])]
  let low = Math.min(...all), high = Math.max(...all)
  if (unit !== '°C') low = Math.min(0, low)
  if (high - low < 1e-6) high = low + 1
  const width = narrow() ? 420 : 900, height = effect ? 104 : 76, left = 46, right = 8, top = 6, foot = height - 6
  const x = index => left + (width - left - right) * (index + 0.5) / span, y = linear(low, high, foot, top)
  const svg = s('svg.chart', { viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' })
  for (let day = 1; day < span / 24; day++) svg.append(s('line.grid', { x1: x(day * 24 - 0.5), x2: x(day * 24 - 0.5), y1: 0, y2: height }))
  for (const mark of ticks(low, high, 2)) svg.append(s('line.grid', { x1: left, x2: width - right, y1: y(mark), y2: y(mark) }), s('text.axis', { x: left - 6, y: y(mark) + 4, 'text-anchor': 'end' }, n(mark, high - low < 5 ? 1 : 0)))
  if (effect && a) svg.append(s('path', { d: linePath(a, x, y) + `L${x(span - 1)} ${y(0)}L${x(0)} ${y(0)}Z`, fill: shade, opacity: .22 }))
  if (limit) svg.append(s('path.line.dashed', { d: linePath(limit, x, y), stroke: '#17202b' }))
  if (b) svg.append(s('path.line', { d: linePath(b, x, y), stroke: first }))
  if (a) svg.append(s('path.line.thick', { d: linePath(a, x, y), stroke: mine }))
  const cursor = s('line.cursor', { y1: 0, y2: height })
  svg.append(cursor)
  // The first lane where the two curves part to the eye is where the change enters the calculation. A smaller
  // difference is an echo of the change (a shutter that closes an hour later), and is not called equal either.
  const gap = a && b ? Math.max(...a.map((value, index) => Math.abs(value - b[index]))) / Math.max(1e-6, high - low) : undefined
  const apart = gap > 0.04, equal = gap <= 0.005
  const value = h('span.laneValue')
  const place = () => {
    const at = state.hour - from
    const inside = at >= 0 && at < span
    cursor.setAttribute('visibility', inside ? 'visible' : 'hidden')
    if (!inside) return
    cursor.setAttribute('x1', x(at)); cursor.setAttribute('x2', x(at))
    const digits = unit === 'W' || unit === 'Wh' ? 0 : 1
    fill(value, a ? h('b', n(a[at], digits) + ' ' + unit) : h('b', '–'), b ? h('small', n(b[at], digits) + ' ' + unit) : null, limit ? h('small.limit', L('limite ', 'limit ') + n(limit[at], 1) + ' °C') : null)
  }
  const pick = event => {
    const box = svg.getBoundingClientRect()
    selectHour(from + clamp(Math.floor(((event.clientX - box.left) / box.width * width - left) / (width - left - right) * span), 0, span - 1))
  }
  svg.addEventListener('pointerdown', pick)
  svg.addEventListener('pointermove', event => { if (event.buttons || event.pointerType === 'mouse') pick(event) })
  return { key, label, place, apart, node: h('li.lane', { class: 'lane' + (effect ? ' effect' : '') }, h('div.laneHead', h('strong', label), equal ? h('small', L('pareil dans les deux maisons', 'the same in both houses')) : null, value), svg) }
}

function draw() {
  const run = state.run, before = state.reference
  const list = chains(), usable = Object.keys(list).filter(key => run.curves[key])
  if (!usable.includes(mode)) mode = usable[0]
  const chain = list[mode], other = before?.curves[mode] ? before : undefined
  const key = [run.number, other?.number, mode].join()
  if (placed !== key) {
    placed = key
    const day = telling(run, other, chain.sum)
    state.hour = hourOf(run, day, chain.sum)
  }
  const from = startOf(state.hour)
  lanes = chain.lanes.map(item => lane(item, run, other, from)).filter(Boolean)
  const scale = mode === 'comfort' ? 1 : 1000, unit = mode === 'comfort' ? '°C·h' : 'kWh'
  const sum = source => total(source.curves[mode], chain.sum, from, from + span) / scale
  const what = { bbio: L('de chauffage et de froid', 'of heating and cooling'), comfort: L('d’inconfort', 'of discomfort'), energy: L('achetés', 'bought') }[mode]
  const a = sum(run), b = other ? sum(other) : undefined
  const days = dayLabel(from / 24) + L(' au ', ' to ') + dayLabel(from / 24 + 2)
  const sentence = L('Du ', 'From ') + days + L(' : ', ': ') + n(a, 1) + ' ' + unit + ' ' + what +
    (b === undefined ? '.' : L(`, contre ${n(b, 1)} pour la première maison`, `, against ${n(b, 1)} for the first house`) + (Math.abs(a - b) < 0.05 ? '.' : ' (' + signed(a - b, 1) + ').'))
  const entry = other ? lanes.find(item => item.apart) : undefined
  const go = (label, hour) => h('button.chip', { type: 'button', onclick: () => { selectHour(hour); draw() } }, label)
  readout = h('strong', { 'aria-live': 'polite' })
  const step = (label, by, text) => h('button.round', { type: 'button', 'aria-label': label, title: label, onclick: () => { selectHour(state.hour + by); if (startOf(state.hour) !== from) draw() } }, text)
  fill(root,
    usable.length > 1 ? h('div.segment', { role: 'group', 'aria-label': L('Le calcul à suivre', 'The calculation to follow') }, usable.map(id =>
      h('button', { type: 'button', 'aria-pressed': String(id === mode), onclick: () => { mode = id; draw() } }, list[id].figure + ' · ' + list[id].title))) : null,
    h('p.lede', sentence, entry && b !== undefined && Math.abs(a - b) >= 0.05 ? L(' Les deux maisons se séparent d’abord à la ligne « ', ' The two houses first part at the line “') + entry.label + L(' ».', '”.') : null,
      entry?.key === 'solar' && b !== undefined && sameSun() ? L(' Les vitrages et le ciel sont pourtant les mêmes : ce sont les volets qui ne se ferment pas aux mêmes heures.', ' Yet the glazing and the sky are the same: it is the shutters that do not close at the same hours.') : null),
    h('section.plate',
      h('div.hourPicker', h('div.steps', step(L('Jour précédent', 'Previous day'), -24, '«'), step(L('Heure précédente', 'Previous hour'), -1, '‹'), readout, step(L('Heure suivante', 'Next hour'), 1, '›'), step(L('Jour suivant', 'Next day'), 24, '»')),
        h('div.chips', go(other ? L('le plus grand écart', 'largest difference') : L('le plus parlant', 'most telling'), hourOf(run, telling(run, other, chain.sum), chain.sum)), go(L('le plus froid', 'coldest'), extreme(run, -1)), go(L('le plus chaud', 'hottest'), extreme(run, 1)))),
      legend([[mine, L('la colonne étudiée', 'the studied column'), 'line'], ...(other ? [[first, L('la première maison', 'the first house'), 'line']] : []), ...(mode === 'comfort' ? [['#17202b', L('limite de confort', 'comfort limit'), 'dash']] : [])]),
      h('ol.lanes', lanes.map(item => item.node)),
      h('p.hint', L(`Calcul ${chain.source}, trois jours. Survolez ou touchez une courbe : toutes les lignes donnent leur valeur à la même heure.`, `${chain.source} calculation, three days. Hover or touch a curve: every line gives its value at the same hour.`))))
  hour()
}

// Another figure chosen in the sheet starts on its own chain.
let row
export function render(target) {
  root = target
  if (row !== state.focus.row || !mode) mode = modeOf(state.focus.row)
  row = state.focus.row
  draw()
}
export function hour() {
  if (!readout) return
  readout.textContent = stamp(state.hour, true)
  for (const item of lanes) item.place()
}
