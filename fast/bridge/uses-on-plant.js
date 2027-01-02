// Several uses of a building on one boiler, heat network or heat pump, such as homes above offices (AMB-462 and AMB-677), as one building of the engine: a zone with its own rules for each use, and the plant once.
import * as lib from './library.js'
import { REST_OF_THREE_SERVICES, rulesOfCep } from './cep.js'
import { endOfAnswer, numbersOfBuilding } from './cep-building.js'
import { coldOnOnePlant, onOnePlant } from './common-plant.js'
import { NOTHING_BEFORE, numbersInSummer, rulesOfDh } from './dh.js'
import { cepPartsOfHomes, dhPartsOfHomes, oneZone, sharedZones, twoZones } from './groups.js'
import { list } from './layout.js'
import { cepPartsOfOffices, dhPartsOfOffices, officesOfZone } from './office-groups.js'
import { burnsWood } from './plant.js'
import { refuse, Refused } from './refusal.js'

const total = values => values.reduce((sum, value) => sum + value, 0)
/** Does `work` for one use, and says in which one something is refused. */
export function inUse(id, work) {
  try { return work() } catch (error) {
    throw error instanceof Refused ? new Refused(error.code, `use '${id}'` + (error.where === undefined ? '' : ', ' + error.where)) : error
  }
}

/** The uses on one plant, homes first, because the plant follows their rules. `place`: that of the use in the building. `accepted`: what the library refuses is a refusal. */
export function usesOnPlant(plant, checked, indicator, accepted) {
  const meeting = lib.usesTogether(plant, plant.uses.map(u => checked[u]))
  const uses = plant.uses.map(place => {
    const { id, zones } = checked[place], [{ groups, houses, ...options }] = zones
    return inUse(id, () => {
      if (houses) throw new Refused('EQUIPMENT', 'houses that are described by a mean one')
      if (!lib.haveOffices(groups)) return { place, id, shared: accepted(() => sharedZones(zones.length === 2 ? twoZones(zones) : oneZone(groups, options), indicator, true)) }
      return { place, id, zone: accepted(() => { const zone = officesOfZone(groups, options, indicator); lib.startOffices(groups, zone.options, indicator, { plant: meeting.place(place) }); return zone }) }
    })
  }).sort((a, b) => Number(b.shared !== undefined) - Number(a.shared !== undefined))
  const sizes = uses.map(({ shared, zone }) => shared ? shared.zones.map(({ places }) => places.length) : [zone.studies.length]), climate = checked[plant.uses[0]].zones[0].groups[0].climate
  return { uses, sizes, groups: total(sizes.flat()), climate, burnsWood: burnsWood(plant.machines), cools: plant.machines.cooling !== undefined }
}
/** The parts of each use in turn, which know what stands before them. `ofHomes` and `ofOffices` give them, and the rules of the use. */
function partsOfUses({ uses, sizes, groups: all }, ofHomes, ofOffices) {
  const before = { ...NOTHING_BEFORE, all }
  return uses.map((use, k) => {
    const found = inUse(use.id, () => use.shared ? ofHomes({ ...use.shared, groupsOfAll: all }, use) : ofOffices(use.zone, { ...before }, use))
    before.groups += total(sizes[k])
    before.zones += sizes[k].length
    before.warmParts += found.warmParts ?? found.parts.warmParts.length
    before.coldParts += found.parts.coldParts?.length ?? 0
    before.systems += found.systems ?? found.parts.systems
    return found
  })
}
/** The lists of all uses behind each other, and the plant once. A zone names its rules: `setOf` gives the number of a set to each list of them. */
function joined(found, setOf) {
  const parts = found.map(own => own.parts), names = new Set(parts.flatMap(own => Object.keys(own).filter(name => Array.isArray(own[name])))), of = name => parts.flatMap(own => own[name] ?? []), generations = onOnePlant(of('generations'))
  return { ...Object.fromEntries([...names].map(name => [name, of(name)])), generations, ...coldOnOnePlant(of('coolers'), of('roomsCooled'), generations), zones: found.flatMap(({ rules, parts: { zones } }) => zones.map(([usage, ...numbers]) => [usage + 100 * (1 + setOf(rules)), ...numbers])) }
}
/** The rules of the plant: those of the homes on it, or those that homes would have with the same profile. */
const rulesOfPlant = ({ uses: [{ shared, zone }] }, [{ rules }], ofProfile) => shared ? rules : ofProfile(lib.planOf(zone.studies[0]).office.equipment)

