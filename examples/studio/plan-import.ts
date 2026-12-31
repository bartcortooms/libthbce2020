// A house drawn in Sweet Home 3D becomes a drawn plan of ours. Beside the plan comes what a visitor has to know of it: what was
// read, what was simplified, what could not be used, and what the file does not say. Nothing of ours stands among what was read.
import { fixed, L } from './i18n.ts'
import { limits, rounded as inSteps } from './own.ts'
import { garageFits, garageTrouble } from './plan-garage.ts'
import {
  along,
  areaOf,
  boxOf,
  cm,
  indexOf,
  innerOf,
  lengthOf,
  metres,
  mostWalls,
  outward,
  Refused,
  refuse,
  setThick,
  sound,
  thickFits,
  thickLimits,
  thickOf,
  wallM
} from './plan-house.ts'
import { readHome } from './plan-import-home.ts'
import {
  betweenM2,
  bodyOf,
  coveredSpaces,
  fieldsOf,
  joinM,
  leaning,
  slantedWalls,
  thickRound,
  turn
} from './plan-import-outline.ts'
import { above, against, asDrawn, courtM2, nearest, rounded, roundM, sizeOf } from './plan-import-fit.ts'
import { tellShape } from './plan-import-gbxml.ts'
import {
  askOnly,
  floorArea,
  isGarage,
  many,
  programOf,
  quoted,
  sortSpaces,
  squareMetres
} from './plan-import-spaces.ts'
import { homeXmlOf } from './plan-import-zip.ts'
import { addOpenings, cutAtCeiling } from './plan-import-openings.ts'
import { leastStep, leastUpperM2, upperTrouble } from './plan-upper.ts'
import type { Floor, Garage, Plan, XY } from './plan-house.ts'
import type { Home3D, HomeLevel, HomeWall } from './plan-import-home.ts'
import type { Body, Fields } from './plan-import-outline.ts'
import type { Change, Points } from './plan-import-fit.ts'
import type { Glass } from './plan-import-openings.ts'
import type { Doubt, ImportAnswers, Lists } from './plan-import-spaces.ts'

/** What the file says beside the plan. Lengths in metres, areas in m² and outside. */
export interface ImportFacts {
  storeys: 'one' | 'two' | 'slopes'
  ceiling: number
  /** Where the bottom of the plan looks, clockwise from the south. Nothing when the compass is as in a new file and the house stands straight. */
  front?: number
  /** How far the house was turned to stand straight, clockwise in degrees. */
  turned: number
  /** Each floor as it was drawn, and as the plan has it. */
  floors: { drawnM2: number; planM2: number; openings: Glass }[]
  /** The rooms as drawn, between the walls, when they fill the house. The page takes no more than the inside of the plan. */
  roomsM2?: number
  insideM2: number
  /** Closed spaces that may or may not be the house. A figure before they are answered can be wrong by them. */
  doubts: Doubt[]
}
export interface PlanImport extends Lists {
  plan: Plan
  facts: ImportFacts
}

/** A drawing that differs more than this from the nearest plan is refused. A choice of ours, and so are the next ones. */
const mostChange = 0.1
/** A wall on the ground floor up to this height bounds a terrace or a garden: a floor under 1.80 m is not habitable. */
const lowWall = 1.8
const isTall = ({ height }: HomeWall) => height > lowWall + 0.005
/** A floor lower than this is a basement. */
const underground = -1
/** The two floors of a house are at least this far apart. */
const storeyM = 1.8

const percent = (value: number) => fixed(Math.max(1, value * 100), 0)
const isAttic = (words: string) => /attic|grenier|comble|roof|toit/i.test(words)

// ---- The outline of a floor
interface Storey {
  level: HomeLevel
  fields: Fields
  body: Body
  /** The outline that the plan takes, on the sheet. */
  fit: Points
  change: Change
  /** The closed spaces of a garage that the plan names, and those that are outdoors. */
  garage: Set<number>
  outside: Set<number>
  doubts: Doubt[]
}
const closesEnough = (fields: Fields | undefined, leastM2: number) =>
  fields !== undefined && fields.areas.reduce((sum, area) => sum + area, 0) >= leastM2 * 0.7
