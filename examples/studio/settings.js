// The lines of the sheet that describe the house. Each one says which houses it applies to, what a column
// holds in plain words, and the physical value the calculation uses for it.
import { compare } from '../../dist/index.js'
import { L, n, longDate } from './i18n.js'
import { declare, declared, defaults, houses, isDrawn, isExpanded, isSection, siteOfDeclaration, systemKeys, systems, shutterSystems } from './model.js'
import { cityOf, stationOf, figuresOf, zones, climates } from './weather.js'
import { climateNames } from './climates.js'

const uUnit = 'W/(m²·K)'
const near = (a, b) => Math.abs(a - b) < 1e-9
const lower = text => text[0].toLowerCase() + text.slice(1)

/** The named steps of a setting: [value, name] from worst to best. */
const steps = () => ({
  wall: [[0.36, L('faible', 'low')], [0.22, L('courante', 'usual')], [0.15, L('renforcée', 'high')], [0.1, L('très forte', 'very high')]],
  roof: [[0.2, L('faible', 'low')], [0.11, L('courante', 'usual')], [0.08, L('renforcée', 'high')], [0.06, L('très forte', 'very high')]],
  glass: [[1.8, L('double ancien', 'older double')], [1.25, L('double', 'double')], [0.9, L('triple', 'triple')]],
  q4: [[1, L('ordinaire', 'ordinary')], [0.5, L('soignée', 'careful')], [0.3, L('très soignée', 'very careful')]],
  inertia: [L('très légère', 'very light'), L('légère', 'light'), L('moyenne', 'medium'), L('lourde', 'heavy'), L('très lourde', 'very heavy')].map((name, i) => [i + 1, name])
})
const openings = () => [[20, 20, L('entrebâillées', 'tilted')], [40, 40, L('coulissantes', 'sliding')], [40, 80, L('baie coulissante, autres battantes', 'sliding bay, casements')], [80, 80, L('battantes', 'casements')]]
const rotations = () => [0, 90, 180, 270].map(turn => [turn, turn + '°'])

const custom = inputs => inputs.example === 'custom'
const parsed = inputs => { try { return declare(inputs) } catch { return undefined } }
/** The declared values of an imported study, or nothing for a house the sheet describes itself. */
const study = inputs => { const house = custom(inputs) && parsed(inputs); return house && isExpanded(house) ? house : undefined }

const measured = (key, symbol, unit) => inputs => {
  const house = custom(inputs) ? study(inputs) : undefined
  if (custom(inputs) && !house) return undefined
  const value = house ? declared(house)[key] : inputs[key]
  if (value === undefined) return undefined
  const step = steps()[key].find(([known]) => near(known, value))
  const real = symbol + ' = ' + n(value, house ? 3 : 2) + ' ' + unit
  return house ? { text: real, real: key === 'q4' ? '' : L('moyenne pondérée par la surface', 'area-weighted mean'), value }
    : { text: step?.[1] ?? L('sur mesure', 'custom'), real, value }
}

/**
 * `keys` are the controls a line sets, `term` its glossary entry. `read` gives { text, real }: the plain words, then the
 * value and unit. `options` are the choices offered as named steps, `exact` the ranges of its physical values.
 */
