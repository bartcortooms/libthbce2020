// Homes with a school on one heat pump (AMB-677), for the tests. All values are invented.
import { compile, compileBioclimatic, compileDeclaration, declaration, exampleFloorCet, exampleHouse, siteOf, teachingClimate } from '../dist/index.js'
import { flatsOf, heatingPumpIn, pumpIn } from './flats-fixture.js'
import { part } from './part-of-offices.js'
import { tank, use } from './uses-on-plant-fixture.js'

export const climate = teachingClimate(siteOf(exampleHouse('air-water')))
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
export const machineIn = study => pumpIn(study)?.system ?? heatingPumpIn(study).installation
const connect = (study, { connection = 'ISOLATABLE', profile }) => {
  study.installation.house.thc.seasonalNetworkConnections.connection = connection
  if (profile) Object.entries({ dh: 'comfortProfile', thc: 'comparisonProfile' }).forEach(([key, name]) => { study.installation.house[key][name] = profile })
  return study
}
/** So many homes on a machine that also warms a tank: one house, or flats with two tanks. */
export function homesWithTank({ count = 1, edit = () => {}, ...how } = {}) {
  const house = declaration(compile(exampleHouse('air-water'), climate)), study = count === 1 ? house : flatsOf(house, count), pump = pumpIn(study), { system } = pump, { storage } = system
  Object.assign(system, { homes: count, tanks: count === 1 ? 1 : 2, servesOtherUses: true })
  Object.assign(storage, without(tank, 'count', 'tankId'))
  Object.assign(system.heatPump.heating, { identicalMachines: 2 })
  system.secondary.distributionTemperature = 53
  delete pump.start.thc.connected.storage
  edit(study)
  return connect(study, how)
}
/** Flats with water heaters of their own, and heated floors on a machine for the rooms. */
export function homesWithFloors({ count = 3, edit = () => {}, ...how } = {}) {
  const study = flatsOf(declaration(compile(exampleFloorCet(), climate)), count), { installation } = heatingPumpIn(study)
  Object.assign(installation, { homes: count, servesOtherUses: true })
  installation.generator.identicalMachines = 3
  edit(study)
  return connect(study, how)
}

export const circuit = { flowControl: 'VARIABLE', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 45 }, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', designDropK: 5, nominalFlowM3PerHour: 2, residualFlowM3PerHour: 0, pumpPowerW: 40 }
export const radiators = { kind: 'RADIATORS', servedAreaRatio: 1, convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.4 }, circuit }
/** A school with radiators on the machine of these homes, and its taps on their tank if they have one. */
export function rooms(of, { edit = () => {}, sharedAs = true, hotWater = true } = {}) {
  const declared = part(5, { id: 'group-school' }), { officeEquipment: own } = declared, { heatPump, generator, tanks = 1, unheatedBufferFactor } = machineIn(of), heating = heatPump?.heating ?? generator, { ecs, generationId } = heatPump ?? generator
  const { pipes, taps } = own.hotWater, hasTank = hotWater && ecs !== undefined, { limits, performance } = ecs ?? {}
  delete own.heatingEmitter
  own.heating = { kind: 'AIR_TO_WATER_CIRCUITS', ...(sharedAs && { sharedAs: generationId, connection: of.installation.house.thc.seasonalNetworkConnections.connection }), restart: 'OPTIMIZER',
    machine: { identicalMachines: heating.identicalMachines, idleRatio: heating.idleRatio, compressor: heating.compressor, limits: heating.limits, performance: heating.performance, ...(hasTank && { hotWater: { limits, performance } }) },
    location: hasTank ? 'HEATED_VOLUME' : 'UNHEATED', bufferFactor: unheatedBufferFactor ?? 1, emitters: [radiators] }
  if (hasTank) own.hotWater = { kind: 'TANK_OF_THE_MACHINE', ...(tanks > 1 && { count: tanks }), volumeL: 500, maximumTemperatureC: 90, exchangerHeight: 0, loss: { status: 'CERTIFIED', wattsPerKelvin: 2.4 }, controller: { sensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } },
    pipes: { ...pipes, temperatureC: 53 }, taps }
  const profile = of.installation.house.dh.comfortProfile
  if (profile && profile !== 'published') Object.assign(own, { comfortProfile: profile, energyProfile: profile })
  delete own.start
  const [zone] = declared.building.zones
  zone.id = zone.groups[0].zoneId = 'zone-school'
  Object.assign(declared.building, { location: of.building.location })
  edit(declared)
  return declared
}
export const together = (of, ...others) => [use('homes', compileDeclaration(of, climate)), ...others.map((own, i) => use('rooms-' + i, compileBioclimatic(own, climate)))]
