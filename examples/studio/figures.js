// The figures the regulation judges, named once for the whole page, and where they are read in a report.
import { distancesToMaxima } from '../../dist/index.js'
import { L } from './i18n.js'

export const mains = ['bbio', 'dh', 'cep']
export const allFigures = ['bbio', 'dh', 'cep', 'cepNr', 'finalEnergy']
export const digits = { bbio: 1, dh: 0, cep: 1, cepNr: 1, finalEnergy: 0 }

export const names = () => {
  const primary = L('kWhep/m²·an', 'kWhep/m²·yr')
  return {
    bbio: { name: L('Besoin du bâti', 'Need of the fabric'), short: 'Bbio', unit: 'points', term: 'bbio' },
    dh: { name: L('Inconfort d’été', 'Summer discomfort'), short: 'DH', unit: '°C·h', term: 'dh' },
    cep: { name: L('Énergie primaire', 'Primary energy'), short: 'Cep', unit: primary, term: 'cep' },
    cepNr: { name: L('Énergie primaire non renouvelable', 'Non-renewable primary energy'), short: 'Cep,nr', unit: primary, term: 'cepnr' },
    finalEnergy: { name: L('Énergie achetée', 'Energy bought'), short: L('énergie achetée', 'energy bought'), unit: L('kWh/an', 'kWh/yr'), term: 'final' }
  }
}

export const computed = measure => measure?.status === 'computed'

/** Values and ceilings of a report, unrounded. A figure or a ceiling that does not exist is left out. */
export function figuresOf(report) {
  const values = {}, limits = {}, over = {}
  for (const key of allFigures) if (computed(report[key])) values[key] = report[key].value
  // The library applies the rounding rule of each ceiling, so `over` is its verdict and not a comparison made here.
  for (const [key, item] of Object.entries(distancesToMaxima(report))) if (item && values[key] !== undefined) {
    limits[key] = item.maximum
    over[key] = item.above
  }
  return { values, limits, over }
}
/** The difference between two values once both are rounded as shown; zero when the reader would see the same figure. */
export const visible = (key, delta) => Math.abs(delta) >= 0.5 * 10 ** -digits[key] ? delta : 0
