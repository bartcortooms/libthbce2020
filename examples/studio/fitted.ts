// The equipment of the example house, fitted into a described one: the rooms around a stove, one indoor unit per
// floor, the slab that heats, and an air flow that goes with the rooms. The products stay those of the examples.
import { roomsBy, type Wet } from './own.ts'
import type { House } from '../../dist/index.js'

type Part = Record<string, unknown>
/** What of a house the equipment has to go with. */
export interface Fit {
  rooms: number
  wet: Wet
  /** Habitable area of each floor, in m². */
  floors: readonly number[]
}
const note = (text: string) => 'Atelier described house — illustrative value — ' + text

// ---- The air
interface WetRooms {
  numberOfMainRooms: number
  numberOfBathroomsWithWc: number
  numberOfBathroomsWithoutWc: number
  numberOfOtherWetRooms: number
  numberOfSeparateWcs: number
}
/** Bathrooms with a WC, bathrooms without one, separate WCs. */
const wetRooms: Record<Wet, readonly [number, number, number]> = {
  shared: [1, 0, 0],
  one: [0, 1, 1],
  two: [0, 2, 1],
  'two-two': [0, 2, 2]
}
export function inventory({ rooms, wet }: Fit): WetRooms {
  const [withWc, withoutWc, wcs] = wetRooms[wet]
  return {
    numberOfMainRooms: rooms,
    numberOfBathroomsWithWc: withWc,
    numberOfBathroomsWithoutWc: withoutWc,
    numberOfOtherWetRooms: 0,
    numberOfSeparateWcs: wcs
  }
}
/**
 * The air drawn out at all times, in m³/h: the total by main rooms, or the sum of the wet rooms where that is more
 * (arrêté du 24 mars 1982, articles 3 and 4).
 */
export function airFlow({ rooms, wet }: Fit) {
  const [withWc, withoutWc, wcs] = wetRooms[wet],
    kitchen = rooms > 2 ? 45 : 30,
    bath = rooms > 2 ? 30 : 15,
    wc = withWc + wcs === 1 && rooms > 3 ? 30 : 15
  return Math.max(leastFlow(rooms), kitchen + (withWc + withoutWc) * bath + wcs * wc)
}
/** The least flow in all for these main rooms (article 4), which a system that follows humidity goes with. */
const leastFlow = (rooms: number) => 15 + 15 * rooms + (rooms > 1 ? 15 : 0)
/** The power of the fan of a humidity-controlled system: 7 W in the example, for 90 m³/h. */
export const hygroW = ({ rooms }: Fit) => (7 * leastFlow(rooms)) / 90
/** The outlets of each assessed humidity-controlled system, by its main rooms and wet rooms. */
const assessed: Partial<Record<Wet, readonly [rooms: number, mouths: string[]][]>> = {
  shared: [
    [2, ['C36', 'BW21']],
    [3, ['C21', 'BW21']],
    [4, ['C21', 'BW21']],
    [5, ['C21', 'BW21']]
  ],
  one: [
    [2, ['C36', 'B21', 'W13']],
    [3, ['C21', 'B21', 'W13']],
    [4, ['C21', 'B21', 'W13']],
    [5, ['C21', 'B21', 'W13']]
  ],
  two: [
    [6, ['C21', 'B21', 'B23', 'W13']],
    [7, ['C21', 'B21', 'B23', 'W13']]
  ],
  'two-two': [
    [5, ['C21', 'B21', 'B21', 'W13', 'W13']],
    [6, ['C21', 'B21', 'B23', 'W13', 'W13']],
    [7, ['C21', 'B21', 'B23', 'W13', 'W13']]
  ]
}
const inName: Record<Wet, string> = { shared: '1BATHWC', one: '1BATH_1WC', two: '2BATH_1WC', 'two-two': '2BATH_2WC' }
const outlets = ({ rooms, wet }: Fit) => assessed[wet]?.find(([count]) => count === rooms)?.[1]
/** Whether an assessed humidity-controlled system exists for these rooms. */
export const hasHygro = (fit: Fit) => outlets(fit) !== undefined

interface Fans {
  [key: string]: unknown
}
/** The powers of a fan follow the air it moves. */
const scaled = (fans: Fans, by: number) =>
  Object.fromEntries(
    Object.entries(fans).map(([key, value]) => [
      key,
      typeof value === 'number' && key.endsWith('W') ? value * by : value
    ])
  )
