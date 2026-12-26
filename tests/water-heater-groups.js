// Heat pump water heaters for the homes of one group, made from the heater of a study file.
import { importRseeEnergy, siteOf, teachingClimate } from 'libthbce2020'
import { prepareWaterHeatersHour } from '../dist/method/simulation/water-heaters-hour.js'
import { component, study } from './rsee-homes.js'

export const { declaration } = importRseeEnergy(study()), climate = teachingClimate(siteOf(declaration))
export const usual = component(declaration, 'hot-water').system
export const { mixingShares, applianceClass, ...tapOwner } = usual.emitter
export const outletsOf = (homes, areaShare, changes = {}) => ({ homes, areaShare, mixingShares, applianceClass, ...changes })
export const tapsOf = (...outlets) => ({ ...tapOwner, kind: 'MEAN_HOME_ECS_EMITTER', outlets })
export const clone = value => JSON.parse(JSON.stringify(value))

/** The equipment of the study under other names, with a tank and pipes of this size. */
export function heater(name, { litres = usual.tank.volume, pipes = usual.secondary.heatedPipeLength, element = true, ...fields } = {}) {
  const own = clone(usual), owner = { assemblyId: name, generationId: name + '-generation', generatorId: name + '-machine' }
  const backup = element ? { ...own.backup, generatorId: name + '-element' } : 'NONE'
  delete own.kind
  delete own.emitter
  return { ...own, assemblyId: name, backup, generator: { ...own.generator, generationId: owner.generationId, generatorId: owner.generatorId },
    secondary: { ...own.secondary, storageAssemblyId: name, networkId: name + '-pipes', heatedPipeLength: pipes },
    tank: { ...own.tank, ...owner, tankId: name + '-tank', volume: litres, backup, ...(element ? {} : { kind: 'BASE_ONLY_THERMODYNAMIC_WATER_HEATER_TANK', productionType: 0 }) }, ...fields }
}
/** The first heater keeps the taps of the whole group. */
export function group(emitter, first, ...others) {
  return { kind: usual.kind, emitter: { ...emitter, generationId: first.generator.generationId, secondaryNetworkId: first.secondary.networkId }, ...first, ...(others.length ? { others } : {}) }
}
export const context = { group: { id: usual.tank.groupId, area: usual.emitter.groupArea }, usage: usual.emitter.usage }
export const prepare = system => prepareWaterHeatersHour(system, 'TH_C', context)

/** The hours of a tank with rooms at 20 °C, cold water at 10 °C and air that swings between −3 and 17 °C. */
export function hoursOf(system, count = 1500) {
  const prepared = prepare(system), hours = []
  let previous = prepared.initialCheckpoint()
  for (let endHour = 1; endHour <= count; endHour++) {
    const hour = prepared.evaluate({ endHour, previous, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour, temperature: 10 }, meanAirTemperature: 293.15, outdoorAirC: 7 + 10 * Math.sin(endHour / 24 * 2 * Math.PI) })
    hours.push(hour)
    previous = hour.checkpoint
  }
  return hours
}
export const total = (hours, pick) => hours.reduce((sum, hour) => sum + pick(hour), 0)
export const energies = {
  demand: hour => hour.demand.energyDemand, pipes: hour => hour.secondary.pipeLoss, delivered: hour => hour.service.drawDelivered, heat: hour => hour.machine.suppliedEnergy,
  machine: hour => hour.machine.consumedEnergy, atRest: hour => hour.machine.auxiliaryEnergy, element: hour => hour.tank.integratedBackup?.consumedEnergy ?? 0, loss: hour => hour.tank.standingLossEnergy,
  stored: hour => hour.tank.storedEnergyChange, recovered: hour => hour.recoveredForNextHour.convective
}

/** A whole study with this water heater, its tank at the start and the heat that it gives to the rooms then. */
export function studyWith(system) {
  const own = clone(declaration), water = component(own, 'hot-water'), prepared = prepare(system), checkpoint = prepared.initialCheckpoint()
  water.system = system
  water.start.thc = { carry: { generatorId: system.generator.generatorId, generationId: system.generator.generationId, remainingEnergy: 0 }, undersizedHours: 0, thermodynamicWaterHeater: checkpoint }
  own.installation.house.thc.initialCheckpoint.state.recoveredWaterHeat = prepared.startRecovery()
  return own
}
