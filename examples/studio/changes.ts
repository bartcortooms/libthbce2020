// The house in words: which house the verdict is about, and what the reader has changed since the starting house.
// A plain word always travels with the value the calculation uses.
import { closedBehind } from './glazing.ts'
import { L, n } from './i18n.ts'
import { defaults, houses, isDrawn, isSection, largestBay } from './model.ts'
import { equipmentKeys, equipmentWords, refusal, sizeOffer } from './equipment.ts'
import { cityOf } from './weather.ts'
import { climateNames } from './climates.ts'
import { compare, type Report } from '../../dist/index.js'
import type { Future, Inputs, Patch, Run, Setting } from './types.ts'
import type { EquipmentKey } from './equipment.ts'

const uUnit = 'W/(m²·K)'

/** The named steps of the simple settings: [value, name] from worst to best. */
type Step = [value: number, name: string]
export type SteppedSetting = 'wall' | 'roof' | 'glass' | 'q4'
export const steps = (): Record<SteppedSetting, Step[]> => ({
  wall: [
    [0.36, L('faible', 'low')],
    [0.22, L('courante', 'usual')],
    [0.15, L('renforcée', 'high')],
    [0.1, L('très forte', 'very high')]
  ],
  roof: [
    [0.2, L('faible', 'low')],
    [0.11, L('courante', 'usual')],
    [0.08, L('renforcée', 'high')],
    [0.06, L('très forte', 'very high')]
  ],
  glass: [
    [1.8, L('double ancien', 'older double')],
    [1.25, L('double', 'double')],
    [0.9, L('triple', 'triple')]
  ],
  q4: [
    [1, L('ordinaire', 'ordinary')],
    [0.5, L('soignée', 'careful')],
    [0.3, L('très soignée', 'very careful')]
  ]
})
export const inertiaNames = () => [
  L('très légère', 'very light'),
  L('légère', 'light'),
  L('moyenne', 'medium'),
  L('lourde', 'heavy'),
  L('très lourde', 'very heavy')
]

const stepName = (key: SteppedSetting, value: number) =>
  steps()[key].find(([step]) => Math.abs(step - value) < 1e-9)?.[1]
const climateWord = (key: Future) => climateNames()[key].split(' · ')[0]

/** One setting in words and in the calculation's value. `name` is absent when no named step matches. */
interface Reading {
  name?: string | undefined
  symbol?: string
  number: string
  unit: string
}
function reading(key: Setting, inputs: Inputs): Reading {
  // The type of the value follows the case of its key.
  const value = inputs[key] as never
  const physical = (symbol: string, unit: string, digits = 2) => ({
    name: stepName(key as SteppedSetting, value as number),
    symbol,
    number: n(value, digits),
    unit
  })
  switch (key) {
    case 'wall':
    case 'roof':
      return physical('U', uUnit)
    case 'glass':
      return physical('Uw', uUnit)
    case 'q4':
      return physical('Q4Pa-surf', 'm³/(h·m²)')
    case 'inertia':
      return {
        name: inertiaNames()[value - 1],
        symbol: L('classe d’inertie', 'inertia class'),
        number: String(value),
        unit: ''
      }
    case 'shutters':
      return { number: value ? L('oui', 'yes') : L('non', 'no'), unit: '' }
    case 'protectedU':
      return { number: n(value, 2), unit: uUnit }
    case 'width':
      return { number: n(value, 1) + ' × ' + n((80 * inputs.size) / defaults.size / value, 2), unit: 'm' }
    case 'size':
      return { number: n(value, 0), unit: 'm²' }
    case 'bay':
      return { number: n(value, 1), unit: 'm²' }
    case 'open':
    case 'side':
      return { number: n(value, 0), unit: '%' }
    case 'turn':
      return {
        number: isDrawn(inputs.example)
          ? value + '°'
          : [L('sud', 'south'), L('ouest', 'west'), L('nord', 'north'), L('est', 'east')][value / 90],
        unit: ''
      }
    case 'example':
      return { number: houses().find(([id]) => id === value)?.[1] ?? value, unit: '' }
    case 'heat':
    case 'water':
    case 'vent':
    case 'cooling':
    case 'solar':
      return { number: equipmentWords(key, inputs)[0], unit: '' }
    case 'zone':
      return { number: cityOf(value) ?? value, unit: '' }
    case 'future':
      return { number: climateWord(value), unit: '' }
    case 'climate':
      return {
        number: value === 'csv' ? L('vos fichiers', 'your files') : L('années fournies', 'bundled years'),
        unit: ''
      }
    case 'filing':
      return { number: value || L('sans date', 'no date'), unit: '' }
    default:
      return { number: L('modifiée', 'edited'), unit: '' }
  }
}

