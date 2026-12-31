// A drawn plan as a short text, so that a house goes into a link. It holds the walls in centimetres, from the left end
// of the front and counterclockwise, then the openings of each level that the visitor placed:
//   e1200k.n900.w1200.s900_gb0-480-240-215-0.d0-150-90-215-0~
// `k` is a length that the visitor gave, `g`, `t` and `s` are the ground floor, a full upper floor and rooms under the
// slopes, and an opening is its kind (`r` lies in the slope over its wall), its wall, its place, width, height and sill.
// `~` marks one that is assumed. A place can be negative, for what is out of sight and no longer over its wall or its floor:
// whoever brings it back decides in words what becomes of it.
// A window that has another glazing than the others ends with its letter, B or C, before that mark.
// Between the walls and the openings stand, where the plan has them:
//   kB2800-540-670.C1300         these other kinds of glazing: see panes.ts
//   w28                          how thick the outer walls are, where somebody said so. They are assumed otherwise
//   u0-300.e700.n600.w700.s600   an upper floor with walls of its own, from its first corner. The openings of `t` are then on its walls
//   ra.h110.u110                 the roof beside it: f(lat) or a(ttic), its rise, and its U in thousandths
//   h1-450~                      rooms open up to the slopes: the gable of the top floor, and how far from it
//   i1-150.3-360                 the U of a wall that has its own, in thousandths. `j` is the same for walls of the upper floor
//   b2-240.3-120                 soil against walls of the ground floor: the wall and the height
//   c1-50-600-350.h250.f.n~      the garage: its wall, place, width, depth, height, f(lat), s(loped) or l(eaning) with
//                                its height at the house, i(nsulated) or n(ot). Then, each after a +, what it has in its walls:
//                                +3w-120-115-140-80 is side 3, w(indow), d(oor) or g(ate), place, width, height, sill
//   v0-150-400-300.h250.b~       the sunspace: its wall, place, width, depth, height, with outside b(linds) or n(one)
//   p0-150-400-300.h250.s~       a pergola, up to four of them: the same, with s(lats), f(ull roof), c(loth), l(eaves) or n(ot counted) on it
import { shadeFits, shadeSides, type Shades } from './shades.ts'
import {
  along,
  areaOf,
  boxOf,
  cm,
  floorOf,
  lengthOf,
  levels,
  mostWalls,
  openingsOf,
  sound,
  thickFits
} from './plan-house.ts'
import { garageFits } from './plan-garage.ts'
import { sunspaceFits } from './plan-sunspace.ts'
import { mostPergolas, pergolaFits } from './plan-pergola.ts'
import { openingWidths } from './plan-openings.ts'
import { paneKeys, paneText, readPane } from './panes.ts'
import { leastUpperM2 } from './plan-upper.ts'
import type {
  Cover,
  Floor,
  Garage,
  GarageOpening,
  Level,
  LowerRoof,
  Opening,
  OpenRooms,
  OpeningKind,
  PaneKey,
  Pergola,
  Plan,
  Sunspace,
  XY
} from './plan-house.ts'

const headings: Record<string, XY> = { e: [1, 0], n: [0, 1], w: [-1, 0], s: [0, -1] }
const letters: Record<Level, string> = { ground: 'g', two: 't', slopes: 's' }
const kinds: Record<string, OpeningKind> = { w: 'window', b: 'bay', d: 'door', r: 'roof' }
/** More than any house has, so that a link stays a link. */
const mostOpenings = 60
const whole = (value: number) => Math.round(value * 100)

