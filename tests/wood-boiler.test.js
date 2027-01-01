// AMB-280: a block of flats on wood boilers, by hand (Annexe III §8.19, type 400, and Table 333).
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleCombi, simulate, simulateZones, siteOf, teachingClimate, withEnergyProfile } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { prepareWoodBoiler, woodBoilersHour } from '../dist/method/core/generation/wood-boiler.js'
import { flatsOf, onWood, zonesOnOneBoiler } from './flats-fixture.js'
import { tankByHand } from './tank-by-hand.js'

const near = (found, wanted, name, precision = 1e-8) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const climate = teachingClimate(siteOf(exampleCombi())), homes = 4
const tank = { tankId: 'tank', count: 1, volume: 500, maximumTemperature: 363.15, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 2.4,
  chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 }, controller: { baseSensorZone: 3, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 4 } } }
const house = () => declaration(compile(exampleCombi(), climate))
const flats = (change = () => {}) => compileDeclaration(onWood(flatsOf(house(), homes), component => {
  component.installation.homes = homes
  change(component)
}), climate)

describe('four flats with a tank behind two wood boilers', () => {
  let report, study
  beforeAll(async () => {
    study = flats(({ installation }) => {
      delete installation.ecsOperatingWaterC
      delete installation.ecsOperatingWaterSource
      installation.tank = tank
    })
    report = await simulate(study, { hours: 'all' })
    expect([report.dh.status, report.cep.status, report.cepNr.status]).toEqual(['computed', 'computed', 'computed'])
  }, 60000)

  // Two boilers of 20 and 6 kW at 84 and 82 %, whatever the water. Table 116: the fuel on its lower heating value is (heat + losses) / 1.08.
  const lossAt = kW => 1000 * kW * (100 / (kW === 20 ? 84 : 82) - 1)
  // Eq. 1080: 190 W at 30 K. The boiler holds 70 °C while the tank asks less, in air of 23 °C in summer.
  const atRest = 190 * ((70 - 23) / 30) ** 1.25

  it('burns the wood of every summer hour that the method asks', () => {
    let counted = 0
    for (const { i, hour, request, coilC } of tankByHand({ hours: report.hours.energy, coldC: i => climate.hour('Th-BC', i).coldWaterC, tank, homes })) {
      expect(hour.storage.kind).toBe('WOOD_BOILER')
      if (hour.heatingAuthorized || request <= 0) continue
      const given = request / 2, waterC = coilC + request / (6 * tank.volume)
      if (given > 6000 || waterC > 70) continue
      // Below the intermediate power it works for a part of the hour and rests for the other (Eqs. 1101 to 1109).
      const loss = atRest + given / 6000 * (lossAt(6) - atRest)
      near(homes * hour.woodWh.ecs, 2 * (given + loss) / 1.08, `hot water in hour ${i}`)
      near(homes * hour.woodWh.heating, 0, `rooms in hour ${i}`)
      counted++
    }
    expect(counted).toBeGreaterThan(1000)
  })

  // AMB-381, with a boiler of 20 kW at 84 %: full load for the time that the heat takes, and the loss at rest itself for the rest of the hour.
  it('makes hot water at full load in summer in the closest calculation', () => {
    const { generator } = declaration(flats()).installation.components.find(({ kind }) => kind === 'WOOD_BOILER').installation
    const own = { status: 'MEASURED', value: 190, source: 'test' }, hour = fullLoad => {
      const boiler = prepareWoodBoiler({ ...generator, count: 1, standbyLoss: own }, undefined, undefined, fullLoad), { generatorId, generationId, groupId } = boiler
      const owner = { generatorId, generationId, groupId }, idle = { suppliedEnergy: 0, waterTemperatureC: 20, runtimeRatio: 0 }
      return woodBoilersHour(boiler, { ...owner, endHour: 1, heatingEnabled: false, ecsEnabled: true, ambientTemperatureC: 23, ecs: { requestedEnergyIncludingCarry: 2000, waterTemperatureC: 60 },
        heating: { requestedEnergyIncludingCarry: 0, waterTemperatureC: 60 }, previous: { ...owner, endHour: 0, ecs: idle, heating: idle } }).ecs.woodEnergy
    }
    near(hour('OWN_HYPOTHESIS:HOT_WATER_AT_FULL_LOAD'), 2000 / 0.84 / 1.08 + (1 - 2000 / 20000) * atRest, 'full load and rest')
    near(hour(), (2000 + atRest + 2000 / 6000 * (lossAt(6) - atRest)) / 1.08, 'as printed')
  })

  // AMB-651, with the same boiler: 90.72 and 88.56 % on the lower heating value, and 1.3 between the two values.
  it('works as in the method of 2012 in the closest calculation', () => {
    const { generator } = declaration(flats()).installation.components.find(({ kind }) => kind === 'WOOD_BOILER').installation
    const boiler = prepareWoodBoiler({ ...generator, count: 1, standbyLoss: { status: 'MEASURED', value: 190, source: 'test' } }, undefined, undefined, undefined, undefined, 'OWN_HYPOTHESIS:WOOD_BOILER_IN_USE_OF_2012')
    const { generatorId, generationId, groupId } = boiler, owner = { generatorId, generationId, groupId }, idle = { suppliedEnergy: 0, waterTemperatureC: 20, runtimeRatio: 0 }
    const hour = given => woodBoilersHour(boiler, { ...owner, endHour: 1, heatingEnabled: true, ecsEnabled: false, ambientTemperatureC: 23, heating: { requestedEnergyIncludingCarry: given, waterTemperatureC: 60 },
      ecs: { requestedEnergyIncludingCarry: 0, waterTemperatureC: 60 }, previous: { ...owner, endHour: 0, ecs: idle, heating: idle } }).heating
    near(hour(12000).woodEnergy, 12000 / (0.8856 + 6000 / (20000 - 88.56) * (0.9072 - 0.8856)), 'above part load')
    near(hour(12000).thermalLossEnergy, 1.3 * hour(12000).woodEnergy - 12000, 'the losses above part load')
    near(hour(3000).woodEnergy, 3000 / 0.8856 + 0.5 * atRest / 1.3, 'half of the hour at part load')
  })

  it('has the same DH and Cep in the fast calculation, also with the default loss of several boilers in the closest one', async () => {
    const fast = await loadFast(), cep = fast.cep(study), wood = report.hours.energy.reduce((sum, { woodWh }) => sum + woodWh.ecs, 0) / (report.cep.detail.referenceSurface.value * 1000)
    near(fast.dh(study).dh, report.dh.value, 'DH')
    // The engine has heat from the tank inside before the first hour, and the library has not (AMB-316).
    near(cep.cep, report.cep.value, 'Cep', 3e-6)
    near(cep.cepNr, report.cepNr.value, 'Cep,nr', 3e-6)
    near(cep.bought.hotWaterWood, wood, 'wood for hot water', 3e-6)
    const byDefault = withEnergyProfile(flats(({ installation }) => { installation.generator.standbyLoss = { status: 'SOURCE_DEFAULT', source: 'test' } }), 'hypotheses:wood-boiler-loss+hot-water-at-full-load')
    near(fast.cep(byDefault).cep, (await simulate(byDefault, { indicators: ['cep'] })).cep.value, 'closest Cep with the default loss', 3e-4)
  }, 60000)

  it('counts wood once in Cep and not in Cep,nr', () => {
    const { annual } = report.finalEnergy.detail, area = report.cep.detail.referenceSurface.value * 1000, wood = report.hours.energy.reduce((sum, { woodWh }) => sum + woodWh.heating + woodWh.ecs, 0)
    expect(annual).not.toHaveProperty('sharedGas')
    expect(wood).toBeGreaterThan(0)
    near(report.cep.value - report.cepNr.value, wood / area, 'the wood')
    near(report.cepNr.value, 2.3 * (annual.electricity.totalImported / area + report.cep.detail.coolingForfait.finalKwhPerM2), 'the electricity')
  })
})

