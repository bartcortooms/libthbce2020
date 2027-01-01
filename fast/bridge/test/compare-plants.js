// The fast DH and Cep of homes that share a boiler, a heat pump or a substation, beside the library. All values are invented.
//
//   node fast/bridge/test/compare-plants.js [word] [closest]     `word` takes only the plants with it in their name, such as `inside`, `network` or `tank`. `closest`: with the rules closest to official results
import { pathToFileURL } from 'node:url'
import { boilerIn, flatsOf, onHeatNetwork, pumpIn } from '../../../tests/flats-fixture.js'
import { T, fast } from './compare.js'

const HOMES = 5, COUNTS = [2, 3]
const PIPES = { kind: 'SHARED_PIPES', homes: HOMES, heatedLengthM: 40, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 10, unheatedLinearUWattsPerMK: 0.25, bufferThermalCoefficient: 0.8, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 40 }
const LOOP = { kind: 'LOOP', homes: HOMES, heatedLength: 30, outsideLength: 5, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 20 }
const TANK = { tankId: 'tank', count: 1, volume: 500, maximumTemperature: 363.15, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4, chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 },
  controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }

/** `count` flats on the plant: `kind` boiler, network or pump, `inside` the heated volume or not, with a tank or not. */
export function homesOnPlant(climate, { kind, inside, tank, equal = 1, apart, bare }, count, id) {
  const house = kind === 'pump' ? T.exampleHouse('air-water') : T.exampleCombi()
  if (id === 'group-0') Object.assign(house.ventilation.extract, { baseFlowM3PerHour: 180, peakFlowM3PerHour: 180 })
  const flats = flatsOf(T.declaration(T.compile(house, climate)), count), study = JSON.parse(JSON.stringify(flats).replaceAll(`"${flats.building.zones[0].groups[0].id}"`, `"${id}"`))
  if (kind === 'pump') {
    const { system, hydraulic, start } = pumpIn(study)
    system.homes = HOMES
    if (equal > 1) system.tanks = equal
    if (!bare) hydraulic.intergroup = PIPES
    system.storage.position = inside ? { kind: 'HEATED_VOLUME' } : { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.6 }
    delete start.thc.connected.storage
    return T.compileDeclaration(study, climate)
  }
  const { installation, hotWater } = boilerIn(study), { generator } = installation
  Object.assign(installation, { homes: HOMES, unheatedBufferFactor: 0.6 })
  if (!bare) {
    installation.hydraulic.intergroup = PIPES
    hotWater.declaration.primaryNetwork = LOOP
  }
  Object.assign(generator, { location: inside ? 'HEATED_VOLUME' : 'UNHEATED', count: equal, lowestWaterC: 24 })
  if (tank) {
    delete installation.ecsOperatingWaterC
    delete installation.ecsOperatingWaterSource
    installation.tank = { ...TANK, count: equal }
    for (const equipment of [study.scenario.equipment, study.actualEquipment]) equipment.domesticHotWater = 'GAS_BOILER_STORAGE'
  }
  return T.compileDeclaration(kind === 'network' ? onHeatNetwork(study, ({ installation: { generator: substation } }) => {
    substation.count = equal
    if (apart) substation.hotWaterSubstation = { network: 'HIGH_TEMPERATURE_WATER', insulationClass: 2, count: 2, nominalPower: 20000 }
  }) : study, climate)
}
export const PLANTS = [false, true].flatMap(inside => [{ kind: 'pump' }, { kind: 'pump', equal: 2 }, { kind: 'pump', bare: true }, { kind: 'boiler' }, { kind: 'boiler', equal: 2 }, { kind: 'boiler', bare: true }, { kind: 'boiler', tank: true }, { kind: 'boiler', tank: true, equal: 3 }, { kind: 'network' }, { kind: 'network', equal: 2 }, { kind: 'network', tank: true }, { kind: 'network', apart: true }, { kind: 'network', tank: true, apart: true }].map(plant => ({ ...plant, inside })))
export const nameOf = ({ kind, inside, tank, equal = 1, apart, bare }) => [equal > 1 ? equal + ' × ' + kind : kind, tank && 'tank', apart && 'apart', bare && 'without common pipes', inside ? 'inside' : 'outside'].filter(Boolean).join(' ')

/** The largest difference in the DH of a group, in degree hours, and that in the Cep. */
export async function comparePlant(plant, { closest = false, climate = T.teachingClimate(T.siteOf(T.exampleCombi())) } = {}) {
  const studies = COUNTS.map((count, i) => homesOnPlant(climate, plant, count, 'group-' + i)).map(study => closest ? T.closestToOfficialResults(study) : study)
  let dh, cep
  try { [dh, cep] = [fast.dhGroups(studies), fast.cepGroups(studies)] } catch (error) { return { refused: error.code ?? 'ERROR', reason: error.message } }
  const report = await T.simulateGroups(studies, { indicators: ['dh', 'finalEnergy', 'cep'] })
  return { dh: Math.max(...dh.groups.map((group, i) => Math.abs(group.dh - report.groups[i].dh.value))), cep: Math.abs(cep.cep - report.cep.value), values: [report.groups.map(group => group.dh.value), report.cep.value] }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  for (const plant of PLANTS.filter(plant => nameOf(plant).includes(process.argv[2] ?? ''))) console.log(nameOf(plant), JSON.stringify(await comparePlant(plant, { closest: process.argv[3] === 'closest' })))
}