/** One setting that differs. */
export interface Change {
  key: Setting
  label: string
  text: string
  detail: string | undefined
  back: Patch
}

const labels = (): Record<Setting, string> => ({
  example: L('Maison', 'House'),
  size: L('Surface', 'Area'),
  heat: L('Chauffage', 'Heating'),
  water: L('Eau chaude', 'Hot water'),
  vent: L('Ventilation', 'Ventilation'),
  cooling: L('Climatisation', 'Air conditioning'),
  solar: L('Panneaux solaires', 'Solar panels'),
  zone: L('Lieu', 'Place'),
  future: L('Climat', 'Climate'),
  wall: L('Murs', 'Walls'),
  roof: L('Toiture', 'Roof'),
  glass: L('Vitrage', 'Glazing'),
  q4: L('Étanchéité à l’air', 'Airtightness'),
  inertia: L('Construction', 'Construction'),
  width: L('Largeur', 'Width'),
  bay: L('Grande baie', 'Large window'),
  open: L('Ouverture de la baie', 'Opening of the large window'),
  side: L('Ouverture des autres fenêtres', 'Opening of the other windows'),
  shutters: L('Volets roulants', 'Roller shutters'),
  protectedU: L('Uw volet fermé', 'Uw shutter closed'),
  turn: L('Rotation', 'Rotation'),
  filing: L('Date du permis', 'Permit date'),
  climate: L('Météo', 'Weather'),
  json: L('Déclaration JSON', 'JSON declaration')
})

/** Which settings a given house actually uses: a change to one it ignores is not a change to the house. */
export function relevant(key: Setting, inputs: Inputs) {
  const type = inputs.example
  if (type === 'custom') return ['example', 'json', 'climate', 'future'].includes(key)
  if (key === 'json') return false
  if (key === 'side') return ['rectangle', 'shell'].includes(type)
  if (equipmentKeys.includes(key as EquipmentKey)) return type !== 'shell'
  if (key === 'width' || key === 'size') return type === 'rectangle' || type === 'shell'
  if (key === 'protectedU') return inputs.shutters
  if (key === 'turn') return !isSection(type)
  if (key === 'filing') return type === 'shell'
  return true
}

const picked = (inputs: Inputs, ...keys: Setting[]): Patch => Object.fromEntries(keys.map(key => [key, inputs[key]]))
/**
 * What differs between the starting house and the current one, one entry per setting:
 * { key, label, text, detail, back }. `text` is in plain words where the setting has named steps, `detail` is then
 * the physical value behind them, and `back` holds the inputs that undo the change.
 */
