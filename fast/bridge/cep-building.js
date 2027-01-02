// The Cep and the Cep,nr of flats, offices and teaching: from a prepared study to the list of numbers that `engine/src/flat_building_cep.rs` reads, in the
// same order, and from its answer to kWh of primary energy. The rooms are those of `dh.js`, and the start and the panels those of `cep.js`.
import * as lib from './library.js'
import { contextOf, fields, machineRulesOf, panelsOf, profileOf, programmerOf, rulesHere, startOf } from './cep.js'
import { airedBy, areaOfAll, checkOffices, groupOf, hasNoWater, lampsOf, NOTHING_BEFORE, requireLeaks, tanksOf, zoneBefore, zoneOfOne } from './dh.js'
import { fansOf, officeFansOf } from './fans.js'
import { boilersOfOffices, circuitsOf, circuitsToUnits, commonTank, electricHeaters, gather, networkOfOffices, oneMachineOf, tapsBehind, WIRES } from './circuits.js'
import { blindsIn, complete, hasNormalWind, inletsOf, isPlainHouse, lightOf, list, namesOf, openedBays, raw, rulesOfLamps, rulesOfRooms, spacesOf, upToLast } from './layout.js'
import { heaterOfCoils, heatOfCoils, numbersOfCooler, numbersOfGeneration } from './common-plant.js'
import { airMachinesOf, hasAirMachines } from './air-machines.js'
import { besideOf, coolingOf, emitterOf, hasBeside, hasCoils, hasWoodBoiler, heatersOf, heatingPumpOf, NO_WATER, tankOfOffices } from './plant.js'
import { refuse, refuseField } from './refusal.js'
import { systemsOfFlats, systemsOfOffices } from './systems.js'
import { timetablesOf, timetablesOfUse } from './timetables.js'

const sum = values => values.reduce((total, value) => total + value, 0)
/** Changes with the layout that `engine/src/flat_building_cep.rs` reads. */
export const VERSION = 3
/** What `hours` holds for each hour of the building, and `groupHours` for each hour of its group, in this order. Energy in Wh as used, with the light of halls, lifts and car parks in it. */
export const hourColumnsCepBuilding = ['heating', 'cooling', 'hotWater', 'lighting', 'fans', 'pumps', 'lifts', 'appliances', 'heatingGas', 'hotWaterGas', 'heatingWood', 'heatingNetwork', 'hotWaterNetwork', 'coolingNetwork', 'panels', 'panelsUsed']
export const hourColumnsCepGroup = ['airC', 'operativeC', 'heatingW', 'coolingW', 'heatingAuthorized', 'coolingAuthorized']

/** A house with a part of a car park, or with equipment beside its first, is calculated as a building of its own: the list of a house has no place for it. */
export const isCepBuilding = ({ building, thc }) => !isPlainHouse(building) || thc?.installedUses.carParks !== undefined || hasBeside(thc) || hasAirMachines(thc) || hasCoils(thc?.system)
export const rulesOfCepBuilding = prepared => ['zone-air-balance.origin-of-the-altitudes=from-the-floor', ...rulesOfRooms(prepared.building, namesOf('cep', profileOf(prepared))), ...rulesOfLamps(prepared.building),
  // Until May 2026 a secondary school without cooling had a larger lump sum for it (AMB-491).
  ...(prepared.edition === 'BEFORE_MAY_2026' && prepared.building.zones[0].usage === 5 ? ['cooling-lump-sum.two-tables-of-coefficients=struck-out-table'] : [])]

/** W of an exchanger while the air does not go past it. The fans of a unit are in the unit, and the three powers of one that only draws air out follow it. */
export const withElectricity = (systems, electricity) => systems.map((system, k) => [...system, ...electricity[k]])
export function electricityOfFlats(system) {
  if (system.kind !== 'FIXED_RESIDENTIAL_DOUBLE_FLOW') return [system, ...system.otherSystems ?? []].map(({ fans }) => [fans.extractBaseW, fans.extractPeakW, 0])
  return [[system.exchanger.electricalPowerW], ...(system.besideExtraction ? electricityOfFlats(system.besideExtraction) : [])]
}
function checkUnits({ ventilation, heating }) {
  const units = lib.unitsOf(ventilation), ofWater = heating.airUnit !== undefined
  for (const unit of units) refuse(lib.hasCoil(unit) && (!ofWater || unit.sharedAs !== undefined), 'VENTILATION', 'a coil in the ventilation of offices')
}

