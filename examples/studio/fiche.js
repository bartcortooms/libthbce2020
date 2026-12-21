// The house as a one-page description. Every line says the thing in a word, then the value the calculation
// uses, and is changed in place: the options open under the line, each with its value and, once the page has
// calculated it in the background, what it would do to the three figures.
import { h, clamp } from './dom.js'
import { L, n, lower, language } from './i18n.js'
import { state, change, undo, want, runOf, failureOf } from './store.js'
import { declare, defaults, houses, systems, systemKeys, isDrawn, isSection, siteText, siteOfDeclaration } from './model.js'
import { zones, climates, cityOf, stationOf, figuresOf } from './weather.js'
import { climateNames } from './climates.js'
import { steps, inertiaNames, changesBetween, relevant, withGlass } from './changes.js'
import { indicators, shownKeys } from './indicators.js'
import { pair, move } from './parts.js'
import { effect } from './effect.js'

const uUnit = 'W/(m²·K)', q4Unit = 'm³/(h·m²)'
const equal = (a, b) => typeof a === 'number' ? Math.abs(a - b) < 1e-9 : a === b

/** What choosing another house brings with it: its equipment and its large window. */
function houseOption(inputs, example) {
  const system = isDrawn(example) ? 'electric' : example === 'rectangle' && isDrawn(inputs.example)
    ? (state.start.example === 'rectangle' ? state.start.system : defaults.system) : inputs.system
  return { example, system, bay: inputs.example === example ? inputs.bay : defaults.bay }
}

const openings = () => [[20, 20, L('entrebâillées', 'tilted')], [40, 40, L('coulissantes', 'sliding')],
  [40, 80, L('baie coulissante, autres battantes', 'sliding bay, other casements')], [80, 80, L('battantes', 'casements')]]

/**
 * The lines for a house: { id, keys, label, word, value, options: [{ patch, name, value }], exact: [{ key, label, min, max, step, unit }], note }.
 * `keys` are the inputs a line owns. A line with neither options nor exact values only states a fact.
 */
