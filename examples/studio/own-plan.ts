// The described house seen from above, beside the questions: its outline, its windows, what stands around it and the
// north. It is drawn from the answers at once, while the picture of the page waits for its year.
import { pergolaCorners } from './plan-pergola.ts'
import { sunspaceCorners } from './plan-sunspace.ts'
import { s } from './dom.ts'
import { L, n } from './i18n.ts'
import { joinedSpan, sideNames, type SideName } from './own.ts'
import { describedMassing } from './own-massing.ts'
import { cornersOf } from './plan-garage.ts'
import { againstOf, boxOf, type Plan, type XY } from './plan-house.ts'
import type { ShapePoint } from '../../dist/index.js'
import type { Described } from './own.ts'

/** The room for the plan and for what stands around it, in the units of the drawing. */
const W = 300,
  H = 176,
  room = { w: 196, h: 112 }
export const sideWords = (): Record<SideName, string> => ({
  front: L('devant', 'front'),
  right: L('à droite', 'right'),
  back: L('derrière', 'back'),
  left: L('à gauche', 'left')
})
type Openings = Described['shape']['levels'][0]['openings']
type HouseSides = Described['shape']['sides']
/** The garage, the sunspace and the pergolas of a drawn house, each with the name of its style. */
const standingBy = (plan: Plan) =>
  (
    [
      ['garage', [cornersOf(plan)]],
      ['sunspace', [sunspaceCorners(plan)]],
      ['pergola', pergolaCorners(plan)]
    ] as const
  ).flatMap(([name, all]) =>
    all.flatMap((corners, i) =>
      corners ? [{ kind: name + (againstOf(plan, name, i)?.assumed ? '.guess' : ''), corners }] : []
    )
  )
