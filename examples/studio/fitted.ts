// The equipment of the example house, fitted into a described one: the rooms around a stove, one indoor unit per
// floor, the slab that heats, and an air flow that goes with the rooms. The products stay those of the examples.
import { airRooms, furnish } from './air-living.ts'
import { coolFloors } from './ground.ts'
import { fromBelow, partsOf, placeFloors, radiatorsUpstairs } from './heated-floors.ts'
import { reach, roomsIn, wetRooms, type Rooms } from './rooms.ts'
import type { Wet } from './own.ts'
import type { House } from '../../dist/index.js'

type Part = Record<string, unknown>
/** What of a house the equipment has to go with. */
export interface Fit extends Rooms {
  /** The living room, with an open kitchen, in m². */
  living: number
  /** The bathrooms, and the rooms that a unit in the living room does not help to heat, in m². */
  baths: number
  apart: number
  /** What heats upstairs beside a heated floor, and which part of the upper floor stands over the garage. */
  heatedFloors?: 'slab' | 'radiators' | 'both'
  overGarage?: number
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
export const leastFlow = (rooms: number) => 15 + 15 * rooms + (rooms > 1 ? 15 : 0)
/** The power of the fan of a humidity-controlled system: 7 W in the example, for 90 m³/h. */
export const hygroW = ({ rooms }: Fit) => (7 * leastFlow(rooms)) / 90
/** The bathrooms and WCs that are assessed, by the main rooms they go with: from the first count to the second. */
const assessed: Partial<Record<Wet, readonly [least: number, most: number]>> = {
  shared: [2, 5],
  one: [2, 5],
  '1-1-0': [2, 5],
  '1-0-1': [2, 5],
  '2-0-0': [2, 7],
  '0-1-2': [3, 5],
  two: [3, 7],
  '1-1-1': [3, 7],
  '2-0-1': [3, 7],
  'two-two': [3, 7],
  '1-1-2': [3, 7]
}
/** The name of these rooms in the evaluation, such as 1BATHWC_1BATH_2WC. */
const inName = (wet: Wet) =>
  wetRooms[wet].flatMap((count, i) => (count ? count + ['BATHWC', 'BATH', 'WC'][i] : [])).join('_')
/**
 * The outlets of the evaluation, docs/ventilation.md: a larger one in the kitchen of two main rooms, and larger ones in the
 * bathrooms from six main rooms on.
 */
function outlets({ rooms, wet }: Fit) {
  const [least, most] = assessed[wet] ?? [Infinity, 0]
  if (rooms < least || rooms > most) return undefined
  const [withWc, withoutWc, wcs] = wetRooms[wet],
    large = rooms > 5
  return [
    rooms > 2 ? 'C21' : 'C36',
    ...Array.from({ length: withWc }, () => (large ? 'BW22' : 'BW21')),
    ...Array.from({ length: withoutWc }, (_, i) => (large && i ? 'B23' : 'B21')),
    ...Array.from({ length: wcs }, () => 'W13')
  ]
}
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
      profile: `BAHIA_V12_HYGRO_B_F${fit.rooms}_${inName(fit.wet)}_PREMIUM_MW`,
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
/** The room of the example that each kind takes its emitter and its door from. */
const models = { living: 'living', bedroom: 'bedroom-1', bath: 'bath', wc: 'wc', hall: 'wc' } as const
/**
 * The bedrooms that a pellet stove leaves to their electric heaters in a large house (Annexe III §8.2.4): whole rooms, from
 * the last one, until the rest without the bathrooms has 100 m² at most. Nothing where the stove would then heat no more
 * than the electric heaters (p. 533), which the library does not calculate.
 */
export function beyondStove(fit: Fit): string[] | undefined {
  const rooms = roomsIn(fit),
    area = (list: typeof rooms) => list.reduce((sum, { areaM2 }) => sum + areaM2, 0),
    baths = rooms.filter(({ kind }) => kind === 'bath'),
    served = rooms.filter(({ kind }) => kind !== 'bath'),
    left: typeof rooms = []
  while (area(served) > reach) {
    const last = served.findLastIndex(({ kind }) => kind === 'bedroom')
    if (last < 0) return undefined
    left.push(...served.splice(last, 1))
  }
  return served.length > 1 && served[0].areaM2 > area(baths) + area(left) ? left.map(({ roomId }) => roomId) : undefined
}
function survey(emitter: Survey, fit: Fit) {
  const example = new Map(emitter.rooms.map(room => [room.roomId, room])),
    door = emitter.connections[0]
  emitter.rooms = roomsIn(fit).map(({ kind, roomId, floor, areaM2 }) => ({
    ...example.get(models[kind])!,
    roomId,
    levelId: levelNames[floor],
    areaM2,
    source: note(roomId + ', ' + levelNames[floor] + ' floor')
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
  floorEmitter?: object
  emitter?: { servedAreasM2?: number[]; ceilingBand?: string; twoStoreyPlacement?: object }
  cooling?: { emitter: { servedAreasM2?: number[] } }
  pelletHeatingInstallation?: { emitter: Survey }
  manualLogHeatingInstallation?: { emitter: Survey }
}
/** Changes the equipment of `house` in place, so that it stands in the described rooms. */
export function fit(house: Pick<House, 'installation' | 'ventilation'>, rooms: Fit, underSlopes: boolean) {
  const { floors } = rooms,
    installation = house.installation as unknown as Fitted,
    { emitter, cooling, pelletHeatingInstallation: pellet, manualLogHeatingInstallation: logs } = installation,
    levels = ['GROUND', 'UPPER']
  house.ventilation = air(house.ventilation as unknown as Part, rooms) as unknown as House['ventilation']
  if (cooling?.emitter.servedAreasM2) cooling.emitter.servedAreasM2 = [floors.reduce((sum, area) => sum + area, 0)]
  if (emitter?.servedAreasM2) emitter.servedAreasM2 = [...floors]
  for (const stove of [pellet, logs]) if (stove) survey(stove.emitter, rooms)
  furnish(installation, airRooms(rooms), note('the unit in the living room, and the rooms of the description'))
  // With nothing upstairs the slab gives all the heat.
  const parts = floors.length > 1 && rooms.heatedFloors === 'both' ? partsOf(floors, rooms.overGarage ?? 0) : undefined
  if (parts) coolFloors(installation, floors[0] + floors[1], share => fromBelow(share, parts))
  else coolFloors(installation, floors[0])
  if (floors.length < 2) return
  if (rooms.heatedFloors === 'radiators') radiatorsUpstairs(installation, floors)
  else placeFloors(installation, parts)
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
