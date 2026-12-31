import { defaults } from './model.ts'
import { rangeOf } from './ranges.ts'
import type { Inputs } from './types.ts'

// A roller shutter adds the same resistance whatever the window behind it: new glazing changes both U-values.
/** The U-values of a window, bare and with its shutter closed. */
type Pane = Pick<Inputs, 'glass' | 'protectedU'>
function round(value: number) {
  const { min, max, step } = rangeOf('protectedU')
  return Math.min(max, Math.max(min, Number((Math.round(value / step) * step).toFixed(2))))
}

/** Closed-window U in W/(m²·K) once the bare window goes from `glass` to `next`, on the 0.02 step of its control. */
export function closedBehind(window: Pane, next: number) {
  // Windows with the example's shutter count from the example, so rounding does not add up from one choice to the next.
  const from = behind(defaults, window.glass) === window.protectedU ? defaults : window
  return behind(from, next)
}
const behind = ({ glass, protectedU }: Pane, next: number) =>
  next === glass ? protectedU : round(1 / (1 / next + Math.max(0, 1 / protectedU - 1 / glass)))

let start: { from: Pane; at?: number; closed?: number } | undefined
/** The same, for a slider that passes through many values: each step counts from where the drag began, so rounding does not add up. */
export function withGlass(inputs: Pane, next: number): Pane {
  if (!start || start.at !== inputs.glass || start.closed !== inputs.protectedU)
    start = { from: { glass: inputs.glass, protectedU: inputs.protectedU } }
  start.at = next
  start.closed = closedBehind(start.from, next)
  return { glass: next, protectedU: start.closed }
}
