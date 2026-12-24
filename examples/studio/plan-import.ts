// A house drawn in Sweet Home 3D becomes a drawn plan of ours. Beside the plan comes what a visitor has to know of it: what was
// read, what was simplified, what could not be used, and what the file does not say. Nothing of ours stands among what was read.
// No page uses this yet.
import { fixed, L } from './i18n.ts'
import { rounded as inSteps } from './own.ts'
import { garageFits, garageTrouble } from './plan-garage.ts'
import {
  along,
  areaOf,
  cm,
  indexOf,
  innerOf,
  lengthOf,
  metres,
  outward,
  reach,
  Refused,
  refuse,
  sound,
  wallM
} from './plan-house.ts'
import { readHome } from './plan-import-home.ts'
import {
  against,
  bodyOf,
  cornersOfFit,
  coveredSpaces,
  fieldAt,
  fieldsOf,
  fitOf,
  joinM,
  leaning,
  rounded,
  sizeOf,
  turn
} from './plan-import-outline.ts'
import { homeXmlOf } from './plan-import-zip.ts'
import { trouble } from './plan-openings.ts'
import { leastStep, leastUpperM2, upperTrouble } from './plan-upper.ts'
import type { Floor, Garage, Opening, OpeningKind, Plan, XY } from './plan-house.ts'
import type { Home3D, HomeLevel, HomeOpening, HomeWall } from './plan-import-home.ts'
import type { Body, Change, Fields, Fit } from './plan-import-outline.ts'

/** What the file says beside the plan. Lengths in metres, areas in m² and outside. */
export interface ImportFacts {
  storeys: 'one' | 'two'
  /** Nothing when the drawn height is not one that the page takes. */
  ceiling?: number
  /** Where the bottom of the plan looks, clockwise from the south. Nothing when the compass is as in a new file. */
  front?: number
  /** How far the house was turned to stand straight, clockwise in degrees. With the north at the top, the front looks there. */
  turned: number
  /** Each floor as it was drawn, and as the plan has it. */
  floors: { drawnM2: number; planM2: number }[]
}
export interface PlanImport {
  plan: Plan
  facts: ImportFacts
  read: string[]
  simplified: string[]
  unused: string[]
  /** What the file does not say, or not for certain. */
  ask: string[]
}
type Lists = Pick<PlanImport, 'read' | 'simplified' | 'unused' | 'ask'>

/** A drawing that differs more than this from a rectangle or an L is refused. A choice of ours, and so are the next ones. */
const mostChange = 0.1
/** A wall on the ground floor that is lower than this bounds a terrace or a garden, in metres. */
const lowWall = 1.8
/** A floor lower than this is a basement. */
const underground = -1
/** The two floors of a house are at least this far apart. */
const storeyM = 1.8
const mostOpenings = 60

const squareMetres = (value: number) => fixed(value, value < 10 ? 1 : 0) + ' m²'
const percent = (value: number) => fixed(Math.max(1, value * 100), 0)
const many = (count: number, [one, more]: readonly [string, string]) => `${count} ${count > 1 ? more : one}`
const quoted = (names: readonly string[]) => {
  const list = [...new Set(names)]
  return (
    list
      .slice(0, 4)
      .map(name => L(`« ${name} »`, `“${name}”`))
      .join(', ') + (list.length > 4 ? '…' : '')
  )
}
/** The words by which a door, a glazed door or a garage is known. The names of the catalogue are English in every language. */
const isGarage = (words: string) => /\bgarage/i.test(words),
  isGlazed = (words: string) => /window|fen[eê]tre|french|vitr|glass|glaz|baie|bay|slid|couliss/i.test(words),
  isDoor = (words: string) => /door|porte/i.test(words),
  isShaped = (words: string) => /round|triang|rond|cintr|arch/i.test(words)

// ---- The outline of a floor
interface Storey {
  level: HomeLevel
  fields: Fields
  body: Body
  fit: Fit
  change: Change
  /** The closed spaces of a garage that the plan names. */
  garage: Set<number>
}
const closesEnough = (fields: Fields | undefined, leastM2: number) =>
  fields !== undefined && fields.areas.reduce((sum, area) => sum + area, 0) >= leastM2 * 0.7
