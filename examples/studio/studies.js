// A study records settings and what was on screen, never results or weather files.
import { L, language } from './i18n.js'
import { declare, houses, systemKeys, isDrawn, isSection } from './model.js'
import { zones, climates } from './weather.js'
import { state } from './store.js'

const format = 'atelier-thbce/2',
  oldFormat = 'atelier-thbce/1'
const figures = ['bbio', 'dh', 'cep', 'what']
// The views of the first format, as the figure and the distance that show the same thing now.
const oldViews = {
  balance: ['bbio', 0],
  house: ['bbio', 0],
  year: ['bbio', 0],
  compare: ['bbio', 0],
  hour: ['bbio', 2],
  summer: ['dh', 0],
  energy: ['cep', 0]
}
export const maxBytes = 2 * 1024 * 1024
const prefix = '#study='
const ranges = {
  width: [6, 16, 0.5],
  bay: [1, 16, 0.5],
  wall: [0.08, 0.6, 0.01],
  roof: [0.06, 0.5, 0.01],
  glass: [0.7, 3, 0.05],
  protectedU: [0.6, 3, 0.02],
  open: [0, 100, 5],
  side: [0, 100, 5],
  turn: [0, 270, 90],
  inertia: [1, 5, 1],
  q4: [0.1, 1.7, 0.05]
}
const controls = ['example', 'system', 'climate', 'zone', 'future', 'filing', ...Object.keys(ranges)]
// Studies saved before the regional weather existed carry no zone and name the invented year.
// Older ones had one opening ratio for every window.
const modern = input =>
  input && typeof input === 'object' && !Array.isArray(input)
    ? {
        zone: 'H2b',
        future: 'now',
        side: input.open,
        ...input,
        climate: input.climate === 'synthetic' ? 'open' : input.climate
      }
    : input

function check(condition) {
  if (!condition) throw new Error(L('Format ou réglage d’étude invalide.', 'Invalid study format or setting.'))
}

function exact(value, keys) {
  check(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).length === keys.length &&
      keys.every(key => Object.hasOwn(value, key))
  )
}

export const shareable = input => input.example !== 'custom' && input.climate === 'open'

function readControls(saved, fromLink) {
  const input = modern(saved)
  const custom = input?.example === 'custom'
  exact(input, custom ? [...controls, 'json'] : controls)
  check(!fromLink || shareable(input))
  check(houses().some(([key]) => key === input.example) && systemKeys.includes(input.system))
  check(
    ['open', 'csv'].includes(input.climate) &&
      zones.includes(input.zone) &&
      climates.includes(input.future) &&
      (!isDrawn(input.example) || input.system === 'electric')
  )
  for (const [key, [min, max, step]] of Object.entries(ranges)) {
    const value = input[key]
    check(
      Number.isFinite(value) &&
        value >= min &&
        value <= max &&
        Math.abs((value - min) / step - Math.round((value - min) / step)) < 1e-8
    )
  }
  check(!isSection(input.example) || input.bay <= 10)
  const date = input.filing
  check(
    date === '' ||
      (typeof date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        date >= '2022-01-01' &&
        Number.isFinite(Date.parse(date)) &&
        new Date(date).toISOString().slice(0, 10) === date)
  )
  if (custom) check(typeof input.json === 'string')
  // An old custom editor buffer must never follow a generated example.
  const inputs = { json: '', ...input }
  declare(inputs)
  return inputs
}

const inYear = hour => Number.isInteger(hour) && hour >= 0 && hour < 8760

/** A saved study, checked. The first format is still read: its values are kept, its view becomes the nearest one. */
export function readStudy(value, fromLink) {
  let place
  if (value?.format === oldFormat) {
    exact(value, ['format', 'current', 'reference', 'view', 'hour', 'language', 'level'])
    check(Object.hasOwn(oldViews, value.view) && [1, 2, 3].includes(value.level) && inYear(value.hour))
    const [figure, near] = oldViews[value.view]
    place = { figure, near, hour: near ? value.hour : null }
  } else {
    exact(value, ['format', 'current', 'reference', 'figure', 'near', 'hour', 'language'])
    check(
      value.format === format &&
        figures.includes(value.figure) &&
        [0, 1, 2].includes(value.near) &&
        (value.hour === null || inYear(value.hour))
    )
    place = { figure: value.figure, near: value.near, hour: value.hour }
  }
  check(['fr', 'en'].includes(value.language))
  return {
    format,
    current: readControls(value.current, fromLink),
    reference: value.reference === null ? null : readControls(value.reference, fromLink),
    ...place,
    language: value.language
  }
}

export function snapshot(forLink, session = state) {
  function capture(input) {
    const values = Object.fromEntries(controls.map(key => [key, input[key]]))
    if (input.example === 'custom') values.json = input.json
    return values
  }
  const study = {
    format,
    current: capture(session.inputs),
    reference: session.before ? capture(session.before.inputs) : null,
    figure: session.fig,
    near: session.near,
    hour: session.hour ?? null,
    language: language()
  }
  readStudy(study, forLink)
  if (new Blob([JSON.stringify(study, null, 2)]).size > maxBytes)
    throw new Error(L('La taille maximale est de 2 Mio.', 'The size limit is 2 MiB.'))
  return study
}
export const linkOf = () => prefix + encodeURIComponent(JSON.stringify(snapshot(true)))
/** The study an address carries, undefined when it carries none. Throws when it cannot be read. */
export function readLink(hash) {
  if (!hash.startsWith(prefix)) return undefined
  check(hash.length <= 8192)
  return readStudy(JSON.parse(decodeURIComponent(hash.slice(prefix.length))), true)
}
