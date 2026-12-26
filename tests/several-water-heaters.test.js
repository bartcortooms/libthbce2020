// AMB-193: several sorts of heat pump water heaters in one group, and another number of tanks than homes.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { prepareWaterHeatersHour } from '../dist/method/simulation/water-heaters-hour.js'
import { component, run, study } from './rsee-homes.js'

const { declaration } = importRseeEnergy(study()), climate = teachingClimate(siteOf(declaration))
const usual = component(declaration, 'hot-water').system
const { mixingShares, applianceClass, ...tapOwner } = usual.emitter
const outletsOf = (homes, areaShare, changes = {}) => ({ homes, areaShare, mixingShares, applianceClass, ...changes })
const tapsOf = (...outlets) => ({ ...tapOwner, kind: 'MEAN_HOME_ECS_EMITTER', outlets })
const clone = value => JSON.parse(JSON.stringify(value))

/** The equipment of the study under other names, with a tank and pipes of this size. */
function heater(name, { litres = usual.tank.volume, pipes = usual.secondary.heatedPipeLength, element = true, ...fields } = {}) {
  const own = clone(usual), owner = { assemblyId: name, generationId: name + '-generation', generatorId: name + '-machine' }
  const backup = element ? { ...own.backup, generatorId: name + '-element' } : 'NONE'
  delete own.kind
  delete own.emitter
  return { ...own, assemblyId: name, backup, generator: { ...own.generator, generationId: owner.generationId, generatorId: owner.generatorId },
    secondary: { ...own.secondary, storageAssemblyId: name, networkId: name + '-pipes', heatedPipeLength: pipes },
    tank: { ...own.tank, ...owner, tankId: name + '-tank', volume: litres, backup, ...(element ? {} : { kind: 'BASE_ONLY_THERMODYNAMIC_WATER_HEATER_TANK', productionType: 0 }) }, ...fields }
}
/** The first heater keeps the taps of the whole group. */
function group(emitter, first, ...others) {
  return { kind: usual.kind, emitter: { ...emitter, generationId: first.generator.generationId, secondaryNetworkId: first.secondary.networkId }, ...first, ...(others.length ? { others } : {}) }
}
const context = { group: { id: usual.tank.groupId, area: usual.emitter.groupArea }, usage: usual.emitter.usage }
const prepare = system => prepareWaterHeatersHour(system, 'TH_C', context)

/** The hours of a tank with rooms at 20 °C, cold water at 10 °C and air that swings between −3 and 17 °C. */
function hoursOf(system, count = 1500) {
  const prepared = prepare(system), hours = []
  let previous = prepared.initialCheckpoint()
  for (let endHour = 1; endHour <= count; endHour++) {
    const hour = prepared.evaluate({ endHour, previous, coldWaterBasis: 'SITE_CORRECTED', coldWater: { endHour, temperature: 10 }, meanAirTemperature: 293.15, outdoorAirC: 7 + 10 * Math.sin(endHour / 24 * 2 * Math.PI) })
    hours.push(hour)
    previous = hour.checkpoint
  }
  return hours
}
const total = (hours, pick) => hours.reduce((sum, hour) => sum + pick(hour), 0)
const energies = {
  demand: hour => hour.demand.energyDemand, pipes: hour => hour.secondary.pipeLoss, delivered: hour => hour.service.drawDelivered, heat: hour => hour.machine.suppliedEnergy,
  machine: hour => hour.machine.consumedEnergy, atRest: hour => hour.machine.auxiliaryEnergy, element: hour => hour.tank.integratedBackup?.consumedEnergy ?? 0, loss: hour => hour.tank.standingLossEnergy,
  stored: hour => hour.tank.storedEnergyChange, recovered: hour => hour.recoveredForNextHour.convective
}

/** A whole study with this water heater, its tank at the start and the heat that it gives to the rooms then. */
function studyWith(system) {
  const own = clone(declaration), water = component(own, 'hot-water'), prepared = prepare(system), checkpoint = prepared.initialCheckpoint()
  water.system = system
  water.start.thc = { carry: { generatorId: system.generator.generatorId, generationId: system.generator.generationId, remainingEnergy: 0 }, undersizedHours: 0, thermodynamicWaterHeater: checkpoint }
  own.installation.house.thc.initialCheckpoint.state.recoveredWaterHeat = prepared.startRecovery()
  return own
}