const OF_BOILERS = ['BOILER_HEAT_BY_SERVICE', 'BOILER_EFFICIENCY_IN_USE', 'HOT_WATER_AT_FULL_LOAD']
/** The DH of homes does not take our rules for boilers that stand behind a heat pump. That of other uses without homes does in the library, which is an open question. */
function requireBoilersByText({ uses: [{ shared, zone }] }, rules) {
  const { machine, backup, location } = shared ? {} : lib.planOf(zone.studies[0]).office.equipment.heating
  refuse(machine !== undefined && backup?.boiler && location === 'HEATED_VOLUME' && OF_BOILERS.some(id => rules.includes(id)), 'RULE', 'our rules for gas boilers in the heated rooms, behind a heat pump of several uses without homes')
}

/** Every number of the uses for the DH, and the rules of the plant. */
export function dhOfUses(unit, timetables, setOf) {
  const found = partsOfUses(unit, shared => dhPartsOfHomes(shared, timetables), (zone, before) => dhPartsOfOffices(zone, timetables, before))
  const rules = rulesOfPlant(unit, found, ({ comfortProfile }) => rulesOfDh({ declarations: { comfortProfile } }))
  requireBoilersByText(unit, rules)
  return { rules, numbers: numbersInSummer(joined(found, setOf)) }
}
/** The same for the Cep. `besides`: for each use in the order of `unit` what `besideUses` gives, which takes out what it shares with others. Gives a function, because the electricity of the panels may follow later: Wh of every hour. */
export function cepOfUses(unit, timetables, setOf, dhs, besides) {
  const { climate, sizes } = unit, prepareIn = use => besides[unit.uses.indexOf(use)].prepare
  const found = partsOfUses(unit, (shared, use) => cepPartsOfHomes(shared, timetables, climate, prepareIn(use)), (zone, before, use) => cepPartsOfOffices(zone, timetables, climate, prepareIn(use), before))
  const parts = joined(found, setOf), places = sizes.reduce((all, own) => [...all, own.map((_, z) => all.flat().length + z)], [])
  // Every use carries its own part of the car parks.
  const zonesOfParks = found.flatMap(({ parts: { parks = [] } }, k) => parks.map(() => places[k]))
  const numbersWith = panels => numbersOfBuilding({ ...parts, location: found[0].parts.location, dhs, perZone: true, panels: [0], ownOf: [...list(parts.zones.map(() => [0])), ...parts.generations.map(() => 0), ...zonesOfParks.flatMap(zones => list(zones.map(zone => [zone]))), ...(panels ? [1, ...panels] : [0])] })
  const rules = rulesOfPlant(unit, found, ({ energyProfile }) => rulesOfCep({ thc: { comparisonProfile: energyProfile } }))
  // The heat pump of homes may cool another use.
  return { rules: unit.cools ? [...new Set([...rules, REST_OF_THREE_SERVICES])] : rules, numbersWith }
}
/** Each use in the order of `unit`, from the answer of the engine: its Cep by floor area from those of its zones, and its groups with their DH. */
export function cepInAnswer({ sizes, groups, burnsWood: wood }, dhs, answer) {
  const zones = sizes.flat(), { ofZones, notices } = endOfAnswer(answer, { groups, zones: zones.length, buildings: 1, wood })
  let zone = 0, group = 0
  return sizes.map(own => {
    const places = own.map(() => zone++), mean = k => total(places.map(z => ofZones[z][k] * ofZones[z][2])) / total(places.map(z => ofZones[z][2]))
    return { cep: mean(0), cepNr: mean(1), zones: own.map(count => ({ groups: Array.from({ length: count }, () => ({ dh: dhs[group], ...notices[group++] })) })) }
  })
}
