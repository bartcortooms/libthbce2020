// Runs the real calculation for the example house and for single changes to it, and writes what the
// mock-up draws to donnees.js. Usage, from the repository root after `npm run build`:
//   node mockups/visuels/outils/capture.mjs
import { readFile, writeFile } from 'node:fs/promises'
import { gunzipSync, gzipSync } from 'node:zlib'
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.document = { documentElement: {}, getElementById: () => null }
const root = new URL('../../../', import.meta.url)
const { compile, simulate, loadClimate, siteOf } = await import(new URL('dist/index.js', root))
const { declare, defaults, massing, systemKeys } = await import(new URL('examples/studio/model.js', root))
const { withHeatwave, zones, climates, stationOf } = await import(new URL('examples/studio/weather.js', root))
const { withSun } = await import(new URL('examples/weather/sun.js', root))
const { steps } = await import(new URL('examples/studio/changes.js', root))
const { closedBehind } = await import(new URL('examples/studio/glazing.js', root))

const csv = async file => gunzipSync(await readFile(new URL('examples/weather/' + file + '.csv.gz', root))).toString()
let lastKey, lastClimate
async function climateOf(house, zone, future) {
  const key = zone + (future === 'now' ? '' : '.' + future)
  if (key !== lastKey) {
    const year = await csv(key), changed = await csv(key + '.summer'), { latitude, longitude } = stationOf(zone)
    lastClimate = await loadClimate({ location: siteOf(house),
      thBC: { csv: withSun(year, latitude, longitude), id: 'open-' + key, source: 'open year' },
      thD: { csv: withSun(withHeatwave(year, changed), latitude, longitude), id: 'open-' + key + '-heatwave', source: 'open year with a heatwave' } })
    lastKey = key
  }
  return lastClimate
}
const round = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits
const g = row => row.groups[0]

