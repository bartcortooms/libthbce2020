// Between the short questions and the drawn plan. There is one description: a plan is drawn from the answers for as long
// as the visitor changes nothing on it, and what is changed goes back to the answers wherever they can say it.
import { along, cm, inner, known, lengthOf, measuresOf, reach, sideOf, sizes } from './plan-house.ts'
import { describe, fits, glassKeys, isJoined, lengthKeys, levelsOf, rounded } from './own.ts'
import { planText } from './plan-text.ts'
import type { Opening, Plan, XY } from './plan-house.ts'
import type { Described, Own } from './own.ts'

/** The walls that the answers describe, with the lengths that were given. */
function wallsFrom({ own, shape }: Described): Plan {
  const plan: Plan = {
      pts: shape.outline.map(({ xM, yM }): XY => [cm(xM), cm(yM)]),
      walls: shape.outline.map((_, i) => ({ id: 'm' + i })),
      openings: [],
      placed: []
    },
    { width, depth, corner } = measuresOf(plan)
  plan.walls.forEach((wall, i) => {
    const level = Boolean(along(plan, i)[0]),
      whole = plan.pts.length > 4 && Math.abs(lengthOf(plan, i) - (level ? width : depth)) < 0.005,
      given =
        corner === 'none' || whole
          ? own[level ? 'width' : 'depth']
          : inner(plan, i)
            ? own[level ? 'cutWidth' : 'cutDepth']
            : undefined
    if (given !== undefined) wall.given = true
  })
  return plan
}

/** The entrance door that the questions count without saying where: in front, or where the windows leave room for it. */
function assumedDoor(plan: Plan): Opening | undefined {
  const { w, h, sill } = sizes.door,
    gaps = plan.walls.flatMap(({ id, joined }, i) => {
      const [first, last] = reach(plan, i),
        taken = plan.openings
          .filter(({ wall, level }) => wall === id && level === 'ground')
          .sort((a, b) => a.at - b.at),
        ends = [...taken.map(({ at }) => at), last]
      return joined
        ? []
        : [first, ...taken.map(({ at, w: wide }) => at + wide)].map((from, k) => ({
            ...{ wall: id, from, room: ends[k] - from },
            // The front comes first, and the walls of a missing corner last.
            rank: (sideOf(plan, i) === 'front' ? 0 : 1) + (inner(plan, i) ? 2 : 0)
          }))
    }),
    [best] = gaps.filter(({ room }) => room >= w + 0.4).sort((a, b) => a.rank - b.rank || b.room - a.room)
  return (
    best && {
      ...{ id: 'g' + plan.openings.length, wall: best.wall, level: 'ground', kind: 'door', w, h, sill },
      at: cm(best.from + (best.room - w) / 2),
      assumed: true
    }
  )
}
/** The plan of a described house. Openings that nobody placed are drawn where the calculation has them. */
export function planBehind(described: Described): Plan {
  const { answers, shape } = described,
    plan = described.plan ? structuredClone(described.plan) : wallsFrom(described),
    here = levelsOf(answers)
  plan.walls.forEach((wall, i) => {
    if (isJoined(answers, plan, i)) wall.joined = true
  })
  here.forEach((level, k) => {
    if (plan.placed.includes(level)) return
    shape.levels[k].openings.forEach(({ sideId, startM, widthM, heightM, sillM, typeId }, i) => {
      const wall = shape.sides.findIndex(({ id }) => id === sideId)
      plan.openings.push({
        ...{ id: level[0] + i, wall: plan.walls[wall].id, level },
        kind: typeId.startsWith('clear') ? 'bay' : 'window',
        ...{ at: cm(startM), w: cm(widthM), h: cm(heightM), sill: cm(sillM), assumed: true }
      })
    })
    const door = level === 'ground' && assumedDoor(plan)
    if (door) plan.openings.push(door)
  })
  return plan
}

const without = (own: Own, keys: readonly string[]) =>
  Object.fromEntries(Object.entries(own).filter(([key]) => !keys.includes(key))) as Own
/** What the plan editor can change of a description. */
const drawnKeys: readonly string[] = [
  'plan',
  ...lengthKeys,
  ...glassKeys,
  ...['front', 'storeys', 'frontBeside', 'rightBeside', 'backBeside', 'leftBeside']
]
export const partOf = (own: Own) =>
  Object.fromEntries(Object.entries(own).filter(([key]) => drawnKeys.includes(key))) as Own
export const withPart = (own: Own, part: Own): Own => ({ ...without(own, drawnKeys), ...part })

/** The description after a change of its plan. A rectangle without placed openings stays with the short questions. */
export function withPlan(own: Own, plan: Plan): Own {
  const rest = without(own, ['plan', ...lengthKeys, ...(plan.placed.length ? glassKeys : [])]),
    { width, depth, corner } = measuresOf(plan)
  if (corner === 'none' && !plan.placed.length) {
    const sure = known(plan),
      level = plan.walls.findIndex((_, i) => along(plan, i)[0] !== 0),
      // Two walls of a rectangle face each other: one known length says both.
      given = [sure[level], sure[(level + 1) % 4]],
      answers: Own = { ...rest, ...(given[0] ? { width } : {}), ...(given[1] ? { depth } : {}) },
      same = describe(answers).answers
    if ((!given[0] || fits('width', width)) && (!given[1] || fits('depth', depth)))
      if (Math.abs(same.width - width) < 0.005 && Math.abs(same.depth - depth) < 0.005) return answers
  }
  return { ...rest, plan: planText(plan) }
}
/** Back to the short questions: the same house in as far as they can say it. */
export function withoutPlan(own: Own): Own {
  const { answers, plan } = describe(own)
  if (!plan) return own
  const { width, depth, corner, cutWidth, cutDepth } = measuresOf(plan),
    rest = without(own, ['plan']),
    next: Own = { ...rest, width: rounded('width', width), depth: rounded('depth', depth) }
  if (corner !== 'none')
    Object.assign(next, {
      corner,
      cutWidth: rounded('cutWidth', cutWidth!),
      cutDepth: rounded('cutDepth', cutDepth!)
    })
  if (plan.placed.length) for (const key of glassKeys) next[key] = rounded(key, answers[key])
  const sure = known(plan)
  // A length that nobody gave is assumed again, where the assumption is the same.
  for (const [key, axis] of [
    ['width', 0],
    ['depth', 1]
  ] as const) {
    const whole = plan.walls.findIndex((_, i) => along(plan, i)[axis] && lengthOf(plan, i) === (axis ? depth : width))
    if (!sure[whole] && describe(without(next, [key])).answers[key] === next[key]) delete next[key]
  }
  return next
}
