// The DH and the Cep of offices or teaching in several thermal groups of one zone, from one study for each group, as `simulateGroups` takes them. The air
// passes between the groups. Each has equipment of its own or shares it with others by name (`sharedAs`), and they name the same lifts, car parks and solar panels.
// Groups stay as they are here: there is no mean home.
import * as lib from './library.js'
import { preparedCep, rulesOfCep } from './cep.js'
import { numbersOfBuilding, partsOfOffices, rulesOfCepBuilding, withDh } from './cep-building.js'
import { numbersInSummer, officesInSummer, preparedDh, rulesOfDh, rulesOfDhBuilding } from './dh.js'
import { hasWoodBoiler } from './plant.js'
import { refuse } from './refusal.js'

/** The studies, once the library has seen that they go together, and how they share their air, as in `zoneBefore`. */
export function officesOfZone(studies, { hall, houses } = {}, indicator) {
  const options = { ...(hall && { hall }), ...(houses && { houses }) }, declared = lib.checkedOffices(studies, options, indicator === 'cep'), ids = declared.map(({ building }) => building.zones[0].groups[0].id)
  return { studies, options, air: studies.length === 1 ? 0 : hall === undefined ? 1 : 2 + ids.indexOf(hall.groupId) }
}
/** The rules of all groups together. */
function rulesOfAll(prepared, rulesOf) {
  const [rules, ...others] = prepared.map(rulesOf)
  refuse(others.some(other => JSON.stringify(other) !== JSON.stringify(rules)), 'RULE', 'groups with other rules')
  return rules
}
/** Every number of the zone for the DH, and its rules. */
export function dhOfOffices({ studies, air }, timetables) {
  const { rules, parts } = dhPartsOfOffices({ studies, air }, timetables)
  return { rules, numbers: numbersInSummer(parts) }
}
/** What the zone has in `numbersInSummer`. `before`: as there. */
export function dhPartsOfOffices({ studies, air }, timetables, before) {
  const prepared = studies.map(study => preparedDh(study))
  return { rules: rulesOfAll(prepared, one => [...rulesOfDh(one), ...rulesOfDhBuilding(one)]), parts: officesInSummer(prepared, timetables, { air, before }) }
}
/** The same for the Cep. `wood`: whether wood burns somewhere. `needsDh`: a group without cooling gets a lump sum by its DH. `withDhs` puts in the DH of each group. `prepare`: see `besideUses`. */
export function cepOfOffices(zone, timetables, climate, prepare) {
  const { rules, parts, needsDh, wood } = cepPartsOfOffices(zone, timetables, climate, prepare), numbers = numbersOfBuilding(parts)
  return { rules, needsDh, wood, withDhs: dhs => withDh(numbers, ...dhs) }
}
/** What the zone has in `numbersOfBuilding`, without the DH. `before`: as in `partsOfOffices`. */
export function cepPartsOfOffices({ studies, air }, timetables, climate, prepare = preparedCep, before = undefined) {
  const prepared = studies.map(study => prepare(study)), rules = rulesOfAll(prepared, one => [...rulesOfCep(one), ...rulesOfCepBuilding(one)])
  return { rules, parts: partsOfOffices(prepared, climate, timetables, { air, before }), needsDh: prepared.some(({ building }) => building.zones[0].isCooled !== true), wood: prepared.some(hasWoodBoiler) }
}