/** The closed spaces that a room named garage fills. One that is open to the rest of the house stays with it. */
function garageSpaces(level: HomeLevel, fields: Fields, lean: number, lists: Lists) {
  const found = new Set<number>()
  for (const { name, points } of level.rooms.filter(room => isGarage(room.name))) {
    const spaces = [...coveredSpaces(fields, points.map(point => turn(point, -lean)))].filter(([space]) => space > 0), // prettier-ignore
      full = spaces.filter(([space, area]) => area > fields.areas[space] / 2)
    for (const [space] of full) found.add(space)
    if (!full.length)
      lists.unused.push(
        spaces.length
          ? L(
              `${quoted([name])} n’est pas séparé du reste par des murs : il est compté dans la maison.`,
              `${quoted([name])} is not separated from the rest by walls: it is counted in the house.`
            )
          : L(`${quoted([name])} n’est pas fermé par des murs.`, `${quoted([name])} is not closed by walls.`)
      )
  }
  return found
}
function wallsFor(level: HomeLevel, ground: boolean, lists: Lists) {
  if (!ground) return level.walls
  const walls = level.walls.filter(({ height }) => height >= lowWall),
    low = level.walls.length - walls.length
  if (low)
    lists.unused.push(
      L(
        `${many(low, ['mur bas', 'murs bas'])} (moins de ${metres(lowWall)} m).`,
        `${many(low, ['low wall', 'low walls'])} (under ${metres(lowWall)} m).`
      )
    )
  return walls
}
/** Why no closed house was found, with the gap that would close it. */
function open(walls: readonly HomeWall[], lean: number, leastM2: number): never {
  const gap = [1, 2, 4].find(within => closesEnough(fieldsOf(walls, lean, [], within), leastM2))
  return refuse(
    gap
      ? L(
          `Les murs extérieurs ne ferment pas la maison : il reste un passage de plus de ${metres(joinM)} m. Fermez-le dans Sweet Home 3D (une porte se pose sur un mur continu), puis enregistrez.`,
          `The outer walls do not close the house: a gap of more than ${metres(joinM)} m is left. Close it in Sweet Home 3D (a door goes on an unbroken wall), then save.`
        )
      : L('Ce plan n’a pas de murs qui ferment une maison.', 'This plan has no walls that close a house.')
  )
}
function storeyOf(level: HomeLevel, lean: number, below: Storey | undefined, lists: Lists): Storey {
  const walls = wallsFor(level, !below, lists),
    leastM2 = below ? leastUpperM2 : 20,
    fields = fieldsOf(walls, lean, below ? cornersOfFit(below.fit) : [])
  if (!fields && walls.length)
    return refuse(L('Ce plan est trop compliqué pour être lu.', 'This plan is too complicated to be read.'))
  if (!fields || !closesEnough(fields, leastM2)) return open(walls, lean, leastM2)
  const garage = below ? new Set<number>() : garageSpaces(level, fields, lean, lists),
    body = bodyOf(fields, garage)
  if (!body || body.areaM2 < leastM2)
    return refuse(L('Trop peu de place est fermée par des murs.', 'Too little room is closed by walls.'))
  return { level, fields, body, garage, ...fitOf(body) }
}
const cornerWords = () => L('un rectangle ou un L', 'a rectangle or an L')
/** Refuses a floor that is no rectangle or L, and says what the others lost. */
function judge({ body, change, fit, fields }: Storey, floor: string, lists: Lists) {
  const { areaM2 } = body,
    planM2 = areaOf(cornersOfFit(fit)),
    share = sizeOf(change) / areaM2,
    sizes = L(
      `${squareMetres(change.added)} ajoutés et ${squareMetres(change.removed)} retirés`,
      `${squareMetres(change.added)} added and ${squareMetres(change.removed)} taken away`
    )
  if (share > mostChange)
    refuse(
      L(
        `${floor} : la page calcule ${cornerWords()}, et ce plan en est trop loin (${sizes}, soit ${percent(share)} % de ${squareMetres(areaM2)}).`,
        `${floor}: the page calculates ${cornerWords()}, and this plan is too far from one (${sizes}, or ${percent(share)}% of ${squareMetres(areaM2)}).`
      )
    )
  const drawn = squareMetres(areaM2)
  lists.read.push(L(`${floor} : ${drawn} dehors.`, `${floor}: ${drawn} outside.`))
  if (sizeOf(change) >= 0.1)
    lists.simplified.push(
      L(
        `${floor} ramené à ${cornerWords()} : ${sizes}. Surface dessinée ${fixed(areaM2, 1)} m², reprise ${fixed(planM2, 1)} m².`,
        `${floor} made into ${cornerWords()}: ${sizes}. Drawn area ${fixed(areaM2, 1)} m², taken over ${fixed(planM2, 1)} m².`
      )
    )
  const { count, widest } = fields.closed
  if (count)
    lists.simplified.push(
      L(
        `${floor} : ${many(count, ['bout de mur prolongé', 'bouts de mur prolongés'])} jusqu’au mur voisin (${metres(widest)} m au plus, ${metres(joinM)} m tolérés).`,
        `${floor}: ${many(count, ['wall end', 'wall ends'])} extended to the next wall (by ${metres(widest)} m at most, ${metres(joinM)} m allowed).`
      )
    )
}
/** Rooms and closed parts that do not belong to the house. */
function leftOut({ level, fields, body, garage }: Storey, lean: number, lists: Lists) {
  const names: string[] = []
  for (const { name, points } of level.rooms) {
    if (isGarage(name)) continue
    const spaces = [...coveredSpaces(fields, points.map(point => turn(point, -lean)))], // prettier-ignore
      all = spaces.reduce((sum, [, area]) => sum + area, 0),
      held = spaces.reduce((sum, [space, area]) => sum + (body.spaces.has(space) ? area : 0), 0)
    if (all > 0.5 && held < all / 2) names.push(name || L('sans nom', 'unnamed'))
  }
  if (names.length)
    lists.unused.push(
      L(
        `Pièces hors des murs fermés de la maison : ${quoted(names)}. Une terrasse n’est pas comptée ; une vraie pièce doit être fermée par des murs.`,
        `Rooms outside the closed walls of the house: ${quoted(names)}. A terrace is not counted; a real room has to be closed by walls.`
      )
    )
  const apart = fields.areas.filter((area, i) => area > 2 && !body.spaces.has(i) && !garage.has(i))
  if (apart.length)
    lists.unused.push(
      L(
        `${many(apart.length, ['partie fermée séparée', 'parties fermées séparées'])} de la maison (${squareMetres(apart.reduce((sum, area) => sum + area, 0))}).`,
        `${many(apart.length, ['closed part', 'closed parts'])} separate from the house (${squareMetres(apart.reduce((sum, area) => sum + area, 0))}).`
      )
    )
}

