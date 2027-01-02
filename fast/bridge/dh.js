// The DH, the degree hours of discomfort in summer: from a prepared study to the list of numbers that `engine/src/flat_dh.rs` reads, in the same order.
import * as lib from './library.js'
import { heaterOfCoils, heatOfCoils, numbersOfGeneration } from './common-plant.js'
import { fansOf, officeFansOf } from './fans.js'
import { blindsIn, checkBuilding, complete, crossedAsEntered, hasNormalWind, inletsOf, isPlainHouse, leaksOf, lightOf, list, namesOf, openedBays, partOf, peopleOf, raw, roomsOf, rulesOfProfile, rulesOfLamps, rulesOfRooms, spacesOf, upToLast } from './layout.js'
import { besideOf, emitterOf, equipmentOf, hasBeside, hasCoils, heatersOf, NO_WATER, tankOfOffices } from './plant.js'
import { refuse, refuseField, refuseWithUses } from './refusal.js'
import { supportedDh } from './rules.js'
import { timetablesOf, timetablesOfUse } from './timetables.js'
import { systemsOfFlats, systemsOfOffices } from './systems.js'
import { commonTank, gather, tapsBehind, warmedInSummer } from './circuits.js'

/** What `hours` holds for each hour, in this order. */
export const hourColumnsDh = ['heatingAuthorized', 'correctedComfortC', 'shutters', 'openAreaM2', 'airOutsideWK', 'windowsWK', 'sunToRoomsW', 'sunInGlassAndSkyW',
  'sunToAirW', 'wallsAndBridgesW', 'heatToAirW', 'heatToSurfacesW', 'heatingW', 'slowMassesW', 'airC', 'surfaceC', 'massC', 'operativeC', 'openingFlowKgS',
  'humidityKgPerKg', 'tankBottomC', 'tankTopC', 'pressurePa', 'season']

/** The prepared building and declarations for the DH of a full study. `withUses`: its plant serves other uses, which are calculated beside it. */
export function preparedDh(study, ofGroup, withUses = false) {
  const plan = ofGroup ? { ...lib.planOf(study), plan: ofGroup } : lib.planOf(study)
  if (!withUses) refuseWithUses(plan)
  const prepared = plan.kind === 'house' ? plan.plan.dh?.value : officesOf(study)
  refuse(!prepared?.building || !(prepared.declarations || prepared.equipment), 'NOT_PREPARED')
  refuse(!study.climate.available.dh, 'NO_WEATHER')
  return { ...prepared, building: crossedAsEntered(prepared.building, 'dh', profileOf(prepared)) }
}

/** The prepared DH of a study of offices or teaching. */
const officesOf = study => {
  const { prepared, office } = lib.planOf(study)
  return office && prepared.building ? { building: prepared.building, equipment: office.equipment } : undefined
}

/** The ids of the rules that a study asks for in place of the published ones. */
export const rulesOfDh = prepared => rulesOfProfile('dh', profileOf(prepared), supportedDh)
const profileOf = ({ declarations, equipment }) => declarations ? declarations.comfortProfile : lib.officeProfile('dh', equipment.comfortProfile)

const fields = new Set(`inertia siteAltitude floorAboveGround windExposure bayOpenings numericalStartupSeeds comfortEnhancement emitter directJouleHeatingInstallation
  directJouleTank thermodynamicWaterHeater airToAirHeatPump installedCooling ecsEmitter system airInlets sharedHp hydraulic generationControl unheatedBufferFactor initialHeatingCheckpoint heatingInstallation heatingBackup pelletHeatingInstallation initialPelletHeatingCheckpoint manualLogHeatingInstallation initialManualLogHeatingCheckpoint standaloneGasHotWaterInstallation initialStandaloneGasHotWaterCheckpoint gasHeatingInstallation initialGasHeatingCheckpoint sharedGasHeatingInstallation initialSharedGasHeatingCheckpoint domesticHotWater comfortProfile weather building assessedVentilationYear`.split(/\s+/))

/** Whether heat waits, a heater worked or losses still come before the first hour. The engine starts without any. */
const somethingWaits = start => start !== null && typeof start === 'object' && Object.entries(start).some(([name, value]) =>
  /^(ecsR|r)emainingEnergy$|^suppliedEnergy$|^convective$|^radiative$/.test(name) ? value !== 0 : somethingWaits(value))

/** What a home declares, once all of it is known here. */
export function checkDeclarations(declarations) {
  for (const [name, value] of Object.entries(declarations)) refuseField(value !== undefined && !fields.has(name), name)
  refuse(!hasNormalWind(declarations), 'SITE_WIND')
  for (const [name, value] of Object.entries(declarations)) refuse(/^initial.*Checkpoint$/.test(name) && somethingWaits(value), 'START', name)
}
export const slowOf = inertia => {
  const { sequential, annual } = lib.resolveDhGroupInertia(inertia)
  return [sequential.conductanceDifference, annual.conductanceDifference, sequential.capacityDifference, annual.capacityDifference].map(raw)
}

