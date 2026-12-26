// What the sunspace and a pergola of a plan have in common: each stands against one wall, within its ends.
import { L } from './i18n.ts'
import { againstOf, along, cm, indexOf, inner, lengthOf, outward, Refused } from './plan-house.ts'
import { attemptOwn, goTo, seen, tried } from './plan-state.ts'
import { choice } from './plan-panel.ts'
import { wallName } from './plan-words.ts'
import type { Own } from './own.ts'
import type { Plan, Sunspace } from './plan-house.ts'

type Beside = 'sunspace' | 'pergola'

/** The number of a pergola that is new. */
const nextAt = (kind: Beside) => (kind === 'pergola' ? (seen().plan.pergolas?.length ?? 0) : 0)
/** The place on a wall nearest to its middle where no window is cut in two. */
export function standsOn(kind: Beside, wall: string, w: number, d: number, assumed: boolean, n = 0): Own {
  const { plan } = seen(),
    spare = Math.max(0, lengthOf(plan, indexOf(plan, wall)) - w),
    places = Array.from({ length: Math.floor(spare * 10 + 1e-6) + 1 }, (_, i) => i / 10).sort(
      (a, b) => Math.abs(a - spare / 2) - Math.abs(b - spare / 2)
    )
  let why: Refused | undefined
  for (const at of places)
    try {
      return tried((_, next) => {
        const item: Pick<Sunspace, 'wall' | 'at' | 'w' | 'd' | 'assumed'> = {
          ...againstOf(next, kind, n),
          ...{ wall, at: cm(at), w, d }
        }
        if (kind === 'pergola') (next.pergolas ??= [])[n] = item
        else next.sunspace = item
        if (assumed) item.assumed = true
        else delete item.assumed
      }, true)
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      why ??= error
    }
  throw why!
}
/** One against a wall, or against the wall that looks most to the south, as wide as the first of `widths` that fits. */
export function addBeside(kind: Beside, widths: readonly number[], d: number, wall?: string) {
  const n = nextAt(kind),
    { plan, described } = seen(),
    turn = (described.answers.front * Math.PI) / 180,
    // The front looks down on the drawing, and `front` is counted clockwise from the south.
    south = (i: number) => {
      const [x, y] = outward(plan, i)
      return -y * Math.cos(turn) + x * Math.sin(turn)
    },
    // Another pergola goes before a wall that has none, as long as there is one.
    taken = (id: string) => Boolean(plan.pergolas?.some(({ wall: own }) => own === id)),
    list = plan.walls
      .map(({ id }, i) => ({ id, i }))
      .filter(({ i }) => !plan.walls[i].joined && !inner(plan, i))
      .sort((a, b) => Number(taken(a.id)) - Number(taken(b.id)) || south(b.i) - south(a.i)),
    done = attemptOwn(() => {
      let why: Refused | undefined
      for (const id of wall ? [wall] : list.map(item => item.id))
        for (const w of widths)
          try {
            return standsOn(kind, id, w, d, true, n)
          } catch (error) {
            if (!(error instanceof Refused)) throw error
            why ??= error
          }
      throw why!
    })
  if (done) goTo({ chosen: kind === 'pergola' ? { kind, at: n } : { kind }, upstairs: false })
}
/** Which wall it stands against. */
export function wallChoice(kind: Beside, plan: Plan, n = 0) {
  const { wall, w, d } = againstOf(plan, kind, n)!
  return choice(
    kind + '-wall',
    L('Contre', 'Against'),
    plan.walls.flatMap(({ id, joined }, i) =>
      joined || Math.abs(along(plan, i)[0]) + Math.abs(along(plan, i)[1]) === 0
        ? []
        : [[id, wallName(plan, i)] as const]
    ),
    wall,
    (next, place) => attemptOwn(() => standsOn(kind, next, w, d, false, n), place)
  )
}
