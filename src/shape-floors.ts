// AMB-630. Heated floors upstairs of a described house. One that lies over the garage loses heat to it: the shape gives that floor.
import { invalid } from './input.js'
import { checkFloorParts, type FloorOverHeatedRooms } from './method/authoring/heated-floors.js'
import type { DhSingleUnderfloorEmitterInput, OtherHeatedFloor } from './method/core/thermal-model/dh-heating-emission.js'

/** A heated floor over the garage of the shape. Its Ue is the U of `envelope.garageCeiling`, and Ri the resistance from its pipes to the room, with the surface. */
export interface FloorOverGarage {
  servedAreaRatio: number
  backLoss: { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW: number }
}
export type ShapedFloors<I> = I extends { floorEmitter: infer F } ? Omit<I, 'floorEmitter'> & { floorEmitter: Omit<F, 'otherFloors'> & { otherFloors?: readonly (FloorOverHeatedRooms | FloorOverGarage)[] } } : I

const path = 'installation.floorEmitter.otherFloors'
/** Takes the heated floors out of the house that the compact route takes, if one of them lies over the garage. `placeFloors` puts them back. */
export function floorsOverGarage(house: object, garageCeilingU: () => number | undefined): readonly OtherHeatedFloor[] | undefined {
  const { floorEmitter } = (house as { installation?: { floorEmitter?: { otherFloors?: readonly (FloorOverHeatedRooms | FloorOverGarage)[], storeyPlacement?: string, radiators?: unknown } } }).installation ?? {}
  const floors = floorEmitter?.otherFloors
  if (!floorEmitter || !Array.isArray(floors) || !floors.some(floor => floor?.backLoss?.boundary === 'EXTERIOR_OR_UNHEATED')) return undefined
  if (floorEmitter.storeyPlacement !== undefined) invalid('installation.floorEmitter.storeyPlacement', 'With otherFloors the ground slab does not heat alone. Leave storeyPlacement out.')
  checkFloorParts(floors, (ok, at, message) => { if (!ok) invalid(at, message) })
  const u = garageCeilingU()
  const read = (floors as readonly (FloorOverHeatedRooms | FloorOverGarage)[]).map(({ servedAreaRatio, backLoss }, i): OtherHeatedFloor => {
    const at = `${path}[${i}].backLoss`
    if (backLoss.boundary === 'HEATED_ADJACENT' && Object.keys(backLoss).length === 1) return { servedAreaRatio, backLoss: { boundary: backLoss.boundary } }
    if (backLoss.boundary !== 'EXTERIOR_OR_UNHEATED') return invalid(at, "Declare what lies under this floor: { boundary: 'HEATED_ADJACENT' } or { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW }.")
    if (u === undefined) return invalid(at, 'Only a floor over the garage loses heat, and no heated room of this shape lies over a garage.')
    const { internalResistanceM2KPerW } = backLoss
    if (Object.keys(backLoss).length !== 2 || !(internalResistanceM2KPerW >= 0 && internalResistanceM2KPerW * u < 1)) invalid(at + '.internalResistanceM2KPerW', 'Give the resistance between the pipes and the room in m²·K/W. The U of the floor is that of envelope.garageCeiling.')
    return { servedAreaRatio, backLoss: { boundary: backLoss.boundary, internalResistanceM2KPerW, equivalentFloorUValueWPerM2K: u } }
  })
  delete floorEmitter.otherFloors
  if (!floorEmitter.radiators) floorEmitter.storeyPlacement = 'GROUND_SLAB_ONLY'
  return read
}

/** Gives the emitter in the ground slab the floors that it shares the house with. */
export function placeFloors(part: unknown, floors: readonly OtherHeatedFloor[] | undefined): void {
  if (!floors || !part || typeof part !== 'object') return
  if ((part as { kind?: string }).kind === 'SINGLE_HYDRONIC_UNDERFLOOR') Object.assign(part as DhSingleUnderfloorEmitterInput, { otherFloors: globalThis.structuredClone(floors) })
  else for (const value of Object.values(part)) placeFloors(value, floors)
}