/** The walls of a floor from the left end of its front, and the place of each in that round. */
function round(floor: Floor) {
  const count = floor.pts.length,
    { y0 } = boxOf(floor.pts),
    first = floor.pts.findIndex((point, i) => point[1] === y0 && along(floor, i)[0] === 1),
    order = Array.from({ length: count }, (_, i) => (first + i) % count)
  return {
    first: floor.pts[first],
    spots: new Map(order.map((i, place) => [floor.walls[i].id, place])),
    text: order
      .map(i => {
        const [x, y] = along(floor, i),
          heading = Object.keys(headings).find(key => headings[key][0] === x && headings[key][1] === y)!
        return heading + whole(lengthOf(floor, i)) + (floor.walls[i].given ? 'k' : '')
      })
      .join('.')
  }
}
/** What some walls of a floor have, by their place in the round. */
const byWall = (
  floor: Floor,
  spots: Map<string, number>,
  valueOf: (wall: Floor['walls'][number]) => number | undefined
) =>
  floor.walls
    .flatMap(wall => (valueOf(wall) ? [[spots.get(wall.id)!, valueOf(wall)!] as const] : []))
    .sort((a, b) => a[0] - b[0])
    .map(item => item.join('-'))
    .join('.')
const thousandths = ({ u }: Floor['walls'][number]) => u && Math.round(u * 1000)
const lowerText = ({ kind, rise, u }: LowerRoof) =>
  ['r' + (kind?.[0] ?? ''), ...(rise ? ['h' + whole(rise)] : []), ...(u ? ['u' + Math.round(u * 1000)] : [])].join('.')
const garageText = ({ at, w, d, height, roof, high, insulated, assumed, openings }: Garage, spot: number) =>
  [
    'c' + [spot, ...[at, w, d].map(whole)].join('-'),
    ...(height ? ['h' + whole(height)] : []),
    ...(roof ? [roof[0] + (roof === 'lean' && high ? whole(high) : '')] : []),
    ...(insulated === undefined ? [] : [insulated ? 'i' : 'n'])
  ].join('.') +
  (assumed ? '~' : '') +
  // A plus alone says that it has none: without one the page places a door.
  (openings?.length
    ? openings
        .map(({ kind, side, at: from, w: wide, h, sill }) =>
          ['+' + side + kind[0], ...[from, wide, h, sill].map(whole)].join('-')
        )
        .join('')
    : openings
      ? '+'
      : '')
const sunspaceText = ({ at, w, d, height, blinds, assumed }: Sunspace, spot: number) =>
  [
    'v' + [spot, ...[at, w, d].map(whole)].join('-'),
    ...(height ? ['h' + whole(height)] : []),
    ...(blinds === undefined ? [] : [blinds ? 'b' : 'n'])
  ].join('.') + (assumed ? '~' : '')
const pergolaText = ({ at, w, d, height, cover, assumed }: Pergola, spot: number) =>
  [
    'p' + [spot, ...[at, w, d].map(whole)].join('-'),
    ...(height ? ['h' + whole(height)] : []),
    ...(cover ? [cover[0]] : [])
  ].join('.') + (assumed ? '~' : '')
