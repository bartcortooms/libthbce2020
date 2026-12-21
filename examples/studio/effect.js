// What the last change did, printed under the line that was changed.
import { h } from './dom.js'
import { L, n, rich } from './i18n.js'
import { state, undo, keep, same, maxVersions } from './store.js'
import { indicators, shownKeys, figure } from './indicators.js'
import { changesBetween, caveats } from './changes.js'
import { pair, move, jump, fold } from './parts.js'
import { difference } from './prose.js'
import { tally, periods } from './budget.js'

/** The losses of the heating season in two runs, one bar per path with a tick for the earlier value. */
export function lossBars(run, before, months = periods()[0][2]) {
  const ids = ['air', 'walls', 'roof', 'floor', 'windows', 'bridges']
  const was = before?.report.heatBudget ? tally(before.report.heatBudget, months) : undefined
  const rows = tally(run.report.heatBudget, months).filter(path => ids.includes(path.id)).map(path => ({ ...path, kWh: -path.value, was: was && -was.find(item => item.id === path.id).value })).sort((a, b) => b.kWh - a.kWh)
  const top = Math.max(1, ...rows.flatMap(item => [item.kWh, item.was ?? 0]))
  const at = value => Math.max(0, 100 * value / top) + '%'
  return h('ul.bars', rows.map(item => h('li', { 'data-group': item.id }, h('span', item.label),
    h('span.track', h('i', { style: { width: at(item.kWh) } }), item.was !== undefined ? h('b', { style: { left: at(item.was) } }) : null),
    h('span.amount', n(item.kWh, 0), h('small', ' kWh')),
    item.was !== undefined ? h('small.gap', move(item.kWh - item.was, 0)) : null)))
}

/** The three figures of a run beside those of another. */
export const trio = (before, after) => {
  const meta = indicators()
  return h('div.trio', shownKeys(after).map(key => {
    const both = pair(before, after, key), item = figure(after, key), { name, short, digits } = meta[key]
    return h('div', h('small', name + ' · ' + short), h('strong', item ? n(item.value, digits) : '–', ' ', both ? move(both.delta, digits) : null),
      h('small', both ? L('avant ', 'before ') + n(both.before.value, digits) : '', item?.maximum !== undefined ? [' · ', h('span', { 'data-tone': item.above ? 'over' : 'good' }, item.above ? L('au-dessus de ', 'above ') : L('sous ', 'under ')), n(item.maximum, digits)] : null))
  }))
}

export function effect() {
  const { last, run } = state
  if (!last) return null
  if (state.busy || !run || !same(run.inputs, state.inputs)) return state.error ? null
    : h('div.effect', { role: 'status' }, h('h4', L('Ce que ce changement fait', 'What this change does')), h('p.small.progress', L('L’année est en cours de calcul…', 'The year is being calculated…')), h('div.meter', h('i')))
  const { before } = last
  if (same(before.inputs, run.inputs)) return null
  const back = Object.assign({}, ...changesBetween(before.inputs, run.inputs).map(item => item.back))
  const kept = state.versions.some(item => same(item, run.inputs)), origin = same(run.inputs, state.start)
  return h('div.effect', { role: 'status' }, h('h4', L('Ce que ce changement a fait', 'What this change did')), trio(before, run),
    h('p', difference(before, run).map((text, index) => [index ? ' ' : '', rich(text)])),
    caveats(before, run).map(text => h('p.small', text)),
    before.report.heatBudget && run.report.heatBudget ? fold('effect-losses', L('Les pertes de la saison de chauffe, avant et après', 'The losses of the heating season, before and after'), '', () => [lossBars(run, before),
      h('p.small', L('Le trait noir marque la valeur avant le changement.', 'The black tick marks the value before the change.'))]) : null,
    h('div.acts', h('button.button', { type: 'button', 'data-focus': 'effect-undo', onclick: () => undo(back) }, L('Annuler ce changement', 'Undo this change')),
      origin ? null : kept ? jump('compare', L('Voir les versions côte à côte', 'See the versions side by side'))
        : state.versions.length < maxVersions ? h('button.button', { type: 'button', 'data-focus': 'effect-keep', onclick: () => keep() }, L('Garder cette version pour comparer', 'Keep this version to compare')) : null))
}
