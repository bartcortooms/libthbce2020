// The settings of the house as choices: plain words, the value the calculation uses, and what each choice changes.
import { L, n } from './i18n.ts'
import { defaults, houses, isDrawn, largestBay } from './model.ts'
import { steps, inertiaNames, relevant } from './changes.ts'
import { equipmentKeys, equipmentWords, offers, refusal, sizeOffer, sizes } from './equipment.ts'
import { climateNames } from './climates.ts'
import { zones, climates, cityOf, stationOf, figuresOf } from './weather.ts'
import { closedBehind } from './glazing.ts'
import type { Example, Future, Inputs, NumberSetting, Patch, Setting, WeatherFiles } from './types.ts'
import type { SteppedSetting } from './changes.ts'
import type { EquipmentKey, Offer } from './equipment.ts'

const U = ' W/(m²·K)'
/** The settings that have a line of their own beside the picture. The others are set with one of them. */
export type Offered = Exclude<Setting, 'climate' | 'json' | 'side' | 'protectedU'>
type Words = [words: string, value: string]
export const titles = (inputs?: Inputs): Record<Offered, string> => ({
  zone: L('Lieu', 'Place'),
  future: L('Climat', 'Climate'),
  example: L('Type de maison', 'Type of house'),
  size: L('Surface habitable', 'Living area'),
  heat: L('Chauffage', 'Heating'),
  water: L('Eau chaude', 'Hot water'),
  vent: L('Ventilation', 'Ventilation'),
  cooling: L('Climatisation', 'Air conditioning'),
  solar: L('Panneaux solaires', 'Solar panels'),
  wall: L('Isolation des murs', 'Wall insulation'),
  roof:
    inputs?.example === 'attic'
      ? L('Isolation du plafond', 'Ceiling insulation')
      : L('Isolation du toit', 'Roof insulation'),
  glass: L('Vitrage', 'Glazing'),
  bay: inputs && isDrawn(inputs.example) ? L('Baie du séjour', 'Living-room window') : L('Grande baie', 'Large window'),
  open: L('Ouverture des fenêtres', 'How the windows open'),
  shutters: L('Volets roulants', 'Roller shutters'),
  q4: L('Étanchéité à l’air', 'Airtightness'),
  inertia: L('Poids de la construction', 'Weight of the construction'),
  width: L('Largeur de la maison', 'Width of the house'),
  turn:
    inputs && isDrawn(inputs.example)
      ? L('Rotation du plan', 'Rotation of the plan')
      : L('Côté de la grande baie', 'Side of the large window'),
  filing: L('Date du permis', 'Permit date')
})
/** Beside the house, the heading of the group says what a word is about, so it can be shorter. */
export const shorts = (): Partial<Record<Offered, string>> => ({
  open: L('Ouverture', 'Opening'),
  width: L('Largeur', 'Width'),
  example: L('Type', 'Type'),
  turn: L('Rotation', 'Rotation')
})
export const groups = (inputs: Inputs) =>
  (
    [
      [L('Où et quand', 'Where and when'), ['zone', 'future', 'filing']],
      [L('Le bâti', 'The fabric'), ['wall', 'roof', 'glass', 'q4', 'inertia']],
      [L('Forme et fenêtres', 'Shape and windows'), ['example', 'size', 'width', 'turn', 'bay', 'open', 'shutters']],
      [L('Équipements', 'Equipment'), equipmentKeys]
    ] as [title: string, keys: Offered[]][]
  )
    .map(([title, keys]): [title: string, keys: Offered[]] => [
      title,
      keys.filter(key => relevant(key, inputs) && !(inputs.climate === 'csv' && key === 'future'))
    ])
    .filter(([, keys]) => keys.length)

/** The choices of a setting that the calculation takes. */
export const possible = (key: Offered, inputs: Inputs) => choices(key, inputs).filter(item => !item.blocked)
/** The settings that "what matters most" compares. Another type of house also brings its other windows and its slab, so it is not one change. */
export const ranked = (inputs: Inputs) =>
  groups(inputs)
    .flatMap(([, keys]) => keys)
    .filter(key => !['example', 'filing'].includes(key) && possible(key, inputs).length > 1)

