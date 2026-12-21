// The house on the right: every control reruns the year a moment after it changes.
import { h, el, download } from './dom.js'
import { L, n, rich } from './i18n.js'
import { state, emit, setInput, setInputs, setReference, runNow, pin } from './store.js'
import { compare } from '../../dist/index.js'
import { declare, defaults, houses, systems, systemKeys, shutterSystems, isDrawn, isSection, siteText, siteOfDeclaration } from './model.js'
import { renderStatus } from './chrome.js'
import { zones, climates, cityOf, stationOf, figuresOf } from './weather.js'
import { climateNames } from './climates.js'
import { rseeField, rseeVerdict } from './rsee.js'

// Named steps by default. The same controls as physical quantities are one click away, at any level.
let fine = false
const uUnit = 'W/(m²·K)'

const inertiaNames = () => [L('très légère', 'very light'), L('légère', 'light'), L('moyenne', 'medium'), L('lourde', 'heavy'), L('très lourde', 'very heavy')]

function slider(key, label, { min, max, step, unit = '', digits = 2, term, show, hint, real }) {
  const value = state.inputs[key]
  const output = h('output', show ? show(value) : n(value, digits) + (unit ? ' ' + unit : ''))
  const range = h('input', { type: 'range', min, max, step, value, id: 'in-' + key, 'aria-describedby': hint ? 'hint-' + key : undefined,
    oninput: event => {
      const next = event.target.valueAsNumber
      output.textContent = show ? show(next) : n(next, digits) + (unit ? ' ' + unit : '')
      if (real) actual.textContent = real(next)
      row.dataset.changed = String(next !== defaults[key])
      setInput(key, next)
    } })
  const actual = real ? h('small.real', real(value)) : null
  const row = h('div.control', { 'data-changed': String(value !== defaults[key]) },
    h('label', { for: 'in-' + key }, term ? h('button.term', { type: 'button', 'data-term': term }, label) : label),
    output, range, actual, hint ? h('small', { id: 'hint-' + key }, hint) : null)
  return row
}

/** A few named steps in place of a physical quantity. The value the calculation uses is printed under the choice. */
function choice(key, label, options, real) {
  const value = state.inputs[key]
  const known = options.some(([step]) => Math.abs(step - value) < 1e-9)
  return h('div.control.choice', { 'data-changed': String(value !== defaults[key]) },
    h('label', label),
    h('div.segment', { role: 'group', 'aria-label': label }, options.map(([step, name]) =>
      h('button', { type: 'button', title: real(step), 'aria-pressed': String(Math.abs(step - value) < 1e-9), onclick: () => { setInput(key, step); renderPanel() } }, name)),
    known ? null : h('button', { type: 'button', 'aria-pressed': 'true', disabled: true }, L('sur mesure', 'custom'))),
    h('small.real', real(value)))
}

/** How the windows open, as the method's conventional opening ratios (Annexe III, Table 44): free area over window area. */
function opening() {
  const kinds = [[20, 20, L('entrebâillées', 'tilted')], [40, 40, L('coulissantes', 'sliding')], [40, 80, L('baie coulissante, autres battantes', 'sliding bay, casements')], [80, 80, L('battantes', 'casements')]]
  const { open, side } = state.inputs, label = L('Ouverture des fenêtres', 'How the windows open')
  const known = kinds.some(([bay, rest]) => bay === open && rest === side)
  return h('div.control.choice.stack', { 'data-changed': String(open !== defaults.open || side !== defaults.side) },
    h('label', label),
    h('div.segment', { role: 'group', 'aria-label': label }, kinds.map(([bay, rest, name]) =>
      h('button', { type: 'button', 'aria-pressed': String(bay === open && rest === side), onclick: () => { setInputs({ open: bay, side: rest }); renderPanel() } }, name)),
    known ? null : h('button', { type: 'button', 'aria-pressed': 'true', disabled: true }, L('sur mesure', 'custom'))),
    h('small.real', L(`Ratio d’ouverture : baie sud ${n(open, 0)} %, autres fenêtres ${n(side, 0)} %`, `Opening ratio: south window ${n(open, 0)}%, other windows ${n(side, 0)}%`)))
}

