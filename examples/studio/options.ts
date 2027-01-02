// The settings of the house as choices: plain words, the value the calculation uses, and what each choice changes.
import { colourChoices, colourWords, hasColour } from './colours.ts'
import { L, inFull, n } from './i18n.ts'
import { defaults, houses, isDrawn, largestBay } from './model.ts'
import { steps, inertiaNames, relevant, shutterWords, sideWords } from './changes.ts'
import { toSide, wallSides } from './wall-side.ts'
import { equipmentKeys, equipmentWords, offers, refusal, sizeOffer, sizes } from './equipment.ts'
import { rangeOf } from './ranges.ts'
import { climateNames } from './climates.ts'
import { bothOf, resistanceOf, transmittanceOf } from './insulation.ts'
import type { Insulated } from './insulation.ts'
import { zones, climates, cityOf, stationOf, figuresOf } from './weather.ts'
import { controlRange, facts, placeName, siteOf } from './own.ts'
import { closedBehind } from './glazing.ts'
import { panesOf } from './pane-words.ts'
import { isOfficeKey, officeKeys, officeTitles, officeValues, officeWords } from './office-house.ts'
import type { OfficeKey } from './office-house.ts'
import { isDeclaration, isDescribed, isOffices } from './house-kind.ts'
import { mark, rules } from './rules.ts'
import type { Example, Inputs, NumberSetting, Patch, Rules, Setting, WeatherFiles } from './types.ts'
import type { SteppedSetting } from './changes.ts'
import type { EquipmentKey, Offer } from './equipment.ts'

const U = ' W/(m²·K)'
/** The settings that have a line of their own beside the picture. The others are set with one of them. */
export type Offered = Exclude<Setting, 'climate' | 'json' | 'own' | 'side' | 'protectedU' | 'psi'>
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
  fans: L('Ventilateurs de plafond', 'Ceiling fans'),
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
  wallColour: L('Couleur des murs', 'Colour of the walls'),
  roofColour: L('Couleur du toit', 'Colour of the roof'),
  q4: L('Étanchéité à l’air', 'Airtightness'),
  slab: L('Isolation du sol', 'Ground floor insulation'),
  joint: L('Ponts thermiques', 'Thermal bridges'),
  wallSide: L('Place de l’isolant des murs', 'Place of the wall insulation'),
  inertia: L('Poids de la construction', 'Weight of the construction'),
  width: L('Largeur de la maison', 'Width of the house'),
  turn:
    inputs && isDrawn(inputs.example)
      ? L('Rotation du plan', 'Rotation of the plan')
      : L('Côté de la grande baie', 'Side of the large window'),
  filing: L('Date du permis', 'Permit date'),
  ...officeTitles()
})

export const groups = (inputs: Inputs) =>
  (
    [
      [L('Où et quand', 'Where and when'), ['zone', 'future', 'filing']],
      [
        L('Le bâti', 'The fabric'),
        ['wall', 'wallSide', 'roof', 'slab', 'glass', 'q4', 'joint', 'inertia', 'wallColour', 'roofColour']
      ],
      [L('Forme et fenêtres', 'Shape and windows'), ['example', 'size', 'width', 'turn', 'bay', 'open', 'shutters']],
      [L('Équipements', 'Equipment'), equipmentKeys],
      [L('Les bureaux', 'The offices'), officeKeys]
    ] as [title: string, keys: Offered[]][]
  )
    .map(([title, keys]): [title: string, keys: Offered[]] => [
      title,
      // A described house is another one: its shape is not on trial here.
      keys.filter(
        key =>
          // Every described house has junctions, also without the floor that has a choice of its own.
          (relevant(key, inputs) || (key === 'joint' && isDescribed(inputs))) &&
          !((isDescribed(inputs) || isOffices(inputs)) && key === 'example') &&
          !(inputs.climate === 'csv' && key === 'future')
      )
    ])
    .filter(([, keys]) => keys.length)

/** The choices of a setting that the calculation takes. */
export const possible = (key: Offered, inputs: Inputs) => choices(key, inputs).filter(item => !item.blocked)
/** The settings of a house, without their groups. */
export const settingsOf = (inputs: Inputs) => groups(inputs).flatMap(([, keys]) => keys)

