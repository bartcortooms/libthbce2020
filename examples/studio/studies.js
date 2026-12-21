// A study records controls, never worker messages, results or weather files.
import { isShell, compare } from '../../dist/index.js'
import { h, download } from './dom.js'
import { L, language, setLanguage } from './i18n.js'
import { declare, houses, systemKeys, isDrawn, isSection } from './model.js'
import { zones, climates } from './weather.js'
import { state, savedViews, on, emit, play, setView, setLevel, selectHour, setInputs, setReference, observation } from './store.js'

const format = 'atelier-thbce/1'
const maxBytes = 2 * 1024 * 1024
const prefix = '#study='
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

export function readStudy(value, fromLink) {
  exact(value, ['format', 'current', 'reference', 'view', 'hour', 'language', 'level'])
  check(value.format === format && savedViews.includes(value.view) && [1, 2, 3].includes(value.level) &&
    ['fr', 'en'].includes(value.language) && Number.isInteger(value.hour) && value.hour >= 0 && value.hour < 8760)
  return { ...value, current: readControls(value.current, fromLink),
    reference: value.reference === null ? null : readControls(value.reference, fromLink) }
}

export function snapshot(forLink, session = state) {
  function capture(input) {
    const values = Object.fromEntries(controls.map(key => [key, input[key]]))
    if (input.example === 'custom') values.json = input.json
    return values
  }
  const study = { format, current: capture(session.inputs), reference: session.reference ? capture(session.reference.inputs) : null,
    view: session.view, hour: session.hour, language: language(), level: session.level }
  readStudy(study, forLink)
  if (new Blob([JSON.stringify(study, null, 2)]).size > maxBytes)
    throw new Error(L('La taille maximale est de 2 Mio.', 'The size limit is 2 MiB.'))
  return study
}

// Compute in sequence so the active worker ends up holding the current year's hourly observations.
// Editing an input cancels the queued second run, as does a failed reference calculation.
let restoring
on('inputs', () => { restoring = undefined })
on('error', () => { restoring = undefined })
on('run', () => {
  const task = restoring
  if (!task) return
  restoring = undefined
  if (task.reference) {
    setReference(state.run)
    startCase(task.study, task.files, false)
  } else {
    setView(task.study.view)
    selectHour(task.study.hour)
  }
})

function startCase(study, files, reference) {
  const which = reference ? 'reference' : 'current'
  state.files = files[which] ?? {}
  setInputs(study[which], true)
  restoring = { study, files, reference }
}

function restore(study, files = {}) {
  restoring = undefined
  play(false)
  state.lesson = undefined
  setReference(undefined)
  setLanguage(study.language)
  setLevel(study.level)
  emit('language')
  startCase(study, files, !!study.reference)
}

export function restoreFromLink() {
  const hash = location.hash
  if (!hash.startsWith(prefix) || hash.length > 4096) return false
  let study
  try {
    study = readStudy(JSON.parse(decodeURIComponent(hash.slice(prefix.length))), true)
  } catch {
    // Invalid fragments cannot change inputs or trigger a custom calculation.
    state.notice = L('Ce lien d’étude est illisible : la maison par défaut est affichée.', 'This study link could not be read: showing the default house.')
    return false
  }
  restore(study)
  return true
}

function weatherFields(study, close) {
  const files = {}
  const form = h('form.field', { onsubmit: event => {
    event.preventDefault()
    close()
    restore(study, files)
  } }, h('p', L('Sélectionnez les fichiers météo d’origine pour chaque calcul.', 'Select the original weather files for each run.')))
  for (const key of ['reference', 'current']) {
    const input = study[key]
    if (input?.climate !== 'csv') continue
    files[key] = {}
    const label = key === 'current' ? L('Étude', 'Current') : L('Référence', 'Reference')
    for (const mode of isShell(declare(input)) ? ['bc'] : ['bc', 'd']) {
      form.append(h('label', label + ' · Th-' + mode.toUpperCase(),
        h('input', { type: 'file', required: true, accept: '.csv,text/csv',
          onchange: event => { files[key][mode] = event.target.files[0] } })))
    }
  }
  form.append(h('button.primary', { type: 'submit' }, L('Recalculer', 'Recalculate')))
  return form
}