function air(ventilation: Part, fit: Fit): Part {
  const wetRoomInventory = inventory(fit),
    flow = airFlow(fit),
    by = flow / 90
  if (ventilation.kind === 'ASSESSED_HYGRO_B_F4') {
    const bedrooms = fit.rooms - 1
    return {
      ...ventilation,
      kind: 'ASSESSED_HYGRO_B_BAHIA_V12',
      profile: `BAHIA_V12_HYGRO_B_F${fit.rooms}_${inName[fit.wet]}_PREMIUM_MW`,
      wetRoomInventory,
      applicabilityReference: note(`${fit.rooms} main rooms and the wet rooms of the description`),
      fanBaseW: ((ventilation.fanBaseW as number) * leastFlow(fit.rooms)) / 90,
      fanPeakW: ((ventilation.fanPeakW as number) * leastFlow(fit.rooms)) / 90,
      control: { kind: 'INDEPENDENT_TIMED_KITCHEN_AND_WC', source: note('timed peak in kitchen and WC') },
      composition: {
        extractor: 'EasyHOME HYGRO COMPACT Premium MW',
        mouths: outlets(fit),
        livingRoomEhCount: 1,
        actualBedroomCount: bedrooms,
        bedroomEhCount: bedrooms
      }
    }
  }
  const moved = (stream: unknown) => ({ ...(stream as Part), baseFlowM3PerHour: flow, peakFlowM3PerHour: flow }),
    { inlets } = ventilation as { inlets: Part | 'NONE' }
  return {
    ...ventilation,
    wetRoomInventory,
    extract: moved(ventilation.extract),
    ...(ventilation.supply ? { supply: moved(ventilation.supply) } : {}),
    ...(inlets === 'NONE' ? {} : { inlets: { ...inlets, moduleM3PerHour: (inlets.moduleM3PerHour as number) * by } }),
    fans: scaled(ventilation.fans as Fans, by)
  }
}

// ---- The rooms
interface Room extends Part {
  roomId: string
  levelId: string
  areaM2: number
  use: string
  part: string
  source: string
}
interface Circuit {
  rooms: Pick<Room, 'roomId' | 'areaM2' | 'source'>[]
}
interface Survey {
  groupAreaM2: number
  rooms: Room[]
  connections: Part[]
  roomCoverage: string
  levelInventory?: object[]
  electricBath: Circuit
  electricB?: Circuit & { emitterId: string; generatorId: string; generationId: string }
  outsideElectric?: object
  electricOwnership?: { electricAB: Circuit }
}
const levelNames = ['ground', 'upper']
/** A list of rooms that fills each floor: the living room with the kitchen, the bedrooms, the bathrooms and the WCs. */
function roomsIn({ rooms, wet, floors }: Fit) {
  const [withWc, withoutWc, wcs] = wetRooms[wet],
    byFloor = roomsBy(rooms, floors.length),
    list = floors.map((): { roomId: string; model: string; size: number }[] => [])
  list[0].push({ roomId: 'living', model: 'living', size: 35 })
  let bedroom = 0
  byFloor.forEach((count, i) => {
    for (let left = i ? count : count - 1; left > 0; left--)
      list[i].push({ roomId: 'bedroom-' + ++bedroom, model: 'bedroom-1', size: 11 })
  })
  // The first WC is downstairs, the first bathroom beside the bedrooms.
  for (let i = 0; i < wcs; i++)
    list[Math.min(i, floors.length - 1)].push({ roomId: 'wc' + (i ? '-2' : ''), model: 'wc', size: 2 })
  for (let i = 0; i < withWc + withoutWc; i++)
    list[Math.max(0, floors.length - 1 - i)].push({ roomId: 'bath' + (i ? '-2' : ''), model: 'bath', size: 6 })
  return list.flatMap((items, i) => {
    const all = items.reduce((sum, { size }) => sum + size, 0)
    return items.map(({ size, ...room }) => ({ ...room, levelId: levelNames[i], areaM2: (size * floors[i]) / all }))
  })
}
/** The largest area that one stove or one indoor unit may heat, in m². For cooling alone the method sets no limit. */
export const reach = 100
/**
 * The bedrooms that a pellet stove leaves to their electric heaters in a large house (Annexe III §8.2.4): whole rooms, from
 * the last one, until the rest without the bathrooms has 100 m² at most. Nothing where the stove would then heat no more
 * than the electric heaters (p. 533), which the library does not calculate.
 */
