// The house in words: which house the verdict is about, and what the reader has changed since the starting house.
// A plain word always travels with the value the calculation uses.
import { L, n } from './i18n.js'
import { houses, systems } from './model.js'
import { cityOf } from './weather.js'
import { climateNames } from './climates.js'
import { compare } from '../../dist/index.js'

const uUnit = 'W/(m²·K)'

/** The named steps of the simple settings: [value, name] from worst to best. */
export const steps = () => ({
  wall: [[0.36, L('faible', 'low')], [0.22, L('courante', 'usual')], [0.15, L('renforcée', 'high')], [0.1, L('très forte', 'very high')]],
  roof: [[0.2, L('faible', 'low')], [0.11, L('courante', 'usual')], [0.08, L('renforcée', 'high')], [0.06, L('très forte', 'very high')]],
  glass: [[1.8, L('double ancien', 'older double')], [1.25, L('double', 'double')], [0.9, L('triple', 'triple')]],
  q4: [[1, L('ordinaire', 'ordinary')], [0.5, L('soignée', 'careful')], [0.3, L('très soignée', 'very careful')]]
})
export const inertiaNames = () => [L('très légère', 'very light'), L('légère', 'light'), L('moyenne', 'medium'), L('lourde', 'heavy'), L('très lourde', 'very heavy')]

const stepName = (key, value) => steps()[key].find(([step]) => Math.abs(step - value) < 1e-9)?.[1]
const climateWord = key => climateNames()[key].split(' · ')[0]

/** One setting in words and in the calculation's value. `name` is absent when no named step matches. */
function reading(key, inputs) {
  const value = inputs[key]
  const physical = (symbol, unit, digits = 2) => ({ name: stepName(key, value), symbol, number: n(value, digits), unit })
  switch (key) {
    case 'wall': case 'roof': return physical('U', uUnit)
    case 'glass': return physical('Uw', uUnit)
    case 'q4': return physical('Q4Pa-surf', 'm³/(h·m²)')
    case 'inertia': return { name: inertiaNames()[value - 1], symbol: L('classe d’inertie', 'inertia class'), number: String(value), unit: '' }
    case 'protectedU': return { number: n(value, 2), unit: uUnit }
    case 'width': return { number: n(value, 1) + ' × ' + n(80 / value, 2), unit: 'm' }
    case 'bay': return { number: n(value, 1), unit: 'm²' }
    case 'open': case 'side': return { number: n(value, 0), unit: '%' }
    case 'turn': return { number: value + '°', unit: '' }
    case 'example': return { number: houses().find(([id]) => id === value)?.[1] ?? value, unit: '' }
    case 'system': return { number: systems()[value]?.[0] ?? value, unit: '' }
    case 'zone': return { number: cityOf(value) ?? value, unit: '' }
    case 'future': return { number: climateWord(value), unit: '' }
    case 'climate': return { number: value === 'csv' ? L('vos fichiers', 'your files') : L('années fournies', 'bundled years'), unit: '' }
    case 'filing': return { number: value || L('sans date', 'no date'), unit: '' }
    default: return { number: L('modifiée', 'edited'), unit: '' }
  }
}

const labels = () => ({
  example: L('Maison', 'House'), system: L('Équipements', 'Equipment'), zone: L('Lieu', 'Place'), future: L('Climat', 'Climate'),
  wall: L('Murs', 'Walls'), roof: L('Toiture', 'Roof'), glass: L('Vitrage', 'Glazing'), q4: L('Étanchéité à l’air', 'Airtightness'),
  inertia: L('Construction', 'Construction'), width: L('Largeur', 'Width'), bay: L('Grande baie', 'Large window'), open: L('Ouverture de la baie', 'Opening of the large window'), side: L('Ouverture des autres fenêtres', 'Opening of the other windows'),
  protectedU: L('Uw volet fermé', 'Uw shutter closed'), turn: L('Rotation', 'Rotation'), filing: L('Date du permis', 'Permit date'),
  climate: L('Météo', 'Weather'), json: L('Déclaration JSON', 'JSON declaration')
})

