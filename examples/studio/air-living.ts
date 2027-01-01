// One air-to-air heat pump in the living room, and electric heaters in the other rooms (Annexe III §8.2.3, p. 531). The
// calculation wants to know which rooms the unit can help to heat, and what heat the living room needs in the cold. Both
// follow from the house here. Where the values come from: docs/studio/equipment.md, "One unit in the living room".
import { compile, compileShape, declaration, isShaped, siteOf, teachingClimate } from '../../dist/index.js'
import { reach, roomsIn, type Rooms } from './rooms.ts'
import type { House, ShapedHouse } from '../../dist/index.js'

/** The unit gives at least this many times the need of its own room, or it heats no other (p. 531). */
export const margin = 1.3

// ---- The rooms
/** The rooms of a storey, in m². */
export interface AirRooms {
  /** The living room, where the unit hangs. */
  living: number
  /** What the unit helps to heat, beside the electric heaters. */
  helped: number
  baths: number
  /** What the electric heaters heat alone. */
  apart: number
}
/** What a visitor can say of these rooms, in m². */
export interface AirAnswers {
  living: number
  baths: number
  apart: number
}
const half = (value: number) => Math.round(value * 2) / 2
const sum = (values: readonly number[]) => values.reduce((all, value) => all + value, 0)
/** The bathrooms of each floor, in the list of rooms that fills it. */
function bathsBy(rooms: Rooms & { living: number }) {
  const list = roomsIn(rooms)
  return rooms.floors.map((_, i) =>
    sum(list.filter(({ kind, floor }) => kind === 'bath' && floor === i).map(({ areaM2 }) => areaM2))
  )
}
/** A bathroom has 6 m², as in the example house and in the list of rooms around a stove. */
const bathM2 = 6
/** What the bathrooms and the rooms out of reach can be, in m²: the least, what the page assumes, and the most. */
export function airLimits(rooms: Rooms & { living: number }, said?: number) {
  const { floors, living } = rooms,
    usual = bathsBy(rooms),
    all = sum(usual),
    count = roomsIn(rooms).filter(({ kind }) => kind === 'bath').length,
    // Every floor keeps a square metre beside its bathroom.
    room = usual.map((area, i) => (area ? ((floors[i] - (i ? 0 : living) - 1) * all) / area : Infinity)),
    most = Math.max(1, Math.floor(Math.min(...room) * 2) / 2),
    baths = Math.min(most, said ?? count * bathM2),
    others = sum(floors) - living - baths,
    least = Math.max(0, Math.ceil((living + others - reach) * 2 - 1e-9) / 2)
  let apart = 0
  // Whole rooms, from the last one, until the rest has 100 m² at most.
  for (const { kind, areaM2 } of roomsIn(rooms).reverse())
    if (apart < least && kind !== 'bath' && kind !== 'living') apart += areaM2
  const farthest = Math.max(least, Math.floor(others * 2) / 2)
  return {
    baths: { usual: baths, most },
    apart: { least, usual: Math.min(farthest, Math.max(least, half(apart))), most: farthest }
  }
}
/** The rooms of each floor. What is out of reach is upstairs first, far from the living room. */
export function airRooms(rooms: Rooms & AirAnswers): AirRooms[] {
  const usual = bathsBy(rooms),
    all = sum(usual)
  let left = rooms.apart
  return rooms.floors
    .map((area, i) => ({ living: i ? 0 : rooms.living, baths: (rooms.baths * usual[i]) / all, area }))
    .reverse()
    .map(({ living, baths, area }) => {
      const others = Math.max(0, area - living - baths),
        apart = Math.min(left, others)
      left -= apart
      return { living, helped: others - apart, baths, apart }
    })
    .reverse()
}

type Part = Record<string, unknown>
interface WithUnit {
  rooms?: Part & { partANeedAtBaseW: number; source: string }
  electricHeaters?: Partial<Record<'partB' | 'bathrooms' | 'outOfReach', Part & { nominalPowerW: number }>>
}
/** The heaters of the example: 1.6 kW for 35 m², and 600 W in a bathroom of 6 m². Larger rooms have more of them. */
const powerW = (area: number, kind: 'room' | 'bath') =>
  kind === 'bath' ? Math.max(600, 100 * area) : Math.max(1600, (1600 * area) / 35)
/** Puts these rooms in an installation with one air unit in the living room. Every other installation stays as it is. */
export function furnish(installation: object, floors: readonly AirRooms[], source: string) {
  const all = installation as WithUnit,
    { rooms, electricHeaters: heaters } = all
  if (!rooms || !heaters) return
  const total = (key: keyof AirRooms) => sum(floors.map(floor => floor[key]))
  Object.assign(rooms, {
    floors: floors.map(({ living, helped, baths, apart }, i) => ({
      ...{ level: i ? 'UPPER' : 'GROUND', partAM2: living, partBM2: helped, bathroomsM2: baths, outOfReachM2: apart }
    })),
    source
  })
  const sized = (area: number, kind: 'room' | 'bath') => {
    const watts = Math.round(powerW(area, kind) / 10) * 10,
      model = heaters[kind === 'bath' ? 'bathrooms' : 'partB']
    return { ...model, nominalPowerW: watts, source: `Atelier — ${watts} W of electric heaters in these rooms` }
  }
  all.electricHeaters = {
    ...(total('helped') > 0 ? { partB: sized(total('helped'), 'room') } : {}),
    ...(total('baths') > 0 ? { bathrooms: sized(total('baths'), 'bath') } : {}),
    ...(total('apart') > 0 ? { outOfReach: sized(total('apart'), 'room') } : {})
  } as NonNullable<WithUnit['electricHeaters']>
}

