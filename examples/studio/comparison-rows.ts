// The rows of the comparison: the results against their ceilings, what differs between the houses, and what the results are
// made of. The table around them is in comparison-view.ts.
import { inWords, type Change } from './changes.ts'
import { endsOf, warmer, warmerFigures } from './comparison.ts'
import type { Column } from './comparison.ts'
import { uses } from './curves.ts'
import type { Child } from './dom.ts'
import { between } from './ends.ts'
import { useNames } from './energy.ts'
import { digits, incomparable, names, staysLow, tightest, tooClose } from './figures.ts'
import { fixed, L } from './i18n.ts'
import { direction } from './lessons.ts'
import { h } from './live.ts'
import { loweredToday, notLowered } from './lowered-weather.ts'
import { declare } from './model.ts'
import type { Figures, Judged, MakeUp } from './types.ts'

export const known = (column: Column) => endsOf(column)[0]
/** One row: its name, and what stands in each column. */
export interface Row {
  key: string
  label: Child
  cells: Child[]
  class?: string
}

/** By how much the page lowers the summer of today in some of these columns. */
const loweredHere = (columns: Column[]) =>
  Math.max(0, ...columns.filter(({ why }) => !why).map(({ inputs }) => loweredToday(inputs)))
/** Whether the columns set a summer of today that is lowered beside one of a warmer climate, which is not. */
const mixed = (columns: Column[]) =>
  new Set(columns.filter(({ why }) => !why).map(({ inputs }) => inputs.future === 'now')).size > 1

// ---- The results
/** The bar of a result. All of a row have one scale, so that they can be compared by eye. */
function bar(value: number, limit: number | undefined, top: number, tone: string) {
  const at = (x: number) => (100 * x) / top + '%'
  return h(
    'span.gauge',
    { 'aria-hidden': 'true' },
    h('i', { class: tone, style: { width: at(value) } }),
    limit === undefined ? null : h('i.limit', { style: { left: at(limit) } })
  )
}
/** The difference with the house, in words where it hardly shows. */
function gap(value: number, house: number | undefined, places: number, own: boolean, plain = false) {
  if (own || house === undefined) return null
  const way = plain ? 0 : direction(house, value)
  if (Math.abs(value - house) < 0.5 * 10 ** -places) return h('small.gap', L('pareil', 'the same'))
  return h('small.gap', { class: ['less', '', 'more'][way + 1] }, fixed(value - house, places, true))
}
const waiting = () => h('span.waiting', { title: L('Calcul en cours', 'Being calculated') }, '…')
/** The ceiling that decides. While no wood is bought Cep and Cep,nr are one value, and the nearer of their two ceilings counts. */
const judge = (item: Figures, key: Judged, joint: boolean) =>
  joint && key === 'cep' ? tightest(item, 'cep') : { limit: item.limits[key], over: Boolean(item.over[key]) }
export function results(columns: Column[], key: Judged, rough: boolean, joint: boolean): Row | undefined {
  const all = columns.map(known),
    { name, short, unit } = names()[key],
    having = all.filter(item => item?.values[key] !== undefined) as Figures[]
  if (!having.length && all.every(Boolean)) return
  const top = 1.12 * Math.max(...having.flatMap(item => [item.values[key]!, judge(item, key, joint).limit ?? 0]), 1e-9),
    by = loweredHere(columns),
    blind = incomparable(key, ...having),
    least = Math.min(...having.map(({ values }) => values[key]!)),
    // With two columns the difference says it.
    marks =
      !blind &&
      columns.length > 2 &&
      having.length === all.length &&
      having.some(({ values }) => direction(least, values[key]!))
  return {
    key,
    class: 'result',
    label: [
      h('b', name),
      h('small', short + ', ' + unit),
      // Of a building in parts the table has one DH.
      key === 'dh' && having.some(({ dhOf }) => dhOf)
        ? h('small', L('de la partie la plus haute', 'of the highest part'))
        : null,
      key === 'dh' && by && mixed(columns) ? h('small', L('climat futur ', 'future climate ') + notLowered(by)) : null
    ],
    cells: columns.map((column, i) => {
      const figures = all[i],
        value = figures?.values[key]
      if (column.why) return null
      if (!figures) return waiting()
      if (value === undefined) return h('small', L('pas calculé', 'not calculated'))
      const { limit, over } = judge(figures, key, joint),
        low = staysLow(figures, key)
      return [
        h('span.amount', h('b', between(endsOf(column), key)), gap(value, all[0]?.values[key], digits[key], !i, blind)),
        bar(value, limit, top, rough || low ? 'plain' : over ? 'over' : ''),
        h(
          'small.said',
          low ? h('span', L('compté trop bas', 'counted too low')) : null,
          marks && !direction(least, value)
            ? h('b.least', value === least ? L('le plus bas', 'lowest') : L('aussi bas', 'as low'))
            : null,
          limit === undefined
            ? null
            : h(
                'span',
                { class: over && !rough ? 'over' : '' },
                (over && !rough ? L('dépasse ', 'above ') : L('plafond ', 'ceiling ')) + fixed(limit, digits[key])
              )
        )
      ]
    })
  }
}

