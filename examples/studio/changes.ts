// The house in words: which house the verdict is about, and what the reader has changed since the starting house.
// A plain word always travels with the value the calculation uses.
import { resistanceOf } from './insulation.ts'
import type { Insulated } from './insulation.ts'
import { colourWords, hasColour } from './colours.ts'
import { isOfficeKey, officeTitles, officeWords } from './office-house.ts'
import { closedBehind } from './glazing.ts'
import { L, inFull, lower, n } from './i18n.ts'
import { defaults, houses, isDrawn, isSection, largestBay } from './model.ts'
import { productChange } from './product-words.ts'
import { asksFloors, equipmentKeys, equipmentWords, refusal, sizeOffer } from './equipment.ts'
import { cityOf } from './weather.ts'
import { facts, ownWallsOnly, placeName, read } from './own.ts'
import { hasJoint } from './own-junctions.ts'
import { heavierBySide, isLight } from './wall-side.ts'
import { readPsi } from './psi.ts'
import { isPaneSetting, ownBack, paneChanges, paneReading, panesOf } from './pane-words.ts'
import { bare } from './panes.ts'
import type { PaneSetting } from './pane-words.ts'
import { junctionName } from './junction-names.ts'
import { climateNames } from './climates.ts'
import { compare } from '../../dist/index.js'
import { isDescribed } from './house-kind.ts'
import type { Future, Inputs, Patch, Run, Setting } from './types.ts'
import type { EquipmentKey } from './equipment.ts'
import type { Junction } from './psi.ts'

const uUnit = 'W/(m²·K)'

