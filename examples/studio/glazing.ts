import { defaults } from './model.ts'
import { L } from './i18n.ts'
import { rangeOf } from './ranges.ts'
import type { Inputs } from './types.ts'

// A roller shutter adds the same resistance whatever the window behind it: new glazing changes both U-values.
/** The U-values of a window, bare and with its shutter closed. */
type Pane = Pick<Inputs, 'glass' | 'protectedU'>
function round(value: number) {
  const { min, max, step } = rangeOf('protectedU')
  return Math.min(max, Math.max(min, Number((Math.round(value / step) * step).toFixed(2))))
}

/**
 * Casement windows of before, bare: rules Th-U Ex for existing buildings (28 March 2008), booklet 3. Table IV: a metal frame
 * without a thermal break, with Ug 5.8 and with Ug 2.8. Table VIII: wood of 0.18 W/(m·K), with Ug 5.8.
 */
export const oldWindows = () => [
  { key: 'metal-single', glass: 6.2, name: L('métal, simple vitrage', 'metal, single glazing') },
  { key: 'wood-single', glass: 4.7, name: L('bois, simple vitrage', 'wood, single glazing') },
  { key: 'metal-double', glass: 4.5, name: L('métal, double vitrage ancien', 'metal, old double glazing') }
]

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