export const settings = () => [
  { id: 'example', keys: ['example', 'system', 'bay', 'json'], label: L('Maison', 'House'), applies: () => true,
    read: inputs => {
      const [, name, note] = houses().find(([id]) => id === inputs.example)
      const house = custom(inputs) ? parsed(inputs) : undefined
      return { text: house && isExpanded(house) ? L('étude importée', 'imported study') : lower(name), real: house && isExpanded(house) ? n(declared(house).areaM2, 0) + L(' m² habitables, enveloppe seule', ' m² living area, envelope only') : note }
    },
    options: inputs => houses().filter(([id]) => id !== 'custom').map(([id, name, note]) => ({ name, real: note + (isDrawn(id) && inputs.system !== 'electric' ? L(' · passe aux panneaux électriques', ' · switches to electric panels') : ''),
      change: { example: id, bay: defaults.bay, json: '', edits: undefined, ...(isDrawn(id) ? { system: 'electric' } : custom(inputs) ? { system: defaults.system } : {}) },
      on: inputs.example === id })) },
  { id: 'system', keys: ['system'], label: L('Équipements', 'Equipment'), applies: inputs => !custom(inputs),
    read: inputs => inputs.example === 'shell' ? { text: L('aucun', 'none'), real: L('Bbio seul : ventilation et émetteur conventionnels', 'Bbio only: conventional ventilation and emitter') }
      : { text: inputs.system === 'typical' ? L('pompe à chaleur air/eau, volets', 'air-to-water heat pump, shutters') : lower(systems()[inputs.system][0]), real: systems()[inputs.system][1] },
    options: inputs => inputs.example !== 'rectangle' ? [] : systemKeys.map(key => ({ name: systems()[key][0], real: systems()[key][1], change: { system: key }, on: inputs.system === key })),
    fixed: inputs => inputs.example === 'shell' ? L('L’enveloppe seule n’a pas d’équipement. Choisissez d’abord une maison équipée à la ligne « Maison ».', 'The shell has no equipment. Choose an equipped house on the “House” line first.')
      : L('Les maisons dessinées gardent les panneaux électriques. Pour choisir un autre équipement, prenez d’abord le plain-pied rectangulaire à la ligne « Maison ».', 'Drawn houses keep the electric panels. To choose other equipment, take the single-storey rectangle on the “House” line first.') },
  { id: 'zone', keys: ['zone'], label: L('Lieu', 'Place'), applies: () => true, term: 'zone',
    read: inputs => {
      if (custom(inputs)) {
        const site = siteOfDeclaration(parsed(inputs))
        return site ? { text: 'zone ' + (site.climateZone ?? site.zone), real: site.altitude + L(' m d’altitude', ' m altitude') + (site.department ? L(' · département ', ' · department ') + site.department : '') } : undefined
      }
      return { text: cityOf(inputs.zone), real: 'zone ' + inputs.zone + ' · station ' + stationOf(inputs.zone).station + ', ' + stationOf(inputs.zone).altitude + ' m' }
    },
    options: inputs => custom(inputs) ? [] : zones.map(zone => ({ name: cityOf(zone), real: 'zone ' + zone + ' · ' + stationOf(zone).altitude + ' m', change: { zone }, on: inputs.zone === zone })),
    fixed: () => L('Le lieu est écrit dans la déclaration.', 'The place is written in the declaration.') },
  { id: 'future', keys: ['future', 'climate'], label: L('Climat', 'Climate'), applies: () => true, term: 'tracc',
    read: inputs => {
      if (inputs.climate === 'csv') return { text: L('vos fichiers météo', 'your weather files'), real: L('Th-BC et Th-D en .csv', 'Th-BC and Th-D in .csv') }
      const [name, when] = climateNames()[inputs.future].split(' · ')
      return { text: lower(name).replace('france', 'France'), real: when }
    },
    options: inputs => climates.map(key => {
      const house = custom(inputs) ? parsed(inputs) : undefined, site = siteOfDeclaration(house)
      const zone = house ? site?.climateZone ?? site?.zone : inputs.zone
      const figures = zones.includes(zone) ? figuresOf(zone, key) : undefined
      const hot = figures?.cappedHours?.heatwave.hot
      return { name: climateNames()[key], change: { future: key, climate: 'open' }, on: inputs.climate === 'open' && inputs.future === key,
        real: figures ? L(`moyenne ${n(figures.meanC, 1)} °C · maximum ${n(figures.heatwaveMaxC, 1)} °C pendant la canicule`, `mean ${n(figures.meanC, 1)} °C · peak ${n(figures.heatwaveMaxC, 1)} °C during the heatwave`) +
          // The method accepts outdoor air up to 50 °C: hotter published hours are computed at that limit.
          (hot ? L(`, dont ${hot} h calculées à 50 °C, limite de la méthode`, `, of which ${hot} h computed at 50 °C, the method’s limit`) : '') : '' }
    }) },
  { id: 'wall', keys: ['wall'], label: L('Isolation des murs', 'Wall insulation'), term: 'u', applies: inputs => !custom(inputs) || Boolean(study(inputs)), read: measured('wall', 'U', uUnit),
    exact: [{ key: 'wall', label: L('U des murs', 'Wall U'), min: 0.08, max: 0.6, step: 0.01, unit: uUnit, digits: 2 }] },
  { id: 'roof', keys: ['roof'], label: L('Isolation du toit', 'Roof insulation'), term: 'u', applies: inputs => !custom(inputs) || Boolean(study(inputs)), read: measured('roof', 'U', uUnit),
    exact: [{ key: 'roof', label: L('U de la toiture ou du plafond', 'Roof or ceiling U'), min: 0.06, max: 0.5, step: 0.01, unit: uUnit, digits: 2 }] },
  { id: 'glass', keys: ['glass'], label: L('Vitrage', 'Glazing'), term: 'u', applies: inputs => !custom(inputs) || Boolean(study(inputs)), read: measured('glass', 'Uw', uUnit),
    exact: [{ key: 'glass', label: L('Uw des fenêtres', 'Window Uw'), min: 0.7, max: 3, step: 0.05, unit: uUnit, digits: 2 }] },
  { id: 'bay', keys: ['bay'], label: L('Grande baie', 'Large window'), applies: inputs => !custom(inputs),
    read: inputs => ({ text: n(inputs.bay, 1) + ' m²', real: isDrawn(inputs.example) ? L('baie du séjour', 'living-room window') : L('au sud, 9,5 m² sur les autres façades', 'south, 9.5 m² on the other façades') }),
    exact: [{ key: 'bay', label: L('Surface de la grande baie', 'Area of the large window'), min: 1, max: 16, step: 0.5, unit: 'm²', digits: 1 }] },
  { id: 'opening', keys: ['open', 'side'], label: L('Ouverture des fenêtres', 'How windows open'), applies: inputs => !custom(inputs),
    read: inputs => {
      const drawn = isDrawn(inputs.example), kind = openings().find(([bay, rest]) => bay === inputs.open && (drawn ? bay === rest : rest === inputs.side))
      return { text: kind?.[2] ?? L('sur mesure', 'custom'), real: drawn ? L('ratio d’ouverture ', 'opening ratio ') + n(inputs.open, 0) + ' %'
        : L(`ratio d’ouverture : baie ${n(inputs.open, 0)} %, autres ${n(inputs.side, 0)} %`, `opening ratio: large ${n(inputs.open, 0)}%, others ${n(inputs.side, 0)}%`) }
    },
    options: inputs => openings().filter(([bay, rest]) => !isDrawn(inputs.example) || bay === rest).map(([open, side, name]) => ({ name,
      real: open === side ? L(`ratio d’ouverture ${open} %`, `opening ratio ${open}%`) : L(`baie ${open} %, autres ${side} %`, `large ${open}%, others ${side}%`),
      change: { open, side }, on: inputs.open === open && (isDrawn(inputs.example) || inputs.side === side) })),
    exact: [{ key: 'open', label: L('Ratio d’ouverture de la grande baie', 'Opening ratio of the large window'), min: 0, max: 100, step: 5, unit: '%', digits: 0 },
      { key: 'side', label: L('Ratio d’ouverture des autres fenêtres', 'Opening ratio of the other windows'), min: 0, max: 100, step: 5, unit: '%', digits: 0, applies: inputs => !isDrawn(inputs.example) }] },
  { id: 'q4', keys: ['q4'], label: L('Étanchéité à l’air', 'Airtightness'), term: 'q4', applies: inputs => !custom(inputs) || Boolean(study(inputs)), read: measured('q4', 'Q4Pa-surf', 'm³/(h·m²)'),
    exact: [{ key: 'q4', label: 'Q4Pa-surf', min: 0.1, max: 1.7, step: 0.05, unit: 'm³/(h·m²)', digits: 2 }] },
  { id: 'inertia', keys: ['inertia'], label: L('Poids de la construction', 'Weight of the construction'), term: 'inertia', applies: inputs => !custom(inputs),
    read: inputs => ({ text: steps().inertia[inputs.inertia - 1][1], real: L(`classe d’inertie quotidienne ${inputs.inertia} sur 5`, `daily inertia class ${inputs.inertia} of 5`) }) },
  { id: 'width', keys: ['width'], label: L('Largeur du plan', 'Plan width'), applies: inputs => ['rectangle', 'shell'].includes(inputs.example),
    read: inputs => ({ text: n(inputs.width, 1) + ' × ' + n(80 / inputs.width, 2) + ' m', real: L('façade sud × profondeur, 80 m² intérieurs', 'south façade × depth, 80 m² inside') }),
    exact: [{ key: 'width', label: L('Longueur de la façade sud', 'Length of the south façade'), min: 6, max: 16, step: 0.5, unit: 'm', digits: 1 }] },
  { id: 'protectedU', keys: ['protectedU'], label: L('Fenêtre volet fermé', 'Window, shutter closed'), term: 'u', applies: inputs => inputs.example === 'rectangle' && shutterSystems.includes(inputs.system),
    read: inputs => ({ text: 'Uw = ' + n(inputs.protectedU, 2) + ' ' + uUnit, real: inputs.protectedU > inputs.glass ? L('supérieur au Uw nu : fermer le volet augmente les pertes', 'above the bare Uw: closing the shutter raises losses') : L('volets roulants extérieurs manuels', 'manual exterior roller shutters') }),
    exact: [{ key: 'protectedU', label: L('Uw volet fermé', 'Uw with shutter closed'), min: 0.6, max: 3, step: 0.02, unit: uUnit, digits: 2 }] },
  { id: 'turn', keys: ['turn'], label: L('Rotation du plan', 'Plan rotation'), applies: inputs => inputs.example === 'drawing',
    read: inputs => ({ text: inputs.turn + '°', real: L('sens horaire', 'clockwise') }),
    options: inputs => rotations().map(([turn, name]) => ({ name, real: L('sens horaire', 'clockwise'), change: { turn }, on: inputs.turn === turn })) },
  { id: 'filing', keys: ['filing'], label: L('Date du permis', 'Permit date'), term: 'bbiomax', applies: inputs => inputs.example === 'shell',
    read: inputs => ({ text: inputs.filing ? longDate(inputs.filing) : L('non donnée', 'not given'), real: inputs.filing ? L('fixe l’édition du plafond Bbio', 'selects the edition of the Bbio ceiling') : L('sans elle, pas de plafond Bbio', 'without it, no Bbio ceiling') }) }
].map(item => ({ options: item.exact && steps()[item.id] || item.id === 'inertia' ? stepOptions(item) : () => [], ...item }))

