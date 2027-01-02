// From the controls to an editable declaration. Every edited value is recorded in the source text,
// so a saved input says which numbers are studio hypotheses.
import { gablesIn, roofOver } from './roof-any.ts'
import { withFans } from './fans.ts'
import type { Colour } from './colours.ts'
import { shadesOf, type Shades } from './shades.ts'
import type { Cover, GarageOpening } from './plan-house.ts'
import { exampleShell, exampleDrawing, examplePitched, exampleAttic, isShaped, measureShape } from '../../dist/index.js'
import { L } from './i18n.ts'
import { siteOfZone } from './weather.ts'
import { shuttered } from './typical.ts'
import { equipment, equipped, sized } from './equip.ts'
import { inTheCold } from './air-living.ts'
import { write, zoneFor, type Own } from './own.ts'
import { declareOffices, usualOffices } from './office-house.ts'
import { intoShape } from './own-house.ts'
import type { Declared, Example, Inputs, Site } from './types.ts'
import { stripsOf } from './soil.ts'
import type { Strip } from './soil.ts'
import type { BioclimaticDeclaration, Drawing, House, HouseShape } from '../../dist/index.js'

export const defaults: Readonly<Inputs> = Object.freeze({
  example: 'rectangle',
  heat: 'pump',
  water: 'same',
  vent: 'hygro',
  cooling: false,
  fans: 'none',
  solar: false,
  size: 76,
  width: 10,
  bay: 8.5,
  wall: 0.22,
  roof: 0.11,
  glass: 1.25,
  protectedU: 1.06,
  shutters: true,
  wallSide: 'inside',
  wallColour: 'usual',
  roofColour: 'usual',
  open: 40,
  side: 80,
  turn: 0,
  filing: '',
  inertia: 3,
  q4: 0.5,
  slab: 4.49,
  joint: 0.26,
  psi: '',
  climate: 'open',
  zone: 'H2b',
  future: 'now',
  json: '',
  own: '',
  ...usualOffices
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
  ['mine', L('Maison décrite', 'Described house'), L('la vôtre, d’après vos réponses', 'your own, from your answers')],
  ['offices', L('Bureaux', 'Offices'), L('d’après neuf réglages', 'from nine settings')],
  ['custom', L('JSON personnalisé', 'Custom JSON'), L('Votre déclaration', 'Your own declaration')]
]

type Drawn = 'drawing' | 'pitched' | 'attic'
const drawings: Record<Drawn, () => Drawing> = { drawing: exampleDrawing, pitched: examplePitched, attic: exampleAttic }
export const isDrawn = (example: Example): example is Drawn => example in drawings
export const isSection = (example: Example) => example === 'pitched' || example === 'attic'
/** The largest living-room window, in m²: a two-storey house is shorter. */
export const largestBay = (example: Example) => (isSection(example) ? 10 : 16)

/** `target` is any part of a declaration that names its source. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the parts have no type in common, and the library declares them read-only
function change(target: any, key: string, value: number | string, description: string) {
  if (target[key] === value) return
  target[key] = value
  target.source += ' · Studio assumption for ' + description + ' = ' + value
}

/** The rectangle at its area and width, with its windows, its slab and the bridges around it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a rectangle and a shell, changed in place
function setOut(house: any, inputs: Inputs) {
  const { geometry, envelope } = house,
    glazing = envelope.windowTypes.clear
  const { size } = inputs,
    scale = size / defaults.size
  geometry.depthM = (geometry.widthM * geometry.depthM * scale) / inputs.width
  geometry.widthM = inputs.width
  change(geometry, 'shabM2', size, 'useful area in m²')
  if (scale !== 1 && inputs.example === 'rectangle') sized(house, size, scale)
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
  ] as const)
    Object.assign(
      envelope.windows.find((window: { facade: string }) => window.facade === facade),
      { areaM2: area * scale, typeId: 'casement' }
    )
  envelope.slab = {
    ...envelope.slab,
    effectiveFloorResistance: 4.49,
    source:
      envelope.slab.source +
      ' · Studio assumption for slab insulation resistance in m²·K/W = 4.49 and side windows = ' +
      (scale === 1 ? '3.5, 3.5 and 2.5 m²' : '3.5, 3.5 and 2.5 m² for each 76 m² of useful area')
  }
}
function ownDeclaration(json: string): Declared {
  const value = JSON.parse(json)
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
/** Facts about the flat-roof teaching house only. Imported files own their filing. */
const filed = ({ filing, size }: Inputs) => ({
  permitDepositDate: filing,
  applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
  noiseBasis: 'CHAPTER_V_ESTABLISHED',
  finishedAtticFloorAreaBelow1p8: 0,
  ...(filing >= '2026-07-01'
    ? {
        ceilingHeight: {
          basis: 'UNIFORM_HABITABLE_CEILING_HEIGHT',
          meters: 2.5,
          source: `Classroom shell · uniform 2.5 m throughout the ${size} m² dwelling`
        }
      }
    : {})
})
/** The colours that somebody chose. The ceiling below an unheated attic has none. */
function painted(wall: unknown, top: unknown, { wallColour, roofColour, example }: Inputs) {
  if (wallColour !== 'usual') change(wall, 'colorClass', wallColour, 'the colour of the walls')
  if (roofColour !== 'usual' && example !== 'attic') change(top, 'colorClass', roofColour, 'the colour of the roof')
}
/** Build the declaration for the current controls. Throws on invalid custom JSON. */
export const declare = (inputs: Inputs): Declared =>
  inputs.example === 'offices' ? declareOffices(inputs) : withFans(built(inputs), inputs)
function built(inputs: Inputs): Declared {
  const type = inputs.example
  if (type === 'custom') return ownDeclaration(inputs.json)
  const drawn = isDrawn(type)
  // Changed in place below, across the four kinds of house: the library checks the result.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let house: any =
    type === 'shell' ? exampleShell() : drawn ? equipped(drawings[type](), equipment(inputs)) : equipment(inputs)
  if (inputs.shutters) house = shuttered(house, inputs.protectedU, inputs.shutters)
  if (type === 'shell' && inputs.filing) house.bbioFiling = filed(inputs)
  // The example houses stand at the reference weather station of the chosen zone.
  house.site = { ...house.site, ...siteOfZone(inputs.zone) }
  const envelope = house.envelope
  const wall = drawn ? envelope.wallConstructions.masonry : envelope.wall
  change(wall, 'uValue', inputs.wall, 'wall U in W/(m²·K)')
  const top =
    type === 'attic' ? envelope.ceiling : type === 'pitched' ? envelope.roofConstructions.tiles : envelope.roof
  change(top, 'uValue', inputs.roof, (type === 'attic' ? 'ceiling' : 'roof') + ' U in W/(m²·K)')
  painted(wall, top, inputs)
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
  } else if (type === 'mine') return intoShape(house as House, inputs)
  else {
    setOut(house, inputs)
    if (inputs.turn) turned(house, inputs.turn / 90)
  }
  inTheCold(house)
  return house
}
const round: readonly string[] = ['SOUTH', 'WEST', 'NORTH', 'EAST']
/** The rectangle after quarter turns clockwise: its windows look elsewhere, and its width becomes its depth. */
function turned(
  house: { geometry: { widthM: number; depthM: number }; envelope: { windows: { facade: string }[] } },
  quarters: number
) {
  const { geometry, envelope } = house
  for (const window of envelope.windows) window.facade = round[(round.indexOf(window.facade) + quarters) % 4]
  if (quarters % 2) [geometry.widthM, geometry.depthM] = [geometry.depthM, geometry.widthM]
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
  shades?: Shades
}
/** A door in the picture, from the ground up: that of the entrance, or the one of a garage. Its place can be a guess. */
export interface Door {
  edge: number
  start: number
  width: number
  height: number
  garage?: boolean
  guess?: boolean
}
/** A window in a slope: along the edge below it, and from the outer face of that wall into the house, in plan. */
export interface Skylight {
  index: number
  edge: number
  start: number
  width: number
  from: number
  to: number
  areaM2: number
}
export interface Screen {
  edge: number
  distance: number
  /** Above the ground floor. */
  height: number
  /** The hours of the year between which trees have leaves. Without leaves they give no shade. */
  leaves?: { fromHour: number; toHour: number }
}
/** What a house looks like. With a `ridge` it has a gable; `attic` says that the space under it is not heated. */
/**
 * The junctions that can be drawn, by the names of the library. `garageTop` and `sunspaceTop` are the edge of their roof on
 * the wall of the house, where the calculation has one: not where it meets a floor or a ceiling.
 */
