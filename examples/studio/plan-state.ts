// The plan while it is being drawn: what is chosen on it, what is being pulled, and the way every change goes. A change is
// made on a copy, checked, and given to the page as an answer about the house, like those of the form.
import { settleOpen } from './plan-open.ts'
import { settleBeside } from './plan-sunspace.ts'
import { L } from './i18n.ts'
import { draw, state } from './store.ts'
import { checkPlan, describe, describedBy, levelsOf, objection, roomFor, write } from './own.ts'
import { give, wouldGive } from './own-form.ts'
import { drop, holdPlan, letGo } from './hand.ts'
import { floorOf, metres, nearest, openingsOf, Refused, sound, tidy } from './plan-house.ts'
import { settleGarage } from './plan-garage.ts'
import { settleOpenings } from './plan-openings.ts'
import { brought, partOf, planBehind, withPart, withPlan } from './plan-own.ts'
import { follow, leastUpperM2, merge, raise } from './plan-upper.ts'
import type { Described, Own } from './own.ts'
import type { Floor, Leg, Level, PaneKey, Plan } from './plan-house.ts'

export type Chosen =
  | { kind: 'wall' | 'opening'; id: string }
  | { kind: 'sunspace' }
  /** The garage, or the door or window with this number in it. */
  | { kind: 'garage'; opening?: number }
  | { kind: 'corner' | 'pergola'; at: number }
  | { kind: 'north' }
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
  /** Why the last change was not made, and the field it was typed in. */
  refused?: string | undefined
  field?: string | undefined
  /** How often something was refused: a field shows its last valid value again each time. */
  refusals: number
  /** A change that is being pulled, not given yet. */
  pulled?: Own | undefined
  guide?: { axis: 0 | 1; at: number } | undefined
  /** The part of the chosen wall that can be pushed by itself, from its left end. */
  part?: { from: number; to: number } | undefined
  /** The kind of glazing whose fields are open. */
  pane?: PaneKey | undefined
  /** What the pull does to the openings, in words. */
  said?: string | undefined
}
export const desk: Desk = { upstairs: false, refusals: 0 }
export const goTo = (patch: Partial<Desk>) => {
  if ('chosen' in patch || 'upstairs' in patch || 'walk' in patch) desk.part = undefined
  Object.assign(desk, { refused: undefined, field: undefined }, patch)
  draw()
}

/** The house as it is drawn: the one on screen, or the one under the hand. */
let behind: { name: string; described: Described; plan: Plan; upstairs: boolean; floor: Floor } | undefined
export function seen() {
  const own = desk.pulled ?? describedBy(state.inputs).own,
    name = write(own)
  if (behind?.name !== name || behind.upstairs !== desk.upstairs) {
    const described = desk.pulled ? describe(own) : describedBy(state.inputs),
      plan = behind?.name === name ? behind.plan : planBehind(described),
      level = levelsOf(described.answers)[desk.upstairs ? 1 : 0]
    behind = { name, described, plan, upstairs: desk.upstairs, floor: floorOf(plan, level) }
  }
  return behind
}
/** The level on screen, or nothing where the house has no upper floor yet. */
export const levelNow = (): Level | undefined => levelsOf(seen().described.answers)[desk.upstairs ? 1 : 0]
export const roomNow = () => roomFor(seen().described.answers, seen().plan)

/** An error that nobody foresaw. The visitor is told so, and the plan stays as it was. */
class Unforeseen extends Refused {}
function inWords(error: unknown) {
  if (error instanceof Refused) return error
  console.error(error)
  return new Unforeseen(
    L(
      'La page n’a pas su faire ce changement : l’erreur est de notre côté. Le plan reste comme il était.',
      'The page could not make this change: the error is on our side. The plan stays as it was.'
    ),
    { cause: error }
  )
}
/**
 * The description after a change of the plan, or the reason why it cannot be. The change is made to the floor on screen.
 * An upper floor over the whole house gets walls of its own once one of them is moved.
 */
