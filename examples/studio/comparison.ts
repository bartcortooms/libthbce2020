// The house and its variants side by side: what is known of each, and what can be concluded from it. The table that shows
// it is in comparison-view.ts.
import { isOffices } from './house-kind.ts'
import { changesBetween } from './changes.ts'
import type { Change } from './changes.ts'
import { bothEnds, endsFor } from './ends.ts'
import { asOne, digits, incomparable, mains, names } from './figures.ts'
import { fixed, L } from './i18n.ts'
import { direction } from './lessons.ts'
import { isEstimate } from './own-form.ts'
import { figuresFor } from './results.ts'
import type { Probe } from './results.ts'
import { state } from './store.ts'
import { houseItself, isOfExample, variantsNow } from './variant-acts.ts'
import { fitted, titleOf } from './variants.ts'
import type { Base, Figures, Judged, Variant } from './types.ts'

/** The house itself, or one of its variants. */
export type Place = 'house' | number
export interface Column extends Base {
  place: Place
  name: string
  variant?: Variant | undefined
  /** Why it cannot be calculated, for a variant that the house has left behind. */
  why?: string | undefined
  /** It is the one on screen. */
  here: boolean
  changes: Change[]
}
/** The house as it is, in the words of its place. */
export const houseName = () =>
  isOffices(houseItself().inputs)
    ? L('Les bureaux', 'The offices')
    : isOfExample()
      ? L('L’exemple', 'The example')
      : L('La maison', 'The house')
/** Two variants can change the same things: a number tells them apart. */
function apart(columns: Column[]) {
  const met = new Map<string, number>()
  return columns.map(column => {
    const times = (met.get(column.name) ?? 0) + 1
    met.set(column.name, times)
    return times > 1 ? { ...column, name: `${column.name} (${times})` } : column
  })
}
/** The house first, then its variants in the order they were made. */
export function columnsNow(): Column[] {
  const house = houseItself(),
    { broken } = state,
    column = (place: Place, name: string, base: Base, here: boolean) => ({
      ...{ place, name, here, inputs: base.inputs, files: base.files },
      changes: changesBetween(house.inputs, base.inputs)
    })
  return apart([
    column('house', houseName(), house, state.variant === undefined && broken === undefined),
    ...variantsNow().map(variant => {
      const { why, ...base } = fitted(house, variant)
      return {
        ...column(
          variant.id,
          variant.given ?? titleOf(house.inputs, base.inputs),
          base,
          (broken ?? state.variant) === variant.id
        ),
        variant,
        why
      }
    })
  ])
}

/** What is known of a column: with automatic shutters two years, else one. */
export const endsOf = ({ inputs, files, why }: Column) => (why ? [] : endsFor(inputs, files))
/** The same house in the summers of a warmer France, where that says something new. */
export const warmer = ({ inputs, files, why }: Column): Base | undefined =>
  why || inputs.future !== 'now' || inputs.climate !== 'open' || inputs.example === 'shell'
    ? undefined
    : { inputs: { ...inputs, future: '27c' }, files }
export const warmerFigures = (column: Column) => {
  const base = warmer(column)
  return base && figuresFor(base.inputs, base.files, 'dh')
}
/** The years that the table still needs: those of the results first. */
export function comparisonProbes(columns: readonly Column[]): Probe[] {
  const fit = columns.filter(({ why }) => !why)
  return [
    ...fit.flatMap(({ inputs, files }) => bothEnds(inputs).map((house, i) => ({ inputs: house, files, parts: !i }))),
    ...fit.flatMap(column => {
      const base = warmer(column)
      return base ? [{ ...base, fig: 'dh' as const, quick: true as const }] : []
    })
  ]
}

