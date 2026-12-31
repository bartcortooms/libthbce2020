// The doors and windows of a drawn floor, on the walls of its plan.
import { fixed, L } from './i18n.ts'
import { along, cm, lengthOf, outward, reach, thickOf } from './plan-house.ts'
import { turn } from './plan-import-outline.ts'
import { askOnly, isDoor, isGarage, isGlazed, many, sidesOf } from './plan-import-spaces.ts'
import { trouble } from './plan-openings.ts'
import type { Floor, Level, Opening, OpeningKind, Plan, XY } from './plan-house.ts'
import type { HomeLevel, HomeOpening } from './plan-import-home.ts'
import type { Body } from './plan-import-outline.ts'
import type { Lists } from './plan-import-spaces.ts'

interface Drawn {
  level: HomeLevel
  body: Body
}
/** As many as a link holds. */
const mostOpenings = 60
/** The most that two openings side by side can overlap, in metres. A choice of ours. */
const overlapM = 0.15
const isShaped = (words: string) => /round|triang|rond|cintr|\barch/i.test(words)
/** A bare frame, which can stand round a door. */
const isFrame = (words: string) => /frame|embrasure|encadrement/i.test(words)

/**
 * Cuts what is higher than the ceiling. A window over two storeys goes on upstairs: the file has it on the lower level only.
 */
