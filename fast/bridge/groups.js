// The DH and the Cep of a zone of homes in several thermal groups, from one study for each group, as `simulateGroups` takes them. The air passes between them.
// The library calculates the mean home of each group. The engine needs whole groups here, because the air of a zone is shared out by their size. So
// everything that grows with the number of homes is multiplied again, and the equipment is that of one home, with their number.
import * as lib from './library.js'
import { contextOf, fields, panelsOf, preparedCep, programmerOf, rulesHere, rulesOfCep, standbyOf, startOf } from './cep.js'
import { BUILDING_VERSION, checkDeclarations, groupOf, preparedDh, rulesOfDh, rulesOfDhBuilding, slowOf, zoneBefore } from './dh.js'
import { CLIMATES, electricityOfFlats, parksOf, rulesOfCepBuilding, sharedUsesOf, VERSION, withElectricity } from './cep-building.js'
import { behindPlant, generationsOf, plantIn, plantInSummer } from './common-plant.js'
import { fansOf } from './fans.js'
import { blindsIn, complete, hasNormalWind, inletsOf, list, namesOf, openedBays, peopleOf, raw } from './layout.js'
import { besideOf, coolingOf, emitterOf, heatersOf } from './plant.js'
import { refuse, refuseField } from './refusal.js'
import { systemsOfFlats } from './systems.js'
import { timetablesOf } from './timetables.js'

const everyPlace = parts => parts.map((_, place) => place)
const sum = values => values.reduce((total, value) => total + value, 0)
/** The rooms of all homes of a group, from those of its mean home: the way back of `meanHome`. */
const grown = (building, homes) => lib.meanHome({ ...building, zones: building.zones.map(zone => ({ ...zone, dwellingInfo: { ...zone.dwellingInfo, numberOfDwellings: 1 / homes } })) })
const inletsOfAll = (inlets, id, homes) => inletsOf(inlets, id).map((value, k) => k === 1 || k === 2 ? homes * value : value)

/** The groups with their homes, and the adults for each m² of the zone. Refuses what they share, but for the air. */
export function sharedZone(studies, { hall } = {}, indicator = 'dh') {
  const zone = lib.zoneOfGroups(studies, { ...(hall && { hall }) }), { homes, ids } = zone
  if (indicator === 'cep') {
    const { seasons, plants, air } = lib.sharedInZone(zone)
    refuse(!plants.length && seasons.some(others => others.length > 0), 'EQUIPMENT', 'heaters for several groups')
    refuse(air, 'EQUIPMENT', 'machines for the air of several groups')
  }
  return { homes, plans: lib.startGroups(zone, indicator), air: studies.length === 1 ? 0 : hall ? 2 + ids.indexOf(hall.groupId) : 1,
    adultsPerM2: lib.peopleOfZone(zone)?.adultsPerM2 }
}
function onlyTimetable(prepared, moving, timetables) {
  const [first, ...others] = prepared.map(({ building: { zones: [{ usage, dwellingInfo }] } }) => timetablesOf(dwellingInfo.dwellingAreaFraction ?? 1, usage === 2, moving))
  refuse(others.some(other => JSON.stringify(other) !== JSON.stringify(first)), 'EQUIPMENT', 'groups with another share of rooms that are lived in')
  return timetables(first)
}
/** Each group with its whole rooms and its place, and the numbers of its rooms. */
const partsOf = (prepared, { homes, adultsPerM2 }, given) => prepared.map((one, place) => {
  const own = { place, homes: homes[place] }, building = grown(one.building, own.homes), [zone] = building.zones, [group] = zone.groups, { inlets, ...rooms } = given(one)
  refuse(building.solarizedBuffers?.length > 0, 'SOLARIZED_BUFFER', 'beside several groups')
  return { ...one, own, whole: building, meanGroup: one.building.zones[0].groups[0], zone, ...groupOf(building, { ...rooms, inlets: inletsOfAll(inlets, group.id, own.homes), people: adultsPerM2 === undefined ? own.homes * peopleOf(one.building.zones[0]) : adultsPerM2 * raw(group.area) }) }
})

