// The fast DH beside the library, in the result and in every hour. Usage: node compare-dh.js [first seed] [number of houses]
import { hourColumnsDh, preparedDh } from '../index.js'
import { T, fast } from './compare.js'
import { randomHouse } from './random-house.js'
import { withBlinds } from './random-blinds.js'
import { withAir } from './random-air.js'
import { withEquipment } from './random-equipment.js'
import { withBackup } from './random-backup.js'
import { instantHouse, withoutTank } from './random-instant.js'
import { withGasWater } from './random-gas-water.js'
import { withStove } from './random-stove.js'
import { withFans } from './random-fans.js'
import { withSeveral } from './random-several.js'
import { withPumps } from './random-pumps.js'
import { withBuffer, withCircuits } from './random-tanks.js'
import { summerOf, yearOf } from './weather.js'

/** What the library has of an hour, in the columns of the fast calculation, and what counts as the size of a quantity. */
const theirs = {
  heatingAuthorized: [1, hour => +hour.heatingAuthorized], correctedComfortC: [20, hour => hour.correctedComfortC],
  openAreaM2: [1, hour => hour.openingAreaM2 ?? 0], airOutsideWK: [30, hour => hour.enteringAirConductanceWK], windowsWK: [10, hour => hour.glazingConductanceWK],
  sunToRoomsW: [1000, hour => hour.solar.fs1W], sunToAirW: [1000, hour => hour.solar.fs3W],
  wallsAndBridgesW: [1000, hour => hour.solar.opaqueSolarW + hour.solar.opaqueColdSkyW + hour.solar.bridgeSolarW + hour.solar.bridgeColdSkyW],
  heatToAirW: [100, hour => hour.internalConvectiveW + hour.hotWaterRecovery.convectiveW + (hour.fan?.injectedHeatW ?? 0)], heatToSurfacesW: [100, hour => hour.internalRadiativeW + hour.hotWaterRecovery.radiativeW],
  heatingW: [1000, hour => hour.usefulHeatingW], openingFlowKgS: [0.1, hour => hour.openingMassKgPerS ?? 0],
  airC: [20, hour => hour.end.airC], surfaceC: [20, hour => hour.end.surfaceC], massC: [20, hour => hour.end.massC], operativeC: [20, hour => hour.end.operativeC],
  humidityKgPerKg: [0.01, hour => hour.end.humidityKgPerKg]
}

export function dhHoursApart(rows, ours, tolerance, without = []) {
  const width = hourColumnsDh.length
  let most = 0, first
  rows.forEach((row, hour) => hourColumnsDh.forEach((name, k) => {
    if (!theirs[name] || without.includes(name)) return
    const [scale, read] = theirs[name], a = read(row), b = ours[hour * width + k], off = Math.abs(a - b) / Math.max(scale, Math.abs(a))
    if (!(off <= most)) most = off
    if (!(off <= tolerance) && !first) first = { hour, name, library: a, fast: b }
  }))
  return { most, ...(first ? { first } : {}) }
}

/** The report of the library does not have the heat that the pipes, their pump and the boiler leave in the rooms, nor the air of rooms that are aired by hand. The temperatures show whether it is right. */
export function notReported(study) {
  const { declarations } = preparedDh(study)
  if (!declarations) return ['openingFlowKgS']
  return declarations.emitter.kind.includes('HYDRONIC') || declarations.standaloneGasHotWaterInstallation ? ['heatToAirW', 'heatToSurfacesW'] : []
}

/** As `compare` for the Bbio. `value`, `result` and `ledResult` are in degree hours, and `result` and `ledResult` are differences. */
export async function compareDh(study, tolerance = 1e-8) {
  const report = await T.simulate(study, { indicators: ['dh'], hours: 'all' })
  if (report.dh?.value === undefined) return { library: JSON.stringify(report.dh).slice(0, 300) }
  const rows = report.hours.comfort
  const without = notReported(study)
  let own, led
  try {
    own = fast.dh(study, { hours: true })
    led = fast.dh(study, { hours: true, follow: Float64Array.from(rows.flatMap(({ end }) => [end.airC, end.surfaceC, end.massC, end.humidityKgPerKg])) })
  } catch (error) { return { refused: error.code ? error.message : String(error) } }
  const { value } = report.dh, free = dhHoursApart(rows, own.hours, tolerance, without)
  return { value, result: Math.abs(value - own.dh), free: free.most, ...(free.first ? { freeFirst: free.first } : {}), ledResult: Math.abs(value - led.dh), ...dhHoursApart(rows, led.hours, tolerance, without) }
}

const climates = new Map()
export async function summerAt(declaration) {
  const location = T.siteOf(declaration), key = JSON.stringify(location)
  if (!climates.has(key)) climates.set(key, await T.loadClimate({ location, thD: summerOf(location.zone) }))
  return climates.get(key)
}