/** Every number of a house for the DH, or a refusal. */
export function numbersOfDh({ building, declarations }) {
  checkDeclarations(declarations)
  const { bayOpenings, comfortEnhancement, inertia } = declarations
  const { zone, group, numbers, summer } = roomsOf(building, blindsIn('dh', namesOf('dh', declarations.comfortProfile)), openedBays(bayOpenings))
  return complete([...numbers([0, 0], [19, 18, 0.006]), ...summer(), ...inletsOf(declarations.airInlets, group.id), ...slowOf(inertia), ...emitterOf(declarations),
    ...equipmentOf(declarations, { group, usage: zone.usage, location: building.location, siteAltitude: declarations.siteAltitude }), ...fansOf(comfortEnhancement)])
}

/** Changes with the layout that `engine/src/flat_building_dh.rs` reads. */
export const BUILDING_VERSION = 3
/** The library starts offices with 19 °C in the air and 18 °C in the mass, and everything else in a steady state (AMB-039 and AMB-391). */
export const rulesOfDhBuilding = ({ building, declarations, equipment }) => ['zone-air-balance.origin-of-the-altitudes=from-the-floor',
  ...(declarations ? [] : ['group-heat-balance.start-of-the-summer-year=19-degrees-and-18-in-the-mass', ...rulesOfRooms(building, namesOf('dh', profileOf({ equipment }))), ...rulesOfLamps(building)])]
export const isDhBuilding = ({ building, declarations }) => !isPlainHouse(building) || hasBeside(declarations) || hasCoils(declarations?.system)

/** Whether outdoor air leaks into the only group of this building. */
const hasLeaks = building => leaksOf(building, building.zones[0], building.zones[0].groups[0]).any
/** Of groups that share their air some can stand in the middle of the zone, but not all. */
export const requireLeaks = buildings => refuse(!buildings.some(hasLeaks), 'NO_LEAK')
/** One group, up to its lamps, and what the sun does to it in the DH. `start`: air, mass and moisture before the year. `people`: adult equivalents. `amongOthers`: `requireLeaks` has seen its zone. */
export function groupOf(building, { opens, automatic, blinds, inlets, light = [], start = [19, 18, 0.006], people, amongOthers = false }) {
  const [zone] = building.zones, [group] = zone.groups, home = !lib.hasRooms(zone.usage)
  checkBuilding(building)
  refuse(!amongOthers && !hasLeaks(building), 'NO_LEAK')
  const noise = lib.resolveBayOpeningNoiseExposure(building)
  const { numbers, summer: solar } = partOf(building, zone, group, { people: people ?? (home ? peopleOf(zone) : 0), reference: building.regulatoryReferenceSurface.value, noise, opens, automatic, blinds })
  return { rooms: [home && group.surventilationTraversant ? 1 : 0, ...inlets, ...numbers([0, 0], start), ...light], solar }
}
/** What stands before the groups of a zone. `air`: 0 a balance for each group, 1 an imaginary hall, and from 2 on the group that is the hall. */
export const zoneBefore = ({ zones: [zone], location }, { timetables, floorAboveGround, air, groups }) =>
  [zone.usage, timetables, air, zone.infiltrationGeometry.winterTraversant ? 1 : 0, raw(location.altitude), raw(floorAboveGround), groups]
/** The only group of a zone, with that zone. It has a balance of its own. */
export function zoneOfOne(building, { timetables, floorAboveGround, ...given }) {
  refuse(building.zones.length !== 1 || building.zones[0].groups.length !== 1, 'SEVERAL_ZONES')
  const { rooms, solar } = groupOf(building, given)
  return { rooms: [...zoneBefore(building, { timetables, floorAboveGround, air: 0, groups: 1 }), ...rooms], solar }
}
const inSummer = (building, { summer, systems, beside = [], generations = [], ...rooms }) => {
  const { rooms: numbers, solar } = zoneOfOne(building, rooms), spaces = spacesOf(building)
  return numbersInSummer({ zones: [[...numbers, ...solar(), ...summer, ...list(systems)]], spaces, beside, generations })
}

