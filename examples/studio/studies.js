// A study records controls, never worker messages, results or weather files.
import { L, language, setLanguage } from './i18n.js'
import { declare, houses, systemKeys, isDrawn, isSection } from './model.js'
import { zones, climates } from './weather.js'
import { state, on, emit, open, same, keyOf, selectHour, maxVersions } from './store.js'
import { sectionIds, goTo } from './sections.js'

const format = 'atelier-thbce/1'
export const maxBytes = 2 * 1024 * 1024
export const prefix = '#study='
const maxLink = 4096
const ranges = {
  width: [6, 16, 0.5], bay: [1, 16, 0.5], wall: [0.08, 0.6, 0.01], roof: [0.06, 0.5, 0.01],
  glass: [0.7, 3, 0.05], protectedU: [0.6, 3, 0.02], open: [0, 100, 5], side: [0, 100, 5], turn: [0, 270, 90],
  inertia: [1, 5, 1], q4: [0.1, 1.7, 0.05]
}
const controls = ['example', 'system', 'climate', 'zone', 'future', 'filing', ...Object.keys(ranges)]
// Studies saved before the regional weather existed carry no zone and name the invented year.
// Older ones had one opening ratio for every window.
const modern = input => input && typeof input === 'object' && !Array.isArray(input)
  ? { zone: 'H2b', future: 'now', side: input.open, ...input, climate: input.climate === 'synthetic' ? 'open' : input.climate } : input

function check(condition) {
  if (!condition) throw new Error(L('Format ou réglage d’étude invalide.', 'Invalid study format or setting.'))
}

function exact(value, keys) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)))
}

/** A link only carries the page's own houses and weather: nothing private can slip into an address. */
const shareable = input => input.example !== 'custom' && input.climate === 'open'

function readControls(saved, fromLink) {
  const input = modern(saved)
  const custom = input?.example === 'custom'
  exact(input, custom ? [...controls, 'json'] : controls)
  check(!fromLink || shareable(input))
  check(houses().some(([key]) => key === input.example) && systemKeys.includes(input.system))
  check(['open', 'csv'].includes(input.climate) && zones.includes(input.zone) && climates.includes(input.future) && (!isDrawn(input.example) || input.system === 'electric'))
  for (const [key, [min, max, step]] of Object.entries(ranges)) {
    const value = input[key]
    check(Number.isFinite(value) && value >= min && value <= max &&
      Math.abs((value - min) / step - Math.round((value - min) / step)) < 1e-8)
  }
  check(!isSection(input.example) || input.bay <= 10)
  const date = input.filing
  check(date === '' || (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    date >= '2022-01-01' && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date))
  if (custom) check(typeof input.json === 'string')
  // An old custom editor buffer must never follow a generated example.
  const inputs = { json: '', ...input }
  declare(inputs)
  return inputs
}

const keys = ['format', 'current', 'reference', 'view', 'hour', 'language', 'level']

/**
 * A saved study, checked field by field. `reference` is the starting house, null when the study shows it.
 * `versions` holds the houses kept side by side and is absent from studies without any. `level` is the reading level
 * of earlier editions of the page: it is still written and checked, so that every edition can open every file.
 */
export function readStudy(value, fromLink) {
  exact(value, value && Object.hasOwn(value, 'versions') ? [...keys, 'versions'] : keys)
  const { versions = [] } = value
  check(value.format === format && sectionIds.includes(value.view) && [1, 2, 3].includes(value.level) &&
    ['fr', 'en'].includes(value.language) && Number.isInteger(value.hour) && value.hour >= 0 && value.hour < 8760 &&
    Array.isArray(versions) && versions.length <= maxVersions)
  return { ...value, current: readControls(value.current, fromLink),
    reference: value.reference === null ? null : readControls(value.reference, fromLink),
    versions: versions.map(item => readControls(item, fromLink)) }
}

export const canShare = (session = state) => [session.inputs, session.start, ...session.versions].every(shareable)

export function snapshot(forLink, session = state) {
  function capture(input) {
    const values = Object.fromEntries(controls.map(key => [key, input[key]]))
    if (input.example === 'custom') values.json = input.json
    return values
  }
  const study = { format, current: capture(session.inputs), reference: same(session.inputs, session.start) ? null : capture(session.start),
    view: session.section, hour: session.hour, language: language(), level: 1,
    ...(session.versions.length ? { versions: session.versions.map(capture) } : {}) }
  readStudy(study, forLink)
  if (new Blob([JSON.stringify(study, null, 2)]).size > maxBytes)
    throw new Error(L('La taille maximale est de 2 Mio.', 'The size limit is 2 MiB.'))
  return study
}
export const linkFragment = (session = state) => prefix + encodeURIComponent(JSON.stringify(snapshot(true, session)))

/** Whether a study needs the visitor's own weather files, which it never contains. */
export const needsWeather = study => [study.current, study.reference, ...study.versions].some(input => input?.climate === 'csv')

// The reader returns to the part they were reading, once there is something to read there.
let landing
on('run', () => {
  if (!landing) return
  const { key, section } = landing
  landing = undefined
  if (state.run.key === key && section !== 'house') requestAnimationFrame(() => goTo(section))
})

export function restore(study, files) {
  const house = input => input && { ...input, ...(input.climate === 'csv' ? { files } : {}) }
  const inputs = house(study.current)
  setLanguage(study.language)
  emit('language')
  selectHour(study.hour)
  landing = { key: keyOf(inputs), section: study.view }
  open({ inputs, start: house(study.reference) ?? undefined, versions: study.versions.map(house) })
}

export function restoreFromLink() {
  const { hash } = location
  if (!hash.startsWith(prefix)) return false
  let study
  try {
    if (hash.length > maxLink) throw new Error('Too long')
    study = readStudy(JSON.parse(decodeURIComponent(hash.slice(prefix.length))), true)
  } catch {
    // Invalid fragments cannot change inputs or trigger a custom calculation.
    state.unread = true
    return false
  }
  restore(study)
  return true
}