// name: [family, reader, scale]. Stored as 16-bit integers of value × scale.
const series = {
  bOut: ['bbio', r => r.outdoorC, 100], bOp: ['bbio', r => g(r).mean.operativeC, 100], bFree: ['bbio', r => g(r).freeOperativeC, 100],
  bAir: ['bbio', r => g(r).mean.airC, 100], bSurf: ['bbio', r => g(r).mean.surfaceC, 100], bMass: ['bbio', r => g(r).mean.massC, 100],
  bPrev: ['bbio', r => g(r).previousMassC, 100],
  bHeat: ['bbio', r => g(r).heatingW, 1], bCool: ['bbio', r => g(r).coolingW, 1], bLight: ['bbio', r => g(r).lightingW, 10],
  bSun: ['bbio', r => g(r).flows.solarInjectedW, 1], bInt: ['bbio', r => g(r).flows.internalInjectedW, 1],
  bTrans: ['bbio', r => g(r).flows.transmissionLossW, 1], bVent: ['bbio', r => g(r).flows.ventilationLossW, 1], bStore: ['bbio', r => g(r).flows.storageW, 1],
  hEi: ['bbio', r => g(r).model.airOutsideWK, 10], hEs: ['bbio', r => g(r).model.surfaceOutsideWK, 100], hEm: ['bbio', r => g(r).model.massOutsideWK, 100],
  sunA: ['bbio', r => g(r).flows.solarAirW, 1], sunS: ['bbio', r => g(r).flows.solarSurfaceW, 1], sunM: ['bbio', r => g(r).flows.solarMassW, 1],
  intA: ['bbio', r => g(r).flows.internalAirW, 1], intS: ['bbio', r => g(r).flows.internalSurfaceW, 1], intM: ['bbio', r => g(r).flows.internalMassW, 1],
  inA: ['bbio', r => g(r).inputs.airW, 1], inS: ['bbio', r => g(r).inputs.surfaceW, 1], inM: ['bbio', r => g(r).inputs.massW, 1],
  bOcc: ['bbio', r => g(r).occupied ? 1 : 0, 1], bAuth: ['bbio', r => (g(r).heatingAuthorized ? 1 : 0) + (g(r).coolingAuthorized ? 2 : 0), 1],
  dOut: ['comfort', r => r.outdoorC, 100], dOp: ['comfort', r => r.operativeC, 100], dLim: ['comfort', r => r.correctedComfortC, 100],
  dEx: ['comfort', r => r.degreeHours, 100], dCount: ['comfort', r => (r.occupied ? 1 : 0) + (r.adaptiveComfortPeriod ? 2 : 0), 1],
  dOpen: ['comfort', r => r.openingAreaM2 ?? 0, 100], dFlow: ['comfort', r => r.openingFlowM3PerHour ?? 0, 1], dSun: ['comfort', r => r.solar.fs1W, 1],
  dAir: ['comfort', r => r.end.airC, 100], dRad: ['comfort', r => r.end.radiantC, 100], dMass: ['comfort', r => r.end.massC, 100], dRoll: ['comfort', r => r.rollingOutdoorC, 100],
  eOut: ['energy', r => r.outdoorC, 100], eHeat: ['energy', r => r.electricityWh.heating, 1], eWater: ['energy', r => r.electricityWh.ecs, 1],
  eLight: ['energy', r => r.electricityWh.lighting, 10], eVent: ['energy', r => r.electricityWh.ventilationAuxiliary, 10], eDist: ['energy', r => r.electricityWh.distributionAuxiliary, 10],
  eUseful: ['energy', r => r.usefulHeatingWh, 1], eGiven: ['energy', r => r.services.heating.suppliedWh, 1], eDraw: ['energy', r => r.ecsWaterWh, 1],
  eCharge: ['energy', r => r.storage?.suppliedChargeWh ?? 0, 1], eTank: ['energy', r => r.storage?.zoneTemperaturesC[3] ?? 0, 100],
  eCop: ['energy', r => r.airWater?.effectiveCop ?? 0, 100], eIn: ['energy', r => r.end.operativeC, 100]
}
function pack(rows) {
  const count = Object.keys(series).length, data = new Int16Array(count * 8760)
  Object.values(series).forEach(([mode, read, scale], index) => {
    // Hour-to-hour differences compress better; the page adds them up again.
    let last = 0
    for (let hour = 0; hour < 8760; hour++) {
      const value = Math.max(-32000, Math.min(32000, Math.round(read(rows[mode][hour]) * scale)))
      data[index * 8760 + hour] = value - last // wraps in 16 bits, and so does the sum
      last = value
    }
  })
  return gzipSync(Buffer.from(data.buffer), { level: 9 }).toString('base64')
}

