// A building read from a gbXML file, for the same way to a plan that a drawing of Sweet Home 3D takes. The reader of the library
// gives the shape in metres and codes for what it joined, left out or doubts. Here stand what the plan takes of it, and the words.
import { fixed, L } from './i18n.ts'
import { metres, refuse, wallM } from './plan-house.ts'
import { askOnly, isGarage, many, quoted, squareMetres } from './plan-import-spaces.ts'
import type {
  GbxmlBuilding,
  GbxmlLevel,
  GbxmlReading,
  GbxmlWall,
  NoteCode,
  RefusalCode
} from '../../dist/gbxml/index.js'
import type { XY } from './plan-house.ts'
import type { Home3D, HomeLevel, HomeOpening, HomeRoom, HomeWall } from './plan-import-home.ts'
import type { Lists } from './plan-import-spaces.ts'

/** What the file says of a level and the plan does not take over. Areas in m². */
export interface LevelFacts {
  /** Parts of the floor that lie higher, or lower when negative, than most of it. */
  steps: { areaM2: number; metres: number }[]
  /** Outer walls against the ground, and those of which the file does not say what is behind them. */
  soilM2: number
  unknownM2: number
  /** Floor over the open air or a crawl space. */
  airM2: number
  /** Openings with nothing in them in an outer wall. */
  holes: number
  /** Panes that touch, and the windows that they were joined to. */
  panes: number
  glazed: number
  /** Openings that are no rectangles. */
  odd: number
}
/** The same of the whole file. Codes and figures, no sentences: the page keeps this with the house. */
export interface ShapeFacts {
  notes: { code: NoteCode; count: number; metres?: number }[]
  /** The tilts of the sloping roofs, from flat. */
  pitches: number[]
  roofWindows: { count: number; areaM2: number }
  /** Whether it says which face of a wall its lines follow. */
  faces: boolean
}

const sum = (values: readonly number[]) => values.reduce((all, value) => all + value, 0)

// ---- The walls
/** Rooms nearer than this to the line of a wall are drawn on it, and say nothing of its thickness. */
const onLineM = 0.02
/** How thick an inner wall is taken where the file does not say. It only separates rooms. */
const innerM = 0.1
/**
 * The thickness that the drawing itself shows: rooms end at the face of a wall whose line is its middle. Where the file does not say
 * what its lines follow we take the middle. In a house of Revit with walls of 12 and of 8 inches, rooms end half of that from the line.
 * The construction comes second, because programs fill in a standard one.
 */
function thickOf({ toRoomM = 0, thick }: GbxmlWall, lines: GbxmlBuilding['lines']) {
  return lines !== 'inside' && toRoomM > onLineM ? 2 * toRoomM : thick
}
/** Whether a wall between two rooms goes on as an outer wall, or as one the other way round: that of a house behind its garage. */
function goesOn({ line: [a, b] }: GbxmlWall, walls: readonly GbxmlWall[]) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    t: XY = [(b[0] - a[0]) / long, (b[1] - a[1]) / long],
    off = ([x, y]: XY) => Math.abs((x - a[0]) * t[1] - (y - a[1]) * t[0]),
    on = walls.find(({ line, beyond, inside }) => beyond !== 'space' && !inside && line.every(p => off(p) < onLineM))
  if (!on) return 0
  return (on.line[1][0] - on.line[0][0]) * t[0] + (on.line[1][1] - on.line[0][1]) * t[1] > 0 ? 1 : -1
}
/** Whether a wall of a garage stands opposite one between the garage and the house. */
function facesHouse({ line: [a, b], rooms }: GbxmlWall, walls: readonly GbxmlWall[]) {
  const way = Math.atan2(b[1] - a[1], b[0] - a[0])
  return walls.some(
    ({ line: [c, d], beyond, rooms: its }) =>
      beyond === 'space' &&
      its.some(id => rooms.includes(id)) &&
      Math.abs(Math.sin(way - Math.atan2(d[1] - c[1], d[0] - c[0]))) < 0.02
  )
}
function wallsOf(level: GbxmlLevel, lines: GbxmlBuilding['lines']): HomeWall[] {
  const garages = new Set(level.rooms.filter(({ name }) => isGarage(name)).map(({ id }) => id)),
    ofGarage = ({ rooms }: GbxmlWall) => rooms.length > 0 && rooms.every(id => garages.has(id)),
    house = level.walls.filter(wall => !ofGarage(wall))
  return level.walls
    .filter(({ inside }) => !inside)
    .map(wall => {
      const inner = wall.beyond === 'space',
        known = thickOf(wall, lines),
        thick = known ?? (inner ? innerM : wallM),
        // A garage whose walls have no thickness in the file is as wide as its lines are apart, and as deep from the wall of the house.
        bare = known === undefined && !inner && ofGarage(wall),
        [a, b] = [wall.line[0], wall.line[1]],
        long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        // The outside is on the right of the way from one end to the other.
        side = () =>
          inner ? goesOn(wall, house) : !bare || goesOn(wall, house) || facesHouse(wall, level.walls) ? 1 : -1,
        way = lines === 'inside' ? side() : 0,
        out = (way * thick) / 2 / long,
        moved = ([x, y]: XY): XY => [x + out * (b[1] - a[1]), y - out * (b[0] - a[0])]
      return {
        ...{ line: [moved(a), moved(b)], thick, height: wall.height, slanted: wall.slanted },
        ...(known === undefined && !inner && !bare ? { guessed: true as const } : {})
      }
    })
}

