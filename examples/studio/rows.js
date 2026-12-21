// The lines of figures in the sheet, from the three indicators down to their operands. A line reads one number
// from a run, and says how that number was obtained so that any cell can be explained.
import { L, n } from './i18n.js'
import { computed, indicators } from './indicators.js'
import { tally, paths } from './budget.js'

const year = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const budgets = new WeakMap()
/** The annual heat budget by path, computed once per run. */
export function yearly(run) {
  const { heatBudget } = run.report
  if (!heatBudget) return undefined
  if (!budgets.has(run)) budgets.set(run, new Map(tally(heatBudget, year).map(path => [path.id, path])))
  return budgets.get(run)
}
const lostIds = ['air', 'windows', 'walls', 'floor', 'roof', 'bridges', 'bays'], gainedIds = ['sun', 'internal', 'opaque']
const total = (run, ids, sign) => {
  const budget = yearly(run)
  return budget && ids.reduce((sum, id) => sum + sign * budget.get(id).value, 0)
}

export const posts = ['heating', 'ecs', 'cooling', 'lighting', 'ventilationAuxiliary', 'distributionAuxiliary', 'occupantMobility']
export const postNames = () => ({ heating: L('Chauffage', 'Heating'), cooling: L('Refroidissement', 'Cooling'), ecs: L('Eau chaude sanitaire', 'Domestic hot water'),
  lighting: L('Éclairage', 'Lighting'), ventilationAuxiliary: L('Ventilation', 'Ventilation'),
  distributionAuxiliary: L('Pompes de distribution', 'Distribution pumps'), occupantMobility: L('Déplacements des occupants', 'Occupant mobility') })
export const carriers = () => ({ electricity: L('Électricité du réseau', 'Grid electricity'), naturalGas: L('Gaz naturel', 'Natural gas'), wood: L('Bois', 'Wood') })

export const gasLedger = period => [period.gas, period.standaloneGas, period.sharedGas].find(value => value !== undefined)
/** The imported energy of each carrier over a period, in Wh. */
export const imports = period => ({ electricity: period.electricity, naturalGas: gasLedger(period), wood: period.wood })

const primary = (run, key, post) => computed(run.report[key]) ? Object.values(run.report[key].detail.byCarrier).reduce((sum, item) => sum + (item.byPost[post] ?? 0), 0) : undefined
const bought = (run, post) => computed(run.report.finalEnergy)
  ? Object.values(imports(run.report.finalEnergy.detail.annual)).reduce((sum, item) => sum + (item?.imported[post] ?? 0), 0) / 1000 : undefined
const need = (run, key) => computed(run.report.bbio) ? run.report.bbio.detail.components[key + 'Needs'] : undefined

/** The highest felt temperature among the hours that count for DH. */
export function hottest(run) {
  const curves = run.curves.comfort
  if (!curves) return undefined
  let best = -1
  for (let hour = 0; hour < 8760; hour++) if (curves.occupied[hour] && (best < 0 || curves.operative[hour] > curves.operative[best])) best = hour
  return best < 0 ? undefined : best
}

/**
 * `value(run)` is the number, `file(results)` the one written in a study file. `lower` says whether less is better,
 * for the lines where that is true whatever the season; the others print their difference in plain ink.
 */