/** The named steps of the simple settings: [value, name] from worst to best. */
type Step = [value: number, name: string]
export type SteppedSetting = 'wall' | 'roof' | 'glass' | 'q4' | 'slab' | 'joint'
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
  ],
  // The resistance of the insulation, and that of the bare concrete where there is none.
  slab: [
    [0.1, L('aucune', 'none')],
    [2, L('faible', 'low')],
    [4.49, L('courante', 'usual')],
    [6.5, L('renforcée', 'high')]
  ],
  joint: [
    [0.75, L('sans rupteurs', 'no thermal breaks')],
    [0.26, L('avec rupteurs', 'thermal breaks')]
  ]
})
/** The side of the insulation, and what is on the other one. */
export const sideWords = (inputs: Inputs): [words: string, value: string] => [
  inputs.wallSide === 'outside' ? L('côté extérieur', 'on the outside') : L('côté intérieur', 'on the inside'),
  isLight(inputs)
    ? L('sans effet : construction légère', 'without effect: light construction')
    : inputs.wallSide === 'outside'
      ? L('maçonnerie côté pièces', 'masonry on the side of the rooms')
      : L('maçonnerie derrière l’isolant', 'masonry behind the insulation')
]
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
const physical = (key: SteppedSetting, symbol: string, unit: string) => (inputs: Inputs) => ({
  name: stepName(key, inputs[key]),
  symbol,
  number: inFull(inputs[key], 2),
  unit
})
const insulated = (key: Insulated) => (inputs: Inputs) => ({
  name: stepName(key, inputs[key]),
  symbol: 'R ≈',
  number: n(resistanceOf(key, inputs[key]), 1),
  unit: 'm²·K/W'
})
const plain = (number: string, unit = ''): Reading => ({ number, unit })
const readings: Partial<Record<Setting, (inputs: Inputs) => Reading>> = {
  wall: insulated('wall'),
  roof: insulated('roof'),
  glass: physical('glass', 'Uw', uUnit),
  q4: physical('q4', 'Q4Pa-surf', 'm³/(h·m²)'),
  slab: physical('slab', 'R', 'm²·K/W'),
  joint: physical('joint', 'ψ', 'W/(m·K)'),
  psi: ({ psi }) => {
    const given = Object.entries(readPsi(psi)) as [Junction, number][]
    if (!given.length) return plain(L('valeurs courantes', 'usual values'))
    return given.length > 2
      ? plain(L(`${given.length} valeurs ψ à vous`, `${given.length} ψ values of yours`))
      : plain(given.map(([kind, value]) => 'ψ = ' + n(value, 2) + ', ' + lower(junctionName(kind))).join(' · '))
  },
  wallSide: inputs => plain(sideWords(inputs)[0]),
  inertia: ({ inertia }) => ({
    name: inertiaNames()[inertia - 1],
    symbol: L('classe d’inertie', 'inertia class'),
    number: String(inertia),
    unit: ''
  }),
  shutters: inputs => plain(shutterWords(inputs)),
  wallColour: inputs => plain(colourWords('wallColour', inputs)[0]),
  roofColour: inputs => plain(colourWords('roofColour', inputs)[0]),
  protectedU: ({ protectedU }) => plain(inFull(protectedU, 2), uUnit),
  width: ({ width, size }) => plain(inFull(width, 1) + ' × ' + n((80 * size) / defaults.size / width, 2), 'm'),
  size: ({ size }) => plain(inFull(size, 0), 'm²'),
  bay: ({ bay }) => plain(inFull(bay, 1), 'm²'),
  open: ({ open }) => plain(inFull(open, 0), '%'),
  side: ({ side }) => plain(inFull(side, 0), '%'),
  turn: ({ turn, example }) =>
    plain(
      isDrawn(example)
        ? turn + '°'
        : [L('sud', 'south'), L('ouest', 'west'), L('nord', 'north'), L('est', 'east')][turn / 90]
    ),
  example: ({ example }) => plain(houses().find(([id]) => id === example)?.[1] ?? example),
  zone: inputs => plain((isDescribed(inputs) && placeName(inputs)) || cityOf(inputs.zone) || inputs.zone),
  future: ({ future }) => plain(climateWord(future)),
  climate: ({ climate }) =>
    plain(climate === 'csv' ? L('vos fichiers', 'your files') : L('années fournies', 'bundled years')),
  filing: ({ filing }) => plain(filing || L('sans date', 'no date'))
}
const isMachine = (key: Setting): key is EquipmentKey => equipmentKeys.includes(key as EquipmentKey)
/** In the list of choices a second pump is "the same" as the first one. By itself it says what it is. */
const machineWords = (key: EquipmentKey, inputs: Inputs) =>
  key === 'heat' && inputs.heat === 'floor'
    ? L('pompe à chaleur air/eau, plancher chauffant', 'air-to-water heat pump, heated floor')
    : equipmentWords(key, inputs)[0]
const reading = (key: Setting, inputs: Inputs): Reading =>
  isOfficeKey(key)
    ? plain(officeWords(key, inputs)[0])
    : isMachine(key)
      ? plain(machineWords(key, inputs))
      : (readings[key]?.(inputs) ?? plain(L('modifiée', 'edited')))

/** What a setting is, in the fewest words. */
export function inWords(key: Change['key'], inputs: Inputs) {
  if (isPaneSetting(key)) return paneReading(key, inputs)
  const { name, number, unit } = reading(key, inputs)
  return name ?? [number, unit].filter(Boolean).join(' ')
}

/** How the shutters are worked is asked of the visitor's own house only. */
export const shutterWords = ({ shutters, example }: Inputs) =>
  !shutters
    ? L('non', 'no')
    : shutters === 'motor'
      ? L('motorisés', 'motorised')
      : shutters !== true
        ? L('automatiques', 'automatic')
        : example === 'mine'
          ? L('à la main', 'by hand')
          : L('oui', 'yes')

/** One setting that differs, or a part of the glazing on the plan. */
export interface Change {
  key: Setting | PaneSetting
  label: string
  text: string
  detail: string | undefined
  back: Patch
}

