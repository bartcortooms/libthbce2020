// What `readGbxml` gives. Lengths are in metres, areas in m², volumes in m³ and angles in degrees. Nothing here is a word to
// show: a page says what a code means in its own language.

/** A point of the plan: x to the right, y up the sheet, as in the file. */
export type XY = [number, number]
export type XYZ = [number, number, number]

/** What is on the other side. `unknown` is what the file leaves open or contradicts. */
export type Beyond = 'outdoors' | 'ground' | 'space' | 'unknown'

/** A building, with the names that a drawn plan of the Atelier uses: levels, walls, rooms and openings. */
export interface GbxmlBuilding {
  /** From the lowest to the highest. A level without a room is not among them. */
  levels: GbxmlLevel[]
  roofs: GbxmlRoof[]
  /** Surfaces that only cast a shadow. */
  shades: GbxmlShade[]
  /** Where the north is, clockwise from the top of the sheet. */
  north: number
  /** Whether the file says so. Programs also write a 0 that nobody chose. */
  northGiven: boolean
  /** Which face of a wall the lines follow, when the file says so. */
  lines: 'centre' | 'inside' | 'unknown'
  /** Found in the file, and used for nothing. */
  thermal: GbxmlThermal
  notes: GbxmlNote[]
}
export interface GbxmlLevel {
  id: string | undefined
  name: string
  elevation: number
  /** To the next level. For the highest: to the top of its walls. */
  height: number
  walls: GbxmlWall[]
  rooms: GbxmlRoom[]
  openings: GbxmlOpening[]
  floors: GbxmlFloor[]
}
export interface GbxmlWall {
  /** From left to right seen from outside. For a wall between two rooms the direction says nothing. */
  line: XY[]
  /** Of all layers of its construction. Absent when one of them has none. */
  thick?: number
  /** From its lowest to its highest point on this level. */
  height: number
  /** Above the level, or below it when negative. */
  bottom: number
  /** Its top slopes. */
  slanted: boolean
  beyond: Beyond
  /** Where its outside looks, clockwise from the north. Absent between two rooms. */
  bearing?: number
  /** With its openings. */
  areaM2: number
  /** The rooms that it bounds, by id. */
  rooms: string[]
  /** How many surfaces of the file it was joined from, and how far these lay beside its line at most. */
  pieces: number
  stepM: number
  /** From its line to the nearest edge of a room along it, where the rooms were drawn apart from the walls. */
  toRoomM?: number
  /** The file calls it an outer wall, and there are rooms on both sides. */
  inside?: true
  construction?: string
}
export interface GbxmlRoom {
  id: string
  name: string
  /** Its outline, anticlockwise. Empty when the file has none that can be used. */
  points: XY[]
  /** The outlines of its other parts, when it has some: floors with a wall or a step between them. */
  more?: XY[][]
  /** Who drew the outline: the room itself, or the floors under it, because its own was absent or lay elsewhere. */
  outline: 'room' | 'floors' | 'none'
  /** As the file says. */
  areaM2?: number
  volumeM3?: number
  /** Its lowest and highest point, above or below the level. */
  bottom?: number
  top?: number
  /** The mark of the file, such as `HeatedAndCooled`. Often the same for every room, so a garage has it too. */
  condition?: string
}
export type OpeningKind = 'window' | 'door' | 'hole'
export interface GbxmlOpening {
  /** Its middle, on the line of the wall. */
  at: XY
  /** Along the wall, anticlockwise from the x axis. */
  angle: number
  w: number
  h: number
  /** Above the level. */
  sill: number
  areaM2: number
  kind: OpeningKind
  /** The `openingType` of the file. */
  type: string
  /** Its place in `walls` of the same level. */
  wall: number
  /** Its name, and the name of its model in the program that drew it. */
  words: string
  windowType?: string
}
export interface GbxmlFloor {
  below: Beyond
  elevation: number
  areaM2: number
  /** The room on it and the one under it, by id. */
  room?: string
  roomBelow?: string
  outlines: XY[][]
  construction?: string
}
export interface GbxmlRoof {
  /** From flat: 0 is a flat roof. */
  tilt: number
  /** Where it looks, clockwise from the north. Absent for a flat roof. */
  bearing?: number
  areaM2: number
  /** Its lowest and highest point, from the zero of the file. */
  low: number
  high: number
  beyond: Beyond
  rooms: string[]
  outlines: XYZ[][]
  openings: { kind: OpeningKind; type: string; w: number; h: number; areaM2: number; words: string }[]
  construction?: string
}
export interface GbxmlShade { name: string; areaM2: number; points: XYZ[] }