describe('several water heaters in one group', () => {
  it('are one water heater when two equal ones each serve half of the homes', async () => {
    const both = tapsOf(outletsOf(1, 0.5), outletsOf(1, 0.5)), half = usual.secondary.heatedPipeLength / 2
    const one = await run(studyWith(group(both, heater('a'))))
    const two = await run(studyWith(group(both, heater('a', { tanksPerHome: 0.5, servesOutlets: [0], pipes: half }), heater('b', { tanksPerHome: 0.5, servesOutlets: [1], pipes: half }))))
    for (const figure of ['dh', 'cep', 'cepNr']) {
      expect(one[figure].status, figure).toBe('computed')
      expect(two[figure].value / one[figure].value, figure).toBeCloseTo(1, 10)
    }
    const [single, parts] = [one, two].map(report => report.finalEnergy.detail.annual)
    expect(parts.electricity.consumed.ecs / single.electricity.consumed.ecs).toBeCloseTo(1, 10)
    expect(parts.thermodynamicWaterHeater.idleAuxiliary).toBeCloseTo(single.thermodynamicWaterHeater.idleAuxiliary, 6)
    const { heaters } = parts.thermodynamicWaterHeater
    expect(single.thermodynamicWaterHeater).not.toHaveProperty('heaters')
    expect(heaters.map(({ assemblyId, tanksPerHome }) => [assemblyId, tanksPerHome])).toEqual([['a', 0.5], ['b', 0.5]])
    expect(heaters[0].consumedWh + heaters[1].consumedWh).toBeCloseTo(parts.electricity.consumed.ecs, 6)
    expect(two.hours.energy[100].storage.heaters).toHaveLength(2)
    expect(two.hours.energy[100].storage.zoneTemperaturesC[3]).toBeCloseTo(one.hours.energy[100].storage.zoneTemperaturesC[3], 9)
  }, 120000)

  it('give the weighted sum of two separate calculations when they differ', () => {
    // Three homes of 80 m² with 150 L each, and one of 160 m² with 270 L and no element. The mean home has 100 m².
    const small = outletsOf(3, 0.6), large = outletsOf(1, 0.4, { applianceClass: 'LARGE_BATH' })
    const together = hoursOf(group(tapsOf(small, large), heater('a', { litres: 150, tanksPerHome: 3 / 4, servesOutlets: [0], pipes: 6 * 3 / 4 }),
      heater('b', { litres: 270, element: false, tanksPerHome: 1 / 4, servesOutlets: [1], pipes: 14 / 4 })))
    const area = usual.emitter.groupArea
    const alone = (outlets, share, fields) => {
      const own = group({ ...tapsOf({ ...outlets, homes: 1, areaShare: 1 }), groupArea: area * share }, heater('c', fields))
      const prepared = prepareWaterHeatersHour(own, 'TH_C', { ...context, group: { ...context.group, area: area * share } })
      expect(prepared.volume).toBe(fields.litres)
      return hoursOf(own)
    }
    const first = alone(small, 0.8, { litres: 150, pipes: 6 }), second = alone(large, 1.6, { litres: 270, pipes: 14, element: false })
    for (const [name, pick] of Object.entries(energies)) {
      const sum = 3 / 4 * total(first, pick) + 1 / 4 * total(second, pick)
      expect(total(together, pick), name).toBeCloseTo(sum, 6)
    }
    expect(Math.abs(total(first, energies.machine) - total(second, energies.machine))).toBeGreaterThan(1000)
    const last = together.at(-1)
    expect(last.heaters[0].zoneTemperaturesC[3]).toBeCloseTo(first.at(-1).tank.checkpoint.temperatures[3] - 273.15, 9)
    expect(last.heaters[1]).not.toHaveProperty('backupChargeWh')
  })

  it('warm the rooms with the losses of every tank', async () => {
    // Tableau 282, other tanks, and Eq. 1768: 0.189 · V^0.55 kWh a day over 45 K. The first water has 50 °C in a room of 23 °C, and 0.3 of the loss
    // comes to the air and 0.3 to the surfaces an hour later (§9.14.3.2.6). The pipes have no length here.
    const loss = litres => 0.189 * litres ** 0.55 * 1000 / (45 * 24) * (50 - 23), expected = 0.3 * (3 / 4 * loss(150) + 1 / 2 * loss(270))
    const tank = (name, litres, tanksPerHome, servesOutlets) => {
      const own = heater(name, { litres, tanksPerHome, servesOutlets, pipes: 0 })
      delete own.tank.standingLossCoefficient
      return { ...own, tank: { ...own.tank, standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK' } }
    }
    const report = await run(studyWith(group(tapsOf(outletsOf(3, 0.6), outletsOf(1, 0.4)), tank('a', 150, 3 / 4, [0]), tank('b', 270, 1 / 2, [1]))))
    expect(report.hours.comfort[0].hotWaterRecovery.convectiveW).toBeCloseTo(expected, 9)
  }, 60000)

  it('divide the demand over the tanks and count each tank as often as it stands there (Eqs. 1952 and 1960 to 1962)', () => {
    // Nine homes on six tanks.
    const [plain, shared] = [undefined, 6 / 9].map(tanksPerHome => hoursOf(group(tapsOf(outletsOf(9, 1)), heater('a', { litres: 150, ...(tanksPerHome ? { tanksPerHome } : {}) })), 400))
    const capacity = 150 * 1.163, mean = zones => zones.reduce((sum, value) => sum + value, 0) / 4
    let before = 50
    for (const [i, hour] of shared.entries()) {
      const [own] = hour.heaters, now = mean(own.zoneTemperaturesC)
      // The balance of one tank, from its own temperatures: six tanks for nine homes give each home two thirds of it.
      expect(6 / 9 * capacity * (now - before)).toBeCloseTo(own.baseChargeWh + own.backupChargeWh - own.deliveredDrawWh - own.signedStandingLossWh - hour.tank.capRemovedEnergy, 6)
      expect(hour.demand.energyDemand).toBe(plain[i].demand.energyDemand)
      expect(hour.service.drawFresh).toBeCloseTo(plain[i].service.drawFresh, 9)
      before = now
    }
    expect(total(shared, energies.delivered)).toBeCloseTo(total(shared, energies.demand) + total(shared, energies.pipes) - shared.at(-1).service.drawCarry, 6)
    expect(total(shared, energies.loss)).toBeLessThan(0.75 * total(plain, energies.loss))
  })

  it('refuse what the text does not cover', async () => {
    const two = tapsOf(outletsOf(3, 0.6), outletsOf(1, 0.4))
    const refused = async change => {
      const system = group(two, heater('a', { tanksPerHome: 3 / 4, servesOutlets: [0] }), heater('b', { tanksPerHome: 1 / 4, servesOutlets: [1] }))
      change(system)
      const own = clone(declaration)
      component(own, 'hot-water').system = system
      const { dh } = await simulate(compileDeclaration(own, climate), { indicators: ['dh'] })
      expect(dh.status).toBe('unsupported')
      return dh.reasons.flatMap(({ inputPaths }) => inputPaths).join()
    }
    expect(await refused(system => { system.tanksPerHome = 0.6 })).toContain('tanksPerHome')
    expect(await refused(system => { system.others[0].tanksPerHome = 0 })).toContain('others[0].tanksPerHome')
    expect(await refused(system => { system.others[0].servesOutlets = [0] })).toContain('servesOutlets')
    expect(await refused(system => { delete system.others[0].servesOutlets })).toContain('others[0].servesOutlets')
    expect(await refused(system => { system.others = [] })).toContain('others')
    expect(await refused(system => { delete system.others; system.tanksPerHome = 1 })).toContain('servesOutlets')
    expect(await refused(system => { system.others[0].secondary.heatedPipeLength = { kind: 'SOURCE_EQ1730' } })).toContain('others[0].secondary.heatedPipeLength')
    expect(await refused(system => { system.others[0].generator.extractedAir = { outsideDuctResistanceM2KPerW: 0.6, ductAmbientReductionFactor: 1, lowestOutletC: 3 } })).toContain('extractedAir')
    expect(await refused(system => { system.others[0].backup.generatorId = 'a-machine' })).toContain('generatorId')
    expect(await refused(system => { system.emitter = clone(usual.emitter) })).toContain('emitter.kind')
    expect(await refused(system => { system.others[0].generator.ducting = 'DUCTED' })).toContain('others[0].generator.ducting')
  })
})