// ---- The upper floor on the ground floor
const nearestOf = (lines: readonly number[], value: number) =>
  lines.reduce((best, line) => (Math.abs(line - value) < Math.abs(best - value) ? line : best), Infinity)
/** Puts the walls upstairs right above those below where they nearly are. */
function settleUpper(ground: Storey, upper: Storey): { fit: Fit; moved: number } {
  const lines = ({ x, y, cut }: Fit) => [cut ? [...x, cut.x] : x, cut ? [...y, cut.y] : y],
    [xs, ys] = lines(ground.fit)
  let moved = 0
  const onto = (list: number[], value: number) => {
      const line = nearestOf(list, value),
        off = Math.abs(line - value)
      if (off >= leastStep) return value
      moved = Math.max(moved, off)
      return line
    },
    { x, y, cut } = upper.fit,
    fit: Fit = {
      x: [onto(xs, x[0]), onto(xs, x[1])],
      y: [onto(ys, y[0]), onto(ys, y[1])],
      ...(cut ? { cut: { ...cut, x: onto(xs, cut.x), y: onto(ys, cut.y) } } : {})
    }
  return { fit, moved }
}
const floorFrom = (fit: Fit, origin: XY, exact: boolean): Floor => {
  const pts = rounded(cornersOfFit(fit), origin)
  return { pts, walls: pts.map((_, i) => ({ id: 'm' + i, ...(exact ? { given: true } : {}) })), openings: [] }
}
const sameFit = (one: Fit, other: Fit) => JSON.stringify(cornersOfFit(one)) === JSON.stringify(cornersOfFit(other))
/** Adds the upper floor to the plan. One like the ground floor needs no outline of its own. */
function addUpper(plan: Plan, ground: Storey, upper: Storey, origin: XY, lists: Lists) {
  const { fit, moved } = settleUpper(ground, upper),
    measure = against(upper.body),
    change = (its: Fit) => sizeOf(measure(its)) / upper.body.areaM2
  upper.fit = fit
  if (!sameFit(fit, ground.fit)) {
    plan.upper = floorFrom(fit, origin, sizeOf(upper.change) < 0.1)
    const why = upperTrouble(plan)
    if (why && change(ground.fit) > mostChange)
      refuse(
        ground.garage.size
          ? why + ' ' + L('Le garage n’est pas compté dans la maison.', 'The garage is not counted in the house.')
          : why
      )
    if (why) {
      delete plan.upper
      upper.fit = ground.fit
    } else sound(plan.upper, leastUpperM2)
  }
  if (change(upper.fit) > mostChange)
    refuse(L('L’étage ne se pose pas sur le rez-de-chaussée.', 'The upper floor does not stand on the ground floor.'))
  if (moved > 0.02 || !sameFit(upper.fit, fit))
    lists.simplified.push(
      L(
        'Les murs de l’étage sont mis à l’aplomb de ceux du bas.',
        'The walls of the upper floor are put right above those below.'
      ) + (moved > 0.02 ? L(` Écart : ${metres(moved)} m.`, ` Moved by ${metres(moved)} m.`) : '')
    )
}

