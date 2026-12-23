// From the controls to an editable declaration. Every edited value is recorded in the source text,
// so a saved input says which numbers are studio hypotheses.
import {
  exampleHouse,
  exampleShell,
  exampleSystems,
  exampleDrawing,
  examplePitched,
  exampleAttic,
  exampleFloorCooling,
  exampleFloorPv,
  exampleFloorCet,
  exampleVariableFlow,
  exampleLogs,
  exampleGasWater,
  exampleCombi
} from '../../dist/index.js'
import { L } from './i18n.ts'
import { siteOfZone } from './weather.ts'
import { rated, hygro, shuttered } from './typical.ts'
import { equipped } from './equip.ts'
import type { Declared, Example, Inputs, Site, System } from './types.ts'
import type { BioclimaticDeclaration, Drawing, ExampleSystem, House } from '../../dist/index.js'

export const defaults: Readonly<Inputs> = Object.freeze({
  example: 'rectangle',
  system: 'typical',
  width: 10,
  bay: 8.5,
  wall: 0.22,
  roof: 0.11,
  glass: 1.25,
  protectedU: 1.06,
  shutters: true,
  open: 40,
  side: 80,
  turn: 0,
  filing: '',
  inertia: 3,
  q4: 0.5,
  climate: 'open',
  zone: 'H2b',
  future: 'now',
  json: ''
})

export const houses = (): [id: Example, name: string, note: string][] => [
  [
    'rectangle',
    L('Plain-pied rectangulaire', 'Single-storey rectangle'),
    L('76 m² habitables, toit terrasse', '76 m² living area, flat roof')
  ],
  ['shell', L('Enveloppe seule', 'Shell only'), L('Bbio sans équipement', 'Bbio without equipment')],
  [
    'drawing',
    L('Plan en L', 'L-shaped plan'),
    L('76 m² habitables, baies positionnées', '76 m² living area, positioned windows')
  ],
  [
    'pitched',
    L('Étage sous rampants', 'Heated gable'),
    L('2 niveaux, toiture chauffée', '2 storeys, heated roof space')
  ],
  [
    'attic',
    L('Étage sous combles perdus', 'Unheated attic'),
    L('2 niveaux, plafond isolé', '2 storeys, insulated ceiling')
  ],
  ['custom', L('JSON personnalisé', 'Custom JSON'), L('Votre déclaration', 'Your own declaration')]
]

const extra: Partial<Record<System, () => House>> = {
  typical: () => hygro(rated(exampleHouse('air-water'))),
  hygro: () => hygro(exampleHouse('electric')),
  'variable-flow': exampleVariableFlow,
  logs: exampleLogs,
  'gas-water': exampleGasWater,
  combi: exampleCombi,
  'floor-cooling': exampleFloorCooling,
  'floor-pv': exampleFloorPv,
  'floor-cet': exampleFloorCet
}