export function renderPanel() {
  const root = el('panel')
  const inputs = state.inputs
  const type = inputs.example
  const custom = type === 'custom', shell = type === 'shell', drawn = isDrawn(type), section = isSection(type)
  const catalogue = systems()
  const precise = state.level > 1 || fine

  const houseSelect = h('select', { id: 'in-example', onchange: event => {
    const next = event.target.value
    const patch = { example: next }
    // Keep a declaration already being edited.
    if (next === 'custom' && !inputs.json) {
      try { patch.json = JSON.stringify(declare({ ...inputs, example: inputs.example === 'custom' ? 'rectangle' : inputs.example }), null, 2) } catch { patch.json = '' }
    }
    if (isDrawn(next)) patch.system = 'electric'
    patch.bay = defaults.bay
    setInputs(patch)
    renderPanel()
  } }, houses().filter(([value]) => precise || value === type || (value !== 'shell' && value !== 'custom'))
    .map(([value, label, note]) => h('option', { value, selected: value === type }, label + ' · ' + note)))

  const reset = () => {
    state.lesson = undefined
    fine = false
    setReference(undefined)
    setInputs({ ...defaults }, true)
  }
  const blocks = [h('div.pHead', h('h2', L('Modifier la maison', 'Change the house')),
    h('button.link', { type: 'button', onclick: reset }, L('Tout réinitialiser', 'Reset everything')),
    h('button.ghost.pClose', { type: 'button', onclick: () => { document.body.dataset.panel = '' } }, L('Voir le résultat', 'See the result'))),
  // Two ways to set the same house. The Method level always shows the physical values.
  state.level === 1 ? h('div.field.mode', h('span', { id: 'mode-label' }, L('Réglages', 'Settings')),
    h('div.segment.small', { role: 'group', 'aria-labelledby': 'mode-label' }, [[false, L('Simples', 'Simple')], [true, L('Valeurs physiques', 'Physical values')]].map(([value, label]) =>
      h('button', { type: 'button', 'aria-pressed': String(fine === value), onclick: () => { fine = value; renderPanel() } }, label)))) : null,
  h('div.field', h('label', { for: 'in-example' }, L('Maison', 'House')), houseSelect)].filter(Boolean)
  if (!custom) {
    const station = stationOf(inputs.zone)
    blocks.push(h('div.field', h('label', { for: 'in-zone' }, L('Lieu', 'Place')),
      h('select', { id: 'in-zone', onchange: event => { setInput('zone', event.target.value); renderPanel() } },
        zones.map(zone => h('option', { value: zone, selected: zone === inputs.zone }, cityOf(zone) + ' · ' + L('zone ', 'zone ') + zone))),
      h('small.real', L('Station Météo-France ' + station.station + ', ' + station.altitude + ' m', 'Météo-France station ' + station.station + ', ' + station.altitude + ' m') +
        (inputs.climate === 'csv' ? L(' · vos fichiers météo', ' · your weather files') : ''))))
    if (inputs.climate !== 'csv') {
      const figures = figuresOf(inputs.zone, inputs.future), names = climateNames()
      blocks.push(h('div.field', h('label', { for: 'in-future' }, h('button.term', { type: 'button', 'data-term': 'tracc' }, L('Climat', 'Climate'))),
        h('select', { id: 'in-future', onchange: event => { setInput('future', event.target.value); renderPanel() } },
          climates.map(key => h('option', { value: key, selected: key === inputs.future }, names[key]))),
        h('small.real', L(`Moyenne annuelle ${n(figures.meanC, 1)} °C · maximum ${n(figures.heatwaveMaxC, 1)} °C pendant la canicule`,
          `Annual mean ${n(figures.meanC, 1)} °C · peak ${n(figures.heatwaveMaxC, 1)} °C during the heatwave`) +
          // The method accepts outdoor air up to 50 °C: hotter published hours are computed at that limit.
          (figures.cappedHours?.heatwave.hot ? L(`, dont ${figures.cappedHours.heatwave.hot} h calculées à 50 °C, limite de la méthode`, `, of which ${figures.cappedHours.heatwave.hot} h computed at 50 °C, the method’s limit`) : ''))))
    }
  }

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
      area, h('small', L('Les fichiers restent sur cet appareil. Le calcul reprend une seconde après la dernière frappe.', 'Files stay on this device. The run restarts a second after your last keystroke.'))),
    rseeField(area))
  } else {
    if (!shell) {
      blocks.push(h('div.field', h('label', { for: 'in-system' }, L('Équipements', 'Equipment')),
        h('select', { id: 'in-system', disabled: drawn, onchange: event => { setInput('system', event.target.value); renderPanel() } },
          systemKeys.map(key => h('option', { value: key, selected: key === inputs.system }, catalogue[key][0]))),
        h('small', drawn ? L('Les maisons dessinées gardent les panneaux électriques.', 'Drawn houses keep the electric panels.') : catalogue[inputs.system][1]),
        // A package stands for a whole declaration: say where every declared value can be read.
        h('small.real', h('button.link', { type: 'button', onclick: () => download('house', declare(state.inputs)) }, L('Télécharger toutes les valeurs déclarées (JSON)', 'Download every declared value (JSON)')))))
    } else {
      blocks.push(h('div.field', h('label', { for: 'in-filing' }, L('Date de dépôt du permis · facultatif', 'Permit filing date · optional')),
        h('input', { id: 'in-filing', type: 'date', min: '2022-01-01', value: inputs.filing, onchange: event => setInput('filing', event.target.value) }),
        h('small', rich(L('Une date fixe l’édition du [[bbiomax|Bbio_max]]. Sans date, seuls les besoins sont calculés.', 'A date selects the [[bbiomax|Bbio_max]] edition. Without one, only the needs are computed.')))))
    }

    const u = value => 'U = ' + n(value, 2) + ' ' + uUnit
    const inertiaClass = L('Classe d’inertie quotidienne', 'Daily inertia class')
    if (!precise) {
      blocks.push(h('h3', L('Isolation et construction', 'Insulation and construction')),
        choice('wall', L('Isolation des murs', 'Wall insulation'), [[0.36, L('faible', 'low')], [0.22, L('courante', 'usual')], [0.15, L('renforcée', 'high')], [0.1, L('très forte', 'very high')]], u),
        choice('roof', type === 'attic' ? L('Isolation du plafond', 'Ceiling insulation') : L('Isolation de la toiture', 'Roof insulation'), [[0.2, L('faible', 'low')], [0.11, L('courante', 'usual')], [0.08, L('renforcée', 'high')], [0.06, L('très forte', 'very high')]], u),
        choice('glass', L('Vitrage', 'Glazing'), [[1.8, L('double ancien', 'older double')], [1.25, L('double', 'double')], [0.9, L('triple', 'triple')]], value => 'Uw = ' + n(value, 2) + ' ' + uUnit),
        choice('q4', L('Étanchéité à l’air', 'Airtightness'), [[1, L('ordinaire', 'ordinary')], [0.5, L('soignée', 'careful')], [0.3, L('très soignée', 'very careful')]], value => 'Q4Pa-surf = ' + n(value, 2) + ' m³/(h·m²)'),
        slider('inertia', L('Poids de la construction', 'Weight of the construction'), { min: 1, max: 5, step: 1, term: 'inertia',
          show: value => inertiaNames()[value - 1], real: value => inertiaClass.toLowerCase() + ' ' + value + L(' sur 5', ' of 5') }),
        h('h3', L('Forme et fenêtres', 'Shape and windows')))
      if (!drawn) blocks.push(slider('width', L('Largeur de la maison', 'Width of the house'), { min: 6, max: 16, step: 0.5, unit: 'm', digits: 1,
        show: value => n(value, 1) + ' × ' + n(80 / value, 2) + ' m' }))
      blocks.push(slider('bay', drawn ? L('Baie du séjour', 'Living-room window') : L('Grande baie au sud', 'Large south window'), { min: 1, max: section ? 10 : 16, step: 0.5, unit: 'm²', digits: 1 }),
        drawn ? slider('open', L('Ouverture maximale des fenêtres', 'Maximum window opening'), { min: 0, max: 100, step: 5, unit: '%', digits: 0, hint: L('Surface libre une fois ouverte, en part de la fenêtre.', 'Free area once open, as a share of the window.') }) : opening())
    } else {
      blocks.push(h('h3', L('Enveloppe', 'Envelope')),
        slider('wall', L('U des murs', 'Wall U'), { min: 0.08, max: 0.6, step: 0.01, unit: 'W/(m²·K)', term: 'u' }),
        slider('roof', type === 'attic' ? L('U du plafond', 'Ceiling U') : L('U de la toiture', 'Roof U'), { min: 0.06, max: 0.5, step: 0.01, unit: 'W/(m²·K)' }),
        slider('glass', L('Uw des fenêtres', 'Window Uw'), { min: 0.7, max: 3, step: 0.05, unit: 'W/(m²·K)' }))
      if (type === 'rectangle' && shutterSystems.includes(inputs.system))
        blocks.push(slider('protectedU', L('Uw volet fermé', 'Uw with shutter closed'), { min: 0.6, max: 3, step: 0.02, unit: 'W/(m²·K)',
          hint: inputs.protectedU > inputs.glass ? L('Supérieur au U nu : fermer le volet augmentera les pertes.', 'Above the bare U: closing the shutter will raise losses.') : undefined }))
      blocks.push(
        slider('q4', L('Perméabilité à l’air', 'Air permeability'), { min: 0.1, max: 1.7, step: 0.05, unit: 'm³/(h·m²)', term: 'q4' }),
        slider('inertia', inertiaClass, { min: 1, max: 5, step: 1, term: 'inertia', show: value => value + ' / 5 · ' + inertiaNames()[value - 1] }),
        h('h3', L('Forme et baies', 'Shape and windows')))
      if (!drawn) blocks.push(slider('width', L('Largeur du plan', 'Plan width'), { min: 6, max: 16, step: 0.5, unit: 'm', digits: 1,
        show: value => n(value, 1) + ' × ' + n(80 / value, 2) + ' m', hint: L('La surface intérieure reste de 80 m².', 'Interior floor area stays at 80 m².') }))
      blocks.push(slider('bay', drawn ? L('Baie du séjour', 'Living-room bay') : L('Baie sud', 'South bay'), { min: 1, max: section ? 10 : 16, step: 0.5, unit: 'm²', digits: 1 }),
        slider('open', drawn ? L('Ratio d’ouverture des baies', 'Opening ratio of the windows') : L('Ratio d’ouverture de la baie sud', 'Opening ratio of the south window'), { min: 0, max: 100, step: 5, unit: '%', digits: 0 }),
        drawn ? null : slider('side', L('Ratio d’ouverture des autres fenêtres', 'Opening ratio of the other windows'), { min: 0, max: 100, step: 5, unit: '%', digits: 0 }))
    }
    if (type === 'drawing') blocks.push(h('div.field', h('label', L('Rotation du plan (sens horaire)', 'Plan rotation (clockwise)')),
      h('div.segment', [0, 90, 180, 270].map(turn => h('button', { type: 'button', 'aria-pressed': String(inputs.turn === turn),
        onclick: () => { setInput('turn', turn); renderPanel() } }, turn + '°')))))
  }

  const fileInput = (key, label) => h('label', label, h('input', { type: 'file', accept: '.csv,text/csv',
    onchange: event => { state.files[key] = event.target.files[0]; emit('inputs', key); runNow() } }),
  state.files[key] ? h('small', state.files[key].name) : null)
  if (precise) {
    blocks.push(h('h3', L('Météo', 'Weather')),
      h('div.field', h('select', { 'aria-label': L('Météo', 'Weather'), onchange: event => { setInput('climate', event.target.value); renderPanel() } },
        h('option', { value: 'open', selected: inputs.climate === 'open' }, L('Années types ouvertes fournies', 'Bundled open typical years')),
        h('option', { value: 'csv', selected: inputs.climate === 'csv' }, L('Vos fichiers CSV conventionnels', 'Your conventional CSV files'))),
      inputs.climate === 'csv' ? h('div.files', fileInput('bc', 'Th-BC'), shell || (custom && false) ? null : fileInput('d', 'Th-D'),
        h('small', L('Fichiers bruts de 8 760 heures pour la zone choisie. Ils ne quittent pas cet appareil.', 'Raw 8,760-hour files for the chosen zone. They never leave this device.'))) : null,
      h('small#site')))
  }
  blocks.push(h('div#refBox'), h('p#error', { role: 'alert' }))
  root.replaceChildren(...blocks)
  renderRunBits()
}

