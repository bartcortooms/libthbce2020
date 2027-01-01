// The fast Cep beside the library, in the result and in every hour. Usage: node compare-cep.js [first seed] [number of houses] [more: pumps, instant, backup, cooled, several, fans, stove, heater, high, together, buffer, circuits]
import { hourColumnsCep, preparedCep } from '../index.js'
import { prepareThermodynamicWaterHeaterHour } from '../../../dist/method/simulation/thermodynamic-water-heater-tank-hour.js'
import { T, fast } from './compare.js'
import { examples, randomFull, yearsAt } from './compare-dh.js'
import { withCooling } from './random-cooling.js'
import { withSeveral } from './random-several.js'
import { withEnergy } from './random-energy.js'

/** What the library has of an hour, in the columns of the fast calculation, and what counts as the size of a quantity. */
const theirs = {
  heatingAuthorized: [1, hour => +hour.heatingAuthorized], heatingW: [1000, hour => hour.usefulHeatingWh],
  heatingWh: [1000, hour => hour.electricityWh.heating], hotWaterWh: [1000, hour => hour.electricityWh.ecs], lightingWh: [100, hour => hour.electricityWh.lighting],
  fansWh: [100, hour => hour.electricityWh.ventilationAuxiliary], pumpsWh: [100, hour => hour.electricityWh.distributionAuxiliary],
  heatingFuelWh: [1000, hour => hour.gasWh?.heating ?? hour.woodWh?.heating ?? 0], hotWaterGasWh: [1000, hour => hour.gasWh?.ecs ?? 0],
  panelsWh: [1000, hour => hour.photovoltaic?.productionWh ?? 0], panelsUsedWh: [1000, hour => hour.photovoltaic?.selfConsumedWh ?? 0],
  airC: [20, hour => hour.end.airC], surfaceC: [20, hour => hour.end.surfaceC], massC: [20, hour => hour.end.massC], operativeC: [20, hour => hour.end.operativeC],
  coolingAuthorized: [1, hour => +(hour.coolingAuthorized ?? false)], coolingW: [1000, hour => hour.services.cooling?.freshWh ?? 0], coolingWh: [1000, hour => hour.electricityWh.cooling],
  humidityKgPerKg: [0.01, hour => hour.humidityKgPerKg],
  tankBottomC: [50, hour => hour.storage?.zoneTemperaturesC[0]], tankTopC: [50, hour => hour.storage?.zoneTemperaturesC[3]]
}

/** With a buffer tank, the power at rest of the heat pump outside the heating season stands under the hot water in the library and under the heating here (docs/fast.md). So only the two together are compared. */
function together(hours) {
  const width = hourColumnsCep.length, [heating, water] = ['heatingWh', 'hotWaterWh'].map(name => hourColumnsCep.indexOf(name)), sums = hours.slice()
  for (let at = 0; at < sums.length; at += width) { sums[at + heating] += sums[at + water]; sums[at + water] = 0 }
  return sums
}
const bothIn = ({ heating, hotWater, ...others }) => ({ ...others, heating: heating + hotWater, hotWater: 0 })
const rowTogether = row => ({ ...row, electricityWh: { ...row.electricityWh, heating: row.electricityWh.heating + row.electricityWh.ecs, ecs: 0 } })

function hoursApart(rows, ours, tolerance) {
  const width = hourColumnsCep.length
  let most = 0, first
  rows.forEach((row, hour) => hourColumnsCep.forEach((name, k) => {
    if (!theirs[name]) return
    const [scale, read] = theirs[name], a = read(row)
    // A house without a tank has no temperatures of it.
    if (a === undefined && name.startsWith('tank')) return
    const b = ours[hour * width + k], off = Math.abs(a - b) / Math.max(scale, Math.abs(a))
    if (!(off <= most)) most = off
    if (!(off <= tolerance) && !first) first = { hour, name, library: a, fast: b }
  }))
  return { most, ...(first ? { first } : {}) }
}

/** The library's own consumption of the year, with the names of `cep().bought`. */
function boughtOf(detail) {
  const { regulatoryFinal: { byCarrier: { electricity, naturalGas, wood } } } = detail
  const { heating, cooling, ecs, lighting, ventilationAuxiliary, distributionAuxiliary } = electricity.importedByPost
  return { heating, hotWater: ecs, lighting, fans: ventilationAuxiliary, pumps: distributionAuxiliary, cooling: detail.coolingForfait.status === 'NOT_APPLICABLE_CLIMATISE' ? cooling : 0, coolingLumpSum: detail.coolingForfait.finalKwhPerM2,
    heatingGas: naturalGas?.importedByPost.heating ?? 0, hotWaterGas: naturalGas?.importedByPost.ecs ?? 0, heatingWood: wood?.importedByPost.heating ?? 0 }
}

