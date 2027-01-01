// What each setting can do to a figure: the house of the visitor with one setting changed, and its year calculated
// again. The list of settings is ordered by it, and every order here only holds for the house and the figure it names.
import { request } from './worker.ts'
import { figuresFor, quickFor, want } from './results.ts'
import { incomparable, mains, nearDh, tightest, tooClose } from './figures.ts'
import { choices, possible, settingsOf } from './options.ts'
import { bothEnds, otherEnd } from './ends.ts'
import { state, emit, missed } from './store.ts'
import type { Choice, Offered } from './options.ts'
import type { Probe } from './results.ts'
import type { Figure, Figures, Inputs, Patch, WeatherFiles } from './types.ts'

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
  /** The figures of the house as it is. */
  home: Figures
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
    /**
     * What is better is found by the first figures that came: another calculation of the same choice may give another last
     * digit, and no order, and no year that rests on it, may change with that.
     */
    first = quickFor(inputs, files, fig),
    place = (patch: Patch, figures: Figures) => {
      const quick = quickFor({ ...inputs, ...patch }, files, fig)
      if (!quick) return shareOf(figures, fig, value)
      return shareOf(quick, fig, value) + (first ? own - shareOf(first, fig, value) : 0)
    },
    // Automatic shutters are one choice and two years.
    all = among
      .flatMap(item => {
        const other = key === 'shutters' && otherEnd({ ...inputs, ...item.patch })
        return other ? [item, { ...item, patch: { shutters: other.shutters } }] : [item]
      })
      .map(item => ({ ...item, figures: figuresFor({ ...inputs, ...item.patch }, files, fig) })),
    points = all
      .filter(({ figures }) => figures?.values[fig] !== undefined)
      .map(item => ({ ...item, share: place(item.patch, item.figures!) })) as Point[]
  if (!points.length) return
  // A choice that is only better because its Cep is counted too low is not the best one.
  const sound = points.filter(({ figures }) => !incomparable(fig, figures)),
    best = (sound.length ? sound : points).reduce((a, b) => (b.share < a.share - 1e-9 ? b : a)),
    worst = points.reduce((a, b) => (b.share > a.share + 1e-9 ? b : a)),
    /** How much less it is than the house: nothing where the fast calculation cannot tell the two apart. */
    less = ({ figures, share }: Point) =>
      tooClose(fig, home!, figures) || incomparable(fig, home!, figures)
        ? 0
        : nearDh(fig, home!, figures)
          ? own - shareOf(figures, fig, value)
          : own - share
  return {
    key,
    whole: all.every(({ figures }) => figures),
    own,
    home: home!,
    best,
    worst,
    gain: Math.max(0, less(best)),
    loss: Math.max(0, -less(worst))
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

/** The choices of a setting, the one in use first and then those next to it. */
function nearest(key: Offered, inputs: Inputs) {
  const all = choices(key, inputs),
    at = all.findIndex(({ now }) => now),
    far = new Map(all.map((item, i) => [item, at < 0 ? 0 : Math.abs(i - at)]))
  return all.toSorted((a, b) => far.get(a)! - far.get(b)!)
}
/** The years behind the choices of a setting. `ends` asks for both of a house with automatic shutters. */
const probesOf = (key: Offered, { inputs, files }: Home, fig?: Figure, ends = key === 'shutters'): Probe[] =>
  nearest(key, inputs)
    .filter(item => !item.blocked)
    .map(item => ({ ...inputs, ...item.patch }))
    .flatMap(house => (ends ? bothEnds(house) : [house]))
    .map(house => ({ inputs: house, files, fig }))
/** The other year of a house with automatic shutters: without it the page has only half of each figure. */
const missingEnd = ({ inputs, files }: Home): Probe[] => {
  const other = otherEnd(inputs)
  return other ? [{ inputs: other, files }] : []
}
/** A number beside a choice: the fast calculation gives it first. */
export const quickly = (probes: readonly Probe[]): Probe[] => probes.map(probe => ({ ...probe, quick: true }))
/** The years that the list of a house still misses on one figure, each once. */
export const lackingProbes = (home: Home, fig: Figure): Probe[] => [
  ...new Map(
    quickly(levers(home.inputs).flatMap(key => probesOf(key, home, fig)))
      .filter(({ inputs, files }) => !figuresFor(inputs, files, fig))
      .map(probe => [JSON.stringify(probe.inputs), probe])
  ).values()
]
export const lacking = (home: Home, fig: Figure) => lackingProbes(home, fig).length
/**
 * The choices whose figure the list names. The library calculates these too, after all else that is seen: the figure of the
 * list is then the one that the visitor gets by choosing it.
 */
const named = (home: Home, fig: Figure): Probe[] =>
  levers(home.inputs).flatMap(key => {
    const effect = effectOf(key, fig, home)
    if (!effect?.whole) return []
    const { gain, loss, best, worst } = effect
    return (gain > slight ? [best] : loss > slight ? [worst] : []).map(({ patch }) => ({
      ...{ inputs: { ...home.inputs, ...patch }, files: home.files },
      fig
    }))
  })
/**
 * What the page would like to know next, the most urgent first: the choices of the open setting, the list on the figure
 * on screen, then the same list for the house on trial, which is likely to be the next one. The other two figures wait
 * until those are there. `last` holds other years that go with the list, or with the open setting. The fast calculation
 * gives what it can at once. After that the library calculates the choices of the open setting and those that the list names, so that a figure
 * beside a choice is the figure of that choice.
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
    { ...at, fig: on, quick: 'beside' as const },
    ...keys.filter(key => levers(at.inputs).includes(key)).flatMap(key => quickly(probesOf(key, at, on)))
  ]
  want(
    [
      ...before,
      ...(trial ? missingEnd(trial) : []),
      ...missingEnd(home),
      ...(open
        ? [
            ...quickly(probesOf(open, home, fig, true)),
            // No DH stands beside a choice before the library has it, whatever the figure on screen.
            ...[...new Set<Figure>(['dh', fig, ...mains])].flatMap(on => probesOf(open, home, on, true))
          ]
        : []),
      // An open setting stands in the place of the list, with the range of a question under it: the range comes first then.
      ...(open ? [...last, ...list(home, fig)] : [...list(home, fig), ...last]),
      ...named(home, fig),
      ...(trial ? list(trial, fig) : []),
      ...others.flatMap(key => list(home, key))
    ],
    { request, changed: () => emit('figures'), busy: () => state.busy, lost: missed }
  )
}
