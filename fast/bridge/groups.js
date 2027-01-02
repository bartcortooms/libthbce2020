// The DH and the Cep of homes in several thermal groups of one zone, or in two zones, from one study for each group, as `simulateGroups` and
// `simulateZonesOfGroups` take them. The air passes between the groups of a zone, and a plant, lifts or panels can serve them all.
// The library calculates the mean home of each group. The engine needs whole groups here, because the air of a zone is shared out by their size. So
// everything that grows with the number of homes is multiplied again, and the equipment is that of one home, with their number.
import * as lib from './library.js'
import { contextOf, fields, machineRulesOf, panelsOf, preparedCep, programmerOf, rulesHere, rulesOfCep, startOf } from './cep.js'
import { checkDeclarations, groupOf, numbersInSummer, preparedDh, rulesOfDh, rulesOfDhBuilding, slowOf, zoneBefore } from './dh.js'
import { electricityOfFlats, endOfAnswer, numbersOfBuilding, parksOf, rulesOfCepBuilding, sharedUsesOf, withElectricity } from './cep-building.js'
import { airMachinesOf, commonAirMachines, hasAirMachines } from './air-machines.js'
import { behindPlant, cooledBy, coolerOf, generationsOf, heatOfCoils, lossSharesOfGenerations, plantIn, plantInSummer, WIRES } from './common-plant.js'
import { sourcesOf, ventilationOf } from './extracted-air.js'
import { fansOf } from './fans.js'
import { blindsIn, hasNormalWind, inletsOf, list, namesOf, openedBays, peopleOf, raw, spacesOf } from './layout.js'
import { besideOf, coolingOf, emitterOf, floorOnWater, hasWoodBoiler, heatersOf, lossSharesOf, waterHeaterOf } from './plant.js'
import { refuse, refuseField } from './refusal.js'
import { systemsOfFlats } from './systems.js'
import { timetablesOf } from './timetables.js'

const sum = values => values.reduce((total, value) => total + value, 0)
/** The rooms of all homes of a group, from those of its mean home: the way back of `meanHome`. */
const grown = (building, homes) => lib.meanHome({ ...building, zones: building.zones.map(zone => ({ ...zone, dwellingInfo: { ...zone.dwellingInfo, numberOfDwellings: 1 / homes } })) })
const inletsOfAll = (inlets, id, homes) => inletsOf(inlets, id).map((value, k) => k === 1 || k === 2 ? homes * value : value)

/** From the groups that share the heating season of each. */
function electricSets(seasons, plants) {
  const sets = new Map()
  seasons.forEach((others, i) => {
    if (others.every(k => plants.some(own => own.includes(i) && own.includes(k)))) return
    const own = [i, ...others].sort((a, b) => a - b)
    refuse(plants.some(set => set.includes(i)) || own.some(k => JSON.stringify([k, ...seasons[k]].sort((a, b) => a - b)) !== JSON.stringify(own)), 'EQUIPMENT', 'heaters for several groups beside a common plant')
    sets.set(own[0], own)
  })
  return [...sets.values()]
}
/** The groups of each zone with their homes, their plans, and the adults for each m² of the zone. `sets`: the groups behind each common plant, counted through the building, and `electric` those with common electric heaters that nobody can shut off alone. Refuses what else they share, but for the air. `withUses`: their plant serves other uses too. */
export function sharedZones(zones, indicator = 'dh', withUses = false) {
  const studies = zones.flatMap(zone => zone.studies), { seasons, plants, air } = studies.length > 1 ? lib.sharedInZones(zones) : { seasons: [], plants: [[0]], air: false }
  // Those on one plant have its season, and so have those on one machine for the air.
  const electric = indicator === 'cep' && !air ? electricSets(seasons, plants) : []
  return { ...placed(zones, { plants, electric }, lib.startZones(zones, indicator, undefined, withUses)), withUses, seasonOf: place => seasons[place] ?? [] }
}
/** The same for several buildings on one plant or on common electric heaters, `buildings` with the building of each zone. */
export function sharedBuildings(given, indicator) {
  const { zones, seasons, plants, panels, buildings } = lib.sharedInBuildings(given)
  return { ...placed(zones, { plants, electric: indicator === 'cep' ? electricSets(seasons, plants) : [] }, lib.startZones(zones, indicator, { plants, panels, buildings })), buildings }
}
function placed(zones, { plants, electric }, plans) {
  const studies = zones.flatMap(zone => zone.studies)
  let next = 0
  // A plant of one group alone is one too.
  const sets = [...plants, ...studies.flatMap((_, i) => plants.some(own => own.includes(i)) ? [] : [[i]])]
  return { studies, sets, electric, zones: zones.map((zone, z) => ({ studies: zone.studies, homes: zone.homes, plans: plans[z], places: zone.studies.map(() => next++), adultsPerM2: lib.peopleOfZone(zone)?.adultsPerM2,
    air: zone.studies.length === 1 ? 0 : zone.hallGroupId === undefined ? 1 : 2 + zone.ids.indexOf(zone.hallGroupId) })) }
}
/** The groups of one zone, and the two zones of a building. A zone is one study, or the studies of its groups. */
export const oneZone = (studies, { hall } = {}) => [lib.zoneOfGroups(studies, { ...(hall && { hall }) })]
export const twoZones = zones => lib.zonesOf(Array.isArray(zones) ? zones.map(zone => zone?.groups ? zone : { groups: [zone] }) : zones)

