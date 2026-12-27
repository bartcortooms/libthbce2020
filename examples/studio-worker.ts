import {
  explainBalance,
  explainComfort,
  loadClimate,
  simulate,
  siteOf,
  teachingClimate,
  withBbioProfile,
  withComfortProfile
} from '../dist/index.js'
import { prepare } from './studio/compile.ts'
import { curvesOf } from './studio/curves.ts'
import { figuresOf, indicators } from './studio/figures.ts'
import { makeUpOf } from './studio/make-up.ts'
import { legal } from './studio/tools.ts'
import type { Climate, ClimateInput, ClimateCsv, ClimateLocation, HourlyResults } from '../dist/index.js'
import type { HourRecord, Order, Series, WorkerInput } from './studio/types.ts'

/** The page speaks of legal days, the library counts in UTC. */
const legalDays = Array.from({ length: 8760 }, (_, hour) => legal(hour)[0])

// The full devices and heat balances stay here and are served one UTC day at a time.
let hours: HourlyResults | undefined

function observe(hour: number): HourRecord {
  const bbio = hours!.bbio[hour],
    comfort = hours!.comfort[hour],
    energy = hours!.energy[hour]
  return {
    hour,
    bbio,
    comfort,
    energy,
    ...(bbio ? { balance: explainBalance(bbio.groups[0]) } : {}),
    ...(comfort ? { discomfort: explainComfort(comfort) } : {})
  }
}

// The list of settings asks for dozens of runs under one weather: parse it once.
let lastKey: string | undefined, lastClimate: Climate
async function climateFor(location: ClimateLocation, thBC: WorkerInput['weather']['thBC'], thD?: ClimateCsv) {
  if (thBC === undefined && thD === undefined) return teachingClimate(location)
  const key = JSON.stringify([location, thBC.id, thBC.bbioOnly, thBC.csv.length, thD?.id, thD?.csv.length])
  if (key !== lastKey) [lastKey, lastClimate] = [key, await loadClimate({ location, thBC, thD } as ClimateInput)]
  return lastClimate
}

/** The hypotheses that explain most in real studies, for each figure: docs/validation.md. */
const assume = (study: ReturnType<typeof prepare>, fig: 'bbio' | 'dh' | undefined) =>
  fig === 'bbio'
    ? withBbioProfile(study, 'hypotheses:air-between-storeys')
    : fig === 'dh'
      ? withComfortProfile(study, 'hypotheses:opaque-sun+bridge-sun')
      : study

self.onmessage = async ({ data }: MessageEvent<Order>) => {
  try {
    if (data.type === 'day') {
      const day = data.day
      if (!Number.isInteger(day) || day < 0 || day > 364 || !hours) throw new RangeError('Select a completed day.')
      const rows = []
      for (let hour = day * 24; hour < day * 24 + 24; hour++) rows.push(observe(hour))
      self.postMessage({ type: 'day', day, run: data.run, rows })
      return
    }
    if (data.type === 'probe') {
      // An annual run of a candidate change: figures and ceilings only, no hourly records.
      const climate = await climateFor(siteOf(data.house), data.thBC, data.thD)
      const study = assume(prepare(data.house, climate), data.assumed)
      const report = await simulate(study, data.fig ? { indicators: indicators[data.fig] } : {})
      self.postMessage({
        type: 'probe',
        figures: data.parts ? { ...figuresOf(report), makeUp: makeUpOf(report) } : figuresOf(report)
      })
      return
    }
    if (data.type !== 'run') throw new TypeError('Expected a run, a day or a probe request.')
    const { house, thBC, thD } = data
    const climate = await climateFor(siteOf(house), thBC, thD)
    const study = prepare(house, climate)
    const { hours: rows, ...report } = await simulate(study, {
      hours: 'all',
      heatBudget: true,
      heatBudgetDays: legalDays,
      onIndicator(early) {
        self.postMessage({ type: 'early', run: data.run, figures: figuresOf(early) })
      },
      onProgress(progress) {
        self.postMessage({ type: 'progress', run: data.run, ...progress })
      }
    })
    hours = rows
    const curves = curvesOf(rows)
    self.postMessage(
      { type: 'result', run: data.run, shell: study.kind === 'bioclimatic', report, curves },
      // `self` is typed as a window. In a worker the second argument is the list of what is handed over.
      Object.values(curves).flatMap(mode =>
        Object.values(mode as Record<string, Series>).map(values => values.buffer)
      ) as WindowPostMessageOptions
    )
  } catch (error) {
    self.postMessage({
      type: 'error',
      run: (data as { run?: number }).run,
      message: error instanceof Error ? error.message : String(error)
    })
  }
}