/** Flats, and a house whose equipment needs the list of a building: the library divides a group by its number of homes, and calculates that mean home with the equipment of one. */
function numbersOfFlats({ building, declarations }, timetables) {
  checkDeclarations(declarations)
  const { bayOpenings, comfortEnhancement, inertia, system, airInlets, floorAboveGround, siteAltitude } = declarations, [zone] = building.zones, [group] = zone.groups
  const context = { group, usage: zone.usage, location: building.location, siteAltitude, coolTankRoom: namesOf('dh', declarations.comfortProfile).includes('TANK_ROOM_20C') }
  return inSummer(building, { opens: openedBays(bayOpenings), blinds: blindsIn('dh', namesOf('dh', declarations.comfortProfile)), timetables: timetables(timetablesOf(zone.dwellingInfo.dwellingAreaFraction ?? 1, zone.usage === 2)), floorAboveGround, inlets: inletsOf(airInlets, group.id),
    summer: [...slowOf(inertia), ...emitterOf(declarations), ...fansOf(comfortEnhancement), 1, 1, ...heatersOf(declarations, context)],
    systems: systemsOfFlats(system), beside: besideOf(declarations, context), generations: heatOfCoils([system]) })
}

/** What offices and teaching declare, but for what each figure reads by itself. */
const OFFICE_FIELDS = new Set(['ventilation', 'heatingEmitter', 'slowInertia', 'floorAboveGround', 'windExposure', 'automaticWindows', 'comfortProfile', 'energyProfile', 'hotWater', 'heating', 'carParks', 'photovoltaic', 'lifts', 'ceilingFans', 'start'])
/** The lamps of a room, which the method fixes in some. A detector or a dimmer only counts by its number. */
export const lampsOf = (room, usage) => lampNumbers(lib.requireLamps(room, usage, 'The fast calculation'))
const lampNumbers = lamps => [lamps.powerWPerM2, lamps.controlPowerWPerM2, lamps.presenceControl, lamps.daylightControl, lamps.separateDaylightControl ? 2 : 1, lamps.desk?.illuminanceLux ?? 0, lamps.desk?.wattsPerM2PerLux ?? 0]
/** The tanks, each with its part of the taps. */
/** Whether the project has no hot water and the rules leave out the tanks that the text assumes (AMB-397). */
export const hasNoWater = (ids, hotWater) => hotWater?.kind === 'NONE_IN_THE_PROJECT' && ids.includes('NO_ASSUMED_HOT_WATER')
/** The tanks of one group, or of several with `sharedAs`. Those that the text assumes serve the whole zone, of `zoneArea` m². */
export function tanksOf(hotWater, area, zoneArea, place) {
  // A generation beside the group has them, as it has common tanks, and the place of the group is its name (AMB-681).
  if (hotWater.kind === 'ELECTRIC_WITHOUT_TANK') return { ...hotWater, count: 1, sharedAs: place }
  const assumed = hotWater.kind === 'NONE_IN_THE_PROJECT'
  const tanks = assumed ? { ...lib.assumedOfficeTanks(zoneArea, hotWater.storeyAreasM2), ...(zoneArea > area && { sharedAs: 'assumed' }) } : hotWater
  refuse(tanks.sharedAs !== undefined && zoneArea === area, 'EQUIPMENT', 'a tank for several groups of offices, in a study of one')
  return tanks
}
/** What a group has for its water, and the common tanks behind it. */
function waterOfOffices({ hotWater }, warm, without, { area, usage, zoneArea, place }) {
  const { pipes, byUnit, warmParts = [], taps: ofMachine, electric = [] } = warm ?? {}, heat = byUnit ? [2] : pipes ? [1, ...pipes] : [0], parts = warmParts.length ? [4, ...list(warmParts)] : [], beside = electric.map(([asked, watts]) => [place, asked, 1, 0, ...NO_WATER, 3, watts])
  const behind = taps => [...parts, 0, ...taps, ...heat], nothing = [0, 53, 0, 0, 0]
  if (ofMachine) return { own: behind(ofMachine), common: [], beside }
  if (without || hotWater === undefined) return { own: behind(nothing), common: [], beside }
  const tanks = tanksOf(hotWater, area, zoneArea, place), numbers = tankOfOffices(tanks, { usage, area })
  if (tanks.sharedAs !== undefined) return { own: behind(tapsBehind(numbers, tanks.count)), common: [{ name: tanks.sharedAs, place, numbers, count: tanks.count }], beside }
  // Tanks of a group that a generation heats stand beside it.
  return pipes ? { own: behind(nothing), common: [], beside: [...beside, [place, 0, tanks.count, 0, ...numbers, 0]] } : { own: [1, tanks.count, 0, ...numbers, 0], common: [], beside }
}
export const areaOfAll = members => members.reduce((total, { building }) => total + raw(building.zones[0].groups[0].area), 0)
export function checkOffices(equipment) {
  for (const [name, value] of Object.entries(equipment)) refuseField(value !== undefined && !OFFICE_FIELDS.has(name), name)
  refuse(!hasNormalWind(equipment), 'SITE_WIND')
  refuse(equipment.start !== undefined, 'START')
}
export const airedBy = ({ airingByHand: air }) => list(air === 'NONE' ? [] : [[air.flowInUse, 0, air.flowWhenEmpty, 0]])
/** How the heat reaches the rooms: from the emitters that the heating describes itself, or from `heatingEmitter`. */
function emitterInSummer({ heating, heatingEmitter }) {
  if (heating?.kind === 'AIR_TO_WATER_CIRCUITS') return lib.emittersOfCircuits(heating)
  if (heating?.kind === 'REVERSIBLE_AIR_TO_AIR') return lib.emittersOfUnits(heating)
  refuse(heatingEmitter === undefined, 'EQUIPMENT', heating?.kind)
  return lib.emitterOfOffices(heatingEmitter)
}
/** One group of offices or teaching, with the lamps of the project. */
function officeInSummer({ building, equipment }, { at, zoneArea }) {
  checkOffices(equipment)
  const [zone] = building.zones, [group] = zone.groups, { usage } = zone, area = raw(group.area)
  const ids = namesOf('dh', profileOf({ equipment })), warm = warmedInSummer(equipment, { area, usage }, { location: building.location, at }), water = waterOfOffices(equipment, warm, hasNoWater(ids, equipment.hotWater), { area, usage, zoneArea, place: at.place })
  const inertia = { ...equipment.slowInertia, area: group.area, daily: { inertiaClass: group.inertiaClass, ...(group.customInertia ? { customInertia: group.customInertia } : {}) } }
  const { rooms, solar } = groupOf(building, { opens: undefined, blinds: blindsIn('dh', ids), automatic: equipment.automaticWindows, inlets: inletsOf('NONE'), light: lightOf(building, zone, group, lampsOf), amongOthers: true })
  return { numbers: [...rooms, ...solar(), ...slowOf(inertia), ...emitterOf({ emitter: emitterInSummer(equipment) }), ...officeFansOf(equipment.ceilingFans), ...airedBy(equipment.ventilation), ...water.own], common: water.common, beside: water.beside, machines: warm?.generations ?? [], warmParts: warm?.warmParts ?? [], floors: warm?.floors ?? [], warmed: warm?.warmed ?? [] }
}
/** The list of a building for the DH, from its parts: `zones` with the numbers of each, and lists of rows. */
export const numbersInSummer = ({ zones, heating = [], water = [], wet = [], spaces = [], beside = [], generations = [], sources = [], buildings = [], shares = [], floors = [] }) =>
  complete([BUILDING_VERSION, ...list(zones), ...list(heating), ...list(water), 0, ...upToLast(wet, spaces, beside, generations.map(numbersOfGeneration), sources, buildings.length ? { numbers: buildings } : [], shares, floors)])