/** The settings by name, also those that go with another one. */
export const labels = (): Record<Setting, string> => ({
  example: L('Maison', 'House'),
  size: L('Surface', 'Area'),
  heat: L('Chauffage', 'Heating'),
  water: L('Eau chaude', 'Hot water'),
  vent: L('Ventilation', 'Ventilation'),
  cooling: L('Climatisation', 'Air conditioning'),
  fans: L('Ventilateurs de plafond', 'Ceiling fans'),
  solar: L('Panneaux solaires', 'Solar panels'),
  zone: L('Lieu', 'Place'),
  future: L('Climat', 'Climate'),
  wall: L('Murs', 'Walls'),
  roof: L('Toiture', 'Roof'),
  glass: L('Vitrage', 'Glazing'),
  q4: L('Étanchéité à l’air', 'Airtightness'),
  slab: L('Sol', 'Ground floor'),
  joint: L('Ponts thermiques', 'Thermal bridges'),
  psi: L('Ponts thermiques', 'Thermal bridges'),
  wallSide: L('Place de l’isolant des murs', 'Place of the wall insulation'),
  inertia: L('Construction', 'Construction'),
  width: L('Largeur', 'Width'),
  bay: L('Grande baie', 'Large window'),
  open: L('Ouverture de la baie', 'Opening of the large window'),
  side: L('Ouverture des autres fenêtres', 'Opening of the other windows'),
  shutters: L('Volets roulants', 'Roller shutters'),
  wallColour: L('Couleur des murs', 'Colour of the walls'),
  roofColour: L('Couleur du toit', 'Colour of the roof'),
  protectedU: L('Uw volet fermé', 'Uw shutter closed'),
  turn: L('Rotation', 'Rotation'),
  filing: L('Date du permis', 'Permit date'),
  climate: L('Météo', 'Weather'),
  json: L('Déclaration JSON', 'JSON declaration'),
  own: L('Description', 'Description'),
  ...officeTitles()
})

/** Of the settings that only a described house has, those that this one uses. */
function inMine(key: Setting, inputs: Inputs) {
  if (key === 'joint') return hasJoint(inputs)
  return key !== 'wallSide' || !isLight(inputs) || inputs.wallSide === 'outside'
}
/** Which settings a given building actually uses: a change to one it ignores is not a change to the building. */
export function relevant(key: Setting, inputs: Inputs) {
  if (inputs.example !== 'offices') return !isOfficeKey(key) && inHouse(key, inputs)
  return isOfficeKey(key) || ['example', 'climate', 'zone', 'future'].includes(key)
}
function inHouse(key: Setting, inputs: Inputs) {
  const type = inputs.example
  // What the visitor said of their house. What was decided moves nothing.
  if (key === 'own') return type === 'mine'
  if (type === 'custom') return ['example', 'json', 'climate', 'future'].includes(key)
  if (key === 'json') return false
  if (['slab', 'psi', 'joint', 'wallSide'].includes(key)) return type === 'mine' && inMine(key, inputs)
  if (key === 'wall' && type === 'mine') return !ownWallsOnly(inputs)
  if (key === 'side') return ['rectangle', 'shell', 'mine'].includes(type)
  if (equipmentKeys.includes(key as EquipmentKey)) return type !== 'shell'
  if (key === 'width' || key === 'size') return type === 'rectangle' || type === 'shell'
  if (key === 'protectedU') return inputs.shutters
  if (key === 'roofColour') return hasColour(key, inputs)
  if (key === 'turn') return !isSection(type) && type !== 'mine'
  if (key === 'bay') return type !== 'mine'
  if (key === 'filing') return type === 'shell'
  return true
}

const picked = (inputs: Inputs, ...keys: Setting[]): Patch => Object.fromEntries(keys.map(key => [key, inputs[key]]))
/** The changes that bring another setting along, so that both read and go back as one. */
interface Bundles {
  /** New glazing brings its closed-shutter value along, unless that value was also set by hand. */
  follows: boolean
  /** A window too large for two storeys is made smaller with the change of house. */
  shortened: boolean
  /** Another area brings its windows and its width along. */
  grown: boolean
  /** Another heating can bring another hot water. */
  heated: boolean
  /** Masonry on the side of the rooms makes the construction heavier. */
  massed: boolean
}
/** What is said of a house, without the glazing of its plan: that has entries of its own. */
const withoutPanes = (own: string) => facts(own).replace(/"plan":"[^"]*"/, bare)
const differs = (key: Setting, before: Inputs, after: Inputs) =>
  key === 'own' && before.own && after.own && before.own !== after.own
    ? withoutPanes(before.own) !== withoutPanes(after.own)
    : before[key] !== after[key]
