// The house on the right: every control reruns the year a moment after it changes.
import { h, el, download } from './dom.js'
import { L, n, rich } from './i18n.js'
import { state, on, emit, setInput, setInputs, setView, setLevel, runNow, pin, unpin, observation } from './store.js'
import { compare } from '../../dist/index.js'
import { declare, defaults, houses, systems, systemKeys, isDrawn, isSection, siteText } from './model.js'

const inertiaNames = () => [L('très légère', 'very light'), L('légère', 'light'), L('moyenne', 'medium'), L('lourde', 'heavy'), L('très lourde', 'very heavy')]

function slider(key, label, { min, max, step, unit = '', digits = 2, term, show, hint }) {
  const value = state.inputs[key]
  const output = h('output', show ? show(value) : n(value, digits) + (unit ? ' ' + unit : ''))
  const range = h('input', { type: 'range', min, max, step, value, id: 'in-' + key, 'aria-describedby': hint ? 'hint-' + key : undefined,
    oninput: event => {
      const next = event.target.valueAsNumber
      output.textContent = show ? show(next) : n(next, digits) + (unit ? ' ' + unit : '')
      row.dataset.changed = String(next !== defaults[key])
      setInput(key, next)
    } })
  const row = h('div.control', { 'data-changed': String(value !== defaults[key]) },
    h('label', { for: 'in-' + key }, term ? h('button.term', { type: 'button', 'data-term': term }, label) : label),
    output, range, hint ? h('small', { id: 'hint-' + key }, hint) : null)
  return row
}

/** A few named steps in place of a physical quantity: the newcomer's version of a slider. */
function choice(key, label, options) {
  const value = state.inputs[key]
  const known = options.some(([step]) => Math.abs(step - value) < 1e-9)
  return h('div.control.choice', { 'data-changed': String(value !== defaults[key]) },
    h('label', label),
    h('div.segment', { role: 'group', 'aria-label': label }, options.map(([step, name]) =>
      h('button', { type: 'button', 'aria-pressed': String(Math.abs(step - value) < 1e-9), onclick: () => { setInput(key, step); renderPanel() } }, name)),
    known ? null : h('button', { type: 'button', 'aria-pressed': 'true', disabled: true }, L('sur mesure', 'custom'))))
}

