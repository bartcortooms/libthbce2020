// What a visitor can answer next to bring a described house closer to a conclusion: one open setting at a time, the one
// that moves the undecided ceilings most first.
import { effectOf, slight } from './effects.ts'
import { stillOpen } from './kinds.ts'
import { undecided } from './own-range.ts'
import { hoursOpen } from './own-water.ts'
import { phone } from './screen.ts'
import { go, goOn, state } from './store.ts'
import { showVariant } from './variant-acts.ts'
import type { Home } from './effects.ts'
import type { Decision } from './own.ts'
import type { Figure, Inputs, Judged } from './types.ts'

/** The order until every choice is calculated: what most people know of their house first. */
const usual: readonly Decision[] = [
  'heat',
  'wall',
  'glass',
  'roof',
  'slab',
  'vent',
  'shutters',
  'water',
  'wallColour',
  'roofColour',
  'wallSide',
  'inertia',
  'q4',
  'joint',
  'cooling',
  'fans',
  'solar'
]
/** The open settings, from the widest effect on one of `figs`, the figures whose ceiling is on both sides. */
export function openQuestions(home: Home, figs: readonly Figure[]): Decision[] {
  const open = undecided(home.inputs).toSorted((a, b) => usual.indexOf(a) - usual.indexOf(b)),
    reach = new Map<Decision, number>()
  for (const key of open) {
    const effects = figs.map(fig => effectOf(key, fig, home, stillOpen(key, home.inputs)))
    // An order of some of them would change with every year that comes in.
    if (!effects.every(item => item?.whole)) return open
    reach.set(key, Math.max(0, ...effects.map(item => item!.gain + item!.loss)))
  }
  return open.toSorted((a, b) => reach.get(b)! - reach.get(a)!)
}
/** Whether an answer can still help: a setting is open, or the hours of the tank are, which Bbio does not know. */
export const canAnswer = ({ inputs }: Pick<Home, 'inputs'>, key?: Judged) =>
  undecided(inputs).length > 0 || (key !== 'bbio' && hoursOpen(inputs))

/** The figure that says what an answer brings: the one on screen, or else the one that the question moves most. */
function figureFor(key: Decision, home: Home, figs: readonly Figure[]): Figure {
  const reach = (fig: Figure) => {
    const item = effectOf(key, fig, home, stillOpen(key, home.inputs))
    return item ? item.gain + item.loss : 0
  }
  if (!figs.length || (figs.includes(state.fig) && reach(state.fig) > slight)) return state.fig
  return figs.reduce((most, fig) => (reach(fig) > reach(most) ? fig : most))
}
/** The question that the button opened, with the house as it was then. */
let opened: { key: Decision; house: number; inputs: Inputs; fig: Figure; figs: readonly Figure[] } | undefined
/** That question while it is on screen, and whether it has an answer. */
export function questionHere() {
  if (!opened || !state.asking || state.panel !== opened.key || state.house !== opened.house) return undefined
  const { key, inputs } = opened
  return { ...opened, answered: state.inputs.own !== inputs.own || state.inputs[key] !== inputs[key] }
}

/** Questions that the visitor left without an answer. They come back when the others are done. */
const passed = new Set<string>()
/** The question that the button opened last. A phone closes it before the next one is asked for. */
let asked = ''
export function pickNext(open: readonly Decision[], here: string, left: Set<string>): Decision | undefined {
  if (open.includes(here as Decision)) left.add(here)
  const fresh = open.find(key => !left.has(key))
  if (fresh) return fresh
  left.clear()
  return open.find(key => key !== here) ?? open[0]
}
/** Opens the next question beside the picture, or over the foot of a phone. */
export function openNext(figs: readonly Figure[]) {
  // The questions are about the house, whatever was on screen of it.
  goOn()
  if (state.variant !== undefined || state.broken !== undefined) showVariant()
  const key = pickNext(openQuestions(state, figs), state.panel || asked, passed)
  asked = key ?? ''
  if (!key) return openHours()
  opened = { key, house: state.house, inputs: state.inputs, fig: figureFor(key, state, figs), figs }
  go({ panel: key, asking: true, sheet: phone() ? 'house' : '' })
  // The sheet of a phone takes the focus itself.
  if (!phone())
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('#aside .option[aria-checked="true"]')?.focus({ preventScroll: true })
    )
}
/** When the tank heats is asked in the description only. */
function openHours() {
  go({ describing: true, drawing: false, panel: '', sheet: '' })
  requestAnimationFrame(() => {
    const field = document.querySelector<HTMLElement>('#own-recharge')
    field?.closest('details')?.setAttribute('open', '')
    field?.scrollIntoView({ block: 'center' })
    field?.focus({ preventScroll: true })
  })
}