/** Named steps as options. On an imported study they set the share or the value that the edit applies. */
const stepOptions = item => inputs => {
  if (custom(inputs)) return studyOptions(item.id, inputs)
  const symbol = item.id === 'q4' ? 'Q4Pa-surf' : item.id === 'glass' ? 'Uw' : 'U'
  return steps()[item.id].map(([value, name]) => ({ name, change: item.id === 'glass' ? withGlass(inputs, value) : { [item.id]: value }, on: near(value, inputs[item.id]),
    real: item.id === 'inertia' ? L(`classe ${value} sur 5`, `class ${value} of 5`) : symbol + ' = ' + n(value, 2) + ' ' + item.exact[0].unit }))
}

/** Merge one more edit into those already applied to an imported study. */
export const withEdit = (inputs, key, value) => ({ edits: { ...inputs.edits, [key]: value } })

function studyOptions(key, inputs) {
  if (!study(inputs)) return []
  const original = declared(declare({ ...inputs, edits: undefined }))
  const option = (value, name, real) => ({ name, real, change: withEdit(inputs, key, value), on: inputs.edits?.[key] === value })
  if (key === 'glass') return [option(1.1, L('au plus 1,1 partout', 'at most 1.1 everywhere'), 'Uw ≤ ' + n(1.1, 1) + ' ' + uUnit), option(0.9, L('triple vitrage partout', 'triple glazing everywhere'), 'Uw ≤ ' + n(0.9, 1) + ' ' + uUnit)]
  if (key === 'q4') return steps().q4.map(([value, name]) => option(value, name, 'Q4Pa-surf = ' + n(value, 2) + ' m³/(h·m²)'))
  return [[0.65, L('35 % de pertes en moins', '35% less loss')], [1.35, L('35 % de pertes en plus', '35% more loss')]].map(([ratio, name]) =>
    option(ratio, name, original[key] === undefined ? '' : L('U moyen ', 'mean U ') + n(original[key], 3) + ' → ' + n(original[key] * ratio, 3) + ' ' + uUnit))
}