// ---- The rooms
/** How far a room has to reach above the next floor to be there too. */
const throughM = 1
/**
 * The rooms of a level, and those from below that go on through it: a stairwell, or a living room under the roof. The file has such a
 * room on its lowest level only. Without it, a closed part upstairs with windows onto it would be taken for a walled garden.
 */
function roomsOf({ levels }: GbxmlBuilding, i: number): HomeRoom[] {
  const level = levels[i],
    parts = ({ name, points, more = [] }: GbxmlLevel['rooms'][number], open: boolean) =>
      [points, ...more]
        .filter(outline => outline.length > 2)
        .map((outline): HomeRoom => ({ name, points: outline, ...(open ? { open } : {}) })),
    below = levels
      .slice(0, i)
      .flatMap(lower => lower.rooms.map(room => ({ room, top: lower.elevation + (room.top ?? 0) })))
      .filter(({ top }) => top > level.elevation + throughM)
      .map(({ room }) => room)
  return [
    ...level.rooms.flatMap(room => parts(room, false)),
    // What it has of a floor here, such as a gallery, and the void beside that.
    ...below.flatMap(room =>
      level.floors
        .filter(floor => floor.room === room.id)
        .flatMap(({ outlines }) => outlines.map(points => ({ name: room.name, points })))
    ),
    ...below.flatMap(room => parts(room, true))
  ]
}
/** The height between floor and ceiling, from the volume of the rooms. Under a slope that is no height of a room. */
function ceilingOf(level: GbxmlLevel, sloped: boolean) {
  const rooms = level.rooms.filter(
    ({ areaM2 = 0, volumeM3 = 0, top = 0 }) => areaM2 > 2 && volumeM3 > 0 && top <= level.height + throughM
  )
  if (sloped || !rooms.length) return {}
  return { ceiling: sum(rooms.map(({ volumeM3 }) => volumeM3!)) / sum(rooms.map(({ areaM2 }) => areaM2!)) }
}

