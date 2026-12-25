// AMB-147 and AMB-149. Which construction each place of a wall has, and the inner walls that interrupt its insulation. Places run along
// the exterior side from its first corner, as for an opening. Areas lie between interior faces (Annexe IV §1.3.5).
import type { HouseShape, ShapeEnvelope, ShapeSide, ShapedHouse } from './any-shape.js'
import { invalid, requireKeys } from './input.js'
import { shared, type Span } from './shape-neighbour.js'
import { opposedLength } from './shape-step.js'

/** AMB-147. A part of a side with a wall of another type, from one place to another and over the whole height of a level. */
export interface ShapeWallPart {
  sideId: string
  /** A name of `envelope.wallTypes`. */
  wallTypeId: string
  /** Along the exterior side from its first corner, as for an opening. It stays within that side. */
  startM: number
  widthM: number
  /** 0 for the ground floor, 1 for the floor above. Without it, every level that has this side. */
  level?: 0 | 1
}

/** AMB-149. Load-bearing inner walls that meet an outer wall and interrupt its insulation. */
export interface ShapeInnerWall {
  sideId: string
  /** 0 for the ground floor, 1 for the floor above. */
  level: 0 | 1
  /** The height over which they meet the outer wall. Two inner walls of 2.50 m make 5 m. */
  lengthM: number
}

/** The wall of one type on one side of a level. Two parts of the same type on that side count together. */
export interface TypedWall {
  /** Absent for `envelope.wall`. */
  wallTypeId?: string
  sideId: string
  level: number
  /** Without and with its openings taken out. What a garage, an attic, soil or a sunspace hides is in both. */
  grossM2: number
  netM2: number
  /** Where it lies along the exterior side. The part behind a joined building is in it, and not in the areas. */
  spans: { startM: number, endM: number }[]
}

interface Stretch extends Span { typeId: string | undefined, path?: string }
/** One type on one side of a level. */
export interface WallPiece {
  typeId: string | undefined
  /** What its walls add to the id of their side. Empty for the only type of a side. */
  mark: string
  grossM2: number
  exterior: Span[]
  /** The same between the interior faces. */
  interior: Span[]
}
interface Rectangle { startM: number, widthM: number, heightM: number }
/** One side of a level: its exterior length, the ends of its interior face, and its area between two places on that face. */
interface Measured { lengthM: number, opposed: { startM: number, endM: number }, grossM2: number, areaOf: (span: Span) => number, party?: Span | undefined }

const hair = 1e-6
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const named = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0

const planAt = (shape: HouseShape, level: number) => {
  const { outline, sides } = shape.levels[level]!
  return outline && sides ? { outline, sides } : shape
}
const has = (shape: HouseShape, level: number, sideId: string) => planAt(shape, level).sides.some(({ id }) => id === sideId)
const levelsOf = (shape: HouseShape, { sideId, level }: Pick<ShapeWallPart, 'sideId' | 'level'>) =>
  shape.levels.flatMap((_, i) => (level === undefined || level === i) && has(shape, i, sideId) ? [i] : [])
function sideLength(shape: HouseShape, level: number, sideId: string): number {
  const { outline, sides } = planAt(shape, level), i = sides.findIndex(({ id }) => id === sideId), from = outline[i]!, to = outline[(i + 1) % outline.length]!
  return Math.hypot(to.xM - from.xM, to.yM - from.yM)
}
const spanOf = ({ startM, widthM }: Pick<Rectangle, 'startM' | 'widthM'>): Span => ({ start: startM, end: startM + widthM })
const checkLevel = (shape: HouseShape, level: unknown, path: string) => {
  if (level !== 0 && level !== 1 || level >= shape.levels.length) invalid(path + '.level', 'Name a level of the house: 0 for the ground floor, 1 for the floor above.')
}

function checkPart(part: ShapeWallPart, shape: HouseShape, path: string) {
  requireKeys(part, ['sideId', 'wallTypeId', 'startM', 'widthM', 'level'], path)
  if (!named(part.wallTypeId)) invalid(path + '.wallTypeId', 'Name a wall type.')
  if (part.level !== undefined) checkLevel(shape, part.level, path)
  const levels = levelsOf(shape, part)
  if (!levels.length) invalid(path + '.sideId', 'Name a side of the level.')
  if (!Number.isFinite(part.startM) || part.startM < 0) invalid(path + '.startM', 'Declare where this wall begins on its side, 0 or more.')
  if (!positive(part.widthM)) invalid(path + '.widthM', 'Declare a positive width in metres.')
  for (const level of levels) {
    const lengthM = sideLength(shape, level, part.sideId)
    if (part.startM + part.widthM > lengthM + hair) {
      invalid(path + '.widthM', 'This wall reaches past the end of side ' + part.sideId + ' on level ' + level + ', which is ' + lengthM.toFixed(2) + ' m long.')
    }
  }
}

