// What each setting could do for a house, one change at a time, and several together: the rows of the table that takes the
// place of the picture. Nothing here draws. The figures are those of the lists beside the picture (results.ts).
import { bothEnds } from './ends.ts'
import { effectOf, levers, slight } from './effects.ts'
import { refusal } from './equipment.ts'
import { digits, incomparable, mains, sameDh } from './figures.ts'
import { choices, possible } from './options.ts'
import { countsOf, panesOf, withPaneU } from './pane-words.ts'
import { paneKeys } from './panes.ts'
import { chosenFigures, quickFor } from './results.ts'
import { changedBy } from './store.ts'
import type { Home } from './effects.ts'
import type { Choice, Offered } from './options.ts'
import type { PaneKey } from './plan-house.ts'
import type { Probe } from './results.ts'
import type { Figure, Inputs, Judged, Patch, WeatherFiles } from './types.ts'

/** One change of a house: the choice, and the house with it. */
export interface Row {
  id: string
  key: Offered
  choice: Choice
  inputs: Inputs
  /** Of the glazing: another kind than that of the settings, and its new Uw. */
  pane?: { kind: PaneKey; u: number }
}
/** What can be had once: a setting, or one kind of glazing. */
const placeOf = ({ key, pane }: Row) => key + (pane?.kind ?? '')
/** These have an order of their own, so the next step of the list is on offer: `1` where more is better. */
const stepped: Partial<Record<Offered, 1 | -1>> = {
  wall: -1,
  roof: -1,
  slab: 1,
  glass: -1,
  q4: -1,
  joint: -1,
  inertia: 1
}
export const isStepped = (key: Offered) => key in stepped
/** A window that is replaced gets one of today, so the older double glazing of the list is no step. */
const isSold = (key: Offered, { patch }: Choice) => key !== 'glass' || Number(patch.glass) <= 1.25
/** The choice that comes next in the list of a setting, from the value that this house has. */
function nextOf(key: Offered, home: Inputs): Choice | undefined {
  const far = ({ patch }: Choice) => stepped[key]! * (Number(patch[key]) - Number(home[key])),
    ahead = possible(key, home).filter(choice => !choice.now && isSold(key, choice) && far(choice) > 1e-9)
  return ahead.length ? ahead.reduce((a, b) => (far(b) < far(a) ? b : a)) : undefined
}
/** Another Uw for one kind of glazing. The others, and those of the settings, stay. */
const withPane = (inputs: Inputs, { kind, u }: NonNullable<Row['pane']>): Patch => ({
  ...{ glass: inputs.glass, protectedU: inputs.protectedU },
  own: withPaneU(inputs, kind, u)
})
/** The next step of each other kind of glazing that a window of this house has. */
function paneRows(home: Inputs): Row[] {
  const panes = panesOf(home)
  return paneKeys.flatMap(kind => {
    const now = panes?.[kind],
      next = now && countsOf(home)[kind] ? nextOf('glass', { ...home, glass: now.u }) : undefined
    if (!next) return []
    const pane = { kind, u: next.patch.glass! },
      patch = withPane(home, pane)
    return [
      {
        ...{ id: `glass${kind}:${next.id}`, key: 'glass', pane },
        ...{ choice: { ...next, patch }, inputs: changedBy(home, 'glass', patch) }
      }
    ]
  })
}
/** What could be in the table for a setting: the next step, for each kind of glazing its own, or every other choice. */
export function options(key: Offered, home: Inputs): Row[] {
  const row = (choice: Choice): Row => ({
    ...{ id: key + ':' + choice.id, key, choice },
    inputs: changedBy(home, key, choice.patch)
  })
  if (!isStepped(key))
    return possible(key, home)
      .filter(({ now }) => !now)
      .map(row)
  const next = nextOf(key, home),
    // All the windows can have another kind.
    unused = key === 'glass' && panesOf(home) && !countsOf(home).A,
    own = next && !unused ? [row(next)] : []
  return key === 'glass' ? [...own, ...paneRows(home)] : own
}
export const everyOption = (home: Inputs) => levers(home).flatMap(key => options(key, home))

// ---- How far a figure moves
/**
 * Between two houses of the fast calculation a difference up to this may be none, or the other way, for the library. For the
 * 98 choices of the two houses of the opening the two were at most 0.08 points and 0.05 kWh/m² apart in what a choice does,
 * and in all but two at most 3 °C·h.
 */
export const unsure: Record<Judged, number> = { bbio: 0.1, dh: sameDh, cep: 0.1, cepNr: 0.1 }
const figureOf = (key: Judged): Figure => (key === 'cepNr' ? 'cep' : key)
const round = (value: number, key: Judged) => Number(value.toFixed(digits[key]))
/**
 * From one house to another, as the reader would subtract the two figures on screen. Both are of the library, or both of the
 * fast calculation: what these differ by is then no effect of the change.
 */
function step(from: Inputs, to: Inputs, files: WeatherFiles, key: Judged): number | undefined {
  const values = (find: typeof quickFor | typeof chosenFigures) =>
      [from, to].map(house => find(house, files, figureOf(key))?.values[key]),
    [a, b] = values(chosenFigures)
  if (a !== undefined && b !== undefined) return round(round(b, key) - round(a, key), key)
  const [c, d] = values(quickFor)
  if (c === undefined || d === undefined) return
  return Math.abs(d - c) <= unsure[key] ? 0 : round(d - c, key)
}
/** `most` is the less favourable of the two years of automatic shutters. Everywhere else both are one. */
export interface Move {
  least: number
  most: number
}
export function moveOf({ inputs, files }: Home, to: Inputs, key: Judged): Move | undefined {
  const [from, there] = [bothEnds(inputs), bothEnds(to)],
    all = Array.from({ length: Math.max(from.length, there.length) }, (_, i) =>
      step(from[i] ?? from[0], there[i] ?? there[0], files, key)
    )
  if (all.some(by => by === undefined)) return
  return { least: Math.min(...(all as number[])), most: Math.max(...(all as number[])) }
}
/** Two ends that far apart are both worth saying. */
export const isWide = ({ least, most }: Move, key: Judged) => most - least > 2 * unsure[key] + 1e-9

