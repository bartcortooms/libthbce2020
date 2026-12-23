// The equipment of the rectangular example in one of the drawn houses. The products stay the same. What depends on the
// floors is declared again: the rooms around a stove, one indoor unit per floor, and the slab that heats.
import type { Drawing, House } from '../../dist/index.js'

/** What a package brings to a house, beside the pipes in its slab. */
type Kit = Pick<House, 'id' | 'scenario' | 'ventilation' | 'installation' | 'initial'> &
  Partial<Pick<House, 'photovoltaic'>> & { envelope: { slab: object } }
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
/** The parts of an installation that name rooms or floors, as the packages declare them. */
interface Fitted {
  floorEmitter?: { storeyPlacement?: 'GROUND_SLAB_ONLY' }
  emitter?: { servedAreasM2?: number[]; ceilingBand?: string; twoStoreyPlacement?: object }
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
  if (!('physicalElection' in kit.envelope.slab)) delete slab.physicalElection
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