/** Which settings a given house actually uses: a change to one it ignores is not a change to the house. */
export function relevant(key, inputs) {
  const type = inputs.example
  // A visitor's own weather files are one climate: the bundled warming levels do not apply to them.
  if (key === 'future') return inputs.climate !== 'csv'
  if (type === 'custom') return ['example', 'json', 'climate'].includes(key)
  if (key === 'json') return false
  if (key === 'side') return ['rectangle', 'shell'].includes(type)
  if (key === 'system') return type === 'rectangle'
  if (key === 'width') return type === 'rectangle' || type === 'shell'
  if (key === 'protectedU') return type === 'rectangle' && ['shutters', 'typical'].includes(inputs.system)
  if (key === 'turn') return type === 'drawing'
  if (key === 'filing') return type === 'shell'
  return true
}

const closed = (inputs, glass) => Math.min(3, Math.max(0.6, Math.round(50 / (1 / glass + 1 / inputs.protectedU - 1 / inputs.glass)) / 50))
/**
 * Another glazing behind the same shutter. What stays constant is the resistance the closed shutter adds, so the U of
 * the window with its shutter closed follows, on the step of its own field. A closed U the visitor typed is kept until
 * the glazing changes again. It follows on houses without shutters too: they may be added later.
 * Counting from `start` where the pair still comes from it avoids drifting by a rounding step on the way back.
 */
export function withGlass(inputs, glass, start) {
  const from = start && closed(start, inputs.glass) === inputs.protectedU ? start : inputs
  return { glass, protectedU: closed(from, glass) }
}

/**
 * What differs between the starting house and the current one, one entry per setting:
 * { key, label, text, detail, back }. `text` is in plain words where the setting has named steps, `detail` is then
 * the physical value behind them, and `back` holds the inputs that undo the change.
 */
export function changesBetween(before, after) {
  const names = labels()
  const out = []
  // The closed U that only followed the glazing is part of that change, not a second one.
  const followed = before.glass !== after.glass && after.protectedU === withGlass(before, after.glass).protectedU
  for (const key of Object.keys(names)) {
    if (key === 'protectedU' && followed) continue
    // An example replaced by a declaration is one change, and is taken back as one.
    if (key === 'json' && before.example !== after.example) continue
    if (before[key] === after[key] || !(relevant(key, after) || relevant(key, before))) continue
    const from = reading(key, before), to = reading(key, after)
    const words = Boolean(from.name && to.name)
    const figures = [from.symbol, from.number, '→', to.number, to.unit].filter(Boolean).join(' ')
    const back = key === 'example'
      // Another house brings its own equipment and window: going back restores them together.
      ? { example: before.example, system: before.system, bay: before.bay, json: before.json }
      : key === 'glass' && followed ? { glass: before.glass, protectedU: before.protectedU } : { [key]: before[key] }
    out.push({ key, label: names[key], back, text: key === 'json' ? to.number : words ? from.name + ' → ' + to.name : figures, detail: words ? figures : undefined })
  }
  return out
}

/** What else differs between the two runs and is not one of the settings above, so a difference is not misread. */
export function caveats(reference, run) {
  const out = []
  const notes = compare(reference.report, run.report).notes
  const bundled = reference.inputs.climate === 'open' && run.inputs.climate === 'open'
  if (!bundled && notes.some(note => /^(Weather|Th-|Sites)/.test(note)))
    out.push(L('La météo ou le site diffèrent entre les deux calculs : les écarts incluent leur effet.', 'Weather or site differ between the two runs: differences include their effect.'))
  for (const note of notes) {
    // A figure that only one of the two houses has shows as absent in its own place.
    if (/was not computed in both runs/.test(note)) continue
    const profiles = /^DH profiles differ \((.+) and (.+)\)/.exec(note)
    if (/^Library versions/.test(note)) out.push(L('Les deux calculs viennent de versions différentes de la bibliothèque.', 'The two runs come from different versions of the library.'))
    else if (/^Reference surfaces/.test(note)) out.push(L('Les surfaces de référence diffèrent : comparez aussi les kWh totaux, pas seulement les valeurs par m².', 'Reference floor areas differ: compare total kWh too, not only values per m².'))
    else if (profiles) out.push(L(`Les profils DH diffèrent (${profiles[1]} et ${profiles[2]}), ce qui peut aussi changer l’énergie primaire.`, `DH profiles differ (${profiles[1]} and ${profiles[2]}), which can also change primary energy.`))
    else if (/^Primary energy editions/.test(note)) out.push(L('Les coefficients d’énergie primaire ne sont pas de la même édition.', 'The primary energy factors are not from the same edition.'))
    else if (!/^(Weather|Th-|Sites)/.test(note)) out.push(note)
  }
  return out
}