export function beyondStove(fit: Fit): string[] | undefined {
  const rooms = roomsIn(fit),
    area = (list: typeof rooms) => list.reduce((sum, { areaM2 }) => sum + areaM2, 0),
    baths = rooms.filter(({ model }) => model === 'bath'),
    served = rooms.filter(({ model }) => model !== 'bath'),
    left: typeof rooms = []
  while (area(served) > reach) {
    const last = served.findLastIndex(({ model }) => model === 'bedroom-1')
    if (last < 0) return undefined
    left.push(...served.splice(last, 1))
  }
  return served.length > 1 && served[0].areaM2 > area(baths) + area(left) ? left.map(({ roomId }) => roomId) : undefined
}
function survey(emitter: Survey, fit: Fit) {
  const models = new Map(emitter.rooms.map(room => [room.roomId, room])),
    door = emitter.connections[0]
  emitter.rooms = roomsIn(fit).map(({ model, roomId, levelId, areaM2 }) => ({
    ...models.get(model)!,
    roomId,
    levelId,
    areaM2,
    source: note(roomId + ', ' + levelId + ' floor')
  }))
  const beyond = emitter.electricB ? (beyondStove(fit) ?? []) : []
  if (emitter.electricB && beyond.length) {
    for (const room of emitter.rooms) if (beyond.includes(room.roomId)) room.part = 'O'
    const { emitterId, generatorId, generationId } = emitter.electricB
    emitter.outsideElectric = {
      kind: 'COMMON_WITH_B',
      emitterId,
      generatorId,
      generationId,
      source: note(`rooms beyond the ${reach} m² of the stove, heated by the panels alone`)
    }
  }
  const listed = (chosen: (room: Room) => boolean) =>
    emitter.rooms.filter(chosen).map(({ roomId, areaM2, source }) => ({ roomId, areaM2, source }))
  emitter.electricBath.rooms = listed(({ use }) => use === 'BATHROOM')
  if (emitter.electricB)
    emitter.electricB.rooms = listed(({ use, roomId }) => use !== 'BATHROOM' && roomId !== 'living')
  if (emitter.electricOwnership) emitter.electricOwnership.electricAB.rooms = listed(({ use }) => use !== 'BATHROOM')
  emitter.connections = emitter.rooms
    .filter(({ roomId }) => roomId !== 'living')
    .map(({ roomId }) => ({ ...door, secondRoomId: roomId }))
  emitter.groupAreaM2 = fit.floors.reduce((sum, area) => sum + area, 0)
  const complete = fit.floors.length > 1 || beyond.length > 0
  if (complete) emitter.roomCoverage = 'COMPLETE_ACTUAL_ROOMS'
  if (complete || emitter.levelInventory)
    emitter.levelInventory = fit.floors.map((areaM2, i) => ({
      levelId: levelNames[i],
      areaM2,
      source: note('useful area of the ' + levelNames[i] + ' floor')
    }))
}

/** The parts of an installation that name rooms or floors. */
interface Fitted {
  levelBindings?: object
  floorEmitter?: { storeyPlacement?: 'GROUND_SLAB_ONLY' }
  emitter?: { servedAreasM2?: number[]; ceilingBand?: string; twoStoreyPlacement?: object }
  cooling?: { emitter: { servedAreasM2?: number[] } }
  pelletHeatingInstallation?: { emitter: Survey }
  manualLogHeatingInstallation?: { emitter: Survey }
}
/** Changes the equipment of `house` in place, so that it stands in the described rooms. */
export function fit(house: Pick<House, 'installation' | 'ventilation'>, rooms: Fit, underSlopes: boolean) {
  const { floors } = rooms,
    installation = house.installation as unknown as Fitted,
    {
      floorEmitter,
      emitter,
      cooling,
      pelletHeatingInstallation: pellet,
      manualLogHeatingInstallation: logs
    } = installation,
    levels = ['GROUND', 'UPPER']
  house.ventilation = air(house.ventilation as unknown as Part, rooms) as unknown as House['ventilation']
  if (cooling?.emitter.servedAreasM2) cooling.emitter.servedAreasM2 = [floors.reduce((sum, area) => sum + area, 0)]
  if (emitter?.servedAreasM2) emitter.servedAreasM2 = [...floors]
  for (const stove of [pellet, logs]) if (stove) survey(stove.emitter, rooms)
  if (floors.length < 2) return
  // The library has no heated floor upstairs: the slab gives all the heat.
  if (floorEmitter) floorEmitter.storeyPlacement = 'GROUND_SLAB_ONLY'
  if (logs || (pellet && underSlopes))
    installation.levelBindings = { groundLevelId: 'ground', upperLevelId: 'upper', source: note('the two floors') }
  if (!emitter?.servedAreasM2) return
  emitter.twoStoreyPlacement = {
    floors: floors.map((areaM2, i) => ({
      level: levels[i],
      areaM2,
      ceilingBand: emitter.ceilingBand,
      source: note('useful area of the floor')
    })),
    units: floors.map((_, unitIndex) => ({
      unitIndex,
      installedLevel: levels[unitIndex],
      servedLevel: levels[unitIndex],
      source: note('one indoor unit on each floor, for that floor')
    })),
    roomCoverage: 'ALL_ROOMS_INCLUDING_BATHROOMS',
    complementaryEmitters: 'NONE',
    source: note('one outdoor unit with two indoor units, together serving every room')
  }
}