export function cutAtCeiling(ground: HomeLevel, upper: HomeLevel | undefined, ceiling: number, lists: Lists) {
  let [cut, onward, lostM2] = [0, 0, 0]
  for (const level of upper ? [ground, upper] : [ground])
    for (const opening of [...level.openings]) {
      const top = opening.sill + opening.h
      if (top <= ceiling + 0.005 || opening.sill > ceiling - 0.3 || isGarage(opening.words)) continue
      const rest = upper && level === ground ? top - (upper.elevation - ground.elevation) : 0
      cut++
      lostM2 += opening.w * (top - ceiling - Math.max(0, rest))
      if (rest >= 0.3) {
        onward++
        upper!.openings.push({ ...opening, h: rest, sill: 0 })
      }
      opening.h = ceiling - opening.sill
    }
  if (cut)
    lists.simplified.push(
      L(
        `${many(cut, ['ouverture dépasse', 'ouvertures dépassent'])} du plafond et ${cut > 1 ? 'sont coupées' : 'est coupée'} : ${fixed(lostM2, 1)} m² en moins${onward ? `, ${onward} reprises aussi à l’étage` : ''}.`,
        `${many(cut, ['opening goes', 'openings go'])} past the ceiling and ${cut > 1 ? 'are' : 'is'} cut: ${fixed(lostM2, 1)} m² less${onward ? `, ${onward} taken on upstairs too` : ''}.`
      )
    )
}
/** What the openings of a floor lost. */
export interface Glass {
  /** Doors and windows that lead out of the heated house, in the file and in the plan. */
  drawn: number
  read: number
  drawnM2: number
  readM2: number
}
interface Counts {
  inner: number
  outside: number
  loose: number
  moved: number
  turned: number
  shaped: number
  garage: number
  trimmed: number
  /** Glazed walls that ended in the thickness of the next wall, and what they lost. */
  narrowed: number
  narrowedM2: number
}
const kindOf = ({ words, sill, h }: HomeOpening): OpeningKind => {
  if (sill < 0.25 && isDoor(words) && !isGlazed(words)) return 'door'
  return sill < 0.25 && h >= 1.8 ? 'bay' : 'window'
}
/** Which way is out of the house at an opening, or why it does not lead out. */
function wayOut({ body, level }: Drawn, opening: HomeOpening, lean: number): XY | 'inner' | 'outside' | 'loose' {
  const sides = sidesOf(body.fields, level.walls, opening, lean)
  if (!sides) return 'loose'
  const [one, other] = [sides.one, sides.other].map(k => k >= 0 && body.holds[k] === 1),
    [x, y] = sides.way
  if (one === other) return one ? 'inner' : 'outside'
  return one ? [-x, -y] : [x, y]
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
/** Two frames drawn a little over each other stand side by side: the second one gives way. */
function besideOthers(floor: Floor, opening: Opening) {
  let trimmed = false
  for (const other of floor.openings) {
    if (other.wall !== opening.wall || other.level !== opening.level) continue
    const before = other.at + other.w - opening.at,
      after = opening.at + opening.w - other.at
    if (before > 0 && before <= overlapM) {
      opening.at = cm(opening.at + before)
      opening.w = cm(opening.w - before)
      trimmed ||= before > 0.02
    } else if (after > 0 && after <= overlapM) {
      opening.w = cm(opening.w - after)
      trimmed ||= after > 0.02
    }
  }
  return trimmed
}
/** How wide an opening can be between the ends of its wall, and where it begins. */
function widthOn({ w, held }: HomeOpening, on: number, from: number, to: number) {
  if (!held) return { w: cm(w), wanted: on - cm(w) / 2 }
  const begin = Math.max(from, cm(on - w / 2)),
    end = Math.min(to, cm(on + w / 2))
  return { w: cm(Math.max(0, end - begin)), wanted: begin }
}
/** Puts one opening on the plan, or says in which count it goes. */
function putOpening(
  floor: Floor,
  drawn: HomeOpening,
  { out, at, level, ceiling }: { out: XY; at: XY; level: Level; ceiling: number },
  counts: Counts
): string | undefined {
  const kind = kindOf(drawn),
    wall = planWall(floor, at, out)
  if (!wall) return L('Loin des murs simplifiés.', 'Far from the simplified walls.')
  if (kind === 'door' && level !== 'ground')
    return L(
      'Porte pleine à l’étage : la page n’en calcule pas.',
      'Solid door upstairs: the page does not calculate one.'
    )
  const [from, to] = reach(floor, wall.i),
    [h, sill] = [cm(drawn.h), cm(Math.max(0, drawn.sill))],
    { w, wanted } = widthOn(drawn, wall.on, from, to),
    opening: Opening = {
      ...{ id: level[0] + floor.openings.length, wall: floor.walls[wall.i].id, level, kind },
      ...{ at: cm(Math.max(from, Math.min(wanted, to - w))), w, h, sill }
    },
    off = Math.abs(opening.at - wanted)
  if (w < 0.3 || w > 8 || h < 0.3 || h > 4)
    return L('Dimensions hors de ce que la page prend.', 'A size that the page does not take.')
  if (off > 0.5) return L('Dépasse du mur simplifié.', 'Goes past the simplified wall.')
  if (besideOthers(floor, opening)) counts.trimmed++
  const why = trouble(floor, opening, { ceiling, pitch: 45, knee: 1, thick: thickOf(floor) })
  if (why) return why
  floor.openings.push(opening)
  if (off > 0.02) counts.moved++
  if (drawn.w - w > 0.02) {
    counts.narrowed++
    counts.narrowedM2 += (drawn.w - w) * h
  }
  if (wall.turned) counts.turned++
  if (isShaped(drawn.words)) counts.shaped++
  return
}
function tell(
  floorName: string,
  openings: readonly Opening[],
  counts: Counts,
  refused: Map<string, { count: number; areaM2: number }>,
  lists: Lists
) {
  const count = (kind: OpeningKind) => openings.filter(opening => opening.kind === kind).length,
    [windows, bays, doors] = [count('window'), count('bay'), count('door')],
    kinds = [
      ...(windows ? [many(windows, [L('fenêtre', 'window'), L('fenêtres', 'windows')])] : []),
      ...(bays + doors
        ? [many(bays + doors, [L('porte ou baie', 'door or bay'), L('portes ou baies', 'doors or bays')])]
        : [])
    ].join(', ')
  if (kinds) lists.read.push(L(`${floorName} : ${kinds}.`, `${floorName}: ${kinds}.`))
  // Sweet Home 3D says that it is a door, not what it is made of. gbXML tells windows and doors apart, so only doors are asked.
  const guess = [
    ...(doors ? [L(`${doors} pour ${doors > 1 ? 'pleines' : 'pleine'}`, `${doors} for solid`)] : []),
    ...(bays ? [L(`${bays} pour ${bays > 1 ? 'vitrées' : 'vitrée'}`, `${bays} for glazed`)] : [])
  ].join(L(' et ', ' and '))
  if (lists.program.typed) {
    if (doors)
      askOnly(
        lists,
        L(
          `${floorName} : ${many(doors, ['porte supposée pleine', 'portes supposées pleines'])}. Est-ce juste ?`,
          `${floorName}: ${many(doors, ['door', 'doors'])} assumed to be solid. Is that right?`
        )
      )
  } else if (guess)
    askOnly(
      lists,
      L(
        `${floorName} : portes supposées d’après leur nom, ${guess}. Est-ce juste ?`,
        `${floorName}: doors assumed by their names, ${guess}. Is that right?`
      )
    )
  const say = (list: string[], count: number, fr: [string, string], en: [string, string]) => {
    if (count) list.push(L(`${floorName} : ${many(count, fr)}.`, `${floorName}: ${many(count, en)}.`))
  }
  say(lists.simplified, counts.moved, ['ouverture décalée de 0,50 m au plus, hors de l’angle', 'ouvertures décalées de 0,50 m au plus, hors de l’angle'], ['opening moved by 0.50 m at most, out of the corner', 'openings moved by 0.50 m at most, out of the corner']) // prettier-ignore
  if (counts.narrowed)
    lists.simplified.push(
      L(
        `${floorName} : ${many(counts.narrowed, ['vitrage rétréci', 'vitrages rétrécis'])} à l’angle, de l’épaisseur du mur voisin : ${fixed(counts.narrowedM2, 1)} m² en moins.`,
        `${floorName}: ${many(counts.narrowed, ['glazed part', 'glazed parts'])} made narrower at the corner, by the thickness of the next wall: ${fixed(counts.narrowedM2, 1)} m² less.`
      )
    )
  say(lists.simplified, counts.trimmed, ['ouverture rétrécie, parce qu’elle en chevauchait une autre', 'ouvertures rétrécies, parce qu’elles en chevauchaient une autre'], ['opening made narrower, because it overlapped another', 'openings made narrower, because they overlapped another']) // prettier-ignore
  say(lists.simplified, counts.turned, ['ouverture d’un mur en biais ou courbe, mise sur un mur droit', 'ouvertures de murs en biais ou courbes, mises sur un mur droit'], ['opening of a slanted or curved wall, put on a straight one', 'openings of slanted or curved walls, put on a straight one']) // prettier-ignore
  say(lists.simplified, counts.shaped, ['ouverture ronde ou triangulaire, comptée comme un rectangle', 'ouvertures rondes ou triangulaires, comptées comme des rectangles'], ['round or triangular opening, counted as a rectangle', 'round or triangular openings, counted as rectangles']) // prettier-ignore
  say(lists.unused, counts.inner, ['porte ou fenêtre intérieure', 'portes ou fenêtres intérieures'], ['inner door or window', 'inner doors or windows']) // prettier-ignore
  say(lists.unused, counts.garage, ['porte de garage', 'portes de garage'], ['garage door', 'garage doors'])
  say(lists.unused, counts.outside, ['ouverture hors de la maison', 'ouvertures hors de la maison'], ['opening outside the house', 'openings outside the house']) // prettier-ignore
  say(lists.unused, counts.loose, ['ouverture qui n’est dans aucun mur (une fenêtre de toit, peut-être)', 'ouvertures qui ne sont dans aucun mur (des fenêtres de toit, peut-être)'], ['opening that is in no wall (a roof window, perhaps)', 'openings that are in no wall (roof windows, perhaps)']) // prettier-ignore
  const [lost, lostM2] = [...refused.values()].reduce(([n, m2], { count, areaM2 }) => [n + count, m2 + areaM2], [0, 0])
  if (lost)
    lists.short.push(
      L(
        `${floorName} : ${many(lost, ['ouverture laissée', 'ouvertures laissées'])} de côté (${fixed(lostM2, 1)} m²).`,
        `${floorName}: ${many(lost, ['opening', 'openings'])} left out (${fixed(lostM2, 1)} m²).`
      )
    )
  for (const [why, { count, areaM2 }] of refused)
    lists.unused.push(
      L(
        `${floorName} : ${many(count, ['ouverture laissée', 'ouvertures laissées'])} (${fixed(areaM2, 1)} m²). ${why}`,
        `${floorName}: ${many(count, ['opening', 'openings'])} left out (${fixed(areaM2, 1)} m²). ${why}`
      )
    )
}
export function addOpenings(
  plan: Plan,
  storey: Drawn,
  { level, name, lean, origin, ceiling }: { level: Level; name: string; lean: number; origin: XY; ceiling: number }, // prettier-ignore
  lists: Lists
): Glass {
  const floor = (level === 'two' && plan.upper) || plan,
    counts: Counts = {
      inner: 0,
      outside: 0,
      loose: 0,
      moved: 0,
      turned: 0,
      shaped: 0,
      garage: 0,
      trimmed: 0,
      narrowed: 0,
      narrowedM2: 0
    },
    glass: Glass = { drawn: 0, read: 0, drawnM2: 0, readM2: 0 },
    refused = new Map<string, { count: number; areaM2: number }>(),
    before = new Set(floor.openings)
  for (const drawn of storey.level.openings.toSorted((a, b) => Number(isFrame(a.words)) - Number(isFrame(b.words)))) {
    const out = wayOut(storey, drawn, lean)
    if (typeof out === 'string') counts[isGarage(drawn.words) ? 'garage' : out]++
    else if (isGarage(drawn.words)) counts.garage++
    else {
      const [x, y] = turn(drawn.at, -lean),
        why =
          floor.openings.length - before.size >= mostOpenings
            ? L(`Au-delà de ${mostOpenings}.`, `More than ${mostOpenings}.`)
            : putOpening(floor, drawn, { out, at: [x - origin[0], y - origin[1]], level, ceiling }, counts)
      glass.drawn++
      glass.drawnM2 += drawn.w * drawn.h
      if (!why) continue
      const { count, areaM2 } = refused.get(why) ?? { count: 0, areaM2: 0 }
      refused.set(why, { count: count + 1, areaM2: areaM2 + drawn.w * drawn.h })
    }
  }
  const made = floor.openings.filter(opening => !before.has(opening))
  tell(name, made, counts, refused, lists)
  // Without any, the windows stay assumed: a plan that shows none is not a house without windows.
  if (made.length) plan.placed.push(level)
  else {
    lists.ask.push(L(`${name} : aucune fenêtre lue. Où sont-elles ?`, `${name}: no window was read. Where are they?`))
    lists.short.push(
      L(`${name} : aucune fenêtre lue, elles sont supposées.`, `${name}: no window was read, they are assumed.`)
    )
  }
  glass.read = made.length
  glass.readM2 = made.reduce((sum, { w, h }) => sum + w * h, 0)
  return glass
}
