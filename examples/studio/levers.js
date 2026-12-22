// "What would help most?" Each candidate changes one thing on the current house and reruns the year
// in a second worker, so the answer is measured rather than assumed.
import { distancesToMaxima } from '../../dist/index.js'
import { createWorker } from '../studio-worker-factory.js'
import { h, fill } from './dom.js'
import { L, n, signed } from './i18n.js'
import { state, on, emit } from './store.js'
import { declare, systems } from './model.js'
import { openYears } from './weather.js'
import { indicators, fullName, shownKeys } from './indicators.js'
import { closedBehind } from './glazing.js'

const keys = ['bbio', 'dh', 'cep', 'cepNr', 'finalEnergy']

/** Single changes worth trying from the current controls. Each stays inside the range of its control. */
export function candidates(inputs) {
  if (inputs.example === 'custom') return []
  const list = []
  const add = (id, label, detail, change) => list.push({ id, label, detail, change })
  const lower = (value, floor) => Math.max(floor, Math.round(value * 65) / 100)
  if (inputs.wall > 0.1) { const to = lower(inputs.wall, 0.08); add('wall', L('Mieux isoler les murs', 'Insulate the walls more'), 'U ' + n(inputs.wall, 2) + ' → ' + n(to, 2) + ' W/(m²·K)', { wall: to }) }
  if (inputs.roof > 0.08) { const to = lower(inputs.roof, 0.06); add('roof', L('Mieux isoler la toiture', 'Insulate the roof more'), 'U ' + n(inputs.roof, 2) + ' → ' + n(to, 2) + ' W/(m²·K)', { roof: to }) }
  if (inputs.glass > 0.95) add('glass', L('Passer au triple vitrage', 'Switch to triple glazing'), 'Uw ' + n(inputs.glass, 2) + ' → ' + n(0.9, 1) + ' W/(m²·K)', { glass: 0.9, protectedU: closedBehind(inputs, 0.9) })
  if (inputs.q4 > 0.3) add('q4', L('Soigner l’étanchéité à l’air', 'Make the envelope more airtight'), 'Q4Pa-surf ' + n(inputs.q4, 2) + ' → ' + n(0.3, 1) + ' m³/(h·m²)', { q4: 0.3 })
  if (inputs.inertia < 5) add('inertia', L('Construire plus lourd', 'Build heavier'), L('classe d’inertie ', 'inertia class ') + inputs.inertia + ' → ' + Math.min(5, inputs.inertia + 2), { inertia: Math.min(5, inputs.inertia + 2) })
  if (inputs.bay > 3) add('bay', L('Réduire la grande baie', 'Make the large window smaller'), L('baie sud ', 'south window ') + n(inputs.bay, 1) + ' → ' + n(inputs.bay / 2, 1) + ' m²', { bay: Math.max(1, Math.round(inputs.bay) / 2) })
  if (inputs.open < 80 || inputs.side < 80) add('open', L('Des fenêtres qui s’ouvrent en grand partout', 'Windows that open wide everywhere'), L('ratio d’ouverture ', 'opening ratio ') + n(inputs.open, 0) + ' / ' + n(inputs.side, 0) + ' → 80 %', { open: 80, side: 80 })
  if (inputs.example === 'rectangle' && inputs.system === 'electric') {
    const catalogue = systems()
    for (const [system, label] of [['shutters', L('Ajouter des volets roulants', 'Add roller shutters')], ['double-flow', L('Ventiler en double flux', 'Add heat-recovery ventilation')],
      ['air-water', L('Chauffer avec une pompe à chaleur air/eau', 'Heat with an air-to-water heat pump')], ['electric-pv', L('Poser du photovoltaïque', 'Add photovoltaics')]])
      add(system, label, catalogue[system][1], { system })
  }
  return list
}

let worker, token = 0, redraw
on('levers', () => redraw?.())
const search = { status: 'idle', rows: [], total: 0, target: undefined, base: undefined }