export function lines(inputs) {
  const type = inputs.example, custom = type === 'custom', shell = type === 'shell', drawn = isDrawn(type), section = isSection(type)
  const named = steps()
  const stepped = (key, label, symbol, unit, exact, note) => ({ id: key, keys: [key], label,
    word: named[key].find(([value]) => equal(value, inputs[key]))?.[1] ?? L('sur mesure', 'custom'),
    value: symbol + ' = ' + n(inputs[key], 2) + ' ' + unit, note,
    options: named[key].map(([value, name]) => ({ patch: { [key]: value }, name, value: symbol + ' = ' + n(value, 2) + ' ' + unit })),
    exact: [{ key, label: symbol, unit, ...exact }] })
  // The shutter stays the same behind another glazing: the closed value follows, and is shown beside the bare one.
  const shutters = relevant('protectedU', inputs), behind = value => shutters ? L(' · volet fermé ', ' · shutter closed ') + n(value, 2) : ''
  const glazing = line => ({ ...line, value: line.value + behind(inputs.protectedU), options: line.options.map(option => {
    const patch = withGlass(inputs, option.patch.glass, state.start)
    return { ...option, patch, more: shutters ? L('volet fermé : ', 'shutter closed: ') + n(patch.protectedU, 2) : '' }
  }) })
  const groups = []

  const where = []
  if (!custom) {
    const station = stationOf(inputs.zone)
    where.push({ id: 'zone', keys: ['zone'], label: L('Lieu', 'Place'), word: cityOf(inputs.zone), value: L(`zone ${inputs.zone} · station Météo-France, ${station.altitude} m`, `zone ${inputs.zone} · Météo-France station, ${station.altitude} m`),
      options: zones.map(zone => ({ patch: { zone }, name: cityOf(zone), value: L('zone ', 'zone ') + zone })),
      note: L('Une ville par zone climatique de la RE2020, à la station météo de référence de la zone. Les plafonds changent avec le lieu.', 'One town per RE2020 climate zone, at the reference weather station of the zone. The ceilings change with the place.') })
  }
  if (inputs.climate === 'csv') where.push({ id: 'climate', keys: ['climate'], label: L('Météo', 'Weather'), word: L('vos fichiers', 'your files'),
    value: ['bc', 'd'].map(mode => inputs.files?.[mode]?.name).filter(Boolean).join(' · ') || L('à choisir', 'to be chosen'), file: true })
  else {
    const names = climateNames(), zone = custom ? undefined : inputs.zone
    const facts = key => { const figures = zone && figuresOf(zone, key); return figures ? L(`moyenne ${n(figures.meanC, 1)} °C, canicule à ${n(figures.heatwaveMaxC, 1)} °C`, `mean ${n(figures.meanC, 1)} °C, heatwave at ${n(figures.heatwaveMaxC, 1)} °C`) : names[key].split(' · ')[1] ?? '' }
    const capped = zone && figuresOf(zone, inputs.future).cappedHours?.heatwave.hot
    where.push({ id: 'future', keys: ['future'], label: L('Climat', 'Climate'), word: lower(names[inputs.future].split(' · ')[0]).replace(/^france/, 'France'), value: facts(inputs.future),
      options: climates.map(key => ({ patch: { future: key }, name: names[key].split(' · ')[0], value: names[key].split(' · ')[1], more: zone ? facts(key) : '' })),
      note: L('Un climat futur montre une sensibilité. Les plafonds restent ceux d’aujourd’hui.', 'A future climate shows a sensitivity. The ceilings remain today’s.') +
        // The method accepts outdoor air up to 50 °C: hotter published hours are computed at that limit.
        (capped ? L(` Ici, ${capped} h de canicule sont calculées à 50 °C, limite de la méthode.`, ` Here, ${capped} h of the heatwave are computed at 50 °C, the method’s limit.`) : '') })
  }
  groups.push([L('Où et quand', 'Where and when'), where])

  if (custom) {
    let site = ''
    try { site = siteText(siteOfDeclaration(declare(inputs))) } catch { /* the error is shown under the title */ }
    groups.push([L('Le bâti', 'The building'), [{ id: 'json', keys: ['example', 'json'], label: L('Déclaration', 'Declaration'), word: L('votre fichier', 'your file'), value: site, file: true }]])
    return groups
  }

  const catalogue = houses()
  const [, name, about] = catalogue.find(([id]) => id === type)
  const building = [{ id: 'example', keys: ['example'], label: L('Type de maison', 'House type'), word: lower(name), value: about,
    options: catalogue.filter(([id]) => id !== 'custom').map(([id, title, text]) => ({ patch: houseOption(inputs, id), name: title, value: text })), list: true,
    note: L('Votre propre maison s’ouvre depuis « Ouvrir · Enregistrer », en haut de la page.', 'Your own house opens from “Open · Save”, at the top of the page.') }]
  if (!drawn) building.push({ id: 'width', keys: ['width'], label: L('Forme', 'Shape'), word: n(inputs.width, 1) + ' × ' + n(80 / inputs.width, 1) + ' m', value: L('80 m² au sol, largeur au sud × profondeur', '80 m² on the ground, south width × depth'),
    options: [6, 8, 10, 13, 16].map(width => ({ patch: { width }, name: n(width, 1) + ' × ' + n(80 / width, 1) + ' m', value: width < 80 / width ? L('étroite au sud', 'narrow to the south') : width < 10 ? L('presque carrée', 'almost square') : L('large au sud', 'wide to the south') })),
    exact: [{ key: 'width', label: L('Largeur', 'Width'), unit: 'm', min: 6, max: 16, step: 0.5, digits: 1 }] })
  if (type === 'drawing') building.push({ id: 'turn', keys: ['turn'], label: L('Rotation du plan', 'Rotation of the plan'), word: inputs.turn + '°', value: L('sens horaire', 'clockwise'),
    options: [0, 90, 180, 270].map(turn => ({ patch: { turn }, name: turn + '°', value: '' })) })
  building.push(stepped('wall', L('Isolation des murs', 'Wall insulation'), 'U', uUnit, { min: 0.08, max: 0.6, step: 0.01 }),
    stepped('roof', type === 'attic' ? L('Isolation du plafond', 'Ceiling insulation') : L('Isolation de la toiture', 'Roof insulation'), 'U', uUnit, { min: 0.06, max: 0.5, step: 0.01 }),
    glazing(stepped('glass', L('Vitrage', 'Glazing'), 'Uw', uUnit, { min: 0.7, max: 3, step: 0.05 })))
  if (shutters) building.push({ id: 'protectedU', keys: ['protectedU'], label: L('Vitrage, volet fermé', 'Glazing, shutter closed'),
    word: inputs.protectedU > inputs.glass ? L('volet moins isolant que la vitre nue', 'shutter worse than the bare window') : L('volet qui isole la nuit', 'shutter that insulates at night'),
    value: 'Uw = ' + n(inputs.protectedU, 2) + ' ' + uUnit, exact: [{ key: 'protectedU', label: L('Uw volet fermé', 'Uw shutter closed'), unit: uUnit, min: 0.6, max: 3, step: 0.02 }] })
  building.push({ id: 'bay', keys: ['bay'], label: drawn ? L('Baie du séjour', 'Living-room window') : L('Grande baie au sud', 'Large south window'), word: n(inputs.bay, 1) + ' m²',
    value: drawn ? '' : L(`${n(inputs.bay + 9.5, 1)} m² de fenêtres en tout`, `${n(inputs.bay + 9.5, 1)} m² of windows in all`),
    options: (section ? [3, 6, 8.5, 10] : [3, 6, 8.5, 12, 16]).map(bay => ({ patch: { bay }, name: n(bay, 1) + ' m²', value: '' })),
    exact: [{ key: 'bay', label: L('Surface', 'Area'), unit: 'm²', min: 1, max: section ? 10 : 16, step: 0.5, digits: 1 }] })
  const { open, side } = inputs
  building.push(drawn
    ? { id: 'open', keys: ['open'], label: L('Ouverture des fenêtres', 'How the windows open'), word: n(open, 0) + ' %', value: L('surface libre une fois ouverte', 'free area once open'),
        options: [20, 40, 80].map(value => ({ patch: { open: value }, name: openings().find(([bay, rest]) => bay === value && rest === value)[2], value: L('ratio ', 'ratio ') + value + ' %' })),
        exact: [{ key: 'open', label: L('Ratio d’ouverture', 'Opening ratio'), unit: '%', min: 0, max: 100, step: 5, digits: 0 }] }
    : { id: 'open', keys: ['open', 'side'], label: L('Ouverture des fenêtres', 'How the windows open'), word: openings().find(([bay, rest]) => bay === open && rest === side)?.[2] ?? L('sur mesure', 'custom'),
        value: L(`surface libre : baie ${n(open, 0)} %, autres ${n(side, 0)} %`, `free area: bay ${n(open, 0)}%, others ${n(side, 0)}%`),
        options: openings().map(([bay, rest, title]) => ({ patch: { open: bay, side: rest }, name: title, value: bay === rest ? bay + ' %' : bay + ' % · ' + rest + ' %' })),
        exact: [{ key: 'open', label: L('Baie sud', 'South bay'), unit: '%', min: 0, max: 100, step: 5, digits: 0 }, { key: 'side', label: L('Autres', 'Others'), unit: '%', min: 0, max: 100, step: 5, digits: 0 }] })
  building.push(stepped('q4', L('Étanchéité à l’air', 'Airtightness'), 'Q4Pa-surf', q4Unit, { min: 0.1, max: 1.7, step: 0.05 }),
    { id: 'inertia', keys: ['inertia'], label: L('Poids de la construction', 'Weight of the construction'), word: inertiaNames()[inputs.inertia - 1], value: L(`classe d’inertie quotidienne ${inputs.inertia} sur 5`, `daily inertia class ${inputs.inertia} of 5`),
      options: inertiaNames().map((title, index) => ({ patch: { inertia: index + 1 }, name: title, value: L(`classe ${index + 1}`, `class ${index + 1}`) })) })
  groups.push([L('Le bâti', 'The building'), building])

  const kit = systems()
  if (shell) groups.push([L('Le permis', 'The permit'), [{ id: 'filing', keys: ['filing'], label: L('Dépôt du permis', 'Permit filing'), word: inputs.filing || L('sans date', 'no date'),
    value: inputs.filing ? L('fixe l’édition du plafond', 'selects the edition of the ceiling') : L('sans date, pas de plafond', 'no date, no ceiling'), date: true }]])
  else groups.push([L('Les équipements', 'The equipment'), [drawn
    ? { id: 'system', keys: ['system'], label: L('Chauffage et eau chaude', 'Heating and hot water'), word: lower(kit.electric[0]), value: L('fixe pour les maisons dessinées', 'fixed for the drawn houses') }
    : { id: 'system', keys: ['system'], label: L('Chauffage, eau chaude, ventilation', 'Heating, hot water, ventilation'), word: lower(kit[inputs.system][0]), value: kit[inputs.system][1], long: true, list: true,
        options: systemKeys.map(key => ({ patch: { system: key }, name: kit[key][0], value: kit[key][1] })) }]])
  return groups
}