/** `result` and `ledResult` are the largest differences of the Cep, the Cep,nr and their parts, in kWh/m². For `led`, each hour starts from the library. */
export async function compareCep(study, tolerance = 1e-8) {
  const report = await T.simulate(study, { indicators: ['cep', 'cepNr'], hours: 'all' })
  if (report.cep?.value === undefined || report.cepNr?.value === undefined) return { library: JSON.stringify(report.cep).slice(0, 300) }
  const buffered = report.hours.energy[0].bufferTank !== undefined, one = buffered ? bothIn : found => found
  const rows = buffered ? report.hours.energy.map(rowTogether) : report.hours.energy, bought = one(boughtOf(report.cep.detail))
  const apart = found => Math.max(Math.abs(found.cep - report.cep.value), Math.abs(found.cepNr - report.cepNr.value),
    ...Object.entries(bought).map(([name, value]) => Math.abs(value - one(found.bought)[name])))
  let own, led
  try {
    preparedCep(study)
    own = fast.cep(study, { hours: true })
    led = fast.cep(study, { hours: true, follow: Float64Array.from(rows.flatMap(({ end, humidityKgPerKg }) => [end.airC, end.surfaceC, end.massC, humidityKgPerKg])) })
  } catch (error) { return { refused: error.code ? error.message : String(error) } }
  const hours = found => buffered ? together(found.hours) : found.hours, free = hoursApart(rows, hours(own), tolerance)
  return { value: report.cep.value, result: apart(own), free: free.most, ...(free.first ? { freeFirst: free.first } : {}), ledResult: apart(led), ...hoursApart(rows, hours(led), tolerance) }
}

/** The heat pump that heats the air of the rooms also heats the tank, in place of the machine of its own that the tank had (AMB-300). */
function heatWaterToo({ building: { zones: [{ usage, groups: [group] }] }, installation: { house, components, services } }) {
  const [rooms, water] = [services.HEATING, services.DOMESTIC_HOT_WATER].map(name => components.find(({ id }) => id === name))
  if (!rooms.generator?.kind?.startsWith('AIR_OUTDOOR_RECYCLED_AIR') || water.system?.generator?.upstreamSource !== 'EXTERIOR_AIR') throw new Error('This house has no two machines that can be one.')
  water.system.generator.idleRatio = { status: 'THAT_OF_THE_ROOM_MACHINE', generatorId: rooms.generator.generatorId }
  const tank = prepareThermodynamicWaterHeaterHour(water.system, 'TH_C', { group, usage }).initialCheckpoint()
  water.start.thc.thermodynamicWaterHeater = tank
  house.thc.initialCheckpoint.state.recoveredWaterHeat = tank.recoveredForNextHour
}
/** As `randomFull`, with what only the energy use reads. `more` with the word `cooled`: also with an air conditioner. */
export const randomEnergy = (seed, air, more = '') => {
  const full = withEnergy(seed, randomFull(seed, air, more), examples)
  const cooled = more.includes('cooled') ? withCooling(seed, full, examples) : full
  if (more.includes('together')) heatWaterToo(cooled)
  return more.includes('several') ? withSeveral(seed, cooled) : cooled
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [from = 0, count = 8] = process.argv.slice(2, 4).map(Number), more = process.argv[4], lines = []
  for (let seed = from; seed < from + count; seed++) {
    let full
    try { full = randomEnergy(seed, undefined, more) } catch (error) { console.log(JSON.stringify({ seed, not: error.message })); continue }
    for (const profile of ['published', 'closest']) {
      let line
      try { line = await compareCep(T.withEnergyProfile(T.compileDeclaration(full, await yearsAt(full)), profile)) }
      catch (error) { line = { library: String(error.message).slice(0, 300) } }
      lines.push({ seed, profile, ...line })
      console.log(JSON.stringify(lines.at(-1)))
    }
  }
  const ran = lines.filter(line => line.most !== undefined), worst = key => Math.max(0, ...ran.map(line => line[key])).toExponential(1)
  console.log(`${ran.length} years compared, ${lines.filter(line => line.refused).length} refused by the fast one, ${lines.filter(line => line.library).length} by the library. ` +
    `Largest difference: Cep and its parts ${worst('result')} kWh/m², hours ${worst('free')}. Each hour from the state of the library: Cep ${worst('ledResult')} kWh/m², hours ${worst('most')}. ` +
    `Years with an hour above 1e-8: ${ran.filter(line => line.first).length}`)
}