function onlyTimetable(prepared, moving, timetables) {
  const [first, ...others] = prepared.map(({ building: { zones: [{ usage, dwellingInfo }] } }) => timetablesOf(dwellingInfo.dwellingAreaFraction ?? 1, usage === 2, moving))
  refuse(others.some(other => JSON.stringify(other) !== JSON.stringify(first)), 'EQUIPMENT', 'groups with another share of rooms that are lived in')
  return timetables(first)
}
/** Each group with its whole rooms, its place in the zone and `at`, the one in the building. */
const partsOf = (prepared, { homes, adultsPerM2, places }, given) => prepared.map((one, place) => {
  const own = { place, homes: homes[place] }, building = grown(one.building, own.homes), [zone] = building.zones, [group] = zone.groups, { inlets, ...rooms } = given(one)
  return { ...one, own, at: { place: places[place], homes: own.homes }, whole: building, meanGroup: one.building.zones[0].groups[0], zone,
    ...groupOf(building, { ...rooms, inlets: inletsOfAll(inlets, group.id, own.homes), people: adultsPerM2 === undefined ? own.homes * peopleOf(one.building.zones[0]) : adultsPerM2 * raw(group.area) }) }
})
/** The zones with their prepared groups, and the rules of all. */
function preparedZones({ zones, withUses }, prepare, rulesOf) {
  const all = zones.map(zone => ({ ...zone, prepared: zone.studies.map((study, i) => prepare(study, zone.plans[i], withUses)) })), [rules, ...others] = all.flatMap(({ prepared }) => prepared.map(rulesOf))
  refuse(others.some(other => JSON.stringify(other) !== JSON.stringify(rules)), 'RULE', 'groups with other rules')
  return { all, rules }
}
/** What `list` gives for each common plant, from the groups behind it and the first of them. `buildings`: that of each, where there are several. */
const plantsOf = (parts, { sets, buildings }, declaredOf, list) => sets.flatMap(places => {
  const members = places.map(place => ({ declared: declaredOf(parts[place]), place, homes: parts[place].at.homes, building: buildings?.[place] }))
  return plantIn(members[0].declared) ? [list(members, parts[places[0]])] : []
})
/** The group behind a plant that serves no other. */
const placeAlone = members => members.length === 1 ? { place: members[0].place, homes: members[0].homes } : {}
/** A part of a group on another generation than the rest has a number behind those of all groups of the building, also those of other uses (`groupsOfAll`). */
const linksBehind = ({ studies, groupsOfAll = studies.length }) => () => groupsOfAll++
/** The groups on a plant that have electric heaters beside its water, with the part of their floor that this water heats. */
const floorsIn = (parts, declaredOf) => parts.flatMap(part => { const declared = declaredOf(part), floor = plantIn(declared) && floorOnWater(declared); return floor === undefined ? [] : [[part.at.place, floor]] })
/** A zone up to its groups, the groups, and the systems for its air. */
const zoneNumbers = ({ prepared: [{ building }], air }, floorAboveGround, timetables, groups, systems) => [...zoneBefore(building, { timetables, floorAboveGround, air, groups: groups.length }), ...groups.flat(), ...list(systems)]