export function tried(change: (floor: Floor, plan: Plan) => void, places = false): Own {
  try {
    return changed(change, places)
  } catch (error) {
    throw inWords(error)
  }
}
function changed(change: (floor: Floor, plan: Plan) => void, places: boolean): Own {
  const described = describedBy(state.inputs),
    { own, answers } = described,
    plan = planBehind(described),
    here = levelsOf(answers),
    up = desk.upstairs && answers.storeys === 'two',
    { pts, walls } = structuredClone(plan)
  if (up) raise(plan)
  change(up ? plan.upper! : plan, plan)
  tidy(plan)
  sound(plan)
  if (plan.upper) {
    if (!up) follow(plan, { pts, walls })
    tidy(plan.upper)
    sound(plan.upper, leastUpperM2)
    if (answers.storeys === 'two') merge(plan)
  }
  if (answers.storeys === 'slopes' && plan.pts.length > 4)
    throw new Refused(
      L(
        'Avec des chambres sous les pentes, la page calcule un rectangle seulement.',
        'With rooms under the slopes the page calculates a rectangle only.'
      )
    )
  // Placed once, the windows of the whole house are those of the plan.
  if (places) plan.placed = [...new Set([...plan.placed, ...here])]
  for (const { floor } of openingsOf(plan))
    floor.openings = floor.openings.filter(({ level }) => plan.placed.includes(level))
  if (plan.garage?.assumed) settleGarage(plan)
  settleBeside(plan, true)
  settleOpen(plan)
  for (const floor of [plan, ...(plan.upper ? [plan.upper] : [])]) settleOpenings(floor, roomFor(answers, plan))
  // Before the plan is written: its text holds no place that is far from the house.
  checkPlan(plan, answers)
  const next = withPlan(own, plan),
    why = objection(next)
  if (why) throw new Refused(why)
  return next
}
/** The same for a value that was typed. When it cannot be, the reason comes with the nearest one that can. */
export function triedValue(now: number, wanted: number, act: (value: number) => Own, unit = 'm') {
  try {
    return act(wanted)
  } catch (error) {
    if (!(error instanceof Refused) || error instanceof Unforeseen || Math.abs(wanted - now) < 0.005) throw error
    const near = nearest(now, wanted, value => {
        try {
          return Boolean(act(value))
        } catch (reason) {
          if (reason instanceof Refused) return false
          throw reason
        }
      }),
      words = `${metres(near)} ${unit}`
    throw new Refused(
      error.message + ' ' + (wanted > now ? L(`Au plus ${words} ici.`, `At most ${words} here.`) : L(`Au moins ${words} ici.`, `At least ${words} here.`)) // prettier-ignore
    )
  }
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
export function keep(next: Own, said?: string) {
  const why = objection(next)
  if (why) throw new Refused(why)
  Object.assign(desk, { pulled: undefined, guide: undefined })
  const was = onPage(),
    is = written(next)
  if (was === is) return draw()
  if (!canUndo()) past.length = 0
  past.push({ was, is })
  ahead.length = 0
  give(own => withPart(own, JSON.parse(is) as Own), {}, said)
}
/** The figures beside the plan move along with what is pulled on it. */
export const figuresFollow = (next: Own) => holdPlan(wouldGive(own => withPart(own, JSON.parse(written(next)) as Own)))
/** The hand lets go: of the house that was pulled, or of nothing. */
export function release(next?: Own, said?: string) {
  if (!next) return drop()
  try {
    keep(next, said)
  } finally {
    letGo()
  }
}
function turn(from: Turn[], to: Turn[], key: keyof Turn) {
  const step = from.at(-1)!
  Object.assign(desk, { pulled: undefined, chosen: undefined, walk: undefined })
  // An answer of the form since then can stand in the way.
  if (!orSay(() => give(own => withPart(own, JSON.parse(step[key]) as Own)))) return
  from.pop()
  to.push(step)
  draw()
}
export const undo = () => canUndo() && turn(past, ahead, 'was')
export const redo = () => canRedo() && turn(ahead, past, 'is')

/** Does something, or says why not, beside the field where it was typed. */
function orSay(act: () => void, field?: string) {
  Object.assign(desk, { refused: undefined, field: undefined })
  try {
    act()
    return true
  } catch (error) {
    const { message } = inWords(error)
    Object.assign(desk, { refused: message, field, refusals: desk.refusals + 1, pulled: undefined })
    draw()
    return false
  }
}
export const attemptOwn = (act: () => Own, field?: string) => orSay(() => keep(act()), field)
/** A change of the walls. Windows that nobody placed are assumed again for the new ones. */
export const change = (act: (floor: Floor, plan: Plan) => void) => attemptOwn(() => tried(act))
/** A change of the openings: from then on they are where the visitor sees them. */
export const changeOpenings = (act: (floor: Floor, plan: Plan) => void) => attemptOwn(() => tried(act, true))
/** A change of an answer that the form asks as well: where the front looks, the storeys, a joined house. */
export const answerHere = (patch: Partial<Own>, field?: string) =>
  orSay(() => {
    const { own: before } = describedBy(state.inputs),
      { own, words } = brought(before, { ...before, ...patch })
    keep(own, words)
  }, field)
