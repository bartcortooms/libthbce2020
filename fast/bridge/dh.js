// The DH, the degree hours of discomfort in summer: from a prepared study to the list of numbers that `engine/src/flat_dh.rs` reads, in the same order.
import * as lib from './library.js'
import { fansOf } from './fans.js'
import { complete, hasNormalWind, inletsOf, openedBays, raw, roomsOf, rulesOfProfile } from './layout.js'
import { emitterOf, equipmentOf } from './plant.js'
import { refuse, refuseField } from './refusal.js'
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
  directJouleTank thermodynamicWaterHeater airToAirHeatPump installedCooling ecsEmitter system airInlets sharedHp hydraulic generationControl unheatedBufferFactor initialHeatingCheckpoint heatingInstallation heatingBackup pelletHeatingInstallation initialPelletHeatingCheckpoint manualLogHeatingInstallation initialManualLogHeatingCheckpoint standaloneGasHotWaterInstallation initialStandaloneGasHotWaterCheckpoint gasHeatingInstallation initialGasHeatingCheckpoint sharedGasHeatingInstallation initialSharedGasHeatingCheckpoint domesticHotWater comfortProfile weather building assessedVentilationYear`.split(/\s+/))

/** Whether heat waits, a heater worked or losses still come before the first hour. The engine starts without any. */
const somethingWaits = start => start !== null && typeof start === 'object' && Object.entries(start).some(([name, value]) =>
  /^(ecsR|r)emainingEnergy$|^suppliedEnergy$|^convective$|^radiative$/.test(name) ? value !== 0 : somethingWaits(value))

/** Every number of a house for the DH, or a refusal. */
export function numbersOfDh({ building, declarations }) {
  for (const [name, value] of Object.entries(declarations)) refuseField(value !== undefined && !fields.has(name), name)
  const { bayOpenings, comfortEnhancement, inertia } = declarations
  refuse(!hasNormalWind(declarations), 'SITE_WIND')
  for (const [name, value] of Object.entries(declarations)) refuse(/^initial.*Checkpoint$/.test(name) && somethingWaits(value), 'START', name)
  const { zone, group, numbers, summer } = roomsOf(building, openedBays(bayOpenings))
  const { sequential, annual } = lib.resolveDhGroupInertia(inertia)
  const slow = [sequential.conductanceDifference, annual.conductanceDifference, sequential.capacityDifference, annual.capacityDifference].map(raw)
  return complete([...numbers([0, 0], [19, 18, 0.006]), ...summer(), ...inletsOf(declarations.airInlets, group.id), ...slow, ...emitterOf(declarations),
    ...equipmentOf(declarations, { group, usage: zone.usage, location: building.location, siteAltitude: declarations.siteAltitude }), ...fansOf(comfortEnhancement)])
}