// ---- The openings
/** An opening by its place along its wall. */
interface Pane {
  from: number
  to: number
  low: number
  high: number
  count: number
  /** Glass goes on beside it, so it cannot move aside. */
  held: boolean
  of: GbxmlLevel['openings'][number]
}
/** Panes this near to each other are one glazed wall: between them is only a frame. */
const frameM = 0.06
/** The widest window of the plan. */
const widestM = 8
const near = (a: number, b: number) => Math.abs(a - b) <= frameM
/** One pane for two that fill a rectangle together. */
function united(a: Pane, b: Pane): Pane | undefined {
  const beside = near(a.low, b.low) && near(a.high, b.high) && (near(a.to, b.from) || near(b.to, a.from)),
    above = near(a.from, b.from) && near(a.to, b.to) && (near(a.high, b.low) || near(b.high, a.low))
  if (!beside && !above) return
  return {
    ...{ from: Math.min(a.from, b.from), to: Math.max(a.to, b.to), low: Math.min(a.low, b.low), high: Math.max(a.high, b.high) }, // prettier-ignore
    ...{ count: a.count + b.count, held: beside || a.held || b.held, of: a.of }
  }
}
/** The same for two rows above each other of nearly the same width: as wide as both, and as high as their area gives. */
function stacked(a: Pane, b: Pane): Pane | undefined {
  const [from, to] = [Math.min(a.from, b.from), Math.max(a.to, b.to)],
    shared = Math.min(a.to, b.to) - Math.max(a.from, b.from),
    area = (pane: Pane) => (pane.to - pane.from) * (pane.high - pane.low),
    low = Math.min(a.low, b.low)
  if (shared < 0.8 * (to - from) || !(near(a.high, b.low) || near(b.high, a.low))) return
  return { from, to, low, high: low + (area(a) + area(b)) / (to - from), count: a.count + b.count, held: a.held || b.held, of: a.of } // prettier-ignore
}
/** Joins as long as something fits. */
function joinPanes(panes: readonly Pane[], join: typeof united) {
  const done: Pane[] = []
  for (let pane of panes) {
    for (let k = 0; k < done.length; k++) {
      const both = join(done[k], pane)
      if (!both) continue
      done.splice(k, 1)
      pane = both
      k = -1
    }
    done.push(pane)
  }
  for (const a of done) a.held ||= done.some(b => a !== b && (near(a.to, b.from) || near(b.to, a.from)) && a.low < b.high && b.low < a.high) // prettier-ignore
  return done
}
/** Programs write a glazed wall pane by pane. The plan has windows, with a frame of their own. */
function openingsOf({ walls, openings }: GbxmlLevel, steps: LevelFacts['steps']) {
  const made: HomeOpening[] = [],
    seen = { panes: 0, glazed: 0, odd: 0 }
  walls.forEach(({ line: [a, b] }, i) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      t = [(b[0] - a[0]) / long, (b[1] - a[1]) / long],
      all = openings
        .filter(({ wall, kind }) => wall === i && kind !== 'hole')
        .map((of): Pane => {
          const { at, w, h, sill, areaM2 } = of,
            middle = (at[0] - a[0]) * t[0] + (at[1] - a[1]) * t[1],
            odd = areaM2 < 0.97 * w * h
          if (odd) seen.odd++
          // As high as a rectangle of that width and area.
          return { from: middle - w / 2, to: middle + w / 2, low: sill, high: sill + (odd ? areaM2 / w : h), count: 1, held: false, of } // prettier-ignore
        })
        .sort((one, other) => one.from - other.from || one.low - other.low),
      glass = joinPanes(
        joinPanes(
          all.filter(({ of }) => of.kind === 'window'),
          united
        ),
        stacked
      )
    for (const { from, to, low, high, count, held, of } of [
      ...glass,
      ...all.filter(pane => pane.of.kind !== 'window')
    ]) {
      if (count > 1) {
        seen.panes += count
        seen.glazed++
      }
      // On a lower part of the floor a window goes up with that floor.
      const lower = low < -frameM ? steps.find(({ metres: step }) => near(step, low) || (step < low && step > low - 1)) : undefined, // prettier-ignore
        up = lower ? -lower.metres : 0,
        sill = Math.max(0, low + up),
        parts = held ? Math.ceil((to - from) / widestM - 1e-6) : 1,
        w = (to - from) / parts
      for (let k = 0; k < parts; k++) {
        const middle = from + (k + 0.5) * w
        made.push({
          ...{ at: [a[0] + middle * t[0], a[1] + middle * t[1]], angle: of.angle, w, h: high + up - sill, sill },
          ...{ words: wordsOf(of), ...(held ? { held } : {}) }
        })
      }
    }
  })
  return { made, seen }
}

// ---- The level
/** Whether the names of an opening say what it is: the page goes by words, and here the file has a type for it. */
const wordsOf = ({ kind, type, words }: GbxmlLevel['openings'][number]) =>
  (kind === 'window' ? 'window ' : type === 'SlidingDoor' ? 'sliding door ' : 'door ') + words