export const systems = (): Record<System, [name: string, note: string]> => ({
  typical: [
    L('Maison neuve courante', 'Typical new house'),
    L(
      'Pompe à chaleur air/eau certifiée (COP 4,5 à 7/35 °C) pour le chauffage et l’eau chaude, ventilation hygroréglable B.',
      'Certified air-to-water heat pump (COP 4.5 at 7/35 °C) for heating and hot water, humidity-controlled ventilation (hygro B).'
    )
  ],
  hygro: [
    L('Électrique + ventilation hygroréglable', 'Electric + humidity-controlled ventilation'),
    L(
      'Panneaux et ballon électriques, ventilation simple flux hygroréglable B.',
      'Electric panels and tank with humidity-controlled single-flow ventilation (hygro B).'
    )
  ],
  electric: [
    L('Panneaux électriques', 'Electric panels'),
    L('Panneaux rayonnants de 5 kW et ballon électrique de 200 L.', '5 kW wall panels and a 200 L electric tank.')
  ],
  'electric-pv': [
    L('Électrique + photovoltaïque', 'Electric + PV'),
    L(
      'Panneaux et ballon électriques, 3,2 kWc en toiture.',
      'Electric panels and tank with 3.2 kWp of roof-mounted PV.'
    )
  ],
  'double-flow': [
    L('Électrique + double flux', 'Electric + heat recovery'),
    L(
      'Panneaux et ballon électriques, ventilation double flux avec échangeur à 75 %.',
      'Electric panels and tank with balanced ventilation and a 75% exchanger.'
    )
  ],
  'air-air': [
    L('Pompe à chaleur air/air', 'Air-to-air heat pump'),
    L(
      'Split réversible avec refroidissement actif et chauffe-eau thermodynamique.',
      'Reversible split with active cooling and a heat pump water heater.'
    )
  ],
  'air-water': [
    L('Pompe à chaleur air/eau', 'Air-to-water heat pump'),
    L(
      'Une PAC alimente les radiateurs et un ballon indirect.',
      'One heat pump supplies radiators and an indirect tank.'
    )
  ],
  'variable-flow': [
    L('Radiateurs + loi d’eau', 'Radiators + outdoor reset'),
    L(
      'PAC partagée, radiateurs à débit variable, température de départ pilotée par l’extérieur.',
      'A shared heat pump supplies radiators at variable flow. Outdoor temperature sets the supply temperature.'
    )
  ],
  'floor-cooling': [
    L('Plancher chauffant + clim séparée', 'Heating floor + separate AC'),
    L(
      'Une PAC air/eau chauffe la dalle et le ballon. Un split air/air séparé rafraîchit.',
      'An air-to-water pump heats the slab and tank. A separate air-to-air split cools the room.'
    )
  ],
  'floor-cet': [
    L('Plancher chauffant + CET indépendant', 'Heating floor + independent tank'),
    L(
      'PAC air/eau en chauffage seul et chauffe-eau thermodynamique sans appoint.',
      'A heating-only air-to-water pump and a separate heat pump water heater without backup.'
    )
  ],
  'floor-pv': [
    L('Plancher chauffant + PV', 'Heating floor + PV'),
    L(
      'PAC air/eau en chauffage seul, chauffe-eau thermodynamique et 3,2 kWc de PV.',
      'A heating-only air-to-water pump and heat pump water heater share 3.2 kWp of PV.'
    )
  ],
  gas: [
    L('Chaudière gaz à condensation', 'Condensing gas boiler'),
    L(
      'Chauffage gaz par radiateurs et ballon électrique séparé.',
      'Gas heating with radiators and a separate electric tank.'
    )
  ],
  combi: [
    L('Chaudière gaz mixte', 'Gas combi boiler'),
    L(
      'Une chaudière à condensation chauffe les radiateurs et l’eau à la demande.',
      'One condensing gas boiler serves the radiators and heats tap water on demand.'
    )
  ],
  'gas-water': [
    L('Électrique + chauffe-eau gaz', 'Electric + gas water heater'),
    L(
      'Panneaux électriques et chauffe-eau gaz instantané de 21 kW, sans ballon.',
      'Electric heating panels and a 21 kW instantaneous gas water heater. No storage tank.'
    )
  ],
  logs: [
    L('Poêle à bûches + panneaux', 'Log stove + electric panels'),
    L(
      'Un poêle à chargement manuel assiste les panneaux. Ballon électrique.',
      'A manually fired stove helps the electric panels. An electric cylinder serves the taps.'
    )
  ],
  pellet: [
    L('Poêle à granulés', 'Pellet stove'),
    L(
      'Poêle à granulés avec panneaux d’appoint et ballon électrique.',
      'Pellet stove with supplementary panels and an electric tank.'
    )
  ]
})
/** The packages by the energy that heats the rooms or the water, for the ranking: [id, name, packages]. */
export const families = (): [id: string, name: string, packages: System[]][] => [
  [
    'pump',
    L('Pompe à chaleur', 'Heat pump'),
    ['typical', 'air-air', 'air-water', 'variable-flow', 'floor-cooling', 'floor-cet', 'floor-pv']
  ],
  ['electric', L('Tout électrique', 'All electric'), ['electric', 'electric-pv', 'hygro', 'double-flow']],
  ['gas', L('Gaz', 'Gas'), ['gas', 'combi', 'gas-water']],
  ['wood', L('Bois', 'Wood'), ['logs', 'pellet']]
]
/** What sets a package apart from the others of its family: short enough for one line beside its figures. */
export const inFamily = (): Partial<Record<System, string>> => ({
  typical: L('Air/eau certifiée', 'Certified unit'),
  'air-air': L('Air/air, clim', 'Air-to-air, AC'),
  'air-water': L('Radiateurs', 'Radiators'),
  'variable-flow': L('Loi d’eau', 'Outdoor reset'),
  'floor-cooling': L('Plancher, clim', 'Floor, AC'),
  'floor-cet': L('Plancher, ballon', 'Floor, own tank'),
  'floor-pv': L('Plancher, solaire', 'Floor, solar'),
  hygro: L('Hygroréglable', 'Humidity vents'),
  electric: L('Panneaux seuls', 'Panels only'),
  'electric-pv': L('Avec solaire', 'With solar'),
  'double-flow': L('Double flux', 'Heat recovery'),
  gas: L('Chaudière', 'Boiler'),
  combi: L('Chaudière mixte', 'Combi boiler'),
  'gas-water': L('Eau chaude seule', 'Hot water only'),
  logs: L('Poêle à bûches', 'Log stove'),
  pellet: L('Poêle à granulés', 'Pellet stove')
})
export const systemKeys = (Object.keys(systems()) as System[]).filter(
  key => exampleSystems.includes(key as ExampleSystem) || key in extra
)

