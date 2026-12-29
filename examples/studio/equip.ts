// The equipment of a house, put together from separate choices, and placed in one of the drawn houses. Every part comes
// from an example house of the library, so the values of its products are illustrative. What depends on the floors is
// declared again: the rooms around a stove, one indoor unit per floor, and the slab that heats.
import {
  exampleAirUnit,
  exampleCombi,
  exampleFloorCet,
  exampleFloorCooling,
  exampleFloorPv,
  exampleGasWater,
  exampleGroundCooling,
  exampleGroundSource,
  exampleHouse,
  exampleLogs,
  exampleSolarWater,
  exampleVariableFlow
} from '../../dist/index.js'
import { furnish } from './air-living.ts'
import { besideHeating, onExtract, toExtract } from './extract-water.ts'
import { coolSlab } from './ground.ts'
import { reach } from './rooms.ts'
import { hygro, rated } from './typical.ts'
import type { Ground } from './ground.ts'
import type { Drawing, House } from '../../dist/index.js'
import type { Equipment, Heat, Water } from './types.ts'

type Part = Record<string, unknown>
/** An example house as the choices take it apart: each kind of installation has its own type in the library. */
interface Machine {
  scenario: { actualEquipment: Part }
  ventilation: object
  installation: Part & {
    kind: string
    heatPump?: Part
    cooling?: object | undefined
    domesticHotWater?: object | undefined
  }
  initial: Part & { thC: Part; thDStartupSeeds: Part[] }
  photovoltaic?: object | undefined
}
const parts = (house: House) => structuredClone(house) as unknown as Machine
const names = (house: Machine, equipment: Part) => Object.assign(house.scenario.actualEquipment, equipment)
/** A tank of its own: what heats it, and the name the library gives to it. */
const tanks = {
  'heat-pump': () => [exampleHouse('air-air').installation.domesticHotWater, 'HEAT_PUMP_STORAGE'] as const,
  tank: () => [exampleHouse('electric').installation.domesticHotWater, 'DIRECT_JOULE_STORAGE'] as const,
  solar: () => [exampleSolarWater().installation.domesticHotWater, 'SOLAR_STORAGE'] as const
}
type Tank = keyof typeof tanks
function withTank(house: Machine, water: Tank, kinds: Partial<Record<Tank, string>> = {}) {
  const [tank, domesticHotWater] = tanks[water]()
  house.installation.domesticHotWater = structuredClone(tank)
  house.installation.kind = kinds[water] ?? house.installation.kind
  names(house, { domesticHotWater })
  return house
}

