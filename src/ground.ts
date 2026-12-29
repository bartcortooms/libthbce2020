import type { BioclimaticDeclaration, Declaration } from './house.js'
import { guarded, invalid, rejectAuthoring, requireKeys, snapshot } from './input.js'
import { isRecord, named, nonnegative, positive } from './method/authoring/compact-input.js'
import { crawlSpaceIssues, type CrawlSpaceInput } from './method/core/building/crawl-space-input.js'
import { createBuriedWall, type BuriedWallParams } from './method/core/building/heated-buried-transmittance.js'
import { expressCalculatedOpaqueUValue } from './method/core/building/opaque-surface-resistance.js'
import { calculateSlabOnGroundUValue, type SlabOnGroundInput } from './method/core/building/slab-on-ground.js'
import { calculateUnheatedSubfloorTransmittance } from './method/core/building/unheated-subfloor-transmittance.js'

/** A floor lying on the ground. Metres, m², W/(m·K) and m²·K/W. Resistances exclude the surface films. */
export type SlabOnGround = Declaration<SlabOnGroundInput>

/**
 * A floor over a crawl space that outside air ventilates through openings. Metres, m², W/(m·K), m²·K/W and W/(m²·K).
 * `floor.uValue` has the interior surface resistance on both faces.
 */
export type CrawlSpaceFloor = Declaration<CrawlSpaceInput>

export interface CrawlSpaceTransmittance extends GroundTransmittance {
  /** Uf: the floor alone, with its beams and posts (Formula 254). W/(m²·K). */
  readonly floorUValue: number
  /** Ug: from the crawl space through the ground. W/(m²·K). */
  readonly groundUValue: number
  /** Ux: from the crawl space through its walls above the ground and its ventilation (Formula 257). W/(m²·K). */
  readonly exteriorUValue: number
}

export interface GroundTransmittance {
  /** W/(m²·K), with the two significant figures of Annexe IV §4.3.1.2. Declare this value on the floor. */
  readonly uValue: number
  readonly unroundedUValue: number
}

/** A wall portion entirely against earth. Its depth runs from the outside ground to the underside of the floor. */
export type BuriedWall = Omit<Declaration<BuriedWallParams>, 'orientation'> & {
  /** Compass direction, or degrees clockwise from south. */
  orientation: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW' | number
}

/** One entry of `building.envelope.walls`. */
export type WallDeclaration = BioclimaticDeclaration['building']['envelope']['walls'][number]