/**
 * Another glazing behind the same shutter: the shutter keeps the resistance it adds, so the closed-window value follows.
 * Leaving it alone would declare a shutter that makes a good window worse.
 */
export function withGlass(inputs, glass) {
  if (!settingOf('protectedU').applies(inputs)) return { glass }
  const added = 1 / inputs.protectedU - 1 / inputs.glass
  return { glass, protectedU: Math.min(3, Math.max(0.6, Math.round(50 / (1 / glass + added)) / 50)) }
}

export const settingOf = id => settings().find(item => item.id === id)
/** The controls a column holds for a line, as text: two columns with the same text agree on it. */
export const same = (setting, a, b) => {
  const one = setting.applies(a) ? setting.read(a) : undefined, two = setting.applies(b) ? setting.read(b) : undefined
  // The note under an unchanged value may still differ: only the value itself tells two houses apart.
  if (['protectedU', 'bay'].includes(setting.id) && one && two) return a[setting.id] === b[setting.id]
  return one?.text === two?.text && one?.real === two?.real
}
export const maxOf = (range, inputs) => range.key === 'bay' && isSection(inputs.example) ? 10 : range.max

// ---- Naming a column --------------------------------------------------------------------------

/** The few words that tell one variant from the house it is measured from, one entry per changed line. */
function words(id, before, inputs) {
  const after = settingOf(id).read(inputs), value = inputs[id]
  if (!after) return undefined
  const named = !custom(inputs) && steps()[id]?.some(([step]) => near(step, value))
  switch (id) {
    case 'example': return after.text
    case 'system': return after.text
    case 'zone': return custom(inputs) ? after.text : L('à ', 'in ') + after.text
    case 'future': return inputs.climate === 'csv' ? after.text : inputs.future === 'now' ? L('climat d’aujourd’hui', 'today’s climate') : L('climat à ', 'climate at ') + climateNames()[inputs.future].split(' · ')[0].replace(/^France (à|at) /, '')
    case 'wall': return named ? L('isolation des murs ', 'wall insulation: ') + after.text : L('murs U ', 'walls U ') + n(after.value, 2)
    case 'roof': return named ? L('isolation du toit ', 'roof insulation: ') + after.text : L('toit U ', 'roof U ') + n(after.value, 2)
    case 'glass': return !named ? L('fenêtres Uw ', 'windows Uw ') + n(after.value, 2) : value === 0.9 ? L('triple vitrage', 'triple glazing')
      : value === 1.25 ? L('double vitrage', 'double glazing') : L('double vitrage ancien', 'older double glazing')
    case 'q4': return named ? L('étanchéité ', 'airtightness: ') + after.text : 'Q4Pa-surf ' + n(after.value, 2)
    case 'inertia': return L('construction ', 'construction: ') + after.text
    case 'bay': return L('grande baie ', 'large window ') + after.text
    case 'opening': return L('fenêtres : ', 'windows: ') + after.text
    case 'width': return L('plan ', 'plan ') + after.text
    case 'protectedU': return L('volet fermé ', 'shutter closed ') + after.text
    case 'turn': return L('tournée de ', 'turned by ') + after.text
    case 'filing': return inputs.filing ? L('permis du ', 'permit of ') + after.text : L('sans date de permis', 'no permit date')
  }
}