function stop() {
  worker?.terminate()
  worker = undefined
  token++
}
function reset() {
  stop()
  Object.assign(search, { status: 'idle', rows: [], total: 0, base: undefined })
}
// The answers describe one house: any change to it makes them stale.
on('inputs', () => { if (search.status !== 'idle') { reset(); emit('levers') } })

const values = report => Object.fromEntries(keys.filter(key => report[key]?.status === 'computed').map(key => [key, report[key].value]))

async function start() {
  const run = state.run
  if (!run || state.busy) return
  const list = candidates(run.inputs).filter(item => !run.shell || !item.change.system)
  stop()
  const mine = token
  Object.assign(search, { status: 'running', rows: [], total: list.length, base: { run, values: values(run.report) } })
  const queue = list.map(item => {
    try { return { ...item, house: declare({ ...run.inputs, ...item.change }) } } catch { return undefined }
  }).filter(Boolean)
  search.total = queue.length
  const years = await openYears(run.inputs.zone, run.inputs.future)
  if (mine !== token) return
  const weather = run.shell ? { thBC: { ...years.thBC, bbioOnly: true } } : years
  worker = createWorker()
  const next = () => {
    const item = queue.shift()
    if (!item) { search.status = 'done'; stop(); return emit('levers') }
    worker.postMessage({ type: 'probe', token: mine, id: item.id, house: item.house, ...weather })
    worker.onmessage = ({ data }) => {
      if (data.token !== mine) return
      if (data.type === 'probe') search.rows.push({ ...item, values: data.values })
      else search.total--
      emit('levers')
      next()
    }
  }
  worker.onerror = () => { search.status = 'done'; stop(); emit('levers') }
  emit('levers')
  next()
}

/** The indicator furthest above its ceiling, as a share of that ceiling. */
function worst(report, among) {
  const maxima = distancesToMaxima(report)
  let best, gap = 0
  for (const key of among.filter(key => key !== 'finalEnergy')) {
    const item = maxima[key]
    if (item?.above && -item.headroom / item.maximum > gap) { gap = -item.headroom / item.maximum; best = key }
  }
  return best ?? among[0]
}

