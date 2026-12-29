import {
  closestToOfficialResults,
  explainBalance,
  explainComfort,
  loadClimate,
  simulate,
  siteOf,
  teachingClimate
} from '../dist/index.js'
import { prepare } from './studio/compile.ts'
import { isInParts } from './studio/parts.ts'
import { yearOfParts } from './studio/parts-year.ts'
import { plantOf, yearOnPlant } from './studio/plant-year.ts'
import type { Amounts } from './studio/building-energy.ts'
import { curvesOf } from './studio/curves.ts'
import { figuresOf, figuresOfRun, indicators, mains } from './studio/figures.ts'
import { makeUpOf } from './studio/make-up.ts'
import { legal } from './studio/tools.ts'
import type { Climate, ClimateInput, ClimateCsv, ClimateLocation, HourlyResults, Progress } from '../dist/index.js'
import type {
  AnnualReport,
  Curves,
  Declared,
  Figures,
  HourRecord,
  Order,
  Part,
  Rules,
  Run,
  Series,
  WorkerInput
} from './studio/types.ts'

/** The page speaks of legal days, the library counts in UTC. */
const legalDays = Array.from({ length: 8760 }, (_, hour) => legal(hour)[0])

// The full devices and heat balances stay here and are served one UTC day at a time.
let hours: HourlyResults | undefined
/** The summer of each part of a building in parts. */
let summers: Awaited<ReturnType<typeof yearOfParts>>['summers'] = []

function observe(hour: number, part?: Part): HourRecord {
  const own: Pick<HourlyResults, 'bbio' | 'comfort' | 'energy'> =
      part === undefined ? hours! : { bbio: [], comfort: summers[part] ?? [], energy: [] },
    bbio = own.bbio[hour],
    comfort = own.comfort[hour],
    energy = own.energy[hour]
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

/** The rules that come closest to official results, as far as we know them: docs/validation.md. */
const assume = (study: ReturnType<typeof prepare>, rules: Rules) =>
  rules === 'text' ? study : closestToOfficialResults(study)

/** Puts the Cep of a house in its report where its plant serves other buildings too, and gives the curves of its picture. */
async function addPlant(
  report: AnnualReport,
  house: Declared,
  climate: Climate,
  rules: Rules,
  tell: { progress?: (progress: Progress) => void; figures?: (amounts: Amounts) => void } = {}
): Promise<Curves> {
  const shared = plantOf(house),
    year = shared && (await yearOnPlant(shared, climate, { assume: study => assume(study, rules), ...tell }))
  Object.assign(report, year?.amounts)
  return year?.curves ?? {}
}

type Made = Pick<Run, 'shell' | 'report' | 'curves' | 'parts'>
/** The year goes to the page. Its curves are handed over and not copied. */
const send = (run: number, year: Made) =>
  self.postMessage(
    { type: 'result', run, ...year },
    // `self` is typed as a window. In a worker the second argument is the list of what is handed over.
    [year.curves, ...(year.parts ?? []).map(part => part?.curves ?? {})].flatMap(curves =>
      Object.values(curves as Curves).flatMap(mode =>
        Object.values(mode as Record<string, Series>).map(values => values.buffer)
      )
    ) as WindowPostMessageOptions
  )

self.onmessage = async ({ data }: MessageEvent<Order>) => {
  try {
    if (data.type === 'day') {
      const day = data.day
      if (!Number.isInteger(day) || day < 0 || day > 364 || !hours) throw new RangeError('Select a completed day.')
      const rows = []
      for (let hour = day * 24; hour < day * 24 + 24; hour++) rows.push(observe(hour, data.part))
      self.postMessage({ type: 'day', day, part: data.part, run: data.run, rows })
      return
    }
    if (data.type === 'probe') {
      // An annual run of a candidate change: figures and ceilings only, no hourly records.
      const climate = await climateFor(siteOf(data.house), data.thBC, data.thD)
      if (isInParts(data.house)) {
        const { report, parts } = await yearOfParts(data.house, climate, {
            figs: data.fig ? [data.fig] : mains,
            assume: study => assume(study, data.rules)
          }),
          figures = figuresOfRun({ report, parts })
        self.postMessage({ type: 'probe', figures: data.parts ? { ...figures, makeUp: makeUpOf(report) } : figures })
        return
      }
      const study = assume(prepare(data.house, climate), data.rules)
      const report = await simulate(study, data.fig ? { indicators: indicators[data.fig] } : {})
      if ((data.fig ?? 'cep') === 'cep') await addPlant(report, data.house, climate, data.rules)
      self.postMessage({
        type: 'probe',
        figures: data.parts ? { ...figuresOf(report), makeUp: makeUpOf(report) } : figuresOf(report)
      })
      return
    }
    if (data.type !== 'run') throw new TypeError('Expected a run, a day or a probe request.')
    const { house, thBC, thD } = data
    const climate = await climateFor(siteOf(house), thBC, thD)
    const early = (figures: Figures) => self.postMessage({ type: 'early', run: data.run, figures }),
      onProgress = (progress: Progress) => self.postMessage({ type: 'progress', run: data.run, ...progress })
    if (isInParts(house)) {
      const year = await yearOfParts(house, climate, {
        figs: mains,
        days: legalDays,
        assume: study => assume(study, data.rules),
        progress: onProgress,
        early: (report, parts) => early(figuresOfRun({ report, parts }))
      })
      hours = year.hours
      summers = year.summers
      return send(data.run, {
        shell: false,
        report: year.report,
        curves: { ...curvesOf(hours!), ...year.energy },
        parts: year.parts
      })
    }
    const study = assume(prepare(house, climate), data.rules)
    const { hours: rows, ...report } = await simulate(study, {
      hours: 'all',
      heatBudget: true,
      heatBudgetDays: legalDays,
      onIndicator: report => early(figuresOf(report)),
      onProgress
    })
    hours = rows
    summers = []
    if (plantOf(house)) early(figuresOf(report))
    const energy = await addPlant(report, house, climate, data.rules, {
      progress: onProgress,
      figures: amounts => early(figuresOf({ ...report, ...amounts }))
    })
    send(data.run, { shell: study.kind === 'bioclimatic', report, curves: { ...curvesOf(rows), ...energy } })
  } catch (error) {
    self.postMessage({
      type: 'error',
      run: (data as { run?: number }).run,
      message: error instanceof Error ? error.message : String(error)
    })
  }
}