// ---- Openings
interface Counts {
  inner: number
  outside: number
  loose: number
  moved: number
  turned: number
  shaped: number
  garage: number
}
const kindOf = ({ words, sill, h }: HomeOpening): OpeningKind => {
  if (sill < 0.25 && isDoor(words) && !isGlazed(words)) return 'door'
  return sill < 0.25 && h >= 1.8 ? 'bay' : 'window'
}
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
/** Which way is out of the house at an opening, or why it does not lead out. */
function wayOut({ body, level }: Storey, opening: HomeOpening, lean: number): XY | 'inner' | 'outside' | 'loose' {
  const wall = drawnWall(level.walls, opening)
  if (!wall) return 'loose'
  const at = turn(opening.at, -lean),
    normal = turn([0, 1], opening.angle - lean),
    far = wall.away + wall.thick / 2 + 0.12,
    [one, other] = [1, -1].map(way => {
      const k = fieldAt(body.fields, [at[0] + normal[0] * far * way, at[1] + normal[1] * far * way])
      return k >= 0 && body.holds[k] === 1
    })
  if (one === other) return one ? 'inner' : 'outside'
  return one ? [-normal[0], -normal[1]] : normal
}
/** The wall of the plan that looks the same way and lies nearest, and how far it is. */
function planWall(floor: Floor, at: XY, out: XY) {
  let best: { i: number; on: number; away: number; turned: boolean } | undefined
  floor.pts.forEach(([x, y], i) => {
    const o = outward(floor, i),
      t = along(floor, i),
      facing = o[0] * out[0] + o[1] * out[1],
      on = (at[0] - x) * t[0] + (at[1] - y) * t[1],
      past = Math.max(0, -on, on - lengthOf(floor, i)),
      away = Math.abs((at[0] - x) * o[0] + (at[1] - y) * o[1]) + past
    if (facing > 0.7 && away < 1.5 && (!best || away < best.away)) best = { i, on, away, turned: facing < 0.98 }
  })
  return best
}
/** Puts one opening on the plan, or says in which count it goes. */
function putOpening(
  floor: Floor,
  drawn: HomeOpening,
  { out, at, level, ceiling }: { out: XY; at: XY; level: 'ground' | 'two'; ceiling: number },
  counts: Counts
): string | undefined {
  const kind = kindOf(drawn),
    wall = planWall(floor, at, out)
  if (!wall) return L('Loin des murs simplifiés.', 'Far from the simplified walls.')
  if (kind === 'door' && level === 'two')
    return L(
      'Porte pleine à l’étage : la page n’en calcule pas.',
      'Solid door upstairs: the page does not calculate one.'
    )
  const [from, to] = reach(floor, wall.i),
    [w, h, sill] = [cm(drawn.w), cm(drawn.h), cm(Math.max(0, drawn.sill))],
    wanted = wall.on - w / 2,
    opening: Opening = {
      ...{ id: level[0] + floor.openings.length, wall: floor.walls[wall.i].id, level, kind },
      ...{ at: cm(Math.max(from, Math.min(wanted, to - w))), w, h, sill }
    },
    off = Math.abs(opening.at - wanted)
  if (w < 0.3 || w > 8 || h < 0.3 || h > 4)
    return L('Dimensions hors de ce que la page prend.', 'A size that the page does not take.')
  if (off > 0.5) return L('Dépasse du mur simplifié.', 'Goes past the simplified wall.')
  // The height of the ceiling limits an opening only where the file gives one that the page takes.
  const why = trouble(floor, opening, { ceiling, pitch: 45, knee: 1 })
  if (why) return why
  floor.openings.push(opening)
  if (off > 0.02) counts.moved++
  if (wall.turned) counts.turned++
  if (isShaped(drawn.words)) counts.shaped++
  return
}
const kindWords: Record<OpeningKind, () => readonly [string, string]> = {
  window: () => [L('fenêtre', 'window'), L('fenêtres', 'windows')],
  bay: () => [L('porte-fenêtre ou baie', 'glazed door or bay'), L('portes-fenêtres ou baies', 'glazed doors or bays')],
  door: () => [L('porte pleine', 'solid door'), L('portes pleines', 'solid doors')],
  roof: () => ['', '']
}
function tell(
  floorName: string,
  openings: readonly Opening[],
  counts: Counts,
  refused: Map<string, number>,
  lists: Lists
) {
  const kinds = (['window', 'bay', 'door'] as const).flatMap(kind => {
    const count = openings.filter(opening => opening.kind === kind).length
    return count ? [many(count, kindWords[kind]())] : []
  })
  if (kinds.length) lists.read.push(L(`${floorName} : ${kinds.join(', ')}.`, `${floorName}: ${kinds.join(', ')}.`))
  const say = (list: string[], count: number, fr: [string, string], en: [string, string]) => {
    if (count) list.push(L(`${floorName} : ${many(count, fr)}.`, `${floorName}: ${many(count, en)}.`))
  }
  say(lists.simplified, counts.moved, ['ouverture décalée de 0,50 m au plus, hors de l’angle', 'ouvertures décalées de 0,50 m au plus, hors de l’angle'], ['opening moved by 0.50 m at most, out of the corner', 'openings moved by 0.50 m at most, out of the corner']) // prettier-ignore
  say(lists.simplified, counts.turned, ['ouverture d’un mur en biais ou courbe, mise sur un mur droit', 'ouvertures de murs en biais ou courbes, mises sur un mur droit'], ['opening of a slanted or curved wall, put on a straight one', 'openings of slanted or curved walls, put on a straight one']) // prettier-ignore
  say(lists.simplified, counts.shaped, ['ouverture ronde ou triangulaire, comptée comme un rectangle', 'ouvertures rondes ou triangulaires, comptées comme des rectangles'], ['round or triangular opening, counted as a rectangle', 'round or triangular openings, counted as rectangles']) // prettier-ignore
  say(lists.unused, counts.inner, ['porte ou fenêtre intérieure', 'portes ou fenêtres intérieures'], ['inner door or window', 'inner doors or windows']) // prettier-ignore
  say(lists.unused, counts.garage, ['porte de garage', 'portes de garage'], ['garage door', 'garage doors'])
  say(lists.unused, counts.outside, ['ouverture hors de la maison', 'ouvertures hors de la maison'], ['opening outside the house', 'openings outside the house']) // prettier-ignore
  say(lists.unused, counts.loose, ['ouverture qui n’est dans aucun mur (une fenêtre de toit, peut-être)', 'ouvertures qui ne sont dans aucun mur (des fenêtres de toit, peut-être)'], ['opening that is in no wall (a roof window, perhaps)', 'openings that are in no wall (roof windows, perhaps)']) // prettier-ignore
  for (const [why, count] of refused)
    lists.unused.push(
      L(
        `${floorName} : ${many(count, ['ouverture laissée', 'ouvertures laissées'])}. ${why}`,
        `${floorName}: ${many(count, ['opening', 'openings'])} left out. ${why}`
      )
    )
}
function addOpenings(
  plan: Plan,
  storey: Storey,
  { level, name, lean, origin, ceiling }: { level: 'ground' | 'two'; name: string; lean: number; origin: XY; ceiling: number }, // prettier-ignore
  lists: Lists
) {
  const floor = (level === 'two' && plan.upper) || plan,
    counts: Counts = { inner: 0, outside: 0, loose: 0, moved: 0, turned: 0, shaped: 0, garage: 0 },
    refused = new Map<string, number>(),
    before = new Set(floor.openings)
  for (const drawn of storey.level.openings) {
    const out = wayOut(storey, drawn, lean)
    if (typeof out === 'string') counts[isGarage(drawn.words) ? 'garage' : out]++
    else if (isGarage(drawn.words)) counts.garage++
    else {
      const [x, y] = turn(drawn.at, -lean),
        why =
          floor.openings.length - before.size >= mostOpenings
            ? L(`Au-delà de ${mostOpenings}.`, `More than ${mostOpenings}.`)
            : putOpening(floor, drawn, { out, at: [x - origin[0], y - origin[1]], level, ceiling }, counts)
      if (why) refused.set(why, (refused.get(why) ?? 0) + 1)
    }
  }
  const made = floor.openings.filter(opening => !before.has(opening))
  tell(name, made, counts, refused, lists)
  // Without any, the windows stay assumed: a plan that shows none is not a house without windows.
  if (made.length) plan.placed.push(level)
  else
    lists.ask.push(L(`${name} : aucune fenêtre lue. Où sont-elles ?`, `${name}: no window was read. Where are they?`))
}