type Exact = [field: NumberSetting, min: number, max: number, step: number, unit: string, digits: number, label: string]
/** The exact values a setting accepts. */
export function exacts(key: Offered, inputs: Inputs): Exact[] {
  switch (key) {
    case 'wall':
      return [['wall', 0.08, 0.6, 0.01, 'W/(m²·K)', 2, L('U des murs', 'Wall U')]]
    case 'roof':
      return [
        [
          'roof',
          0.06,
          0.5,
          0.01,
          'W/(m²·K)',
          2,
          inputs.example === 'attic' ? L('U du plafond', 'Ceiling U') : L('U du toit', 'Roof U')
        ]
      ]
    case 'glass':
      return [['glass', 0.7, 3, 0.05, 'W/(m²·K)', 2, L('Uw de la fenêtre', 'Window Uw')]]
    case 'shutters':
      return inputs.shutters
        ? [['protectedU', 0.6, 3, 0.02, 'W/(m²·K)', 2, L('Uw volet fermé', 'Uw shutter closed')]]
        : []
    case 'q4':
      return [['q4', 0.1, 1.7, 0.05, 'm³/(h·m²)', 2, 'Q4Pa-surf']]
    case 'width':
      return [['width', 6, 16, 0.5, 'm', 1, L('Largeur', 'Width')]]
    case 'bay':
      return [['bay', 1, largestBay(inputs.example), 0.5, 'm²', 1, L('Surface de la baie', 'Area of the window')]]
    case 'open':
      return relevant('side', inputs)
        ? [
            ['open', 0, 100, 5, '%', 0, L('Grande baie', 'Large window')],
            ['side', 0, 100, 5, '%', 0, L('Autres fenêtres', 'Other windows')]
          ]
        : [['open', 0, 100, 5, '%', 0, L('Part ouvrable', 'Openable share')]]
    default:
      return []
  }
}

/** The windows and the floor of the rectangle follow its useful area. */
const scaleOf = ({ size }: Inputs) => size / defaults.size
const opening = (open: number, side: number) =>
  (
    ({
      '20-20': L('entrebâillées', 'tilted'),
      '40-40': L('coulissantes', 'sliding'),
      '40-80': L('coulissante, battantes', 'sliding, casements'),
      '80-80': L('battantes', 'casements')
    }) as Record<string, string>
  )[open + '-' + side]

/** One setting of a house in words, and the value behind them. */
export function wordsFor(key: Offered, inputs: Inputs): Words {
  const value = inputs[key] as never,
    named =
      steps()[key as SteppedSetting]?.find(([step]) => Math.abs(step - value) < 1e-9)?.[1] ?? L('sur mesure', 'custom')
  switch (key) {
    case 'wall':
    case 'roof':
      return [named, 'U = ' + n(value, 2) + U]
    case 'glass':
      return [named, 'Uw = ' + n(value, 2) + U]
    case 'shutters':
      return value
        ? [L('oui', 'yes'), L('Uw volet fermé = ', 'Uw shutter closed = ') + n(inputs.protectedU, 2) + U]
        : [L('non', 'no'), L('fenêtres sans protection', 'windows without protection')]
    case 'q4':
      return [named, 'Q4Pa-surf = ' + n(value, 2) + ' m³/(h·m²)']
    case 'inertia':
      return [
        inertiaNames()[value - 1],
        L('classe d’inertie quotidienne ', 'daily inertia class ') + value + L(' sur 5', ' of 5')
      ]
    case 'bay':
      return [
        n(value, 1) + ' m²',
        isDrawn(inputs.example)
          ? L('les autres fenêtres ne changent pas', 'the other windows do not change')
          : L(
              `les autres fenêtres font ${n(9.5 * scaleOf(inputs), 1)} m² ensemble`,
              `the other windows add up to ${n(9.5 * scaleOf(inputs), 1)} m²`
            )
      ]
    case 'width':
      return [
        n(value, 1) + ' × ' + n((80 * scaleOf(inputs)) / value, 1) + ' m',
        L(`surface intérieure de ${n(80 * scaleOf(inputs), 0)} m²`, `${n(80 * scaleOf(inputs), 0)} m² interior area`)
      ]
    case 'size':
      return [n(value, 0) + ' m²', L('habitables, sur un niveau', 'of living area, on one level')]
    case 'open':
      return relevant('side', inputs)
        ? [
            opening(value, inputs.side) ?? L('sur mesure', 'custom'),
            L(
              `surface libre : baie ${n(value, 0)} %, autres ${n(inputs.side, 0)} %`,
              `free area: large window ${n(value, 0)}%, others ${n(inputs.side, 0)}%`
            )
          ]
        : [
            opening(value, value) ?? L('sur mesure', 'custom'),
            L(`surface libre : ${n(value, 0)} % de la fenêtre`, `free area: ${n(value, 0)}% of the window`)
          ]
    case 'zone':
      return [cityOf(value), L('zone ', 'zone ') + value + ' · ' + stationOf(value).altitude + ' m']
    case 'future': {
      const [name, when] = climateNames()[value as Future].split(' · '),
        figures = figuresOf(inputs.zone, value)
      return [
        name,
        when +
          (figures && inputs.example !== 'custom'
            ? L(
                `, moyenne ${n(figures.meanC, 1)} °C, pointe ${n(figures.heatwaveMaxC, 1)} °C`,
                `, mean ${n(figures.meanC, 1)} °C, peak ${n(figures.heatwaveMaxC, 1)} °C`
              )
            : '')
      ]
    }
    case 'turn':
      if (!isDrawn(inputs.example))
        return [
          [L('au sud', 'south'), L('à l’ouest', 'west'), L('au nord', 'north'), L('à l’est', 'east')][value / 90],
          value
            ? L('toute la maison pivote avec elle', 'the whole house turns with it')
            : L('la grande baie regarde le sud', 'the large window faces south')
        ]
      return [
        value ? value + '°' : L('sans rotation', 'not turned'),
        value ? L('dans le sens horaire', 'clockwise') : L('le séjour regarde le sud', 'the living room faces south')
      ]
    case 'example': {
      const [, name, note] = houses().find(([id]) => id === value)!
      return [name, note]
    }
    case 'heat':
    case 'water':
    case 'vent':
    case 'cooling':
    case 'solar':
      return equipmentWords(key, inputs)
    case 'filing':
      return [value || L('sans date', 'no date'), L('fixe l’édition du plafond', 'sets the edition of the ceiling')]
  }
}

