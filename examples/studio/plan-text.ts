// A drawn plan as a short text, so that a house goes into a link. It holds the walls in centimetres, from the left end
// of the front and counterclockwise, then the openings of each level that the visitor placed:
//   e1200k.n900.w1200.s900_gb0-480-240-215-0.d0-150-90-215-0~
// `k` is a length that the visitor gave, `g`, `t` and `s` are the ground floor, a full upper floor and rooms under the
// slopes, and an opening is its kind, its wall, its place, width, height and sill. `~` marks one that is assumed.
import { along, areaOf, boxOf, cm, lengthOf, levels, sound } from './plan-house.ts'
import type { Level, Opening, OpeningKind, Plan, XY } from './plan-house.ts'

const headings: Record<string, XY> = { e: [1, 0], n: [0, 1], w: [-1, 0], s: [0, -1] }
const letters: Record<Level, string> = { ground: 'g', two: 't', slopes: 's' }
const kinds: Record<string, OpeningKind> = { w: 'window', b: 'bay', d: 'door' }
/** More than any house has, so that a link stays a link. */
const mostOpenings = 60
const whole = (value: number) => Math.round(value * 100)

/** One text for one plan. */
export function planText(plan: Plan): string {
  const count = plan.pts.length,
    { y0 } = boxOf(plan.pts),
    first = plan.pts.findIndex((point, i) => point[1] === y0 && along(plan, i)[0] === 1),
    order = Array.from({ length: count }, (_, i) => (first + i) % count),
    spots = new Map(order.map((i, place) => [plan.walls[i].id, place])),
    walls = order.map(i => {
      const [x, y] = along(plan, i),
        heading = Object.keys(headings).find(key => headings[key][0] === x && headings[key][1] === y)!
      return heading + whole(lengthOf(plan, i)) + (plan.walls[i].given ? 'k' : '')
    }),
    opening = ({ kind, wall, at, w, h, sill, assumed }: Opening) =>
      kind[0] + [spots.get(wall)!, ...[at, w, h, sill].map(whole)].join('-') + (assumed ? '~' : '')
  return [
    walls.join('.'),
    ...levels
      .filter(level => plan.placed.includes(level))
      .map(
        level =>
          letters[level] +
          plan.openings
            .filter(item => item.level === level)
            .map(opening)
            .join('.')
      )
  ].join('_')
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new RangeError('Unknown plan of a house.')
}
function readOpening(text: string, level: Level, id: string, walls: number): Opening {
  const [, letter, wall, ...sizes] = /^([wbd])(\d)-(\d{1,4})-(\d{2,3})-(\d{2,3})-(\d{1,3})(~?)$/.exec(text) ?? [],
    assumed = sizes.pop()
  check(letter && Number(wall) < walls && (letter !== 'd' || level === 'ground'))
  const [at, w, h, sill] = sizes.map(size => Number(size) / 100)
  check(w >= 0.3 && w <= 8 && h >= 0.3 && h <= 4)
  return {
    ...{ id, wall: 'm' + wall, level, kind: kinds[letter], at, w, h, sill },
    ...(assumed ? { assumed: true } : {})
  }
}
/** Reads such a text. Throws when it is not the plan of a house that the page can calculate. */
export function readPlan(text: string): Plan {
  const [outline, ...sections] = text.split('_'),
    plan: Plan = { pts: [], walls: [], openings: [], placed: [] }
  let x = 0,
    y = 0
  outline.split('.').forEach((leg, i, { length }) => {
    const [, heading, size, given] = /^([ensw])(\d{2,4})(k?)$/.exec(leg) ?? []
    // Four or six walls that turn at each corner.
    check(heading && (length === 4 || length === 6) && 'ew'.includes(heading) === (i % 2 === 0))
    plan.pts.push([x, y])
    plan.walls.push({ id: 'm' + i, ...(given ? { given: true } : {}) })
    x = cm(x + (headings[heading][0] * Number(size)) / 100)
    y = cm(y + (headings[heading][1] * Number(size)) / 100)
  })
  check(x === 0 && y === 0 && areaOf(plan.pts) > 0)
  const { x0, y0 } = boxOf(plan.pts)
  plan.pts = plan.pts.map(([a, b]) => [cm(a - x0), cm(b - y0)])
  sound(plan)
  for (const section of sections) {
    const level = levels.find(item => letters[item] === section[0])
    check(level && !plan.placed.includes(level))
    plan.placed.push(level)
    const list = section.length > 1 ? section.slice(1).split('.') : []
    check(list.length <= mostOpenings)
    list.forEach((item, i) => plan.openings.push(readOpening(item, level, level[0] + i, plan.walls.length)))
  }
  return plan
}
