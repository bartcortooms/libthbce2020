// The DH and the Cep of offices or teaching in several thermal groups of one zone, from one study for each group, as `simulateGroups` takes them. The air
// passes between the groups. Each has equipment of its own or shares it with others by name (`sharedAs`), and they name the same lifts, car parks and solar panels.
// Groups stay as they are here: there is no mean home.
import * as lib from './library.js'
import { preparedCep, rulesOfCep } from './cep.js'
import { numbersOfOffices, rulesOfCepBuilding, withDh } from './cep-building.js'
import { officesInSummer, preparedDh, rulesOfDh, rulesOfDhBuilding } from './dh.js'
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
  const prepared = studies.map(study => preparedDh(study))
  return { rules: rulesOfAll(prepared, one => [...rulesOfDh(one), ...rulesOfDhBuilding(one)]), numbers: officesInSummer(prepared, timetables, { air }) }
}
/** The same for the Cep. `needsDh`: a group without cooling gets a lump sum by its DH. `withDhs` puts in the DH of each group. */
export function cepOfOffices({ studies, air }, timetables, climate) {
  const prepared = studies.map(study => preparedCep(study)), rules = rulesOfAll(prepared, one => [...rulesOfCep(one), ...rulesOfCepBuilding(one)]), numbers = numbersOfOffices(prepared, climate, timetables, { air })
  const uncooled = prepared.map(({ building }) => building.zones[0].isCooled !== true), { altitude } = prepared[0].building.location
  return { rules, needsDh: uncooled.some(Boolean), withDhs(dhs) {
    refuse((altitude === 400 || altitude === 800) && dhs.some((dh, i) => uncooled[i] && dh > 350), 'ALTITUDE')
    return withDh(numbers, ...dhs)
  } }
}