const heatPump = (certified: boolean) => {
  const house = exampleHouse('air-water')
  return certified ? rated(house) : house
}
/** The same heat pump without its hot water, which gets a tank of its own. */
function heatingOnly(certified: boolean, water: Tank) {
  const pump = heatPump(certified),
    house = parts(pump),
    { hp } = pump.installation,
    { operatingWaterC, ...start } = house.initial,
    pipes = { convective: 0, radiative: 0 }
  house.initial = {
    ...start,
    heating: {
      thC: {
        remainingEnergyWh: 0,
        undersizedHours: 0,
        operatingWaterC,
        recoveredHydraulicHeatWh: pipes,
        source: 'Atelier · winter start with water at 20 °C'
      },
      thD: { recoveredHydraulicHeatWh: pipes, source: 'Atelier · comfort start with no heat from the pipes' }
    }
  }
  const { radiatorEmitter, hydraulic, generationControl, heatingProgramming, unheatedBufferFactor, ecsEmitter } =
    house.installation
  house.installation = {
    kind: '',
    basis: 'REFERENCE_EQUIPMENT',
    source: 'Atelier · the same heat pump for the rooms alone, and a separate tank',
    heatingGenerator: { ...hp.heating, source: hp.source, basis: 'REFERENCE_EQUIPMENT' },
    radiatorEmitter,
    hydraulic,
    generationControl,
    heatingProgramming,
    unheatedBufferFactor,
    ecsEmitter
  }
  names(house, { heating: 'AIR_WATER_HEATING' })
  return withTank(house, water, {
    'heat-pump': 'HEATING_ONLY_AIR_WATER_HP_RADIATORS_SEPARATE_CET',
    tank: 'HEATING_ONLY_AIR_WATER_HP_RADIATORS_SEPARATE_ELECTRIC_STORAGE'
  })
}
/** The certified heat pump on the pipes of the slab, which stand at another temperature. */
function heatedSlab(water: Water) {
  const { hp } = heatPump(true).installation,
    heating = { ...hp.heating, compressor: { ...hp.heating.compressor, emitterTypology: 1 } }
  if (water !== 'same') {
    const house = parts(exampleFloorPv())
    delete house.photovoltaic
    house.installation.heatingGenerator = { ...heating, source: hp.source, basis: 'REFERENCE_EQUIPMENT' }
    return withTank(house, water as Tank)
  }
  const house = parts(exampleFloorCooling())
  house.installation.hp = { ...hp, heating }
  delete house.installation.cooling
  names(house, { cooling: 'NONE' })
  return house
}
/** The heated floor of the library, with a heat pump that has no certified rating. */
function defaultSlab(water: Water) {
  if (water === 'heat-pump-only') return parts(exampleFloorCet())
  if (water !== 'same') {
    const house = parts(exampleFloorPv())
    delete house.photovoltaic
    // Its water heater has a backup of its own, which the other houses do not need.
    return water === 'heat-pump' ? house : withTank(house, water as Tank)
  }
  const house = parts(exampleFloorCooling())
  delete house.installation.cooling
  names(house, { cooling: 'NONE' })
  return house
}
/** The heat pump on the ground, with radiators or with the slab, which the ground also cools in summer or not. */
function onGround(heat: Ground, water: Water) {
  const slab = exampleGroundCooling()
  if (heat !== 'ground-cooled') delete slab.installation.hp.groundCooling
  const house = parts(heat === 'ground' ? exampleGroundSource() : slab)
  // The library has no such machine beside another water heater, and refuses it.
  return water === 'same' ? house : withTank(house, water as Tank)
}
/** The rooms and the hot water. Which pairs the library calculates is said in equipment.ts. */
function heated(heat: Heat, water: Water): Machine {
  switch (heat) {
    case 'pump':
    case 'pump-default':
      return water === 'same' ? parts(heatPump(heat === 'pump')) : heatingOnly(heat === 'pump', water as Tank)
    case 'pump-reset':
      return water === 'same' ? parts(exampleVariableFlow()) : withTank(parts(exampleVariableFlow()), water as Tank)
    case 'floor':
      return heatedSlab(water)
    case 'floor-default':
      return defaultSlab(water)
    case 'ground':
    case 'ground-floor':
    case 'ground-cooled':
      return onGround(heat, water)
    case 'air': {
      const house = parts(exampleHouse('air-air'))
      delete house.installation.heatPump!.cooling
      names(house, { cooling: 'NONE' })
      return withTank(house, water as Tank)
    }
    case 'air-living':
      return withTank(parts(exampleAirUnit()), water as Tank)
    case 'gas':
      return water === 'same'
        ? parts(exampleCombi())
        : withTank(parts(exampleHouse('gas')), water as Tank, {
            'heat-pump': 'NATURAL_GAS_CONDENSING_RADIATORS_SEPARATE_THERMODYNAMIC_ECS'
          })
    case 'pellet':
      return withTank(parts(exampleHouse('pellet')), water as Tank, {
        'heat-pump': 'PELLET_STOVE_COMPLEMENTARY_ELECTRIC_SEPARATE_THERMODYNAMIC_ECS'
      })
    case 'logs':
      return withTank(parts(exampleLogs()), water as Tank)
    case 'panels-certified': {
      const house = heated('panels', water)
      // The least variation that the method counts for a certified heater.
      Object.assign((house.installation as unknown as { emitter: object }).emitter, {
        temporalControl: { status: 'CERTIFIED', variationK: 0.2 }
      })
      return house
    }
    case 'panels':
      return water === 'gas' ? parts(exampleGasWater()) : withTank(parts(exampleHouse('electric')), water as Tank)
  }
}
/** The rectangular example with this equipment. */
export function equipment({ heat, water, vent, cooling, solar }: Equipment): House {
  let house = heated(heat, besideHeating(water))
  if (onExtract(water)) toExtract(house.installation)
  if (vent === 'hygro') house = hygro(house as unknown as House) as unknown as Machine
  if (vent === 'recovery') {
    const source = parts(exampleHouse('double-flow')),
      /** The heat exchanger remembers the air it supplied the hour before. */
      supplied = ({ previousSupplyDensityKgPerM3 }: Part) => ({ previousSupplyDensityKgPerM3 })
    house.ventilation = source.ventilation
    names(house, { ventilation: 'FIXED_DOUBLE_FLOW' })
    Object.assign(house.initial.thC, supplied(source.initial.thC))
    house.initial.thDStartupSeeds.forEach((seed, i) => Object.assign(seed, supplied(source.initial.thDStartupSeeds[i])))
  }
  if (cooling && heat === 'air') {
    house.installation.heatPump!.cooling = parts(exampleHouse('air-air')).installation.heatPump!.cooling
    names(house, { cooling: 'REVERSIBLE_AIR_TO_AIR_HP_COOLING' })
  } else if (cooling) {
    house.installation.cooling = parts(exampleFloorCooling()).installation.cooling
    names(house, { cooling: 'INDEPENDENT_COOLING_ONLY' })
  }
  if (solar) house.photovoltaic = parts(exampleHouse('electric-pv')).photovoltaic
  return house as unknown as House
}

