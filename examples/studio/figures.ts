// The figures the regulation judges, named once for the whole page, and where they are read in a report.
import { distancesToMaxima } from '../../dist/index.js'
import { L } from './i18n.ts'

export const mains = ['bbio', 'dh', 'cep']
const allFigures = ['bbio', 'dh', 'cep', 'cepNr', 'finalEnergy']
export const digits = { bbio: 1, dh: 0, cep: 1, cepNr: 1, finalEnergy: 0 }

export const names = () => {
  const primary = L('kWhep/m²·an', 'kWhep/m²·yr')
  return {
    bbio: {
      name: L('Besoin du bâti', 'Need of the fabric'),
      ask: L('Bâti économe ?', 'Efficient building?'),
      topic: L('Bâti', 'Building'),
      on: L('le besoin du bâti', 'the need of the building'),
      short: 'Bbio',
      unit: 'points',
      term: 'bbio'
    },
    dh: {
      name: L('Inconfort d’été', 'Summer discomfort'),
      ask: L('Trop chaud l’été ?', 'Too hot in summer?'),
      topic: L('Été', 'Summer'),
      on: L('l’inconfort d’été', 'summer discomfort'),
      short: 'DH',
      unit: '°C·h',
      term: 'dh'
    },
    cep: {
      name: L('Énergie primaire', 'Primary energy'),
      ask: L('Peu d’énergie ?', 'Low energy use?'),
      topic: L('Énergie', 'Energy'),
      on: L('la consommation d’énergie', 'energy use'),
      short: 'Cep',
      unit: primary,
      term: 'cep'
    },
    cepNr: {
      name: L('Énergie primaire non renouvelable', 'Non-renewable primary energy'),
      short: 'Cep,nr',
      unit: primary,
      term: 'cepnr'
    },
    finalEnergy: {
      name: L('Énergie achetée', 'Energy bought'),
      short: L('énergie achetée', 'energy bought'),
      unit: L('kWh/an', 'kWh/yr'),
      term: 'final'
    }
  }
}

export const computed = measure => measure?.status === 'computed'

/** Values and ceilings of a report, unrounded. A figure or a ceiling that does not exist is left out. */
export function figuresOf(report) {
  const values = {},
    limits = {},
    over = {}
  for (const key of allFigures) if (computed(report[key])) values[key] = report[key].value
  // The library applies the rounding rule of each ceiling, so `over` is its verdict and not a comparison made here.
  for (const [key, item] of Object.entries(distancesToMaxima(report)))
    if (item && values[key] !== undefined) {
      limits[key] = item.maximum
      over[key] = item.above
    }
  return { values, limits, over }
}
/**
 * The ceiling that decides for a figure: { key, value, limit, over, share }. Cep has two, its own and that of its
 * non-renewable part Cep,nr. The one the house comes closest to, or exceeds the most, is the one to show.
 */
export function tightest(item, key) {
  const share = name =>
    item.values[name] !== undefined && item.limits[name] > 0 ? item.values[name] / item.limits[name] : undefined
  const name = key === 'cep' && (share('cepNr') ?? -1) > (share('cep') ?? -1) ? 'cepNr' : key
  return {
    key: name,
    value: item.values[name],
    limit: item.limits[name],
    over: Boolean(item.over[name]),
    share: share(name)
  }
}
/** The same ceiling where it is drawn on the scale of the figure itself: Cep,nr only stands there when both values are one. */
export function ceilingOn(item, key) {
  const nearest = tightest(item, key)
  return nearest.key === key || Math.abs(nearest.value - item.values[key]) < 0.05
    ? nearest
    : { key, value: item.values[key], limit: item.limits[key], over: Boolean(item.over[key]) }
}
/** The difference between two values once both are rounded as shown; zero when the reader would see the same figure. */
export const visible = (key, delta) => (Math.abs(delta) >= 0.5 * 10 ** -digits[key] ? delta : 0)