let openLine
export const openFiche = id => { openLine = id }
const applied = (inputs, patch) => ({ ...inputs, ...patch })
const chosen = (inputs, patch) => Object.entries(patch).every(([key, value]) => equal(inputs[key], value))

/** What an option would do to the figures, measured from the house as it is. */
function preview(option) {
  const base = runOf(state.inputs), target = applied(state.inputs, option.patch)
  if (failureOf(target)) return L('non calculable', 'cannot be computed')
  const run = runOf(target)
  if (!run || !base) return L('calcul…', 'calculating…')
  const meta = indicators()
  return shownKeys(run).map(key => [key, pair(base, run, key)]).filter(item => item[1]).map(([key, item]) =>
    h('span', meta[key].short + ' ', move(item.delta, meta[key].digits)))
}

// A typed value is brought to the nearest one the line accepts. The page says so once, under the field.
let rounded
function exactField({ key, label, unit, min, max, step, digits = 2 }, id) {
  const said = h('small', { role: 'status' }, rounded?.key === key && rounded.value === state.inputs[key] ? L('Retenu : ', 'Taken as: ') + n(rounded.value, digits) : '')
  const input = h('input', { type: 'number', min, max, step, value: state.inputs[key], inputMode: 'decimal', 'data-focus': 'exact-' + key,
    'aria-label': label + ' (' + unit + ')', onchange: () => {
      const typed = input.valueAsNumber
      if (!Number.isFinite(typed)) { input.value = state.inputs[key]; return }
      const value = Number((min + Math.round((clamp(typed, min, max) - min) / step) * step).toFixed(4))
      input.value = value
      rounded = value === typed ? undefined : { key, value }
      said.textContent = rounded ? L('Retenu : ', 'Taken as: ') + n(value, digits) : ''
      change(key === 'glass' ? withGlass(state.inputs, value, state.start) : { [key]: value }, id)
    } })
  return h('label.exact', h('span', label), input, h('span', unit), h('small', L(`de ${n(min, digits)} à ${n(max, digits)}`, `from ${n(min, digits)} to ${n(max, digits)}`)), said)
}

