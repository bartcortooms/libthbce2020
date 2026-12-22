import {
  compile as compileDesign,
  compileBioclimatic,
  explainBalance,
  explainComfort,
  loadClimate,
  simulate,
  siteOf,
  teachingClimate
} from '../dist/index.js'
import { curvesOf } from './studio/curves.js'
import { figuresOf } from './studio/figures.js'

// The full devices and heat balances stay here and are served one UTC day at a time.
let hours

// An expanded envelope study (for example an imported RSEE) has a building in place of a compact site.
const compile = (house, climate) =>
  house?.building && !house.site ? compileBioclimatic(house, climate) : compileDesign(house, climate)

function observe(hour) {
  const bbio = hours.bbio[hour],
    comfort = hours.comfort[hour],
    energy = hours.energy[hour]
  return {
    hour,
    bbio,
    comfort,
    energy,
    ...(bbio ? { balance: explainBalance(bbio.groups[0]) } : {}),
    ...(comfort ? { discomfort: explainComfort(comfort) } : {})
  }
}

// "What to change?" asks for dozens of runs under one weather: parse it once.
let lastKey, lastClimate
async function climateFor(location, thBC, thD) {
  if (thBC === undefined && thD === undefined) return teachingClimate(location)
  const key = JSON.stringify([location, thBC.id, thBC.bbioOnly, thBC.csv.length, thD?.id, thD?.csv.length])
  if (key !== lastKey) [lastKey, lastClimate] = [key, await loadClimate({ location, thBC, thD })]
  return lastClimate
}

self.onmessage = async ({ data }) => {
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
      self.postMessage({
        type: 'probe',
        token: data.token,
        figures: figuresOf(await simulate(compile(data.house, climate), {}))
      })
      return
    }
    if (data.type !== 'run') throw new TypeError('Expected a run, a day or a probe request.')
    const { house, thBC, thD } = data
    const climate = await climateFor(siteOf(house), thBC, thD)
    const study = compile(house, climate)
    const { hours: rows, ...report } = await simulate(study, {
      hours: 'all',
      heatBudget: true,
      onProgress(progress) {
        self.postMessage({ type: 'progress', run: data.run, ...progress })
      }
    })
    hours = rows
    const curves = curvesOf(rows)
    self.postMessage(
      { type: 'result', run: data.run, shell: study.kind === 'bioclimatic', report, curves },
      Object.values(curves).flatMap(mode => Object.values(mode).map(values => values.buffer))
    )
  } catch (error) {
    self.postMessage({
      type: 'error',
      run: data.run,
      token: data.token,
      message: error instanceof Error ? error.message : String(error)
    })
  }
}