// ---- The garage
/** The box round the closed spaces of the garage, in the plan. */
function garageBox({ fields: { xs, ys, space }, garage }: Storey, [x0, y0]: XY) {
  const wide = xs.length - 1,
    box = { x: [Infinity, -Infinity], y: [Infinity, -Infinity] }
  space.forEach((number, k) => {
    if (!garage.has(number)) return
    const [i, j] = [k % wide, Math.floor(k / wide)]
    box.x = [Math.min(box.x[0], xs[i] - x0), Math.max(box.x[1], xs[i + 1] - x0)]
    box.y = [Math.min(box.y[0], ys[j] - y0), Math.max(box.y[1], ys[j + 1] - y0)]
  })
  return box
}
function garageOn(plan: Plan, i: number, box: ReturnType<typeof garageBox>, thick: number): Garage[] {
  const [px, py] = plan.pts[i],
    t = along(plan, i),
    o = outward(plan, i),
    on = (way: XY) => {
      const axis = way[0] ? 0 : 1,
        ends = box[axis ? 'y' : 'x'].map(value => (value - (axis ? py : px)) * way[axis])
      return [Math.min(...ends), Math.max(...ends)]
    },
    [from, to] = on(t),
    [near, far] = on(o)
  if (near < -0.3 || near > 0.6 || Math.min(to, lengthOf(plan, i)) - Math.max(from, 0) < 0.4) return []
  // Its own walls are outside, but not where it leans against the house on that side too.
  return [
    [thick, thick],
    [0, thick],
    [thick, 0],
    [0, 0]
  ].map(([before, after]) => ({
    ...{ wall: plan.walls[i].id, at: cm(from - before) || 0 },
    ...{ w: cm(to - from + before + after), d: cm(far + thick) }
  }))
}
function addGarage(plan: Plan, storey: Storey, origin: XY, ceiling: number, two: boolean, lists: Lists) {
  if (!storey.garage.size) {
    if (!storey.level.rooms.some(({ name }) => isGarage(name)))
      lists.ask.push(
        L(
          'Aucune pièce ne s’appelle « garage ». Y a-t-il un garage ou un autre local non chauffé dans ces murs ?',
          'No room is named “garage”. Is there a garage or another unheated space within these walls?'
        )
      )
    return
  }
  const box = garageBox(storey, origin),
    thick = usualThickness(storey) ?? 0.2,
    overlap = ({ wall, at, w }: Garage) => Math.min(at + w, lengthOf(plan, indexOf(plan, wall))) - Math.max(0, at),
    works = (garage: Garage) => garageFits(garage) && !garageTrouble({ ...plan, garage }, () => false, ceiling, two),
    [garage] = plan.pts
      .flatMap((_, i) => garageOn(plan, i, box, thick).filter(works).slice(0, 1))
      .sort((a, b) => overlap(b) - overlap(a)),
    drawn = [...storey.garage].reduce((sum, space) => sum + storey.fields.areas[space], 0)
  if (!garage)
    return void lists.unused.push(
      L(
        `Garage de ${squareMetres(drawn)} : il n’est pas compté dans la maison, et la page ne calcule pas un garage de cette place ou de cette taille.`,
        `Garage of ${squareMetres(drawn)}: it is not counted in the house, and the page does not calculate a garage of this place or size.`
      )
    )
  plan.garage = garage
  const size = `${metres(garage.w)} × ${metres(garage.d)} m`
  lists.read.push(L(`Garage non chauffé : ${size} dehors.`, `Unheated garage: ${size} outside.`))
  if (garage.w * garage.d > drawn * 1.35)
    lists.simplified.push(L('Garage ramené à un rectangle.', 'Garage made into a rectangle.'))
  lists.ask.push(
    L(
      'Le garage est-il isolé, et quel est son toit ? Le fichier ne le dit pas.',
      'Is the garage insulated, and what roof does it have? The file does not say.'
    )
  )
}