export function studiesContent(close) {
  const status = h('p', { role: 'status' })
  const attached = h('div')
  const link = h('textarea', { rows: 3, readOnly: true, hidden: true, 'aria-label': L('Lien de partage', 'Study link') })
  const local = location.protocol === 'file:'
  const run = state.run, reference = state.reference
  const canShare = shareable(state.inputs) && (!state.reference || shareable(state.reference.inputs))
  const save = () => {
    try {
      download('atelier-thbce', snapshot(false))
      status.textContent = L('Fichier préparé.', 'File prepared.')
    } catch (error) { status.textContent = error.message }
  }
  const share = async () => {
    try {
      // A file URL contains a private local path. Copy only the fragment when using the offline page.
      const base = local ? '' : location.origin + location.pathname
      link.value = base + prefix + encodeURIComponent(JSON.stringify(snapshot(true)))
      link.hidden = false
      try {
        await navigator.clipboard.writeText(link.value)
        status.textContent = L('Copié dans le presse-papiers.', 'Copied to clipboard.')
      } catch {
        link.select()
        status.textContent = L('Copiez le texte sélectionné.', 'Copy the selected text.')
      }
    } catch (error) { status.textContent = error.message }
  }
  const open = async event => {
    const picker = event.target
    const file = picker.files[0]
    if (!file) return
    attached.replaceChildren()
    status.textContent = ''
    picker.disabled = true
    try {
      if (file.size > maxBytes) throw new Error(L('La taille maximale est de 2 Mio.', 'The size limit is 2 MiB.'))
      const study = readStudy(JSON.parse(await file.text()), false)
      if (!picker.isConnected) return
      if (study.current.climate === 'csv' || study.reference?.climate === 'csv') {
        attached.append(weatherFields(study, close))
      } else {
        close()
        restore(study)
      }
    } catch (error) {
      status.textContent = error instanceof SyntaxError ? L('JSON invalide.', 'Invalid JSON.') : error.message
    } finally {
      picker.value = ''
      picker.disabled = false
    }
  }
  return h('div.field',
    h('p.lede', L('Retrouvez les réglages, la maison de départ, la vue, l’heure, la langue et le niveau de lecture. L’atelier recalcule chaque année à l’ouverture.',
      'Keep the settings, starting house, view, hour, language and reading level. The studio recalculates each year when opened.')),
    h('ul.lessons',
      h('li', h('h3', L('Enregistrer une étude', 'Save a study')),
        h('p', L('Le fichier inclut vos déclarations personnalisées. La météo reste sur cet appareil.',
          'The file includes any custom declarations. Weather stays on this device.')),
        h('button.primary', { type: 'button', onclick: save }, L('Télécharger le JSON', 'Download JSON'))),
      h('li', h('h3', L('Ouvrir une étude', 'Open a study')),
        h('label', L('Fichier JSON de l’atelier · 2 Mio maximum', 'Studio JSON file · 2 MiB maximum'),
          h('input', { type: 'file', accept: '.json,application/json', onchange: open })), attached),
      h('li', h('h3', L('Partager un exemple', 'Share an example')),
        h('p', L('Les liens sont réservés aux exemples de l’atelier avec la météo fournie, maison de départ comprise.',
          'Links are available only for built-in examples with the bundled weather, including the starting house.')),
        local ? h('p', L('Ajoutez le fragment à l’adresse de votre atelier, puis rechargez la page.',
          'Append the fragment to your studio address, then reload the page.')) : null,
        h('button.ghost', { type: 'button', disabled: !canShare, onclick: share },
          local ? L('Copier le fragment', 'Copy fragment') : L('Copier le lien', 'Copy link')),
        canShare ? null : h('small', L(' Indisponible pour cette étude : elle utilise une déclaration JSON ou vos fichiers météo. Enregistrez-la en fichier.', ' Unavailable for this study: it uses a JSON declaration or your weather files. Save it as a file.')), link),
      h('li', h('h3', L('Exporter les données', 'Export the data')),
        h('p', L('Des fichiers JSON aux valeurs non arrondies, sans les fichiers météo.', 'JSON files with unrounded values, without the weather files.')),
        h('div.row',
          h('button.ghost', { type: 'button', onclick: () => { try { download('house', declare(state.inputs)) } catch (error) { status.textContent = error.message } } }, L('Déclaration', 'Declaration')),
          h('button.ghost', { type: 'button', disabled: !run, onclick: () => download('annual-study', {
            house: run.house, report: run.report,
            ...(reference && reference !== run ? { reference: { house: reference.house, report: reference.report }, changes: compare(reference.report, run.report) } : {}) }) },
          L('Rapport annuel', 'Annual report')),
          h('button.ghost', { type: 'button', disabled: !run || !observation(), onclick: () => download('utc-hour-' + state.hour, {
            study: run.report.id, climate: run.report.climate, ...observation() }) }, L('Heure choisie', 'Selected hour'))))),
    status)
}
