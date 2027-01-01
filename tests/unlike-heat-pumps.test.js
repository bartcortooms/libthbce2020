// AMB-431: homes of one group with heat pumps of different sorts, each with its tank, radiators and taps. All values are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, siteOf, teachingClimate } from 'libthbce2020'
import { expectSameInFast } from './fast-beside-library.js'
import { component, extractPumps, onExtract, run } from './rsee-homes.js'
import { clone } from './water-heater-groups.js'

const homes = 3
const onExtractedAir = importRseeEnergy(onExtract(extractPumps(homes))).declaration
const pumpIn = declaration => component(declaration, 'heat-pump')

/** The same flats with the taps of the first apart from those of the two others. Nothing else changes. */
function apart(declaration, change = () => {}) {
  const own = clone(declaration), pump = pumpIn(own), { mixingShares, applianceClass, ...emitter } = pump.system.emitter
  const taps = (count) => ({ homes: count, areaShare: count / homes, mixingShares, applianceClass })
  pump.system.emitter = { ...emitter, kind: 'MEAN_HOME_ECS_EMITTER', outlets: [taps(1), taps(2)] }
  delete pump.start.thc.connected.storage
  change(pump)
  return own
}
/** What `count` of the homes have, for the mean home: their part of the pipes, the flow and the pump. */
function sortOf({ system, emitter, hydraulic, generationControl, unheatedBufferFactor }, count, name = '') {
  const part = count / homes, { network } = hydraulic, id = (own, what) => name ? name + '-' + what : own
  const { heatPump, storage, secondary, heatingBackup } = clone(system), generationId = id(heatPump.generationId, 'generation'), generatorId = id(heatPump.generatorId, 'machine')
  const owner = { generationId, generatorId }, assemblyId = id(storage.assemblyId, 'assembly'), networkId = id(secondary.networkId, 'network')
  return clone({ emitter, generationControl, unheatedBufferFactor, servedAreaRatio: part, servesOutlets: [count - 1],
    hydraulic: { ...hydraulic, generationId, groupCircuitId: id(hydraulic.groupCircuitId, 'circuit'), intergroupId: id(hydraulic.intergroupId, 'branch'),
      nominalFlowM3PerHour: part * hydraulic.nominalFlowM3PerHour, groupPumpPowerW: part * hydraulic.groupPumpPowerW,
      network: { ...network, heatedLengthM: part * network.heatedLengthM, unheatedLengthM: part * network.unheatedLengthM } },
    system: { ...system, homes, tanks: count, emitter: { ...system.emitter, generationId, secondaryNetworkId: networkId },
      secondary: { ...secondary, networkId, storageAssemblyId: assemblyId, heatedPipeLength: part * secondary.heatedPipeLength },
      storage: { ...storage, ...owner, assemblyId, tankId: id(storage.tankId, 'tank'), ...(storage.backup === 'NONE' ? {} : { backup: { ...storage.backup, generatorId: id(storage.backup.generatorId, 'element') } }) },
      heatPump: { ...heatPump, ...owner, heating: { ...heatPump.heating, ...owner, identicalMachines: count } },
      ...(heatingBackup ? { heatingBackup: { ...heatingBackup, generationId, generatorId: id(heatingBackup.generatorId, 'backup'), nominalPowerW: count * heatingBackup.nominalPowerW } } : {}) } })
}
/** One home on the heat pump of the installation and two on another. */
const divided = (change = () => {}) => pump => {
  const { servedAreaRatio, servesOutlets, ...first } = sortOf(pump, 1), other = sortOf(pump, 2, 'other')
  Object.assign(pump, first)
  pump.system.unlikeHomes = { servedAreaRatio, servesOutlets, heatPumps: [other] }
  change(pump.system.unlikeHomes, pump)
}

/** Two sorts that are equal use what one uses, in every total of the year. */
async function sameAsOne(declaration) {
  const one = await run(apart(declaration)), two = await run(apart(declaration, divided()))
  for (const figure of ['dh', 'cep', 'cepNr']) {
    expect(one[figure].status, JSON.stringify(one[figure])).toBe('computed')
    expect(two[figure].status, JSON.stringify(two[figure])).toBe('computed')
    expect(two[figure].value / one[figure].value, figure).toBeCloseTo(1, 7)
  }
  const [single, parts] = [one, two].map(report => report.finalEnergy.detail.annual)
  for (const use of ['heating', 'ecs', 'distributionAuxiliary']) expect(parts.electricity.consumed[use] / single.electricity.consumed[use], use).toBeCloseTo(1, 7)
  for (const pick of [row => row.tankCharge.storedEnergyChange, row => row.tankCharge.signedStandingLoss, row => row.ecsPipeLoss, row => row.services.ecs.suppliedEnergy, row => row.services.heating.suppliedEnergy])
    expect(pick(parts)).toBeCloseTo(pick(single), 1)
  expect(single.sortsOfHomes).toBeUndefined()
  const [first, second] = parts.sortsOfHomes
  for (const what of ['heating', 'ecs', 'electricity']) expect(second[what] / first[what], what).toBeCloseTo(2, 7)
  return two
}

