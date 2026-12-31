// A part of a wall goes in or out by itself, so that a rectangle becomes a U, a T or a Z. The openings on the other walls stay
// where they are. On the pushed wall each keeps its place if it fits. Otherwise it moves, or shrinks where the page assumed
// it, as little as it can. One that has no place left goes, and the page says which.
import { fixed, L, n } from './i18n.ts'
import { coveredBy } from './plan-garage.ts'
import { cm, metres, pushPart, reach } from './plan-house.ts'
import { kindName, wallName } from './plan-words.ts'
import type { Floor, Opening } from './plan-house.ts'

/** The shortest part, and what stays of the wall at each side of it, in metres. */
export const partLimits = { least: 1, beside: 0.5 } as const
/** An assumed window shrinks to this width and no further. */
const narrow = 0.6
/** Wall that stays beside a window that has to move, where there is room for it. */
const clear = 0.2

/** The free stretches of a wall, for one level. */
function gapsOf(floor: Floor, i: number, level: Opening['level']) {
  const [first, last] = reach(floor, i),
    { id } = floor.walls[i],
    covered = level === 'ground' ? coveredBy(floor, i) : undefined,
    taken = [
      ...floor.openings.filter(item => item.wall === id && item.level === level).map(({ at, w }) => [at, at + w]),
      ...(covered ? [covered] : []),
      [last, last]
    ].sort((a, b) => a[0] - b[0]),
    gaps: [from: number, to: number][] = []
  let from = first
  for (const [a, b] of taken) {
    if (a - from > 0.01) gaps.push([from, a])
    from = Math.max(from, b)
  }
  return gaps
}
/** Where a wall of the pushed part begins on the wall that was. */
interface Stretch {
  k: number
  start: number
}
/** The place on the pushed wall that changes the opening the least. */
function nearestPlace(floor: Floor, stretches: Stretch[], { kind, level, assumed, at, w }: Opening) {
  const least = assumed && kind !== 'door' ? Math.min(narrow, w) : w - 0.005,
    places = stretches.flatMap(({ k, start }) =>
      gapsOf(floor, k, level).flatMap(([a, b]) => {
        const wide = Math.min(w, Math.floor((b - a + 1e-6) * 100) / 100)
        if (wide < least) return []
        const free = Math.min(clear, Math.max(0, (b - a - wide) / 2)),
          from = Math.max(a + free, Math.min(at + (w - wide) / 2 - start, b - wide - free)),
          moved = Math.abs(start + from + wide / 2 - at - w / 2)
        return [{ wall: floor.walls[k].id, at: cm(from), w: cm(wide), cost: moved + (w - wide) * 2 }]
      })
    ),
    best = places.sort((a, b) => a.cost - b.cost)[0]
  return best && { wall: best.wall, at: best.at, w: best.w }
}
/** What the push took from the openings: those that had to go, and the area that others lost as they shrank, in m². */
export interface Taken {
  gone: Opening[]
  narrowedM2: number
}
/** Pushes the part and settles what stood on the wall. */
export function pushWithOpenings(floor: Floor, i: number, from: number, to: number, by: number): Taken {
  const { id } = floor.walls[i],
    here = floor.openings.filter(({ wall }) => wall === id),
    waiting: Opening[] = [],
    gone: Opening[] = []
  let narrowedM2 = 0
  floor.openings = floor.openings.filter(({ wall }) => wall !== id)
  pushPart(floor, i, from, to, by)
  const stretches = [
    { k: i, start: 0 },
    { k: i + 2, start: from },
    { k: i + 4, start: to }
  ]
  for (const item of here) {
    const home = stretches.find(({ k, start }) => {
      const [a, b] = reach(floor, k)
      return item.at >= start + a - 0.005 && item.at + item.w <= start + b + 0.005
    })
    if (home) floor.openings.push({ ...item, wall: floor.walls[home.k].id, at: cm(item.at - home.start) })
    else waiting.push(item)
  }
  // The door comes first, then what somebody placed, then the widest.
  const rank = ({ kind, assumed }: Opening) => (kind === 'door' ? 0 : assumed ? 2 : 1)
  for (const item of waiting.sort((a, b) => rank(a) - rank(b) || b.w - a.w)) {
    const place = nearestPlace(floor, stretches, item)
    if (place) {
      floor.openings.push({ ...item, ...place })
      narrowedM2 += (item.w - place.w) * item.h
    } else gone.push(item)
  }
  return { gone, narrowedM2 }
}
/** Less glass than this is not worth a sentence, in m². */
const little = 0.4
/** Windows that the page assumed and that are narrower now. */
export const narrowedWords = ({ narrowedM2 }: Taken) =>
  narrowedM2 < little
    ? undefined
    : L(
        `Fenêtres supposées plus étroites : ${n(narrowedM2, 1)} m² de moins.`,
        `Assumed windows made narrower: ${n(narrowedM2, 1)} m² less.`
      )
/** Which openings went, each by its size and by where it was on the wall before the push. */
export function goneWords(floor: Floor, i: number, { gone }: Taken): string | undefined {
  if (!gone.length) return
  const list = gone.map(
    ({ kind, level, at, w, h }) =>
      `${kindName(kind).toLowerCase()} ${L('de', 'of')} ${fixed(w, 2)} × ${fixed(h, 2)} m` +
      (level === 'ground' ? '' : L(' à l’étage', ' upstairs')) +
      L(`, à ${metres(at)} m du bout gauche`, `, ${metres(at)} m from the left end`)
  )
  return L(
    `Enlevé, faute de place (${wallName(floor, i).toLowerCase()}) : ${list.join(' ; ')}.`,
    `Removed for want of room (${wallName(floor, i).toLowerCase()}): ${list.join('; ')}.`
  )
}
/** A figure per m² says little of a change of shape when the house has another area after it. */
export function areaWords(before: number, after: number): string | undefined {
  const more = Math.round(after - before),
    size = Math.abs(more)
  if (!more) return
  return L(
    `${size} m² habitables de ${more < 0 ? 'moins' : 'plus'} : le Bbio et le Cep comptent par m².`,
    `${size} m² of living area ${more < 0 ? 'less' : 'more'}: Bbio and Cep count per m².`
  )
}
