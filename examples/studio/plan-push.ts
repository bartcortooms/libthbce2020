// ESSAI, non versé. The openings of a house of which a part of a wall goes in or out. Those on other walls stay where they
// are. On the pushed wall each keeps its place if it fits, or else moves or shrinks as little as it can.
import { L, n } from './i18n.ts'
import { coveredBy } from './plan-garage.ts'
import { cm, pushPart, reach, sideOf } from './plan-house.ts'
import type { Floor, Opening } from './plan-house.ts'

/** An opening that nobody placed may shrink to this width and no further. */
const least = 0.6
/** Wall that stays beside a window that the page places again. */
const beside = 0.2
/** Less than this is not worth a window of its own, in m². */
const spare = 0.4
type Gap = [from: number, to: number]
const size = ({ w, h }: Pick<Opening, 'w' | 'h'>) => w * h

/** The free stretches of a wall, for one level. */
function gapsOf(floor: Floor, i: number, level: Opening['level']): Gap[] {
  const [first, last] = reach(floor, i),
    { id } = floor.walls[i],
    covered = level === 'ground' ? coveredBy(floor, i) : undefined,
    taken: Gap[] = [
      ...floor.openings.filter(item => item.wall === id && item.level === level).map(({ at, w }): Gap => [at, at + w]),
      ...(covered ? [covered] : [])
    ].toSorted((a, b) => a[0] - b[0]),
    gaps: Gap[] = []
  let from = first
  for (const [a, b] of [...taken, [last, last] as Gap]) {
    if (a - from > 0.01) gaps.push([from, a])
    from = Math.max(from, b)
  }
  return gaps
}
export interface Moved {
  /** How many openings lost their place, in how many the page gave the area back, and on which side, in m². */
  gone: number
  back: number
  elsewhere: number
  lost: number
}
/** Pushes the part and settles what stood on the wall. */
export function pushWithOpenings(floor: Floor, i: number, from: number, to: number, by: number): Moved {
  const wall = floor.walls[i].id,
    here = floor.openings.filter(item => item.wall === wall),
    before = here.map(item => ({ ...item }))
  floor.openings = floor.openings.filter(item => item.wall !== wall)
  pushPart(floor, i, from, to, by)
  // The three parts of the wall that was, each with where it begins on it.
  const parts = [
      { k: i, start: 0 },
      { k: i + 2, start: from },
      { k: i + 4, start: to }
    ],
    waiting: Opening[] = []
  for (const item of before) {
    const part = parts.find(({ k, start }) => {
      const [a, b] = reach(floor, k)
      return item.at >= start + a - 0.005 && item.at + item.w <= start + b + 0.005
    })
    if (part) floor.openings.push({ ...item, wall: floor.walls[part.k].id, at: cm(item.at - part.start) })
    else waiting.push(item)
  }
  const lost = new Map<Opening['level'], number>(),
    lose = (level: Opening['level'], area: number) => lost.set(level, (lost.get(level) ?? 0) + area)
  let gone = 0
  // The door comes first: it stays on its side of the house.
  for (const item of waiting.toSorted((a, b) => Number(b.kind === 'door') - Number(a.kind === 'door') || b.w - a.w)) {
    const fixed = !item.assumed || item.kind === 'door',
      places = parts.flatMap(({ k, start }) =>
        gapsOf(floor, k, item.level).flatMap(([a, b]) => {
          const w = Math.min(item.w, Math.floor((b - a + 1e-6) * 100) / 100)
          if (w < (fixed ? item.w - 0.005 : Math.min(least, item.w))) return []
          // Clear of the corner where there is room for that.
          const clear = Math.min(beside, Math.max(0, (b - a - w) / 2)),
            at = Math.max(a + clear, Math.min(item.at + (item.w - w) / 2 - start, b - w - clear)),
            moved = Math.abs(start + at + w / 2 - item.at - item.w / 2)
          return [{ k, at, w, cost: moved + (item.w - w) * 2 }]
        })
      ),
      best = places.toSorted((a, b) => a.cost - b.cost)[0]
    if (best) {
      floor.openings.push({ ...item, wall: floor.walls[best.k].id, at: cm(best.at), w: cm(best.w) })
      lose(item.level, (item.w - best.w) * item.h)
    } else {
      gone++
      if (item.kind !== 'door') lose(item.level, size(item))
    }
  }
  const result: Moved = { gone, back: 0, elsewhere: 0, lost: 0 },
    side = sideOf(floor, i)
  for (const [level, area] of lost) {
    let left = area
    for (const own of [true, false])
      while (left >= spare) {
        const free = floor.pts
            .map((_, k) => k)
            .filter(k => (sideOf(floor, k) === side) === own && !floor.walls[k].joined)
            .flatMap(k => gapsOf(floor, k, level).map(([a, b]) => ({ k, a, room: b - a - 2 * beside })))
            .toSorted((a, b) => b.room - a.room)[0],
          // A window of the ordinary height, or a tall one where that would be too wide.
          [h, sill, kind] = !free || left / 1.2 <= free.room ? ([1.2, 0.95, 'window'] as const) : ([2.1, 0.05, 'bay'] as const),
          w = free ? Math.min(cm(left / h), cm(free.room)) : 0
        if (!free || w < least - 0.2) break
        floor.openings.push({
          ...{ id: 'n' + floor.openings.length + level, wall: floor.walls[free.k].id, level, kind, w, h, sill },
          ...{ at: cm(free.a + beside + (free.room - w) / 2), assumed: true }
        })
        left -= w * h
        result[own ? 'back' : 'elsewhere'] += w * h
      }
    result.lost += Math.max(0, left)
  }
  return result
}
/** One line, and only when an opening had to go or the house has less glass than before. */
export function movedWords({ gone, back, elsewhere, lost }: Moved): string | undefined {
  if (!gone && lost < spare) return
  const m2 = (value: number) => n(value, 1) + '\u00a0m²'
  return [
    gone
      ? gone > 1
        ? L(`${gone} ouvertures n’avaient plus de place sur ce mur.`, `${gone} openings no longer had room on this wall.`)
        : L('Une ouverture n’avait plus de place sur ce mur.', 'One opening no longer had room on this wall.')
      : '',
    back ? L(`${m2(back)} de fenêtres remis du même côté.`, `${m2(back)} of windows put back on the same side.`) : '',
    elsewhere ? L(`${m2(elsewhere)} de fenêtres remis sur un autre côté.`, `${m2(elsewhere)} of windows put back on another side.`) : '',
    lost >= spare ? L(`${m2(lost)} de fenêtres en moins.`, `${m2(lost)} of windows less.`) : ''
  ]
    .filter(Boolean)
    .join(' ')
}
