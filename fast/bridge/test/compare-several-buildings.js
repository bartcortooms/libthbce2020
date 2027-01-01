// The fast DH and Cep of several buildings that share a heat pump or a boiler, beside the library. All values are invented.
//
//   node fast/bridge/test/compare-several-buildings.js [word] [closest]     `word` takes only those with it in their name
import { blockOf, boilerIn, equip, flatsOf, loopFor, named, onHeatNetwork, onWood, pipesFor, zonesOnOneHeatPump } from '../../../tests/flats-fixture.js'
import { T, fast } from './compare.js'

const climate = T.teachingClimate(T.siteOf(T.exampleHouse('air-water'))), declared = house => T.declaration(T.compile(house, climate))
const house = declared(T.exampleHouse('air-water')), combi = declared(T.exampleCombi())
const pumps = (change = () => {}, sizes = [1, 1.5]) => [2, 3].map((count, b) => [blockOf(house, count, sizes[b], 5, b, (pump, study) => { equip(pump, { count: 2, behind: 5 }); change(pump, study, b) })])
const park = { projectReferenceAreaM2: 2000, parks: [{ id: 'park', position: 'INTERIOR', use: 'DWELLINGS', places: 20, levels: 1, ventilation: 'NONE', lighting: { installedPowerW: 'DEFAULT', presenceDetection: 'NONE', whenClosed: 'OFF' } }] }
/** Two zones of 2 and 3 flats in a building, whose plant serves `homes`. */
const zonesFor = (name, homes, behind) => zonesOnOneHeatPump(house, { sizes: [1, 2], change: pump => { equip(pump, { count: 2, behind }); pump.system.homes = homes } })
  .map((study, z) => JSON.parse(JSON.stringify(study).replaceAll(`"${study.building.id}"`, `"building-${name}"`).replaceAll(`"zone-${z}"`, `"zone-${z}${name}"`)))
const boilers = turn => [2, 3].map((count, b) => {
  const study = flatsOf(combi, count), { installation } = boilerIn(study)
  Object.assign(installation, { homes: 5, unheatedBufferFactor: 0.7 })
  installation.generator.location = 'UNHEATED'
  installation.hydraulic.intergroup = pipesFor(5)
  boilerIn(study).hotWater.declaration.primaryNetwork = loopFor(5)
  return [named(turn(study), b)]
})
const permanent = study => { study.installation.house.thc.seasonalNetworkConnections.connection = 'PERMANENT' }
const CASES = {
  'alike': () => pumps(undefined, [1, 1]),
  'of two sizes': () => pumps(),
  'always connected': () => pumps((_, study) => permanent(study)),
  'a plant that is too small': () => pumps(pump => { Object.assign(pump.system.heatPump.heating.performance, { absorbedPowerPivotW: 600, nominalHeatingPowerAt7W: 2000 }) }),
  'car park of one': () => pumps((_, study, b) => { if (b === 0) Object.assign(study.installation.house.thc.installedUses, { parkingLighting: 'CAR_PARK', carParks: park }) }),
  'two zones each': () => [zonesFor('a', 10, 10), zonesFor('b', 10, 10)],
  'pipes of their own': () => [zonesFor('a', 10, 5), zonesFor('b', 10, 5)],
  'on gas': () => boilers(study => study),
  'on wood': () => boilers(study => onWood(study)),
  'on a network': () => boilers(study => onHeatNetwork(study))
}

/** The rules of `closest`, but for the one on tanks behind a loop, which the engine has not. */
const CLOSEST = 'hypotheses:' + [...new Set(Object.entries(T.officialDifferences).filter(([id, { closest }]) => closest.includes('cep') && id !== 'TANK_REFILLED_COLD').map(([, { words }]) => words.cep))].join('+')
const [, , word = '', profile] = process.argv
for (const [name, make] of Object.entries(CASES)) {
  if (!name.includes(word)) continue
  const buildings = make().map(zones => zones.map(study => {
    const compiled = T.compileDeclaration(study, climate)
    return profile === 'closest' ? T.withEnergyProfile(compiled, process.env.P ?? CLOSEST) : compiled
  }))
  let dh, cep
  try { [dh, cep] = [fast.dhBuildings(buildings), fast.cepBuildings(buildings)] } catch (error) {
    console.log(name, error.code ?? 'ERROR', error.message)
    continue
  }
  const report = await T.simulateBuildings(buildings)
  const largest = of => Math.max(...report.buildings.flatMap(of).map(Math.abs)).toExponential(1)
  console.log(name, 'DH', largest((own, b) => own.zones.map((zone, z) => zone.dh.value - dh.buildings[b].zones[z].groups[0].dh)),
    'Cep', largest((own, b) => own.cep.value - cep.buildings[b].cep), 'Cep,nr', largest((own, b) => own.cepNr.value - cep.buildings[b].cepNr), JSON.stringify(report.buildings.map(own => own.cep.value)))
}