export function leversContent(close, tryChange) {
  const box = h('div.levers')
  const draw = () => {
    const run = state.run
    if (!run) return box.replaceChildren(h('p', L('Le premier calcul est en cours.', 'The first run is in progress.')))
    if (run.inputs.example === 'custom' || run.inputs.climate === 'csv')
      return box.replaceChildren(h('p.lede', L('Cette recherche fonctionne avec les maisons d’exemple et la météo fournie.', 'This search works with the example houses and the bundled weather.')))
    if (search.base && search.base.run !== run) reset()
    const meta = indicators()
    const label = Object.fromEntries(keys.map(key => [key, fullName(meta[key])]))
    const unit = Object.fromEntries(keys.map(key => [key, meta[key].unit]))
    const digits = Object.fromEntries(keys.map(key => [key, meta[key].digits]))
    const shown = shownKeys(run)
    const maxima = distancesToMaxima(run.report)
    const available = shown.filter(key => run.report[key]?.status === 'computed')
    const target = available.includes(search.target) ? search.target : worst(run.report, shown)
    const intro = h('p.lede', L('Chaque piste change une seule chose sur la maison actuelle et recalcule l’année entière.',
      'Each option changes one thing on the current house and reruns the whole year.'))
    // Opening the question is asking it: the search starts as soon as the house itself is computed.
    if (search.status === 'idle') start()
    if (search.status === 'idle') return box.replaceChildren(intro, h('p.hint', { role: 'status' }, L('Le calcul de la maison se termine…', 'The house is still being calculated…')))
    const base = search.base.values
    const limit = maxima[target]
    const rows = [...search.rows].sort((a, b) => (a.values[target] ?? Infinity) - (b.values[target] ?? Infinity))
    const picker = h('div.field', h('label', { for: 'leverTarget' }, L('Classer selon', 'Rank by')),
      h('select', { id: 'leverTarget', onchange: event => { search.target = event.target.value; draw() } },
        available.map(key => h('option', { value: key, selected: key === target }, label[key]))))
    const status = search.status === 'running'
      ? h('p.hint', { role: 'status' }, L('Calcul ', 'Running ') + Math.min(search.total, search.rows.length + 1) + ' / ' + search.total + L('… Une dizaine d’années à calculer, moins d’une minute.', '… About ten years to run, under a minute.'))
      : h('p.hint', limit ? L(`Aujourd’hui : ${n(base[target], digits[target])} ${unit[target]}, pour un plafond de ${n(limit.maximum, digits[target])}.`, `Today: ${n(base[target], digits[target])} ${unit[target]}, against a ceiling of ${n(limit.maximum, digits[target])}.`)
        : L(`Aujourd’hui : ${n(base[target], digits[target])} ${unit[target]}.`, `Today: ${n(base[target], digits[target])} ${unit[target]}.`))
    const biggest = Math.max(1e-9, ...rows.map(row => Math.abs((row.values[target] ?? base[target]) - base[target])))
    const card = row => {
      const delta = (row.values[target] ?? base[target]) - base[target]
      const passes = limit && row.values[target] <= limit.maximum && limit.above
      const others = shown.filter(key => key !== target && row.values[key] !== undefined && base[key] !== undefined)
        .map(key => ({ key, delta: row.values[key] - base[key] })).filter(item => Math.abs(item.delta) >= 0.5 * 10 ** -digits[item.key])
      const worse = others.filter(item => item.delta > 0)
      return h('li', h('div.leverHead', h('strong', row.label), h('small', row.detail)),
        h('div.leverBar', h('i', { 'data-way': delta < 0 ? 'down' : 'up', style: { width: (100 * Math.abs(delta) / biggest) + '%' } })),
        h('p.leverDelta', h('b', { 'data-way': delta < 0 ? 'down' : delta > 0 ? 'up' : 'same' }, label[target] + ' ' + signed(delta, digits[target]) + ' ' + unit[target]),
          passes ? h('span.pass', L(' · passe sous le plafond', ' · falls under the ceiling')) : null),
        worse.length ? h('p.leverCost', L('Mais ', 'But ') + worse.map(item => label[item.key] + ' ' + signed(item.delta, digits[item.key]) + ' ' + unit[item.key]).join(', ')) : null,
        h('details.lv2', h('summary', L('Tous les indicateurs', 'All indicators')),
          h('p', others.map(item => label[item.key] + ' ' + signed(item.delta, digits[item.key])).join(' · ') || L('Aucun autre écart.', 'No other change.'))),
        h('button.ghost', { type: 'button', onclick: () => { close(); tryChange(row, target) } }, L('Essayer sur la maison', 'Try it on the house')))
    }
    // Three answers first: the question was what helps most, not everything that could be tried.
    const settled = search.status === 'done'
    const list = h('ol.leverList', rows.slice(0, settled ? 3 : rows.length).map(card))
    const rest = settled && rows.length > 3 ? h('details.more', h('summary', L(`Voir les ${rows.length - 3} autres pistes`, `See the ${rows.length - 3} other options`)),
      h('ol.leverList', { start: 4 }, rows.slice(3).map(card))) : null
    // While the search runs there is no remainder and no closing note: fill() leaves the gaps out.
    fill(box, intro, picker, status, list, rest,
      search.status === 'done' ? h('p.note', L('Ces pistes sont testées une par une. Deux pistes combinées ne donnent pas la somme de leurs écarts : essayez-en une, puis relancez la recherche.',
        'Options are tested one at a time. Two combined do not give the sum of their differences: try one, then search again.')) : null)
  }
  redraw = () => { if (box.isConnected) draw() }
  draw()
  return box
}
