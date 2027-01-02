// The fast Bbio. The library reads, checks and completes a house; this hands the numbers to the engine and gives the result back.
//
//   const fast = await fastBbio(bytesOfTheWasmFile)
//   const { bbio, heatingNeeds, coolingNeeds, lightingNeeds } = fast.bbio(study)     // or throws Refused, with a code
//
// All variants of a house that share one climate object share its weather and the sun on their surfaces.
import * as lib from './library.js'
import { cepOf, hourColumnsCep, numbersOfCep, preparedCep, rulesOfCep } from './cep.js'
import { cepOfBuilding, endOfAnswer, hourColumnsCepBuilding, hourColumnsCepGroup, isCepBuilding, numbersOfCepBuilding, noticesOf, rulesOfCepBuilding, withDh } from './cep-building.js'
import { hourColumnsDh, isDhBuilding, numbersOfDh, numbersOfDhBuilding, preparedDh, rulesOfDh, rulesOfDhBuilding } from './dh.js'
import { plantIn } from './common-plant.js'
import { cepOfBuildings, cepOfGroups, cepOfZones, dhOfGroups, oneZone, sharedBuildings, sharedZones, twoZones } from './groups.js'
import { cepOfOffices, dhOfOffices, officesOfZone } from './office-groups.js'
import { isBuilding, numbersOf, preparedBbio, rulesOf, rulesOfBuilding, weatherOf } from './layout.js'
import { Refused, refusals } from './refusal.js'
import { READINGS } from './rules.js'
import { cepInAnswer, cepOfUses, dhOfUses, inUse, usesOnPlant } from './uses-on-plant.js'
import { besideUses, beyondEngine, coveredBy, panelsFor, partOf } from './uses-together.js'
export { Refused, refusals }
export { nameInEngine, supported, supportedCep, supportedDh, unsupported } from './rules.js'
export { cepOf, hourColumnsCep, hourColumnsCepBuilding, hourColumnsCepGroup, numbersOfCep, preparedCep, rulesOfCep }
export { hourColumnsDh, numbersOfDh, preparedDh, rulesOfDh }
export { numbersOf, preparedBbio, rulesOf, weatherOf }

/** The library is the reference: a study that it refuses at the start of the year has no answer here either. Whatever it throws there is a refusal. */
const accepted = ask => { try { return ask() } catch (error) { if (error instanceof Refused) throw error; throw new Refused('LIBRARY', error.message) } }
const requireLibrary = (study, indicator) => accepted(() => lib.startYear(study, indicator))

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

