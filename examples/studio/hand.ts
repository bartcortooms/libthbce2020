// The house under a slider or on the plan, while it is in the hand: its figures move along. They are those of the library for the house on
// screen, plus the step that the fast calculation finds from that house to this one, so nothing jumps when the hand takes
// the slider. The library calculates the year when it is let go, as after any change, and its figure takes their place.
import { bothEnds } from './ends.ts'
import { mains, sameDh } from './figures.ts'
import { signature } from './options.ts'
import { canBeQuick } from './quick.ts'
import { hurry, pause, quickFor } from './results.ts'
import { ahead, emit, houseOf, isFact, ownYear, startOf, state, wouldBe } from './store.ts'
import { request } from './worker.ts'
import type { Offered } from './options.ts'
import type { Base, Figure, Figures, Inputs, Judged, Patch, Run } from './types.ts'

interface Hand extends Base {
  /** The year that the change is measured from, as it will be when the slider is let go. */
  before: Run | undefined
  /** Until the slider is let go. After that its figures stay only while the year of this same house is calculated. */
  held: boolean
  /** The house whose figures are shown: the last one that was calculated. */
  seen: Inputs | undefined
}
let hand: Hand | undefined,
  running = false,
  /** How long the last house took, in ms. */
  took = 0,
  rest: ReturnType<typeof setTimeout> | undefined,
  calm: ReturnType<typeof setTimeout> | undefined
/** Slower than this, figures would trail behind the hand. They wait until it rests. */
const slow = 300
const resting = 150

const live = () =>
  hand && (hand.held || (state.busy && signature(state.inputs, state.files) === signature(hand.inputs, hand.files)))

/** Figures of the new house stand in the tabs before the library has them. */
export const followed = () => Boolean(hand?.seen && live())
export function hold(setting: Offered, patch: Patch) {
  const from = startOf(setting),
    run = from === state ? ownYear() : state.start?.run
  take(wouldBe(setting, patch), from.files, isFact() ? undefined : run)
}
/** A house under the hand on its plan. What is drawn goes for every house it is compared with, so no year stands beside it. */
export const holdPlan = (inputs: Inputs) => take(inputs, state.files)
function take(inputs: Inputs, files: Base['files'], before?: Run) {
  hand = {
    ...{ inputs, files, before },
    held: true,
    seen: live() ? hand!.seen : undefined
  }
  clearTimeout(rest)
  rest = undefined
  next()
  settle()
}
/** The slider was let go, and the year of its house has been asked for. */
export function letGo() {
  if (!hand) return
  hand.held = false
  clearTimeout(rest)
  rest = undefined
  if (live()) next()
  else hand = undefined
  settle()
  emit('hand')
}
/** Nothing was changed after all. */
export function drop() {
  if (hand?.held) letGo()
}
/** The browser tells of a change right after the finger has left, if there is one. */
export function dropSoon() {
  const mine = hand
  setTimeout(() => {
    if (hand === mine) drop()
  }, 100)
}

/** The houses on screen that the figures under the hand start from: a tab can be ahead of the others. */
const bases = () => [...new Set(mains.map(houseOf))]
/** Whether the fast calculation knows nothing of the house on screen: then it knows nothing of this one either. */
const refused = () =>
  bases().every(
    ({ inputs, files }) =>
      !canBeQuick(signature(inputs, files)) && mains.every(fig => !quickFor(inputs, files, fig)?.values)
  )
/**
 * Other houses wait while the slider is in the hand, until its last figure is there, and a moment longer: by keyboard every
 * step is let go, and the next one comes soon.
 */
function settle() {
  clearTimeout(calm)
  if (!hand) return pause(false)
  if ((hand.held || running) && !refused()) return pause(true)
  calm = setTimeout(() => pause(false), 500)
}
/** Asks for the newest house, one order at a time. */
function next() {
  if (!hand || running || rest || refused()) return
  const { inputs, files } = hand,
    probes = [hand, ...bases()]
      .flatMap(base => bothEnds(base.inputs).map(house => ({ inputs: house, files: base.files })))
      .filter(probe => canBeQuick(signature(probe.inputs, probe.files)))
  if (!probes.length) {
    if (hand.seen === inputs) return
    hand.seen = inputs
    return emit('hand')
  }
  if (took > slow && hand.held) {
    // Once the hand has rested it is asked for, however long it takes.
    rest = setTimeout(() => {
      rest = undefined
      ask(probes, inputs)
    }, resting)
    return
  }
  ask(probes, inputs)

  function ask(list: typeof probes, house: Inputs) {
    running = true
    hurry('hand', list, request, time => {
      running = false
      took = time ?? took
      if (!hand) return settle()
      // A figure that trails far behind is not shown.
      if (hand.inputs === house || took <= slow) {
        hand.seen = house
        emit('hand')
      }
      if (hand.inputs !== house || hand.files !== files) next()
      settle()
    })
  }
}

/** The figure of the house on screen with the step from it to the house under the hand. */
function moved(fig: Figure, home: Figures, from: Figures, to: Figures): Figures {
  const keys: Judged[] = fig === 'cep' ? ['cep', 'cepNr'] : [fig],
    steps = keys.map(key => to.values[key]! - from.values[key]!),
    /** A DH this near can be the same one: it says nothing until it is surely another. */
    quiet = fig === 'dh' && Math.abs(steps[0]) <= sameDh,
    values = Object.fromEntries(keys.map((key, i) => [key, home.values[key]! + (quiet ? 0 : steps[i])]))
  // The setting does not touch this figure, so it is still that of the library.
  if (steps.every(step => step === 0) && keys.every(key => to.limits[key] === home.limits[key])) return home
  return {
    values,
    limits: to.limits,
    over: Object.fromEntries(
      keys.filter(key => to.limits[key] !== undefined).map(key => [key, values[key] > to.limits[key]!])
    ),
    fast: true
  }
}
/**
 * One figure of the house under the hand at each end of its shutters, from those of the house on screen, with the houses
 * they belong to. Nothing where the fast calculation has none, and nothing once the library has it.
 */
export function underHand(fig: Figure, own: readonly (Figures | undefined)[]) {
  if (!hand?.seen || !live() || (!hand.held && ahead(fig))) return
  const { seen, files, before, held } = hand,
    base = houseOf(fig),
    from = bothEnds(base.inputs).map(house => quickFor(house, base.files, fig)),
    to = bothEnds(seen).map(house => quickFor(house, files, fig))
  if (own[0]?.values[fig] === undefined || from.length !== to.length || [...from, ...to].includes(undefined)) return
  return {
    inputs: seen,
    before,
    held,
    // The other end of the shutters can still be on its way for the house itself.
    ends: own.map((home, i) => home && moved(fig, home, from[i]!, to[i]!))
  }
}