describe('heat pumps of two sorts in one group', () => {
  it('are one heat pump for each home when both sorts are equal, on extracted air', async () => {
    const report = await sameAsOne(onExtractedAir)
    expect(report.hours.energy.every(({ storage }) => storage !== undefined)).toBe(true)
  }, 120000)

  it('are so on outdoor air too, with an electric heater behind each', async () => {
    const declaration = clone(onExtractedAir), pump = pumpIn(declaration), { heatPump } = pump.system
    const { generationId, groupId, generatorId } = heatPump, owner = { groupId, generationId, generatorId }
    pump.system.heatPump = { kind: 'SHARED_AIR_OUTDOOR_WATER', ...owner,
      heating: { kind: 'AIR_OUTDOOR_WATER_HEATING', ...owner, service: 'HEATING', identicalMachines: 1, idleRatio: { status: 'SOURCE_DEFAULT' }, limits: { selector: 'NONE' },
        performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 300, nominalHeatingPowerAt7W: 900 }, compressor: { kind: 'ON_OFF', emitterTypology: 2 } },
      ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' }, performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 300 } } }
    pump.system.heatingBackup = { kind: 'DIRECT_JOULE_HEATING_BACKUP', generatorId: 'backup', generationId, groupId, service: 'HEATING', nominalPowerW: 400, identicalGenerators: 1,
      generationManagement: 'CASCADE', heatingPriority: { heatPump: 1, backup: 2 }, source: 'test', basis: 'ACTUAL_DECLARATION' }
    const { heatingBackup } = (await sameAsOne(declaration)).finalEnergy.detail.annual
    expect(heatingBackup.consumed).toBeGreaterThan(0)
  }, 120000)

  it('give the rooms heat by floor area, and each heats its own water', async () => {
    const unequal = apart(onExtractedAir, divided((unlike, pump) => {
      // No losses on the way, so each circuit asks exactly its part of what the rooms get.
      for (const item of [pump, ...unlike.heatPumps]) item.hydraulic.network.heatedLinearUWattsPerMK = 0
      Object.assign(unlike, { servedAreaRatio: 0.45 })
      unlike.heatPumps[0].servedAreaRatio = 0.55
      pump.system.emitter.outlets[0].areaShare = 0.45
      pump.system.emitter.outlets[1].areaShare = 0.55
      unlike.heatPumps[0].system.emitter.outlets = clone(pump.system.emitter.outlets)
      // Strong enough to give in the same hour what the rooms ask.
      for (const { heatPump } of [pump.system, unlike.heatPumps[0].system]) for (const service of ['heating', 'ecs']) heatPump[service].performance.absorbedPowerW = heatPump[service].performance.absorbedPowerW.map(watts => 5 * watts)
      // The other machines need half as much electricity again for the water.
      const { performance } = unlike.heatPumps[0].system.heatPump.ecs
      performance.cop = performance.cop.map(cop => cop / 1.5)
      performance.absorbedPowerW = performance.absorbedPowerW.map(watts => watts * 1.5)
    }))
    const report = await run(unequal), { annual } = report.finalEnergy.detail, [first, second] = annual.sortsOfHomes
    expect(second.heating / first.heating).toBeCloseTo(0.55 / 0.45, 6)
    expect(first.heating + second.heating).toBeCloseTo(annual.services.heating.suppliedEnergy, 3)
    expect(first.electricity + second.electricity).toBeCloseTo(['heating', 'ecs', 'distributionAuxiliary'].reduce((sum, use) => sum + annual.electricity.consumed[use], 0), 3)
    await expectSameInFast(report, unequal)
  }, 120000)

  it.each([
    ['floor areas that do not add up', unlike => { unlike.servedAreaRatio = 0.5 }, 'servedAreaRatio'],
    ['taps that nothing serves', unlike => { unlike.servesOutlets = [1] }, 'servesOutlets'],
    ['one tank for two homes', unlike => { unlike.heatPumps[0].system.tanks = 1 }, 'heatPumps[0].system.tanks'],
    ['another number of homes', unlike => { unlike.heatPumps[0].system.homes = 2 }, 'heatPumps[0].system.homes'],
    ['a second heater in some homes', unlike => { unlike.heatPumps[0].system.heatingBackup = { kind: 'DIRECT_JOULE_HEATING_BACKUP' } }, 'heatPumps[0].system'],
    ['a loop', unlike => { unlike.heatPumps[0].system.secondary.primaryNetwork = { kind: 'LOOP', homes: 2 } }, 'heatPumps[0].system.secondary'],
    ['an unknown field', unlike => { unlike.heatPumps[0].note = 'x' }, 'heatPumps[0].note'],
    ['one generation for both', (unlike, pump) => { unlike.heatPumps[0].system.heatPump = clone(pump.system.heatPump); unlike.heatPumps[0].system.heatPump.heating.identicalMachines = 2 }, '']
  ])('are refused with %s', (_, change, at) => {
    const study = apart(onExtractedAir, divided(change)), climate = teachingClimate(siteOf(study))
    let message
    try { const { preflight } = compileDeclaration(study, climate); message = JSON.stringify(preflight.thc) } catch (error) { message = JSON.stringify(error.issues ?? error.message) }
    expect(message).toContain(at)
    expect(message).toMatch(/INVALID|UNSUPPORTED|MISSING|MISMATCH|refused|must/i)
  })
})