const shortens = (before: Inputs, after: Inputs) =>
  differs('example', before, after) &&
  isSection(after.example) &&
  before.bay > largestBay(after.example) &&
  after.bay === largestBay(after.example)
const heats = (before: Inputs, after: Inputs) =>
  differs('heat', before, after) &&
  differs('water', before, after) &&
  relevant('heat', before) &&
  relevant('heat', after) &&
  Boolean(refusal({ ...after, water: before.water }))
const bundlesOf = (before: Inputs, after: Inputs): Bundles => ({
  follows: differs('glass', before, after) && Math.abs(closedBehind(before, after.glass) - after.protectedU) < 1e-9,
  shortened: shortens(before, after),
  grown:
    differs('size', before, after) &&
    (['bay', 'width'] as const).every(key => sizeOffer(after.size, before).patch[key] === after[key]),
  heated: heats(before, after),
  massed: heavierBySide(before, after)
})
/** Whether a setting is told with another one, or not used by this house. */
function silent(key: Setting, before: Inputs, after: Inputs, { follows, shortened, grown, heated, massed }: Bundles) {
  const withSize = grown && relevant('size', after)
  // Another kind of house says it already.
  if (key === 'own') return differs('example', before, after)
  if (key === 'bay') return withSize || shortened
  if (key === 'width') return withSize
  if (key === 'water') return heated
  if (key === 'inertia') return massed
  // Without shutters there is no closed one, whatever value waits behind the setting.
  return key === 'protectedU' && (follows || !relevant(key, after))
}
/** What came along with a change, in words. */
function along(key: Setting, before: Inputs, after: Inputs, { follows, shortened, grown, heated, massed }: Bundles) {
  if (key === 'wallSide' && massed)
    return 'construction ' + [before, after].map(({ inertia }) => inertiaNames()[inertia - 1]).join(' → ')
  if (key === 'glass' && follows && differs('protectedU', before, after) && relevant('protectedU', after))
    return L('volet fermé ', 'shutter closed ') + inFull(before.protectedU, 2) + ' → ' + inFull(after.protectedU, 2)
  if ((key === 'example' && shortened) || (key === 'size' && grown))
    return L('grande baie ', 'large window ') + inFull(before.bay, 1) + ' → ' + inFull(after.bay, 1) + ' m²'
  if (key === 'heat' && heated)
    return [labels().water.toLowerCase(), reading('water', before).number, '→', reading('water', after).number].join(
      ' '
    )
  return ''
}
/** The inputs that undo one change. */
function backTo(
  key: Setting,
  before: Inputs,
  after: Inputs,
  { follows, shortened, grown, heated, massed }: Bundles
): Patch {
  if (key === 'example') {
    // A declaration brings everything of its own: going back restores all of it together.
    if ([before.example, after.example].some(type => type === 'custom' || type === 'mine'))
      return picked(
        before,
        'example',
        'bay',
        'shutters',
        'wallColour',
        'roofColour',
        'json',
        'own',
        'size',
        'width',
        'turn',
        ...equipmentKeys
      )
    return shortened ? picked(before, 'example', 'bay') : picked(before, 'example')
  }
  if (key === 'glass') {
    const kept = follows || !differs('protectedU', before, after)
    return { glass: before.glass, protectedU: kept ? before.protectedU : closedBehind(after, before.glass) }
  }
  if (key === 'own') return ownBack(before, after)
  if (key === 'size' && grown) return picked(before, 'size', 'bay', 'width')
  if (key === 'heat' && heated) return picked(before, 'heat', 'water')
  if (key === 'wallSide' && massed) return picked(before, 'wallSide', 'inertia')
  return picked(before, key)
}
/** Which answers of a description differ, in words. */
function ownWords(before: Inputs, after: Inputs) {
  const [a, b] = [before, after].map(inputs => {
      const { since, ...own } = read(inputs.own)
      // When a description began only says what is assumed to heat upstairs, beside a heated floor.
      return { ...own, decided: undefined, partly: undefined, since: asksFloors(inputs) ? since : undefined }
    }),
    differing = (Object.keys({ ...a, ...b }) as (keyof typeof a)[]).filter(key => a[key] !== b[key]),
    // An overhang or a fin ends the text of its window: o120-20, l30-10, r30-10.
    unshaded = ({ plan = '' }) => bare(plan).replace(/[olr]\d+-\d+/g, ''),
    words = differing.map(key =>
      key === 'plan'
        ? unshaded(a) === unshaded(b)
          ? L('avancées et joues des fenêtres', 'overhangs and fins of the windows')
          : L('plan', 'plan')
        : /Glass$/.test(key)
          ? L('fenêtres', 'windows')
          : key === 'front'
            ? L('orientation', 'orientation')
            : key === 'noise'
              ? L('bruit à côté ', 'noise nearby ') + [a, b].map(({ noise = 'BR1' }) => noise).join(' → ')
              : key === 'heatedFloors' || key === 'since'
                ? L('chauffage de l’étage', 'heating upstairs')
                : /^buffer/.test(key)
                  ? L('ballon tampon', 'buffer tank')
                  : /(Beside|Away|Shift)$/.test(key)
                    ? L('ce qui est à côté', 'what stands beside it')
                    : (productChange(key, before, after) ?? L('réponses', 'answers'))
    )
  return [...new Set(words)].join(words.some(item => item.includes('→')) ? L(' ; ', '; ') : ', ')
}
/**
 * What differs between the starting house and the current one, one entry per setting:
 * { key, label, text, detail, back }. `text` is in plain words where the setting has named steps, `detail` is then
 * the physical value behind them, and `back` holds the inputs that undo the change.
 */