// ---- The rest of what the file says
/** The thickness of most of the outer walls. */
function usualThickness({ fields: { xs, ys, wall }, fit: { x, y } }: Storey) {
  const found = new Map<number, number>(),
    wide = xs.length - 1
  wall.forEach((thick, k) => {
    const [i, j] = [k % wide, Math.floor(k / wide)],
      upright = Math.abs(xs[i] - x[0]) < 0.005 || Math.abs(xs[i + 1] - x[1]) < 0.005,
      level = Math.abs(ys[j] - y[0]) < 0.005 || Math.abs(ys[j + 1] - y[1]) < 0.005,
      long = (upright ? ys[j + 1] - ys[j] : 0) + (level ? xs[i + 1] - xs[i] : 0)
    if (thick && long) found.set(cm(thick), (found.get(cm(thick)) ?? 0) + long)
  })
  return [...found].sort((a, b) => b[1] - a[1])[0]?.[0]
}
function tellThickness(plan: Plan, storey: Storey, lists: Lists) {
  const thick = usualThickness(storey)
  if (thick === undefined || Math.abs(thick - wallM) < 0.03) return
  const area = areaOf(plan.pts),
    // The inside of a right-angled outline: its edge goes in by the thickness, and four corners more go out than in.
    edge = plan.pts.reduce((sum, _, i) => sum + lengthOf(plan, i), 0),
    drawn = area - edge * thick + 4 * thick * thick
  lists.simplified.push(
    L(
      `Murs extérieurs dessinés à ${fixed(thick * 100, 0)} cm, repris à ${fixed(wallM * 100, 0)} cm comme partout sur la page. Les mesures dehors restent, l’intérieur du rez-de-chaussée passe de ${fixed(drawn, 1)} à ${fixed(areaOf(innerOf(plan)), 1)} m².`,
      `Outer walls drawn ${fixed(thick * 100, 0)} cm thick, taken as ${fixed(wallM * 100, 0)} cm as everywhere on the page. The outside measures stay, the inside of the ground floor goes from ${fixed(drawn, 1)} to ${fixed(areaOf(innerOf(plan)), 1)} m².`
    )
  )
}
/** The height under the ceiling, when it is one that the page takes. */
function ceilingOf({ level: { height } }: Storey, name: string, lists: Lists) {
  const near = inSteps('ceiling', height)
  if (Math.abs(near - height) > 0.03) {
    lists.unused.push(
      L(
        `${name} : hauteur de ${metres(height)} m, que la page ne prend pas.`,
        `${name}: height of ${metres(height)} m, which the page does not take.`
      )
    )
    return
  }
  lists.read.push(L(`${name} : hauteur ${metres(height)} m.`, `${name}: height ${metres(height)} m.`))
  return near
}
function frontOf({ north }: Home3D, lean: number, lists: Lists) {
  if (north < 0.05 || north > 359.95) {
    lists.ask.push(
      L(
        'La boussole est comme dans un fichier neuf : le nord en haut. Est-ce juste ?',
        'The compass is as in a new file: north at the top. Is that right?'
      )
    )
    return
  }
  const front = (((Math.round((-lean - north) / 5) * 5) % 360) + 360) % 360
  lists.read.push(
    L(
      `Boussole : le nord est à ${fixed(north, 0)}° du haut de la feuille, dans le sens horaire. Orientation prise à 5° près.`,
      `Compass: north is ${fixed(north, 0)}° clockwise from the top of the sheet. Orientation taken to the nearest 5°.`
    )
  )
  return front
}
/** The floor of the house on the ground, and the one above it. */
function chosen(home: Home3D, lean: number, lists: Lists) {
  const drawn = home.levels.filter(({ walls }) => walls.length),
    ground = drawn.find(({ elevation }) => elevation >= underground)
  if (!ground) return refuse(L('Ce plan n’a pas de murs au-dessus du sol.', 'This plan has no walls above the ground.'))
  const above = drawn.filter(({ elevation }) => elevation >= ground.elevation + storeyM),
    upper = above.find(level => closesEnough(fieldsOf(level.walls, lean), leastUpperM2)),
    rest = home.levels.filter(level => level !== ground && level !== upper && (level.walls.length || level.openings.length || level.rooms.length)) // prettier-ignore
  if (rest.length)
    lists.unused.push(
      L(
        `Niveaux laissés : ${quoted(rest.map(({ name }) => name || L('sans nom', 'unnamed')))}. La page calcule un rez-de-chaussée et un étage, sans sous-sol.`,
        `Levels left out: ${quoted(rest.map(({ name }) => name || L('sans nom', 'unnamed')))}. The page calculates a ground floor and one upper floor, without a basement.`
      )
    )
  return { ground, upper }
}
function askTheRest(upper: HomeLevel | undefined, home: Home3D, lists: Lists) {
  if (upper?.walls.some(({ slanted, height }) => slanted || height < lowWall))
    lists.ask.push(
      L(
        'L’étage a des murs bas ou en pente. Est-ce un étage sous les pentes du toit ?',
        'The upper floor has low or sloping walls. Is it a floor under the slopes of the roof?'
      )
    )
  lists.ask.push(
    L(
      'Quel côté est la façade avant ? Le bas de la feuille est pris pour l’avant.',
      'Which side is the front? The bottom of the sheet is taken for the front.'
    ),
    L(
      'Le toit, l’isolation, les vitrages et les volets ne sont pas dans ce format : ils restent supposés.',
      'The roof, the insulation, the glazing and the shutters are not in this format: they stay assumed.'
    )
  )
  if (home.hidden)
    lists.unused.push(
      L(
        `${many(home.hidden, ['élément masqué', 'éléments masqués'])} dans le fichier.`,
        `${many(home.hidden, ['hidden element', 'hidden elements'])} in the file.`
      )
    )
  if (home.broken)
    lists.unused.push(
      L(
        `${many(home.broken, ['élément illisible', 'éléments illisibles'])} (mesures absentes ou absurdes).`,
        `${many(home.broken, ['unreadable element', 'unreadable elements'])} (measures missing or absurd).`
      )
    )
}

