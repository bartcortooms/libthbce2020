// The plan while it is being drawn: what is chosen on it, what is being pulled, and the way every change goes. A change is
// made on a copy, checked, and given to the page as an answer about the house, like those of the form.
import { L } from './i18n.ts'
import { draw, state } from './store.ts'
import { describe, describedBy, levelsOf, roomFor, write } from './own.ts'
import { give } from './own-form.ts'
import { Refused, settleOpenings, sound, tidy, trouble } from './plan-house.ts'
import { partOf, planBehind, withPart, withPlan } from './plan-own.ts'
import type { Described, Own } from './own.ts'
import type { Leg, Level, Plan } from './plan-house.ts'

export type Chosen = { kind: 'wall' | 'opening'; id: string } | { kind: 'corner'; at: number } | { kind: 'north' }
export interface Walk {
  legs: Leg[]
  /** The length being typed. */
  draft: string
  fault?: string | undefined
}
interface Desk {
  upstairs: boolean
  chosen?: Chosen | undefined
  walk?: Walk | undefined
  /** Why the last change was not made. */
  refused?: string | undefined
  /** A change that is being pulled, not given yet. */
  pulled?: Own | undefined
  guide?: { axis: 0 | 1; at: number } | undefined
}
export const desk: Desk = { upstairs: false }
export const goTo = (patch: Partial<Desk>) => {
  Object.assign(desk, { refused: undefined }, patch)
  draw()
}

/** The house as it is drawn: the one on screen, or the one under the hand. */
let behind: { name: string; described: Described; plan: Plan } | undefined
export function seen() {
  const own = desk.pulled ?? describedBy(state.inputs).own,
    name = write(own)
  if (behind?.name !== name) {
    const described = desk.pulled ? describe(own) : describedBy(state.inputs)
    behind = { name, described, plan: planBehind(described) }
  }
  return behind
}
/** The level on screen, or nothing where the house has no upper floor yet. */
export const levelNow = (): Level | undefined => levelsOf(seen().described.answers)[desk.upstairs ? 1 : 0]
export const roomNow = () => roomFor(seen().described.answers)

/** The description after a change of the plan, or the reason why it cannot be. */
export function tried(change: (plan: Plan) => void, places = false): Own {
  const { own, answers } = describedBy(state.inputs),
    plan = planBehind(describedBy(state.inputs)),
    here = levelsOf(answers),
    room = roomFor(answers),
    wrong = () => plan.openings.filter(opening => here.includes(opening.level) && trouble(plan, opening, room)),
    before = wrong().length
  change(plan)
  tidy(plan)
  sound(plan)
  if (answers.storeys === 'slopes' && plan.pts.length > 4)
    throw new Refused(
      L(
        'Avec des chambres sous les pentes, la page calcule un rectangle seulement.',
        'With rooms under the slopes the page calculates a rectangle only.'
      )
    )
  // Placed once, the windows of the whole house are those of the plan.
  if (places) plan.placed = [...new Set([...plan.placed, ...here])]
  plan.openings = plan.openings.filter(({ level }) => plan.placed.includes(level))
  settleOpenings(plan, room)
  const after = wrong()
  if (after.length > before) throw new Refused(trouble(plan, after.at(-1)!, room))
  return withPlan(own, plan)
}

// ---- The way back
interface Turn {
  was: string
  is: string
}
const past: Turn[] = [],
  ahead: Turn[] = []
const written = (own: Own) => write(partOf(own)),
  onPage = () => written(describedBy(state.inputs).own)
/** A house that was changed elsewhere since has no way back from here. */
export const canUndo = () => past.length > 0 && past.at(-1)!.is === onPage()
export const canRedo = () => ahead.length > 0 && ahead.at(-1)!.was === onPage()
/** Gives the changed description to the page: the form, the calculation and the saved house all read it there. */
export function keep(next: Own) {
  Object.assign(desk, { pulled: undefined, guide: undefined })
  const was = onPage(),
    is = written(next)
  if (was === is) return draw()
  if (!canUndo()) past.length = 0
  past.push({ was, is })
  ahead.length = 0
  give(own => withPart(own, JSON.parse(is) as Own))
}
function turn(from: Turn[], to: Turn[], key: keyof Turn) {
  const step = from.pop()!
  to.push(step)
  Object.assign(desk, { pulled: undefined, refused: undefined, chosen: undefined, walk: undefined })
  give(own => withPart(own, JSON.parse(step[key]) as Own))
}
export const undo = () => canUndo() && turn(past, ahead, 'was')
export const redo = () => canRedo() && turn(ahead, past, 'is')

/** Makes a change, or says why not. */
export function attemptOwn(act: () => Own) {
  desk.refused = undefined
  try {
    keep(act())
    return true
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    Object.assign(desk, { refused: error.message, pulled: undefined })
    draw()
    return false
  }
}
/** A change of the walls. Windows that nobody placed are assumed again for the new ones. */
export const change = (act: (plan: Plan) => void) => attemptOwn(() => tried(act))
/** A change of the openings: from then on they are where the visitor sees them. */
export const changeOpenings = (act: (plan: Plan) => void) => attemptOwn(() => tried(act, true))
/** A change of an answer that the form asks as well: where the front looks, the storeys, a joined house. */
export const answerHere = (patch: Partial<Own>) => attemptOwn(() => ({ ...describedBy(state.inputs).own, ...patch }))