type Drawn = 'drawing' | 'pitched' | 'attic'
const drawings: Record<Drawn, () => Drawing> = { drawing: exampleDrawing, pitched: examplePitched, attic: exampleAttic }
export const isDrawn = (example: Example): example is Drawn => example in drawings
export const isSection = (example: Example) => example === 'pitched' || example === 'attic'
/** The largest living-room window, in m²: a two-storey house is shorter. */
export const largestBay = (example: Example) => (isSection(example) ? 10 : 16)

/** What two storeys change in a package, or nothing. It is said before the choice is made. */
export function onTwoStoreys(system: System) {
  switch (system) {
    case 'air-air':
      return L(
        'Sur deux niveaux, il y a une unité intérieure par étage.',
        'On two storeys there is one indoor unit per floor.'
      )
    case 'floor-cooling':
    case 'floor-cet':
    case 'floor-pv':
      return L(
        'Sur deux niveaux, seule la dalle du rez-de-chaussée chauffe : le calcul ne connaît pas de plancher chauffant à l’étage.',
        'On two storeys only the ground-floor slab heats: the calculation knows no heating floor upstairs.'
      )
    case 'logs':
    case 'pellet':
      return L(
        'Sur deux niveaux, le poêle est dans le séjour, au rez-de-chaussée, et deux chambres et la salle de bains sont à l’étage.',
        'On two storeys the stove stands in the living room downstairs. Two bedrooms and the bathroom are upstairs.'
      )
  }
  return undefined
}