export function figures() {
  const meta = indicators(), names = postNames(), sources = carriers(), budget = Object.fromEntries(paths().map(path => [path.id, path.label]))
  const perArea = L('kWh/m²·an', 'kWh/m²·yr'), perYear = L('kWh/an', 'kWh/yr'), primaryUnit = meta.cep.unit
  const list = []
  const add = (id, parent, item) => list.push({ id, parent, level: parent ? list.find(row => row.id === parent).level + 1 : 0, digits: 1, ...item })
  const indicator = (key, parent, more) => add(key, parent, { figure: true, lower: true, label: meta[key].name, ...meta[key], value: run => computed(run.report[key]) ? run.report[key].value : undefined, ...more })

  indicator('bbio', undefined, { file: results => results.bbio })
  for (const [key, label, factor] of [['heating', L('Chauffage, compté double', 'Heating, counted twice'), 2], ['cooling', L('Froid, compté double', 'Cooling, counted twice'), 2], ['lighting', L('Éclairage, compté cinq fois', 'Lighting, counted five times'), 5]]) {
    add('bbio.' + key, 'bbio', { label, unit: 'points', factor, key, lower: true, file: results => results[key + 'KWhM2'] === undefined ? undefined : factor * results[key + 'KWhM2'],
      value: run => computed(run.report.bbio) ? run.report.bbio.detail.weightedComponents[key] : undefined })
    add('bbio.' + key + '.area', 'bbio.' + key, { label: L('Besoin par m²', 'Need per m²'), unit: perArea, key, digits: 1, lower: true, file: results => results[key + 'KWhM2'], value: run => need(run, key) })
    add('bbio.' + key + '.year', 'bbio.' + key, { label: L('Besoin de l’année', 'Need over the year'), unit: perYear, key, digits: 0, lower: true, value: run => computed(run.report.bbio) ? run.report.bbio.detail.annualEnergy[key] / 1000 : undefined })
  }
  add('lost', 'bbio', { label: L('Chaleur perdue dans l’année', 'Heat lost over the year'), unit: perYear, digits: 0, value: run => total(run, lostIds, -1) })
  for (const id of lostIds) add('lost.' + id, 'lost', { label: budget[id], unit: perYear, digits: 0, path: id, value: run => total(run, [id], -1) })
  add('gained', 'bbio', { label: L('Chaleur reçue dans l’année', 'Heat received over the year'), unit: perYear, digits: 0, value: run => total(run, gainedIds, 1) })
  for (const id of gainedIds) add('gained.' + id, 'gained', { label: budget[id], unit: perYear, digits: 0, path: id, value: run => total(run, [id], 1) })

  indicator('dh')
  for (const [id, label, key] of [['hours', L('Heures au-dessus de la limite', 'Hours above the limit'), 'hoursAtOrAboveComfort'], ['hours1', L('dont 1 °C de trop ou plus', 'of which 1 °C too hot or more'), 'hoursAtOrAboveComfortPlusOneDegree'], ['hours2', L('dont 2 °C de trop ou plus', 'of which 2 °C too hot or more'), 'hoursAtOrAboveComfortPlusTwoDegrees']])
    add('dh.' + id, 'dh', { label, unit: 'h', digits: 0, lower: true, value: run => computed(run.report.dh) ? run.report.dh.detail[key] : undefined })
  add('dh.peak', 'dh', { label: L('Température ressentie la plus haute', 'Highest felt temperature'), unit: '°C', lower: true, value: run => { const hour = hottest(run); return hour === undefined ? undefined : run.curves.comfort.operative[hour] } })
  add('dh.outdoor', 'dh', { label: L('Maximum dehors, dans ce calcul', 'Outdoor peak, in this calculation'), unit: '°C', value: run => run.curves.comfort && run.curves.comfort.outdoor.reduce((a, b) => Math.max(a, b), -Infinity) })

  indicator('cep')
  for (const post of posts) {
    add('cep.' + post, 'cep', { label: names[post], unit: primaryUnit, post, lower: true, optional: true, value: run => primary(run, 'cep', post) })
    add('cep.' + post + '.bought', 'cep.' + post, { label: L('Énergie achetée pour cet usage', 'Energy bought for this use'), unit: perYear, digits: 0, post, lower: true, value: run => bought(run, post) })
  }
  indicator('cepNr', 'cep')
  add('finalEnergy', 'cep', { label: meta.finalEnergy.name, short: meta.finalEnergy.short, unit: perYear, digits: 0, lower: true, value: run => computed(run.report.finalEnergy) ? run.report.finalEnergy.value : undefined })
  for (const [carrier, label] of Object.entries(sources)) add('final.' + carrier, 'finalEnergy', { label, unit: perYear, digits: 0, carrier, optional: true,
    value: run => { const item = computed(run.report.finalEnergy) && imports(run.report.finalEnergy.detail.annual)[carrier]; return item ? item.totalImported / 1000 : undefined } })
  return list
}

export const figureOf = id => figures().find(item => item.id === id)
export const isFigure = id => Boolean(figureOf(id))

/** The value of a line in a column: from its run, or from the file it was read in. */
export function valueIn(row, item) {
  if (item.kind === 'file') return row.file?.(item.study.last.report.fileResults ?? {})
  return item.run ? row.value(item.run) : undefined
}
/** The indicator a line belongs to. */
export function rootOf(id) {
  const row = figureOf(id)
  return !row ? 'bbio' : row.parent ? rootOf(row.parent) : row.id
}
export const show = (row, value, precise) => n(value, precise ? 4 : row.digits)