/** A value as it stands in the file, with the unit that the file gives it. */
export interface AsFound { value: number; unit?: string; angle?: number }
export interface GbxmlThermal {
  constructions: { id: string; name: string; u?: AsFound; thick?: number }[]
  windows: { id: string; name: string; u?: AsFound; shgc: AsFound[] }[]
  /** Elements that describe equipment, with how many there are. */
  equipment: { element: string; count: number; names: string[] }[]
}

export type NoteCode =
  // Joined
  | 'WALLS_JOINED' | 'WALLS_STEPPED' | 'WALLS_CUT_AT_LEVELS' | 'ROOFS_JOINED' | 'ROOMS_FROM_FLOORS'
  // Left out
  | 'LEVELS_WITHOUT_ROOMS' | 'SURFACES_BROKEN' | 'SURFACES_UNUSED' | 'AIR_SURFACES' | 'OPENINGS_BROKEN' | 'OPENINGS_OFF_WALL'
  | 'OPENINGS_IN_FLOORS'
  // Doubtful
  | 'LEVELS_MADE' | 'LEVELS_CLOSE' | 'SEVERAL_BUILDINGS' | 'NORTH_ZERO' | 'NORTH_TURNED' | 'WALL_FACE_UNKNOWN' | 'NO_THICKNESS' | 'THICKNESS_AGAINST_ROOMS'
  | 'SAME_ROOM_ON_BOTH_SIDES' | 'OUTER_WALL_INSIDE' | 'OUTER_WALL_TURNED' | 'TYPE_AGAINST_ROOMS' | 'WALL_IS_ROOF'
  | 'ROOM_AREA_DIFFERS' | 'ROOM_WITHOUT_OUTLINE' | 'ROOM_THROUGH_LEVELS' | 'CONDITION_NOT_CHECKED' | 'FLOOR_OVER_AIR'
  | 'VALUE_UNREADABLE'
export interface GbxmlNote {
  kind: 'joined' | 'left-out' | 'doubt'
  code: NoteCode
  count: number
  /** Id or, without one, name of the level that it is about. */
  level?: string
  areaM2?: number
  /** The largest distance that it is about. */
  metres?: number
  /** Names or words of the file. */
  names?: string[]
}

export type RefusalCode =
  | 'TOO_LARGE' | 'ENCODING' | 'DOCTYPE' | 'MALFORMED' | 'TOO_DEEP' | 'TOO_MANY' | 'NOT_GBXML' | 'UNIT' | 'COORDINATE' | 'NO_WALLS'
export interface GbxmlRefusal {
  refused: RefusalCode
  /** What was found, such as the unit that is not known, and the limit that was passed. */
  facts: Record<string, string | number>
}
export type GbxmlReading = { building: GbxmlBuilding; refused?: undefined } | GbxmlRefusal

// ---- Writing
export type GbxmlExportCode =
  // In another form
  | 'INNER_FACES' | 'FLOOR_THICKNESS' | 'GROUND_FLOOR' | 'CRAWL_SPACE' | 'PARTY_WALL' | 'GARAGE_BOX' | 'LOWER_ATTIC_FLAT' | 'ATTIC_FROM_PITCH' | 'SOLAR_FACTOR' | 'SUNSPACE_FRAME'
  // Left out
  | 'THERMAL_BRIDGES' | 'EQUIPMENT' | 'AIR' | 'INERTIA' | 'ROOMS' | 'REGULATION' | 'SHUTTERS' | 'SHADES' | 'COLOURS'
export interface GbxmlExportNote {
  kind: 'other-form' | 'left-out'
  code: GbxmlExportCode
  /** The length that it is about. */
  metres?: number
}
export interface GbxmlExportOptions {
  /** What the spaces are called in the file. In English without it. */
  names?: Partial<Record<'ground' | 'upper' | 'attic' | 'garage' | 'sunspace', string>>
}
export interface GbxmlExport { xml: string; notes: GbxmlExportNote[] }
