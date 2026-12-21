// "What matters most?" Each candidate changes one thing on a column and reruns its year in a second worker,
// so the ranking is measured rather than assumed. Only the indicators of these runs are kept.
import { distancesToMaxima } from '../../dist/index.js'
import { createWorker } from '../studio-worker-factory.js'
import { h, fill } from './dom.js'
import { L, n, signed } from './i18n.js'
import { state, on, addColumn, full } from './store.js'
import { declare, sameHouse, siteOfDeclaration } from './model.js'
import { candidates } from './questions.js'
import { columnName } from './settings.js'
import { openYears } from './weather.js'
import { indicators, fullName, computed } from './indicators.js'

const keys = ['bbio', 'dh', 'cep', 'cepNr', 'finalEnergy']
let worker, token = 0, redraw
const search = { status: 'idle', rows: [], total: 0, target: undefined, run: undefined, values: undefined }

function stop() {
  worker?.terminate()
  worker = undefined
  token++
}
function reset() {
  stop()
  Object.assign(search, { status: 'idle', rows: [], total: 0, run: undefined })
}
on('columns', () => { if (search.run && !state.columns.some(item => item.run === search.run)) reset() })
// Leaving the panel leaves the search: nothing runs behind the page.
on('focus', () => { if (state.focus.row !== '@levers' && search.status === 'running') reset() })

const values = report => Object.fromEntries(keys.filter(key => computed(report[key])).map(key => [key, report[key].value]))

async function start(run) {
  stop()
  const mine = token
  const queue = candidates(run.inputs).flatMap(item => {
    try { return [{ ...item, house: declare({ ...run.inputs, ...item.change }) }] } catch { return [] }
  }).filter(item => !run.shell || !item.change.system)
  Object.assign(search, { status: 'running', rows: [], total: queue.length, run, values: values(run.report) })
  const site = siteOfDeclaration(run.house)
  const years = await openYears(site.climateZone ?? site.zone, run.inputs.future)
  if (mine !== token) return
  const weather = run.shell ? { thBC: { ...years.thBC, bbioOnly: true } } : years
  worker = createWorker()
  const next = () => {
    const item = queue.shift()
    if (!item) { search.status = 'done'; stop(); return redraw?.() }
    worker.postMessage({ type: 'probe', token: mine, id: item.id, house: item.house, ...weather })
  }
  worker.onmessage = ({ data }) => {
    if (data.token !== mine) return
    const item = { ...running, house: undefined }
    if (data.type === 'probe') search.rows.push({ ...item, values: data.values })
    else search.total--
    running = queue[0]
    next()
    redraw?.()
  }
  let running = queue[0]
  worker.onerror = () => { search.status = 'done'; stop(); redraw?.() }
  next()
}

/** The indicator furthest above its ceiling, as a share of that ceiling. */
function worst(report, among) {
  const maxima = distancesToMaxima(report)
  let best, gap = 0
  for (const key of among) {
    const item = maxima[key]
    if (item?.above && -item.headroom / item.maximum > gap) { gap = -item.headroom / item.maximum; best = key }
  }
  return best ?? among[0]
}