/** Floors that differ less than this are level, and smaller parts than one square metre are none. */
const [stepM, partM2] = [0.1, 1]
function stepsOf({ floors }: GbxmlLevel): LevelFacts['steps'] {
  const heights = new Map<number, number>()
  for (const { elevation, areaM2, room } of floors) {
    const near = [...heights.keys()].find(height => Math.abs(height - elevation) < stepM / 2) ?? elevation
    if (room) heights.set(near, (heights.get(near) ?? 0) + areaM2)
  }
  const [[main] = [0], ...others] = [...heights].sort((a, b) => b[1] - a[1])
  return others
    .map(([height, areaM2]) => ({ areaM2, metres: height - main }))
    .filter(({ areaM2, metres: step }) => areaM2 >= partM2 && Math.abs(step) >= stepM)
}
function levelOf(building: GbxmlBuilding, i: number, zero: number): HomeLevel {
  const level = building.levels[i],
    { id, name, elevation, height, walls, openings, floors, rooms } = level,
    ids = new Set(rooms.map(room => room.id)),
    steps = stepsOf(level),
    { made, seen } = openingsOf(level, steps),
    sloped = building.roofs.some(
      ({ tilt, areaM2, rooms: under }) => tilt > 10 && areaM2 > 2 && under.some(room => ids.has(room))
    ),
    outer = (beyond: string) => sum(walls.filter(wall => wall.beyond === beyond && !wall.inside).map(({ areaM2 }) => areaM2)), // prettier-ignore
    isHole = ({ kind }: (typeof openings)[number]) => kind === 'hole'
  return {
    ...{ id, name, elevation: elevation - zero, height, sloped, ...ceilingOf(level, sloped) },
    walls: wallsOf(level, building.lines),
    rooms: roomsOf(building, i),
    openings: made,
    said: {
      ...{ steps, ...seen },
      soilM2: outer('ground'),
      unknownM2: outer('unknown'),
      airM2: sum(floors.filter(({ below }) => below === 'outdoors').map(({ areaM2 }) => areaM2)),
      holes: openings.filter(opening => isHole(opening) && walls[opening.wall].beyond !== 'space').length
    }
  }
}
/**
 * The height of the ground floor: that of the lowest level whose outer walls are mostly not in the soil. The zero of the file can be
 * that of the site. With every level in the soil, the ceiling of the highest one is the ground.
 */
function groundOf({ levels }: GbxmlBuilding) {
  const buried = ({ walls }: GbxmlLevel) => {
    const area = (soil: boolean) =>
      sum(walls.filter(({ beyond, inside }) => !inside && beyond !== 'space' && (beyond === 'ground') === soil).map(({ areaM2 }) => areaM2)) // prettier-ignore
    return area(true) > area(false)
  }
  const first = levels.find(level => !buried(level)),
    top = levels.at(-1)!
  return first ? first.elevation : top.elevation + top.height
}

/** The building as the plan import takes a drawing. Its U-values and its equipment stay behind. */
export function homeOfShape(building: GbxmlBuilding): Home3D {
  const { levels, roofs, north, notes, lines } = building,
    zero = groundOf(building),
    count = (...codes: NoteCode[]) => sum(notes.filter(({ code }) => codes.includes(code)).map(note => note.count)),
    glass = roofs.flatMap(({ openings }) => openings),
    joined = new Map<NoteCode, ShapeFacts['notes'][number]>()
  for (const { code, count: more, metres: far } of notes) {
    const note = joined.get(code) ?? { code, count: 0 }
    joined.set(code, note)
    note.count += more
    if (far !== undefined) note.metres = Math.max(far, note.metres ?? 0)
  }
  return {
    ...{ north, hidden: 0, broken: count('SURFACES_BROKEN', 'OPENINGS_BROKEN', 'OPENINGS_OFF_WALL') },
    levels: levels.map((_, i) => levelOf(building, i, zero)),
    shape: {
      notes: [...joined.values()],
      pitches: roofs.filter(({ tilt, areaM2 }) => tilt > 5 && areaM2 > 2).map(({ tilt }) => tilt),
      roofWindows: { count: glass.length, areaM2: sum(glass.map(({ areaM2 }) => areaM2)) },
      faces: lines !== 'unknown'
    }
  }
}