export function planOf(described: Described) {
  const { answers, shape, plan } = described,
    { width, depth, front } = answers,
    // Only a drawn house has parts of its own that are known or assumed.
    guess = describedMassing(described).guess,
    bays = shape.levels.flatMap(({ openings }) => openings),
    beside = plan ? standingBy(plan) : [],
    walls: XY[] = [
      [0, 0],
      [width, depth]
    ],
    // A joined house that stands out needs its room as well.
    shifted = sideNames
      .filter(name => answers[`${name}Beside`] === 'joined' && answers[`${name}Shift`])
      .flatMap(name => joinedSpan(answers, name, walls).map((at): XY => (name === 'left' || name === 'right' ? [0, at] : [at, 0]))), // prettier-ignore
    box = boxOf([...walls, ...shifted, ...beside.flatMap(({ corners }) => corners)]),
    k = Math.min(room.w / (box.x1 - box.x0), room.h / (box.y1 - box.y0)),
    x = (value: number) => W / 2 + (value - (box.x0 + box.x1) / 2) * k,
    y = (value: number) => H / 2 - (value - (box.y0 + box.y1) / 2) * k,
    [x0, x1, y0, y1] = [x(0), x(width), y(depth), y(0)],
    parts: SVGElement[] = [],
    assumed: SVGElement[] = [],
    given: SVGElement[] = []
  /** What stands beside a side: a block against the wall or a few steps away, or a row of trees. */
  const around = (name: SideName) => {
    const beside = answers[`${name}Beside`]
    if (beside === 'open') return
    const gap = beside === 'joined' ? 1 : 12,
      upright = name === 'left' || name === 'right',
      long = upright ? y1 - y0 : x1 - x0,
      deep = 13,
      // The place of the side nearest the house, going out.
      at = { front: y1 + gap, back: y0 - gap - deep, left: x0 - gap - deep, right: x1 + gap }[name]
    if (beside !== 'trees') {
      const [from, to] = beside === 'joined' ? joinedSpan(answers, name, walls) : [0, upright ? depth : width]
      return parts.push(
        s('rect.neighbour', {
          x: upright ? at : x(from),
          y: upright ? y(to) : at,
          width: upright ? deep : long,
          height: upright ? long : deep
        })
      )
    }
    const count = Math.max(2, Math.round(long / 15))
    for (let i = 0; i < count; i++) {
      const along = (upright ? y0 : x0) + (long * (i + 0.5)) / count
      parts.push(
        s('circle.tree', { cx: upright ? at + deep / 2 : along, cy: upright ? along : at + deep / 2, r: deep / 2 })
      )
    }
  }
  sideNames.forEach(around)
  const polygon = (kind: string, corners: (readonly number[])[]) =>
    parts.push(
      s('polygon.' + kind, { points: corners.map(([a, b]) => x(a).toFixed(1) + ',' + y(b).toFixed(1)).join(' ') })
    )
  for (const { kind, corners } of beside) polygon(kind, corners as (readonly number[])[])
  const storey = (outline: ShapePoint[], sides: HouseSides, openings: Openings, kind: string, first = 0) => {
    polygon(
      kind,
      outline.map(({ xM, yM }) => [xM, yM])
    )
    sides.forEach(({ id }, i) => {
      const from = outline[i],
        to = outline[(i + 1) % outline.length],
        [a, b] = [from, to].map(({ xM, yM }) => [x(xM), y(yM)]),
        length = Math.hypot(to.xM - from.xM, to.yM - from.yM),
        on = (metres: number) => [0, 1].map(axis => a[axis] + ((b[axis] - a[axis]) * metres) / length)
      if (guess)
        parts.push(
          s(guess.walls!.has(first + i) ? 'line.side.guess' : 'line.side', { x1: a[0], y1: a[1], x2: b[0], y2: b[1] })
        )
      for (const bay of openings)
        if (bay.sideId === id) {
          const [p, q] = [on(bay.startM), on(bay.startM + bay.widthM)]
          const grey = guess?.windows!.has(bays.indexOf(bay))
          ;(grey ? assumed : given).push(
            s(grey ? 'line.bay.guess' : 'line.bay', {
              x1: p[0],
              y1: p[1],
              x2: q[0],
              y2: q[1]
            })
          )
        }
    })
  }
  const [ground, top] = shape.levels
  storey(shape.outline, shape.sides, [...ground.openings, ...(top?.outline ? [] : (top?.openings ?? []))], 'walls')
  // An upper floor with walls of its own lies over the ground floor and the garage.
  if (top?.outline) storey(top.outline, top.sides!, top.openings, 'walls.above', shape.outline.length)
  describedMassing(described).skylights?.forEach(({ index, edge, start, width: wide, from, to }) => {
    const [a, b] = [shape.outline[edge], shape.outline[(edge + 1) % shape.outline.length]],
      length = Math.hypot(b.xM - a.xM, b.yM - a.yM),
      [tx, ty] = [(b.xM - a.xM) / length, (b.yM - a.yM) / length],
      at = (u: number, v: number) => [a.xM + tx * u - ty * v, a.yM + ty * u + tx * v]
    polygon(guess?.windows!.has(index) ? 'skylight.guess' : 'skylight', [
      at(start, from),
      at(start + wide, from),
      at(start + wide, to),
      at(start, to)
    ])
  })
  for (const { edge, start, width: wide, guess: unsure } of describedMassing(described).doors ?? []) {
    const [a, b] = [shape.outline[edge], shape.outline[(edge + 1) % shape.outline.length]],
      length = Math.hypot(b.xM - a.xM, b.yM - a.yM),
      [p, q] = [start, start + wide].map(u => [
        x(a.xM + ((b.xM - a.xM) * u) / length),
        y(a.yM + ((b.yM - a.yM) * u) / length)
      ])
    ;(unsure ? assumed : given).push(s('line.entrance', { x1: p[0], y1: p[1], x2: q[0], y2: q[1] }))
  }
  // The openings of both floors lie over every wall, and the known ones on top.
  parts.push(...assumed, ...given)
  const text = (at: number, down: number, words: string, anchor = 'middle', kind = '') =>
    s('text', { x: at, y: down, 'text-anchor': anchor, class: kind }, words)
  parts.push(
    text(W / 2, H - 5, L('devant', 'front'), 'middle', 'front'),
    text(W - 4, 12, n(width, 1) + ' × ' + n(depth, 1) + ' m', 'end', 'size'),
    s(
      'g',
      { transform: `translate(24 26) rotate(${-front})` },
      s('path.needle', { d: 'M0 -13L4.5 7L0 3.5L-4.5 7Z' }),
      s('text', { y: -16, 'text-anchor': 'middle', transform: `rotate(${front} 0 -20)` }, 'N')
    )
  )
  return s(
    'svg.plan',
    {
      viewBox: `0 0 ${W} ${H}`,
      role: 'img',
      'aria-label': L(
        `Plan vu de dessus, ${n(width, 1)} mètres sur ${n(depth, 1)}, le devant en bas.`,
        `Plan seen from above, ${n(width, 1)} by ${n(depth, 1)} metres, the front at the bottom.`
      )
    },
    ...parts
  )
}
