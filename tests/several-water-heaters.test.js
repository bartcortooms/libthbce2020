// AMB-193: several sorts of heat pump water heaters in one group, and another number of tanks than homes.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, simulate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { prepareExtractedAirOf, prepareWaterHeatersHour } from '../dist/method/simulation/water-heaters-hour.js'
import { extractionPathOf, mostHeatFromExtractedAir } from '../dist/method/core/ventilation/extracted-air.js'
import { component, extracted, run, study } from './rsee-homes.js'
import { declaration, climate, usual, outletsOf, tapsOf, clone, heater, group, context, hoursOf, total, energies, studyWith } from './water-heater-groups.js'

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
    const study = studyWith(group(tapsOf(outletsOf(3, 0.6), outletsOf(1, 0.4)), tank('a', 150, 3 / 4, [0]), tank('b', 270, 1 / 2, [1]))), report = await run(study)
    expect(report.hours.comfort[0].hotWaterRecovery.convectiveW).toBeCloseTo(expected, 9)
    // The fast calculation has the same year: three tanks for three homes, and two for one.
    const fast = await loadFast(), compiled = compileDeclaration(study, climate)
    expect(Math.abs(fast.dh(compiled).dh - report.dh.value)).toBeLessThan(1e-3)
    expect(Math.abs(fast.cep(compiled).cep - report.cep.value)).toBeLessThan(1e-2)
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
    expect(await refused(system => { system.others[0].backup.generatorId = 'a-machine' })).toContain('generatorId')
    expect(await refused(system => { system.emitter = clone(usual.emitter) })).toContain('emitter.kind')
    expect(await refused(system => { system.others[0].generator.ducting = 'DUCTED' })).toContain('others[0].generator.ducting')
  })
})

describe('several water heaters on extracted air (AMB-213)', () => {
  const { generator } = component(importRseeEnergy(study(1, { water: extracted })).declaration, 'hot-water').system
  const onAir = (name, fields, air = {}) => {
    const own = heater(name, fields)
    return { ...own, generator: { ...clone(generator), generatorId: own.generator.generatorId, generationId: own.generator.generationId, extractedAir: { ...generator.extractedAir, ...air } } }
  }
  const taps = tapsOf(outletsOf(1, 0.5), outletsOf(1, 0.5)), half = usual.secondary.heatedPipeLength / 2
  const both = (first = {}, second = {}, perHome = [0.5, 0.5]) => group(taps, ...[first, second].map((air, i) => onAir('ab'[i], { tanksPerHome: perHome[i], servesOutlets: [i], pipes: half }, air)))
  /** Of a study in which the water heaters are changed after its start is made. */
  const issuesOf = system => {
    const own = studyWith(both())
    component(own, 'hot-water').system = system
    return compileDeclaration(own, climate).preflight.thc.issues.map(({ path, message }) => path + ' ' + message).join(' ')
  }

  it('each get all the air of their unit, as Eq. 1453 divides it by the machines of one generator only', () => {
    // One unit draws 4 x 30 = 120 m³/h from four homes, without leaks, ducts outside or heat of its fan. Rooms at 20 °C with 1.2 kg/m³.
    const ownUnit = { unitId: 'roof', roomsM3PerHour: 30, fanM3PerHour: 30, outsideDuctAreaM2: 0, fanW: 0 }, air = { ownUnit, timesMeanHome: 4, lowestOutletC: 5 }
    const { system } = component(declaration, 'ventilation'), airOf = heaters => prepareExtractedAirOf(heaters, system)({ temperature: 20, density: 1.2 }, 7)
    const { extractedAirOfEach } = airOf(both(air, air, [0.5, 0.25]))
    expect(extractedAirOfEach).toHaveLength(2)
    for (const one of [...extractedAirOfEach, airOf(group(taps, onAir('a', {}, air))).extractedAir]) {
      // 1.2 · 120 / 3600 = 0.04 kg/s. Eq. 1454: 0.04 · 1006 · (20 - 5) = 603.6 W. Eq. 1455 with 900 W of heat for 300 W: 603.6 · 900 / 600 = 905.4 W.
      expect(one.massFlowKgPerS).toBeCloseTo(0.04, 12)
      expect(one.temperatureC).toBeCloseTo(20, 12)
      expect(mostHeatFromExtractedAir(900, 300, one, 5)).toBeCloseTo(905.4, 9)
    }
    expect(airOf(both({ ownUnit }, { ownUnit })).extractedAirOfEach[1].massFlowKgPerS).toBeCloseTo(0.01, 12)
    expect(issuesOf(both(air, { ...air, timesMeanHome: 0.5 }))).toContain('timesMeanHome')
  })

  it('are one water heater when two equal ones each serve half of the homes', async () => {
    const one = await run(studyWith(group(taps, onAir('a')))), two = await run(studyWith(both()))
    for (const figure of ['dh', 'cep', 'cepNr']) {
      expect(one[figure].status, figure).toBe('computed')
      expect(two[figure].value / one[figure].value, figure).toBeCloseTo(1, 10)
    }
    const [single, parts] = [one, two].map(({ hours }) => hours.energy[100].storage.extractedAir)
    expect(parts.massFlowKgPerS).toBeCloseTo(single.massFlowKgPerS, 12)
    expect(parts.temperatureC).toBeCloseTo(single.temperatureC, 9)
  }, 120000)

  it('report the air that one machine gets, whatever their number', async () => {
    const [few, many] = [await run(studyWith(both())), await run(studyWith(both({}, {}, [2, 1])))].map(({ hours }) => hours.energy[0].storage)
    expect(many.extractedAir.massFlowKgPerS).toBeCloseTo(few.extractedAir.massFlowKgPerS, 12)
    for (const { extractedAir } of many.heaters) expect(extractedAir.massFlowKgPerS).toBeCloseTo(few.extractedAir.massFlowKgPerS, 12)
  }, 120000)

  it('take the air of their own unit when each names another', async () => {
    const { system } = component(declaration, 'ventilation'), whole = extractionPathOf(system)
    const part = (unitId, share) => ({ ownUnit: { unitId, roomsM3PerHour: share * whole.roomsM3PerHour, fanM3PerHour: share * whole.fanM3PerHour, outsideDuctAreaM2: share * whole.outsideDuctAreaM2, fanW: share * whole.fanW } })
    // Each of two homes has a unit with half of the air of both, and twice that part is the whole unit. So both machines have what the one of a mean home has.
    const unitOf = name => ({ ...part(name, 0.5), timesMeanHome: 2 })
    const shared = await run(studyWith(both())), own = await run(studyWith(both(unitOf('one'), unitOf('two'))))
    expect(own.cep.value).toBeCloseTo(shared.cep.value, 9)
    expect(issuesOf(both(part('one', 0.5), { ownUnit: { unitId: 'two' } }))).toContain('ownUnit.roomsM3PerHour')
    expect(issuesOf(both(part('one', 0.5), part('two', 1.5)))).toContain('larger than that of the whole')
  }, 120000)

  it('may stand beside one on outdoor air', async () => {
    const mixed = group(taps, onAir('a', { tanksPerHome: 0.5, servesOutlets: [0], pipes: half }), heater('b', { tanksPerHome: 0.5, servesOutlets: [1], pipes: half }))
    const { cep, hours } = await run(studyWith(mixed)), all = await run(studyWith(both()))
    expect(cep.status).toBe('computed')
    // The machine on the unit has its whole air, as each of two has.
    expect(hours.energy[0].storage.extractedAir.massFlowKgPerS).toBeCloseTo(all.hours.energy[0].storage.extractedAir.massFlowKgPerS, 12)
  }, 120000)
})