export function renderPanel() {
  const root = el('panel')
  const inputs = state.inputs
  const type = inputs.example
  const custom = type === 'custom', shell = type === 'shell', drawn = isDrawn(type), section = isSection(type)
  const catalogue = systems()

  const houseSelect = h('select', { id: 'in-example', onchange: event => {
    const next = event.target.value
    const patch = { example: next }
    if (next === 'custom') {
      try { patch.json = JSON.stringify(declare({ ...inputs, example: inputs.example === 'custom' ? 'rectangle' : inputs.example }), null, 2) } catch { patch.json = '' }
    }
    if (isDrawn(next)) patch.system = 'electric'
    patch.bay = defaults.bay
    setInputs(patch)
    renderPanel()
  } }, houses().map(([value, label, note]) => h('option', { value, selected: value === type }, label + ' · ' + note)))

  const blocks = [h('div.pHead', h('h2', L('La maison étudiée', 'The house under study')),
    h('button.link', { type: 'button', onclick: () => { state.lesson = undefined; setInputs({ ...defaults }); renderPanel() } }, L('Réinitialiser', 'Reset'))),
  h('div.field', h('label', { for: 'in-example' }, L('Géométrie', 'Geometry')), houseSelect)]

  if (custom) {
    const area = h('textarea', { rows: 14, spellcheck: false, value: inputs.json, 'aria-label': L('Déclaration modifiable', 'Editable declaration'),
      oninput: event => setInput('json', event.target.value) })
    blocks.push(h('div.field',
      h('label', L('Charger une maison, une enveloppe ou un plan', 'Load a house, shell or drawing'),
        h('input', { type: 'file', accept: '.json,application/json', onchange: async event => {
          const file = event.target.files[0]
          if (!file) return
          area.value = await file.text()
          setInput('json', area.value)
        } })),
      area, h('small', L('Les fichiers restent sur cet appareil. Le calcul reprend une seconde après la dernière frappe.', 'Files stay on this device. The run restarts a second after your last keystroke.'))))
  } else {
    if (!shell) {
      blocks.push(h('div.field', h('label', { for: 'in-system' }, L('Équipements', 'Equipment')),
        h('select', { id: 'in-system', disabled: drawn, onchange: event => { setInput('system', event.target.value); renderPanel() } },
          systemKeys.map(key => h('option', { value: key, selected: key === inputs.system }, catalogue[key][0]))),
        h('small', drawn ? L('Les maisons dessinées gardent les panneaux électriques.', 'Drawn houses keep the electric panels.') : catalogue[inputs.system][1])))
    } else {
      blocks.push(h('div.field', h('label', { for: 'in-filing' }, L('Date de dépôt du permis · facultatif', 'Permit filing date · optional')),
        h('input', { id: 'in-filing', type: 'date', min: '2022-01-01', value: inputs.filing, onchange: event => setInput('filing', event.target.value) }),
        h('small', rich(L('Une date fixe l’édition du [[bbiomax|Bbio_max]]. Sans date, seuls les besoins sont calculés.', 'A date selects the [[bbiomax|Bbio_max]] edition. Without one, only the needs are computed.')))))
    }

    const plain = state.level === 1
    if (plain) {
      blocks.push(h('h3', L('Isolation et construction', 'Insulation and construction')),
        choice('wall', L('Isolation des murs', 'Wall insulation'), [[0.36, L('faible', 'low')], [0.23, L('courante', 'usual')], [0.15, L('renforcée', 'high')], [0.1, L('très forte', 'very high')]]),
        choice('roof', type === 'attic' ? L('Isolation du plafond', 'Ceiling insulation') : L('Isolation de la toiture', 'Roof insulation'), [[0.25, L('faible', 'low')], [0.16, L('courante', 'usual')], [0.11, L('renforcée', 'high')], [0.08, L('très forte', 'very high')]]),
        choice('glass', L('Vitrage', 'Glazing'), [[1.8, L('double ancien', 'older double')], [1.35, L('double', 'double')], [0.9, L('triple', 'triple')]]),
        choice('q4', L('Étanchéité à l’air', 'Airtightness'), [[1, L('ordinaire', 'ordinary')], [0.5, L('soignée', 'careful')], [0.3, L('très soignée', 'very careful')]]),
        slider('inertia', L('Poids de la construction', 'Weight of the construction'), { min: 1, max: 5, step: 1, term: 'inertia', show: value => inertiaNames()[value - 1] }),
        h('h3', L('Forme et fenêtres', 'Shape and windows')))
      if (!drawn) blocks.push(slider('width', L('Largeur de la maison', 'Width of the house'), { min: 6, max: 16, step: 0.5, unit: 'm', digits: 1,
        show: value => n(value, 1) + ' × ' + n(80 / value, 2) + ' m' }))
      blocks.push(slider('bay', drawn ? L('Baie du séjour', 'Living-room window') : L('Grande baie au sud', 'Large south window'), { min: 1, max: section ? 10 : 16, step: 0.5, unit: 'm²', digits: 1 }),
        slider('open', L('Part des fenêtres qui s’ouvrent', 'Share of windows that open'), { min: 0, max: 100, step: 5, unit: '%', digits: 0 }))
    } else {
      blocks.push(h('h3', L('Enveloppe', 'Envelope')),
        slider('wall', L('U des murs', 'Wall U'), { min: 0.08, max: 0.6, step: 0.01, unit: 'W/(m²·K)', term: 'u' }),
        slider('roof', type === 'attic' ? L('U du plafond', 'Ceiling U') : L('U de la toiture', 'Roof U'), { min: 0.06, max: 0.5, step: 0.01, unit: 'W/(m²·K)' }),
        slider('glass', L('Uw des fenêtres', 'Window Uw'), { min: 0.7, max: 3, step: 0.05, unit: 'W/(m²·K)' }))
      if (type === 'rectangle' && inputs.system === 'shutters')
        blocks.push(slider('protectedU', L('Uw volet fermé', 'Uw with shutter closed'), { min: 0.6, max: 3, step: 0.02, unit: 'W/(m²·K)',
          hint: inputs.protectedU > inputs.glass ? L('Supérieur au U nu : fermer le volet augmentera les pertes.', 'Above the bare U: closing the shutter will raise losses.') : undefined }))
      blocks.push(
        slider('q4', L('Perméabilité à l’air', 'Air permeability'), { min: 0.1, max: 1.7, step: 0.05, unit: 'm³/(h·m²)', term: 'q4' }),
        slider('inertia', L('Inertie quotidienne', 'Daily inertia'), { min: 1, max: 5, step: 1, term: 'inertia', show: value => inertiaNames()[value - 1] }),
        h('h3', L('Forme et baies', 'Shape and windows')))
      if (!drawn) blocks.push(slider('width', L('Largeur du plan', 'Plan width'), { min: 6, max: 16, step: 0.5, unit: 'm', digits: 1,
        show: value => n(value, 1) + ' × ' + n(80 / value, 2) + ' m', hint: L('La surface intérieure reste de 80 m².', 'Interior floor area stays at 80 m².') }))
      blocks.push(slider('bay', drawn ? L('Baie du séjour', 'Living-room bay') : L('Baie sud', 'South bay'), { min: 1, max: section ? 10 : 16, step: 0.5, unit: 'm²', digits: 1 }),
        slider('open', L('Part ouvrable des baies', 'Openable share of windows'), { min: 0, max: 100, step: 5, unit: '%', digits: 0 }))
    }
    if (type === 'drawing') blocks.push(h('div.field', h('label', L('Rotation du plan (sens horaire)', 'Plan rotation (clockwise)')),
      h('div.segment', [0, 90, 180, 270].map(turn => h('button', { type: 'button', 'aria-pressed': String(inputs.turn === turn),
        onclick: () => { setInput('turn', turn); renderPanel() } }, turn + '°')))))
  }

  const fileInput = (key, label) => h('label', label, h('input', { type: 'file', accept: '.csv,text/csv',
    onchange: event => { state.files[key] = event.target.files[0]; emit('inputs', key); runNow() } }),
  state.files[key] ? h('small', state.files[key].name) : null)
  if (state.level === 1 && inputs.climate === 'synthetic') {
    blocks.push(h('h3', L('Aller plus loin', 'Going further')),
      h('p.door', L('Valeurs U, perméabilité, fichiers météo et JSON : ', 'U-values, permeability, weather files and JSON: '),
        h('button.link', { type: 'button', onclick: () => setLevel(2) }, L('afficher les réglages détaillés', 'show detailed settings'))),
      h('small#site'))
  } else {
    blocks.push(h('h3', L('Météo', 'Weather')),
      h('div.field', h('select', { 'aria-label': L('Météo', 'Weather'), onchange: event => { setInput('climate', event.target.value); renderPanel() } },
        h('option', { value: 'synthetic', selected: inputs.climate === 'synthetic' }, L('Années synthétiques d’étude', 'Synthetic teaching years')),
        h('option', { value: 'csv', selected: inputs.climate === 'csv' }, L('Fichiers CSV conventionnels locaux', 'Local conventional CSV files'))),
      inputs.climate === 'csv' ? h('div.files', fileInput('bc', 'Th-BC'), shell || (custom && false) ? null : fileInput('d', 'Th-D'),
        h('small', L('Fichiers bruts de 8 760 heures pour la zone déclarée. Ils ne quittent pas cet appareil.', 'Raw 8,760-hour files for the declared zone. They never leave this device.'))) : null,
      h('small#site')))
  }
  blocks.push(h('div#refBox'), h('div#exports'), h('p#status', { role: 'status' }), h('p#error', { role: 'alert' }))
  root.replaceChildren(...blocks)
  renderRunBits()
}

