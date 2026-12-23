import { monthOfHour, type LedgerEntry } from './method/simulation/ledger/energy-ledger.js'

/** Signed, group-owned Th-B ledger terms. Lighting has its own meter and its recovered heat is already in gains. */
export interface HeatBalance {
  readonly heatingKWh: number
  readonly coolingKWh: number
  readonly lightingKWh: number
  readonly gainsKWh: number
  readonly lossesKWh: number
  readonly storageKWh: number
  readonly residualKWh: number
}

type Origin = Pick<LedgerEntry, 'subjectId' | 'subjectType' | 'kind' | 'component' | 'componentId' | 'bayIndex' | 'orientation' | 'citation' | 'attribution'>
export interface HeatBudgetLine extends Readonly<Origin> {
  readonly annualKWh: number
  /** January through December, UTC. */
  readonly monthlyKWh: readonly number[]
}

export interface HeatBudget {
  /** Produced gains + heating − cooling − losses − storage = signed closure residual. */
  readonly annual: HeatBalance
  readonly months: readonly (HeatBalance & { readonly month: number })[]
  /** Categories can mix per-element and aggregate entries in different hours. Sum each line once. */
  readonly lines: readonly HeatBudgetLine[]
}

const column = {
  'need-heating': 'heatingKWh', 'need-cooling': 'coolingKWh', lighting: 'lightingKWh',
  gain: 'gainsKWh', loss: 'lossesKWh', storage: 'storageKWh', residual: 'residualKWh'
} satisfies Record<LedgerEntry['kind'], keyof HeatBalance>

function balance() {
  return { heatingKWh: 0, coolingKWh: 0, lightingKWh: 0, gainsKWh: 0, lossesKWh: 0, storageKWh: 0, residualKWh: 0 }
}

/** Streaming reduction. Retain twelve sums per origin, without keeping the individual hours. */
export function budgetRecorder() {
  type Row = { origin: Origin, monthlyWh: number[] }
  const sources: Row[] = []
  // One level per field: a year brings hundreds of thousands of lines, too many to write a text key for each.
  const root = new Map<unknown, unknown>()
  function add(entry: LedgerEntry) {
    const { subjectType, subjectId, kind, component, componentId, bayIndex, orientation, citation, attribution } = entry
    // Identifiers are caller data. A tuple also keeps two differing citations or split methods separate.
    let level = root
    for (const part of [subjectType, subjectId, kind, component, componentId, bayIndex, orientation, attribution]) {
      let next = level.get(part) as Map<unknown, unknown> | undefined
      if (next === undefined) level.set(part, next = new Map())
      level = next
    }
    let row = level.get(citation) as Row | undefined
    if (row === undefined) {
      const origin: Origin = {
        subjectType, subjectId, kind, component, citation, attribution,
        ...(componentId === undefined ? {} : { componentId }),
        ...(bayIndex === undefined ? {} : { bayIndex }),
        ...(orientation === undefined ? {} : { orientation })
      }
      row = { origin, monthlyWh: Array<number>(12).fill(0) }
      level.set(citation, row)
      sources.push(row)
    }
    const index = monthOfHour(entry.hour)
    row.monthlyWh[index] = row.monthlyWh[index]! + entry.quantity
  }

  function finish(): HeatBudget {
    const annual = balance()
    const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, ...balance() }))
    const lines: HeatBudgetLine[] = []
    for (const { origin, monthlyWh } of sources) {
      const monthlyKWh = monthlyWh.map(wh => wh / 1000)
      const annualKWh = monthlyKWh.reduce((total, kWh) => total + kWh, 0)
      const field = column[origin.kind]
      annual[field] += annualKWh
      monthlyKWh.forEach((value, i) => { months[i]![field] += value })
      lines.push({ ...origin, annualKWh, monthlyKWh })
    }
    return { annual, months, lines }
  }
  return { add, finish }
}