/** What equipment brings to a house, beside the pipes in its slab. */
type Kit = Pick<House, 'id' | 'scenario' | 'ventilation' | 'installation' | 'initial'> &
  Partial<Pick<House, 'photovoltaic'>> & { envelope: { slab?: object } }
interface Floor {
  levelId: string
  shabM2: number
}
interface Room {
  roomId: string
  areaM2: number
  levelId: string
  source: string
}
interface Circuit {
  rooms: Pick<Room, 'roomId' | 'areaM2' | 'source'>[]
}
/** The parts of an installation that name rooms or floors. */
interface Fitted {
  floorEmitter?: { storeyPlacement?: 'GROUND_SLAB_ONLY' }
  emitter?: { servedAreasM2?: number[]; ceilingBand?: string; twoStoreyPlacement?: object }
  cooling?: { emitter: { servedAreasM2?: number[] } }
  pelletHeatingInstallation?: { emitter: Survey & { electricB: Circuit } }
  manualLogHeatingInstallation?: { emitter: Survey & { electricOwnership: { electricAB: Circuit } } }
}
interface Survey {
  rooms: Room[]
  electricBath: Circuit
  roomCoverage: string
  levelInventory?: object[]
}

const note = (text: string) => 'Atelier two-storey house — illustrative value — ' + text
/** The rooms of the two-storey houses: 38 m² on each floor, with the stove in the living room. */
const rooms: Record<string, [level: 'ground' | 'upper', areaM2: number]> = {
  living: ['ground', 26],
  'bedroom-1': ['ground', 10],
  wc: ['ground', 2],
  'bedroom-2': ['upper', 16],
  'bedroom-3': ['upper', 16],
  bath: ['upper', 6]
}
function survey(emitter: Survey, circuits: Circuit[], floors: Floor[]) {
  for (const room of emitter.rooms) {
    const [level, areaM2] = rooms[room.roomId]
    Object.assign(room, {
      levelId: level,
      areaM2,
      source: note(areaM2 + ' m² ' + room.roomId + ', ' + level + ' floor')
    })
  }
  for (const circuit of circuits)
    circuit.rooms = circuit.rooms.map(({ roomId }) => {
      const { areaM2, source } = emitter.rooms.find(room => room.roomId === roomId)!
      return { roomId, areaM2, source }
    })
  emitter.roomCoverage = 'COMPLETE_ACTUAL_ROOMS'
  emitter.levelInventory = floors.map(({ levelId, shabM2 }) => ({
    levelId,
    areaM2: shabM2,
    source: note('useful area of the ' + levelId + ' floor')
  }))
}
function onTwoFloors(installation: Fitted, floors: Floor[]) {
  const { floorEmitter, emitter, pelletHeatingInstallation: pellet, manualLogHeatingInstallation: logs } = installation
  // The library has no heated floor upstairs: the slab gives all the heat.
  if (floorEmitter) floorEmitter.storeyPlacement = 'GROUND_SLAB_ONLY'
  coolSlab(installation, floors[0].shabM2)
  if (emitter?.servedAreasM2) {
    const names = ['GROUND', 'UPPER']
    emitter.servedAreasM2 = floors.map(floor => floor.shabM2)
    emitter.twoStoreyPlacement = {
      floors: floors.map(({ shabM2 }, i) => ({
        level: names[i],
        areaM2: shabM2,
        ceilingBand: emitter.ceilingBand,
        source: note('useful area of the floor')
      })),
      units: names.map((level, unitIndex) => ({
        unitIndex,
        installedLevel: level,
        servedLevel: level,
        source: note('one indoor unit on each floor, for that floor')
      })),
      roomCoverage: 'ALL_ROOMS_INCLUDING_BATHROOMS',
      complementaryEmitters: 'NONE',
      source: note('one outdoor unit with two indoor units, together serving every room')
    }
  }
  furnish(
    installation,
    [
      { living: rooms.living[1], helped: rooms['bedroom-1'][1] + rooms.wc[1], baths: 0, apart: 0 },
      { living: 0, helped: rooms['bedroom-2'][1] + rooms['bedroom-3'][1], baths: rooms.bath[1], apart: 0 }
    ],
    note('the unit in the living room downstairs, two bedrooms and the bathroom upstairs')
  )
  if (pellet) survey(pellet.emitter, [pellet.emitter.electricB, pellet.emitter.electricBath], floors)
  if (logs) survey(logs.emitter, [logs.emitter.electricOwnership.electricAB, logs.emitter.electricBath], floors)
}