/** The plan of the house in a `Home.xml`. Throws `Refused`, with the reason in words. */
export function planOfHome(xml: string): PlanImport {
  const home = readHome(xml),
    lists: Lists = { read: [], simplified: [], unused: [], ask: [] },
    lean = leaning(home.levels.flatMap(({ walls }) => walls)),
    levels = chosen(home, lean, lists),
    [down, up] = [L('Rez-de-chaussée', 'Ground floor'), L('Étage', 'Upper floor')],
    ground = storeyOf(levels.ground, lean, undefined, lists)
  judge(ground, down, lists)
  leftOut(ground, lean, lists)
  const origin: XY = [ground.fit.x[0], ground.fit.y[0]],
    plan: Plan = { ...floorFrom(ground.fit, origin, sizeOf(ground.change) < 0.1), placed: [] }
  sound(plan)
  const ceiling = ceilingOf(ground, down, lists),
    upper = levels.upper && storeyOf(levels.upper, lean, ground, lists)
  if (upper) {
    judge(upper, up, lists)
    leftOut(upper, lean, lists)
    addUpper(plan, ground, upper, origin, lists)
  }
  if (Math.abs(lean) > 0.3)
    lists.simplified.push(
      L(
        `Maison dessinée de biais : tournée de ${fixed(Math.abs(lean), 1)}°, et l’orientation avec elle.`,
        `House drawn askew: turned by ${fixed(Math.abs(lean), 1)}°, and its orientation with it.`
      )
    )
  if (upper && Math.abs(upper.level.height - ground.level.height) > 0.03)
    lists.simplified.push(
      L(
        `Étage : hauteur dessinée ${metres(upper.level.height)} m. La page prend celle du rez-de-chaussée pour les deux.`,
        `Upper floor: drawn height ${metres(upper.level.height)} m. The page takes that of the ground floor for both.`
      )
    )
  tellThickness(plan, ground, lists)
  addGarage(plan, ground, origin, ceiling ?? ground.level.height, Boolean(upper), lists)
  const common = { lean, origin }
  addOpenings(plan, ground, { ...common, level: 'ground', name: down, ceiling: ceiling ?? ground.level.height }, lists)
  if (upper)
    addOpenings(plan, upper, { ...common, level: 'two', name: up, ceiling: ceiling ?? upper.level.height }, lists)
  const front = frontOf(home, lean, lists)
  askTheRest(levels.upper, home, lists)
  return {
    plan,
    facts: {
      storeys: upper ? 'two' : 'one',
      ...(ceiling === undefined ? {} : { ceiling }),
      ...(front === undefined ? {} : { front }),
      turned: lean,
      floors: [ground, ...(upper ? [upper] : [])].map(({ body, fit }) => ({
        drawnM2: body.areaM2,
        planM2: areaOf(cornersOfFit(fit))
      }))
    },
    ...lists
  }
}
/** The plan of the house in an .sh3d file. Rejects with `Refused`, with the reason in words. */
export async function importSweetHome3D(bytes: Uint8Array): Promise<PlanImport> {
  return planOfHome(await homeXmlOf(bytes))
}
export { Refused }