// ---- In words
/** Codes that leave a visitor nothing to do or to know better. They go together in one line. */
const technical: Partial<Record<NoteCode, () => [one: string, more: string]>> = {
  WALLS_JOINED: () => [L('morceau de mur réuni', 'piece of wall joined'), L('morceaux de mur réunis', 'pieces of wall joined')], // prettier-ignore
  WALLS_CUT_AT_LEVELS: () => [L('mur coupé à un étage', 'wall cut at a floor'), L('murs coupés aux étages', 'walls cut at the floors')], // prettier-ignore
  ROOMS_FROM_FLOORS: () => [L('contour de pièce repris de son sol', 'room outline taken from its floor'), L('contours de pièce repris de leur sol', 'room outlines taken from their floors')], // prettier-ignore
  ROOM_AREA_DIFFERS: () => [L('pièce dont la surface écrite n’est pas celle du dessin', 'room whose stated area is not the drawn one'), L('pièces dont la surface écrite n’est pas celle du dessin', 'rooms whose stated area is not the drawn one')], // prettier-ignore
  LEVELS_WITHOUT_ROOMS: () => [L('niveau sans pièce', 'level without a room'), L('niveaux sans pièce', 'levels without a room')], // prettier-ignore
  LEVELS_CLOSE: () => [L('niveau très proche du précédent', 'level very near the one below'), L('niveaux très proches du précédent', 'levels very near the one below')], // prettier-ignore
  SURFACES_UNUSED: () => [L('surface d’un type inutile ici', 'surface of a kind not used here'), L('surfaces d’un type inutile ici', 'surfaces of a kind not used here')], // prettier-ignore
  AIR_SURFACES: () => [L('limite ouverte entre des pièces', 'open boundary between rooms'), L('limites ouvertes entre des pièces', 'open boundaries between rooms')], // prettier-ignore
  OPENINGS_IN_FLOORS: () => [L('ouverture dans un plancher', 'opening in a floor'), L('ouvertures dans des planchers', 'openings in floors')], // prettier-ignore
  OUTER_WALL_INSIDE: () => [L('mur extérieur au milieu de pièces, laissé', 'outer wall amid rooms, left out'), L('murs extérieurs au milieu de pièces, laissés', 'outer walls amid rooms, left out')], // prettier-ignore
  OUTER_WALL_TURNED: () => [L('mur tourné vers l’intérieur, retourné', 'wall facing inwards, turned round'), L('murs tournés vers l’intérieur, retournés', 'walls facing inwards, turned round')], // prettier-ignore
  TYPE_AGAINST_ROOMS: () => [L('surface dont le type contredit les pièces voisines', 'surface whose kind contradicts the rooms beside it'), L('surfaces dont le type contredit les pièces voisines', 'surfaces whose kind contradicts the rooms beside them')], // prettier-ignore
  WALL_IS_ROOF: () => [L('pente du toit marquée comme mur', 'slope of the roof marked as a wall'), L('pentes du toit marquées comme murs', 'slopes of the roof marked as walls')], // prettier-ignore
  THICKNESS_AGAINST_ROOMS: () => [L('mur dont la composition contredit le dessin', 'wall whose layers contradict the drawing'), L('murs dont la composition contredit le dessin', 'walls whose layers contradict the drawing')], // prettier-ignore
  VALUE_UNREADABLE: () => [L('valeur illisible', 'unreadable value'), L('valeurs illisibles', 'unreadable values')]
}
/** A smaller part of a floor is only in the full list. */
const tellM2 = 5
function tellLevel({ said }: HomeLevel, name: string, ground: boolean, lists: Lists) {
  if (!said) return
  for (const { areaM2, metres: step } of said.steps) {
    const [far, size] = [metres(Math.abs(step)), squareMetres(areaM2)],
      words =
        step < 0
          ? L(`${name} : ${size} de sol sont ${far} m plus bas, mis au niveau du reste.`, `${name}: ${size} of floor lie ${far} m lower, put level with the rest.`) // prettier-ignore
          : L(`${name} : ${size} de sol sont ${far} m plus haut, mis au niveau du reste.`, `${name}: ${size} of floor lie ${far} m higher, put level with the rest.`) // prettier-ignore
    lists.simplified.push(words)
    if (areaM2 >= tellM2) lists.short.push(words)
  }
  if (said.soilM2 >= partM2) {
    const words = L(`${name} : ${squareMetres(said.soilM2)} de murs contre la terre, pris comme à l’air libre.`, `${name}: ${squareMetres(said.soilM2)} of wall against soil, taken as in the open air.`) // prettier-ignore
    lists.simplified.push(words)
    lists.short.push(words)
  }
  if (said.unknownM2 >= partM2)
    askOnly(lists, L(`${name} : le fichier ne dit pas ce qui se trouve derrière ${squareMetres(said.unknownM2)} de murs. S’ils bordent la maison, l’air libre est supposé.`, `${name}: the file does not say what is behind ${squareMetres(said.unknownM2)} of wall. Where they bound the house, the open air is assumed.`)) // prettier-ignore
  if (ground && said.airM2 >= partM2)
    askOnly(lists, L(`Sous ${squareMetres(said.airM2)} du rez-de-chaussée, le fichier met l’air libre ou un vide sanitaire. La page garde le sol qu’elle suppose.`, `Under ${squareMetres(said.airM2)} of the ground floor the file has the open air or a crawl space. The page keeps the floor that it assumes.`)) // prettier-ignore
  if (said.panes)
    lists.simplified.push(L(`${name} : ${said.panes} vitres jointives réunies en ${many(said.glazed, ['fenêtre', 'fenêtres'])}.`, `${name}: ${said.panes} touching panes joined into ${many(said.glazed, ['window', 'windows'])}.`)) // prettier-ignore
  if (said.odd)
    lists.simplified.push(`${name}${L(' : ', ': ')}${many(said.odd, [L('ouverture non rectangulaire, comptée comme un rectangle de même surface', 'opening that is no rectangle, counted as one of the same area'), L('ouvertures non rectangulaires, comptées comme des rectangles de même surface', 'openings that are no rectangles, counted as ones of the same area')])}.`) // prettier-ignore
  if (said.holes)
    lists.unused.push(
      `${name}${L(' : ', ': ')}${many(said.holes, [L('ouverture sans fenêtre ni porte', 'opening without a window or a door'), L('ouvertures sans fenêtre ni porte', 'openings without a window or a door')])}.` // prettier-ignore
    )
}
function tellRoof({ pitches, roofWindows: { count, areaM2 } }: ShapeFacts, lists: Lists) {
  if (pitches.length) {
    const [low, high] = [fixed(Math.min(...pitches), 0), fixed(Math.max(...pitches), 0)]
    askOnly(
      lists,
      low === high
        ? L(`Le toit du fichier est en pente (${low}°). Celui de la page reste supposé.`, `The roof in the file slopes (${low}°). That of the page stays assumed.`) // prettier-ignore
        : L(`Le toit du fichier a des pentes de ${low} à ${high}°. Celui de la page reste supposé.`, `The roof in the file has slopes of ${low} to ${high}°. That of the page stays assumed.`) // prettier-ignore
    )
  }
  if (!count) return
  const words = `${many(count, [L('fenêtre de toit laissée', 'roof window left out'), L('fenêtres de toit laissées', 'roof windows left out')])} ${L('de côté ', '')}(${squareMetres(areaM2)}).` // prettier-ignore
  lists.unused.push(words)
  lists.short.push(words)
}
/** What a visitor has to know of the file beside what is said of every drawing. */
export function tellShape({ shape }: Home3D, floors: readonly { level: HomeLevel; name: string }[], lists: Lists) {
  if (!shape) return
  const note = (wanted: NoteCode) => shape.notes.find(({ code }) => code === wanted)
  floors.forEach(({ level, name }, i) => tellLevel(level, name, !i, lists))
  tellRoof(shape, lists)
  const stepped = note('WALLS_STEPPED')?.metres ?? 0,
    several = note('SEVERAL_BUILDINGS'),
    nameless = note('ROOM_WITHOUT_OUTLINE')
  if (stepped >= 0.01)
    lists.simplified.push(L(`Morceaux de mur mis en ligne : ${metres(stepped)} m d’écart au plus.`, `Pieces of wall put in line: they were ${metres(stepped)} m out of it at most.`)) // prettier-ignore
  if (several) {
    const words = L(`Le fichier décrit ${several.count} bâtiments : ils sont lus ensemble.`, `The file describes ${several.count} buildings: they are read together.`) // prettier-ignore
    lists.simplified.push(words)
    lists.short.push(words)
  }
  if (nameless)
    lists.unused.push(`${many(nameless.count, [L('pièce dont le contour manque', 'room without an outline'), L('pièces dont le contour manque', 'rooms without an outline')])}.`) // prettier-ignore
  if (note('LEVELS_MADE'))
    askOnly(lists, L('Le fichier ne range pas toutes ses pièces par étage : la page l’a fait d’après leur hauteur.', 'The file does not put all its rooms on a floor: the page did so by their height.')) // prettier-ignore
  if (!shape.faces)
    askOnly(lists, L('Le fichier ne dit pas si ses lignes suivent le milieu des murs ou leur face : le milieu est supposé. La maison peut être plus petite d’une épaisseur de mur.', 'The file does not say whether its lines follow the middle of the walls or their face: the middle is assumed. The house can be smaller by the thickness of a wall.')) // prettier-ignore
  if (note('CONDITION_NOT_CHECKED'))
    askOnly(lists, L('Le fichier marque des pièces comme chauffées ou non. La page ne s’y fie pas : un garage y est souvent marqué chauffé.', 'The file marks rooms as heated or not. The page does not rely on it: a garage is often marked as heated.')) // prettier-ignore
  const rest = shape.notes.flatMap(({ code, count }) => {
    const words = technical[code]?.()
    return words ? [many(count, words)] : []
  })
  if (rest.length)
    lists.simplified.push(L(`Détails du fichier, sans question pour vous : ${rest.join(', ')}.`, `Details of the file, with nothing to ask you: ${rest.join(', ')}.`)) // prettier-ignore
}

