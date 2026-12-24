// PROTOTYPE. What is on screen, and the way every change goes: made on a copy, checked, then kept with its way back.
import {
  carried,
  firstHouse,
  floorsOf,
  garageInHouse,
  Refused,
  settle,
  settleGarage,
  slopesOf,
  type Floor,
  type House,
  type Leg
} from './house.ts'

export type Tab = 'ground' | 'upper' | 'roof'
export type Chosen =
  | { kind: 'wall' | 'opening' | 'roofWindow'; id: string }
  | { kind: 'corner'; at: number }
  | { kind: 'garage' | 'north' }
export interface Walk {
  legs: Leg[]
  /** The length being typed. */
  draft: string
  fault?: string
}
export const state: {
  house: House
  tab: Tab
  chosen?: Chosen | undefined
  walk?: Walk | undefined
  /** Why the last change was not made. */
  refused?: string | undefined
  /** A change that is being pulled, not kept yet. */
  pulled?: House | undefined
  guide?: { axis: 0 | 1; at: number } | undefined
  /** Calculated without the parts that the library does not know. */
  without: boolean
} = { house: firstHouse(), tab: 'ground', without: false }

export const house = () => state.pulled ?? state.house
export const floorNow = (now = house()): Floor => (state.tab === 'upper' && now.upper ? now.upper.floor : now.ground)
export const newId = (now: House, letter: string) => letter + ++now.last

const past: string[] = [],
  ahead: string[] = []
export const canUndo = () => past.length > 0
export const canRedo = () => ahead.length > 0
let redraw = () => {}
export const onChange = (act: () => void) => (redraw = act)

/** A house after a change, or the reason why it cannot be. */
export function tried(change: (next: House) => void, from = state.house): House {
  const next = structuredClone(from)
  change(next)
  floorsOf(next).forEach(settle)
  settleGarage(next)
  if (garageInHouse(next)) throw new Refused('Le garage serait dans la maison.')
  if (!carried(next))
    throw new Refused(
      state.tab === 'upper'
        ? 'L’étage ne peut pas dépasser le rez-de-chaussée.'
        : 'L’étage dépasserait du rez-de-chaussée. Réduisez-le d’abord.'
    )
  if (next.upper?.kind !== 'slopes' || next.ground.pts.length > 4) next.roof.windows = []
  else {
    const { length, run } = slopesOf(next)
    for (const spot of next.roof.windows) {
      spot.at = Math.max(0.3, Math.min(spot.at, length - spot.w - 0.3))
      spot.up = Math.max(0.2, Math.min(spot.up, run - spot.h - 0.2))
    }
  }
  return next
}
export function keep(next: House) {
  const [was, is] = [state.house, next].map(item => JSON.stringify(item))
  state.pulled = undefined
  state.guide = undefined
  if (was === is) return redraw()
  past.push(was)
  ahead.length = 0
  state.house = next
  redraw()
}
/** Makes a change, or says why not. */
export function change(act: (next: House) => void) {
  state.refused = undefined
  try {
    keep(tried(act))
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    state.refused = error.message
    state.pulled = undefined
    redraw()
  }
}
/**
 * A change of the walls of the floor on screen. An upper floor over the whole house follows the ground floor. Changed by
 * itself, it gets walls of its own.
 */
export const onWalls = (act: (floor: Floor) => void) => (next: House) => {
  if (state.tab !== 'upper' || !next.upper) {
    act(next.ground)
    if (next.upper && next.upper.kind !== 'own') act(next.upper.floor)
    return
  }
  act(next.upper.floor)
  next.upper.kind = JSON.stringify(next.upper.floor.pts) === JSON.stringify(next.ground.pts) ? 'same' : 'own'
}
function swap(from: string[], to: string[]) {
  const text = from.pop()
  if (!text) return
  to.push(JSON.stringify(state.house))
  state.house = JSON.parse(text)
  state.pulled = undefined
  state.refused = undefined
  state.chosen = undefined
  state.walk = undefined
  if (state.tab === 'upper' && !state.house.upper) state.tab = 'ground'
  redraw()
}
export const undo = () => swap(past, ahead)
export const redo = () => swap(ahead, past)
export function go(patch: Partial<typeof state>) {
  Object.assign(state, { refused: undefined }, patch)
  redraw()
}