// ---- The cold
/** The house in the cold for which its heating is sized. */
export interface Cold {
  /** The exterior base temperature of the method (Annexe III §3.1.3), in °C. */
  outdoorC: number
  /** What the unit gives at that temperature, in W. */
  unitW: number
  /** What the whole house loses for each degree, in W/K. */
  lossWPerK: number
  /** What the living room needs, in W. */
  needW: number
  /** Whether the unit helps to heat the other rooms: it gives 1.3 times that need. */
  helps: boolean
  /** The rooms that it could then help to heat, and those that have electric heaters alone beside the bathrooms, in m². */
  helpedM2: number
  apartM2: number
}
interface Surface {
  area: number
  uValue: number
  bFactor?: number
  declaredEffectiveBoundary?: { bTherm: number }
}
interface Compiled {
  building: {
    envelope: {
      walls: Surface[]
      windows: Surface[]
      roofs: Surface[]
      floors: Surface[]
      linearThermalBridges?: { length: number; psiValue: number; bFactor?: number }[]
      q4PaSurf: number
    }
  }
  installation: { components: { emitter?: { reach?: { exteriorBaseTemperatureC: number; unitCapacityW: number } } }[] }
}
/** Heat in 1 m³ of air, in Wh/K. */
const airWh = 0.34
/** The part of the leaks of the test at 4 Pa that counts in cold weather. A rough value of our own. */
const leaking = 1 / 3
/** Inside when the heating is sized, in °C. */
const indoorC = 19
/** The air that the ventilation brings in from outside, in m³/h. An exchanger gives back what is declared of it, 75 % in the example. */
function freshAir(ventilation: Part) {
  const { extract, supply, exchanger, wetRoomInventory } = ventilation as {
    extract?: { baseFlowM3PerHour: number }
    supply?: object
    exchanger?: { efficiency: number }
    wetRoomInventory?: { numberOfMainRooms: number }
  }
  // A system that follows humidity: the least flow of the regulation for these rooms.
  const flow = extract?.baseFlowM3PerHour ?? 30 + 15 * (wetRoomInventory?.numberOfMainRooms ?? 4)
  return supply ? flow * (1 - (exchanger?.efficiency ?? 0)) : flow
}
function lossOf({ building: { envelope } }: Compiled, ventilation: Part) {
  const { walls, windows, roofs, floors, linearThermalBridges = [], q4PaSurf } = envelope,
    through = [...walls, ...windows, ...roofs, ...floors].reduce(
      (all, { area, uValue, bFactor, declaredEffectiveBoundary }) =>
        all + area * uValue * (bFactor ?? declaredEffectiveBoundary?.bTherm ?? 1),
      0
    ),
    bridges = sum(linearThermalBridges.map(({ length, psiValue, bFactor = 1 }) => length * psiValue * bFactor)),
    leaks = q4PaSurf * sum([...walls, ...windows, ...roofs].map(({ area }) => area)) * leaking
  return through + bridges + airWh * (freshAir(ventilation) + leaks)
}
const recent = new Map<string, Pick<Cold, 'outdoorC' | 'unitW' | 'lossWPerK'>>()
const colds = new WeakMap<object, Cold>()
/** What was found for a declaration of this page, or nothing without a unit in the living room. */
export const coldIn = (house: object) => colds.get(house)
/** The cold of this house, from the library. The last ones stay: the form and the choices ask for them again. */
function measured(house: House | ShapedHouse) {
  const name = JSON.stringify(house),
    known = recent.get(name)
  if (known) return known
  // The base temperature comes from the department and the altitude, so any weather does.
  const climate = teachingClimate(siteOf(house)),
    study = declaration(
      isShaped(house) ? compileShape(house, climate) : compile(house, climate)
    ) as unknown as Compiled,
    { reach: unit } = study.installation.components.find(({ emitter }) => emitter?.reach)!.emitter!,
    made = {
      outdoorC: unit!.exteriorBaseTemperatureC,
      unitW: unit!.unitCapacityW,
      lossWPerK: lossOf(study, house.ventilation as unknown as Part)
    }
  if (recent.size >= 40) recent.delete(recent.keys().next().value!)
  recent.set(name, made)
  return made
}
interface Floors {
  floors: { partAM2: number; partBM2: number; bathroomsM2: number; outOfReachM2: number }[]
}
/**
 * Says what the living room of this house needs in the cold: `said` by the visitor, or its share of what the house loses, by
 * area. Changes the declaration in place. A house without a unit in the living room stays as it is.
 */
export function inTheCold(house: House | ShapedHouse, said?: number) {
  // A shell has no equipment at all.
  const rooms = (house as { installation?: WithUnit }).installation?.rooms
  if (!rooms) return
  // The need has no part in what is measured, so it is the same for every house here.
  rooms.partANeedAtBaseW = 1000
  const cold = measured(house),
    { floors } = rooms as unknown as Floors,
    all = sum(floors.map(floor => floor.partAM2 + floor.partBM2 + floor.bathroomsM2 + floor.outOfReachM2)),
    share = floors[0].partAM2 / all,
    needW = said ?? Math.max(10, Math.round((cold.lossWPerK * (indoorC - cold.outdoorC) * share) / 10) * 10)
  rooms.partANeedAtBaseW = needW
  rooms.source += said
    ? ' · Atelier — need of the living room in the cold, entered by the visitor'
    : ` · Atelier — need of the living room: its share by area of ${Math.round(cold.lossWPerK)} W/K, from ${indoorC} to ${Number(cold.outdoorC.toFixed(1))} °C`
  colds.set(house, {
    ...cold,
    needW,
    helps: cold.unitW >= margin * needW,
    helpedM2: sum(floors.map(floor => floor.partBM2)),
    apartM2: sum(floors.map(floor => floor.outOfReachM2))
  })
}
