// Thermal groups of one zone of flats, for the tests. Each is made from a declared house. All values are invented.
import { compile, compileDeclaration, declaration, exampleHouse, siteOf, teachingClimate } from '../dist/index.js'
import { flatsOf } from './flats-fixture.js'

export const climateOfGroups = teachingClimate(siteOf(exampleHouse('electric')))

/** The declaration of `count` equal flats as the group `id`. `edit` changes the house first. */
export function groupDeclaration (id, count = 1, edit = () => {}, system = 'electric') {
  const house = exampleHouse(system)
  edit(house)
  const study = flatsOf(declaration(compile(house, climateOfGroups)), count), own = study.building.zones[0].groups[0].id
  return JSON.parse(JSON.stringify(study).replaceAll(`"${own}"`, `"${id}"`))
}
export const groupStudy = (...given) => compileDeclaration(groupDeclaration(...given), climateOfGroups)

/** Rooms with more sun and light walls, which grow warmer in summer. */
export const sunny = house => {
  house.inertia.daily.inertiaClass = 1
  house.envelope.windowTypes.clear.assembledSolarFactors.e.sw1 *= 1.5
}
