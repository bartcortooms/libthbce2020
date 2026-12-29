// The rooms of a described house: how many stand on each floor, how large the living room usually is, and a list of rooms
// that fills each floor. Only a stove needs their areas. How they were chosen: docs/studio/equipment.md, "The living room around a stove".
import type { Wet } from './own.ts'

/** Bathrooms with a WC, bathrooms without one, separate WCs. */
export const wetRooms: Record<Wet, readonly [number, number, number]> = {
  shared: [1, 0, 0],
  one: [0, 1, 1],
  two: [0, 2, 1],
  'two-two': [0, 2, 2],
  '1-0-1': [1, 0, 1],
  '0-1-2': [0, 1, 2],
  '1-0-2': [1, 0, 2],
  '2-0-0': [2, 0, 0],
  '1-1-0': [1, 1, 0],
  '2-0-1': [2, 0, 1],
  '1-1-1': [1, 1, 1],
  '1-1-2': [1, 1, 2],
  '2-0-2': [2, 0, 2]
}
/** The main rooms downstairs and upstairs. */
export const roomsBy = (rooms: number, floors: number) =>
  floors === 1 ? [rooms] : [Math.max(1, Math.floor(rooms / 2)), rooms - Math.max(1, Math.floor(rooms / 2))]

/** What of a house its rooms follow from. */
export interface Rooms {
  rooms: number
  wet: Wet
  /** Habitable area of each floor, in m². */
  floors: readonly number[]
}
type Kind = 'bedroom' | 'bath' | 'wc' | 'hall'
/** The usual proportions of the other rooms, and the smallest that each can be, in m². Values of our own. */
const sizes: Record<Kind, readonly [usual: number, least: number]> = {
  bedroom: [11, 7],
  bath: [6, 3],
  wc: [2, 1],
  hall: [5, 1]
}
interface Named {
  roomId: string
  kind: Kind
}
/** Every room but the living room, floor by floor. */
function othersIn({ rooms, wet, floors }: Rooms): Named[][] {
  const [withWc, withoutWc, wcs] = wetRooms[wet],
    list = floors.map((): Named[] => []),
    numbered = (name: string, i: number) => name + (i ? '-2' : '')
  let bedroom = 0
  roomsBy(rooms, floors.length).forEach((count, i) => {
    for (let left = i ? count : count - 1; left > 0; left--)
      list[i].push({ roomId: 'bedroom-' + ++bedroom, kind: 'bedroom' })
  })
  // The first WC is downstairs, the first bathroom beside the bedrooms.
  for (let i = 0; i < wcs; i++) list[Math.min(i, floors.length - 1)].push({ roomId: numbered('wc', i), kind: 'wc' })
  for (let i = 0; i < withWc + withoutWc; i++)
    list[Math.max(0, floors.length - 1 - i)].push({ roomId: numbered('bath', i), kind: 'bath' })
  if (!list[0].length) list[0].push({ roomId: 'hall', kind: 'hall' })
  return list
}
const total = (list: readonly Named[], which: 0 | 1) => list.reduce((sum, { kind }) => sum + sizes[kind][which], 0)

/** The largest area that one stove or one indoor unit may heat, in m². For cooling alone the method sets no limit. */
export const reach = 100
/** The most that the living room can take: what the smallest other rooms leave of its floor, within reach of a stove. */
export const mostLiving = (rooms: Rooms) =>
  Math.min(reach, Math.max(10, Math.floor(rooms.floors[0] - total(othersIn(rooms)[0], 1))))
/**
 * The median living room by the habitable area of the house: 1,178 projects of new houses that private persons described
 * from March to November 2026 (Simulateur Construction, "Surface maison neuve 2026"). It does not say whether an open
 * kitchen is in it.
 */
export const livingSizes: readonly (readonly [below: number, m2: number])[] = [
  [70, 30],
  [90, 35],
  [130, 40],
  [200, 50],
  [Infinity, 58]
]
export const usualLiving = (area: number) => livingSizes.find(([below]) => area < below)![1]

/** A list of rooms that fills each floor: the living room as large as it is said to be, and the others in proportion. */
export function roomsIn(rooms: Rooms & { living: number }) {
  return othersIn(rooms).flatMap((others, i) => {
    const rest = rooms.floors[i] - (i ? 0 : rooms.living),
      all = total(others, 0),
      list = others.map(({ roomId, kind }) => ({ roomId, kind, floor: i, areaM2: (sizes[kind][0] * rest) / all }))
    return i ? list : [{ roomId: 'living', kind: 'living' as const, floor: 0, areaM2: rooms.living }, ...list]
  })
}