function wallsFor(level: HomeLevel, ground: boolean, lists: Lists) {
  if (!ground) return level.walls
  const walls = level.walls.filter(isTall),
    low = level.walls.length - walls.length
  if (low)
    lists.unused.push(
      L(
        `${many(low, ['mur bas', 'murs bas'])} (${metres(lowWall)} m au plus).`,
        `${many(low, ['low wall', 'low walls'])} (${metres(lowWall)} m at most).`
      )
    )
  return walls
}
/** Why no closed house was found, with the gap that would close it. */
function open(level: HomeLevel, walls: readonly HomeWall[], lean: number, leastM2: number, { program }: Lists): never {
  if (closesEnough(fieldsOf(level.walls, lean), leastM2))
    return refuse(
      L(
        `Seuls des murs de ${metres(lowWall)} m au plus ferment cette maison : trop bas pour des pièces.`,
        `Only walls of ${metres(lowWall)} m at most close this house: too low for rooms.`
      )
    )
  const gap = [1, 2, 4].find(within => closesEnough(fieldsOf(walls, lean, [], within), leastM2))
  return refuse(
    gap
      ? L(
          `Les murs extérieurs ne ferment pas la maison : il reste un passage de plus de ${metres(joinM)} m. Fermez-le dans ${program.name} (une porte se pose sur un mur continu), puis ${program.save}.`,
          `The outer walls do not close the house: a gap of more than ${metres(joinM)} m is left. Close it in ${program.name} (a door goes on an unbroken wall), then ${program.save}.`
        )
      : L('Ce plan n’a pas de murs qui ferment une maison.', 'This plan has no walls that close a house.')
  )
}
function storeyOf(
  level: HomeLevel,
  name: string,
  lean: number,
  below: Points | undefined,
  lists: Lists,
  said: ImportAnswers
): Omit<Storey, 'fit' | 'change'> {
  const walls = wallsFor(level, !below, lists),
    leastM2 = below ? leastUpperM2 : 20,
    fields = fieldsOf(walls, lean, below ?? [])
  if (!fields && walls.length)
    return refuse(L('Ce plan est trop compliqué pour être lu.', 'This plan is too complicated to be read.'))
  if (!fields || !closesEnough(fields, leastM2)) return open(level, walls, lean, leastM2, lists)
  const sorted = sortSpaces(level, fields, lean, { name, key: below ? 'up' : 'down' }, lists, said.spaces),
    body = bodyOf(fields, new Set([...sorted.garage, ...sorted.outside]))
  if (!body || body.areaM2 < leastM2)
    return refuse(L('Trop peu de place est fermée par des murs.', 'Too little room is closed by walls.'))
  return { level, fields, body, ...sorted }
}
const cornerOf = (pts: Points): XY => {
  const { x0, y0 } = boxOf(pts)
  return [x0, y0]
}
/** Whether the page calculates an outline, by the rules of a plan that is drawn by hand. */
function works(pts: Points, thick: number, leastM2: number) {
  try {
    sound({ pts: rounded(pts, cornerOf(pts)), thick }, leastM2)
    return true
  } catch (error) {
    if (error instanceof Refused) return false
    throw error
  }
}
/** Gives a floor the outline that is nearest to it. */
function fitted(drawn: Omit<Storey, 'fit' | 'change'>, leastM2: number, most: number): Storey {
  const thick = houseThick(drawn),
    found = nearest(drawn.body, { works: pts => works(pts, thick, leastM2), thick, mostWalls: most })
  return { ...drawn, ...(found ?? refuse(L('Il resterait trop peu de place à l’intérieur.', 'Too little room would be left inside.'))) } // prettier-ignore
}
/** What the plan adds to a floor and takes from it, in words. */
function sizesOf({ change, body }: Storey) {
  const court = courtM2(body)
  return [
    ...(change.added >= 0.05
      ? [
          L(`${squareMetres(change.added)} ajoutés`, `${squareMetres(change.added)} added`) +
            (court >= 0.05 ? L(', cour fermée comprise', ', with the closed court') : '')
        ]
      : []),
    ...(change.removed >= 0.05
      ? [L(`${squareMetres(change.removed)} retirés`, `${squareMetres(change.removed)} taken away`)]
      : [])
  ].join(L(' et ', ' and '))
}
/** Refuses a floor that no plan comes near to. */
function near(storey: Storey, floor: string) {
  const { areaM2 } = storey.body,
    share = sizeOf(storey.change) / areaM2
  if (share > mostChange)
    refuse(
      L(
        `${floor} : la page calcule des murs à angle droit, ${mostWalls} au plus, et des ailes de 2 m au moins. Ce plan en est trop loin (${sizesOf(storey)}, soit ${percent(share)} % de ${squareMetres(areaM2)}).`,
        `${floor}: the page calculates walls at right angles, ${mostWalls} at most, and wings of 2 m at least. This plan is too far from that (${sizesOf(storey)}, or ${percent(share)}% of ${squareMetres(areaM2)}).`
      )
    )
}
/** Says what a floor lost and gained. */
function judge(storey: Storey, floor: string, lists: Lists) {
  const { body, change, fit, fields } = storey,
    { areaM2 } = body,
    planM2 = areaOf(fit),
    sizes = sizesOf(storey),
    { count: slanted } = slantedWalls(body),
    became =
      fit.length === 4
        ? L('un rectangle', 'a rectangle')
        : fit.length === 6
          ? L('un L', 'an L')
          : L(`${fit.length} murs à angle droit`, `${fit.length} walls at right angles`)
  if (sizeOf(change) >= 0.5)
    lists.short.push(L(`${floor} ramené à ${became} : ${sizes}.`, `${floor} made into ${became}: ${sizes}.`))
  if (slanted) {
    // Steps are longer than the slanted wall that they stand for, and lose more heat.
    const { drawn, plan } = roundM(body, fit),
      words =
        L(
          `${floor} : ${many(slanted, ['mur en biais ou courbe mis', 'murs en biais ou courbes mis'])} à angle droit.`,
          `${floor}: ${many(slanted, ['slanted or curved wall', 'slanted or curved walls'])} put at right angles.`
        ) +
        L(
          ` Tour de la maison : ${fixed(drawn, 1)} m dessinés, ${fixed(plan, 1)} m dans le plan.`,
          ` Way round the house: ${fixed(drawn, 1)} m as drawn, ${fixed(plan, 1)} m in the plan.`
        )
    lists.simplified.push(words)
    lists.short.push(words)
  }
  const drawn = squareMetres(areaM2)
  lists.read.push(L(`${floor} : ${drawn} dehors.`, `${floor}: ${drawn} outside.`))
  if (sizeOf(change) >= 0.1)
    lists.simplified.push(
      L(
        `${floor} ramené à ${became} : ${sizes}. Surface dessinée ${fixed(areaM2, 1)} m², reprise ${fixed(planM2, 1)} m².`,
        `${floor} made into ${became}: ${sizes}. Drawn area ${fixed(areaM2, 1)} m², taken over ${fixed(planM2, 1)} m².`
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
function leftOut({ level, fields, body, garage, outside }: Storey, lean: number, lists: Lists) {
  const names: string[] = []
  for (const { name, points, open } of level.rooms) {
    if (open || isGarage(name)) continue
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
  const apart = fields.areas.filter((area, i) => area > 2 && !body.spaces.has(i) && !garage.has(i) && !outside.has(i))
  if (apart.length)
    lists.unused.push(
      L(
        `${many(apart.length, ['partie fermée séparée', 'parties fermées séparées'])} de la maison (${squareMetres(apart.reduce((sum, area) => sum + area, 0))}).`,
        `${many(apart.length, ['closed part', 'closed parts'])} separate from the house (${squareMetres(apart.reduce((sum, area) => sum + area, 0))}).`
      )
    )
}

// ---- The upper floor on the ground floor
/** A wall that stands as it was drawn is known. One that was simplified stays assumed. */
const floorFrom = (body: Body, fit: Points, origin: XY): Floor => {
  const sure = asDrawn(body, fit)
  return {
    pts: rounded(fit, origin),
    walls: sure.map((given, i) => ({ id: 'm' + i, ...(given ? { given } : {}) })),
    openings: []
  }
}
const sameFit = (one: Points, other: Points) =>
  JSON.stringify(rounded(one, [0, 0])) === JSON.stringify(rounded(other, [0, 0]))
/** Adds the upper floor to the plan. One like the ground floor needs no outline of its own. */
function addUpper(plan: Plan, ground: Storey, upper: Storey, origin: XY, lists: Lists) {
  const measure = against(upper.body),
    drawn = upper.fit,
    { pts, moved } = above(drawn, ground.fit, leastStep(plan)),
    floorAt = (fit: Points): Floor => ({
      ...floorFrom(upper.body, fit, origin),
      ...(plan.thick === undefined ? {} : { thick: plan.thick })
    }),
    trouble = (fit: Points) => (sameFit(fit, ground.fit) ? undefined : upperTrouble({ ...plan, upper: floorAt(fit) })),
    stands = (fit: Points) => works(fit, thickOf(plan), leastUpperM2) && !trouble(fit)
  let fit = pts
  if (!stands(pts)) {
    const axis = (k: 0 | 1) => [...new Set(ground.fit.map(point => point[k]))],
      found = nearest(upper.body, { works: stands, thick: thickOf(plan), from: pts, lines: [axis(0), axis(1)] })
    if (!found || sizeOf(found.change) > mostChange * upper.body.areaM2)
      refuse(
        (trouble(pts) ?? L('L’étage ne se pose pas sur le rez-de-chaussée.', 'The upper floor does not stand on the ground floor.')) +
          (ground.garage.size ? ' ' + L('Le garage n’est pas compté dans la maison.', 'The garage is not counted in the house.') : '')
      ) // prettier-ignore
    else ({ fit } = found)
  }
  Object.assign(upper, { fit, change: measure(fit) })
  if (!sameFit(fit, ground.fit)) plan.upper = floorAt(fit)
  if (moved > 0.02 || !sameFit(fit, pts))
    lists.simplified.push(
      L(
        'Les murs de l’étage sont mis à l’aplomb de ceux du bas.',
        'The walls of the upper floor are put right above those below.'
      ) + (moved > 0.02 ? L(` Écart : ${metres(moved)} m.`, ` Moved by ${metres(moved)} m.`) : '')
    )
}
/** Says how much floor there is between the outer walls, when the plan has more or less of it than the drawing. */
function tellInside(storeys: readonly Storey[], insideM2: number, lists: Lists) {
  const drawnM2 = storeys.reduce((sum, { body }) => sum + betweenM2(body), 0),
    share = (insideM2 - drawnM2) / drawnM2
  if (Math.abs(share) <= 0.01) return
  const [sign, by] = [share < 0 ? '−' : '+', fixed(Math.abs(share) * 100, 1)],
    words = L(
      `Surface entre les murs extérieurs : ${fixed(drawnM2, 1)} m² dans le fichier, ${fixed(insideM2, 1)} m² dans le plan (${sign}${by} %).`,
      `Area between the outer walls: ${fixed(drawnM2, 1)} m² in the file, ${fixed(insideM2, 1)} m² in the plan (${sign}${by}%).`
    )
  lists.short.push(words)
  lists.simplified.push(words)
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
function addGarage(
  plan: Plan,
  storey: Storey,
  origin: XY,
  ceiling: number,
  { two, named, hinted }: { two: boolean; named: boolean; hinted: boolean },
  lists: Lists
) {
  if (!storey.garage.size) {
    if (!named && hinted) {
      lists.questions.push({ kind: 'garage', drawn: false })
      lists.ask.push(
        L(
          'Aucune pièce ne s’appelle « garage ». Y a-t-il un garage ou un autre local non chauffé dans ces murs ?',
          'No room is named “garage”. Is there a garage or another unheated space within these walls?'
        )
      )
    }
    return
  }
  const box = garageBox(storey, origin),
    thick = thickRound(storey.body, storey.garage) ?? thicknesses(storey)[0]?.[0] ?? 0.2,
    overlap = ({ wall, at, w }: Garage) => Math.min(at + w, lengthOf(plan, indexOf(plan, wall))) - Math.max(0, at),
    works = (garage: Garage) => garageFits(garage) && !garageTrouble({ ...plan, garage }, () => false, ceiling, two),
    [garage] = plan.pts
      .flatMap((_, i) => garageOn(plan, i, box, thick).filter(works).slice(0, 1))
      .sort((a, b) => overlap(b) - overlap(a)),
    drawn = [...storey.garage].reduce((sum, space) => sum + storey.fields.areas[space], 0)
  if (!garage) {
    const words = L(
      `Garage de ${squareMetres(drawn)} : il n’est pas compté dans la maison, et la page ne calcule pas un garage de cette place ou de cette taille.`,
      `Garage of ${squareMetres(drawn)}: it is not counted in the house, and the page does not calculate a garage of this place or size.`
    )
    lists.unused.push(words)
    lists.short.push(words)
    return
  }
  lists.questions.push({ kind: 'garage', drawn: true })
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
/** How thick the outer walls are drawn, by the length of each: the usual one first. */
function thicknesses({ fields: { xs, ys, wall }, body: { holds } }: Pick<Storey, 'fields' | 'body'>) {
  const found = new Map<number, number>(),
    wide = xs.length - 1
  wall.forEach((thick, k) => {
    if (!thick || !holds[k]) return
    const [i, j] = [k % wide, Math.floor(k / wide)],
      open = (to: number) => Number(!holds[to]),
      long = (open(k - 1) + open(k + 1)) * (ys[j + 1] - ys[j]) + (open(k - wide) + open(k + wide)) * (xs[i + 1] - xs[i])
    if (long) found.set(cm(thick), (found.get(cm(thick)) ?? 0) + long)
  })
  const whole = [...found.values()].reduce((sum, long) => sum + long, 0)
  // What is left of a corner or of the end of a wall is none of them.
  return [...found].filter(([, long]) => long > whole / 20).sort((a, b) => b[1] - a[1])
}
/** The thickness that the plan will have. */
function houseThick(storey: Pick<Storey, 'fields' | 'body' | 'level'>) {
  const [[usual] = [wallM]] = thicknesses(storey)
  return thickFits(usual) && !isGuessed(storey.level, usual) ? usual : wallM
}
const isGuessed = ({ walls }: HomeLevel, usual: number | undefined) =>
  walls.some(({ guessed, thick }) => guessed && cm(thick) === usual)
/** Gives the plan the thickness of the drawn walls. One that no outer wall of a house has stays assumed. */
function giveThickness(plan: Plan, storey: Storey, lists: Lists) {
  const all = thicknesses(storey).map(([thick]) => thick),
    [usual] = all,
    guessed = isGuessed(storey.level, usual),
    words = (thick: number) => fixed(thick * 100, 0) + ' cm'
  if (usual === undefined) return
  if (guessed)
    return askOnly(
      lists,
      L(
        `Le fichier ne donne pas l’épaisseur des murs extérieurs : ${words(wallM)} supposés.`,
        `The file does not give the thickness of the outer walls: ${words(wallM)} assumed.`
      )
    )
  if (!thickFits(usual)) {
    lists.short.push(
      L(
        `Murs extérieurs dessinés à ${words(usual)} : ${words(wallM)} supposés.`,
        `Outer walls drawn ${words(usual)} thick: ${words(wallM)} assumed.`
      )
    )
    return void lists.simplified.push(
      L(
        `Murs extérieurs dessinés à ${words(usual)}, ce qui n’est pas un mur de maison (${thickLimits[0] * 100} à ${thickLimits[1] * 100} cm) : ${words(wallM)} supposés, pris sur l’intérieur.`,
        `Outer walls drawn ${words(usual)} thick, which is no wall of a house (${thickLimits[0] * 100} to ${thickLimits[1] * 100} cm): ${words(wallM)} assumed, taken from the inside.`
      )
    )
  }
  setThick(plan, usual)
  lists.read.push(L(`Murs extérieurs : ${words(usual)}.`, `Outer walls: ${words(usual)}.`))
  const [thin, stout] = [Math.min(...all), Math.max(...all)]
  if (stout - thin <= 0.03) return
  const differ = L(
    `Murs extérieurs de ${words(thin)} à ${words(stout)} : ${words(usual)} pour tous, l’épaisseur la plus courante.`,
    `Outer walls of ${words(thin)} to ${words(stout)}: ${words(usual)} for all, the most common thickness.`
  )
  lists.simplified.push(differ)
  lists.short.push(differ)
}
/** The area of the drawn rooms. Nothing when part of the house has no room, or when parts are too low to count. */
function roomsOf(storeys: readonly Storey[], lean: number, insideM2: number, lists: Lists) {
  const all = storeys.map(({ level, fields, body }) => floorArea(level, fields, lean, body.spaces)),
    sum = all.reduce((total, { roomsM2 }) => total + roomsM2, 0),
    low = storeys.slice(1).some(({ level }) => isLow(level))
  if (low || all.some(({ betweenM2, roomsM2 }) => roomsM2 < betweenM2 * 0.9)) {
    askOnly(
      lists,
      L(
        'Quelle est la surface habitable ? Les pièces dessinées ne la donnent pas.',
        'What is the habitable area? The drawn rooms do not give it.'
      )
    )
    return
  }
  lists.read.push(
    L(
      `Pièces dessinées : ${fixed(sum, 1)} m² entre les murs, escaliers compris.`,
      `Drawn rooms: ${fixed(sum, 1)} m² between the walls, stairs included.`
    )
  )
  if (sum > insideM2)
    lists.simplified.push(
      L(
        `Le plan n’a que ${fixed(insideM2, 1)} m² entre ses murs : la page ne prend pas plus comme surface habitable.`,
        `The plan has only ${fixed(insideM2, 1)} m² between its walls: the page takes no more as the habitable area.`
      )
    )
  return sum
}
/** The height of most outer walls: the one of the level stays as in a new file when only the walls were changed. */
function drawnHeight({ level }: Storey, upper: HomeLevel | undefined) {
  if (level.ceiling !== undefined) return level.ceiling
  const found = new Map<number, number>()
  for (const wall of level.walls) {
    const { line, height, slanted } = wall
    if (slanted || !isTall(wall)) continue
    const long = line.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i][0], y - line[i][1]), 0)
    found.set(cm(height), (found.get(cm(height)) ?? 0) + long)
  }
  const most = [...found].sort((a, b) => b[1] - a[1])[0]?.[0] ?? level.height
  // A wall that goes on past the floor above says nothing of the ceiling under it.
  return upper && most > upper.elevation - level.elevation ? level.height : most
}
function ceilingOf(ground: Storey, upper: HomeLevel | undefined, name: string, lists: Lists) {
  const height = drawnHeight(ground, upper),
    near = inSteps('ceiling', height)
  if (Math.abs(near - height) > 0.06)
    refuse(
      L(
        `La page calcule des pièces de ${metres(limits.ceiling[0])} à ${metres(limits.ceiling[1])} m de haut, et ce plan en a de ${metres(height)} m.`,
        `The page calculates rooms ${metres(limits.ceiling[0])} to ${metres(limits.ceiling[1])} m high, and this plan has them ${metres(height)} m high.`
      )
    )
  lists.read.push(L(`${name} : hauteur ${metres(height)} m.`, `${name}: height ${metres(height)} m.`))
  return near
}
function frontOf({ north, shape }: Home3D, lean: number, lists: Lists) {
  const front = (((Math.round((-lean - north) / 5) * 5) % 360) + 360) % 360
  if (north < 0.05 || north > 359.95) {
    lists.ask.push(
      shape
        ? L(
            'Le fichier a le nord en haut, ou ne le donne pas. Des programmes l’écrivent aussi quand personne ne l’a réglé. Est-ce juste ?',
            'The file has north at the top, or does not give it. Programs also write that when nobody has set it. Is that right?'
          )
        : L(
            'La boussole est comme dans un fichier neuf : le nord en haut. Est-ce juste ?',
            'The compass is as in a new file: north at the top. Is that right?'
          )
    )
    // Someone who draws a house askew on the sheet has its orientation in mind.
    return Math.abs(lean) > 0.3 ? front : undefined
  }
  lists.read.push(
    L(
      `Boussole : le nord est à ${fixed(north, 0)}° du haut de la feuille, dans le sens horaire. Orientation prise à 5° près.`,
      `Compass: north is ${fixed(north, 0)}° clockwise from the top of the sheet. Orientation taken to the nearest 5°.`
    )
  )
  return front
}
const isLow = ({ walls, sloped }: HomeLevel) => Boolean(sloped) || walls.some(wall => wall.slanted || !isTall(wall))
/** The floor of the house on the ground, and the one above it. */
function chosen(home: Home3D, lean: number, lists: Lists) {
  const drawn = home.levels.filter(({ walls }) => walls.length),
    above = drawn.filter(({ elevation }) => elevation >= underground),
    closes = (walls: readonly HomeWall[], leastM2: number) => closesEnough(fieldsOf(walls, lean), leastM2),
    // Low walls under the ground floor are foundations or a crawl space.
    ground = above.find(level => closes(level.walls.filter(isTall), 20)) ?? above[0]
  if (!ground) return refuse(L('Ce plan n’a pas de murs au-dessus du sol.', 'This plan has no walls above the ground.'))
  // Low walls without a room, a door or a window only carry the roof.
  const lived = above.filter(
      level =>
        level.elevation >= ground.elevation + storeyM &&
        (level.rooms.length + level.openings.length > 0 || level.walls.some(wall => isTall(wall) && !wall.slanted)) &&
        closes(level.walls, leastUpperM2)
    ),
    [upper, ...more] = lived,
    attic = (level: HomeLevel) => isAttic([level.name, ...level.rooms.map(({ name }) => name)].join(' ')),
    third = more.find(level => !attic(level)),
    named = (levels: readonly HomeLevel[]) => quoted(levels.map(({ name }) => name || L('sans nom', 'unnamed')))
  if (third)
    refuse(
      L(
        `La page calcule un rez-de-chaussée et un étage, et ce plan a encore des pièces plus haut (${named([third])}).`,
        `The page calculates a ground floor and one upper floor, and this plan has rooms above those (${named([third])}).`
      )
    )
  const rest = home.levels.filter(level => level !== ground && level !== upper && level.walls.length + level.openings.length + level.rooms.length > 0) // prettier-ignore
  if (rest.length) lists.unused.push(L(`Niveaux laissés : ${named(rest)}.`, `Levels left out: ${named(rest)}.`))
  const rooms = rest.filter(level => level.rooms.length && level.walls.length)
  if (rooms.length)
    lists.short.push(
      L(`${named(rooms)} : laissé de côté, avec ses pièces.`, `${named(rooms)}: left out, with its rooms.`)
    )
  if (rooms.length)
    lists.ask.push(
      L(
        `${named(rooms)} : des pièces y sont dessinées. Sont-elles chauffées ? Le plan les laisse de côté.`,
        `${named(rooms)}: rooms are drawn there. Are they heated? The plan leaves them out.`
      )
    )
  return { ground, upper }
}
function askTheRest(upper: HomeLevel | undefined, home: Home3D, lists: Lists, slopes?: boolean) {
  if (upper && isLow(upper)) lists.questions.push({ kind: 'slopes' })
  if (upper && isLow(upper) && slopes === undefined)
    lists.ask.push(
      L(
        'L’étage a des murs bas ou touche un toit en pente. Est-ce un étage sous les pentes du toit ?',
        'The upper floor has low walls or meets a sloping roof. Is it a floor under the slopes of the roof?'
      )
    )
  lists.ask.push(
    L(
      'Quel côté est la façade avant ? Le bas de la feuille est pris pour l’avant.',
      'Which side is the front? The bottom of the sheet is taken for the front.'
    )
  )
  askOnly(
    lists,
    home.shape
      ? L(
          'La page ne prend que la forme de ce fichier. L’isolation, les vitrages, les volets et les équipements restent supposés, même si le fichier donne des valeurs U.',
          'The page takes only the shape from this file. The insulation, the glazing, the shutters and the equipment stay assumed, even if the file gives U-values.'
        )
      : L(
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

/** Rooms under the slopes cover the whole of a rectangle, or the page does not calculate them. */
function underSlopes(ground: Storey, upper: Storey) {
  const change = against(upper.body)(ground.fit)
  if ([ground, { ...upper, change }].some(storey => sizeOf(storey.change) > mostChange * storey.body.areaM2))
    refuse(
      L(
        'Avec des chambres sous les pentes, la page calcule un rectangle seulement, sous un toit entier.',
        'With rooms under the slopes the page calculates a rectangle only, under one whole roof.'
      )
    )
  Object.assign(upper, { fit: ground.fit, change })
}

/** The plan of the house in a `Home.xml`. Throws `Refused`, with the reason in words. */
export const planOfHome = (xml: string, said?: ImportAnswers) => planOfDrawing(readHome(xml), said)
/** The same from what was read of the file. That stays as it is. */
export function planOfDrawing(drawing: Home3D, said: ImportAnswers = {}): PlanImport {
  const home = structuredClone(drawing),
    program = programOf(drawing),
    lists: Lists = { program, read: [], simplified: [], unused: [], ask: [], short: [], questions: [], rest: [] },
    lean = leaning(home.levels.flatMap(({ walls }) => walls)),
    levels = chosen(home, lean, lists),
    [down, up] = [L('Rez-de-chaussée', 'Ground floor'), L('Étage', 'Upper floor')],
    under = Boolean(levels.upper && said.slopes),
    most = under ? 4 : mostWalls,
    ground = fitted(storeyOf(levels.ground, down, lean, undefined, lists, said), 20, most)
  if (!under) near(ground, down)
  judge(ground, down, lists)
  leftOut(ground, lean, lists)
  const origin = cornerOf(ground.fit),
    plan: Plan = { ...floorFrom(ground.body, ground.fit, origin), placed: [] }
  giveThickness(plan, ground, lists)
  sound(plan)
  const ceiling = ceilingOf(ground, levels.upper, down, lists),
    upper = levels.upper && fitted(storeyOf(levels.upper, up, lean, ground.fit, lists, said), leastUpperM2, most),
    storeys = [ground, ...(upper ? [upper] : [])]
  if (upper) {
    if (under) underSlopes(ground, upper)
    else {
      near(upper, up)
      addUpper(plan, ground, upper, origin, lists)
    }
    judge(upper, up, lists)
    leftOut(upper, lean, lists)
  }
  if (Math.abs(lean) > 0.3)
    lists.simplified.push(
      L(
        `Maison dessinée de biais : tournée de ${fixed(Math.abs(lean), 1)}°, et l’orientation avec elle.`,
        `House drawn askew: turned by ${fixed(Math.abs(lean), 1)}°, and its orientation with it.`
      )
    )
  const insideM2 = areaOf(innerOf(plan)) + (upper ? areaOf(innerOf(plan.upper ?? plan)) : 0),
    roomsM2 = roomsOf(storeys, lean, insideM2, lists),
    named = home.levels.some(({ rooms }) => rooms.some(({ name }) => isGarage(name))),
    // Only what the file shows is a reason to ask for a garage: its door, or a space or a room without a name.
    hinted =
      levels.ground.openings.some(({ words }) => isGarage(words)) ||
      levels.ground.rooms.some(({ name }) => !name.trim()) ||
      lists.questions.some(({ kind }) => kind === 'space' || kind === 'whole')
  tellInside(storeys, insideM2, lists)
  addGarage(plan, ground, origin, ceiling, { two: Boolean(upper), named, hinted }, lists)
  cutAtCeiling(levels.ground, levels.upper, ceiling, lists)
  const glass = storeys.map((storey, i) =>
      addOpenings(
        plan,
        storey,
        { level: i ? (under ? 'slopes' : 'two') : 'ground', name: i ? up : down, lean, origin, ceiling },
        lists
      )
    ),
    front = frontOf(home, lean, lists)
  askTheRest(levels.upper, home, lists, said.slopes)
  tellShape(home, storeys.map(({ level }, i) => ({ level, name: i ? up : down })), lists) // prettier-ignore
  return {
    plan,
    facts: {
      ...{ storeys: under ? 'slopes' : upper ? 'two' : 'one', ceiling, turned: lean, insideM2 },
      ...(front === undefined ? {} : { front }),
      ...(roomsM2 === undefined ? {} : { roomsM2 }),
      floors: storeys.map(({ body, fit }, i) => ({
        ...{ drawnM2: body.areaM2, planM2: areaOf(fit) },
        openings: glass[i]
      })),
      doubts: storeys.flatMap(({ doubts }) => doubts)
    },
    ...lists
  }
}
/** The plan of the house in an .sh3d file. Rejects with `Refused`, with the reason in words. */
export async function importSweetHome3D(bytes: Uint8Array): Promise<PlanImport> {
  return planOfHome(await homeXmlOf(bytes))
}
export { Refused }