export function changesBetween(before: Inputs, after: Inputs) {
  const names = labels()
  const out: Change[] = []
  // New glazing brings its closed-shutter value along: one change, unless that value was also set by hand.
  const follows = before.glass !== after.glass && Math.abs(closedBehind(before, after.glass) - after.protectedU) < 1e-9
  // A window too large for two storeys is made smaller with the change of house.
  const shortened =
    before.example !== after.example &&
    isSection(after.example) &&
    before.bay > largestBay(after.example) &&
    after.bay === largestBay(after.example)
  // Another area brings its windows and its width along. Another heating can bring another hot water.
  const grown =
    before.size !== after.size &&
    (['bay', 'width'] as const).every(key => sizeOffer(after.size, before).patch[key] === after[key])
  const heated =
    before.heat !== after.heat &&
    before.water !== after.water &&
    relevant('heat', before) &&
    relevant('heat', after) &&
    Boolean(refusal({ ...after, water: before.water }))
  for (const key of Object.keys(names) as Setting[]) {
    if (grown && relevant('size', after) && (key === 'bay' || key === 'width')) continue
    if (heated && key === 'water') continue
    // Without shutters there is no closed one, whatever value waits behind the setting.
    if (key === 'protectedU' && (follows || !relevant(key, after))) continue
    if (key === 'bay' && shortened) continue
    if (before[key] === after[key] || !(relevant(key, after) || relevant(key, before))) continue
    const from = reading(key, before),
      to = reading(key, after)
    const words = Boolean(from.name && to.name)
    const figures = [from.symbol, from.number, '→', to.number, to.unit].filter(Boolean).join(' ')
    const closed =
      key === 'glass' &&
      follows &&
      before.protectedU !== after.protectedU &&
      relevant('protectedU', after) &&
      L('volet fermé ', 'shutter closed ') + n(before.protectedU, 2) + ' → ' + n(after.protectedU, 2)
    const smaller =
      key === 'example' &&
      shortened &&
      L('grande baie ', 'large window ') + n(before.bay, 1) + ' → ' + n(after.bay, 1) + ' m²'
    const water =
      key === 'heat' &&
      heated &&
      [names.water.toLowerCase(), reading('water', before).number, '→', reading('water', after).number].join(' ')
    const windows =
      key === 'size' && grown && L('grande baie ', 'large window ') + n(before.bay, 1) + ' → ' + n(after.bay, 1) + ' m²'
    const declared = [before.example, after.example].includes('custom')
    const back =
      key === 'example'
        ? // A declaration brings everything of its own: going back restores all of it together.
          {
            example: before.example,
            ...(declared || shortened ? { bay: before.bay } : {}),
            ...(declared
              ? {
                  shutters: before.shutters,
                  json: before.json,
                  ...picked(before, 'size', 'width', 'turn', ...equipmentKeys)
                }
              : {})
          }
        : key === 'glass'
          ? {
              glass: before.glass,
              protectedU:
                follows || after.protectedU === before.protectedU
                  ? before.protectedU
                  : closedBehind(after, before.glass)
            }
          : key === 'size' && grown
            ? picked(before, 'size', 'bay', 'width')
            : key === 'heat' && heated
              ? picked(before, 'heat', 'water')
              : { [key]: before[key] }
    // What was changed after it may not go with it: then the equipment goes back together.
    const undo = refusal({ ...after, ...back }) ? { ...back, ...picked(before, ...equipmentKeys) } : back
    out.push({
      key,
      label: names[key],
      back: undo,
      text: key === 'json' ? to.number : words ? from.name + ' → ' + to.name : figures,
      detail: [words && figures, closed, smaller, water, windows].filter(Boolean).join(', ') || undefined
    })
  }
  return out
}

/** What else differs between the two runs and is not one of the settings above, so a difference is not misread. */
export function caveats(reference: Run, run: Run) {
  const out: string[] = []
  const notes = compare(reference.report as Report, run.report as Report).notes
  const bundled = reference.inputs.climate === 'open' && run.inputs.climate === 'open'
  if (!bundled && notes.some(note => /^(Weather|Th-|Sites)/.test(note)))
    out.push(
      L(
        'La météo ou le site diffèrent entre les deux calculs : les écarts incluent leur effet.',
        'Weather or site differ between the two runs: differences include their effect.'
      )
    )
  for (const note of notes) {
    const profiles = /^DH profiles differ \((.+) and (.+)\)/.exec(note)
    if (/^Library versions/.test(note))
      out.push(
        L(
          'Les deux calculs viennent de versions différentes de la bibliothèque.',
          'The two runs come from different versions of the library.'
        )
      )
    else if (/^Reference surfaces/.test(note))
      out.push(
        L(
          'Les surfaces de référence diffèrent : comparez aussi les kWh totaux, pas seulement les valeurs par m².',
          'Reference floor areas differ: compare total kWh too, not only values per m².'
        )
      )
    else if (profiles)
      out.push(
        L(
          `Les profils DH diffèrent (${profiles[1]} et ${profiles[2]}), ce qui peut aussi changer l’énergie primaire.`,
          `DH profiles differ (${profiles[1]} and ${profiles[2]}), which can also change primary energy.`
        )
      )
    else if (/^Primary energy editions/.test(note))
      out.push(
        L(
          'Les coefficients d’énergie primaire ne sont pas de la même édition.',
          'The primary energy factors are not from the same edition.'
        )
      )
    // A figure that one of the two runs lacks says so in its own tab.
    else if (!/^(Weather|Th-|Sites)|was not computed in both runs/.test(note)) out.push(note)
  }
  return out
}