/** `target` is any part of a declaration that names its source. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the parts have no type in common, and the library declares them read-only
function change(target: any, key: string, value: number, description: string) {
  if (target[key] === value) return
  target[key] = value
  target.source += ' · Studio assumption for ' + description + ' = ' + value
}

/** Build the declaration for the current controls. Throws on invalid custom JSON. */
export function declare(inputs: Inputs): Declared {
  const type = inputs.example
  if (type === 'custom') {
    const value = JSON.parse(inputs.json)
    // An expanded envelope study (BioclimaticDeclaration, for example an imported RSEE) keeps its site in the building.
    const site = siteOfDeclaration(value)
    if (!site || typeof site !== 'object')
      throw new Error(
        L(
          'Fournissez une déclaration House, Drawing, Shell ou ShellDrawing avec son site.',
          'Provide a House, Drawing, Shell or ShellDrawing JSON document with its site.'
        )
      )
    return value
  }
  const drawn = isDrawn(type),
    kit = () => extra[inputs.system]?.() ?? exampleHouse(inputs.system as ExampleSystem)
  // Changed in place below, across the four kinds of house: the library checks the result.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let house: any =
    type === 'shell'
      ? exampleShell()
      : drawn
        ? inputs.system === 'electric'
          ? drawings[type]()
          : equipped(drawings[type](), kit())
        : kit()
  if (inputs.shutters) house = shuttered(house, inputs.protectedU)
  if (type === 'shell' && inputs.filing) {
    // Facts about the flat-roof teaching house only. Imported files own their filing.
    house.bbioFiling = {
      permitDepositDate: inputs.filing,
      applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
      noiseBasis: 'CHAPTER_V_ESTABLISHED',
      finishedAtticFloorAreaBelow1p8: 0
    }
    if (inputs.filing >= '2026-07-01')
      house.bbioFiling.ceilingHeight = {
        basis: 'UNIFORM_HABITABLE_CEILING_HEIGHT',
        meters: 2.5,
        source: 'Classroom shell · uniform 2.5 m throughout the 76 m² dwelling'
      }
  }
  // The example houses stand at the reference weather station of the chosen zone.
  house.site = { ...house.site, ...siteOfZone(inputs.zone) }
  const envelope = house.envelope
  const wall = drawn ? envelope.wallConstructions.masonry : envelope.wall
  change(wall, 'uValue', inputs.wall, 'wall U in W/(m²·K)')
  const top =
    type === 'attic' ? envelope.ceiling : type === 'pitched' ? envelope.roofConstructions.tiles : envelope.roof
  change(top, 'uValue', inputs.roof, (type === 'attic' ? 'ceiling' : 'roof') + ' U in W/(m²·K)')
  const glazing = envelope.windowTypes.clear
  change(glazing, 'uValue', inputs.glass, 'window U in W/(m²·K)')
  change(glazing, 'aouvMaxFraction', inputs.open / 100, 'maximum opening fraction')
  if (house.inertia?.daily && house.inertia.daily.inertiaClass !== inputs.inertia)
    house.inertia.daily.inertiaClass = inputs.inertia
  if ('q4PaSurf' in house) house.q4PaSurf = inputs.q4
  if (drawn) {
    if (!isSection(type)) house.house.rotationClockwiseDegrees = inputs.turn
    const ground = isSection(type) ? house.house.levels[0].drawing : house.house
    const bay = ground.bays.find((item: { id: string }) => item.id === 'living')
    bay.widthM = inputs.bay / bay.heightM
  } else {
    const geometry = house.geometry
    geometry.depthM = (geometry.widthM * geometry.depthM) / inputs.width
    geometry.widthM = inputs.width
    for (const bridge of envelope.bridges.slice(0, 2)) bridge.lengthM = 2 * (inputs.width + geometry.depthM)
    envelope.windows.find((window: { facade: string }) => window.facade === 'SOUTH').areaM2 = inputs.bay
    // New houses of this size have about 18 m² of windows and a ground floor near U = 0.17 W/(m²·K)
    // (observatory medians). The example's side windows and slab insulation are set accordingly.
    // The large bay slides. The other windows are casements, which open wider (Annexe III §5.13.3.2.4, Table 44: 40 % and 80 %).
    envelope.windowTypes.casement = {
      ...structuredClone(glazing),
      aouvMaxFraction: inputs.side / 100,
      openingType: 'française',
      source:
        glazing.source + ' · Studio assumption for casement windows: maximum opening fraction = ' + inputs.side / 100
    }
    for (const [facade, area] of [
      ['WEST', 3.5],
      ['EAST', 3.5],
      ['NORTH', 2.5]
    ])
      Object.assign(
        envelope.windows.find((window: { facade: string }) => window.facade === facade),
        { areaM2: area, typeId: 'casement' }
      )
    envelope.slab = {
      ...envelope.slab,
      effectiveFloorResistance: 4.49,
      source:
        envelope.slab.source +
        ' · Studio assumption for slab insulation resistance in m²·K/W = 4.49 and side windows = 3.5, 3.5 and 2.5 m²'
    }
  }
  return house
}

/** A point of the plan, or of the picture. */
export type Point = readonly [number, number]
/** A window or a door on an edge of the footprint, in metres. */
export interface Bay {
  index: number
  edge: number
  start: number
  width: number
  sill: number
  height: number
  areaM2: number
}
/** What a house looks like. With a `ridge` it has a gable; `attic` says that the space under it is not heated. */
export interface Massing {
  footprint: Point[]
  faces: string[]
  height: number
  windows: Bay[]
  rotation: number
  /** The declaration does not say where the windows stand. */
  schematic: boolean
  ridge?: number
  ridgeAxis?: 'x' | 'y'
  attic?: boolean
  floors?: number[]
}
const facades = ['SOUTH', 'EAST', 'NORTH', 'WEST']