/** Every number of the zone for the DH, and its rules. */
export function dhOfGroups(studies, shared, timetables) {
  const prepared = studies.map((study, i) => preparedDh(study, shared.plans[i])), [{ building, declarations: { floorAboveGround } }] = prepared
  for (const { declarations } of prepared) checkDeclarations(declarations)
  const parts = partsOf(prepared, shared, ({ declarations }) => ({ opens: openedBays(declarations.bayOpenings), blinds: blindsIn('dh', namesOf('dh', declarations.comfortProfile)), inlets: declarations.airInlets })), beside = []
  const groups = parts.flatMap(({ declarations, own, zone, meanGroup, rooms, solar }) => {
    const context = { group: meanGroup, usage: zone.usage, location: building.location, siteAltitude: declarations.siteAltitude, coolTankRoom: namesOf('dh', declarations.comfortProfile).includes('TANK_ROOM_20C') }
    beside.push(...besideOf(declarations, context, own))
    const before = [...rooms, ...solar(), ...slowOf(declarations.inertia).map(value => own.homes * value), ...emitterOf(declarations), ...fansOf(declarations.comfortEnhancement, own.homes)]
    if (!plantIn(declarations)) return [...before, 1, own.homes, ...heatersOf(declarations, context)]
    const { pipes, taps } = behindPlant(declarations, context, own.homes)
    return [...before, 0, ...taps, 1, ...pipes]
  })
  const common = plantIn(prepared[0].declarations) ? plantInSummer(prepared[0].declarations, everyPlace(parts), { group: parts[0].meanGroup }) : { heating: [], water: [], generations: [] }
  return { rules: [...rulesOfDh(prepared[0]), ...rulesOfDhBuilding(prepared[0])],
    numbers: complete([BUILDING_VERSION, ...zoneBefore(building, { timetables: onlyTimetable(prepared, false, timetables), floorAboveGround, air: shared.air, groups: parts.length }), ...groups,
      ...list(parts.flatMap(({ declarations, own }) => systemsOfFlats(declarations.system, own))), ...list(common.heating), ...list(common.water), 0, ...(beside.length || common.generations.length ? [0, 0, ...list(beside), ...(common.generations.length ? list(common.generations) : [])] : [])]) }
}

/** Every number of the zone for the Cep with the DH of each group, and its rules. */
export function cepOfGroups(studies, shared, timetables, dhs, climate) {
  const prepared = studies.map((study, i) => preparedCep(study, shared.plans[i])), [first] = prepared, { building, thc: { floorAboveGround, installedUses } } = first, rules = rulesHere(first)
  let lifts = [0]
  for (const { thc, building: { zones: [zone] }, edition } of prepared) {
    refuse((zone.isCooled === true) !== (thc.cooling !== undefined), 'COOLING', 'without the machine')
    for (const [name, value] of Object.entries(thc)) refuseField(value !== undefined && !fields.has(name), name)
    refuse(!hasNormalWind(thc), 'SITE_WIND')
    // The lifts stand in every group in the same words, with all flats of the zone, and so do the panels.
    lifts = sharedUsesOf(thc, zone, edition, true).lifts
  }
  const parts = partsOf(prepared, shared, ({ thc }) => ({ opens: openedBays(thc.bayOpenings), blinds: blindsIn('cep'), inlets: thc.airInlets, start: startOf(thc.initialCheckpoint).rooms })), beside = []
  const groups = parts.flatMap(({ thc, own, meanGroup, rooms }, i) => {
    const context = contextOf(prepared[i], rules, meanGroup), equipment = { ...thc, sharedHp: thc.sharedSystem }
    beside.push(...besideOf(equipment, context, own))
    const plant = plantIn(thc) && behindPlant(thc, { ...context, siteAltitude: thc.siteAltitude }, own.homes)
    refuse(plant && thc.cooling !== undefined, 'COOLING', 'beside a boiler of several homes')
    return [...rooms, ...emitterOf(thc), ...programmerOf(thc, building.location), ...(plant ? [0, 0, ...plant.pipes, ...plant.taps] : [1, 1, own.homes, ...heatersOf(equipment, context), ...coolingOf(thc, standbyOf(rules))]), ...fansOf(thc.cooling === undefined ? thc.ceilingFan : 'NONE', own.homes), 0]
  })
  const systems = parts.flatMap(({ thc: { system }, own }) => withElectricity(systemsOfFlats(system, own), electricityOfFlats(system).map(watts => watts.map(value => own.homes * value))))
  const area = sum(parts.map(({ whole }) => whole.regulatoryReferenceSurface.value))
  return { rules: [...rulesOfCep(first), ...rulesOfCepBuilding(first)],
    numbers: complete([VERSION, ...zoneBefore(building, { timetables: onlyTimetable(prepared, true, timetables), floorAboveGround, air: shared.air, groups: parts.length }), ...groups,
      ...list(systems), ...list(plantIn(first.thc) ? generationsOf(first.thc, everyPlace(parts), contextOf(first, rules, parts[0].meanGroup)) : []), 0, ...lifts, ...parksOf(installedUses.carParks, area, rules.has('CAR_PARK_DETECTED_ALL_DAY')), ...panelsOf(first.thc.photovoltaic && { ...first.thc.photovoltaic, homes: 1 }, climate, rules), CLIMATES.indexOf(building.location.climateZone), ...dhs.flatMap(dh => [dh, 1250]), 0, 0, 0, 0, ...(beside.length ? [0, 0, ...list(beside)] : [])]) }
}
/** The Cep of the zone, from the answer of the engine. */
export function cepOfZone(studies, shared, dhs, answer) {
  const { building } = preparedCep(studies[0], shared.plans[0]), { altitude } = building.location, cooled = building.zones[0].isCooled === true
  refuse(!cooled && dhs.some(dh => dh > 350) && (altitude === 400 || altitude === 800), 'ALTITUDE')
  const [cep, cepNr, areaM2] = answer
  return { cep, cepNr, areaM2, groups: dhs.map((dh, i) => ({ dh, ...(answer[34 + 7 * i] ? { coldTank: true } : {}) })) }
}
