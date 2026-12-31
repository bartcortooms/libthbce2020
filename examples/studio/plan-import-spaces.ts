// Which closed spaces of a drawing are the heated house. A garden behind high walls is as closed as a living room, and counted
// as one it gives a figure that looks like any other. So the rooms, their names and the windows decide, and what they leave open
// is asked.
import { fixed, L } from './i18n.ts'
import { coveredSpaces, fieldAt, turn } from './plan-import-outline.ts'
import type { XY } from './plan-house.ts'
import type { Fields } from './plan-import-outline.ts'
import type { Home3D, HomeLevel, HomeOpening, HomeWall } from './plan-import-home.ts'

/** What only the visitor can say. Areas are in words. */
export type Question =
  | { kind: 'space'; key: string; areaM2: string; where: string; counted: boolean }
  | { kind: 'whole'; key: string; areaM2: string }
  | { kind: 'slopes' }
  | { kind: 'garage'; drawn: boolean }
/** What they said: whether the closed spaces without a room are in the house, and whether the upper floor is under the roof. */
export interface ImportAnswers {
  spaces?: Record<string, boolean>
  slopes?: boolean
}
/** Where the drawing comes from, for what can be done about it there. */
export interface Program {
  name: string
  save: string
  /** The file has a type for each opening. */
  typed?: true
}
export const programOf = ({ shape }: Pick<Home3D, 'shape'>): Program =>
  shape
    ? {
        name: L('votre programme de dessin', 'your drawing program'),
        save: L('exportez de nouveau', 'export again'),
        typed: true
      }
    : { name: 'Sweet Home 3D', save: L('enregistrez', 'save') }
export interface Lists {
  program: Program
  /** The few of the simplified and unused things that change the figures most, each in one short sentence. */
  short: string[]
  questions: Question[]
  /** What is asked without a control of its own, and what stays assumed. */
  rest: string[]
  read: string[]
  simplified: string[]
  unused: string[]
  /** What the file does not say, or not for certain. */
  ask: string[]
}
/** A closed space of which the file does not say whether it is a room, and whether the plan counts it. */
export interface Doubt {
  areaM2: number
  counted: boolean
}
/** A closed space without a room is worth a question from this size, in m². Smaller ones are ducts and cupboards. */
const worthAsking = 4

export const squareMetres = (value: number) => fixed(value, value < 10 ? 1 : 0) + ' m²'
export const many = (count: number, [one, more]: readonly [string, string]) => `${count} ${count > 1 ? more : one}`
export const quoted = (names: readonly string[]) => {
  const list = [...new Set(names)]
  return (
    list
      .slice(0, 4)
      .map(name => L(`« ${name} »`, `“${name}”`))
      .join(', ') + (list.length > 4 ? '…' : '')
  )
}
/** The words by which a door, a garage or a garden is known. The names of the catalogue are English in every language. */
export const isGarage = (words: string) => /\bgarage/i.test(words)
export const isGlazed = (words: string) =>
  /window|fen[eê]tre|french|vitr|glass|glaz|baie|\bbay|slid|couliss/i.test(words)
export const isDoor = (words: string) => /door|porte/i.test(words)
const isOutdoors = (words: string) =>
  /jardin|garden|terrasse|terrace|balc|patio|\bcour\b|yard|parking|all[ée]e|driveway|porch|\bdeck|piscine|\bpool|\broof|\btoit|carport|pergola|loggia|outdoor|ext[ée]rieur/i.test(
    words
  )

/** The drawn wall that an opening is in: its centre line passes near, the same way. */
function drawnWall(walls: readonly HomeWall[], { at, angle }: HomeOpening) {
  let best: { thick: number; away: number } | undefined
  for (const { line, thick } of walls)
    line.slice(1).forEach((b, i) => {
      const a = line[i],
        long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        way = [(b[0] - a[0]) / long, (b[1] - a[1]) / long],
        on = (at[0] - a[0]) * way[0] + (at[1] - a[1]) * way[1],
        away = Math.abs((at[0] - a[0]) * way[1] - (at[1] - a[1]) * way[0]),
        turned = Math.abs(Math.sin((angle * Math.PI) / 180 - Math.atan2(way[1], way[0])))
      if (on < -0.1 || on > long + 0.1 || away > thick / 2 + 0.3 || turned > 0.35) return
      if (!best || away < best.away) best = { thick, away }
    })
  return best
}
/** The fields on both sides of an opening, with the way from the second to the first. Nothing when it is in no wall. */
export function sidesOf(fields: Fields, walls: readonly HomeWall[], opening: HomeOpening, lean: number) {
  const wall = drawnWall(walls, opening)
  if (!wall) return
  const at = turn(opening.at, -lean),
    way = turn([0, 1], opening.angle - lean),
    far = wall.away + wall.thick / 2 + 0.12,
    [one, other] = [1, -1].map(side => fieldAt(fields, [at[0] + way[0] * far * side, at[1] + way[1] * far * side]))
  return { one, other, way }
}