/** Every number of the zones for the DH, and their rules. */
export function dhOfGroups(shared, timetables) {
  const { rules, parts } = dhPartsOfHomes(shared, timetables)
  return { rules, numbers: numbersInSummer(parts) }
}
/** The systems for the air of these groups, which pipes count through the building. */
const systemsIn = (all, declaredOf) => sum(all.flatMap(one => ventilationOf(declaredOf(one)).map(system => systemsOfFlats(system).length)))
/** What they have in `numbersInSummer`, and how many systems for the air. */
export function dhPartsOfHomes(shared, timetables) {
  const { all, rules } = preparedZones(shared, preparedDh, one => { checkDeclarations(one.declarations); return [...rulesOfDh(one), ...rulesOfDhBuilding(one)] }), every = [], beside = [], shares = []
  const zones = all.map(zone => {
    const parts = partsOf(zone.prepared, zone, ({ declarations }) => ({ opens: openedBays(declarations.bayOpenings), blinds: blindsIn('dh', namesOf('dh', declarations.comfortProfile)), inlets: declarations.airInlets }))
    every.push(...parts)
    const groups = parts.map(({ declarations, building, own, at, zone: { usage }, meanGroup, rooms, solar }) => {
      const context = { group: meanGroup, usage, location: building.location, siteAltitude: declarations.siteAltitude, coolTankRoom: namesOf('dh', declarations.comfortProfile).includes('TANK_ROOM_20C') }
      beside.push(...besideOf(declarations, context, at))
      shares.push(...lossSharesOf(declarations, context, at))
      const before = [...rooms, ...solar(), ...slowOf(declarations.inertia).map(value => own.homes * value), ...emitterOf(declarations), ...fansOf(declarations.comfortEnhancement, own.homes)]
      if (!plantIn(declarations)) return [...before, 1, own.homes, ...heatersOf(declarations, context)]
      const { pipes, taps, links } = behindPlant(declarations, context, own.homes)
      return [...before, ...links, 0, ...taps, 1, ...pipes]
    })
    return zoneNumbers(zone, parts[0].declarations.floorAboveGround, onlyTimetable(zone.prepared, false, timetables), groups, parts.flatMap(({ declarations, own }) => ventilationOf(declarations).flatMap(system => systemsOfFlats(system, own))))
  })
  const nextLink = linksBehind(shared), sources = sourcesOf(every.map(({ declarations, own: { homes } }) => ({ systems: ventilationOf(declarations), homes })))
  let before = 0
  const plants = plantsOf(every, shared, ({ declarations }) => declarations, (members, { meanGroup }) => {
    const plant = plantInSummer(members, { group: meanGroup, sources, nextLink, withUses: shared.withUses, ...placeAlone(members) })
    shares.push(...lossSharesOfGenerations(members, before))
    before += plant.generations.length
    return plant
  }), of = name => plants.flatMap(plant => plant[name]), generations = [...of('generations'), ...heatOfCoils(every.flatMap(({ declarations }) => ventilationOf(declarations)))]
  const buildings = shared.buildings ? [...list(shared.buildings), ...generations.map(() => 0)] : []
  return { rules, warmParts: nextLink() - linksBehind(shared)(), systems: systemsIn(every, ({ declarations }) => declarations), parts: { floors: floorsIn(every, ({ declarations }) => declarations), zones, heating: of('heating'), water: of('water'), spaces: spacesOf(...every.map(({ whole }) => whole)), beside, generations, sources: sources.list, buildings, shares } }
}

/** Common electric heaters as a generation that always runs for all its groups. It has the power of all, and the library that of each group (AMB-233). */
function electricGeneration(parts, places) {
  const watts = sum(places.map(place => {
    const { thc: { generators, emitter }, at } = parts[place], heater = generators?.heating
    refuse(emitter?.kind !== 'CONVENTIONAL_SINGLE_JOULE' || heater?.kind !== 'DIRECT_JOULE', 'EQUIPMENT', 'heaters of another kind for several groups')
    return at.homes * raw(heater.nominalPower)
  }))
  return [1, 0, 1, ...list(places), 0, 0, 0, 0, 1, 0, 0, 1, 0, 20, 0, 0, 0, 1, watts, 0, watts]
}