const KINDS = ['GEARED', 'GEARLESS', 'HYDRAULIC', 'OTHER'], LONG = 86400
/** The engine has the trips of a person of 2026. Before, there were fewer or more (AMB-491), and people count for nothing but their trips. */
const peopleOnLifts = (people, usage, edition) => people * lib.tripsOf(usage, edition) / lib.tripsOf(usage)
const serves = (zones, zone) => zone === undefined || zones.includes(zone)
/** The engine has the mean trip of Eq. 2286. By the rule LIFT_TRIPS a trip is as long as in a lift of another height. */
const heightFor = ({ travelM, floors }, byRule) => byRule ? travelM * (floors + 2) / (2 * floors) : travelM
/** Each lift with the zones that it serves. `served`: the place of each zone with a lift, the most people in it at one moment, and its name if not every lift serves it. */
function liftsOf(lifts, served, byRule) {
  const load = zone => sum(lifts.map(({ zones, loadKg }) => serves(zones, zone) ? loadKg : 0))
  return lifts.map(({ zones, kind, loadKg, speedMPerS, travelM, floors, balance, standby }) => [KINDS.indexOf(kind), loadKg, speedMPerS, heightFor({ travelM, floors }, byRule), floors, ...(balance === 'DEFAULT' ? [0, 0] : [1, balance]),
    ...(standby === 'DEFAULT' ? [0] : [1, standby.powerW, standby.first?.dropW ?? 0, standby.first?.afterS ?? LONG, standby.second?.dropW ?? 0, standby.second?.afterS ?? LONG]), ...list(served.filter(([, , zone]) => serves(zones, zone)).map(([place, people, zone]) => [place, people, load(zone)]))])
}

/** The lifts of offices or teaching. Given with their zones, they serve other uses too (AMB-652). */
function liftsOfOneUse(lifts) {
  refuse(!Array.isArray(lifts), 'EQUIPMENT', 'lifts that serve several zones')
  return lifts
}

const PARKS = ['OFFICES', 'SHOPS', 'DWELLINGS']
/** The fans of a car park with the part of their power that goes to the group. Their flow stays that of the whole. */
function fansOfPark({ ventilation, places, position }, share) {
  if (ventilation === 'NONE' || position === 'EXTERIOR') return [0]
  if (ventilation.kind === 'PER_PLACE') return [2, share * (ventilation.powerPerPlaceW === 'DEFAULT' ? 40 : ventilation.powerPerPlaceW), ventilation.regulated ? 1 : 0]
  const { low, high } = ventilation.speeds === 'DEFAULT' ? { low: { flowM3PerHour: 450 * places, powerW: 5 * places }, high: { flowM3PerHour: 900 * places, powerW: 40 * places } } : ventilation.speeds
  return [3, low.flowM3PerHour, high.flowM3PerHour, share * low.powerW, share * high.powerW]
}
/** The car parks of the project, each with the part of its power that goes to the group. */
export function parksOf(installed, referenceM2, detectedAllDay) {
  if (installed === undefined) return []
  const share = referenceM2 / installed.projectReferenceAreaM2
  return installed.parks.map(park => {
    const { position, use, places, levels, lighting: { installedPowerW, presenceDetection, whenClosed } } = park, inside = position === 'INTERIOR'
    const given = presenceDetection === 'NONE' ? [[], []] : [presenceDetection.weekdays, presenceDetection.weekend]
    const ranges = detectedAllDay && given.flat().some(([from, to]) => from < to) ? [[[0, 24]], [[0, 24]]] : given
    const watts = installedPowerW === 'DEFAULT' ? places * (inside ? 75 : 8) : installedPowerW
    return [PARKS.indexOf(use), inside ? 1 : 0, places, levels, share * watts, whenClosed === 'ON' ? 1 : 0, ...ranges.flatMap(days => list(days.filter(([from, to]) => from < to))), ...fansOfPark(park, share)]
  })
}

