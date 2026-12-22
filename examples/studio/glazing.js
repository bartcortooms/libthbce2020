import { defaults } from './model.js'

// A roller shutter adds the same resistance whatever the window behind it: new glazing changes both U-values.
const round = value => Math.min(3, Math.max(0.6, Math.round(value * 50) / 50))

/** Closed-window U in W/(m²·K) once the bare window goes from `glass` to `next`, on the 0.02 step of its control. */
export function closedBehind(window, next) {
  // Windows with the example's shutter count from the example, so rounding does not add up from one choice to the next.
  const from = behind(defaults, window.glass) === window.protectedU ? defaults : window
  return behind(from, next)
}
const behind = ({ glass, protectedU }, next) =>
  next === glass ? protectedU : round(1 / (1 / next + Math.max(0, 1 / protectedU - 1 / glass)))

let start
/** The same, for a slider that passes through many values: each step counts from where the drag began, so rounding does not add up. */
export function withGlass(inputs, next) {
  if (!start || start.at !== inputs.glass || start.closed !== inputs.protectedU)
    start = { from: { glass: inputs.glass, protectedU: inputs.protectedU } }
  start.at = next
  start.closed = closedBehind(start.from, next)
  return { glass: next, protectedU: start.closed }
}