/** Cep and Cep,nr are one value, or there is only one of them. */
export const isJoint = (figures: Figures) => figures.values.cepNr === undefined || asOne(figures)
/** One result of every column that has it, once all are there. */
interface Standing {
  column: Column
  figures: Figures
}
/** The one with the least of a figure, and those that have about as little. */
export interface Winner {
  fig: Judged
  best: Standing
  near: Standing[]
  /** The house itself, to measure the gain by. */
  house: Standing
}
const least = (all: Standing[], fig: Judged): Winner | undefined => {
  const having = all.filter(({ figures }) => figures.values[fig] !== undefined),
    [house] = having
  if (having.length < all.length || !house || incomparable(fig, ...having.map(({ figures }) => figures))) return
  const best = having.reduce((a, b) => (b.figures.values[fig]! < a.figures.values[fig]! ? b : a)),
    low = best.figures.values[fig]!
  return { fig, best, house, near: having.filter(({ figures }) => !direction(low, figures.values[fig]!)) }
}
const isHouse = ({ column }: Standing) => column.place === 'house'
/** It rises on one figure while it is the best on another: that belongs in the same breath. */
export interface Price {
  column: Column
  fig: Judged
  from: number
  to: number
}
export interface Conclusion {
  /**
   * All are about the same, one is best or as good as any on every figure, the house is, or it depends on the figure.
   * `part`: one of them has a Cep that is counted too low, so only the other figures are compared.
   */
  kind: 'same' | 'one' | 'house' | 'depends' | 'part'
  one?: Column | undefined
  winners: Winner[]
  prices: Price[]
  /** Those above a ceiling that the house itself keeps under. */
  passed: Passed[]
  /** Those whose Cep is counted too low. */
  tooLow: Column[]
}
export interface Passed {
  column: Column
  key: Judged
  value: number
  limit: number
}
const above = (all: Standing[]): Passed[] => {
  const [house, ...others] = all
  return others.flatMap(({ column, figures }) =>
    (Object.keys(figures.over) as Judged[])
      .filter(key => figures.over[key] && !house.figures.over[key] && !isRough([column]))
      .map(key => ({ column, key, value: figures.values[key]!, limit: figures.limits[key]! }))
  )
}
/** The house and what differs from it: a variant that changes nothing yet is the house once more. */
export const comparable = (columns: readonly Column[]) =>
  columns.filter(({ why, place, changes }) => !why && (place === 'house' || changes.length > 0))
/** What the results say together. Nothing before all of them are there. */
export function concluded(columns: readonly Column[]): Conclusion | undefined {
  const fit = comparable(columns),
    all = fit.flatMap(column => {
      const [figures] = endsOf(column)
      return figures ? [{ column, figures }] : []
    })
  if (all.length < fit.length || all.length < 2) return
  // Where wood is bought the part of the energy that is not renewable is a result of its own.
  const judged: Judged[] = [...mains, ...(all.every(({ figures }) => isJoint(figures)) ? [] : (['cepNr'] as const))],
    winners = judged.flatMap(fig => least(all, fig) ?? []),
    moving = winners.filter(({ near }) => near.length < all.length)
  const tooLow = all.filter(({ figures }) => figures.tooLow).map(({ column }) => column),
    shared = { passed: above(all), tooLow }
  if (!winners.length) return
  if (!moving.length) return { kind: tooLow.length ? 'part' : 'same', winners: [], prices: [], ...shared }
  const always = all.filter(item => moving.every(({ near }) => near.includes(item))),
    house = always.find(isHouse),
    leaders = new Set(moving.filter(({ near }) => !near.some(isHouse)).map(({ best }) => best)),
    prices = [...leaders].flatMap(({ column, figures }) =>
      moving.flatMap(({ fig, house: { figures: before } }) => {
        const [from, to] = [before.values[fig]!, figures.values[fig]!]
        return direction(from, to) > 0 ? [{ column, fig, from, to }] : []
      })
    )
  return {
    kind: tooLow.length ? 'part' : house ? 'house' : always.length ? 'one' : 'depends',
    one: house || tooLow.length ? undefined : always[0]?.column,
    winners: moving,
    prices,
    ...shared
  }
}
/** From one value to the other with its unit, as the tabs write them. */
export const fromTo = (fig: Judged, from: number, to: number) =>
  [fixed(from, digits[fig]), '→', fixed(to, digits[fig]), names()[fig].unit].join(' ')
/** Much of a described house is assumed: its figures are not yet those of its study. */
export const isRough = (columns: readonly Column[]) => columns.some(({ inputs }) => isEstimate(inputs))
