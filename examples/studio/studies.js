// A saved sheet records the controls of each column, never worker messages, results or weather files.
import { L, language } from './i18n.js'
import { declare, houses as types, systemKeys, isDrawn, isSection, editRanges } from './model.js'
import { zones, climates } from './weather.js'
import { MAX_COLUMNS } from './store.js'
import { figureOf, isFigure } from './rows.js'
import { settingOf } from './settings.js'

const format = 'atelier-thbce/2', former = 'atelier-thbce/1'
export const maxBytes = 2 * 1024 * 1024
const prefix = '#study='
const maxLink = 8192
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

export const shareable = input => input.example !== 'custom' && input.climate === 'open'

function readControls(saved, fromLink) {
  const input = modern(saved)
  const custom = input?.example === 'custom', edits = custom && Object.hasOwn(input, 'edits')
  exact(input, [...controls, ...(custom ? ['json'] : []), ...(edits ? ['edits'] : [])])
  check(!fromLink || shareable(input))
  check(types().some(([key]) => key === input.example) && systemKeys.includes(input.system))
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
  if (edits) {
    check(input.edits && typeof input.edits === 'object' && Object.keys(input.edits).length)
    for (const [key, value] of Object.entries(input.edits)) check(Object.hasOwn(editRanges, key) && Number.isFinite(value) && value >= editRanges[key][0] && value <= editRanges[key][1])
  }
  // An old custom editor buffer must never follow a generated example.
  const inputs = { json: '', ...input }
  declare(inputs)
  return inputs
}

// The six views of the former page, as the line of the sheet that answers the same question.
const formerRows = { house: 'bbio', balance: 'bbio', summer: 'dh', energy: 'cep', year: 'bbio', hour: 'bbio', compare: 'bbio' }
const isRow = row => row === '' || isFigure(row) || Boolean(settingOf(row))

/** Read a saved sheet, or a study saved by the former page, as { columns, row, selected, hour, language }. */
export function readStudy(value, fromLink) {
  if (value?.format === former) {
    exact(value, ['format', 'current', 'reference', 'view', 'hour', 'language', 'level'])
    check(Object.hasOwn(formerRows, value.view) && [1, 2, 3].includes(value.level))
    readMoment(value)
    const columns = [...(value.reference === null ? [] : [value.reference]), value.current].map(item => readControls(item, fromLink))
    return { columns, row: formerRows[value.view], selected: columns.length - 1, hour: value.hour, language: value.language }
  }
  exact(value, ['format', 'columns', 'row', 'selected', 'hour', 'language'])
  check(value.format === format && Array.isArray(value.columns) && value.columns.length > 0 && value.columns.length <= MAX_COLUMNS)
  check(Number.isInteger(value.selected) && value.selected >= 0 && value.selected < value.columns.length && typeof value.row === 'string' && isRow(value.row))
  readMoment(value)
  // Every column after the first is written as what differs from it. A null says that the first house's entry is absent.
  const [first] = value.columns
  const columns = value.columns.map((item, index) => {
    check(item && typeof item === 'object' && !Array.isArray(item))
    const whole = index ? { ...first, ...item } : item
    return readControls(Object.fromEntries(Object.entries(whole).filter(([, entry]) => entry !== null)), fromLink)
  })
  return { columns, row: value.row, selected: value.selected, hour: value.hour, language: value.language }
}
function readMoment({ language: tongue, hour }) {
  check(['fr', 'en'].includes(tongue) && Number.isInteger(hour) && hour >= 0 && hour < 8760)
}

/** The computed columns of the sheet as a plain object. A study file's own figures are not part of it. */
export function snapshot(sheet, forLink) {
  const houses = sheet.columns.filter(item => item.kind === 'house')
  const capture = inputs => ({ ...Object.fromEntries(controls.map(key => [key, inputs[key]])), ...(inputs.example === 'custom' ? { json: inputs.json, ...(inputs.edits ? { edits: inputs.edits } : {}) } : {}) })
  const [first, ...others] = houses.map(item => capture(item.inputs))
  const columns = [first, ...others.map(item => Object.fromEntries([...new Set([...Object.keys(first), ...Object.keys(item)])]
    .filter(key => JSON.stringify(item[key]) !== JSON.stringify(first[key])).map(key => [key, item[key] ?? null])))]
  const { row, col } = sheet.focus
  const study = { format, columns, row: figureOf(row) || settingOf(row) ? row : '', selected: Math.max(0, houses.findIndex(item => item.id === col)), hour: sheet.hour, language: language() }
  readStudy(study, forLink)
  if (new Blob([JSON.stringify(study, null, 2)]).size > maxBytes) throw new Error(L('La taille maximale est de 2 Mio.', 'The size limit is 2 MiB.'))
  return study
}

export const linkOf = sheet => prefix + encodeURIComponent(JSON.stringify(snapshot(sheet, true)))
/** The study in an address, nothing when there is none, or an error when it cannot be read. */
export function readLink(hash) {
  if (!hash.startsWith(prefix)) return undefined
  check(hash.length <= maxLink)
  return readStudy(JSON.parse(decodeURIComponent(hash.slice(prefix.length))), true)
}