export function changesBetween(before: Inputs, after: Inputs): Change[] {
  const names = labels(),
    bundles = bundlesOf(before, after),
    panes = paneChanges(before, after).map(item => ({ ...item, detail: undefined }))
  if (panesOf(before) ?? panesOf(after)) names.glass += ' A'
  const list = (Object.keys(names) as Setting[])
    .filter(
      key =>
        differs(key, before, after) &&
        (relevant(key, after) || relevant(key, before)) &&
        !silent(key, before, after, bundles)
    )
    .map(key => {
      const from = reading(key, before),
        to = reading(key, after),
        words = Boolean(from.name && to.name),
        figures = [from.symbol, from.number, '→', to.number, to.unit].filter(Boolean).join(' '),
        back = backTo(key, before, after, bundles)
      return {
        key,
        label: names[key],
        // What was changed after it may not go with it: then the equipment goes back together.
        back: refusal({ ...after, ...back }) ? { ...back, ...picked(before, ...equipmentKeys) } : back,
        text:
          key === 'json'
            ? to.number
            : key === 'own'
              ? ownWords(before, after)
              : words
                ? from.name + ' → ' + to.name
                : figures,
        detail: [words && figures, along(key, before, after, bundles)].filter(Boolean).join(', ') || undefined
      }
    }) satisfies Change[] as Change[]
  if (!panes.length) return list
  // The kinds stand together, after the one of the settings.
  const at = list.findIndex(({ key }) => key === 'glass') + 1
  return at ? list.toSpliced(at, 0, ...panes) : [...panes, ...list]
}

/** What else differs between the two runs and is not one of the settings above, so a difference is not misread. */
export function caveats(reference: Run, run: Run) {
  const out: string[] = []
  const notes = compare(reference.report, run.report).notes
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