/** The inputs that turn a house into another type of house. All else stays, unless it comes from a declaration. */
const toExample = (id: Example, inputs: Inputs): Patch =>
  inputs.example === 'custom'
    ? {
        example: id,
        bay: defaults.bay,
        shutters: defaults.shutters,
        ...Object.fromEntries((['size', 'width', 'turn', ...equipmentKeys] as const).map(key => [key, defaults[key]]))
      }
    : { example: id, bay: Math.min(inputs.bay, largestBay(id)) }
const patches: Partial<Record<Offered, (inputs: Inputs) => Patch[]>> = {
  zone: () => zones.map(zone => ({ zone })),
  future: () => climates.map(future => ({ future })),
  wall: () => steps().wall.map(([wall]) => ({ wall })),
  roof: () => steps().roof.map(([roof]) => ({ roof })),
  q4: () => steps().q4.map(([q4]) => ({ q4 })),
  glass: inputs => steps().glass.map(([glass]) => ({ glass, protectedU: closedBehind(inputs, glass) })),
  shutters: () => [true, false].map(shutters => ({ shutters })),
  inertia: () => [1, 2, 3, 4, 5].map(inertia => ({ inertia })),
  bay: inputs => [3, 6, 8.5, 11, 13.5, 16].filter(bay => bay <= largestBay(inputs.example)).map(bay => ({ bay })),
  width: () => [7, 10, 13, 16].map(width => ({ width })),
  open: inputs =>
    relevant('side', inputs)
      ? [
          [20, 20],
          [40, 40],
          [40, 80],
          [80, 80]
        ].map(([open, side]) => ({ open, side }))
      : [20, 40, 80].map(open => ({ open })),
  turn: () => [0, 90, 180, 270].map(turn => ({ turn }))
}
const toExamples = (inputs: Inputs): Offer[] =>
  houses()
    .filter(([id]) => id !== 'custom')
    .map(([id]) => {
      const patch = toExample(id, inputs)
      return { patch, blocked: refusal({ ...inputs, ...patch }) }
    })
/** `patch` turns the house into the one of this choice. `now` is the choice in use, `own` one that is not on the list. */
export interface Choice {
  id: string
  patch: Patch
  now: boolean
  own?: boolean
  words: Words
  /** Why the calculation cannot take it, or what has to change with it. */
  blocked?: string | undefined
  follows?: string | undefined
}
/** Every choice of a setting for this house. A value set by hand joins the list, so what is in use is always shown. */
export function choices(key: Offered, inputs: Inputs): Choice[] {
  const all: Offer[] = equipmentKeys.includes(key as EquipmentKey)
    ? offers(key as EquipmentKey, inputs)
    : key === 'size'
      ? sizes.map(size => sizeOffer(size, inputs))
      : key === 'example'
        ? toExamples(inputs)
        : (patches[key]?.(inputs) ?? []).map(patch => ({ patch }))
  if (!all.length) return []
  const list: Choice[] = all.map(({ patch, blocked, follows }) => {
    const after = { ...inputs, ...patch },
      now =
        key === 'example'
          ? patch.example === inputs.example
          : (Object.keys(patch) as Setting[]).every(name => patch[name] === inputs[name] || name === 'protectedU')
    return {
      id: Object.values(patch)
        .slice(0, key === 'open' ? 2 : 1)
        .join('-'),
      patch: now ? {} : patch,
      now,
      words: wordsFor(key, after),
      blocked: now ? undefined : blocked,
      follows
    }
  })
  if (!list.some(item => item.now) && key !== 'example')
    list.unshift({ id: 'now', patch: {}, now: true, own: true, words: wordsFor(key, inputs) })
  return list
}

const all = (Object.keys(defaults) as Setting[]).filter(key => key !== 'json')
const fileName = (file: File | undefined) => (file ? [file.name, file.size, file.lastModified].join('/') : '')
/** A name for a house and its weather: what sets it apart from the example. Two houses with one name are one house. */
export function signature(inputs: Inputs, files: WeatherFiles = {}) {
  const own = all
    .filter(key => (key === 'example' || relevant(key, inputs)) && inputs[key] !== defaults[key])
    .map(key => key + '=' + inputs[key])
  if (inputs.example === 'custom') own.push(inputs.json)
  if (inputs.climate === 'csv') own.push(fileName(files.bc), fileName(files.d))
  return own.join(' ') || 'example'
}