/** Whether the heat pump of the rooms also cools their floors. */
const coolsFloors = thc => thc.heatingInstallation?.cooling !== undefined
/** What homes declare for the Cep, after refusing what the engine does not take. The lifts stand in every group of a zone in the same words, with all flats of the zone, and so do the panels. */
function checkedCep(prepared, placeOfZone) {
  const { thc, building: { zones: [zone] }, edition } = prepared
  refuse((zone.isCooled === true) !== (thc.cooling !== undefined || coolsFloors(thc)), 'COOLING', 'without the machine')
  for (const [name, value] of Object.entries(thc)) refuseField(value !== undefined && !fields.has(name), name)
  refuse(!hasNormalWind(thc), 'SITE_WIND')
  return sharedUsesOf(thc, zone, edition, placeOfZone, rulesHere(prepared)).lifts
}
/** The lifts of the building. Two zones name the same ones, or each its own. */
function liftsOfZones(all) {
  const placeOfZone = new Map(all.map(({ prepared: [{ building }] }, z) => [building.zones[0].id, z])), lifts = all.map(({ prepared }) => prepared.map(one => checkedCep(one, placeOfZone))[0])
  return [...new Map(lifts.flatMap(own => [[JSON.stringify(own), own]])).values()].flat()
}

/** The car parks and the solar panels, which every zone of a building names in the same words. `ownOf`: which of several buildings, `of` for each zone, has what. */
function commonOfBuildings(all, every, { of = all.map(() => 0), rules, climate }) {
  const buildings = [...new Set(of)].map(b => {
    const zones = of.flatMap((own, z) => own === b ? [z] : []), { thc: { installedUses, photovoltaic } } = all[zones[0]].prepared[0]
    const area = sum(zones.flatMap(z => all[z].places).map(place => every[place].whole.regulatoryReferenceSurface.value))
    return { zones, parks: parksOf(installedUses.carParks, area, rules.has('CAR_PARK_DETECTED_ALL_DAY')), panels: panelsOf(photovoltaic && { ...photovoltaic, homes: 1 }, climate, rules) }
  })
  const parks = buildings.flatMap(own => own.parks)
  if (buildings.length === 1) return { parks, panels: buildings[0].panels }
  // The plant of several buildings stands outside them, so it does not matter in which one it is. The panels on the plot of all are none.
  return { parks, panels: [0], ownOf: generations => [...list(of), ...generations.map(() => 0), ...buildings.flatMap(({ zones, parks: { length } }) => Array.from({ length }, () => list(zones)).flat()), ...buildings.flatMap(own => own.panels)] }
}

/** The machines for the air of one group, after adding what the lists of the building have of them. */
function airMachinesIn(thc, machineRules, at, { air, beside }) {
  const machines = airMachinesOf(thc, machineRules, at), before = beside.length
  air.groups.push({ ...at, shared: machines.shared })
  air.coolersBeside.push(...machines.coolersBeside.map(([k, ...numbers]) => [before + k, ...numbers]))
  air.fans.push(...machines.fans)
  air.coils.push(...machines.coils)
  beside.push(...machines.beside)
  return machines
}