// ---- What each one changes
export function differences(columns: Column[]): Row[] {
  const [house] = columns,
    keys = new Map<Change['key'], string>()
  for (const { changes } of columns) for (const { key, label } of changes) keys.set(key, label)
  return [...keys].map(([key, label]) => ({
    key: 'set-' + key,
    label,
    cells: columns.map(({ inputs, changes, why }) => {
      if (why) return null
      const change = changes.find(item => item.key === key)
      if (key === 'own') return change ? h('b', change.text) : h('span.same', '–')
      const told = inWords(key, inputs)
      if (change) return h('b', { title: change.detail }, told)
      // A setting that went along with another one differs without being a change of its own.
      return h(inWords(key, house.inputs) === told ? 'span.same' : 'b', told)
    })
  }))
}

// ---- Where the difference comes from
/** What a row reads of a column: 'later' while it is still to come, nothing where there is none. */
type Read = (makeUp: MakeUp, column: Column) => number | 'later' | undefined
/** `plain`: more of it is neither good nor bad by itself. */
function amounts(
  columns: Column[],
  key: string,
  label: Child,
  {
    places = 0,
    plain = false,
    unsure
  }: {
    places?: number
    plain?: boolean
    /** Whether the difference between two columns cannot be told. */
    unsure?: (house: Column, column: Column) => boolean
  },
  read: Read
): Row | undefined {
  const all = columns.map(column => {
      const makeUp = known(column)?.makeUp
      return makeUp ? read(makeUp, column) : 'later'
    }),
    [house] = all
  if (columns.every(({ why }, i) => why || !all[i])) return
  return {
    key,
    label,
    class: plain ? 'plain' : '',
    cells: columns.map((column, i) => {
      const value = all[i]
      if (column.why) return null
      if (value === 'later') return waiting()
      if (value === undefined) return h('span.same', '–')
      if (!i || typeof house !== 'number' || unsure?.(columns[0], column)) return h('span.amount', fixed(value, places))
      return h(
        'span.amount',
        { class: direction(house, value) ? '' : 'same' },
        fixed(value, places),
        Math.abs(value - house) < 0.5 * 10 ** -places ? null : gap(value, house, places, false)
      )
    })
  }
}
/** What is bought. More than one energy adds up, and only the sum is more or less. */
function purchases(columns: Column[], short: boolean) {
  const names = {
      electricity: L('Électricité', 'Electricity'),
      naturalGas: L('Gaz', 'Gas'),
      wood: L('Bois', 'Wood'),
      networkHeat: L('Réseau de chaleur', 'Heat network')
    },
    carriers = Object.entries(names) as [keyof typeof names, string][],
    met = carriers.filter(([carrier]) => columns.some(column => known(column)?.makeUp?.bought?.[carrier])),
    several = met.length > 1
  return [
    ...met.map(([carrier, label]) =>
      amounts(
        columns,
        'buy-' + carrier,
        label,
        { plain: several || short },
        ({ bought }) => bought && (bought[carrier] ?? 0)
      )
    ),
    several
      ? amounts(
          columns,
          'buy-all',
          L('En tout', 'In all'),
          { plain: short },
          ({ bought }) => bought && Object.values(bought).reduce((sum, kwh) => sum + kwh, 0)
        )
      : undefined
  ]
}
interface Group {
  key: string
  title: string
  unit: string
  rows: Row[]
}
/** What the results are made of, in the order of the results. */
export function makeUps(columns: Column[]): Group[] {
  const fine = { places: 1 },
    unsure = (...two: [Column, Column]) => {
      const [a, b] = two.map(warmerFigures)
      return Boolean(a && b && tooClose('dh', a, b))
    },
    by = loweredHere(columns),
    /** The energy of a house whose tank cannot keep up. */
    short = incomparable('cep', ...columns.map(known)),
    energyOf = { places: 1, unsure: () => short },
    named = useNames(columns[0] && declare(columns[0].inputs)),
    group = (key: string, title: string, unit: string, rows: (Row | undefined)[]) => ({
      ...{ key, title, unit },
      rows: rows.filter(row => row !== undefined)
    })
  return [
    group('needs', L('Les besoins', 'The needs'), L('points de Bbio', 'points of Bbio'), [
      amounts(columns, 'need-heating', L('Chauffage', 'Heating'), fine, ({ need }) => need?.heating),
      amounts(columns, 'need-cooling', L('Froid', 'Cooling'), fine, ({ need }) => need?.cooling),
      amounts(columns, 'need-lighting', L('Éclairage', 'Lighting'), fine, ({ need }) => need?.lighting)
    ]),
    group('summer', L('L’été', 'The summer'), '', [
      amounts(columns, 'hot', L('Heures trop chaudes', 'Hours too hot'), {}, ({ hot }) => hot),
      amounts(
        columns,
        'warmer',
        [L('DH vers 2050, à +2,7 °C', 'DH around 2050, at +2.7 °C'), by ? h('small', notLowered(by)) : null],
        { unsure },
        (_, column) => {
          const figures = warmerFigures(column)
          return figures ? figures.values.dh : warmer(column) && 'later'
        }
      )
    ]),
    group('energy', L('L’énergie', 'The energy'), names().cep.unit, [
      ...uses.map(use =>
        amounts(columns, 'use-' + use, named[use], energyOf, ({ energy }) => energy && (energy[use] ?? 0))
      ),
      amounts(
        columns,
        'use-allowance',
        L('Forfait d’inconfort d’été', 'Allowance for summer discomfort'),
        fine,
        ({ energy }) => energy && (energy.allowance ?? 0)
      )
    ]),
    group('bought', L('Ce qui est acheté', 'What is bought'), L('kWh par an', 'kWh a year'), purchases(columns, short))
  ]
}
