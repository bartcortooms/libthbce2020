// Lays the heated floors of a described house with an upper floor: how much each serves, and what lies behind it.

interface Heated {
  floorEmitter?: { internalResistanceM2KPerW?: number; storeyPlacement?: 'GROUND_SLAB_ONLY'; otherFloors?: object[] }
}
/** What the heated floors serve, each as a part of the whole area. What stands over the garage loses heat to it. */
interface Parts {
  slab: number
  rooms: number
  garage: number
}
export function partsOf([ground, upper]: readonly number[], overGarage: number): Parts {
  const rounded = (value: number) => Number(value.toFixed(4)),
    upstairs = upper / (ground + upper),
    garage = rounded(upstairs * overGarage),
    rooms = rounded(upstairs - garage)
  return { slab: 1 - garage - rooms, rooms, garage }
}
/** Lays the floors upstairs on the circuit of the slab. In place. */
export function placeFloors({ floorEmitter }: Heated, parts: Parts | undefined) {
  if (!floorEmitter) return
  if (!parts) {
    floorEmitter.storeyPlacement = 'GROUND_SLAB_ONLY'
    return
  }
  const { rooms, garage } = parts,
    { internalResistanceM2KPerW } = floorEmitter
  delete floorEmitter.storeyPlacement
  floorEmitter.otherFloors = [
    ...(rooms ? [{ servedAreaRatio: rooms, backLoss: { boundary: 'HEATED_ADJACENT' } }] : []),
    // The pipes are taken to lie as deep as in the slab.
    ...(garage
      ? [{ servedAreaRatio: garage, backLoss: { boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW } }]
      : [])
  ]
}
/**
 * The heat that comes from below all cooled floors, when `share` is that of the slab (AMB-631). A floor over rooms has none.
 * One over the garage is taken to have as much as the slab.
 */
export const fromBelow = (share: number, { slab, rooms, garage }: Parts) =>
  1 - 1 / ((slab + garage) / (1 - share) + rooms)