export const CLIMATES = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3']
/** Where the DH of each group stands: before its highest DH. */
const placesOfDh = new WeakMap()
export const withDh = (numbers, ...dhs) => { placesOfDh.get(numbers).forEach((place, i) => { numbers[place] = dhs[i] }); return numbers }
/** A group behind the numbers of its rooms. It has equipment of its own, or `pipes` when a generation of the building heats it, with `warmParts` on circuits of their own, and `taps` when one makes its hot water. */
const groupNumbers = ({ rooms, emitter, programmer, homes = 1, equipment, fans, aired = [], byUnit = false, pipes = [], warmParts = [], taps = [], cooledBy = [0] }) =>
  [...rooms, ...emitter, ...programmer, ...(warmParts.length ? [4, ...list(warmParts)] : []), byUnit ? 2 : pipes.length ? 0 : 1, taps.length ? 0 : 1, ...((byUnit || pipes.length) && taps.length ? [] : [homes, ...equipment]), ...pipes, ...taps, ...fans, ...aired, ...cooledBy]
/**
 * The whole list of a building, from its parts: `zones` with the numbers of each, and lists of rows. `highest`: for each group the DH from which the lump sum stays the same. `dhs`: the DH itself, or `withDh` puts it in. `unitFans`: the groups with fans in their emitters.
 * `panels` are those of the plot, and `ownOf` is what each of several buildings has. `perZone`: the answer has each zone too.
 */
export function numbersOfBuilding({ location, zones, generations = [], coolers = [], lifts = [], parks = [], panels = [0], highest, dhs, airMachines = [], unitFans = [], roomsCooled = [], sources = [], wet = [], spaces = [], beside = [], ownOf, besideCools = [], byNeed = [], shares = [], perZone = false, floors = [] }) {
  const upToDh = [VERSION, ...list(zones), ...list(generations.map(numbersOfGeneration)), ...list(coolers.map(numbersOfCooler)), ...list(lifts), ...list(parks), ...panels, CLIMATES.indexOf(location.climateZone)]
  const all = complete([...upToDh, ...highest.flatMap((most, i) => [dhs?.[i] ?? 0, most]), ...list(airMachines), ...list(unitFans), ...list(roomsCooled), ...list(sources), ...upToLast(wet, spaces, beside, ownOf ? { numbers: ownOf } : [], besideCools, byNeed, shares, perZone ? { numbers: [1] } : [], floors)])
  placesOfDh.set(all, highest.map((_, k) => upToDh.length + 2 * k))
  return all
}

/** What a home uses in the shared parts of its building: lifts, car parks and the light of the halls. Everything else has to be absent. `placeOfZone`: the place of each zone by its id, when all its homes are calculated and not their mean. */
export function sharedUsesOf({ installedUses, ceilingFan, photovoltaic }, zone, edition, placeOfZone, rules = new Set()) {
  const { ceilingFans, localElectricityProduction: local, lifts, carParks, occupantMobility, parkingLighting, parkingVentilation, commonAreaLighting, ...others } = installedUses, flats = zone.usage === 2
  void [occupantMobility, parkingLighting, parkingVentilation]
  refuse(ceilingFans !== (ceilingFan === undefined ? 'NONE' : 'CEILING_FAN'), 'FANS', ceilingFans)
  refuse(flats && commonAreaLighting !== 'HALLS_AND_STAIRS', 'EQUIPMENT', 'flats without the light of halls and stairs')
  refuse(!flats && commonAreaLighting !== 'NONE', 'EQUIPMENT', 'commonAreaLighting')
  refuse(!flats && lifts !== undefined, 'EQUIPMENT', 'lifts')
  for (const [name, value] of Object.entries(others)) refuse(value !== undefined && value !== 'NONE', 'EQUIPMENT', name)
  refuse((local === 'PHOTOVOLTAIC') !== (photovoltaic !== undefined) || !['NONE', 'PHOTOVOLTAIC'].includes(local), 'EQUIPMENT', 'solar panels')
  const served = placeOfZone ?? new Map([[zone.id, 0]])
  refuse(lifts?.zones.some(({ id }) => !served.has(id)), 'EQUIPMENT', 'lifts that serve several zones')
  // The engine gives the electricity of a whole lift, and panels would then cover the wrong part of it.
  refuse(!placeOfZone && lifts !== undefined && photovoltaic !== undefined && lifts.zones[0].numberOfDwellings !== 1, 'EQUIPMENT', 'solar panels beside the lift of several homes')
  const own = lifts?.zones.find(({ id }) => id === zone.id), byRule = rules.has('LIFT_TRIPS')
  return { carParks, homes: own?.numberOfDwellings ?? 1, lifts: lifts ? liftsOf(lifts.lifts, lifts.zones.map(({ id, averageDwellingArea, numberOfDwellings }) =>
    [served.get(id), peopleOnLifts(lib.OccupancyCalculator.calculateNadeq(zone.usage, averageDwellingArea, numberOfDwellings), zone.usage, byRule ? undefined : edition), id]), byRule) : [] }
}

