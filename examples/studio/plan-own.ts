// Between the short questions and the drawn plan. There is one description: a plan is drawn from the answers for as long
// as the visitor changes nothing on it, and what is changed goes back to the answers wherever they can say it.
import { L } from './i18n.ts'
import { along, cm, floorOf, indexOf, inner, known, lengthOf, measuresOf, reach, sideOf } from './plan-house.ts'
import {
  describe,
  onStep,
  glassKeys,
  isJoined,
  lengthKeys,
  levelsOf,
  objection,
  rounded,
  settle,
  sideNames
} from './own.ts'
import { coveredBy } from './plan-garage.ts'
import { openingWidths, sizes } from './plan-openings.ts'
import { merge } from './plan-upper.ts'
import { planText, readPlan } from './plan-text.ts'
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
        covered = coveredBy(plan, i),
        taken = [
          ...plan.openings.filter(({ wall, level }) => wall === id && level === 'ground'),
          ...(covered ? [{ at: covered[0], w: covered[1] - covered[0] }] : [])
        ].sort((a, b) => a.at - b.at),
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
  for (const floor of [plan, ...(plan.upper ? [plan.upper] : [])])
    floor.walls.forEach((wall, i) => {
      if (isJoined(answers, plan, i, floor)) wall.joined = true
    })
  here.forEach((level, k) => {
    if (plan.placed.includes(level)) return
    const floor = floorOf(plan, level),
      { sides = shape.sides } = shape.levels[k]
    shape.levels[k].openings.forEach(({ sideId, startM, widthM, heightM, sillM, typeId }, i) => {
      const wall = sides.findIndex(({ id }) => id === sideId),
        // The questions spread their windows by area. That can leave a slit, or one window along a whole gable.
        w = cm(Math.max(openingWidths[0], Math.min(widthM, openingWidths[1])))
      floor.openings.push({
        ...{ id: level[0] + i, wall: floor.walls[wall].id, level },
        kind: typeId.startsWith('clear') ? 'bay' : 'window',
        ...{ at: cm(startM + (cm(widthM) - w) / 2), w, h: cm(heightM), sill: cm(sillM), assumed: true }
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
  ...['ends', 'front', 'storeys', 'frontBeside', 'rightBeside', 'backBeside', 'leftBeside'],
  ...['frontShift', 'rightShift', 'backShift', 'leftShift']
]
export const partOf = (own: Own) =>
  Object.fromEntries(Object.entries(own).filter(([key]) => drawnKeys.includes(key))) as Own
export const withPart = (own: Own, part: Own): Own => ({ ...without(own, drawnKeys), ...part })

/** What the short questions cannot say. */
const beyondQuestions = ({ placed, upper, garage, open, thick, walls, panes }: Plan) =>
  Boolean(
    placed.length || panes || upper || garage || open || thick !== undefined || walls.some(({ soil, u }) => soil || u)
  )
/** The description after a change of its plan. A rectangle without placed openings stays with the short questions. */
export function withPlan(own: Own, plan: Plan): Own {
  const rest = without(own, ['plan', ...lengthKeys, ...(plan.placed.length ? glassKeys : [])]),
    { width, depth } = measuresOf(plan)
  if (plan.pts.length === 4 && !beyondQuestions(plan)) {
    const sure = known(plan),
      level = plan.walls.findIndex((_, i) => along(plan, i)[0] !== 0),
      // Two walls of a rectangle face each other: one known length says both.
      given = [sure[level], sure[(level + 1) % 4]],
      answers: Own = { ...rest, ...(given[0] ? { width } : {}), ...(given[1] ? { depth } : {}) },
      same = describe(answers).answers
    if ((!given[0] || onStep('width', width)) && (!given[1] || onStep('depth', depth)))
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

/**
 * What a plan kept out of sight comes back when a storey does, or a wall that was joined. Where it no longer fits the
 * house, it is assumed again, and the page says so.
 */
export function brought(before: Own, after: Own): { own: Own; words?: string } {
  if (!after.plan || after.plan !== before.plan || !objection(after)) return { own: after }
  const plan = readPlan(after.plan),
    { storeys = 'one' } = after,
    tried = (words: string) => {
      const own = { ...after, plan: planText(plan) }
      return objection(own) ? undefined : { own, words }
    }
  if (storeys !== (before.storeys ?? 'one') && storeys !== 'one') {
    const again = () => {
      plan.placed = plan.placed.filter(level => level !== storeys)
      const floor = floorOf(plan, storeys)
      floor.openings = floor.openings.filter(({ level }) => level !== storeys)
    }
    again()
    const windows = tried(
      L(
        'Les fenêtres dessinées à l’étage n’y ont plus leur place : elles sont de nouveau supposées.',
        'The windows drawn on the upper floor no longer fit there: they are assumed again.'
      )
    )
    if (windows) return windows
    merge(plan, true)
    again()
    const whole = tried(
      L(
        'L’étage dessiné ne tient plus sur le rez-de-chaussée : il couvre de nouveau toute la maison.',
        'The upper floor that was drawn no longer stands on the ground floor: it covers the whole house again.'
      )
    )
    if (whole) return whole
  }
  const opened = sideNames.filter(name => settle(before)[`${name}Beside`] === 'joined' && after[`${name}Beside`] !== 'joined') // prettier-ignore
  for (const floor of [plan, ...(plan.upper ? [plan.upper] : [])])
    floor.openings = floor.openings.filter(({ wall }) => !opened.includes(sideOf(floor, indexOf(floor, wall))))
  return (
    tried(
      L(
        'Les fenêtres gardées de ce côté n’y ont plus leur place : elles sont enlevées.',
        'The windows kept on this side no longer fit there: they are removed.'
      )
    ) ?? { own: after }
  )
}
