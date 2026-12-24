// PROTOTYPE. From the plan to the shape that the library measures and calculates, and its Bbio from the worker of the
// Atelier. A house that the library cannot calculate gets no figure: `gapsOf` says why.
import { measureShape } from '../../dist/index.js'
import type { HouseShape, ShapeOpening } from '../../dist/index.js'
import { createWorker } from '../studio-worker-factory.ts'
import { declare, describedInputs } from '../studio/model.ts'
import { roomsBy, settle, type Described } from '../studio/own.ts'
import { openYears } from '../studio/weather.ts'
import type { Answer } from '../studio/types.ts'
import {
  areaOf,
  between,
  boxOf,
  ceiling,
  innerOf,
  inside,
  indexOf,
  knee,
  slopesOf,
  thick,
  type Floor,
  type House
} from './house.ts'

/** Of the floor inside the walls, what partitions and stairs leave. The described house of the Atelier has the same. */
const kept = 0.95
/** Floor between the walls of each level. Under slopes only what has 1.80 m of height counts. */
export function insideAreas(house: House): number[] {
  const { ground, upper } = house,
    low = areaOf(innerOf(ground))
  if (!upper) return [low]
  if (upper.kind !== 'slopes') return [low, areaOf(innerOf(upper.floor))]
  if (ground.pts.length > 4) return [low]
  const { length, span } = slopesOf(house),
    lost = (1.8 - knee) / Math.tan((house.roof.pitch * Math.PI) / 180)
  return [low, Math.max(0, span - 2 * thick - 2 * lost) * (length - 2 * thick)]
}

function openingsOf(floor: Floor): ShapeOpening[] {
  return floor.openings
    .filter(({ kind }) => kind !== 'door')
    .map(({ id, wall, kind, at, w, h, sill }) => {
      const i = indexOf(floor, wall),
        corner = inside(floor, i) || inside(floor, (i + 1) % floor.pts.length)
      return {
        id,
        sideId: wall,
        typeId: (kind === 'bay' ? 'clear' : 'casement') + (corner ? '-corner' : ''),
        startM: at,
        sillM: sill,
        widthM: w,
        heightM: h
      }
    })
}
/** The house as the library takes it. Garage and roof windows are not in it. */
export function toShape(house: House): HouseShape {
  const { ground, upper, roof, front } = house,
    slopes = upper?.kind === 'slopes',
    areas = insideAreas(house),
    area = kept * areas.reduce((sum, value) => sum + value, 0),
    rooms = roomsBy(roomsFor(area), areas.length),
    floors = upper ? [ground, upper.floor] : [ground],
    { x0, x1, y0, y1 } = boxOf(ground.pts)
  return {
    outline: ground.pts.map(([xM, yM]) => ({ xM, yM })),
    rotationClockwiseDegrees: front,
    wallThicknessM: thick,
    sides: ground.walls.map(({ id, joined }) => ({ id, beyond: joined ? 'HEATED_NEIGHBOUR' : 'OUTSIDE' })),
    levels: floors.map((floor, i) => ({
      heightM: slopes && i ? knee : ceiling,
      habitableM2: areas[i] * kept,
      mainRooms: rooms[i],
      openings: openingsOf(floor)
    })) as HouseShape['levels'],
    ...(upper ? { intermediateFloorM: between } : {}),
    roof: slopes
      ? { kind: 'HEATED_GABLE', pitchDegrees: roof.pitch, ridgeAlong: x1 - x0 >= y1 - y0 ? 'x' : 'y' }
      : roof.kind === 'pitched'
        ? { kind: 'UNHEATED_ATTIC', pitchDegrees: roof.pitch }
        : { kind: 'FLAT' },
    source: 'Atelier · plan drawn by the visitor'
  }
}
const roomsFor = (area: number) => Math.min(7, Math.max(2, Math.round(area / 25) + 1))

/** The whole declaration: the plan, with the insulation and the equipment that the Atelier assumes. */
export function declarationOf(house: House) {
  const inputs = describedInputs({}),
    shape = toShape(house),
    floors = shape.levels.map(({ habitableM2 }) => habitableM2),
    area = floors.reduce((sum, value) => sum + value, 0),
    storeys = house.upper ? (house.upper.kind === 'slopes' ? 'slopes' : 'two') : 'one',
    doorM2 = [house.ground, ...(house.upper ? [house.upper.floor] : [])]
      .flatMap(({ openings }) => openings)
      .filter(({ kind }) => kind === 'door')
      .reduce((sum, { w, h }) => sum + w * h, 0),
    described: Described = {
      own: {},
      answers: { ...settle({ storeys }), area, rooms: roomsFor(area) },
      shape,
      surfaces: measureShape(shape),
      floors,
      doorM2
    }
  described.answers.wet = described.answers.rooms > 5 ? 'two' : 'one'
  return declare(inputs, described)
}

export interface Bbio {
  value: number
  most: number
}
let worker: Worker | undefined,
  busy = false
/** Stops the calculation that is under way. An idle worker keeps its weather. */
export function halt() {
  if (!busy) return
  worker?.terminate()
  worker = undefined
  busy = false
}
export async function bbioOf(house: House): Promise<Bbio> {
  halt()
  const declaration = declarationOf(house),
    { thBC, thD } = await openYears('H2b')
  worker ??= createWorker()
  const mine = worker
  busy = true
  return new Promise((done, fail) => {
    mine.onerror = event => fail(new Error(event.message))
    mine.onmessage = ({ data }: MessageEvent<Answer>) => {
      busy = false
      if (data.type === 'error') fail(new Error(data.message))
      if (data.type === 'probe') done({ value: data.figures.values.bbio!, most: data.figures.limits.bbio! })
    }
    mine.postMessage({ type: 'probe', house: declaration, thBC, thD, fig: 'bbio' })
  })
}
