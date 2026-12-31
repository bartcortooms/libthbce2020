// Reads the shape of a building from a gbXML file, for whoever wants to go on from it. It calculates nothing, and loads neither
// the method nor the rest of the library: `libthbce2020/gbxml` is an entry of its own. docs/gbxml.md says how to use it.
import { all, documentOf, numeral, one, Refusal, textOfFile, unitsOf } from './file.js'
import { floorsOf, roofsOf, roomsOf } from './covers.js'
import { most, turnOf } from './geometry.js'
import { levelsOf } from './levels.js'
import { modelOf } from './model.js'
import { Notes } from './notes.js'
import { thermalOf } from './thermal.js'
import { wallsOf } from './walls.js'
import type { XmlNode } from '../xml.js'
import type { GbxmlBuilding, GbxmlReading } from './types.js'

export type * from './types.js'
export { writeGbxml } from './write.js'

/**
 * The angle of the y axis from the north (`CADModelAzimuth`). The schema counts an azimuth clockwise from the north. It does not
 * repeat that here, so a file with another angle than 0 carries a doubt.
 */
function azimuthOf(root: XmlNode, notes: Notes): { azimuth: number; given: boolean } {
  const said = all(root, 'Campus').flatMap(campus => all(one(campus, 'Location'), 'CADModelAzimuth'))[0], value = numeral(said?.text)
  if (said && !Number.isFinite(value)) notes.add('doubt', 'VALUE_UNREADABLE', { name: 'CADModelAzimuth' })
  const azimuth = Number.isFinite(value) ? turnOf(value) : 0
  notes.add('doubt', azimuth ? 'NORTH_TURNED' : 'NORTH_ZERO')
  return { azimuth, given: Number.isFinite(value) }
}
function facesOf({ attributes: { SurfaceReferenceLocation: said } }: XmlNode, notes: Notes): GbxmlBuilding['lines'] {
  if (said === 'Centerline') return 'centre'
  if (said === 'InteriorSurface') return 'inside'
  notes.add('doubt', 'WALL_FACE_UNKNOWN')
  return 'unknown'
}

function buildingOf(source: string | Uint8Array | ArrayBuffer): GbxmlBuilding {
  const root = documentOf(textOfFile(source)), units = unitsOf(root), notes = new Notes(), model = modelOf(root, units, notes)
  if (!model.spaces.size || !model.surfaces.some(({ role }) => role === 'wall')) throw new Refusal('NO_WALLS', { spaces: model.spaces.size, surfaces: model.surfaces.length })
  const { azimuth, given } = azimuthOf(root, notes), lines = facesOf(root, notes), thermal = thermalOf(root, units, notes), levels = levelsOf(model, notes)
  const thicks = new Map(thermal.constructions.flatMap(({ id, thick }) => thick === undefined ? [] : [[id, thick] as const]))
  const floors = floorsOf(model, levels, notes), next = (i: number) => levels[i + 1]?.elevation ?? Infinity
  const rooms = levels.map((level, i) => roomsOf(level, floors[i]!, next(i), notes)), standing = wallsOf(model, levels, rooms, thicks, azimuth, notes)
  return {
    levels: levels.map(({ id, name, elevation }, i) => {
      const { walls, openings } = standing[i]!, top = most(walls.map(({ bottom, height }) => bottom + height))
      return { id, name, elevation, height: Number.isFinite(next(i)) ? next(i) - elevation : Math.max(0, top), walls, rooms: rooms[i]!, openings, floors: floors[i]! }
    }),
    roofs: roofsOf(model, azimuth, notes),
    shades: model.surfaces.filter(({ role }) => role === 'shade').map(({ name, areaM2, points }) => ({ name, areaM2, points })),
    north: turnOf(-azimuth), northGiven: given, lines, thermal, notes: notes.list
  }
}

/** The building in a gbXML file, from its text or its bytes, or why it was refused. It does not throw for what a file holds. */
export function readGbxml(source: string | Uint8Array | ArrayBuffer): GbxmlReading {
  try {
    return { building: buildingOf(source) }
  } catch (error) {
    if (error instanceof Refusal) return { refused: error.code, facts: error.facts }
    throw error
  }
}