function identity(run) {
  const inputs = run.inputs
  if (inputs.example === 'custom') return 'JSON · ' + run.house.id
  const house = houses().find(([key]) => key === inputs.example)[1]
  const system = run.shell ? '' : ' · ' + systems()[inputs.system][0]
  return house + system + ' · U ' + n(inputs.wall, 2) + ' / ' + n(inputs.roof, 2) + ' / ' + n(inputs.glass, 2) + ' ' + uUnit
}

/** What else differs between the two runs, so a difference is not read as the effect of one change. */
function caveats(reference, run) {
  const before = reference.inputs, after = run.inputs, out = []
  const notes = compare(reference.report, run.report).notes
  const bundled = before.climate === 'open' && after.climate === 'open'
  const place = bundled && before.zone !== after.zone, climate = bundled && before.future !== after.future
  if (place || climate) {
    const where = [place ? L('à ', 'in ') + cityOf(before.zone) : '', climate ? L('sous le climat « ', 'under the climate “') + climateNames()[before.future] + L(' »', '”') : ''].filter(Boolean).join(', ')
    const what = place && climate ? L('du lieu et du climat', 'of the place and the climate') : place ? L('du lieu', 'of the place') : L('du climat', 'of the climate')
    out.push(L(`La maison de départ est calculée ${where} : les écarts incluent l’effet ${what}.`, `The starting house is computed ${where}: differences include the effect ${what}.`))
  } else if (notes.some(note => /^(Weather|Th-|Sites)/.test(note))) {
    out.push(L('La météo ou le site diffèrent entre les deux calculs : les écarts incluent leur effet.', 'Weather or site differ between the two runs: differences include their effect.'))
  }
  for (const note of notes) {
    const profiles = /^DH profiles differ \((.+) and (.+)\)/.exec(note)
    if (/^Library versions/.test(note)) out.push(L('Les deux calculs viennent de versions différentes de la bibliothèque.', 'The two runs come from different versions of the library.'))
    else if (/^Reference surfaces/.test(note)) out.push(L('Les surfaces de référence diffèrent : comparez aussi les kWh totaux, pas seulement les valeurs par m².', 'Reference floor areas differ: compare total kWh too, not only values per m².'))
    else if (profiles) out.push(L(`Les profils DH diffèrent (${profiles[1]} et ${profiles[2]}), ce qui peut aussi changer l’énergie primaire.`, `DH profiles differ (${profiles[1]} and ${profiles[2]}), which can also change primary energy.`))
    else if (/^Primary energy editions/.test(note)) out.push(L('Les coefficients d’énergie primaire ne sont pas de la même édition.', 'The primary energy factors are not from the same edition.'))
    else if (!/^(Weather|Th-|Sites)/.test(note)) out.push(note)
  }
  return out
}

/** Parts of the panel that follow the run rather than the controls. */
export function renderRunBits() {
  if (!el('refBox')) return
  const run = state.run, reference = state.reference
  const site = el('site')
  if (site) try { site.textContent = L('Site : ', 'Site: ') + siteText(siteOfDeclaration(declare(state.inputs))) } catch { site.textContent = '' }
  const box = []
  if (reference && run && reference !== run) {
    box.push(h('h3', L('Comparaison', 'Comparison')),
      h('p.refLine', h('i'), L('Les écarts Δ se mesurent depuis la maison de départ : ', 'Differences Δ are measured from the starting house: ') + identity(reference)),
      ...caveats(reference, run).map(note => h('small.caveat', note)),
      h('div.row', h('button', { type: 'button', onclick: pin }, L('Repartir de la maison actuelle', 'Start again from the current house'))))
  }
  el('refBox').replaceChildren(...box)
  rseeVerdict(run)
  renderStatus()
}