const limitsOf = report => ({ bbio: report.limits.maxima.value.bbio.raw, dh: report.limits.dh.value.dhMaxRaw, cep: report.limits.maxima.value.cep.raw, cepNr: report.limits.maxima.value.cepNr.raw })
async function run(patch, full) {
  const inputs = { ...defaults, ...patch }, house = declare(inputs)
  const climate = await climateOf(house, inputs.zone, inputs.future)
  const { hours, ...report } = await simulate(compile(house, climate), full ? { hours: 'all', heatBudget: true } : {})
  const figures = { bbio: round(report.bbio.value, 4), dh: round(report.dh.value, 3), cep: round(report.cep.value, 4), cepNr: round(report.cepNr.value, 4), final: round(report.finalEnergy.value, 1) }
  const out = { patch, figures, limits: limitsOf(report) }
  if (!full) return out
  const a = report.finalEnergy.detail.annual, cep = report.cep.detail
  return { ...out, inputs, massing: massing(house), needs: report.bbio.detail.components, points: report.bbio.detail.weightedComponents, area: report.bbio.detail.referenceSurface.value,
    maxima: { base: report.limits.maxima.value.bbio.base, coefficients: report.limits.maxima.value.bbio.coefficients, edition: report.limits.maxima.value.edition },
    dh: { hours: report.dh.detail.hoursAtOrAboveComfort, plus1: report.dh.detail.hoursAtOrAboveComfortPlusOneDegree, plus2: report.dh.detail.hoursAtOrAboveComfortPlusTwoDegrees },
    lines: report.heatBudget.lines.map(({ component, componentId, bayIndex, orientation, monthlyKWh }) => ({ component, componentId, bayIndex, orientation, monthlyKWh: monthlyKWh.map(v => round(v, 2)) })),
    energy: { uses: a.electricity.consumed, useful: a.heatingNeed.usefulRoomWh, generated: a.services.heating.suppliedEnergy, water: a.ecsWaterDemand, pipes: a.services.ecs.freshDemand, charge: a.tankCharge?.suppliedCharge,
      posts: Object.fromEntries(Object.entries(cep.byCarrier.electricity.byPost)), factor: cep.byCarrier.electricity.factor,
      allowance: cep.coolingForfait?.finalKwhPerM2 ?? 0, allowanceMod: cep.coolingForfait?.climateAltitudeModulation, low: cep.coolingForfait?.lowerThreshold, high: cep.coolingForfait?.upperThreshold },
    model: { airSurface: g(hours.bbio[0]).model.airSurfaceWK, surfaceMass: g(hours.bbio[0]).model.surfaceMassWK, capacity: g(hours.bbio[0]).model.capacityJK },
    hours: pack(hours) }
}

const named = steps(), options = {}
const add = (key, id, patch) => (options[key] ??= []).push({ id, patch })
for (const key of ['wall', 'roof', 'q4']) for (const [value] of named[key]) add(key, String(value), { [key]: value })
for (const [value] of named.glass) add('glass', String(value), { glass: value, protectedU: closedBehind(defaults, value) })
for (const value of [1, 2, 3, 4, 5]) add('inertia', String(value), { inertia: value })
for (const value of [3, 6, 8.5, 11, 13.5, 16]) add('bay', String(value), { bay: value })
for (const [open, side] of [[20, 20], [40, 40], [40, 80], [80, 80]]) add('open', open + '-' + side, { open, side })
for (const value of [7, 10, 13, 16]) add('width', String(value), { width: value })
for (const zone of zones) add('zone', zone, { zone })
for (const future of climates) add('future', future, { future })
for (const system of systemKeys) add('system', system, { system })

// Houses whose 8,760 hours the mock-up can draw.
const drawn = [['base', {}], ['inertia:5', { inertia: 5 }], ['bay:16', { bay: 16 }], ['glass:0.9', { glass: 0.9, protectedU: closedBehind(defaults, 0.9) }],
  ['open:20-20', { open: 20, side: 20 }], ['system:shutters', { system: 'shutters' }], ['zone:H3', { zone: 'H3' }], ['future:27c', { future: '27c' }]]
const houses = {}
for (const [id, patch] of drawn) { houses[id] = await run(patch, true); console.log(id, JSON.stringify(houses[id].figures), (houses[id].hours.length / 1024 | 0) + ' kB') }
for (const [key, list] of Object.entries(options)) for (const option of list) {
  const same = Object.entries(option.patch).every(([k, v]) => defaults[k] === v)
  const result = same ? houses.base : houses[key + ':' + option.id] ?? await run(option.patch, false)
  Object.assign(option, { figures: result.figures, limits: result.limits })
  console.log(key, option.id, JSON.stringify(option.figures))
}
const text = JSON.stringify({ defaults, series: Object.entries(series).map(([name, [, , scale]]) => [name, scale]), houses, options })
await writeFile(new URL('../donnees.js', import.meta.url), '// Captured by outils/capture.mjs from the real calculation. Do not edit.\nwindow.DONNEES = ' + text + '\n')
console.log((text.length / 1024 | 0) + ' kB')