function identity(run) {
  const inputs = run.inputs
  if (inputs.example === 'custom') return 'JSON · ' + run.house.id
  const house = houses().find(([key]) => key === inputs.example)[1]
  const system = run.shell ? '' : ' · ' + systems()[inputs.system][0]
  return house + system + ' · U ' + n(inputs.wall, 2) + ' / ' + n(inputs.roof, 2) + ' / ' + n(inputs.glass, 2)
}

/** Parts of the panel that follow the run rather than the controls. */
export function renderRunBits() {
  if (!el('refBox')) return
  const run = state.run, reference = state.reference
  try { el('site').textContent = siteText(declare(state.inputs).site) } catch { el('site').textContent = '' }
  const box = [h('h3', L('Comparer', 'Compare'))]
  if (reference) {
    const notes = run && reference !== run ? compare(reference.report, run.report).notes : []
    box.push(h('p.refLine', h('i'), L('Référence · ', 'Reference · ') + identity(reference)),
      reference === run ? h('small', L('Changez un réglage : chaque vue affichera l’écart avec cette référence.', 'Change a setting: every view will show the difference from this reference.')) : null,
      ...notes.map(note => h('small.warn', note)),
      h('div.row', h('button', { type: 'button', disabled: !run || reference === run, onclick: pin }, L('Remplacer par l’actuelle', 'Replace with current')),
        h('button', { type: 'button', onclick: unpin }, L('Retirer', 'Unpin'))))
  } else {
    box.push(h('button.primary', { type: 'button', disabled: !run, onclick: pin }, L('Épingler comme référence', 'Pin as reference')),
      h('small', L('Épinglez, puis changez une seule chose.', 'Pin, then change one thing.')))
  }
  if (reference) box.push(h('button.link', { type: 'button', onclick: () => setView('compare') }, L('Comparer les variantes →', 'Compare designs →')))
  el('refBox').replaceChildren(...box.filter(item => item != null))
  el('exports').replaceChildren(h('h3', L('Enregistrer', 'Save')), h('div.row',
    h('button', { type: 'button', onclick: () => { try { download('house', declare(state.inputs)) } catch (error) { state.error = error.message; renderStatus() } } }, L('Déclaration', 'Declaration')),
    h('button', { type: 'button', disabled: !run, onclick: () => download('annual-study', {
      house: run.house, report: run.report,
      ...(reference && reference !== run ? { reference: { house: reference.house, report: reference.report }, changes: compare(reference.report, run.report) } : {}) }) },
    L('Rapport annuel', 'Annual report')),
    h('button', { type: 'button', disabled: !run || !observation(), onclick: () => download('utc-hour-' + state.hour, {
      study: run.report.id, climate: run.report.climate, ...observation() }) }, L('Heure choisie', 'Selected hour'))),
  h('small', L('Les exports gardent les valeurs non arrondies et omettent les fichiers météo.', 'Exports keep unrounded values and omit the weather files.')))
  renderStatus()
}

export function renderStatus() {
  if (!el('status')) return
  el('error').textContent = state.error
  el('status').textContent = state.error ? '' : state.busy
    ? L('Calcul de l’année', 'Running the year') + (state.phase ? ' · ' + state.phase : '') + ' · ' + Math.round(100 * state.progress) + ' %'
    : state.run ? L('Année calculée. Les réglages relancent le calcul.', 'Year computed. Any setting reruns it.') : ''
  const pulse = el('pulse')
  pulse.dataset.busy = String(state.busy)
  pulse.firstChild.style.width = (state.busy ? Math.max(4, 100 * state.progress) : 0) + '%'
}
on('progress', renderStatus)
on('error', renderStatus)