describe('the declaration', () => {
  const refused = async (change, words) => {
    const { cep } = await simulate(flats(change))
    expect(cep.status).not.toBe('computed')
    expect(JSON.stringify(cep)).toContain(words)
  }
  it('needs the fuel for a default efficiency', () => refused(({ installation }) => { installation.generator.nominalEfficiency = { status: 'SOURCE_DEFAULT', source: 'test' } }, 'fuel'), 60000)
  it('needs the way of loading for a default electric power', () => refused(({ installation }) => { installation.generator.nominalAuxiliary = { status: 'SOURCE_DEFAULT', source: 'test' } }, 'loading'), 60000)
})

describe('the default loss at rest', () => {
  const said = async change => (await simulate(flats(change), { indicators: ['cep'] })).assumptions.filter(({ inputPath }) => inputPath.endsWith('.generator.standbyLoss'))
  it('is calculated, and the report says that its meaning is in doubt', async () => {
    expect(await said()).toEqual([])
    const [note, ...others] = await said(({ installation }) => { installation.generator.standbyLoss = { status: 'SOURCE_DEFAULT', source: 'test' } })
    expect(others).toEqual([])
    expect(note).toMatchObject({ source: 'AMB-280', description: expect.stringContaining('in doubt') })
  }, 60000)

  // AMB-339. By hand: 14 × 20^−0.28 = 6.0510 % and 8.5 × 20^−0.4 = 2.5645 % of 20 kW, and 8.5 × 400^−0.4 = 0.77379 % of 500 kW.
  it('is that of 2012 for boilers loaded by hand in the closest calculation, whatever the air', () => {
    const own = { status: 'MEASURED', value: 190, source: 'test' }, byDefault = { status: 'SOURCE_DEFAULT', source: 'test' }, rule = 'OWN_HYPOTHESIS:WOOD_BOILER_LOSS_OF_2012'
    const { generator } = declaration(flats()).installation.components.find(({ kind }) => kind === 'WOOD_BOILER').installation
    const boiler = (standbyLoss, hypothesis, nominalPower = 20000) => prepareWoodBoiler({ ...generator, count: 1, nominalPower, standbyLoss }, hypothesis)
    /** The loss at rest in Wh, in the summer hour after an hour of work. */
    const atRest = (prepared, ambientTemperatureC) => {
      const { generatorId, generationId, groupId } = prepared, owner = { generatorId, generationId, groupId }, nothing = { requestedEnergyIncludingCarry: 0, waterTemperatureC: 70 }
      const request = { ...owner, heatingEnabled: false, ecsEnabled: true, ambientTemperatureC, heating: nothing }, idle = { suppliedEnergy: 0, waterTemperatureC: 20, runtimeRatio: 0 }
      const full = woodBoilersHour(prepared, { ...request, endHour: 1, ecs: { requestedEnergyIncludingCarry: 1e6, waterTemperatureC: 70 }, previous: { ...owner, endHour: 0, ecs: idle, heating: idle } })
      return woodBoilersHour(prepared, { ...request, endHour: 2, ecs: nothing, previous: full.nextState }).thermalLossEnergy
    }
    near(atRest(boiler(byDefault), 40), 1210.2, 'as printed, 30 K above the air', 1e-4)
    near(atRest(boiler(byDefault), 10), 1210.2 * 2 ** 1.25, 'as printed, 60 K above the air', 1e-4)
    for (const ambientC of [-5, 10, 40]) near(atRest(boiler(byDefault, rule), ambientC), 512.9, `of 2012 in air of ${ambientC} °C`, 1e-3)
    near(atRest(boiler(byDefault, rule, 500000), 10), 3869, 'of 2012 above 400 kW', 1e-3)
    // A declared loss follows the temperatures in both.
    for (const hypothesis of [undefined, rule]) near(atRest(boiler(own, hypothesis), 10), 190 * 2 ** 1.25, 'declared')
  })

  it('changes the closest Cep and leaves DH alone, also in the fast calculation', async () => {
    const study = flats(({ installation }) => { Object.assign(installation.generator, { count: 1, standbyLoss: { status: 'SOURCE_DEFAULT', source: 'test' } }) })
    const [published, compared, declared, same] = await Promise.all([study, withEnergyProfile(study, 'hypotheses:wood-boiler-loss'), flats(), withEnergyProfile(flats(), 'hypotheses:wood-boiler-loss')].map(each => simulate(each, { indicators: ['dh', 'cep'] })))
    expect(compared.cep.value).toBeLessThan(published.cep.value - 1)
    expect(compared.dh.value).toBe(published.dh.value)
    expect(same.cep.value).toBe(declared.cep.value)
    // Walls that are better by a part in 10¹² move this Cep by 0.02 in the library itself (AMB-217).
    const fast = await loadFast()
    near(fast.cep(study).cep, published.cep.value, 'the published Cep of the fast calculation', 3e-4)
    near(fast.cep(withEnergyProfile(study, 'hypotheses:wood-boiler-loss')).cep, compared.cep.value, 'its closest Cep', 3e-4)
  }, 120000)
})

describe('two zones on the same wood boilers', () => {
  it('have the same as one zone with all the flats', async () => {
    const zones = zonesOnOneBoiler(house(), { counts: [1, 3] }).map(study => compileDeclaration(onWood(study), climate))
    const both = await simulateZones(zones), one = await simulate(flats())
    for (const key of ['cep', 'finalEnergy']) {
      const mean = (both.zones[0][key].value + 3 * both.zones[1][key].value) / 4
      expect(Math.abs(mean - one[key].value) / one[key].value, key).toBeLessThan(0.05)
    }
  }, 120000)
})