/** The drawn house with the equipment of `kit`, which is an example house of its own. */
export function equipped(plan: Drawing, kit: Kit): Drawing {
  const { id, scenario, ventilation, installation, initial, photovoltaic } = structuredClone(kit),
    surface = plan.regulatorySurface
  if ('levels' in surface) onTwoFloors(installation as Fitted, surface.levels)
  const slab = { ...plan.envelope.slab }
  // Pipes in the slab: it is no longer the ordinary one, and the method takes another surface resistance for it.
  if (!('physicalElection' in (kit.envelope.slab ?? {}))) delete slab.physicalElection
  return {
    ...plan,
    // The generators belong to the group of rooms that this name gives.
    id,
    scenario,
    ventilation,
    installation,
    initial,
    ...(photovoltaic ? { photovoltaic } : {}),
    envelope: { ...plan.envelope, slab }
  } as Drawing
}

/** Every room of a stove, and the circuits that name it, at the size of the house. */
function scaleRooms(part: unknown, scale: number, size: number) {
  if (Array.isArray(part)) for (const item of part) scaleRooms(item, scale, size)
  else if (part && typeof part === 'object')
    for (const [key, value] of Object.entries(part)) {
      if (key === 'areaM2') (part as Part)[key] = value * scale
      else if (key === 'groupAreaM2') (part as Part)[key] = size
      else scaleRooms(value, scale, size)
    }
}
/** The rectangle has another useful area: what its equipment says of the rooms it serves follows. */
export function sized(house: House, size: number, scale: number) {
  const { emitter, cooling, pelletHeatingInstallation, manualLogHeatingInstallation } =
    house.installation as unknown as Fitted
  for (const part of [emitter, cooling?.emitter]) if (part?.servedAreasM2) part.servedAreasM2 = [size]
  coolSlab(house.installation, size)
  scaleRooms(pelletHeatingInstallation ?? manualLogHeatingInstallation, scale, size)
  // The living room, three bedrooms, the WC and the bathroom of the example, in its proportions. A unit helps to heat
  // 100 m² at most, so the last bedrooms of a larger house have their electric heaters alone.
  const bedroom = 11 * scale,
    without = (35 + 2) * scale,
    helped = Math.min(3, Math.floor((reach - without) / bedroom + 1e-9))
  furnish(
    house.installation,
    [{ living: 35 * scale, helped: 2 * scale + helped * bedroom, baths: 6 * scale, apart: (3 - helped) * bedroom }],
    `Atelier — the rooms of the example at ${size} m²`
  )
}