// ---- Which changes are in the table
export const isKnown = (home: Home, row: Row) => mains.every(fig => moveOf(home, row.inputs, fig))
/** What a choice does to a figure as a share of its ceiling: below zero is better. Nothing where the figures show nothing. */
function shareBy(home: Home, { key, choice, inputs }: Row, fig: Figure) {
  const effect = effectOf(key, fig, home, [choice]),
    most = moveOf(home, inputs, fig)?.most ?? 0,
    by = effect ? effect.worst.share - effect.own : 0
  // Where the shutters of the house give two years, it helps in both.
  return by > 0 || most < 0 ? by : 0
}
/** A choice that raises one figure by more than this many times what it takes off another is no advice. */
const tooMuch = 3
export const harms = (shares: readonly number[]) => Math.max(...shares) > tooMuch * -Math.min(...shares)
/**
 * The next step of a setting where it helps one of the three figures, or the choice that helps each of them most, without
 * those that harm far more than they help. What the visitor ticked stays, whatever it does.
 */
export function rowsOf(home: Home, ticked: ReadonlySet<string> = new Set()): Row[] {
  // A Cep that is counted too low is no effect of a change.
  const every = everyOption(home.inputs).filter(
      ({ inputs }) => !incomparable('cep', chosenFigures(inputs, home.files, 'cep'))
    ),
    places = [...new Set(every.map(placeOf))]
  return places.flatMap(place => {
    const all = every.filter(row => placeOf(row) === place)
    const shares = new Map(all.map(row => [row, mains.map(fig => shareBy(home, row, fig))])),
      sound = all.filter(row => !harms(shares.get(row)!)),
      kept = new Set(all.filter(({ id }) => ticked.has(id)))
    mains.forEach((_, at) => {
      const by = sound.map(row => shares.get(row)![at]),
        least = Math.min(...by)
      if (least < -slight) kept.add(sound[by.findIndex(share => share < least + 1e-9)])
    })
    return [...kept]
  })
}
/** From what lowers a figure most to what raises it most. */
export const sorted = (home: Home, rows: readonly Row[], fig: Figure) => {
  const by = new Map(rows.map(row => [row, moveOf(home, row.inputs, fig)?.most ?? 0]))
  return rows.toSorted((a, b) => by.get(a)! - by.get(b)!)
}

// ---- Several together
export interface Joined {
  inputs?: Inputs
  /** Two choices of one setting: only one of them can be had. */
  twice?: [Row, Row]
  /** Why the calculation does not take them together. */
  why?: string
}
/**
 * The house with all of these, as if they were chosen one after the other in the list. The side of the insulation comes
 * first: it moves the weight of the construction, and a weight that is chosen as well has the last word.
 */
export function joined(home: Inputs, rows: readonly Row[]): Joined {
  for (const [i, row] of rows.entries()) {
    const other = rows.slice(0, i).find(before => placeOf(before) === placeOf(row))
    if (other) return { twice: [other, row] }
  }
  const order = levers(home),
    at = ({ key }: Row) => (key === 'wallSide' ? -1 : order.indexOf(key))
  let inputs = home
  for (const { key, choice, pane } of rows.toSorted((a, b) => at(a) - at(b))) {
    if (pane) {
      inputs = changedBy(inputs, key, withPane(inputs, pane))
      continue
    }
    // Another choice before it can change what goes along with this one, such as the hot water beside a heating.
    const now = choices(key, inputs).find(({ id }) => id === choice.id)
    inputs = changedBy(inputs, key, now && !now.blocked ? now.patch : choice.patch)
  }
  const why = refusal(inputs)
  return why ? { why } : { inputs }
}
/** For each figure what the changes do together, and what they would do if their effects added up. */
export interface Total {
  fig: Figure
  all: number
  sum: number
  /** The two are further apart than rounding and the fast calculation can explain. */
  apart: boolean
}
export function totals(home: Home, rows: readonly Row[], inputs: Inputs): Total[] | undefined {
  const found = mains.map(fig => {
    const all = moveOf(home, inputs, fig)?.most,
      each = rows.map(row => moveOf(home, row.inputs, fig)?.most)
    if (all === undefined || each.some(by => by === undefined)) return
    const sum = round(
      (each as number[]).reduce((a, b) => a + b, 0),
      fig
    )
    return {
      fig,
      all,
      sum,
      apart: Math.abs(all - sum) > Math.max((rows.length + 1) * unsure[fig], 0.06 * Math.abs(sum))
    }
  })
  return found.every(item => item) ? (found as Total[]) : undefined
}

// ---- What has to be calculated
/** The figures of a house by the fast calculation. It gives the three at once, and the queue asks for each house once. */
export const quickProbes = (inputs: Inputs, files: WeatherFiles): Probe[] =>
  bothEnds(inputs).flatMap(house => mains.map(fig => ({ inputs: house, files, fig, quick: true as const })))
/** The same by the library: a change then has the figure that it gets when it is tried. */
export const wholeProbes = (inputs: Inputs, files: WeatherFiles): Probe[] =>
  bothEnds(inputs).map(house => ({ inputs: house, files }))