/** What the rooms of a level say of its closed spaces. */
interface Roomed {
  /** How much of each space has a room of the house, an outdoor one and a garage. */
  indoor: Map<number, number>
  outdoor: Map<number, number>
  garage: Map<number, number>
}
function roomed({ rooms }: HomeLevel, fields: Fields, lean: number): Roomed {
  const found: Roomed = { indoor: new Map(), outdoor: new Map(), garage: new Map() }
  for (const { name, points } of rooms) {
    const onto = found[isGarage(name) ? 'garage' : isOutdoors(name) ? 'outdoor' : 'indoor'],
      covered = coveredSpaces(
        fields,
        points.map(point => turn(point, -lean))
      )
    for (const [space, area] of covered) if (space > 0) onto.set(space, (onto.get(space) ?? 0) + area)
  }
  return found
}
/** The pairs of closed spaces with glazing between them. */
function glazedPairs(level: HomeLevel, fields: Fields, lean: number) {
  const found: [number, number][] = []
  for (const opening of level.openings) {
    if (!isGlazed(opening.words) && isDoor(opening.words)) continue
    const sides = sidesOf(fields, level.walls, opening, lean)
    if (!sides) continue
    const [a, b] = [sides.one, sides.other].map(k => (k < 0 ? 0 : fields.space[k]))
    if (a > 0 && b > 0 && a !== b) found.push([a, b])
  }
  return found
}
export interface Sorted {
  garage: Set<number>
  /** Gardens, terraces and what is taken for one. */
  outside: Set<number>
  doubts: Doubt[]
}
function tellGarage({ rooms }: HomeLevel, found: Roomed, garage: ReadonlySet<number>, lists: Lists) {
  const named = rooms.filter(({ name }) => isGarage(name)).map(({ name }) => name)
  if (!named.length || garage.size) return
  lists.unused.push(
    found.garage.size
      ? L(
          `${quoted(named)} n’est pas séparé du reste par des murs : il est compté dans la maison.`,
          `${quoted(named)} is not separated from the rest by walls: it is counted in the house.`
        )
      : L(`${quoted(named)} n’est pas fermé par des murs.`, `${quoted(named)} is not closed by walls.`)
  )
}
/** Where the largest of these spaces lies on the sheet, in words. */
function placeOf({ xs, ys, areas, space }: Fields, spaces: readonly number[]) {
  const largest = spaces.toSorted((a, b) => areas[b] - areas[a])[0],
    wide = xs.length - 1,
    mean = [0, 0]
  space.forEach((number, k) => {
    if (number !== largest) return
    const [i, j] = [k % wide, Math.floor(k / wide)],
      share = ((xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j])) / areas[largest]
    mean[0] += (share * (xs[i] + xs[i + 1])) / 2
    mean[1] += (share * (ys[j] + ys[j + 1])) / 2
  })
  const third = (value: number, lines: readonly number[]) =>
      Math.min(2, Math.max(0, Math.floor((3 * (value - lines[0])) / (lines.at(-1)! - lines[0])))),
    [across, up] = [third(mean[0], xs), third(mean[1], ys)],
    height = [L('en bas', 'at the bottom'), '', L('en haut', 'at the top')][up],
    side = [L('à gauche', 'on the left'), '', L('à droite', 'on the right')][across]
  return [height, side].filter(Boolean).join(' ') || L('au milieu', 'in the middle')
}
/** Something to ask that has no control beside the plan. */
export function askOnly(lists: Lists, words: string) {
  lists.ask.push(words)
  lists.rest.push(words)
}
/** Sorts the closed spaces of a level. What stays in doubt is asked, whether it is counted or not. */
export function sortSpaces(
  level: HomeLevel,
  fields: Fields,
  lean: number,
  { name: floor, key }: { name: string; key: string },
  lists: Lists,
  said: ImportAnswers['spaces'] = {}
): Sorted {
  const found = roomed(level, fields, lean),
    { areas } = fields,
    spaces = areas.map((_, i) => i).slice(1),
    share = (of: Map<number, number>, space: number) => (of.get(space) ?? 0) / areas[space],
    garage = new Set(spaces.filter(space => share(found.garage, space) > 0.5)),
    outside = new Set(
      spaces.filter(
        space => !garage.has(space) && share(found.outdoor, space) > Math.max(0.2, share(found.indoor, space))
      )
    ),
    hasRoom = (space: number) => garage.has(space) || share(found.indoor, space) > 0.2,
    sum = (list: readonly number[]) => list.reduce((all, space) => all + areas[space], 0),
    lived = spaces.filter(space => hasRoom(space) && !garage.has(space)),
    open = spaces.filter(space => !hasRoom(space) && !outside.has(space) && areas[space] >= worthAsking)
  const pairs = glazedPairs(level, fields, lean)
  tellGarage(level, found, garage, lists)
  if (outside.size)
    lists.unused.push(
      L(
        `${floor} : ${squareMetres(sum([...outside]))} entre des murs sont dehors, d’après le nom de la pièce (terrasse, jardin…).`,
        `${floor}: ${squareMetres(sum([...outside]))} between walls are outdoors, by the name of the room (terrace, garden…).`
      )
    )
  if (!lived.length) {
    const areaM2 = sum(spaces.filter(space => !garage.has(space) && !outside.has(space)))
    if (!areaM2) return { garage, outside, doubts: [] }
    lists.questions.push({ kind: 'whole', key: key + '-whole', areaM2: squareMetres(areaM2) })
    lists.ask.push(
      L(
        `${floor} : aucune pièce n’est dessinée. Les ${squareMetres(areaM2)} fermés par des murs sont-ils tous dans la maison, sans jardin clos ni terrasse ?`,
        `${floor}: no room is drawn. Are all the ${squareMetres(areaM2)} closed by walls in the house, without a walled garden or a terrace?`
      ) +
        (pairs.length
          ? L(
              ` Des fenêtres (${pairs.length}) y donnent d’un espace fermé sur un autre.`,
              ` Windows (${pairs.length}) look from one closed space onto another there.`
            )
          : '')
    )
    return { garage, outside, doubts: [{ areaM2, counted: true }] }
  }
  // Windows of a room that look onto a closed space without one: a garden behind its wall.
  const seen = new Set(pairs.flatMap(([a, b]) => (hasRoom(a) === hasRoom(b) ? [] : [hasRoom(a) ? b : a]))),
    left = open.filter(space => seen.has(space)),
    kept = open.filter(space => !left.includes(space)),
    [ofLeft, ofKept] = [said[key + '-left'], said[key + '-kept']]
  if (!ofLeft) for (const space of left) outside.add(space)
  if (ofKept === false) for (const space of kept) outside.add(space)
  if (left.length)
    lists.questions.push({
      kind: 'space',
      key: key + '-left',
      areaM2: squareMetres(sum(left)),
      where: placeOf(fields, left),
      counted: false
    })
  if (kept.length)
    lists.questions.push({
      kind: 'space',
      key: key + '-kept',
      areaM2: squareMetres(sum(kept)),
      where: placeOf(fields, kept),
      counted: true
    })
  if (left.length && ofLeft === undefined)
    lists.ask.push(
      L(
        `${floor} : ${squareMetres(sum(left))} fermés par des murs n’ont pas de pièce, et des fenêtres de la maison y donnent : sans doute un jardin clos. Ils ne sont pas comptés. Est-ce juste ?`,
        `${floor}: ${squareMetres(sum(left))} closed by walls have no room, and windows of the house look onto them: probably a walled garden. They are not counted. Is that right?`
      )
    )
  if (kept.length && ofKept === undefined)
    lists.ask.push(
      L(
        `${floor} : ${squareMetres(sum(kept))} fermés par des murs n’ont pas de pièce. Ils sont comptés dans la maison. Est-ce juste ?`,
        `${floor}: ${squareMetres(sum(kept))} closed by walls have no room. They are counted in the house. Is that right?`
      )
    )
  return {
    ...{ garage, outside },
    doubts: [
      ...(ofLeft === undefined ? left.map(space => ({ areaM2: areas[space], counted: false })) : []),
      ...(ofKept === undefined ? kept.map(space => ({ areaM2: areas[space], counted: true })) : [])
    ]
  }
}
/** The floor between the walls of these spaces, without the void over a room below, and how much of it has a drawn room. */
export function floorArea({ rooms }: HomeLevel, fields: Fields, lean: number, spaces: ReadonlySet<number>) {
  const inside = rooms.filter(({ name }) => !isOutdoors(name) && !isGarage(name)),
    turned = (list: typeof rooms): XY[][] => list.map(({ points }) => points.map(point => turn(point, -lean))),
    covered = coveredSpaces(fields, ...turned(inside.filter(({ open }) => !open))),
    all = inside.some(({ open }) => open) ? coveredSpaces(fields, ...turned(inside)) : covered,
    sum = (of: (space: number) => number) => [...spaces].reduce((all, space) => all + of(space), 0)
  return {
    betweenM2: sum(space => fields.areas[space] - (all.get(space) ?? 0) + (covered.get(space) ?? 0)),
    roomsM2: sum(space => covered.get(space) ?? 0)
  }
}
