// The fast Bbio. The library reads, checks and completes a house; this hands the numbers to the engine and gives the result back.
//
//   const fast = await fastBbio(bytesOfTheWasmFile)
//   const { bbio, heatingNeeds, coolingNeeds, lightingNeeds } = fast.bbio(study)     // or throws Refused, with a code
//
// All variants of a house that share one climate object share its weather and the sun on their surfaces.
import { numbersOf, preparedBbio, rulesOf, weatherOf } from './layout.js'
export { Refused, refusals } from './refusal.js'
export { supported, unsupported } from './rules.js'
export { numbersOf, preparedBbio, rulesOf, weatherOf }

/** What `hours` holds for each hour, in this order. */
export const hourColumns = ['heatingAuthorized', 'coolingAuthorized', 'shutters', 'openAreaM2', 'airOutsideWK', 'windowsWK', 'sunToRoomsW',
  'sunInGlassAndSkyW', 'sunToAirW', 'wallsAndBridgesW', 'lightingW', 'freeOperativeC', 'heatingW', 'coolingW', 'airC', 'surfaceC', 'massC', 'operativeC',
  'openingFlowKgS', 'humidityKgPerKg']

export async function fastBbio(wasm) {
  const { instance } = await WebAssembly.instantiate(wasm, {})
  const { memory, alloc, numbers, output, failed, numbers_out: out, flat_start: start, flat_place: place, flat_leave: leave, flat_rules: rules, flat_bbio: run } = instance.exports
  const checked = result => {
    if (result >= 0) return result
    throw new Error(new TextDecoder().decode(new Uint8Array(memory.buffer, output(), failed())))
  }
  const give = values => {
    const at = numbers(values.length)
    new Float64Array(memory.buffer, at, values.length).set(values)
    return [at, values.length]
  }
  checked(start())
  const places = new WeakMap(), sets = new Map()
  const closed = new FinalizationRegistry(leave)
  const placeOf = climate => {
    if (!places.has(climate)) {
      const id = checked(place(...give(weatherOf(climate))))
      places.set(climate, id)
      closed.register(climate, id)
    }
    return places.get(climate)
  }
  const rulesFor = ids => {
    const key = ids.join()
    if (!sets.has(key)) {
      const text = new TextEncoder().encode(key), at = alloc(text.length)
      new Uint8Array(memory.buffer, at, text.length).set(text)
      sets.set(key, checked(rules(at, text.length)))
    }
    return sets.get(key)
  }
  /** The result for numbers that `numbersOf` gave. `follow` is for a test: air, surface and mass at the end of every hour of another calculation. */
  const calculate = (climate, ids, house, { hours = false, follow } = {}) => {
    const where = placeOf(climate), set = rulesFor(ids)
    const n = checked(run(where, set, ...give(house), ...(follow ? give(follow) : [0, 0]), hours ? 1 : 0))
    const v = new Float64Array(memory.buffer, out(), n).slice()
    const [bbio, heatingNeeds, coolingNeeds, lightingNeeds, ...days] = v.subarray(0, 8)
    const day = index => days[index] || undefined
    return { bbio, heatingNeeds, coolingNeeds, lightingNeeds,
      season: { heatingStartDay: day(0), heatingEndDay: day(1), coolingStartDay: day(2), coolingEndDay: day(3) },
      monthsWh: v.slice(8, 44), ...(hours ? { hours: v.subarray(44) } : {}) }
  }
  return {
    calculate,
    /** @throws {Refused} before any calculation, where the library has to be used. */
    bbio(study, options) {
      const prepared = preparedBbio(study)
      return calculate(study.climate, rulesOf(prepared), numbersOf(prepared), options)
    }
  }
}
