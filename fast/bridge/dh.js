// The DH, the degree hours of discomfort in summer: from a prepared study to the list of numbers that `engine/src/flat_dh.rs` reads, in the same order.
import * as lib from './library.js'
import { complete, raw, roomsOf, rulesOfProfile } from './layout.js'
import { emitterOf, equipmentOf } from './plant.js'
import { refuse } from './refusal.js'
import { supportedDh } from './rules.js'

/** What `hours` holds for each hour, in this order. */
export const hourColumnsDh = ['heatingAuthorized', 'correctedComfortC', 'shutters', 'openAreaM2', 'airOutsideWK', 'windowsWK', 'sunToRoomsW', 'sunInGlassAndSkyW',
  'sunToAirW', 'wallsAndBridgesW', 'heatToAirW', 'heatToSurfacesW', 'heatingW', 'slowMassesW', 'airC', 'surfaceC', 'massC', 'operativeC', 'openingFlowKgS',
  'humidityKgPerKg', 'tankBottomC', 'tankTopC', 'pressurePa', 'season']

/** The prepared building and declarations for the DH of a full study. */
export function preparedDh(study) {
  const plan = lib.planOf(study)
  const prepared = plan.kind === 'house' ? plan.plan.dh?.value : undefined
  refuse(!prepared?.declarations || !prepared.building, 'NOT_PREPARED')
  refuse(!study.climate.available.dh, 'NO_WEATHER')
  return prepared
}

/** The ids of the rules that a study asks for in place of the published ones. */
export const rulesOfDh = ({ declarations }) => rulesOfProfile('dh', declarations.comfortProfile, supportedDh)

const fields = new Set(`inertia siteAltitude floorAboveGround windExposure bayOpenings numericalStartupSeeds comfortEnhancement emitter directJouleHeatingInstallation
  directJouleTank thermodynamicWaterHeater airToAirHeatPump installedCooling ecsEmitter system airInlets sharedHp hydraulic generationControl unheatedBufferFactor initialHeatingCheckpoint gasHeatingInstallation initialGasHeatingCheckpoint comfortProfile weather building`.split(/\s+/))

function inletsOf(inlets, groupId) {
  if (inlets === 'NONE') return [0, 0, 0, 0, 0, 1]
  refuse(inlets.groupId !== groupId, 'VENTILATION', 'air inlets')
  const { module, reverseFlowFactor } = inlets
  if (inlets.kind === 'fixed-exterior') return [0, module, 0, 0, 0, reverseFlowFactor]
  refuse(inlets.kind !== 'pressure-regulating-exterior', 'VENTILATION', inlets.kind)
  return [1, module, inlets.highPressureModule, inlets.lowerThresholdPa, inlets.upperThresholdPa, reverseFlowFactor]
}

/** Every number of a house for the DH, or a refusal. */
export function numbersOfDh({ building, declarations }) {
  for (const [name, value] of Object.entries(declarations)) refuse(value !== undefined && !fields.has(name), 'UNKNOWN_FIELD', 'dh ' + name)
  const { bayOpenings, comfortEnhancement, inertia } = declarations
  refuse(comfortEnhancement !== 'NONE', 'FANS')
  refuse(declarations.windExposure !== 'average', 'SITE_WIND')
  if (bayOpenings !== 'NONE') {
    refuse(bayOpenings.kind !== 'MANUAL_UNPROTECTED' && bayOpenings.kind !== 'MANUAL_WITH_PM1', 'OPENING', bayOpenings.kind)
    refuse(bayOpenings.hygienicWindowAeration !== 'NONE' || bayOpenings.initialTemperatureOnlyRatios?.some(start => start.ratio !== 0), 'OPENING')
  }
  const { zone, group, numbers, summer } = roomsOf(building, bayOpenings === 'NONE' ? [] : bayOpenings.bayIds)
  const { sequential, annual } = lib.resolveDhGroupInertia(inertia)
  const slow = [sequential.conductanceDifference, annual.conductanceDifference, sequential.capacityDifference, annual.capacityDifference].map(raw)
  return complete([...numbers([0, 0], [19, 18, 0.006]), ...summer(), ...inletsOf(declarations.airInlets, group.id), ...slow, ...emitterOf(declarations),
    ...equipmentOf(declarations, { group, usage: zone.usage, location: building.location, siteAltitude: declarations.siteAltitude })])
}