export type Seam =
  | 'wallFloor'
  | 'wallRoof'
  | 'intermediateFloor'
  | 'outsideCorner'
  | 'insideCorner'
  | 'ridge'
  | 'lowerWallRoof'
  | 'roofStep'
  | 'garageEdge'
  | 'garageTop'
  | 'garageCeilingEdge'
  | 'sunspaceEdge'
  | 'sunspaceTop'
  | 'partyWallCorner'
  | 'partyWallRecess'
  | 'partyWallStep'
export type Seams = Partial<Record<Seam, number>>
export interface Massing {
  footprint: Point[]
  faces: string[]
  height: number
  windows: Bay[]
  /** The windows in the slopes, counted on from those in the walls. */
  skylights?: Skylight[]
  /** What the plan says of its entrance. The calculation has it in the walls. */
  doors?: Door[]
  rotation: number
  /** The declaration does not say where the windows stand. */
  schematic: boolean
  ridge?: number
  ridgeAxis?: 'x' | 'y'
  attic?: boolean
  floors?: number[]
  /** Rise of the slopes for each metre, for a roof over an L. */
  pitch?: number
  /** Every window has a roller shutter. */
  shutters?: boolean
  /** How wide a strip of window loses as much as each junction, in metres. Without it no junction is drawn. */
  seams?: Seams
  /** The ψ of each junction of a described shape, and its length in the whole house. */
  edges?: Partial<Record<Seam, { psi: number; lengthM: number }>>
  /** The colours that somebody chose, of the walls, of the roof and of a lower flat roof. */
  tones?: { wall?: Colour; roof?: Colour; low?: Colour }
  /** Edges against a heated neighbour: they lose no heat. */
  joined?: number[]
  /**
   * The setback: only for the joined edges where the other house is not in line with ours. It stands from `from` to `to`,
   * in metres along that edge from its first corner. Below 0 or past the end of the edge the other house stands out
   * beyond ours. What it does not cover of the edge is an outdoor wall of ours.
   */
  joinedSpan?: Map<number, readonly [from: number, to: number]>
  /** What stands at some metres before an edge and takes its sun, counted as a wall without end that is parallel to it. */
  screens?: Screen[]
  /** Joined houses that are not in line with ours. They can shade every wall. */
  beside?: { corners: Point[]; height: number }[]
  /** The gables over an attic with open rooms behind them: they are wall up to the ridge. */
  openGables?: readonly number[]
  /** The number of its first edge, for a volume that stands on another one. */
  first?: number
  /** An upper floor with walls of its own. Its edges and windows are counted on from those below. */
  upper?: Massing & { first: number }
  /** How high its walls are at each corner, under one slope. */
  tops?: readonly number[]
  /** What covers the ground floor beside it, if anything: a flat roof, or slopes that rise by some metres against the upper floor. */
  lower?: { rise?: number }
  /** An unheated garage: its corners, counterclockwise from the house, the slope of its roof, and whether rooms stand on it. */
  garage?: {
    corners: Point[]
    height: number
    slope: number
    under?: boolean
    /** Under one slope: how high it is against the house. */
    high?: number
    openings?: GarageOpening[]
  }
  /** An unheated sunspace: its corners, counterclockwise from the house, and its height at the house and at its front. */
  sunspace?: { corners: Point[]; height: number; front: number }
  /** The pergolas, each with its corners, counterclockwise from the house, the underside of its cover, and what lies on it. `guess` is one that nobody confirmed. */
  pergolas?: { corners: Point[]; height: number; cover: Cover; guess?: boolean }[]
  /** The ground against walls of the ground floor and against the garage. */
  soil?: Strip[]
  /** The walls with a gable over them, for a roof that is neither the two slopes of a rectangle nor the two wings of an L. */
  gables?: number[]
  /** What nobody said of the house. It is drawn in grey. Walls go by the number of their edge. */
  guess?: {
    roof?: boolean
    lower?: boolean
    garage?: boolean
    sunspace?: boolean
    walls?: ReadonlySet<number>
    windows?: ReadonlySet<number>
  }
}
/** Every edge of a house by its number, those of a smaller upper floor after those of the ground floor. */
export function edgeOf({ footprint, upper }: Massing, edge: number): [Point, Point] {
  const above = edge >= footprint.length && upper,
    points = above ? above.footprint : footprint,
    i = above ? edge - above.first : edge
  return [points[i], points[(i + 1) % points.length]]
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
/** The two wings of an L: the corner where they meet outside, and the width of the wing along x and of the one along y. */
export function wingsOf(footprint: Point[]) {
  const [xs, ys] = [0, 1].map(axis => footprint.map(point => point[axis])),
    [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
    [ix, iy] = footprint.find(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1)!,
    // The missing corner of the outline lies across the one where the wings meet.
    has = (x: number, y: number) => footprint.some(point => point[0] === x && point[1] === y),
    corner: Point = [has(x0, y0) && has(x0, y1) ? x0 : x1, has(x0, y0) && has(x1, y0) ? y0 : y1]
  return {
    corner,
    ends: [corner[0] === x0 ? x1 : x0, corner[1] === y0 ? y1 : y0] as const,
    widths: [Math.abs(iy - corner[1]), Math.abs(ix - corner[0])] as const
  }
}
/** The settings of a described house, with the equipment of the example. */
export const describedInputs = (own: Own): Inputs => ({
  ...defaults,
  example: 'mine',
  own: write(own),
  zone: zoneFor(own)
})
/** The massing of a house that is given by its shape. */
export function shapeMassing(shape: HouseShape): Massing {
  const { sides, levels, roof, intermediateFloorM = 0, rotationClockwiseDegrees } = shape,
    [ground, top] = levels
  if (!top?.outline)
    return {
      ...volume(shape),
      ...(shape.garage ? { garage: garageBox(shape) } : {}),
      ...sunspaceOf(shape),
      ...soilOf(shape)
    }
  // Two volumes: the ground floor without a roof of its own, and the upper floor from there on.
  const main = volume({ ...shape, levels: [ground], roof: { kind: 'FLAT' } }),
    first = sides.length,
    above = volume({
      ...{ outline: top.outline, sides: top.sides!, roof, rotationClockwiseDegrees, source: shape.source },
      wallThicknessM: shape.wallThicknessM,
      levels: [{ ...top, heightM: top.heightM + intermediateFloorM }]
    }),
    windows = above.windows.map(bay => ({
      ...bay,
      index: bay.index + main.windows.length,
      edge: bay.edge + first,
      sill: bay.sill + intermediateFloorM
    }))
  return {
    ...main,
    faces: [...main.faces, ...above.faces],
    windows: [...main.windows, ...windows],
    upper: {
      ...above,
      first,
      windows,
      joined: above.joined!.map(edge => edge + first),
      openGables: above.openGables!.map(edge => edge + first),
      joinedSpan: new Map([...above.joinedSpan!].map(([edge, part]) => [edge + first, part]))
    },
    screens: [...main.screens!, ...above.screens!.map(screen => ({ ...screen, edge: screen.edge + first }))],
    beside: [...main.beside!, ...above.beside!],
    ...(shape.lowerRoof ? { lower: {} } : {}),
    ...(shape.garage ? { garage: { ...garageBox(shape), under: measureShape(shape).overGarage !== undefined } } : {}),
    ...sunspaceOf(shape),
    ...soilOf(shape)
  }
}
interface Against {
  startM: number
  widthM: number
  depthM: number
  heightM: number
}
/** What stands against a side: its corners, counterclockwise from the house. */
function boxOn({ outline }: Pick<HouseShape, 'outline'>, i: number, { startM, widthM, depthM, heightM }: Against) {
  const [a, b] = [outline[i], outline[(i + 1) % outline.length]],
    length = Math.hypot(b.xM - a.xM, b.yM - a.yM),
    [x, y] = [(b.xM - a.xM) / length, (b.yM - a.yM) / length],
    at = (u: number, v: number): Point => [a.xM + x * u + y * v, a.yM + y * u - x * v]
  return {
    corners: [at(startM, 0), at(startM, depthM), at(startM + widthM, depthM), at(startM + widthM, 0)],
    height: heightM
  }
}
function sunspaceOf(shape: HouseShape): Pick<Massing, 'sunspace'> {
  const { sunspace } = shape
  if (!sunspace) return {}
  const { corners, height } = boxOn(
    shape,
    shape.sides.findIndex(({ id }) => id === sunspace.sideId),
    sunspace
  )
  return {
    sunspace: {
      corners,
      height,
      front: height - sunspace.depthM * Math.tan((sunspace.roofPitchDegrees * Math.PI) / 180)
    }
  }
}
/** The pergolas on the ground floor, with what the drawing says of each. */
export const pergolasOf = (
  shape: HouseShape,
  said: readonly { cover: Cover; guess: boolean }[]
): Pick<Massing, 'pergolas'> => ({
  pergolas: shape.pergolas!.map((pergola, i) => ({
    ...boxOn(
      shape,
      shape.sides.findIndex(({ id }) => id === pergola.sideId),
      pergola
    ),
    ...said[i]
  }))
})
const garageBox = (shape: HouseShape) => ({
  ...boxOn(
    shape,
    shape.sides.findIndex(({ id }) => id === shape.garage!.sideId),
    shape.garage!
  ),
  slope: 0
})
/** The ground against the walls that have some, up to the height that is calculated or another one. */
export function soilOf(
  { earth, outline, sides, garage }: HouseShape,
  heights?: readonly number[]
): Pick<Massing, 'soil'> {
  if (!earth) return {}
  const at = (id: string) => sides.findIndex(side => side.id === id)
  return {
    soil: stripsOf(
      outline.map(({ xM, yM }): Point => [xM, yM]),
      heights ?? sides.map(({ id }) => earth.sides.find(({ sideId }) => sideId === id)?.heightM ?? 0),
      garage && boxOn({ outline }, at(garage.sideId), garage).corners
    )
  }
}
type HeatedGable = Extract<HouseShape['roof'], { kind: 'HEATED_GABLE' }>
const lying = ({ windows = [], pitchDegrees }: HeatedGable, sides: HouseShape['sides'], wallM: number, first: number) =>
  windows.map(({ sideId, startM, upM, widthM, heightM }, i): Skylight => {
    const flat = Math.cos((pitchDegrees * Math.PI) / 180)
    return {
      ...{ index: first + i, edge: sides.findIndex(({ id }) => id === sideId), start: startM, width: widthM },
      ...{ from: wallM + upM * flat, to: wallM + (upM + heightM) * flat, areaM2: widthM * heightM }
    }
  })
/** The sides that lie wholly on an end of the open rooms. */
function openGablesOf(outline: HouseShape['outline'], roof: HouseShape['roof']): number[] {
  if (roof.kind !== 'UNHEATED_ATTIC' || !roof.openSlopes) return []
  const { outline: part, ridgeAlong } = roof.openSlopes,
    on = (p: { xM: number; yM: number }) => part.some(q => Math.hypot(p.xM - q.xM, p.yM - q.yM) < 0.006),
    level = ridgeAlong === 'x' ? ('xM' as const) : ('yM' as const)
  return outline.flatMap((a, i) => {
    const b = outline[(i + 1) % outline.length]
    return on(a) && on(b) && Math.abs(a[level] - b[level]) < 0.006 ? [i] : []
  })
}
function volume({
  outline,
  sides,
  levels,
  roof,
  wallThicknessM,
  intermediateFloorM = 0,
  rotationClockwiseDegrees
}: HouseShape): Massing {
  const windows: Bay[] = [],
    floors: number[] = []
  let elevation = 0
  for (const level of levels) {
    if (elevation) floors.push(elevation)
    for (const bay of level.openings)
      windows.push({
        index: windows.length,
        edge: sides.findIndex(({ id }) => id === bay.sideId),
        start: bay.startM,
        width: bay.widthM,
        sill: elevation + bay.sillM,
        height: bay.heightM,
        areaM2: bay.widthM * bay.heightM,
        ...shadesOf(bay)
      })
    elevation += level.heightM + intermediateFloorM
  }
  const height = elevation - intermediateFloorM,
    footprint = outline.map(({ xM, yM }): Point => [xM, yM]),
    [width, depth] = [0, 1].map(axis => Math.max(...footprint.map(point => point[axis]))),
    ridgeAxis = roof.kind === 'HEATED_GABLE' ? roof.ridgeAlong : width >= depth ? 'x' : 'y',
    pitch = roof.kind === 'FLAT' ? 0 : Math.tan((roof.pitchDegrees * Math.PI) / 180),
    hips = roof.kind === 'UNHEATED_ATTIC' && roof.ends === 'HIPS',
    gables = pitch && (hips || footprint.length > 6) ? (hips ? [] : gablesIn(footprint)) : undefined,
    // Over an L the wider wing has the highest ridge.
    span = gables
      ? 2 * roofOver(footprint, gables).top
      : footprint.length === 4
        ? ridgeAxis === 'x'
          ? depth
          : width
        : Math.max(...wingsOf(footprint).widths)
  return {
    footprint,
    faces: sides.map(({ id }) => id),
    height,
    windows,
    ...(roof.kind === 'HEATED_GABLE' && roof.windows
      ? { skylights: lying(roof, sides, wallThicknessM, windows.length) }
      : {}),
    rotation: rotationClockwiseDegrees,
    schematic: false,
    floors,
    openGables: openGablesOf(outline, roof),
    joined: sides.flatMap(({ beyond }, i) => (beyond === 'OUTSIDE' ? [] : [i])),
    screens: sides.flatMap(({ obstacle }, edge) =>
      obstacle
        ? [
            {
              ...{ edge, distance: obstacle.distanceM, height: obstacle.heightM },
              ...(obstacle.leaves ? { leaves: obstacle.leaves } : {})
            }
          ]
        : []
    ),
    beside: sides.flatMap(({ neighbour }, i) => (neighbour ? [boxOn({ outline }, i, neighbour)] : [])),
    joinedSpan: new Map(
      sides.flatMap(({ neighbour }, i) =>
        neighbour ? [[i, [neighbour.startM, neighbour.startM + neighbour.widthM]] as const] : []
      )
    ),
    ...(pitch
      ? {
          pitch,
          ridge: height + (span / 2) * pitch,
          ridgeAxis,
          ...(gables ? { gables } : {}),
          attic: roof.kind === 'UNHEATED_ATTIC'
        }
      : {})
  }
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
    if (isShaped(house)) return shapeMassing(house.shape)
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

export function siteText(site: Site) {
  const zone = site.climateZone ?? site.zone
  return zone + ' · ' + site.altitude + ' m · ' + site.latitude + '°, ' + site.longitude + '°'
}

/** The offices that the page opens with. */
export const firstOffices: Readonly<Inputs> = Object.freeze({ ...defaults, example: 'offices' })
/** The house of the example study. It is another one than the house of the opening, and stays under its ceilings. */
export const exampleStudy: Inputs = { ...defaults, example: 'pitched', q4: 0.4 }