/** `most`: climates that the engine keeps at a time, where the year for Bbio and Cep and that for DH count as two. A test takes fewer. */
export async function fastBbio(wasm, most = 64) {
  const { instance } = await WebAssembly.instantiate(wasm, {})
  const { memory, alloc, numbers, output, failed, numbers_out: results, flat_start: start, flat_place: place, flat_leave: leave, flat_rules: rules, flat_bbio: run, building_bbio: runBuilding, building_timetables: takeTimetables, flat_dh: runDh, building_dh: runBuildingDh, flat_cep: runCep, building_cep: runBuildingCep } = instance.exports
  // WebAssembly gives an address as a signed number, which is negative above 2 GB.
  const out = () => results() >>> 0
  const checked = result => {
    if (result >= 0) return result
    throw new Error(new TextDecoder().decode(new Uint8Array(memory.buffer, output() >>> 0, failed())))
  }
  const give = values => {
    const at = numbers(values.length) >>> 0
    new Float64Array(memory.buffer, at, values.length).set(values)
    return [at, values.length]
  }
  checked(start())
  const places = { 'Th-BC': new WeakMap(), 'Th-D': new WeakMap() }, sets = new Map(), calendars = new Map()
  // The engine keeps about 5 MB for a climate. JavaScript says that one is gone only between two tasks, so a long loop that makes climates would fill the memory.
  // So the oldest leaves when there are too many. If it comes back, its weather is handed over again.
  const kept = new Set(), dismiss = entry => { if (kept.delete(entry)) leave(entry.id) }, closed = new FinalizationRegistry(dismiss)
  const placeOf = (climate, scenario) => {
    const known = places[scenario]
    if (!kept.has(known.get(climate))) {
      const values = weatherOf(climate, scenario)
      if (kept.size >= most) dismiss(kept.values().next().value)
      const entry = { id: checked(place(...give(values))) }
      kept.add(entry)
      known.set(climate, entry)
      closed.register(climate, entry)
    }
    return known.get(climate).id
  }
  /** The number that the engine gives to a text, which it gets once. */
  const numbered = (known, key, take) => {
    if (!known.has(key)) {
      const text = new TextEncoder().encode(key), at = alloc(text.length) >>> 0
      new Uint8Array(memory.buffer, at, text.length).set(text)
      known.set(key, checked(take(at, text.length)))
    }
    return known.get(key)
  }
  const rulesFor = ids => numbered(sets, [...READINGS, ...ids].join(), rules)
  const timetables = tables => numbered(calendars, JSON.stringify(tables), takeTimetables)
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
  /** The same for the numbers of a building, with its zones and their groups. The hours are those of each group in turn. */
  const calculateBuilding = (climate, ids, building, sizes, { hours = false } = {}) => {
    const n = checked(runBuilding(placeOf(climate, 'Th-BC'), rulesFor([...ids, ...rulesOfBuilding]), ...give(building), hours ? 1 : 0))
    const v = new Float64Array(memory.buffer, out(), n).slice()
    let at = 0
    const next = count => v.subarray(at, at += count)
    const total = () => { const [bbio, heatingNeeds, coolingNeeds, lightingNeeds, referenceM2] = next(5); return { bbio, heatingNeeds, coolingNeeds, lightingNeeds, referenceM2 } }
    const whole = total()
    const zones = sizes.map(groups => ({ ...total(), groups: Array.from({ length: groups }, () => {
      const [referenceM2, bbio, heatingNeeds, coolingNeeds, lightingNeeds] = next(45)
      return { bbio, heatingNeeds, coolingNeeds, lightingNeeds, referenceM2 }
    }) }))
    return { ...whole, zones, ...(hours ? { hours: v.subarray(at) } : {}) }
  }
  /** The Bbio of a prepared building. A house of one group has a way of its own. */
  const calculateAny = (climate, { prepared, rules, numbers }, options) => isBuilding(prepared)
    ? calculateBuilding(climate, rules, numbers, prepared.building.zones.map(({ groups }) => groups.length), options)
    : calculate(climate, rules, numbers, options)
  const handOver = (prepared, options) => ({ prepared, numbers: numbersOf(prepared, timetables, options), rules: rulesOf(prepared) })
  /** The same for the DH, with numbers that `numbersOfDh` gave. `follow` has the moisture of the air as a fourth number of each hour. */
  const calculateDh = (climate, ids, house, { hours = false, follow } = {}) => {
    const where = placeOf(climate, 'Th-D'), set = rulesFor(ids)
    const n = checked(runDh(where, set, ...give(house), ...(follow ? give(follow) : [0, 0]), hours ? 1 : 0))
    const v = new Float64Array(memory.buffer, out(), n).slice(), [dh, atLimit, oneAbove, twoAbove, cold, extreme] = v
    return { dh, hoursAtLimit: atLimit, hoursOneAbove: oneAbove, hoursTwoAbove: twoAbove, ...noticesOf(cold, extreme), ...(hours ? { hours: v.subarray(6) } : {}) }
  }
  /** The same for flats, offices and teaching. The hours are those of each group in turn. */
  const calculateDhBuilding = (climate, ids, building, { hours = false } = {}) => {
    const n = checked(runBuildingDh(placeOf(climate, 'Th-D'), rulesFor(ids), ...give(building), hours ? 1 : 0))
    const v = new Float64Array(memory.buffer, out(), n).slice(), end = n - (hours ? 8760 * hourColumnsDh.length : 0), [dh, atLimit, oneAbove, twoAbove, cold] = v.subarray(2)
    return { dh, hoursAtLimit: atLimit, hoursOneAbove: oneAbove, hoursTwoAbove: twoAbove, ...noticesOf(cold, v[end - 1]), ...(hours ? { hours: v.subarray(end) } : {}) }
  }
  /** Wh of the year, with numbers that `numbersOfCep` gave. */
  const calculateCep = (climate, ids, house, { hours = false, follow } = {}) => {
    const where = placeOf(climate, 'Th-BC'), set = rulesFor(ids)
    const n = checked(runCep(where, set, ...give(house), ...(follow ? give(follow) : [0, 0]), hours ? 1 : 0))
    const v = new Float64Array(memory.buffer, out(), n).slice(), part = (from, to) => [...v.subarray(from, to)]
    return { used: part(0, 6), bought: part(6, 12), fuel: part(12, 14), panels: part(14, 16), ...noticesOf(v[16], v[17]), ...(hours ? { hours: v.subarray(18) } : {}) }
  }
  /** `begun` when the library has begun a year with this DH in it. */
  /** The same for flats, offices and teaching: the answer of the engine as it is. */
  const calculateCepBuilding = (climate, ids, building, { hours = false } = {}) => {
    const n = checked(runBuildingCep(placeOf(climate, 'Th-BC'), rulesFor(ids), ...give(building), hours ? 1 : 0))
    return new Float64Array(memory.buffer, out(), n).slice()
  }
  const dhOf = (study, options, begun = false) => {
    const prepared = preparedDh(study), several = isDhBuilding(prepared), rules = rulesOfDh(prepared)
    const numbers = several ? numbersOfDhBuilding(prepared, timetables, options) : numbersOfDh(prepared)
    if (!begun) requireLibrary(study, 'dh')
    if (several) return calculateDhBuilding(study.climate, [...rules, ...rulesOfDhBuilding(prepared)], numbers, options)
    return calculateDh(study.climate, rules, numbers, options)
  }
  const unlessRefused = calculate => {
    try { return calculate() } catch (error) {
      if (error instanceof Refused) return {}
      throw error
    }
  }
  /** The DH of each group, from the answer of the engine. Before them it has the highest, and which that is. */
  const groupsInAnswer = count => {
    const v = new Float64Array(memory.buffer, out(), 2 + 7 * count)
    return Array.from({ length: count }, (_, i) => v[2 + 7 * i])
  }
  /** The DH of every group of all zones, one zone after the other. */
  const dhOfEach = shared => {
    const { studies } = shared, { rules, numbers } = dhOfGroups(shared, timetables)
    checked(runBuildingDh(placeOf(studies[0].climate, 'Th-D'), rulesFor(rules), ...give(numbers), 0))
    return groupsInAnswer(studies.length)
  }
  /** A block of flats that share a boiler or solar panels: all its homes, because that is what the boiler or the panels serve. */
  const cepOfAllHomes = (study, prepared, options) => {
    const shared = accepted(() => sharedZones(oneZone([study]), 'cep')), [dh] = dhOfEach(shared), { rules, numbers } = cepOfGroups(shared, timetables, [dh], study.climate)
    return cepOfBuilding(prepared, dh, calculateCepBuilding(study.climate, rules, numbers, options), options?.hours, shared.zones[0].homes[0])
  }
  /** Several groups or zones: `zonesOf` puts them in the order of the building. */
  const together = (indicator, zonesOf, calculate) => ofShared((given, options) => sharedZones(zonesOf(given, options), indicator), calculate)
  const stopped = calculate => {
    try { return calculate() } catch (error) {
      if (error instanceof Refused || MISTAKES.some(kind => error instanceof kind)) throw error
      throw new Refused('STOPPED', error.message)
    }
  }
  const ofShared = (sharedOf, calculate) => (given, options) => stopped(() => calculate(accepted(() => sharedOf(given, options))))
  /** `beside`: for a use that shares lifts or panels with others, what `besideUses` gives. */
  const yearOfUse = (climate, rules, numbers, groups, beside) => {
    const hours = beside?.sharesAny() === true, answer = calculateCepBuilding(climate, rules, numbers, { hours })
    return hours ? partOf([beside], answer, groups) : { answer }
  }
  /** Offices or teaching in several groups. `begun` as above. */
  const dhOfOfficesEach = (zone, begun = false) => {
    const { rules, numbers } = dhOfOffices(zone, timetables)
    if (!begun) accepted(() => lib.startOffices(zone.studies, zone.options, 'dh'))
    checked(runBuildingDh(placeOf(zone.studies[0].climate, 'Th-D'), rulesFor(rules), ...give(numbers), 0))
    return groupsInAnswer(zone.studies.length)
  }
  const officesTogether = {
    dh: zone => ({ groups: dhOfOfficesEach(zone).map(dh => ({ dh })) }),
    cep: (zone, beside) => {
      const { climate } = zone.studies[0], { rules, needsDh, wood, withDhs } = cepOfOffices(zone, timetables, climate, beside?.prepare)
      accepted(() => lib.startOffices(zone.studies, zone.options, 'cep'))
      // Groups that are cooled get no lump sum, and then the DH is not needed.
      const dhs = needsDh ? dhOfOfficesEach(zone, true) : zone.studies.map(() => 0), { answer, electricity } = yearOfUse(climate, rules, withDhs(dhs), dhs.length, beside), [cep, cepNr, areaM2] = answer, { notices } = endOfAnswer(answer, { groups: dhs.length, wood })
      return { cep, cepNr, areaM2, ...(electricity && { electricity }), groups: dhs.map((dh, i) => ({ ...(needsDh ? { dh } : {}), ...notices[i] })) }
    }
  }
  /** Several groups of one zone are all homes, or all of another use. */
  const groupsOf = (indicator, ofHomes, beside) => (studies, options) => {
    return lib.haveOffices(studies) ? stopped(() => officesTogether[indicator](accepted(() => officesOfZone(studies, options, indicator)), beside)) : ofHomes(studies, options)
  }
  const dhTogether = shared => {
    const dhs = dhOfEach(shared)
    return { zones: shared.zones.map(({ places }) => ({ groups: places.map(place => ({ dh: dhs[place] })) })) }
  }
  const cepTogether = beside => shared => {
    const dhs = dhOfEach(shared), { climate } = shared.studies[0], { rules, numbers } = cepOfGroups(shared, timetables, dhs, climate, beside?.prepare), { answer, electricity } = yearOfUse(climate, rules, numbers, dhs.length, beside)
    return { ...cepOfZones(shared, dhs, answer), ...(electricity && { electricity }) }
  }
  const ofBuildings = {
    dh: shared => { const { zones } = dhTogether(shared); return { buildings: [...new Set(shared.buildings)].map(b => ({ zones: zones.filter((_, z) => shared.buildings[z] === b) })) } },
    cep: shared => {
      const dhs = dhOfEach(shared), { climate } = shared.studies[0], { rules, numbers } = cepOfGroups(shared, timetables, dhs, climate)
      return cepOfBuildings(shared, dhs, calculateCepBuilding(climate, rules, numbers))
    }
  }
  /** The uses of a building on one plant, which the engine calculates in one call. Gives for each its place in the building, and `yearOf`, which takes what the common panels cover in each hour. */
  const unitOnPlant = (plant, known, indicator) => {
    const unit = usesOnPlant(plant, known, indicator, accepted), { climate, uses, sizes } = unit, summer = dhOfUses(unit, timetables, rulesFor), places = uses.map(({ place }) => place)
    checked(runBuildingDh(placeOf(climate, 'Th-D'), rulesFor(summer.rules), ...give(summer.numbers), 0))
    const dhs = groupsInAnswer(unit.groups)
    if (indicator === 'dh') {
      let next = 0
      return { places, yearOf: () => sizes.map(own => ({ zones: own.map(count => ({ groups: Array.from({ length: count }, () => ({ dh: dhs[next++] })) })) })) }
    }
    const besides = uses.map(() => besideUses()), { rules, numbersWith } = cepOfUses(unit, timetables, rulesFor, dhs, besides), run = (panels, hours) => calculateCepBuilding(climate, rules, numbersWith(panels), { hours })
    if (!besides.some(beside => beside.sharesAny())) return { places, yearOf: () => cepInAnswer(unit, dhs, run()) }
    const { answer, electricity } = partOf(besides, run(undefined, true), unit.groups)
    return { places, electricity, yearOf(covered) {
      const beyond = beyondEngine({ lifts: electricity.lifts }, covered)
      return cepInAnswer(unit, dhs, covered ? run(panelsFor(electricity, covered)) : answer).map((use, k) => ({ ...use, beyond: beyond[k] }))
    } }
  }
  /** One use by itself, with the calculation of its zones. `of` takes what it shares with the others. */
  const unitAlone = ({ id, zones }, place, indicator, of) => inUse(id, () => {
    const [{ groups, houses, ...options }] = zones, { groups: ofGroups, zones: ofZones } = of(indicator === 'cep' ? besideUses() : undefined)
    if (houses) throw new Refused('EQUIPMENT', 'houses that are described by a mean one')
    const { electricity, groups: own, zones: all = [{ groups: own }], ...year } = zones.length === 2 ? ofZones(zones) : ofGroups(groups, options)
    return { places: [place], electricity, yearOf: covered => [{ ...year, zones: all, ...(electricity && { beyond: beyondEngine(electricity, covered)[0] }) }] }
  })
  /** Several uses of a building, each by itself, or together where they are on one plant (AMB-462). The mean of their Cep by floor area is that of the building (AMB-647). */
  const ofUses = (indicator, of) => given => stopped(() => {
    const known = accepted(() => lib.checkedUses(given, indicator === 'cep')), all = known.reduce((sum, { areaM2 }) => sum + areaM2, 0)
    const units = known.flatMap((use, u) => !use.plant ? [unitAlone(use, u, indicator, of)] : use.plant.uses[0] === u ? [unitOnPlant(use.plant, known, indicator)] : [])
    const covered = coveredBy(units.map(({ electricity }) => electricity), given[0].zones[0].groups[0].climate), uses = []
    for (const { places, yearOf } of units) yearOf(covered).forEach(({ cep, cepNr, zones, beyond = 0 }, k) => {
      const { id, areaM2 } = known[places[k]], more = lib.ELECTRIC_PRIMARY_FACTOR * beyond / areaM2
      uses[places[k]] = { id, areaM2, ...(indicator === 'cep' ? { cep: cep + more, cepNr: cepNr + more } : {}), zones }
    })
    if (indicator === 'dh') return { uses }
    const mean = name => uses.reduce((sum, use) => sum + use.areaM2 * use[name], 0) / all
    return { cep: mean('cep'), cepNr: mean('cepNr'), areaM2: all, uses }
  })
  const ofOneZone = calculate => shared => { const { zones: [{ groups }], ...whole } = calculate(shared); return { ...whole, groups } }
  const dh = { groups: groupsOf('dh', together('dh', oneZone, ofOneZone(dhTogether))), zones: together('dh', twoZones, dhTogether) }
  const cepBeside = beside => ({ groups: groupsOf('cep', together('cep', oneZone, ofOneZone(cepTogether(beside))), beside), zones: together('cep', twoZones, cepTogether(beside)) }), cep = cepBeside()
  return {
    calculate,
    /** The DH of each group of a zone, of homes or of offices or teaching, and the Cep of them together, as `simulateGroups`. `options.hall` as there. */
    dhGroups: dh.groups,
    cepGroups: cep.groups,
    /** The same for the two zones of a building of flats, as `simulateZones` and `simulateZonesOfGroups`: for each zone its study, or `{ groups, hall }`. */
    dhZones: dh.zones,
    cepZones: cep.zones,
    /** The same for a building with several uses, as `simulateUses`. */
    dhUses: ofUses('dh', () => dh),
    cepUses: ofUses('cep', cepBeside),
    /** The same for each of several buildings that share a plant or electric heaters, as `simulateBuildings`: for each building the studies of its one or two zones. */
    dhBuildings: ofShared(buildings => sharedBuildings(buildings, 'dh'), ofBuildings.dh),
    cepBuildings: ofShared(buildings => sharedBuildings(buildings, 'cep'), ofBuildings.cep),
    calculateDh,
    calculateCep,
    /** Cep and Cep,nr in kWh of primary energy for each m². The DH of the study is a part of them.
     *  @throws {Refused} where the library has to be used: before any calculation, but for STOPPED. */
    cep: orStopped('cep', (study, options) => {
      const prepared = preparedCep(study)
      if (prepared.thc && (plantIn(prepared.thc) || prepared.thc.photovoltaic?.homes > 1)) return cepOfAllHomes(study, prepared, options)
      const several = isCepBuilding(prepared), rules = rulesOfCep(prepared)
      const numbers = several ? numbersOfCepBuilding(prepared, study.climate, timetables, options) : numbersOfCep(prepared, study.climate)
      requireLibrary(study, 'cep')
      if (several) {
        // Rooms that are cooled get no lump sum. Their Cep stands without the DH, which may be refused for something that only the DH needs.
        const cooled = prepared.building.zones[0].isCooled && !prepared.thc, { dh } = cooled ? unlessRefused(() => dhOf(study, {}, true)) : dhOf(study, {}, true)
        return { ...cepOfBuilding(prepared, dh ?? 0, calculateCepBuilding(study.climate, [...rules, ...rulesOfCepBuilding(prepared)], withDh(numbers, dh ?? 0), options), options?.hours), dh }
      }
      const { dh } = dhOf(study, {}, true), year = calculateCep(study.climate, rules, numbers, options)
      return { ...cepOf(prepared, dh, year), ...noticesOf(year.coldTank, year.extremeWaterHours), ...(year.hours ? { hours: year.hours } : {}) }
    }),
    /** Degree hours of discomfort.
     *  @throws {Refused} before any calculation but for STOPPED, where the library has to be used. */
    dh: orStopped('dh', (study, options) => {
      const { declarations } = preparedDh(study)
      return declarations && plantIn(declarations) ? { dh: dhOfEach(accepted(() => sharedZones(oneZone([study]))))[0] } : dhOf(study, options)
    }),
    /** @throws {Refused} before any calculation but for STOPPED, where the library has to be used. */
    bbio: orStopped('bbio', (study, options) => {
      const given = handOver(preparedBbio(study), options)
      requireLibrary(study, 'bbio')
      return calculateAny(study.climate, given, options)
    }),
    /** The Bbio of a building in parts, each calculated by itself, as `simulateBbioParts`. A refusal names the part.
     *  @throws {Refused} before any calculation but for STOPPED, where the library has to be used. */
    bbioParts(declaration, climate, options) {
      const request = accepted(() => lib.prepareBbioParts(declaration, climate)), start = () => accepted(() => lib.startBbioParts(request))
      const within = (id, work) => {
        try { return work() } catch (error) {
          if (error instanceof Refused) throw new Refused(error.code, `part '${id}'` + (error.where === undefined ? '' : ', ' + error.where))
          start()
          throw MISTAKES.some(kind => error instanceof kind) ? error : new Refused('STOPPED', `part '${id}', ${error.message}`)
        }
      }
      const given = request.parts.map(({ id, building, regulatoryInput, ...bbio }) => {
        void regulatoryInput
        return { id, m2: building.regulatoryReferenceSurface.value, part: within(id, () => handOver({ building, bbio }, options)) }
      })
      start()
      const parts = given.map(({ id, m2, part }) => ({ id, referenceM2: m2, ...within(id, () => calculateAny(climate, part, options)) }))
      const all = parts.reduce((sum, { referenceM2 }) => sum + referenceM2, 0), mean = name => parts.reduce((sum, part) => sum + part.referenceM2 * part[name], 0) / all
      return { bbio: mean('bbio'), heatingNeeds: mean('heatingNeeds'), coolingNeeds: mean('coolingNeeds'), lightingNeeds: mean('lightingNeeds'), parts }
    }
  }
}