function editor(line) {
  const seen = line.options && h('div.options' + (line.list ? '.list' : ''), { role: 'group', 'aria-label': line.label }, line.options.map((option, index) => {
    const on = chosen(state.inputs, option.patch), origin = !on && chosen(state.start, option.patch)
    return h('button', { type: 'button', 'aria-pressed': String(on), 'data-focus': line.id + '-' + index, onclick: () => change(option.patch, line.id) },
      h('strong', option.name), option.value ? h('small', option.value) : null, option.more ? h('small', option.more) : null,
      h('small.would', on ? L('actuel', 'current') : [preview(option), origin ? h('span', L('(départ)', '(start)')) : null]))
  }))
  const date = line.date && h('label.exact', h('span', L('Date', 'Date')), h('input', { type: 'date', min: '2022-01-01', value: state.inputs.filing, 'data-focus': 'filing',
    onchange: event => change({ filing: event.target.value }, 'filing') }))
  return h('div.editor', seen, line.exact || date ? h('div.exactRow', line.exact ? h('span', L('Valeur exacte', 'Exact value')) : null, (line.exact ?? []).map(item => exactField(item, line.id)), date) : null, line.note ? h('p.small', line.note) : null)
}

/** Ask for the options of the open line, nearest to the present house first. */
export function foresee() {
  const line = lines(state.inputs).flatMap(group => group[1]).find(item => item.id === openLine)
  want(line?.options ? line.options.filter(option => !chosen(state.inputs, option.patch)).map(option => applied(state.inputs, option.patch)) : [], 'options')
}

export function fiche(redraw, files) {
  const before = new Map(lines(state.start).flatMap(group => group[1]).map(line => [line.id, line]))
  const moved = changesBetween(state.start, state.inputs)
  const draw = line => {
    // A line can change because another one did: the closed U with the glazing, the equipment with the house. It is
    // marked, and taken back where the change was made.
    const mine = moved.filter(item => line.keys.includes(item.key))
    const changed = mine.length > 0 || moved.some(item => line.keys.some(key => key in item.back && state.start[key] !== state.inputs[key]))
    const was = changed ? before.get(line.id) : undefined, open = openLine === line.id
    const toggle = () => { openLine = open ? undefined : line.id; foresee(); redraw() }
    const editable = line.options || line.exact || line.date
    return h('li.entry', { id: 'line-' + line.id, 'data-changed': String(changed), 'data-open': String(open) },
      h('span.acts', mine.length ? h('button.link', { type: 'button', 'data-focus': 'undo-' + line.id, 'aria-label': L('Annuler : ', 'Undo: ') + line.label,
        onclick: () => undo(Object.assign({}, ...mine.map(item => item.back))) }, L('annuler', 'undo')) : null,
      line.file ? h('button.link', { type: 'button', onclick: files }, L('ouvrir', 'open')) : editable ? h('button.link', { type: 'button', 'aria-expanded': String(open), 'data-focus': 'line-' + line.id,
        'aria-label': (open ? L('Fermer : ', 'Close: ') : L('Changer : ', 'Change: ')) + line.label, onclick: toggle }, open ? L('fermer', 'close') : L('changer', 'change')) : null),
      h('span.label', line.label),
      h('span.word', line.word, was && was.word !== line.word ? [' ', h('s', was.word)] : null),
      h('span.value', line.value, was && was.value !== line.value && !line.long ? [' ', h('s', was.value)] : null),
      open && editable ? editor(line) : null,
      state.last?.place === line.id ? effect() : null)
  }
  return h('div.fiche', { lang: language() }, lines(state.inputs).map(([title, items]) => items.length ? [h('h3', title), h('ul', items.map(draw))] : null))
}
