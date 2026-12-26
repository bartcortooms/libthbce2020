// What each setting can do to a figure: the house of the visitor with one setting changed, and its year calculated
// again. The list of settings is ordered by it, and every order here only holds for the house and the figure it names.
import { request } from './worker.ts'
import { figuresFor, want } from './results.ts'
import { mains, tightest } from './figures.ts'
import { choices, possible, settingsOf } from './options.ts'
import { bothEnds, otherEnd } from './ends.ts'
import { state, emit } from './store.ts'
import type { Choice, Offered } from './options.ts'
import type { Probe } from './results.ts'
import type { Figure, Figures, Inputs, WeatherFiles } from './types.ts'

/** What the house stands in and how large it is. These move the ceilings as well, so they stand apart from the list. */
export const context: readonly Offered[] = ['zone', 'future', 'example', 'size', 'filing']
export const levers = (inputs: Inputs) => settingsOf(inputs).filter(key => !context.includes(key))

export interface Home {
  inputs: Inputs
  files: WeatherFiles
}
/** A choice with its place on the scale: the share of the ceiling, or of this house where there is no ceiling. */
export interface Point extends Choice {
  figures: Figures
  share: number
}
/** How far a setting goes on one figure, from the house as it is. `whole` says that every choice was calculated. */
export interface Effect {
  key: Offered
  whole: boolean
  own: number
  best: Point
  worst: Point
  gain: number
  loss: number
}
const shareOf = (figures: Figures, fig: Figure, own: number) =>
  tightest(figures, fig).share ?? figures.values[fig]! / own
export function effectOf(
  key: Offered,
  fig: Figure,
  { inputs, files }: Home,
  among: readonly Choice[] = possible(key, inputs)
): Effect | undefined {
  const home = figuresFor(inputs, files, fig),
    value = home?.values[fig]
  if (value === undefined) return
  const own = shareOf(home!, fig, value),
    // Automatic shutters are one choice and two years.
    all = among
      .flatMap(item => {
        const other = key === 'shutters' && otherEnd({ ...inputs, ...item.patch })
        return other ? [item, { ...item, patch: { shutters: other.shutters } }] : [item]
      })
      .map(item => ({ ...item, figures: figuresFor({ ...inputs, ...item.patch }, files, fig) })),
    points = all
      .filter(({ figures }) => figures?.values[fig] !== undefined)
      .map(item => ({ ...item, share: shareOf(item.figures!, fig, value) })) as Point[]
  if (!points.length) return
  const best = points.reduce((a, b) => (b.share < a.share - 1e-9 ? b : a)),
    worst = points.reduce((a, b) => (b.share > a.share + 1e-9 ? b : a))
  return {
    key,
    whole: all.every(({ figures }) => figures),
    own,
    best,
    worst,
    gain: Math.max(0, own - best.share),
    loss: Math.max(0, worst.share - own)
  }
}

/** A hundredth of the ceiling: about 1 point of Bbio, 12 °C·h or 1 kWh/m². Less than that hardly shows. */
export const slight = 0.01
/** The settings of a house in three groups: those that can still help, those at their best, and those that hardly count. */
export interface Order {
  better: Offered[]
  best: Offered[]
  still: Offered[]
}
export function orderOf(effects: Effect[]): Order {
  const by = (size: (item: Effect) => number, list: Effect[]) =>
      list.toSorted((a, b) => size(b) - size(a)).map(({ key }) => key),
    helps = effects.filter(({ gain }) => gain > slight),
    others = effects.filter(({ gain }) => gain <= slight)
  return {
    better: by(({ gain }) => gain, helps),
    best: by(
      ({ loss }) => loss,
      others.filter(({ loss }) => loss > slight)
    ),
    still: by(
      ({ loss }) => loss,
      others.filter(({ loss }) => loss <= slight)
    )
  }
}

/** The years behind the choices of a setting. `ends` asks for both of a house with automatic shutters. */
const probesOf = (key: Offered, { inputs, files }: Home, fig?: Figure, ends = key === 'shutters'): Probe[] =>
  choices(key, inputs)
    .filter(item => !item.blocked)
    .map(item => ({ ...inputs, ...item.patch }))
    .flatMap(house => (ends ? bothEnds(house) : [house]))
    .map(house => ({ inputs: house, files, fig }))
/** The other year of a house with automatic shutters: without it the page has only half of each figure. */
const missingEnd = ({ inputs, files }: Home): Probe[] => {
  const other = otherEnd(inputs)
  return other ? [{ inputs: other, files }] : []
}
/** How many years the list of a house still misses on one figure. */
export const lacking = (home: Home, fig: Figure) =>
  new Set(
    levers(home.inputs)
      .flatMap(key => probesOf(key, home, fig))
      .filter(({ inputs, files }) => !figuresFor(inputs, files, fig))
      .map(({ inputs }) => JSON.stringify(inputs))
  ).size
/**
 * What the page would like to know next, the most urgent first: the choices of the open setting, the list on the figure
 * on screen, then the same list for the house on trial, which is likely to be the next one. The other two figures wait
 * until those are there. `last` holds other years that go with the list.
 */
export function look(
  home: Home,
  trial: Home | undefined,
  open: Offered | undefined,
  first: readonly Offered[],
  last: Probe[] = [],
  before: Probe[] = []
) {
  const { fig } = state,
    others = mains.filter(key => key !== fig),
    keys = [...new Set([...first, ...levers(home.inputs)])]
  const list = (at: Home, on: Figure) => [
    { ...at, fig: on },
    ...keys.filter(key => levers(at.inputs).includes(key)).flatMap(key => probesOf(key, at, on))
  ]
  want(
    [
      ...before,
      ...(trial ? missingEnd(trial) : []),
      ...missingEnd(home),
      ...(open ? [...probesOf(open, home, fig, true), ...probesOf(open, home, undefined, true)] : []),
      ...list(home, fig),
      ...last,
      ...(trial ? list(trial, fig) : []),
      ...others.flatMap(key => list(home, key))
    ],
    { request, changed: () => emit('figures'), busy: () => state.busy }
  )
}