// ---- A file that was refused
const quantities: Record<string, () => string> = {
  length: () => L('longueurs', 'lengths'),
  area: () => L('surfaces', 'areas'),
  volume: () => L('volumes', 'volumes')
}
const tooLarge = () =>
  L(
    'Ce fichier est trop grand pour une maison. Exportez le bâtiment seul, puis rouvrez le fichier.',
    'This file is too large for a house. Export the building alone, then open the file again.'
  )
const unreadable = () =>
  L(
    'Ce fichier gbXML est incomplet ou abîmé. Exportez-le de nouveau.',
    'This gbXML file is incomplete or damaged. Export it again.'
  )
const refusals: Record<RefusalCode, (facts: Record<string, string | number>) => string> = {
  TOO_LARGE: tooLarge,
  TOO_MANY: tooLarge,
  TOO_DEEP: unreadable,
  MALFORMED: unreadable,
  ENCODING: unreadable,
  NOT_GBXML: unreadable,
  DOCTYPE: () =>
    L(
      'Ce fichier déclare un type de document, ce que la page refuse par prudence. Exportez-le de nouveau depuis votre programme de dessin.',
      'This file declares a document type, which the page refuses to be safe. Export it again from your drawing program.'
    ),
  UNIT: ({ quantity, found }) => {
    const what = quantities[quantity]()
    return found
      ? L(`Ce fichier donne ses ${what} dans une unité inconnue (${quoted([String(found)])}).`, `This file gives its ${what} in an unknown unit (${quoted([String(found)])}).`) // prettier-ignore
      : L(`Ce fichier ne dit pas dans quelle unité sont ses ${what}.`, `This file does not say in which unit its ${what} are.`) // prettier-ignore
  },
  COORDINATE: () =>
    L(
      'Un point du dessin n’a pas de mesure lisible dans ce fichier. Exportez-le de nouveau.',
      'A point of the drawing has no readable measure in this file. Export it again.'
    ),
  NO_WALLS: () =>
    L(
      'Ce fichier gbXML n’a pas de pièces avec des murs. Dans votre programme de dessin, créez les pièces, puis exportez de nouveau.',
      'This gbXML file has no rooms with walls. In your drawing program, create the rooms, then export again.'
    )
}
/** The building that was read. Throws `Refused` in words when the reader refused the file. */
export const shapeOf = (reading: GbxmlReading): GbxmlBuilding =>
  reading.refused === undefined ? reading.building : refuse(refusals[reading.refused](reading.facts))