/** What every plan of the library draws of a storey, and of a house with several. */
interface Storey {
  exteriorVertices: { xM: number; yM: number }[]
  faces: { id: string }[]
  bays?: { faceId: string; startM: number; widthM: number; sillM: number; heightM: number }[]
  exteriorHeightM: number
  rotationClockwiseDegrees?: number
}
interface Plan extends Storey {
  levels?: { drawing: Storey; elevationM: number }[]
  roofProfile?: { exteriorEavesHeightM: number; exteriorRidgeHeightM: number }
  ridgeAxis?: string
  occupancy?: string
}
/**
 * A drawable massing in metres: footprint counter-clockwise from the south-west corner with y to the north,
 * openings positioned along the edges and an optional gable. Compact houses have no declared opening
 * positions, so their windows are centred and only their areas are exact.
 */
export function massing(house: Declared): Massing | undefined {
  if (!house || typeof house !== 'object') return undefined
  try {
    if ('geometry' in house && house.geometry?.widthM) {
      const { widthM: w, depthM: d, heightM: z } = house.geometry as { widthM: number; depthM: number; heightM: number }
      const windows = (house.envelope?.windows ?? []).map((bay, index) => {
        const edge = facades.indexOf(bay.facade)
        const length = edge % 2 ? d : w
        const height = Math.min(z - 0.5, bay.areaM2 > 4 ? 2.05 : 1.25)
        const width = Math.min(length - 0.4, bay.areaM2 / height)
        return {
          index,
          edge,
          start: (length - width) / 2,
          width,
          sill: bay.areaM2 > 4 ? 0.15 : 0.9,
          height,
          areaM2: bay.areaM2
        }
      })
      return {
        footprint: [
          [0, 0],
          [w, 0],
          [w, d],
          [0, d]
        ],
        faces: ['south', 'east', 'north', 'west'],
        height: z,
        windows,
        rotation: 0,
        schematic: true
      }
    }
    const plan = (house as Drawing).house as Plan | undefined
    if (!plan) return undefined
    const levels: (Storey & { elevation: number })[] = plan.levels?.map(level => ({
      ...level.drawing,
      elevation: level.elevationM
    })) ?? [{ ...plan, elevation: 0 }]
    const ground = levels[0]
    const footprint = ground.exteriorVertices.map((v): Point => [v.xM, v.yM])
    const faces = ground.faces.map(face => face.id)
    const windows: Bay[] = []
    for (const level of levels)
      for (const bay of level.bays ?? []) {
        windows.push({
          index: windows.length,
          edge: level.faces.findIndex(face => face.id === bay.faceId),
          start: bay.startM,
          width: bay.widthM,
          sill: level.elevation + bay.sillM,
          height: bay.heightM,
          areaM2: bay.widthM * bay.heightM
        })
      }
    const top = levels.at(-1)!
    const result: Massing = {
      footprint,
      faces,
      windows,
      rotation: ground.rotationClockwiseDegrees ?? 0,
      schematic: false,
      height: top.elevation + top.exteriorHeightM
    }
    if (plan.roofProfile) {
      result.height = top.elevation + plan.roofProfile.exteriorEavesHeightM
      result.ridge = top.elevation + plan.roofProfile.exteriorRidgeHeightM
      result.ridgeAxis = plan.ridgeAxis === 'NORTH_SOUTH' ? 'y' : 'x'
      result.attic = plan.occupancy === 'LOST_ATTIC'
      result.floors = levels.map(level => level.elevation).slice(1)
    }
    return result
  } catch {
    return undefined
  }
}

/** The site of a compact declaration, or the location of an expanded envelope study. */
export const siteOfDeclaration = (house: Declared) =>
  (house as House)?.site ?? (house as BioclimaticDeclaration)?.building?.location
/** True for an expanded envelope study, which has component lists in place of a drawable geometry. */
export const isExpanded = (house: Declared): house is BioclimaticDeclaration =>
  Boolean((house as BioclimaticDeclaration)?.building) && !(house as House)?.site

export function siteText(site: Site) {
  const zone = site.climateZone ?? site.zone
  return zone + ' · ' + site.altitude + ' m · ' + site.latitude + '°, ' + site.longitude + '°'
}