/** What differs between two houses: { id, label, words, from, to } per line of the sheet. */
export function differences(before, inputs) {
  return settings().filter(item => (item.applies(before) || item.applies(inputs)) && !same(item, before, inputs)).map(item => {
    const a = item.applies(before) ? item.read(before) : undefined, b = item.applies(inputs) ? item.read(inputs) : undefined
    return { id: item.id, label: item.label, words: b ? words(item.id, before, inputs) : undefined, from: a, to: b }
  }).filter(item => item.to)
}

export const isExample = inputs => Object.keys(defaults).every(key => key === 'json' || inputs[key] === defaults[key])

/** The heading of a column. `base` is the house it is measured from, or nothing for that house itself. */
export function columnName(inputs, base) {
  if (!base) return custom(inputs) ? study(inputs) ? L('Votre étude, recalculée ici', 'Your study, recalculated here') : L('Votre déclaration', 'Your declaration')
    : isExample(inputs) ? L('Maison d’exemple', 'Example house') : L('Maison de départ', 'Starting house')
  // Another type of house brings its own equipment and window: its name says enough.
  const list = differences(base, inputs)
  const type = list.find(item => item.id === 'example')
  const glass = list.some(item => item.id === 'glass')
  const names = (type ? list.filter(item => ['example', 'zone', 'future'].includes(item.id)) : list.filter(item => !glass || item.id !== 'protectedU')).map(item => item.words).filter(Boolean)
  if (!names.length) return custom(inputs) ? L('Déclaration modifiée', 'Edited declaration') : L('Même maison', 'Same house')
  const text = names.slice(0, 2).join(', ') + (names.length > 2 ? L(' et ', ' and ') + (names.length - 2) + L(' autre', ' more') + (names.length > 3 ? L('s', '') : '') : '')
  return text[0].toUpperCase() + text.slice(1)
}

/** The house in one line of plain words. */
export function houseLine(inputs) {
  const read = id => settingOf(id).read(inputs)
  if (custom(inputs)) {
    const zone = read('zone')
    return [read('example').real, zone?.text, read('future').text].filter(Boolean).join(' · ')
  }
  const [, name, note] = houses().find(([id]) => id === inputs.example)
  return lower(name) + ', ' + note + L(', à ', ', in ') + cityOf(inputs.zone) + ', ' + (inputs.climate === 'csv' ? read('future').text : inputs.future === 'now' ? L('climat d’aujourd’hui', 'today’s climate') : words('future', inputs, inputs))
}

/** What else differs between the two runs and is not one of the settings above, so a difference is not misread. */
export function caveats(reference, run) {
  const out = []
  const notes = compare(reference.report, run.report).notes
  const bundled = reference.inputs.climate === 'open' && run.inputs.climate === 'open'
  if (!bundled && notes.some(note => /^(Weather|Th-|Sites)/.test(note)))
    out.push(L('La météo ou le site diffèrent entre les deux calculs : les écarts incluent leur effet.', 'Weather or site differ between the two runs: differences include their effect.'))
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
