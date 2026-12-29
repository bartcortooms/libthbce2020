// The shape that the picture gives to a study. Its file has no plan: it has the area, the direction and the slope of every
// surface, the volume, and the height of each zone. From these come a facade of the right area on each side, the storeys,
// and a roof of the right slope. Where a window stands and how it is cut is assumed, and the picture says so.
import { bearingOf, turnOf } from './unfolded.ts'
import type { BioclimaticDeclaration } from '../../dist/index.js'
import type { Declared } from './types.ts'
import type { Piece } from './unfolded.ts'

/** A side of the building from 0 to 3: the one nearest to north first, then clockwise. */
export type SideNumber = 0 | 1 | 2 | 3
export const sideNumbers: readonly SideNumber[] = [0, 1, 2, 3]
/** A window on its facade in metres, from the left and from the ground. */
export interface Pane {
  x: number
  y: number
  width: number
  height: number
  shutter: boolean
}
/** `eaves` shows a slope over the facade and `gable` its end. `assumed` stands over a level ceiling, whose roof the file leaves out. */
export type RoofKind = 'flat' | 'eaves' | 'hipped' | 'gable' | 'assumed'
/** The facade of one volume. A building in two zones has two, side by side. */
export interface Facade {
  width: number
  height: number
  storeys: number
  roof: RoofKind
  rise: number
  panes: Pane[]
  /** The homes side by side in it, where a study has several houses. */
  homes: number
}
export interface Elevation {
  side: SideNumber
  /** In degrees clockwise from north. */
  bearing: number
  /** The windows of this side together, as the file gives them. */
  glassM2: number
  facades: Facade[]
}
type Zone = BioclimaticDeclaration['building']['zones'][number]
type Surface = Piece & {
  groupId?: string
  pmType?: string
  declaredEffectiveBoundary?: { bTherm?: number }
}
type Envelope = Partial<Record<'walls' | 'windows' | 'roofs' | 'floors', readonly Surface[]>>

const total = <Item>(list: readonly Item[], of: (item: Item) => number) => list.reduce((sum, item) => sum + of(item), 0)
const areaOf = (list: readonly Surface[]) => total(list, ({ area }) => area)
/** The floor between two storeys, and the walls beside the rooms of the ceiling height that the file gives. */
const slab = 0.3
/** Over a level ceiling of a house: a usual slope of tiles. */
const usualSlope = 30
/** From this slope a roof is drawn as one that slopes. */
const slopes = 8

/** The size of a window of some area. A door to the garden stands on the floor, and a small window sits high. */
function sizeOf(area: number, ceiling: number) {
  const height = Math.min(ceiling - 0.25, area >= 1.8 ? 2.15 : area >= 1 ? 1.25 : Math.min(0.95, Math.sqrt(area)))
  return { height, width: area / height, sill: area >= 1.8 ? 0.06 : Math.max(0.1, 2.15 - height) }
}
/** Several windows are often written as one: more than this is drawn as some of the same size. */
const widest = 8
interface Glass {
  area: number
  shutter: boolean
}
const glassOf = (windows: readonly Surface[]): Glass[] =>
  windows
    .flatMap(({ area, pmType }) => {
      const count = Math.max(1, Math.ceil(area / widest))
      return Array.from({ length: count }, () => ({ area: area / count, shutter: pmType !== undefined }))
    })
    .toSorted((a, b) => b.area - a.area)
/** Gives each window a storey: those of a block in turn, those of a house where there is the least glass. */
function onStoreys(windows: Glass[], storeys: number, block: boolean) {
  const rows = Array.from({ length: storeys }, (): Glass[] => [])
  windows.forEach((pane, i) => {
    const least = rows.reduce(
      (best, row, level) =>
        total(row, item => item.area) < total(rows[best], item => item.area) - 0.01 ? level : best,
      0
    )
    rows[block ? i % storeys : least].push(pane)
  })
  return rows
}
/** The windows on a facade: the largest in the middle of their storey, all with the same distance between them. */
function place(
  windows: Glass[],
  { width, height, storeys }: Pick<Facade, 'width' | 'height' | 'storeys'>,
  block: boolean
): Pane[] {
  const step = height / storeys
  return onStoreys(windows, storeys, block).flatMap((row, level) => {
    const line = row.reduce<Glass[]>((list, pane, i) => (i % 2 ? [...list, pane] : [pane, ...list]), []),
      sizes = line.map(({ area }) => sizeOf(area, step)),
      whole = total(sizes, item => item.width),
      // More glass than there is wall: the windows are narrower than their area, and stay on the facade.
      fits = Math.min(1, (0.94 * width) / whole),
      gap = (width - whole * fits) / line.length
    let x = gap / 2
    return line.map(({ shutter }, i) => {
      const { height: high, width: wide, sill } = sizes[i],
        pane = { x, y: level * step + sill, width: wide * fits, height: high, shutter }
      x += pane.width + gap
      return pane
    })
  })
}