/** What stands in the list of a building before a zone: how many groups, systems for the air, zones, and parts of groups on circuits of their own. `all`, beside them: the groups of the whole building. */
export const NOTHING_BEFORE = { groups: 0, systems: 0, zones: 0, warmParts: 0, coldParts: 0 }
/** What one zone of offices or teaching has in `numbersInSummer`. `air` as in `zoneBefore`. */
export function officesInSummer(members, timetables, { air = 0, before: { groups: groupsBefore, systems: systemsBefore, warmParts: partsBefore, all = members.length } = NOTHING_BEFORE } = {}) {
  const [{ building, equipment }] = members, zoneArea = areaOfAll(members), { units, systems, wet, onWater, electric } = systemsOfOffices(members.map(one => one.equipment.ventilation), { before: systemsBefore })
  requireLeaks(members.map(one => one.building))
  const groups = []
  let warmParts = all + partsBefore
  members.forEach((one, place) => {
    const group = officeInSummer(one, { at: { place: groupsBefore + place, units: units[place], onWater: onWater[place], warmParts }, zoneArea })
    warmParts += group.warmParts.length
    groups.push(group)
  })
  const every = name => groups.flatMap(({ [name]: own }) => own), byWater = every('warmed'), beside = every('beside')
  // What the coils ask for counts for the season of the heating, whatever warms their water.
  const generations = [...every('machines'), ...gather(every('common')).map(commonTank), ...[...electric, ...new Set(onWater.flat())].filter(unit => unit !== undefined && !byWater.includes(unit)).map(heaterOfCoils)]
  return { zones: [[...zoneBefore(building, { timetables: timetables(timetablesOfUse(building.zones[0].usage)), floorAboveGround: equipment.floorAboveGround, air, groups: members.length }), ...groups.flatMap(({ numbers }) => numbers), ...list(systems)]], wet, beside, generations, floors: every('floors'), warmParts: every('warmParts'), systems: systems.length }
}

/** Every number of flats, offices or teaching for the DH, or a refusal. `timetables` is that of `numbersOf`. */
export const numbersOfDhBuilding = (prepared, timetables, options) => prepared.declarations ? numbersOfFlats(prepared, timetables) : numbersInSummer(officesInSummer([prepared], timetables, options))