/** Flats, and a house with a part of a car park: the library calculates their mean home, with the equipment of one. */
function numbersOfFlats(prepared, climate, timetables) {
  const { building, thc } = prepared, rules = rulesHere(prepared), [zone] = building.zones, [group] = zone.groups, { system } = thc
  refuse((zone.isCooled === true) !== (thc.cooling !== undefined), 'COOLING', 'without the machine')
  for (const [name, value] of Object.entries(thc)) refuseField(value !== undefined && !fields.has(name), name)
  refuse(!hasNormalWind(thc), 'SITE_WIND')
  const { lifts, carParks } = sharedUsesOf(thc, zone, prepared.edition, undefined, rules)
  const context = contextOf(prepared, rules, group), equipment = { ...thc, sharedHp: thc.sharedSystem }
  // The numbers of the zone and those of its only group.
  const { rooms } = zoneOfOne(building, { opens: openedBays(thc.bayOpenings), blinds: blindsIn('cep'), timetables: timetables(timetablesOf(zone.dwellingInfo.dwellingAreaFraction ?? 1, zone.usage === 2, true)), floorAboveGround: thc.floorAboveGround, inlets: inletsOf(thc.airInlets, group.id), start: startOf(thc.initialCheckpoint).rooms })
  const besides = besideOf(equipment, context), air = hasAirMachines(thc) ? airMachinesOf(thc, machineRulesOf(rules), { place: 0, homes: 1 }) : undefined
  const more = air && { beside: [...besides, ...air.beside], besideCools: air.coolersBeside.map(([k, ...numbers]) => [besides.length + k, ...numbers]), unitFans: air.fans, byNeed: air.coils }
  const own = { rooms, emitter: emitterOf(thc), programmer: programmerOf(thc, building.location), equipment: air ? [...heatersOf(equipment, { ...context, roomHeater: air.heater }), ...air.cooling] : [...heatersOf(equipment, context), ...coolingOf(thc, machineRulesOf(rules))], fans: fansOf(thc.cooling === undefined ? thc.ceilingFan : 'NONE') }
  return numbersOfBuilding({ location: building.location, highest: [1250], lifts, beside: besides, ...more, spaces: spacesOf(building), generations: heatOfCoils([system]), zones: [[...groupNumbers(own), ...list(withElectricity(systemsOfFlats(system), electricityOfFlats(system)))]],
    parks: parksOf(carParks, building.regulatoryReferenceSurface.value, rules.has('CAR_PARK_DETECTED_ALL_DAY')), panels: panelsOf(thc.photovoltaic, climate, rules) })
}