/** Both years of the place: the typical one for the energy, and the hot one. `fresh`: not those that another house has used. */
export async function yearsAt(declaration, fresh = false) {
  const location = T.siteOf(declaration), key = 'both ' + JSON.stringify(location)
  const { bbioOnly: _, ...year } = yearOf(location.zone)
  if (fresh || !climates.has(key)) climates.set(key, await T.loadClimate({ location, thBC: year, thD: summerOf(location.zone) }))
  return climates.get(key)
}

export const examples = Object.fromEntries(['electric', 'air-air', 'air-water', 'gas', 'electric-pv', 'double-flow', 'pellet'].map(name => {
  const house = T.exampleHouse(name), study = T.compile(house, T.teachingClimate(T.siteOf(house)))
  return [name, T.declaration(study)]
}))
const floor = T.exampleFloorPv()
examples.floor = T.declaration(T.compile(floor, T.teachingClimate(T.siteOf(floor))))
const combi = T.exampleCombi()
examples.combi = T.declaration(T.compile(combi, T.teachingClimate(T.siteOf(combi))))
const gasWater = T.exampleGasWater()
examples.gasWater = T.declaration(T.compile(gasWater, T.teachingClimate(T.siteOf(gasWater))))
const instant = instantHouse(T.exampleHouse('electric'))
examples.instant = T.declaration(T.compile(instant, T.teachingClimate(T.siteOf(instant))))
const rooms = T.bioclimaticDeclaration(T.compile(T.exampleHouse('electric'), T.teachingClimate(T.siteOf(T.exampleHouse('electric')))))
/** The full declaration of an example with the rooms of a random house in it, and equipment at random. `air`: `extract`, `humidity` or `balanced`, or any.
 *  `more` with the word `pumps`: also a heat pump for the rooms alone, an electric element in the tank of a heat pump, or hot water from the gas boiler.
 *  With the word `buffer`: a buffer tank for the heating. With `circuits` beside `pumps`: radiators on a circuit of their own beside a heated floor.
 *  With the word `instant`: an electric heater without a tank. With `backup`: an electric heater behind a weak heat pump. With `several`: equal heat pumps in place of one. With `fans`: ceiling fans. With `blinds`: Venetian blinds, and `blinds at dusk` when every control goes by the light. With `stove`: a pellet stove beside electric heaters. With `heater`: a gas water heater. With `high`: at its own altitude, up to 1,500 m, and not at most at 390 m. */
export const randomFull = (seed, air, more = '') => {
  const { house } = randomHouse(seed, rooms), { location } = house.building
  // High up, the correction for altitude takes the moisture of the outdoor air below zero in some hours (AMB-368).
  if (!more.includes('high')) location.altitude = Math.min(location.altitude, 390)
  const full = withAir(seed, withEquipment(seed, examples, house), examples['double-flow'], air)
  if (more.includes('blinds')) withBlinds(seed, full.building, more.includes('blinds at dusk') ? 1 : undefined)
  if (more.includes('instant')) return withoutTank(seed, full, examples)
  if (more.includes('heater')) return withGasWater(seed, full, examples)
  if (more.includes('stove')) withStove(seed, full, examples)
  const pumped = more.includes('pumps') ? withPumps(seed, full, examples) : full
  if (more.includes('circuits')) withCircuits(seed, pumped)
  if (more.includes('buffer')) withBuffer(seed, pumped)
  if (more.includes('fans')) withFans(seed, full)
  const helped = more.includes('backup') ? withBackup(seed, pumped) : pumped
  return more.includes('several') ? withSeveral(seed, helped) : helped
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [from = 0, count = 8] = process.argv.slice(2, 4).map(Number), more = process.argv[4], lines = []
  for (let seed = from; seed < from + count; seed++) {
    climates.clear()
    const full = randomFull(seed, undefined, more)
    for (const profile of ['published', 'closest']) {
      let line
      try { line = await compareDh(T.withComfortProfile(T.compileDeclaration(full, await summerAt(full)), profile)) }
      catch (error) { line = { library: String(error.message).slice(0, 300) } }
      lines.push({ seed, profile, ...line })
      console.log(JSON.stringify(lines.at(-1)))
    }
  }
  const ran = lines.filter(line => line.most !== undefined), worst = key => Math.max(0, ...ran.map(line => line[key])).toExponential(1)
  console.log(`${ran.length} years compared, ${lines.filter(line => line.refused).length} refused by the fast one, ${lines.filter(line => line.library).length} by the library. ` +
    `Largest difference: DH ${worst('result')} °C·h, hours ${worst('free')}. Each hour from the state of the library: DH ${worst('ledResult')} °C·h, hours ${worst('most')}. ` +
    `Years with an hour above 1e-8: ${ran.filter(line => line.first).length}`)
}
