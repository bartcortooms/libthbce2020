// The fast Bbio. The library reads, checks and completes a house; this hands the numbers to the engine and gives the result back.
//
//   const fast = await fastBbio(bytesOfTheWasmFile)
//   const { bbio, heatingNeeds, coolingNeeds, lightingNeeds } = fast.bbio(study)     // or throws Refused, with a code
//
// All variants of a house that share one climate object share its weather and the sun on their surfaces.
import * as lib from './library.js'
import { cepOf, hourColumnsCep, numbersOfCep, preparedCep, rulesOfCep } from './cep.js'
import { hourColumnsDh, numbersOfDh, preparedDh, rulesOfDh } from './dh.js'
import { numbersOf, preparedBbio, rulesOf, weatherOf } from './layout.js'
import { Refused, refusals } from './refusal.js'
export { Refused, refusals }
export { supported, supportedCep, supportedDh, unsupported } from './rules.js'
export { cepOf, hourColumnsCep, numbersOfCep, preparedCep, rulesOfCep }
export { hourColumnsDh, numbersOfDh, preparedDh, rulesOfDh }
export { numbersOf, preparedBbio, rulesOf, weatherOf }

/** The library is the reference: a study that it refuses at the start of the year has no answer here either. Whatever it throws there is a refusal. */
function requireLibrary(study, indicator) {
  try { lib.startYear(study, indicator) } catch (error) { throw new Refused('LIBRARY', error.message) }
}

/** A house that the engine cannot calculate with, or a function of the library that the bridge asks for a value, is a refusal too.
 *  What JavaScript or WebAssembly throws by itself is a mistake here, and stays an error, unless the library refuses the study too. */
const MISTAKES = [TypeError, RangeError, ReferenceError, WebAssembly.RuntimeError]
const orStopped = (indicator, calculate) => (study, options) => {
  try { return calculate(study, options) } catch (error) {
    if (error instanceof Refused) throw error
    requireLibrary(study, indicator)
    throw MISTAKES.some(kind => error instanceof kind) ? error : new Refused('STOPPED', error.message)
  }
}

/** What `hours` holds for each hour, in this order. */
export const hourColumns = ['heatingAuthorized', 'coolingAuthorized', 'shutters', 'openAreaM2', 'airOutsideWK', 'windowsWK', 'sunToRoomsW',
  'sunInGlassAndSkyW', 'sunToAirW', 'wallsAndBridgesW', 'lightingW', 'freeOperativeC', 'heatingW', 'coolingW', 'airC', 'surfaceC', 'massC', 'operativeC',
  'openingFlowKgS', 'humidityKgPerKg']

export async function fastBbio(wasm) {
  const { instance } = await WebAssembly.instantiate(wasm, {})
  const { memory, alloc, numbers, output, failed, numbers_out: out, flat_start: start, flat_place: place, flat_leave: leave, flat_rules: rules, flat_bbio: run, flat_dh: runDh, flat_cep: runCep } = instance.exports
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
  const places = { 'Th-BC': new WeakMap(), 'Th-D': new WeakMap() }, sets = new Map()
  const closed = new FinalizationRegistry(leave)
  const placeOf = (climate, scenario) => {
    const known = places[scenario]
    if (!known.has(climate)) {
      const id = checked(place(...give(weatherOf(climate, scenario))))
      known.set(climate, id)
      closed.register(climate, id)
    }
    return known.get(climate)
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
    const where = placeOf(climate, 'Th-BC'), set = rulesFor(ids)
    const n = checked(run(where, set, ...give(house), ...(follow ? give(follow) : [0, 0]), hours ? 1 : 0))
    const v = new Float64Array(memory.buffer, out(), n).slice()
    const [bbio, heatingNeeds, coolingNeeds, lightingNeeds, ...days] = v.subarray(0, 8)
    const day = index => days[index] || undefined
    return { bbio, heatingNeeds, coolingNeeds, lightingNeeds,
      season: { heatingStartDay: day(0), heatingEndDay: day(1), coolingStartDay: day(2), coolingEndDay: day(3) },
      monthsWh: v.slice(8, 44), ...(hours ? { hours: v.subarray(44) } : {}) }
  }
  /** The same for the DH, with numbers that `numbersOfDh` gave. `follow` has the moisture of the air as a fourth number of each hour. */
  const calculateDh = (climate, ids, house, { hours = false, follow } = {}) => {
    const where = placeOf(climate, 'Th-D'), set = rulesFor(ids)
    const n = checked(runDh(where, set, ...give(house), ...(follow ? give(follow) : [0, 0]), hours ? 1 : 0))
    const v = new Float64Array(memory.buffer, out(), n).slice(), [dh, atLimit, oneAbove, twoAbove, cold] = v
    return { dh, hoursAtLimit: atLimit, hoursOneAbove: oneAbove, hoursTwoAbove: twoAbove, ...(cold ? { coldTank: true } : {}), ...(hours ? { hours: v.subarray(5) } : {}) }
  }
  /** Wh of the year, with numbers that `numbersOfCep` gave. */
  const calculateCep = (climate, ids, house, { hours = false, follow } = {}) => {
    const where = placeOf(climate, 'Th-BC'), set = rulesFor(ids)
    const n = checked(runCep(where, set, ...give(house), ...(follow ? give(follow) : [0, 0]), hours ? 1 : 0))
    const v = new Float64Array(memory.buffer, out(), n).slice(), part = (from, to) => [...v.subarray(from, to)]
    return { used: part(0, 6), bought: part(6, 12), fuel: part(12, 14), panels: part(14, 16), ...(v[16] ? { coldTank: true } : {}), ...(hours ? { hours: v.subarray(17) } : {}) }
  }
  /** `begun` when the library has begun a year with this DH in it. */
  const dhOf = (study, options, begun = false) => {
    const prepared = preparedDh(study), numbers = numbersOfDh(prepared), rules = rulesOfDh(prepared)
    if (!begun) requireLibrary(study, 'dh')
    return calculateDh(study.climate, rules, numbers, options)
  }
  return {
    calculate,
    calculateDh,
    calculateCep,
    /** Cep and Cep,nr in kWh of primary energy for each m². The DH of the study is a part of them.
     *  @throws {Refused} where the library has to be used: before any calculation, but for ALTITUDE, which needs the DH, and STOPPED. */
    cep: orStopped('cep', (study, options) => {
      const prepared = preparedCep(study), numbers = numbersOfCep(prepared, study.climate), rules = rulesOfCep(prepared)
      requireLibrary(study, 'cep')
      const { dh } = dhOf(study, {}, true), year = calculateCep(study.climate, rules, numbers, options)
      return { ...cepOf(prepared, dh, year), ...(year.coldTank ? { coldTank: true } : {}), ...(year.hours ? { hours: year.hours } : {}) }
    }),
    /** Degree hours of discomfort.
     *  @throws {Refused} before any calculation but for STOPPED, where the library has to be used. */
    dh: orStopped('dh', (study, options) => dhOf(study, options)),
    /** @throws {Refused} before any calculation but for STOPPED, where the library has to be used. */
    bbio: orStopped('bbio', (study, options) => {
      const prepared = preparedBbio(study), numbers = numbersOf(prepared), rules = rulesOf(prepared)
      requireLibrary(study, 'bbio')
      return calculate(study.climate, rules, numbers, options)
    })
  }
}