const compass: readonly unknown[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

function record(value: unknown, path: string, allowed: readonly string[]): asserts value is Record<string, unknown> {
  if (!isRecord(value)) invalid(path, 'Expected a record.')
  requireKeys(value, allowed, path)
}

function requirePositive(value: unknown, path: string, unit: string) {
  if (!positive(value)) invalid(path, 'Declare a positive number in ' + unit + '.')
}

function requireNonnegative(value: unknown, path: string, unit: string) {
  if (!nonnegative(value)) invalid(path, 'Declare a nonnegative number in ' + unit + '.')
}

function requireFilms(value: unknown, path: string, horizontal: boolean) {
  if (isRecord(value) && value.kind === 'SPECIFIC') {
    requireKeys(value, ['kind', 'interiorResistance', 'exteriorResistance'], path)
    requireNonnegative(value.interiorResistance, path + '.interiorResistance', 'm²·K/W')
    requireNonnegative(value.exteriorResistance, path + '.exteriorResistance', 'm²·K/W')
    return
  }
  record(value, path, horizontal ? ['kind', 'heatFlow'] : ['kind'])
  if (value.kind !== 'CONVENTIONAL') invalid(path + '.kind', 'Choose CONVENTIONAL or SPECIFIC surface films.')
  if (horizontal && value.heatFlow !== 'UPWARD' && value.heatFlow !== 'DOWNWARD') {
    invalid(path + '.heatFlow', 'Choose UPWARD for a heated floor, otherwise DOWNWARD.')
  }
}

function requireFloor(floor: Record<string, unknown>, prefix: string) {
  requireNonnegative(floor.wallThickness, prefix + 'wallThickness', 'm')
  // Annexe IV §4.3.1.2.2.1.5 obtains Rf by subtraction. It can be negative.
  if (!Number.isFinite(floor.effectiveFloorResistance)) {
    invalid(prefix + 'effectiveFloorResistance', 'Declare a finite resistance in m²·K/W, excluding surface films.')
  }
  requireFilms(floor.surfaceConditions, prefix + 'surfaceConditions', true)
}

/** After the checks above, the formulas can only refuse a combination of values. Programming faults still propagate. */
function combined<T>(path: string, calculate: () => T): T {
  try {
    return calculate()
  } catch (error) {
    if (error instanceof Error && error.name === 'Error') invalid(path, error.message, error)
    throw error
  }
}

/** ✅ Annexe IV §4.3.1.2.2.2.1, formulas 242–251 (AMB-021). The equivalent U of a slab and the soil under it. */
export function slabOnGround(input: SlabOnGround): GroundTransmittance {
  return guarded(() => {
    const slab = snapshot(input, 'slab')
    requireKeys(slab, ['area', 'perimeter', 'wallThickness', 'soilConductivity', 'effectiveFloorResistance',
      'surfaceConditions', 'insulation'], 'slab')
    requirePositive(slab.area, 'slab.area', 'm²')
    requirePositive(slab.perimeter, 'slab.perimeter', 'm')
    requirePositive(slab.soilConductivity, 'slab.soilConductivity', 'W/(m·K)')
    requireFloor(slab, 'slab.')
    const insulation: unknown = slab.insulation
    if (isRecord(insulation) && (insulation.kind === 'PERIPHERAL_HORIZONTAL' || insulation.kind === 'PERIPHERAL_VERTICAL')) {
      requireKeys(insulation, ['kind', 'extent', 'resistance', 'thickness'], 'slab.insulation')
      requireNonnegative(insulation.extent, 'slab.insulation.extent', 'm')
      requireNonnegative(insulation.resistance, 'slab.insulation.resistance', 'm²·K/W')
      requireNonnegative(insulation.thickness, 'slab.insulation.thickness', 'm')
    } else {
      record(insulation, 'slab.insulation', ['kind'])
      if (insulation.kind !== 'CONTINUOUS') {
        invalid('slab.insulation.kind', 'Choose CONTINUOUS, PERIPHERAL_HORIZONTAL or PERIPHERAL_VERTICAL.')
      }
    }
    return combined('slab', () => {
      const unroundedUValue = calculateSlabOnGroundUValue(slab as SlabOnGroundInput)
      return { uValue: expressCalculatedOpaqueUValue(unroundedUValue, 'Slab-on-ground').uValue, unroundedUValue }
    })
  })
}

/**
 * ✅ Annexe IV §4.3.1.2.3.2, formulas 253–257 (AMB-295). The equivalent U of a floor, the crawl space and the ground below it.
 * It is a loss to outdoors with b = 1 (§1.4.3).
 * AMB-297: the declared U of the floor has the interior film on both faces, 0.17 each or 0.10 above heating pipes.
 */
export function crawlSpaceFloor(input: CrawlSpaceFloor): CrawlSpaceTransmittance {
  return guarded(() => {
    const floor = snapshot(input, 'crawlSpace')
    const reasons = crawlSpaceIssues(floor, 'crawlSpace', 'FLOOR')
    if (reasons.length > 0) rejectAuthoring(reasons)
    const { floorUValue, groundUValue, exteriorUValue, unroundedUValue, uValue } = combined('crawlSpace', () =>
      calculateUnheatedSubfloorTransmittance({ ...floor as unknown as CrawlSpaceInput, kind: 'NATURALLY_VENTILATED_CRAWLSPACE' }, 'Crawl space'))
    return { uValue, unroundedUValue, floorUValue, groundUValue, exteriorUValue }
  })
}

/** ✅ Annexe IV §4.3.1.2.2.2.4, formulas 32–33. The wall to declare, with its equivalent U and no sun. */
export function buriedWall(input: BuriedWall): WallDeclaration {
  return guarded(() => {
    const wall = snapshot(input, 'buriedWall')
    requireKeys(wall, ['id', 'name', 'groupId', 'area', 'orientation', 'soilConductivity', 'depth', 'floor', 'wall'], 'buriedWall')
    for (const key of ['id', 'name', 'groupId'] as const) if (!named(wall[key])) invalid('buriedWall.' + key, 'Declare a nonempty text.')
    requirePositive(wall.area, 'buriedWall.area', 'm²')
    const { orientation } = wall
    if (!compass.includes(orientation) && !(typeof orientation === 'number' && orientation >= 0 && orientation <= 360)) {
      invalid('buriedWall.orientation', 'Declare N, NE, E, SE, S, SW, W, NW or degrees clockwise from south, from 0 to 360.')
    }
    requirePositive(wall.soilConductivity, 'buriedWall.soilConductivity', 'W/(m·K)')
    requirePositive(wall.depth, 'buriedWall.depth', 'm')
    record(wall.floor, 'buriedWall.floor', ['wallThickness', 'effectiveFloorResistance', 'surfaceConditions'])
    requireFloor(wall.floor, 'buriedWall.floor.')
    record(wall.wall, 'buriedWall.wall', ['layerResistance', 'surfaceConditions'])
    requireNonnegative(wall.wall.layerResistance, 'buriedWall.wall.layerResistance', 'm²·K/W')
    requireFilms(wall.wall.surfaceConditions, 'buriedWall.wall.surfaceConditions', false)
    return combined('buriedWall', () => createBuriedWall(wall as BuriedWallParams) as WallDeclaration)
  })
}
