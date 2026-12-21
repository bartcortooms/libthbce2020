// The figures the regulation judges, named once for the whole page.
// A plain name leads. The regulatory name and the unit always stay beside it.
import { distancesToMaxima } from '../../dist/index.js'
import { L } from './i18n.js'

export const computed = measure => measure?.status === 'computed'

export const indicators = () => ({
  bbio: { name: L('Besoin du bâti', 'Building need'), short: 'Bbio', term: 'bbio', unit: 'points', digits: 1, chapter: 'balance',
    judges: L('ce que la maison demande, avant tout équipement', 'what the house asks for, before any equipment') },
  dh: { name: L('Inconfort d’été', 'Summer discomfort'), short: 'DH', term: 'dh', unit: '°C·h', digits: 0, chapter: 'summer',
    judges: L('la chaleur en trop l’été, sans climatisation', 'the excess heat in summer, without air conditioning') },
  cep: { name: L('Énergie primaire', 'Primary energy'), short: 'Cep', term: 'cep', unit: L('kWhep/m²·an', 'kWhep/m²·yr'), digits: 1, chapter: 'energy',
    judges: L('l’énergie consommée, comptée à sa source', 'the energy used, counted at its source') },
  cepNr: { name: L('Part non renouvelable', 'Non-renewable share'), short: 'Cep,nr', term: 'cepnr', unit: L('kWhep/m²·an', 'kWhep/m²·yr'), digits: 1, chapter: 'energy' },
  finalEnergy: { name: L('Énergie achetée', 'Energy bought'), short: L('énergie finale', 'final energy'), term: 'final', unit: L('kWh/an', 'kWh/yr'), digits: 0, chapter: 'energy' }
})

/** Name with its regulatory acronym, for a sentence or a list. */
export const fullName = item => item.name + ' (' + item.short + ')'

/** The figures a run is read on. A shell has no equipment, so it only has the first. */
export const shownKeys = run => run?.shell ? ['bbio'] : ['bbio', 'dh', 'cep']

/**
 * One figure of a run with its ceiling, or undefined when it has no value. The energy figure carries two ceilings:
 * `nr` is Cep,nr with its own, and `over` is true when either is exceeded, so a verdict never forgets the second.
 */
export function figure(run, key) {
  const measure = run?.report[key]
  if (!computed(measure)) return undefined
  const maxima = distancesToMaxima(run.report), limit = maxima[key]
  const second = key === 'cep' && computed(run.report.cepNr) && maxima.cepNr?.maximum !== undefined ? maxima.cepNr : undefined
  const nr = second && { value: run.report.cepNr.value, maximum: second.maximum, above: Boolean(second.above) }
  return { key, value: measure.value, maximum: limit?.maximum, above: Boolean(limit?.above), nr, over: Boolean(limit?.above || nr?.above) }
}

/** How near its ceiling a figure is, the nearer of the two for energy: 1 is the ceiling. Undefined without one. */
export function pressure(item) {
  if (!item?.maximum) return undefined
  const own = item.value / item.maximum, second = item.nr?.maximum ? item.nr.value / item.nr.maximum : 0
  return second > own ? { share: second, nr: true } : { share: own, nr: false }
}