/** Storeys from the height of the zone and that of its rooms. */
function storeysOf(zone: Zone) {
  const area = total(zone.groups, item => item.area),
    ceiling = Math.min(4, Math.max(2.2, total(zone.groups, item => item.volume) / area || 2.5)),
    high = zone.infiltrationGeometry?.hZone ?? ceiling
  const storeys = Math.min(30, Math.max(1, Math.round(high / (ceiling + slab / 2))))
  return { storeys, area, height: storeys * (ceiling + slab) }
}
/** The slope of the roof, the mean of what slopes, and the sides that it faces. */
function roofOf(roofs: readonly Surface[], sideOf: (piece: Piece) => SideNumber) {
  const pitched = roofs.filter(({ inclination = 0 }) => inclination > slopes),
    area = areaOf(pitched)
  return area > 0.4 * areaOf(roofs)
    ? {
        slope: total(pitched, ({ inclination = 0, area: own }) => inclination * own) / area,
        faces: new Set(pitched.map(sideOf))
      }
    : undefined
}
function roofOver(side: SideNumber, roof: ReturnType<typeof roofOf>, house: boolean): RoofKind {
  if (!roof) return house ? 'assumed' : 'flat'
  const along = [side, (side + 2) % 4].some(face => roof.faces.has(face as SideNumber)),
    across = [side + 1, side + 3].some(face => roof.faces.has((face % 4) as SideNumber))
  return along && across ? 'hipped' : along ? 'eaves' : 'gable'
}

export interface StudyShape {
  /** One for each side with a wall or a window of its own. */
  elevations: Elevation[]
  zones: number
  homes: number
  /** Flats or offices: no house, and so no roof that is supposed over a level ceiling. */
  block: boolean
}
/** The facades of a declaration of surfaces. Undefined for a house that is declared in another way. */
export function shapeOfStudy(house: Declared): StudyShape | undefined {
  const { envelope, zones = [] } =
    (house as { building?: { envelope?: Envelope; zones?: readonly Zone[] } }).building ?? {}
  if (!envelope?.walls || !zones.length) return
  const block = zones[0].usage !== undefined && zones[0].usage !== 1,
    // A wall to a garage or a stairwell is no facade, and the file gives no direction for a door to one.
    outside = ({ id, declaredEffectiveBoundary: edge }: Surface) =>
      !/-bay-\d+$/.test(id ?? '') && (edge?.bTherm ?? 1) >= 1,
    walls = envelope.walls.filter(outside),
    windows = (envelope.windows ?? []).filter(({ inclination = 90 }) => inclination >= 60),
    turn = turnOf([...walls, ...windows]),
    sideOf = ({ orientation }: Piece) => ((Math.round((bearingOf(orientation) - turn) / 90) + 4) % 4) as SideNumber
  const volumes = zones.map(zone => {
    const groups = new Set(zone.groups.map(({ id }) => id)),
      own = (list: readonly Surface[] = []) =>
        zones.length === 1 ? list : list.filter(({ groupId }) => groupId !== undefined && groups.has(groupId)),
      { storeys, area, height } = storeysOf(zone),
      // Where a side has no wall of its own, such as between two houses, the floor says how long it is.
      footprint = (1.12 * area) / storeys,
      given = sideNumbers.map(side => areaOf([...own(walls), ...own(windows)].filter(item => sideOf(item) === side))),
      gross = given.some(Boolean) ? given : given.map(() => Math.sqrt(footprint) * height),
      across = Math.max(gross[0], gross[2]) / height || Math.sqrt(footprint),
      deep = Math.max(gross[1], gross[3]) / height || footprint / across,
      roof = roofOf(own(envelope.roofs), sideOf)
    return { zone, own, storeys, height, gross, across, deep, roof }
  })
  const facadeOf = (volume: (typeof volumes)[number], side: SideNumber): Facade[] => {
    const { zone, own, storeys, height, gross, across, deep, roof } = volume
    if (!(gross[side] > 0)) return []
    const kind = roofOver(side, roof, !block),
      // From the eaves to the ridge is half of the depth, or of the width under a gable.
      run = (kind === 'gable' ? gross[side] / height : side % 2 ? across : deep) / 2,
      steep = Math.tan(((roof?.slope ?? usualSlope) * Math.PI) / 180),
      homes = block ? 1 : (zone.dwellingInfo?.numberOfDwellings ?? 1)
    const facade: Facade = {
      width: gross[side] / height,
      height,
      storeys,
      roof: kind,
      rise: kind === 'flat' ? 0.5 : Math.min(run * steep, 1.1 * height, 6),
      panes: [],
      // A row stands along the longer sides.
      homes: side % 2 === (deep > across ? 1 : 0) ? homes : 1
    }
    // The houses of a row share the windows of a side, each in its own part of the facade.
    const glass = glassOf(own(windows).filter(item => sideOf(item) === side)),
      each = { ...facade, width: facade.width / facade.homes }
    facade.panes = Array.from({ length: facade.homes }, (_, home) =>
      place(
        glass.filter((_, i) => i % facade.homes === home),
        each,
        block
      ).map(pane => ({ ...pane, x: pane.x + home * each.width }))
    ).flat()
    return [facade]
  }
  return {
    block,
    zones: zones.length,
    homes: total(zones, ({ dwellingInfo }) => dwellingInfo?.numberOfDwellings ?? 1),
    elevations: sideNumbers
      .map(side => ({
        side,
        bearing: (turn + 90 * side + 360) % 360,
        glassM2: areaOf(windows.filter(item => sideOf(item) === side)),
        facades: volumes.flatMap(volume => facadeOf(volume, side))
      }))
      .filter(({ facades }) => facades.length)
  }
}
/** The side that is shown first: the one with the most glass. */
export const firstSide = ({ elevations }: StudyShape) =>
  elevations.reduce<Elevation | undefined>(
    (most, item) => (item.glassM2 > (most?.glassM2 ?? -1) ? item : most),
    undefined
  )
