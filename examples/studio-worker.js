import { compile as compileDesign, compileBioclimatic, explainBalance, explainComfort, loadClimate, simulate, siteOf, teachingClimate } from '../dist/index.js'

let hours

// An expanded envelope study (for example an imported RSEE) has a building in place of a compact site.
const compile = (house, climate) => house?.building && !house.site ? compileBioclimatic(house, climate) : compileDesign(house, climate)

const sum = record => {
  let total = 0
  for (const key in record) total += record[key]
  return total
}

// Only numeric teaching curves cross the worker boundary. The full devices and
// heat balances stay here and are served one UTC day at a time.
function profiles({ bbio, comfort, energy }) {
  const curve = (rows, read) => Float32Array.from(rows, read)
  const values = {}
  if (bbio.length) {
    const g = r => r.groups[0]
    values.bbio = {
      outdoor: curve(bbio, r => r.outdoorC),
      operative: curve(bbio, r => g(r).mean.operativeC),
      free: curve(bbio, r => g(r).freeOperativeC),
      mass: curve(bbio, r => g(r).end.massC),
      heating: curve(bbio, r => g(r).heatingW),
      cooling: curve(bbio, r => g(r).coolingW),
      lighting: curve(bbio, r => g(r).lightingW),
      solar: curve(bbio, r => g(r).flows.solarInjectedW),
      internal: curve(bbio, r => g(r).flows.internalInjectedW),
      transmission: curve(bbio, r => g(r).flows.transmissionLossW),
      ventilation: curve(bbio, r => g(r).flows.ventilationLossW),
      storage: curve(bbio, r => g(r).flows.storageW)
    }
  }
  if (comfort.length) values.comfort = {
    outdoor: curve(comfort, r => r.outdoorC),
    operative: curve(comfort, r => r.operativeC),
    limit: curve(comfort, r => r.correctedComfortC),
    excess: curve(comfort, r => r.degreeHours),
    opening: curve(comfort, r => r.openingAreaM2 ?? 0),
    occupied: curve(comfort, r => r.occupied && r.adaptiveComfortPeriod ? 1 : 0),
    solar: curve(comfort, r => r.solar?.fs1W ?? 0),
    mass: curve(comfort, r => r.end.massC)
  }
  if (energy.length) {
    const first = energy[0]
    values.energy = {
      imports: curve(energy, r => sum(r.importedWh) + (r.gasWh ? sum(r.gasWh) : 0) + (r.woodWh ? sum(r.woodWh) : 0)),
      electricity: curve(energy, r => sum(r.importedWh)),
      used: curve(energy, r => sum(r.electricityWh)),
      heating: curve(energy, r => r.usefulHeatingWh),
      water: curve(energy, r => r.ecsWaterWh),
      operative: curve(energy, r => r.end.operativeC)
    }
    if (first.gasWh) values.energy.gas = curve(energy, r => sum(r.gasWh))
    if (first.woodWh) values.energy.wood = curve(energy, r => sum(r.woodWh))
    if (first.storage) {
      values.energy.charge = curve(energy, r => r.storage.suppliedChargeWh)
      values.energy.tank = curve(energy, r => r.storage.zoneTemperaturesC[3])
    }
    if (first.airWater) {
      values.energy.compressor = curve(energy, r => r.airWater.consumedWh)
      values.energy.shortfall = curve(energy, r => r.airWater.remainingWh)
      values.energy.cop = curve(energy, r => r.airWater.effectiveCop ?? 0)
    }
    if (first.photovoltaic) {
      values.energy.production = curve(energy, r => r.photovoltaic.productionWh)
      values.energy.exported = curve(energy, r => r.photovoltaic.exportedWh)
    }
  }
  return values
}

function observe(hour) {
  const bbio = hours.bbio[hour], comfort = hours.comfort[hour], energy = hours.energy[hour]
  return { hour, bbio, comfort, energy,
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
      // A quick annual run of a candidate change: indicators only, no hourly records.
      const climate = await climateFor(siteOf(data.house), data.thBC, data.thD)
      const report = await simulate(compile(data.house, climate), {})
      const values = {}
      for (const key of ['bbio', 'dh', 'cep', 'cepNr', 'finalEnergy']) if (report[key]?.status === 'computed') values[key] = report[key].value
      self.postMessage({ type: 'probe', token: data.token, id: data.id, values })
      return
    }
    if (data.type !== 'run') throw new TypeError('Expected a run, a day or a probe request.')
    const { house, thBC, thD } = data
    // Two years of full records would not fit beside each other on a small device.
    hours = undefined
    const climate = await climateFor(siteOf(house), thBC, thD)
    const study = compile(house, climate)
    const { hours: rows, ...report } = await simulate(study, {
      hours: 'all', heatBudget: true,
      onProgress(progress) { self.postMessage({ type: 'progress', run: data.run, ...progress }) }
    })
    hours = rows
    const curves = profiles(rows)
    self.postMessage({ type: 'result', run: data.run, shell: study.kind === 'bioclimatic', report, curves },
    Object.values(curves).flatMap(mode => Object.values(mode).map(values => values.buffer)))
  } catch (error) {
    self.postMessage({ type: 'error', run: data.run, token: data.token, id: data.id, message: error instanceof Error ? error.message : String(error) })
  }
}