/** What of the shape needs only the walls themselves. */
export function checkWalls(shape: HouseShape) {
  const { wallParts, innerWalls } = shape
  for (const { path, name } of namesOf({ ...shape, wallParts: [] })) if (name !== undefined && !named(name)) invalid(path, 'Name a wall type, or leave this out.')
  if (wallParts !== undefined && !Array.isArray(wallParts)) invalid('shape.wallParts', 'List the parts of sides with another wall, or leave this out.')
  if (innerWalls !== undefined && !Array.isArray(innerWalls)) invalid('shape.innerWalls', 'List the inner walls that meet an outer wall, or leave this out.')
  for (const [i, part] of (wallParts ?? []).entries()) {
    const path = 'shape.wallParts[' + i + ']'
    checkPart(part, shape, path)
    const over = wallParts!.slice(0, i).findIndex(other => other.sideId === part.sideId && shared(spanOf(other), spanOf(part)) > hair &&
      levelsOf(shape, other).some(level => levelsOf(shape, part).includes(level)))
    if (over >= 0) invalid(path, 'This wall lies over that of shape.wallParts[' + over + ']. One place has one wall.')
  }
  for (const [i, inner] of (innerWalls ?? []).entries()) {
    const path = 'shape.innerWalls[' + i + ']'
    requireKeys(inner, ['sideId', 'level', 'lengthM'], path)
    checkLevel(shape, inner.level, path)
    if (!has(shape, inner.level, inner.sideId)) invalid(path + '.sideId', 'Name a side of the level.')
    if (!positive(inner.lengthM)) invalid(path + '.lengthM', 'Declare the height over which inner walls meet this side, in metres.')
    if (innerWalls!.findIndex(({ sideId, level }) => sideId === inner.sideId && level === inner.level) !== i) invalid(path, 'Give one length for each side and level.')
  }
}

/** The types along a side, from its first corner to its last. */
function stretchesOf(shape: HouseShape, level: number, side: ShapeSide, lengthM: number): Stretch[] {
  const parts = (shape.wallParts ?? []).map((part, i) => ({ part, path: 'shape.wallParts[' + i + ']' }))
    .filter(({ part }) => part.sideId === side.id && levelsOf(shape, part).includes(level)).sort((a, b) => a.part.startM - b.part.startM)
  const stretches: Stretch[] = [], own = side.wallTypeId
  let at = 0
  for (const { part, path } of parts) {
    const { start, end } = spanOf(part)
    if (start - at > hair) stretches.push({ start: at, end: start, typeId: own })
    // A part that ends at the corner of the house ends there to the last digit.
    stretches.push({ start: Math.abs(start - at) > hair ? start : at, end: lengthM - end > hair ? end : lengthM, typeId: part.wallTypeId, path })
    at = stretches.at(-1)!.end
  }
  if (lengthM - at > hair) stretches.push({ start: at, end: lengthM, typeId: own })
  return stretches
}

/** The interior face behind an exterior stretch. At the corners of the house it ends where that face does. */
function behind(span: Span, lengthM: number, opposed: Measured['opposed']): Span {
  const start = span.start > 0 ? Math.max(span.start, opposed.startM) : opposed.startM
  return { start, end: start + opposedLength(span, lengthM, opposed) }
}

/** The types of one side of a level, each with its place and with the area that a joined house does not cover. */
export function wallPieces(shape: HouseShape, level: number, side: ShapeSide, { lengthM, opposed, grossM2, areaOf, party }: Measured): WallPiece[] {
  const pieces: Omit<WallPiece, 'mark'>[] = []
  for (const { typeId, path, start, end } of stretchesOf(shape, level, side, lengthM)) {
    const inside = behind({ start, end }, lengthM, opposed)
    if (inside.end - inside.start < hair) {
      if (path) invalid(path, 'This wall lies wholly in the corner of the house, where no room is behind it.')
      continue
    }
    const free = areaOf(inside) - (party && shared(inside, party) > 0 ? areaOf({ start: Math.max(inside.start, party.start), end: Math.min(inside.end, party.end) }) : 0)
    if (free < hair) continue
    const same = pieces.find(piece => piece.typeId === typeId)
    if (same) {
      same.grossM2 += free
      same.exterior.push({ start, end })
      same.interior.push(inside)
    } else pieces.push({ typeId, grossM2: free, exterior: [{ start, end }], interior: [inside] })
  }
  if (pieces.length === 1) return [{ ...pieces[0]!, mark: '', grossM2 }]
  return pieces.map(piece => ({ ...piece, mark: piece.typeId === undefined ? '' : '-type-' + piece.typeId }))
}

