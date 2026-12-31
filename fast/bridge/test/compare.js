// The fast Bbio beside the library, in the results and in every hour. Usage: node compare.js [first seed] [number of houses]
import { readFileSync } from 'node:fs'
import { hourColumns, fastBbio } from '../index.js'
import { randomHouse } from './random-house.js'
import { yearOf } from './weather.js'
export const T = await import('../../../dist/index.js')
export const wasm = new URL('../../thbce.wasm', import.meta.url)
export const fast = await fastBbio(readFileSync(wasm))

const sum = (list, value) => list.reduce((total, item) => total + value(item), 0)
/** What the library has of an hour, in the columns of the fast calculation. */
const theirs = {
  heatingAuthorized: g => +g.heatingAuthorized, coolingAuthorized: g => +g.coolingAuthorized,
  shutters: g => sum(g.bays, bay => bay.shade?.rprot ?? 0), openAreaM2: g => sum(g.bays, bay => bay.opening?.actualM2 ?? 0),
  airOutsideWK: g => g.model.airOutsideWK, windowsWK: g => g.model.surfaceOutsideWK,
  sunToRoomsW: g => sum(g.bays, bay => bay.fs1W), sunInGlassAndSkyW: g => sum(g.bays, bay => bay.fs2W + bay.ftvcW), sunToAirW: g => sum(g.bays, bay => bay.fs3W),
  lightingW: g => g.lightingW, freeOperativeC: g => g.freeOperativeC, heatingW: g => g.heatingW, coolingW: g => g.coolingW,
  airC: g => g.end.airC, surfaceC: g => g.end.surfaceC, massC: g => g.end.massC, operativeC: g => g.end.operativeC
}
/** What counts as the size of a quantity, where a difference is measured against it. */
const scale = { heatingAuthorized: 1, coolingAuthorized: 1, shutters: 1, openAreaM2: 1, airOutsideWK: 30, windowsWK: 10, sunToRoomsW: 1000, sunInGlassAndSkyW: 1000, sunToAirW: 1000,
  lightingW: 100, freeOperativeC: 20, heatingW: 1000, coolingW: 1000, airC: 20, surfaceC: 20, massC: 20, operativeC: 20 }

/** The largest difference of all hours, and the first above the tolerance. */
export function hoursApart(theirHours, ours, tolerance) {
  const width = hourColumns.length
  let most = 0, first
  theirHours.forEach(({ groups: [group] }, hour) => {
    hourColumns.forEach((name, k) => {
      const read = theirs[name]
      if (!read) return
      const a = read(group), b = ours[hour * width + k], off = Math.abs(a - b) / Math.max(scale[name], Math.abs(a))
      if (off > most) most = off
      if (off > tolerance && !first) first = { hour, name, library: a, fast: b }
    })
  })
  return { most, ...(first ? { first } : {}) }
}

/**
 * Three comparisons. `points` and `result`: the Bbio, and the largest relative difference of the four figures of the year. `free`: every hour, each calculation by itself, where the smallest difference can
 * grow in a house that opens its windows. `most` and `first`: every hour, with the fast one starting each hour from the temperatures of the library.
 */
export async function compare(study, tolerance = 1e-8) {
  const report = await T.simulate(study, { indicators: ['bbio'], hours: 'all' })
  if (report.bbio?.value === undefined) return { library: JSON.stringify(report.bbio).slice(0, 300) }
  let own, led
  try {
    own = fast.bbio(study, { hours: true })
    led = fast.bbio(study, { hours: true, follow: Float64Array.from(report.hours.bbio.flatMap(({ groups: [{ end }] }) => [end.airC, end.surfaceC, end.massC])) })
  } catch (error) { return { refused: error.code ?? String(error) } }
  const { value, detail: { components } } = report.bbio
  const apart = answer => Math.max(...[[value, answer.bbio], [components.heatingNeeds, answer.heatingNeeds], [components.coolingNeeds, answer.coolingNeeds], [components.lightingNeeds, answer.lightingNeeds]]
    .map(([a, b]) => Math.abs(a - b) / Math.max(1, Math.abs(a))))
  return { value, points: Math.abs(value - own.bbio), result: apart(own), free: hoursApart(report.hours.bbio, own.hours, tolerance).most, ledResult: apart(led), ...hoursApart(report.hours.bbio, led.hours, tolerance) }
}

const climates = new Map()
export async function climateOf(declaration) {
  const location = T.siteOf(declaration), key = JSON.stringify(location)
  if (!climates.has(key)) climates.set(key, await T.loadClimate({ location, thBC: yearOf(location.zone) }))
  return climates.get(key)
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [from = 0, count = 8] = process.argv.slice(2).map(Number)
  const example = T.exampleHouse('electric'), base = T.bioclimaticDeclaration(T.compile(example, T.teachingClimate(T.siteOf(example))))
  const lines = []
  for (let seed = from; seed < from + count; seed++) {
    climates.clear()
    const { house } = randomHouse(seed, base)
    for (const profile of ['published', 'closest']) {
      let line
      try {
        const study = T.withBbioProfile(T.compileBioclimatic(house, await climateOf(house)), profile)
        line = await compare(study)
      } catch (error) { line = { library: String(error.message).slice(0, 300) } }
      lines.push({ seed, profile, ...line })
      console.log(JSON.stringify(lines.at(-1)))
    }
  }
  const ran = lines.filter(line => line.most !== undefined), worst = key => Math.max(0, ...ran.map(line => line[key]))
  console.log(`${ran.length} years compared, ${lines.filter(line => line.refused).length} refused by the fast one, ${lines.filter(line => line.library).length} by the library. ` +
    `Largest difference: ${worst('points').toFixed(4)} points of Bbio, results ${worst('result').toExponential(1)}, hours ${worst('free').toExponential(1)}. Each hour from the temperatures of the library: ` +
    `results ${worst('ledResult').toExponential(1)}, hours ${worst('most').toExponential(1)}. Years with results more than 1e-9 apart: ${ran.filter(line => line.result > 1e-9).length}, with an hour above 1e-8: ${ran.filter(line => line.first).length}`)
}