/** The panel: the options ranked by what they gain on one figure, each one ready to become a column. */
export function leversPanel() {
  const box = h('div.levers')
  const draw = () => {
    const { asked } = state, { run } = asked
    const title = h('h2', L('Qu’est-ce qui compte le plus ?', 'What matters most?'))
    const from = h('p.ui', L('À partir de : ', 'Starting from: ') + columnName(asked.inputs, asked === state.base ? undefined : state.base.inputs) + '. ' +
      L('Chaque piste change une seule chose et recalcule l’année entière.', 'Each option changes one thing and reruns the whole year.'))
    if (!run) return fill(box, title, from, h('p.ui', { role: 'status' }, L('Le calcul de cette maison se termine…', 'This house is still being calculated…')))
    if (run.inputs.climate === 'csv') return fill(box, title, from, h('p', L('Cette recherche fonctionne avec la météo fournie.', 'This search works with the bundled weather.')))
    if (!candidates(run.inputs).length) return fill(box, title, from, h('p', L('Cette déclaration ne peut pas être modifiée ligne par ligne : la recherche ne s’applique pas.', 'This declaration cannot be changed line by line: the search does not apply.')))
    // Opening the question is asking it: the search starts as soon as the house itself is computed.
    if (search.run !== run) start(run)
    const meta = indicators(), maxima = distancesToMaxima(run.report)
    const available = ['bbio', 'dh', 'cep', 'cepNr'].filter(key => computed(run.report[key]))
    const target = available.includes(search.target) ? search.target : worst(run.report, available)
    const { digits, unit } = meta[target], base = search.values, limit = maxima[target]
    const rows = [...search.rows].sort((a, b) => (a.values[target] ?? Infinity) - (b.values[target] ?? Infinity))
    const running = search.status === 'running'
    const picker = available.length > 1 ? h('div.segment', { role: 'group', 'aria-label': L('Classer selon', 'Rank by') }, available.map(key =>
      h('button', { type: 'button', 'aria-pressed': String(key === target), title: meta[key].name, onclick: () => { search.target = key; draw() } }, meta[key].short))) : null
    const status = h('p.ui', { role: 'status' }, running
      ? L('Calcul ', 'Running ') + Math.min(search.total, search.rows.length + 1) + ' / ' + search.total + '…'
      : fullName(meta[target]) + L(' de départ : ', ' to start with: ') + n(base[target], digits) + ' ' + unit + (limit ? L(', plafond ', ', ceiling ') + n(limit.maximum, digits) : '') + '.')
    const biggest = Math.max(1e-9, ...rows.map(row => Math.abs((row.values[target] ?? base[target]) - base[target])))
    const item = row => {
      const delta = (row.values[target] ?? base[target]) - base[target], still = Math.abs(delta) < 0.5 * 10 ** -digits
      const way = still ? 'same' : delta < 0 ? 'down' : 'up'
      const others = available.filter(key => key !== target && row.values[key] !== undefined).map(key => ({ key, delta: row.values[key] - base[key] }))
        .filter(other => Math.abs(other.delta) >= 0.5 * 10 ** -meta[other.key].digits)
      const inputs = { ...run.inputs, ...row.change }
      const there = state.columns.some(other => other.kind === 'house' && sameHouse(other.inputs, inputs))
      return h('li',
        h('div.leverHead', h('strong', row.label), h('b', { 'data-way': way }, still ? L('inchangé', 'unchanged') : signed(delta, digits) + ' ' + unit)),
        h('small', row.detail),
        h('div.leverBar', { 'aria-hidden': 'true' }, h('i', { 'data-way': way, style: { width: (100 * Math.abs(delta) / biggest) + '%' } })),
        limit?.above && row.values[target] <= limit.maximum ? h('p.pass', L('Passe sous le plafond.', 'Falls under the ceiling.')) : null,
        others.length ? h('p.ui', L('Aussi : ', 'Also: '), others.map((other, i) => [i ? ' · ' : '', meta[other.key].short + ' ', h('span', { 'data-way': other.delta < 0 ? 'down' : 'up' }, signed(other.delta, meta[other.key].digits))])) : null,
        h('button.ghost', { type: 'button', disabled: there || full(), onclick: () => { addColumn(inputs, { row: target }) } },
          there ? L('Déjà dans la feuille', 'Already in the sheet') : L('Ajouter cette colonne', 'Add this column')))
    }
    fill(box, title, from, picker, status, h('ol.leverList', rows.map(item)),
      full() ? h('p.ui', L('La feuille est pleine : retirez une colonne pour en ajouter une.', 'The sheet is full: remove a column to add one.')) : null,
      running ? null : h('p.ui', L('Deux pistes combinées ne donnent pas la somme de leurs écarts : ajoutez-en une, puis relancez la recherche à partir de sa colonne.',
        'Two options combined do not give the sum of their differences: add one, then search again from its column.')))
  }
  redraw = () => { if (box.isConnected) draw() }
  draw()
  return box
}