/** The length of a piece behind a stretch of the exterior side. */
export const lengthBehind = ({ interior }: WallPiece, span: Span, lengthM: number, opposed: Measured['opposed']) =>
  sum(interior.map(part => shared(part, behind(span, lengthM, opposed))))
/** The part of these openings that lies in a piece. One over two types is divided where the types meet. */
export const openingsIn = ({ exterior }: WallPiece, openings: readonly Rectangle[]) =>
  sum(openings.map(opening => sum(exterior.map(part => shared(part, spanOf(opening)))) * opening.heightM))

/** Only with a type somewhere, so that a house of one wall keeps the measures it had. */
export const usesTypes = (shape: HouseShape) => (shape.wallParts?.length ?? 0) > 0 ||
  shape.levels.some((_, level) => planAt(shape, level).sides.some(({ wallTypeId }) => wallTypeId !== undefined))

export const wallOf = ({ wall, wallTypes }: ShapeEnvelope, typeId: string | undefined) => typeId === undefined ? wall : wallTypes![typeId]!
export const wallPath = (typeId: string | undefined) => typeId === undefined ? 'envelope.wall' : 'envelope.wallTypes.' + typeId
/** The U of walls together, by area. Walls with one U keep it to the last digit. */
export function meanWallU(envelope: ShapeEnvelope, walls: readonly { typeId: string | undefined, areaM2: number }[]): number {
  const values = walls.map(({ typeId }) => wallOf(envelope, typeId).uValue)
  if (new Set(values).size <= 1) return values[0] ?? envelope.wall.uValue
  return sum(walls.map(({ areaM2 }, i) => values[i]! * areaM2)) / sum(walls.map(({ areaM2 }) => areaM2))
}
export const wallSources = (envelope: ShapeEnvelope, walls: readonly { typeId: string | undefined }[]) =>
  [...new Set(walls.map(({ typeId }) => wallOf(envelope, typeId).source))].join('; ')

/** Every place of the shape that names a wall type. */
function namesOf({ sides, levels, wallParts = [], lowerRoof }: HouseShape): { path: string, name: string | undefined }[] {
  const hidden = lowerRoof?.kind === 'UNHEATED_ATTIC' ? lowerRoof.wallsBehind : []
  return [
    ...sides.map(({ wallTypeId: name }, i) => ({ path: 'shape.sides[' + i + '].wallTypeId', name })),
    ...levels.flatMap((level, k) => (level.sides ?? []).map(({ wallTypeId: name }, i) => ({ path: 'shape.levels[' + k + '].sides[' + i + '].wallTypeId', name }))),
    ...wallParts.map(({ wallTypeId: name }, i) => ({ path: 'shape.wallParts[' + i + '].wallTypeId', name })),
    ...hidden.map(({ wallTypeId: name }, i) => ({ path: 'shape.lowerRoof.wallsBehind[' + i + '].wallTypeId', name }))
  ]
}

/** What the constructions say of the wall types. */
export function checkWallTypes({ shape, envelope }: ShapedHouse) {
  const { wallTypes } = envelope
  if (wallTypes !== undefined && (wallTypes === null || typeof wallTypes !== 'object' || Array.isArray(wallTypes))) invalid('envelope.wallTypes', 'Declare the wall types by name.')
  for (const [id, type] of Object.entries(wallTypes ?? {})) {
    const path = wallPath(id)
    if (type === null || typeof type !== 'object') invalid(path, 'Declare the U, the colour and the source of this wall.')
    requireKeys(type, ['uValue', 'colorClass', 'source'], path)
    if (!positive(type.uValue)) invalid(path + '.uValue', 'Declare a positive U in W/(m²·K).')
    if (!['CLAIR', 'MOYEN', 'SOMBRE', 'NOIR'].includes(type.colorClass)) invalid(path + '.colorClass', 'Choose CLAIR, MOYEN, SOMBRE or NOIR.')
    if (!named(type.source)) invalid(path + '.source', 'Say where these values come from.')
  }
  for (const { path, name } of namesOf(shape)) {
    if (name !== undefined && !Object.hasOwn(wallTypes ?? {}, name)) invalid(path, 'There is no wall type ' + name + ' in envelope.wallTypes.')
  }
}
