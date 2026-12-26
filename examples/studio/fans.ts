// Ceiling fans in the living room and in the bedrooms, as the method counts them (Annexe III §8.32): by day where people
// sit, at night where they sleep. It takes them over less than 60 % of the floor area by day and less than 40 % at night,
// and 15 m² for each fan at most (Table 257 and p. 997).
import { describedBy } from './own.ts'
import { roomsIn, usualLiving } from './rooms.ts'
import { isDeclaration, isDescribed } from './house-kind.ts'
import type { Declared } from './types.ts'
import type { Fans, Inputs } from './types.ts'

export const fanPlaces: readonly Fans[] = ['none', 'living', 'bedrooms', 'both']
/** One product for every room. Illustrative values, near those of common models with a motor on direct current. */
export const typicalFan = { flowM3PerHour: 9000, powerW: 30 }
const perFan = 15,
  most = { day: 0.6, night: 0.4 }

interface Room {
  id: string
  areaM2: number
}
/** The rooms of this house, its useful area and its ceiling. Those of an example house have the usual proportions. */
function roomsOf(inputs: Inputs) {
  if (isDescribed(inputs)) {
    const { answers, floors } = describedBy(inputs)
    return {
      list: roomsIn({ rooms: answers.rooms, wet: answers.wet, living: answers.living, floors }),
      floors,
      ceilingM: answers.ceiling
    }
  }
  // The two-storey houses have 38 m² on each floor, with a living room of 26 m², as around a stove.
  const two = inputs.example === 'pitched' || inputs.example === 'attic',
    area = inputs.example === 'rectangle' ? inputs.size : 76,
    floors = two ? [38, 38] : [area]
  return {
    list: roomsIn({ rooms: 4, wet: 'one', living: two ? 26 : usualLiving(area), floors }),
    floors,
    ceilingM: 2.5
  }
}
export interface Placed {
  living?: { room: Room; count: number }
  /** The bedrooms with a fan each, and how many there are in all. */
  bedrooms?: { rooms: Room[]; of: number }
  ceilingM: number
}
/** Where the fans hang. In the bedrooms as many as the method takes, the smallest first. */
export function placedFans(inputs: Inputs, fans: Fans = inputs.fans): Placed {
  const { list, floors, ceilingM } = roomsOf(inputs),
    area = floors.reduce((sum, value) => sum + value, 0),
    named = (kind: string) => list.filter(room => room.kind === kind).map(({ roomId: id, areaM2 }) => ({ id, areaM2 })),
    counted = (rooms: Room[], count: number) =>
      Math.min(
        perFan * count,
        rooms.reduce((sum, { areaM2 }) => sum + areaM2, 0)
      ) / area,
    placed: Placed = { ceilingM }
  if (fans === 'living' || fans === 'both') {
    const [room] = named('living')
    let count = Math.max(1, Math.round(room.areaM2 / perFan))
    while (count > 1 && counted([room], count) >= most.day) count--
    placed.living = { room, count }
  }
  if (fans === 'bedrooms' || fans === 'both') {
    const all = named('bedroom').toSorted((a, b) => a.areaM2 - b.areaM2),
      rooms: Room[] = []
    for (const room of all) if (counted([...rooms, room], rooms.length + 1) < most.night - 1e-9) rooms.push(room)
    placed.bedrooms = { rooms, of: all.length }
  }
  return placed
}

const note = (text: string) => 'Atelier — illustrative value — ' + text
/** The house with its fans, for the library. */
export function withFans(house: Declared, inputs: Inputs): Declared {
  if (inputs.fans === 'none' || isDeclaration(inputs) || inputs.example === 'shell') return house
  const { living, bedrooms, ceilingM } = placedFans(inputs),
    product = {
      mounting: 'CEILING_FIXED',
      control: 'MANUAL',
      maxFlow: typicalFan.flowM3PerHour,
      maxPower: typicalFan.powerW,
      flowStatus: 'DECLARED',
      powerStatus: 'DECLARED',
      source: note('ceiling fan'),
      basis: 'REFERENCE_EQUIPMENT'
    },
    served = (kind: string, activity: string, { id, areaM2 }: Room) => ({
      ...{ kind, activity, id, area: areaM2, ceilingHeight: ceilingM },
      source: note('usual size of this room in a house of this area')
    }),
    { scenario } = house as unknown as { scenario: { actualEquipment: object } }
  return {
    ...house,
    scenario: { ...scenario, actualEquipment: { ...scenario.actualEquipment, ceilingFans: 'CEILING_FAN' } },
    ceilingFanEnsemble: {
      kind: 'SEPARATE_DAY_NIGHT_ROOMS',
      ensembleId: 'fans',
      ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source: note('fans in rooms with a door') },
      ...(living
        ? {
            day: {
              ...{ ...product, fanTypeId: 'living', period: 'DAY', count: living.count },
              servedRoom: served('ENCLOSED_LIVING_ROOM', 'DAY', living.room)
            }
          }
        : {}),
      ...(bedrooms?.rooms.length
        ? {
            night: {
              ...{ ...product, fanTypeId: 'bedroom', period: 'NIGHT', count: bedrooms.rooms.length },
              servedRooms: bedrooms.rooms.map(room => served('ENCLOSED_BEDROOM', 'NIGHT', room))
            }
          }
        : {})
    }
  } as unknown as Declared
}