/** One text for one plan. */
export function planText(plan: Plan): string {
  const { upper, lower, garage, sunspace, pergolas = [], open, panes } = plan,
    { x0, y0 } = boxOf(plan.pts),
    ground = round(plan),
    above = upper && round(upper),
    all = openingsOf(plan),
    soil = byWall(plan, ground.spots, ({ soil }) => soil && whole(soil)),
    own = byWall(plan, ground.spots, thousandths),
    ownAbove = above ? byWall(upper!, above.spots, thousandths) : '',
    shaded = (shades: Shades = {}) =>
      shadeSides
        .flatMap(side => (shades[side] ? [side[0] + whole(shades[side].out) + '-' + whole(shades[side].gap)] : []))
        .join(''),
    opening = ({ kind, wall, at, w, h, sill, shades, pane, assumed }: Opening, spots: Map<string, number>) =>
      [
        kind[0] + [spots.get(wall)!, ...[at, w, h, sill].map(whole)].join('-'),
        shaded(shades),
        pane ?? '',
        assumed ? '~' : ''
      ].join(''),
    level = (name: Level) =>
      letters[name] +
      all
        .filter(item => item.opening.level === name)
        .map(item => opening(item.opening, (item.floor === upper ? above! : ground).spots))
        .join('.')
  return [
    ground.text,
    ...(panes ? ['k' + paneKeys.flatMap(key => (panes[key] ? [key + paneText(panes[key])] : [])).join('.')] : []),
    ...(plan.thick === undefined ? [] : ['w' + whole(plan.thick)]),
    ...(above ? [`u${whole(above.first[0] - x0)}-${whole(above.first[1] - y0)}.${above.text}`] : []),
    ...(above && lower && (lower.kind ?? lower.rise ?? lower.u) ? [lowerText(lower)] : []),
    ...(open ? [`h${(above ?? ground).spots.get(open.wall)!}-${whole(open.far)}${open.assumed ? '~' : ''}`] : []),
    ...(own ? ['i' + own] : []),
    ...(ownAbove ? ['j' + ownAbove] : []),
    ...(soil ? ['b' + soil] : []),
    ...(garage ? [garageText(garage, ground.spots.get(garage.wall)!)] : []),
    ...(sunspace ? [sunspaceText(sunspace, ground.spots.get(sunspace.wall)!)] : []),
    ...pergolas.map(item => pergolaText(item, ground.spots.get(item.wall)!)),
    ...levels.filter(name => plan.placed.includes(name)).map(level)
  ].join('_')
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new RangeError('Unknown plan of a house.')
}
function readShades(text: string): Shades | undefined {
  if (!text) return
  const shades: Shades = {}
  for (const [, letter, out, gap] of text.matchAll(/([olr])(\d+)-(\d+)/g)) {
    const side = shadeSides.find(name => name[0] === letter)!,
      shade = { out: Number(out) / 100, gap: Number(gap) / 100 }
    check(!shades[side] && shadeFits(shade))
    shades[side] = shade
  }
  return shades
}
function readOpening(text: string, level: Level, id: string, walls: number): Opening {
  const [, letter, wall, ...sizes] =
      /^([wbdr])(\d\d?)-(-?\d{1,4})-(\d{2,3})-(\d{2,3})-(\d{1,3})((?:[olr]\d{1,3}-\d{1,3})*)([BC]?)(~?)$/.exec(text) ??
      [],
    assumed = sizes.pop(),
    pane = sizes.pop() as PaneKey | '' | undefined,
    shades = readShades(sizes.pop() ?? '')
  check(
    letter && Number(wall) < walls && (letter !== 'd' || level !== 'slopes') && (letter !== 'r' || level === 'slopes')
  )
  const [at, w, h, sill] = sizes.map(size => Number(size) / 100)
  check(w >= openingWidths[0] && w <= openingWidths[1] && h >= 0.3 && h <= 4)
  check(!(shades || pane) || letter === 'w' || letter === 'b')
  return {
    ...{ id, wall: 'm' + wall, level, kind: kinds[letter], at, w, h, sill },
    ...(shades ? { shades } : {}),
    ...(pane ? { pane } : {}),
    ...(assumed ? { assumed: true } : {})
  }
}
/** An even number of walls that turn at each corner, from a first corner back to it. */
function readRound(text: string, [x0, y0]: XY): Floor {
  const floor: Floor = { pts: [], walls: [], openings: [] }
  let [x, y] = [x0, y0]
  text.split('.').forEach((leg, i, { length }) => {
    const [, heading, size, given] = /^([ensw])(\d{2,4})(k?)$/.exec(leg) ?? []
    check(heading && length >= 4 && length <= mostWalls && length % 2 === 0 && 'ew'.includes(heading) === (i % 2 === 0))
    floor.pts.push([x, y])
    floor.walls.push({ id: 'm' + i, ...(given ? { given: true } : {}) })
    x = cm(x + (headings[heading][0] * Number(size)) / 100)
    y = cm(y + (headings[heading][1] * Number(size)) / 100)
  })
  check(x === x0 && y === y0 && areaOf(floor.pts) > 0)
  return floor
}
const metric = (digits: string) => Number(digits) / 100
function readThick(text: string) {
  const [, digits] = /^w(\d\d)$/.exec(text) ?? []
  check(digits && thickFits(metric(digits)))
  return metric(digits)
}
function readUpper(text: string): Floor {
  const [, x, y, legs] = /^u(-?\d{1,4})-(-?\d{1,4})\.(.+)$/.exec(text) ?? []
  check(legs)
  const upper = readRound(legs, [metric(x), metric(y)])
  sound(upper, leastUpperM2)
  return upper
}
function readLower(text: string): LowerRoof {
  const [found, kind, rise, u] = /^r([fa]?)(?:\.h(\d{2,3}))?(?:\.u(\d{2,3}))?$/.exec(text) ?? []
  check(found && found !== 'r')
  return {
    ...(kind ? { kind: kind === 'f' ? 'flat' : 'attic' } : {}),
    ...(rise ? { rise: metric(rise) } : {}),
    ...(u ? { u: Number(u) / 1000 } : {})
  }
}
function readSoil(text: string, walls: Plan['walls']) {
  for (const item of text.slice(1).split('.')) {
    const [, wall, height] = /^(\d\d?)-(\d{2,3})$/.exec(item) ?? [],
      here = walls[Number(wall)]
    check(wall && here && !here.soil && metric(height) >= 0.1)
    here.soil = metric(height)
  }
}
const wallLimits = [0.05, 3] as const
function readInsulation(text: string, walls: Plan['walls']) {
  for (const item of text.slice(1).split('.')) {
    const [, wall, digits] = /^(\d\d?)-(\d{2,4})$/.exec(item) ?? [],
      here = walls[Number(wall)],
      u = Number(digits) / 1000
    check(wall && here && !here.u && u >= wallLimits[0] && u <= wallLimits[1])
    here.u = u
  }
}
function readGarageOpening(text: string): GarageOpening {
  const [, side, kind, at, w, h, sill] = /^([0-3])([wdg])-(\d{1,4})-(\d{2,3})-(\d{2,3})-(\d{1,3})$/.exec(text) ?? []
  check(side)
  return {
    kind: kind === 'w' ? 'window' : kind === 'd' ? 'door' : 'gate',
    ...{ side: Number(side), at: metric(at), w: metric(w), h: metric(h), sill: metric(sill) }
  }
}
function readGarage(section: string, walls: number): Garage {
  const [text, ...openings] = section.split('+')
  const [, wall, at, w, d, height, roof, insulated, assumed] =
    /^c(\d\d?)-(-?\d{1,4})-(\d{3,4})-(\d{3,4})(?:\.h(\d{3}))?(?:\.([fs]|l\d{0,3}))?(?:\.([in]))?(~?)$/.exec(text) ?? []
  check(wall && Number(wall) < walls)
  const garage: Garage = {
    ...{ wall: 'm' + wall, at: metric(at), w: metric(w), d: metric(d) },
    ...(height ? { height: metric(height) } : {}),
    ...(roof ? { roof: roof === 'f' ? 'flat' : roof === 's' ? 'sloped' : 'lean' } : {}),
    ...(roof?.length > 1 ? { high: metric(roof.slice(1)) } : {}),
    ...(insulated ? { insulated: insulated === 'i' } : {}),
    ...(assumed ? { assumed: true } : {}),
    ...(openings.length ? { openings: openings.filter(Boolean).map(readGarageOpening) } : {})
  }
  check(garageFits(garage))
  return garage
}
function readSunspace(text: string, walls: number): Sunspace {
  const [, wall, at, w, d, height, blinds, assumed] =
    /^v(\d\d?)-(\d{1,4})-(\d{3,4})-(\d{3})(?:\.h(\d{3}))?(?:\.([bn]))?(~?)$/.exec(text) ?? []
  check(wall && Number(wall) < walls)
  const sunspace: Sunspace = {
    ...{ wall: 'm' + wall, at: metric(at), w: metric(w), d: metric(d) },
    ...(height ? { height: metric(height) } : {}),
    ...(blinds ? { blinds: blinds === 'b' } : {}),
    ...(assumed ? { assumed: true } : {})
  }
  check(sunspaceFits(sunspace))
  return sunspace
}
const covers: Record<string, Cover> = { s: 'slats', f: 'full', c: 'cloth', l: 'leaves', n: 'none' }
function readPergola(text: string, walls: number): Pergola {
  const [, wall, at, w, d, height, cover, assumed] =
    /^p(\d\d?)-(\d{1,4})-(\d{3,4})-(\d{2,3})(?:\.h(\d{3}))?(?:\.([sfcln]))?(~?)$/.exec(text) ?? []
  check(wall && Number(wall) < walls)
  const pergola: Pergola = {
    ...{ wall: 'm' + wall, at: metric(at), w: metric(w), d: metric(d) },
    ...(height ? { height: metric(height) } : {}),
    ...(cover ? { cover: covers[cover] } : {}),
    ...(assumed ? { assumed: true } : {})
  }
  check(pergolaFits(pergola))
  return pergola
}
function readOpen(text: string, walls: number): OpenRooms {
  const [, wall, far, assumed] = /^h(\d\d?)-(\d{3,4})(~?)$/.exec(text) ?? []
  check(wall && Number(wall) < walls)
  return { wall: 'm' + wall, far: metric(far), ...(assumed ? { assumed: true } : {}) }
}
/** What stands against the house: the garage, the sunspace or a pergola. */
function readBeside(plan: Plan, section: string) {
  const count = plan.walls.length
  if (section[0] === 'v' && !plan.sunspace) plan.sunspace = readSunspace(section, count)
  else if (section[0] === 'p' && (plan.pergolas?.length ?? 0) < mostPergolas)
    (plan.pergolas ??= []).push(readPergola(section, count))
  else {
    check(section[0] === 'c' && !plan.garage)
    plan.garage = readGarage(section, count)
  }
}
/** The other kinds of glazing, each once and in the order of their letters. */
function readPanes(text: string): NonNullable<Plan['panes']> {
  const panes: Plan['panes'] = {}
  for (const item of text.slice(1).split('.')) {
    const key = item[0] as PaneKey
    check(paneKeys.includes(key) && !panes[key])
    const pane = readPane(key, item.slice(1))
    check(pane)
    panes[key] = pane
  }
  return panes
}
/** A section that comes before the openings. */
function readPart(plan: Plan, section: string) {
  if (section[0] === 'w' && plan.thick === undefined) {
    plan.thick = readThick(section)
    sound(plan)
  } else if (section[0] === 'u' && !plan.upper)
    plan.upper = { ...readUpper(section), ...(plan.thick === undefined ? {} : { thick: plan.thick }) }
  else if (section[0] === 'r' && plan.upper && !plan.lower) plan.lower = readLower(section)
  else if (section[0] === 'h' && !plan.open) plan.open = readOpen(section, (plan.upper ?? plan).walls.length)
  else if (section[0] === 'b' && plan.walls.every(({ soil }) => !soil)) readSoil(section, plan.walls)
  else if (section[0] === 'i' && plan.walls.every(({ u }) => !u)) readInsulation(section, plan.walls)
  else if (section[0] === 'j' && plan.upper?.walls.every(({ u }) => !u)) readInsulation(section, plan.upper.walls)
  else readBeside(plan, section)
}
/** Reads such a text. Throws when it is not the plan of a house that the page can calculate. */
export function readPlan(text: string): Plan {
  const [outline, ...sections] = text.split('_'),
    plan: Plan = { ...readRound(outline, [0, 0]), placed: [] },
    { x0, y0 } = boxOf(plan.pts)
  plan.pts = plan.pts.map(([a, b]) => [cm(a - x0), cm(b - y0)])
  sound(plan)
  for (const section of sections) {
    const level = levels.find(item => letters[item] === section[0])
    if (!level) {
      // Each once, and before the openings.
      check(!plan.placed.length)
      if (section[0] === 'k' && !plan.panes) plan.panes = readPanes(section)
      else readPart(plan, section)
      continue
    }
    check(!plan.placed.includes(level))
    plan.placed.push(level)
    const list = section.length > 1 ? section.slice(1).split('.') : [],
      floor = floorOf(plan, level)
    check(list.length <= mostOpenings)
    list.forEach((item, i) => floor.openings.push(readOpening(item, level, level[0] + i, floor.walls.length)))
  }
  check(
    [plan, ...(plan.upper ? [plan.upper] : [])].every(({ openings }) =>
      openings.every(({ pane }) => !pane || plan.panes?.[pane])
    )
  )
  // Which windows stand behind the one and under the other is known only once they have their places.
  check((!plan.sunspace && !plan.pergolas) || plan.placed.includes('ground'))
  return plan
}