const IDS = { generatorId: 'machine', generationId: 'rooms', groupId: 'g', indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED', technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR' }
const CONTROLS = ['BY_HAND', 'NEVER_STOPS', 'STOPS_WITHOUT_NEED']
/** The fans of the indoor units. They share the need by the floor that they serve, so that of the group decides on their speed: each may count as if it had all of it. Where its coil follows the need, `cools` is its part of the cold. */
function fanOfUnits(fans, cools, warms = true) {
  return [Number(warms), Number(cools), 1 + CONTROLS.indexOf(fans.control), fans.veryLowSpeedW === undefined ? 0 : 1, fans.highSpeedW, fans.middleSpeedW, fans.lowSpeedW, fans.veryLowSpeedW ?? 0, fans.highSpeedM3PerHour ?? 0, fans.middleSpeedM3PerHour ?? 0, fans.lowSpeedM3PerHour ?? 0]
}
/** The heaters of offices and how they give their heat, for one of `tanks` equal parts of the group. With `onWater` a generation of the building heats them. */
function heatingOfOffices({ heating, heatingEmitter, ventilation, hotWater }, { area, usage }, tanks, { machineRules, lossOf2012, location, at }) {
  if (heating.kind === 'AIR_TO_WATER') {
    const { emitter, ...onWater } = oneMachineOf({ heating, heatingEmitter, hotWater }, { area, usage }, { location, machineRules, at })
    return { emitter, onWater, heater: [0], cooling: [0] }
  }
  if (heating.kind === 'AIR_TO_WATER_CIRCUITS') {
    const { emitter, unitFans, byNeed, electric, ...onWater } = circuitsOf({ heating, hotWater }, { area, usage }, { location, machineRules, fanOf: fanOfUnits, toUnits: circuitsToUnits({ heating, ventilation }), at })
    return { emitter, unitFans, byNeed, onWater: { ...onWater, beside: electric.map(([asked, watts]) => [at.place, asked, 1, 0, ...NO_WATER, 3, watts]) }, heater: [0], cooling: [0] }
  }
  if (heating.kind === 'BOILER') {
    const { emitter, ...onWater } = boilersOfOffices({ heating, heatingEmitter, hotWater }, { area, usage }, { lossOf2012, location, toUnits: circuitsToUnits({ heating, ventilation }), at })
    return { emitter, onWater, heater: [0], cooling: [0] }
  }
  if (heating.kind === 'HEAT_NETWORK') {
    const { emitter, ...onWater } = networkOfOffices(heating, heatingEmitter, { location, toUnits: circuitsToUnits({ heating, ventilation }), at })
    return { emitter, onWater, heater: [0], cooling: [0] }
  }
  if (heating.kind === 'ELECTRIC') {
    const { sharedAs: name, nominalPowerW: watts } = heating, emitter = emitterOf({ emitter: lib.emitterOfOffices(heatingEmitter) })
    return name === undefined ? { emitter, heater: [3, watts / tanks], cooling: [0] } : { emitter, onWater: { pipes: WIRES, heaters: [{ name, place: at.place, watts }] }, heater: [0], cooling: [0] }
  }
  const { machine } = heating, identicalMachines = machine?.identicalMachines / tanks
  if (heating.kind === 'AIR_TO_AIR') {
    const pump = { ...lib.prepareAirToAirHeatPump({ ...IDS, ...machine, kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING', service: 'HEATING', category: 'NON_REVERSIBLE_HEATING' }, machineRules.frost), identicalMachines }
    return { emitter: emitterOf({ emitter: lib.unitsThatOnlyHeat(heatingEmitter, area) }), heater: [4, ...heatingPumpOf({ heating: pump })], cooling: [0], unitFans: heating.fans ? [fanOfUnits(heating.fans, false)] : [] }
  }
  refuse(heating.kind !== 'REVERSIBLE_AIR_TO_AIR', 'EQUIPMENT', heating.kind)
  const { units, heaters = [] } = heating, emission = lib.emittersOfUnits(heating), { ofRequest } = lib.resolveEmittersOfParts(emission)
  const both = { ...IDS, ...machine, kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', service: 'HEATING_AND_COOLING', category: 'REVERSIBLE' }
  const found = lib.prepareAirToAirReversible(both, machineRules, 'AIR_OR_FAN_COILS'), pump = heatingPumpOf({ heating: { ...found, ...found.heating, identicalMachines } })
  const ofUnits = units.reduce((sum, _, k) => sum + ofRequest[k], 0)
  const coldArea = units.reduce((sum, { cooling: { servedAreaRatio } }) => sum + servedAreaRatio, 0), byNeed = units.filter(({ fans }) => fans).flatMap(({ fans }, k) => fans.highSpeedM3PerHour === undefined ? [] : [k])
  const emitter = emitterOf({ emitter: emission }), fansInUnits = units.flatMap(({ fans, cooling: { servedAreaRatio } }) => fans ? [fanOfUnits(fans, servedAreaRatio / coldArea)] : []), cold = { emitter: lib.coldEmitterOf(units), distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0', programming: { kind: heating.cooling.restart } }
  const cooling = coolingOf({ cooling: cold, generators: { heating: both, cooling: both } }, machineRules, { ...found, identicalMachines }), common = heaters.find(({ sharedAs }) => sharedAs !== undefined)
  if (common) return { emitter, heater: [0], cooling: [0], unitFans: fansInUnits, byNeed: byNeed.length ? [[at.place, 1, ...list(byNeed)]] : [], onWater: besideCommon(common, { heaters, ofUnits, ofHeaters: ofRequest.slice(units.length), pump, cooling, asked: emitter.at(-1), at }) }
  return { emitter,
    heater: heaters.length ? [5, 1 + heaters.length, ofUnits, 2, ...pump, ...heaters.flatMap(({ nominalPowerW }, k) => [ofRequest[units.length + k], 0, nominalPowerW / tanks])] : [4, ...pump],
    cooling, unitFans: fansInUnits, byNeed: byNeed.length ? [[at.place, 0, ...list(byNeed)]] : [] }
}
/** A group on common heaters with a machine of its own that also cools. The heaters are what heats it in the words of the engine. The machine stands beside them with its part of the heat and all of the cold, and so do heaters of the group alone. */
function besideCommon(common, { heaters, ofUnits, ofHeaters, pump, cooling, asked, at }) {
  const [, ...cold] = cooling, own = (part, ...heater) => [at.place, asked * part, 1, 0, ...NO_WATER, ...heater]
  return { pipes: WIRES, heaters: [{ name: common.sharedAs, place: at.place, watts: common.nominalPowerW }], cooledBy: [4, ...cold.slice(0, 7)],
    beside: [own(ofUnits, 4, ...pump), ...heaters.flatMap((heater, k) => heater === common ? [] : [own(ofHeaters[k], 3, heater.nominalPowerW)])], besideCools: [[at.beside, 1, cold[5], ...cold.slice(7)]] }
}

/** In place of the tank of a group whose water another tank warms: no litres, and a heater without a tank that never works. */
/** One group of offices or teaching, and what it adds to the building. Equal tanks each serve the same part of it, and so do its heaters then. `at` as in `circuitsOf`. */
function officeOf({ building, equipment }, { climate, machineRules, lossOf2012, zoneArea, at }) {
  const { heating, hotWater, ventilation } = equipment, [zone] = building.zones, [group] = zone.groups, { usage } = zone, area = raw(group.area), { location } = building
  checkOffices(equipment)
  checkUnits(equipment)
  // A group without hot water has the numbers of none, as one whose water comes from common tanks.
  const ofPlant = hotWater.kind === 'TANK_OF_THE_MACHINE' || lib.isOfBoiler(hotWater), tanks = ofPlant || hasNoWater(namesOf('cep', profileOf({ equipment })), hotWater) ? undefined : tanksOf(hotWater, area, zoneArea, at.place), water = tanks && tankOfOffices(tanks, { usage, area })
  const common = tanks?.sharedAs !== undefined, own = common ? undefined : water, parts = own ? tanks.count : 1
  const { emitter, heater, cooling, unitFans, byNeed = [], onWater: { pipes, byUnit, warmParts = [], cooledBy, taps = common ? tapsBehind(water, tanks.count) : [], ...onWater } = {} } = heatingOfOffices(equipment, { area, usage }, parts, { machineRules, lossOf2012, location, at }), { humidityKgPerKg } = climate.hour('Th-BC', 0)
  // The library begins with 19 °C in the air, 18 °C in the mass and the moisture of the outdoor air (AMB-391).
  const { rooms } = groupOf(building, { opens: undefined, blinds: blindsIn('cep'), automatic: equipment.automaticWindows, inlets: inletsOf('NONE'), light: lightOf(building, zone, group, lampsOf), start: [19, 18, Math.max(0, humidityKgPerKg)], amongOthers: true })
  return { ...onWater, byNeed, tanks: common ? [{ name: tanks.sharedAs, place: at.place, numbers: water, count: tanks.count }] : [], unitFans: unitFans?.length ? [[at.place, ...list(unitFans)]] : [],
    groups: [{ rooms, emitter, programmer: programmerOf({ heatingProgramming: { kind: heating.restart, exteriorBaseTemperature: { kind: 'SOURCE_DEPARTMENT_ALTITUDE' } } }, location), homes: parts,
      equipment: [0, ...(own ?? NO_WATER), ...heater, ...cooling], fans: zone.isCooled ? [0] : officeFansOf(equipment.ceilingFans), aired: airedBy(ventilation), byUnit, pipes, warmParts, taps, cooledBy }], warmParts }
}
/** What one zone of offices or teaching has in `numbersOfBuilding`. A machine of several uses follows the rules that homes would have with the same profile, as in the library. Its groups name the same lifts, car parks and panels. `air` as in `zoneBefore`. `before`: what stands in the building before it. */
export function partsOfOffices(members, climate, timetables, { air = 0, before = NOTHING_BEFORE } = {}) {
  const [first] = members, { building, equipment: { lifts, carParks, photovoltaic, floorAboveGround }, edition } = first, rules = rulesHere(first), onPlant = machineRulesOf(rulesHere({ thc: { comparisonProfile: first.equipment.energyProfile } })), { usage } = building.zones[0], area = areaOfAll(members), { all: groupsOfAll = members.length } = before, { units, systems, electricity, wet, onWater, electric } = systemsOfOffices(members.map(one => one.equipment.ventilation), { inCep: true, before: before.systems })
  const all = { groups: [], generations: [], coolers: [], roomsCooled: [], unitFans: [], byNeed: [], heaters: [], tanks: [], beside: [], besideCools: [], floors: [], warmParts: [], coldParts: [] }
  requireLeaks(members.map(one => one.building))
  members.forEach((one, place) => {
    const own = officeOf(one, { climate, machineRules: one.equipment.heating?.sharedAs === undefined ? machineRulesOf(rules) : onPlant, lossOf2012: rules.has('WOOD_BOILER_LOSS_OF_2012'), zoneArea: area, at: { place: before.groups + place, units: units[place], onWater: onWater[place], generations: all.generations.length, coolers: all.coolers.length, beside: all.beside.length, warmParts: groupsOfAll + before.warmParts + all.warmParts.length, coldParts: groupsOfAll + before.coldParts + all.coldParts.length } })
    for (const [name, found] of Object.entries(own)) all[name].push(...found)
  })
  const { groups, heaters, tanks, ...others } = all, generations = [...all.generations, ...gather(heaters).map(electricHeaters), ...gather(tanks).map(commonTank), ...electric.map(heaterOfCoils)]
  return { location: building.location, ...others, generations, wet, systems: systems.length, highest: members.map(({ highest }) => Math.min(highest, 1e9)),
    zones: [[...zoneBefore(building, { timetables: timetables(timetablesOfUse(usage, lifts !== undefined)), floorAboveGround, air, groups: members.length }), ...groups.flatMap(groupNumbers), ...list(withElectricity(systems, electricity))]],
    lifts: lifts === undefined ? [] : liftsOf(liftsOfOneUse(lifts), [[before.zones, peopleOnLifts(area * lib.mostPeoplePerM2(usage), usage, edition)]], rules.has('LIFT_TRIPS')), parks: parksOf(carParks, area, rules.has('CAR_PARK_DETECTED_ALL_DAY')), panels: panelsOf(photovoltaic, climate, rules) }
}

/** Every number of flats, offices or teaching for the Cep, or a refusal. `withDh` has to follow. `timetables` is that of `numbersOfDhBuilding`. */
export const numbersOfCepBuilding = (prepared, climate, timetables, options) => prepared.thc ? numbersOfFlats(prepared, climate, timetables) : numbersOfBuilding(partsOfOffices([prepared], climate, timetables, options))

/** Homes that share the lifts, as the engine gives the electricity of whole lifts. */
const homesOnLifts = ({ thc, building }) => thc?.installedUses.lifts?.zones.find(({ id }) => id === building.zones[0].id)?.numberOfDwellings ?? 1
const NUMBERS_OF_A_BUILDING = 28
/** What a year tells besides its result: a tank that stayed cold (AMB-290), and the hours in which water in pipes was colder than -50 or warmer than 100 °C (AMB-419). */
export const noticesOf = (cold, extremeWaterHours) => ({ ...(cold ? { coldTank: true } : {}), ...(extremeWaterHours > 0 ? { extremeWaterHours } : {}) })
/**
 * The last parts of the answer of the engine, `# The answer` in `engine/src/flat_building_cep.rs`: the notices of each of `groups`, the numbers of each of several `buildings`, wood for hot water, which is there only if `wood` burns somewhere, and the numbers of each of `zones` if they were asked for.
 * `end`: where the hours begin.
 */
export function endOfAnswer(answer, { groups, zones = 0, buildings = 0, wood = false, hours = false }) {
  const end = answer.length - (hours ? 8760 * (hourColumnsCepBuilding.length + groups * hourColumnsCepGroup.length) : 0), zonesAt = end - zones * (NUMBERS_OF_A_BUILDING + 1), woodAt = zonesAt - (wood ? 1 + buildings : 0), first = woodAt - NUMBERS_OF_A_BUILDING * buildings
  return { end, notices: Array.from({ length: groups }, (_, i) => noticesOf(answer[34 + 7 * i], answer[first - groups + i])),
    ofZones: Array.from({ length: zones }, (_, z) => answer.subarray(zonesAt + (NUMBERS_OF_A_BUILDING + 1) * z, zonesAt + (NUMBERS_OF_A_BUILDING + 1) * (z + 1))),
    ofBuildings: Array.from({ length: buildings }, (_, b) => answer.subarray(first + NUMBERS_OF_A_BUILDING * b, first + NUMBERS_OF_A_BUILDING * (b + 1))), ...(wood ? { hotWaterWood: answer[woodAt] } : {}) }
}
/** kWh/m² of final and of primary energy, from the answer of the engine for one group. It has the lump sum for cooling in it. `whole`: the number of homes, if the engine calculated all of them and not their mean home. */
export function cepOfBuilding(prepared, dh, answer, hours = false, whole = undefined) {
  const { end, notices: [notices], hotWaterWood } = endOfAnswer(answer, { groups: 1, wood: hasWoodBoiler(prepared), hours })
  const [cep, cepNr, area] = answer, homes = whole === undefined ? homesOnLifts(prepared) : 1, part = (from, to) => [...answer.subarray(from, to)]
  const [heating, cooling, hotWater, lighting, fans, pumps, allLifts] = part(11, 19), [heatingGas, hotWaterGas, heatingWood, heatingNetwork] = part(19, 23), [coolingLumpSum, production, used] = part(25, 28), lifts = allLifts / homes
  const beyond = lib.ELECTRIC_PRIMARY_FACTOR * (allLifts - lifts), panels = prepared.thc?.photovoltaic ?? prepared.equipment?.photovoltaic
  const found = { cep: cep - beyond, cepNr: cepNr - beyond, dh, referenceM2: area, bought: { heating, hotWater, lighting, fans, pumps, cooling, lifts, coolingLumpSum, heatingGas, hotWaterGas, heatingWood, ...(hotWaterWood === undefined ? {} : { hotWaterWood }), ...(heatingNetwork ? { heatingNetwork } : {}) },
    ...(panels ? { panels: { production, used } } : {}), ...notices }
  if (!hours) return found
  const width = hourColumnsCepBuilding.length, own = end + 8760 * width, ofBuilding = answer.slice(end, own)
  for (let hour = 0; hour < 8760; hour++) ofBuilding[hour * width + hourColumnsCepBuilding.indexOf('lifts')] /= homes
  const ofGroup = answer.slice(own)
  if (whole > 1) {
    // As for a mean home: the energies of the building, and the heat and cold of the group.
    for (let i = 0; i < ofBuilding.length; i++) ofBuilding[i] /= whole
    for (let hour = 0; hour < 8760; hour++) for (const name of ['heatingW', 'coolingW']) ofGroup[hour * hourColumnsCepGroup.length + hourColumnsCepGroup.indexOf(name)] /= whole
  }
  return { ...found, hours: ofBuilding, groupHours: ofGroup }
}
