// Flats with a school, or another use without homes, on one boiler or heat network (AMB-462), for the tests. All values are invented.
import { compile, compileBioclimatic, compileDeclaration, declaration, exampleCombi, exampleFloorPv, siteOf, teachingClimate } from '../dist/index.js'
import { flatsOf } from './flats-fixture.js'
import { part } from './part-of-offices.js'

/** The climate of the building, and the number of its flats. */
export const climate = teachingClimate(siteOf(exampleCombi())), flats = 3
export const tank = { tankId: 'tank', count: 1, volume: 500, maximumTemperature: 363.15, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4,
  chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 }, controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }
export const plantIn = study => study.installation.components.find(({ kind }) => /COMBI_BOILER|WOOD_BOILER|SUBSTATION/.test(kind))
export const { installation: photovoltaic } = declaration(compile(exampleFloorPv(), teachingClimate(siteOf(exampleFloorPv())))).installation.components.find(({ kind }) => kind === 'BUILDING_PHOTOVOLTAIC')
const PROFILES = { dh: 'comfortProfile', thc: 'comparisonProfile' }

const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
/** Flats on a boiler, or on what `edit` makes of it. */
export function homes({ edit = () => {}, profile, connection = 'ISOLATABLE', withTank = false } = {}) {
  const study = flatsOf(declaration(compile(exampleCombi(), climate)), flats), boiler = plantIn(study), { installation } = boiler
  Object.assign(installation, { homes: flats, servesOtherUses: true })
  Object.assign(installation.generator, { location: 'HEATED_VOLUME' })
  const control = without(installation.generationControl, 'constantWaterC')
  installation.generationControl = { ...control, kind: 'NETWORK_FOLLOWING' }
  installation.hydraulic.intergroup = { kind: 'SHARED_PIPES', homes: flats, heatedLengthM: 40, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0, bufferThermalCoefficient: 1, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 30 }
  if (withTank) {
    delete installation.ecsOperatingWaterC
    delete installation.ecsOperatingWaterSource
    installation.tank = tank
    for (const equipment of [study.scenario.equipment, study.actualEquipment]) equipment.domesticHotWater = 'GAS_BOILER_STORAGE'
    boiler.hotWater.declaration.primaryNetwork = { kind: 'LOOP', homes: flats, heatedLength: 30, outsideLength: 0, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 }
  }
  study.installation.house.thc.seasonalNetworkConnections.connection = connection
  if (profile) for (const [key, name] of Object.entries(PROFILES)) study.installation.house[key][name] = profile
  edit(study)
  return study
}

const radiators = { flowControl: 'VARIABLE', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 60 }, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', designDropK: 10, nominalFlowM3PerHour: 2, residualFlowM3PerHour: 0, pumpPowerW: 40 }
const heatingEmitter = { convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.4 } }
/** A school, or `usage`, that has its heat and its hot water from the plant of these flats. */
export function school(of, { usage = 5, id = 'school', factor = 1, edit = () => {}, sharedAs = true, hotWater = true } = {}) {
  const { installation, hotWater: water } = plantIn(of), { generator, tank: behind, ecsOperatingWaterC } = installation, declared = part(usage, { id: 'group-' + id, factor }), { officeEquipment: own } = declared
  const { generationId, kind, nominalPower } = generator, machine = without(generator, 'service', 'generatorId', 'generationId', 'groupId', 'productId', 'source', 'basis', 'kind', 'nominalPower'), { pipes, taps } = own.hotWater, others = without(pipes, 'temperature')
  const name = sharedAs ? { sharedAs: generationId, connection: of.installation.house.thc.seasonalNetworkConnections.connection } : {}, warm = { ...others, temperatureC: water.declaration.distributionTemperature }
  own.heatingEmitter = heatingEmitter
  own.heating = kind === 'HEAT_NETWORK_SUBSTATION' ? { kind: 'HEAT_NETWORK', ...name, restart: 'OPTIMIZER', substation: { ...machine, nominalPowerW: nominalPower }, radiators } : { kind: 'BOILER', ...name, restart: 'OPTIMIZER', boiler: { kind, nominalPower, ...machine }, radiators }
  if (hotWater) own.hotWater = behind ? { kind: 'TANK_OF_THE_BOILER', count: 1, volumeL: 500, maximumTemperatureC: 90, exchangerHeight: 0, loss: { status: 'CERTIFIED', wattsPerKelvin: 2.4 }, controller: { sensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } }, pipes: warm, taps }
    : { kind: 'FROM_THE_BOILER', boilerWaterC: ecsOperatingWaterC, pipes: warm, taps }
  const profile = of.installation.house.dh.comfortProfile
  if (profile && profile !== 'published') Object.assign(own, { comfortProfile: profile, energyProfile: profile })
  delete own.start
  const [zone] = declared.building.zones
  zone.id = zone.groups[0].zoneId = 'zone-' + id
  Object.assign(declared.building, { location: of.building.location })
  edit(declared)
  return declared
}
export const use = (id, study) => ({ id, zones: [{ groups: [study] }] })
export const pair = (options, ofSchool) => { const of = homes(options); return [use('homes', compileDeclaration(of, climate)), use('school', compileBioclimatic(school(of, ofSchool), climate))] }