/** Every number of the zones for the Cep with the DH of each group, and their rules. `prepare`: see `besideUses`. */
export function cepOfGroups(shared, timetables, dhs, climate, prepare) {
  const { rules, parts } = cepPartsOfHomes(shared, timetables, climate, prepare)
  return { rules, numbers: numbersOfBuilding({ ...parts, dhs }) }
}
/** What they have in `numbersOfBuilding`, without the DH, and how many systems for the air. */
export function cepPartsOfHomes(shared, timetables, climate, prepare = preparedCep) {
  const { all, rules: ids } = preparedZones(shared, prepare, one => [...rulesOfCep(one), ...rulesOfCepBuilding(one)]), [first] = all[0].prepared, { building } = first, rules = rulesHere(first)
  const lifts = liftsOfZones(all), every = [], beside = [], shares = [], air = { groups: [], coolersBeside: [], fans: [], coils: [] }
  const zones = all.map(zone => {
    const parts = partsOf(zone.prepared, zone, ({ thc }) => ({ opens: openedBays(thc.bayOpenings), blinds: blindsIn('cep'), inlets: thc.airInlets, start: startOf(thc.initialCheckpoint).rooms }))
    every.push(...parts)
    const groups = parts.map(({ thc, own, at, meanGroup, rooms }, i) => {
      const context = contextOf(zone.prepared[i], rules, meanGroup), equipment = { ...thc, sharedHp: thc.sharedSystem }
      beside.push(...besideOf(equipment, context, at))
      shares.push(...lossSharesOf(equipment, context, at))
      const plant = plantIn(thc) && behindPlant(thc, { ...context, siteAltitude: thc.siteAltitude }, own.homes)
      refuse(plant && thc.cooling !== undefined, 'COOLING', 'beside a boiler of several homes')
      const wired = shared.electric.some(places => places.includes(at.place))
      const machines = hasAirMachines(thc) ? airMachinesIn(thc, machineRulesOf(rules), at, { air, beside }) : undefined
      refuse(machines && (plant || wired), 'EQUIPMENT', 'several machines for the air beside a common plant')
      const equipped = () => machines ? [own.homes, ...heatersOf(equipment, { ...context, roomHeater: machines.heater }), ...machines.cooling]
        : [own.homes, ...(plant || wired ? waterHeaterOf : heatersOf)(equipment, context), ...coolingOf(thc, machineRulesOf(rules))]
      const behind = () => thc.heatingInstallation ? [0, 1, ...equipped(), ...plant.pipes] : [...plant.links, 0, 0, ...plant.pipes, ...plant.taps]
      return [...rooms, ...emitterOf(thc), ...programmerOf(thc, building.location), ...(plant ? behind() : wired ? [0, 1, ...equipped(), ...WIRES] : [machines?.shared ? 3 : 1, 1, ...equipped()]), ...fansOf(thc.cooling === undefined && !coolsFloors(thc) ? thc.ceilingFan : 'NONE', own.homes), ...(coolsFloors(thc) ? cooledBy(thc, own.homes) : machines?.cooledBy ?? [0])]
    })
    const systems = parts.flatMap(({ thc, own }) => ventilationOf(thc).flatMap(system => withElectricity(systemsOfFlats(system, own), electricityOfFlats(system).map(watts => watts.map(value => own.homes * value)))))
    return zoneNumbers(zone, parts[0].thc.floorAboveGround, onlyTimetable(zone.prepared, true, timetables), groups, systems)
  })
  const generations = [], coolers = [], nextLink = linksBehind(shared), sources = sourcesOf(every.map(({ thc, own: { homes } }) => ({ systems: ventilationOf(thc), homes })))
  plantsOf(every, shared, ({ thc }) => thc, (members, part) => {
    const context = { ...contextOf(part, rules, part.meanGroup), standby: machineRulesOf(rules).standby, sources, nextLink, withUses: shared.withUses, ...placeAlone(members) }
    const [{ declared }] = members
    if (coolsFloors(declared)) coolers.push(coolerOf(declared, members.map(({ place }) => place), context, { place: generations.length, at: coolers.length }))
    shares.push(...lossSharesOfGenerations(members, generations.length))
    generations.push(...generationsOf(members, context))
  })
  generations.push(...shared.electric.map(places => electricGeneration(every, places)), ...heatOfCoils(every.flatMap(({ thc }) => ventilationOf(thc))))
  const { parks, panels, ownOf } = commonOfBuildings(all, every, { of: shared.buildings, rules, climate })
  return { rules: ids, warmParts: nextLink() - linksBehind(shared)(), systems: systemsIn(every, ({ thc }) => thc), parts: { floors: floorsIn(every, ({ thc }) => thc), location: building.location, zones, generations, coolers: coolers.map(({ machine }) => machine), lifts, parks, panels, highest: every.map(() => 1250), airMachines: commonAirMachines(air.groups, shared.seasonOf), unitFans: air.fans,
    roomsCooled: coolers.map(({ rooms }) => rooms), sources: sources.list, spaces: spacesOf(...every.map(({ whole }) => whole)), beside, ownOf: ownOf?.(generations), besideCools: air.coolersBeside, byNeed: air.coils, shares } }
}
const burnsWoodIn = ({ zones }) => zones.some(({ studies: [first], plans: [plan] }) => hasWoodBoiler(preparedCep(first, plan)))
const zonesIn = ({ zones }, dhs, notices) => zones.map(({ places }) => ({ groups: places.map(place => ({ dh: dhs[place], ...notices[place] })) }))
/** The Cep of all zones together, from the answer of the engine, and what is known of each group in the order in which they were given. */
export function cepOfZones(shared, dhs, answer) {
  const [cep, cepNr, areaM2] = answer, { notices } = endOfAnswer(answer, { groups: dhs.length, wood: burnsWoodIn(shared) })
  return { cep, cepNr, areaM2, zones: zonesIn(shared, dhs, notices) }
}
/** The same for each of several buildings. */
export function cepOfBuildings(shared, dhs, answer) {
  const { notices, ofBuildings } = endOfAnswer(answer, { groups: dhs.length, buildings: Math.max(...shared.buildings) + 1, wood: burnsWoodIn(shared) }), zones = zonesIn(shared, dhs, notices)
  return { buildings: ofBuildings.map(([cep, cepNr, areaM2], b) => ({ cep, cepNr, areaM2, zones: zones.filter((_, z) => shared.buildings[z] === b) })) }
}