export type Exact = [
  field: NumberSetting,
  min: number,
  max: number,
  step: number,
  unit: string,
  digits: number,
  label: string,
  /** The same setting on another scale: the value the calculation takes, and that of the scale. */
  scale?: { name: string; read: (value: number) => number; write: (shown: number) => number }
]
const byRange = (key: NumberSetting, label: string, example?: Example): Exact => {
  const { min, max, step, unit, digits } = rangeOf(key, example)
  return [key, min, max, step, unit, digits, label]
}
const byResistance = (key: Insulated, min: number, max: number, label: string): Exact => [
  key,
  min,
  max,
  0.1,
  'm²·K/W',
  1,
  label,
  { name: 'r', read: u => resistanceOf(key, u), write: r => transmittanceOf(key, r) }
]
/** With other kinds of glazing on the plan, theirs follow from their own Uw. */
const closedName = (inputs: Inputs) =>
  L('Uw volet fermé', 'Uw shutter closed') + (panesOf(inputs) ? L(', vitrage A', ', glazing A') : '')
/** The exact values a setting accepts. */
export function exacts(key: Offered, inputs: Inputs): Exact[] {
  const attic = inputs.example === 'attic'
  switch (key) {
    case 'wall':
      return [byResistance('wall', 1.5, 12, L('R des murs', 'Wall R')), byRange('wall', L('U des murs', 'Wall U'))]
    case 'roof':
      return [
        byResistance('roof', 1.9, 16.5, attic ? L('R du plafond', 'Ceiling R') : L('R du toit', 'Roof R')),
        byRange('roof', attic ? L('U du plafond', 'Ceiling U') : L('U du toit', 'Roof U'))
      ]
    case 'glass':
      return [
        byRange('glass', panesOf(inputs) ? L('Uw du vitrage A', 'Uw of glazing A') : L('Uw de la fenêtre', 'Window Uw'))
      ]
    case 'shutters':
      return inputs.shutters ? [byRange('protectedU', closedName(inputs))] : []
    case 'q4':
      return [byRange('q4', 'Q4Pa-surf')]
    case 'slab':
      return [byRange('slab', L('R de l’isolant', 'R of the insulation'))]
    case 'width':
      return [byRange('width', L('Largeur', 'Width'))]
    case 'bay':
      return [byRange('bay', L('Surface de la baie', 'Area of the window'), inputs.example)]
    case 'open':
      return relevant('side', inputs)
        ? [byRange('open', L('Grande baie', 'Large window')), byRange('side', L('Autres fenêtres', 'Other windows'))]
        : [byRange('open', L('Part ouvrable', 'Openable share'))]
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

/** Where a house stands: the department of a described one, or the town of the weather. */
export const placeOf = (inputs: Inputs) => (isDescribed(inputs) && placeName(inputs)) || cityOf(inputs.zone)
const stepWord = (key: SteppedSetting, value: number) =>
  steps()[key].find(([step]) => Math.abs(step - value) < 1e-9)?.[1] ?? L('sur mesure', 'custom')
const futureWords = ({ zone, future, example }: Inputs): Words => {
  const [name, when] = climateNames()[future].split(' · '),
    figures = example === 'custom' ? undefined : figuresOf(zone, future, rules())
  return [
    name,
    when +
      (figures
        ? L(
            `, moyenne ${n(figures.meanC, 1)} °C, pointe ${n(figures.heatwaveMaxC, 1)} °C`,
            `, mean ${n(figures.meanC, 1)} °C, peak ${n(figures.heatwaveMaxC, 1)} °C`
          ) +
          // The result of the change gives the temperature that was calculated with.
          (figures.heatwaveMaxC > 50 ? L(', calculée à 50 °C au plus', ', calculated at 50 °C at most') : '')
        : '')
  ]
}
const turnWords = ({ turn, example }: Inputs): Words =>
  isDrawn(example)
    ? [
        turn ? turn + '°' : L('sans rotation', 'not turned'),
        turn ? L('dans le sens horaire', 'clockwise') : L('le séjour regarde le sud', 'the living room faces south')
      ]
    : [
        [L('au sud', 'south'), L('à l’ouest', 'west'), L('au nord', 'north'), L('à l’est', 'east')][turn / 90],
        turn
          ? L('toute la maison pivote avec elle', 'the whole house turns with it')
          : L('la grande baie regarde le sud', 'the large window faces south')
      ]
const openWords = (inputs: Inputs): Words => {
  const { open, side } = inputs
  return relevant('side', inputs)
    ? [
        opening(open, side) ?? L('sur mesure', 'custom'),
        L(
          `surface libre : baie ${inFull(open, 0)} %, autres ${inFull(side, 0)} %`,
          `free area: large window ${inFull(open, 0)}%, others ${inFull(side, 0)}%`
        )
      ]
    : [
        opening(open, open) ?? L('sur mesure', 'custom'),
        L(`surface libre : ${inFull(open, 0)} % de la fenêtre`, `free area: ${inFull(open, 0)}% of the window`)
      ]
}
const inWords: Record<Exclude<Offered, EquipmentKey | OfficeKey>, (inputs: Inputs) => Words> = {
  wall: ({ wall }) => [stepWord('wall', wall), bothOf('wall', wall)],
  roof: ({ roof }) => [stepWord('roof', roof), bothOf('roof', roof)],
  glass: ({ glass }) => [stepWord('glass', glass), 'Uw = ' + inFull(glass, 2) + U],
  q4: ({ q4 }) => [stepWord('q4', q4), 'Q4Pa-surf = ' + inFull(q4, 2) + ' m³/(h·m²)'],
  slab: ({ slab }) => [stepWord('slab', slab), 'R = ' + inFull(slab, 2) + ' m²·K/W'],
  joint: inputs => {
    const { joint, psi } = inputs
    if (relevant('joint', inputs))
      return [
        stepWord('joint', joint),
        L('plancher d’étage, ψ = ', 'upper floor, ψ = ') + inFull(joint, 2) + ' W/(m·K)'
      ]
    return [psi ? L('sur mesure', 'custom') : L('détails courants', 'usual details'), '']
  },
  shutters: inputs => {
    const { shutters, protectedU } = inputs,
      { closesOften: often, closesSeldom: seldom } = controlRange,
      end = ({ eclimAutoLux, tophLimHighC }: typeof often | typeof seldom) =>
        '(' + n(eclimAutoLux, 0) + '\u00a0lux, ' + tophLimHighC + '\u00a0°C)'
    return [
      shutterWords(inputs),
      !shutters
        ? L('fenêtres sans protection', 'windows without protection')
        : shutters === true || shutters === 'motor'
          ? closedName(inputs) + ' = ' + inFull(protectedU, 2) + U
          : L(
              `calculés deux fois : fermés souvent ${end(often)} et rarement ${end(seldom)}`,
              `calculated twice: closed often ${end(often)} and seldom ${end(seldom)}`
            )
    ]
  },
  wallColour: inputs => colourWords('wallColour', inputs),
  roofColour: inputs => colourWords('roofColour', inputs),
  wallSide: sideWords,
  inertia: ({ inertia }) => [
    inertiaNames()[inertia - 1],
    L('classe d’inertie quotidienne ', 'daily inertia class ') + inertia + L(' sur 5', ' of 5')
  ],
  bay: inputs => [
    inFull(inputs.bay, 1) + ' m²',
    isDrawn(inputs.example)
      ? L('les autres fenêtres ne changent pas', 'the other windows do not change')
      : L(
          `les autres fenêtres font ${n(9.5 * scaleOf(inputs), 1)} m² ensemble`,
          `the other windows add up to ${n(9.5 * scaleOf(inputs), 1)} m²`
        )
  ],
  width: inputs => [
    inFull(inputs.width, 1) + ' × ' + n((80 * scaleOf(inputs)) / inputs.width, 1) + ' m',
    L(`surface intérieure de ${n(80 * scaleOf(inputs), 0)} m²`, `${n(80 * scaleOf(inputs), 0)} m² interior area`)
  ],
  size: ({ size }) => [inFull(size, 0) + ' m²', L('habitables, sur un niveau', 'of living area, on one level')],
  open: openWords,
  zone: inputs => {
    const { zone } = inputs,
      own = isDescribed(inputs) ? siteOf(inputs) : {}
    return [placeOf(inputs), 'zone ' + zone + ' · ' + (own.altitude ?? stationOf(zone).altitude) + ' m']
  },
  future: futureWords,
  turn: turnWords,
  example: ({ example }) => {
    const [, name, note] = houses().find(([id]) => id === example)!
    return [name, note]
  },
  filing: ({ filing }) => [
    filing || L('sans date', 'no date'),
    L('fixe l’édition du plafond', 'sets the edition of the ceiling')
  ]
}
const isMachine = (key: Setting): key is EquipmentKey => equipmentKeys.includes(key as EquipmentKey)
/** One setting of a house in words, and the value behind them. */
export const wordsFor = (key: Offered, inputs: Inputs): Words =>
  isOfficeKey(key)
    ? [officeWords(key, inputs)[0], officeWords(key, inputs)[1]]
    : isMachine(key)
      ? equipmentWords(key, inputs)
      : inWords[key](inputs)

/** The inputs that turn a house into another type of house. All else stays, unless it comes from a declaration. */
const toExample = (id: Example, inputs: Inputs): Patch =>
  isDeclaration(inputs)
    ? {
        example: id,
        bay: defaults.bay,
        shutters: defaults.shutters,
        wallColour: defaults.wallColour,
        roofColour: defaults.roofColour,
        ...Object.fromEntries((['size', 'width', 'turn', ...equipmentKeys] as const).map(key => [key, defaults[key]]))
      }
    : { example: id, bay: Math.min(inputs.bay, largestBay(id)) }
const patches: Partial<Record<Offered, (inputs: Inputs) => Patch[]>> = {
  zone: () => zones.map(zone => ({ zone })),
  future: () => climates.map(future => ({ future })),
  wall: () => steps().wall.map(([wall]) => ({ wall })),
  roof: () => steps().roof.map(([roof]) => ({ roof })),
  q4: () => steps().q4.map(([q4]) => ({ q4 })),
  slab: () => steps().slab.map(([slab]) => ({ slab })),
  joint: inputs => (relevant('joint', inputs) ? steps().joint.map(([joint]) => ({ joint })) : []),
  glass: inputs => steps().glass.map(([glass]) => ({ glass, protectedU: closedBehind(inputs, glass) })),
  shutters: ({ example }) =>
    (example === 'mine' ? ([true, 'motor', 'auto', false] as const) : [true, false]).map(shutters => ({ shutters })),
  wallColour: inputs => colourChoices('wallColour', inputs).map(wallColour => ({ wallColour })),
  roofColour: inputs =>
    hasColour('roofColour', inputs) ? colourChoices('roofColour', inputs).map(roofColour => ({ roofColour })) : [],
  wallSide: inputs => wallSides.map(side => toSide(inputs, side)),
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
const officePatches = (key: OfficeKey): Patch[] => officeValues[key].map(value => ({ [key]: value }))
const toExamples = (inputs: Inputs): Offer[] =>
  houses()
    .filter(([id]) => id !== 'custom' && id !== 'mine' && id !== 'offices')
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
        : (isOfficeKey(key) ? officePatches(key) : (patches[key]?.(inputs) ?? [])).map(patch => ({ patch }))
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

const all = (Object.keys(defaults) as Setting[]).filter(key => key !== 'json' && key !== 'own')
const fileName = (file: File | undefined) => (file ? [file.name, file.size, file.lastModified].join('/') : '')
/** A name for a house and its weather: what sets it apart from the example. Two houses with one name are one house. */
export function signature(inputs: Inputs, files: WeatherFiles = {}, by: Rules = rules()) {
  const own = all
    .filter(key => (key === 'example' || relevant(key, inputs)) && inputs[key] !== defaults[key])
    .map(key => key + '=' + inputs[key])
  if (isDeclaration(inputs)) own.push(inputs.json)
  if (isDescribed(inputs)) own.push(facts(inputs.own))
  if (inputs.climate === 'csv') own.push(fileName(files.bc), fileName(files.d))
  return (own.join(' ') || 'example') + mark(by)
}
