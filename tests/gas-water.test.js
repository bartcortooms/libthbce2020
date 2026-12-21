import { describe, expect, it } from 'vitest'
import {
  compile, declaration, exampleCombi, exampleGasWater, exampleHouse, indicators, simulate, siteOf, teachingClimate, tryCompile
} from 'libthbce2020'

const climate = teachingClimate(siteOf(exampleHouse('electric')))

function components(house) {
  const model = compile(JSON.parse(JSON.stringify(house)), climate)
  for (const mode of ['bbio', 'dh', 'thc']) expect(model.preflight[mode].status).toBe('ready')
  const { components, services } = declaration(model).installation
  const owner = service => components.find(component => component.id === services[service])
  return { heating: owner('HEATING'), water: owner('DOMESTIC_HOT_WATER') }
}

describe('instantaneous gas hot water in the 76 m² house', () => {
  it('changes the heat sources while keeping the envelope, taps and secondary pipework', () => {
    const combi = exampleCombi()
    const dedicated = exampleGasWater()
    expect(combi.geometry.shabM2).toBe(76)
    expect(combi.envelope).toEqual(dedicated.envelope)
    expect(combi.installation.ecsEmitter).toEqual(dedicated.installation.ecsEmitter)
    expect(combi.installation.domesticHotWater).toEqual(dedicated.installation.domesticHotWater)
    expect(combi.installation.domesticHotWater.distribution.storage).toBe('NONE')
    const shared = components(combi)
    const separate = components(dedicated)
    expect(shared.water).toBe(shared.heating)
    expect(shared.water.kind).toBe('NATURAL_GAS_CONDENSING_COMBI_BOILER')
    expect(shared.water.installation.generator.nominalPower).toBe(21000)
    expect(separate.heating.kind).toBe('DIRECT_JOULE_HEATING')
    expect(separate.water.kind).toBe('STANDALONE_GAS_WATER_HEATER')
    expect(separate.water.installation.generator.nominalPowerKW).toBe(21)
  })

  it('keeps the two services, modes and subsequent experiments independent', () => {
    const start = exampleCombi().initial.sharedGasHeating
    start.thC.checkpoint.boiler.ecs.suppliedEnergy = 12
    expect(start.thC.checkpoint.boiler.heating.suppliedEnergy).toBe(0)
    expect(start.thD.checkpoint.boiler.ecs.suppliedEnergy).toBe(0)
    expect(exampleCombi().initial.sharedGasHeating.thC.checkpoint.boiler.ecs.suppliedEnergy).toBe(0)
    const water = exampleGasWater().initial.standaloneGasHotWater
    water.thD.checkpoint.waterHeater.lastActiveStandbyLossEnergy = 50
    expect(water.thC.checkpoint.waterHeater.lastActiveStandbyLossEnergy).toBe(0)
    expect(exampleGasWater().initial.standaloneGasHotWater.thD.checkpoint.waterHeater.lastActiveStandbyLossEnergy).toBe(0)
  })

  it('attributes the panels and water heater to their own generators after replacing the electric ECS placeholder', () => {
    const house = exampleGasWater()
    const { installation, assumptions } = declaration(compile(house, climate))
    const [heating, water] = installation.components
    const electricId = heating.generator.generatorId
    const gasId = water.installation.generator.generatorId
    const at = path => assumptions.filter(entry => entry.inputPath === path)
    const panels = at('installation.components[0].generator')
    expect(panels.some(entry => entry.componentId === gasId)).toBe(false)
    expect(panels).toContainEqual(expect.objectContaining({
      basis: 'SOURCE_DECLARATION', componentId: electricId, source: house.installation.heatingGenerator.source
    }))
    expect(panels).toContainEqual(expect.objectContaining({
      basis: 'CALLER_ASSUMPTION', source: house.installation.heatingGenerator.source
    }))
    expect(at('installation.components[1].generator')).toHaveLength(0)
    expect(at('installation.components[1].installation.generator')).toMatchObject([
      { componentId: gasId, source: house.installation.standaloneGasHotWaterInstallation.generator.source }
    ])
    expect(water.emitter.generationId).toBe(water.installation.generator.generationId)
    expect(water.start.thc.carry.generatorId).toBe(gasId)
  })

  it.each([
    ['installation.sharedGasHeatingInstallation', exampleCombi,
      house => { delete house.installation.sharedGasHeatingInstallation.ecsOperatingWaterC }],
    ['initial.sharedGasHeating', exampleCombi,
      house => { delete house.initial.sharedGasHeating.thD.checkpoint.boiler.ecs }],
    ['installation.standaloneGasHotWaterInstallation', exampleGasWater,
      house => { delete house.installation.standaloneGasHotWaterInstallation.generator.standbyAuxiliaryPowerW }],
    ['initial.standaloneGasHotWater', exampleGasWater,
      house => { house.initial.standaloneGasHotWater.thC.checkpoint.waterHeater.generatorId = 'wrong-heater' }]
  ])('refuses incomplete or mismatched data at %s', (path, example, change) => {
    const house = example()
    change(house)
    const result = tryCompile(house, climate)
    expect(result.status).toBe('invalid')
    expect(result.issues.map(issue => issue.path)).toContain(path)
  })

  it('accounts for fuel, electricity and heat separately and exposes standby after a draw', async () => {
    const combi = await simulate(compile(exampleCombi(), climate), { hours: [0] })
    expect(combi.hours.energy[0].gasWaterHeater).toBeUndefined()
    expect(combi.hours.comfort[0].gasWaterHeater).toBeUndefined()
    const hours = Array.from({ length: 48 }, (_, index) => 7 * 24 + index)
    const dedicated = await simulate(compile(exampleGasWater(), climate), { hours })
    for (const report of [combi, dedicated]) {
      for (const indicator of indicators) expect(report[indicator].status).toBe('computed')
      const { annual, monthly, electricityKWh, gasKWh } = report.finalEnergy.detail
      expect(monthly).toHaveLength(12)
      expect(annual.hours).toBe(8760)
      expect(report.finalEnergy.value).toBeCloseTo(electricityKWh + gasKWh, 8)
      const primary = 2.3 * (electricityKWh / 76 + report.cep.detail.coolingForfait.finalKwhPerM2) + gasKWh / 76
      expect(report.cep.value).toBeCloseTo(primary, 8)
      expect(report.cepNr.value).toBeCloseTo(primary, 8)
      for (const period of [...monthly, annual]) {
        expect(period.tankCharge).toBeUndefined()
        expect(period.gas).toBeUndefined()
        const { heating, ecs, distributionAuxiliary } = period.electricity.consumed
        if (report === combi) {
          expect(period.standaloneGas).toBeUndefined()
          const { sharedGas: gas, sharedGasHeating: boiler } = period
          expect(gas.totalImported).toBeCloseTo(gas.consumed.heating + gas.consumed.ecs, 6)
          expect(boiler.supplied).toBeCloseTo(period.services.heating.suppliedEnergy + period.services.ecs.suppliedEnergy, 5)
          expect(boiler.auxiliary).toBeCloseTo(heating + ecs, 6)
          expect(boiler.pump).toBeCloseTo(distributionAuxiliary, 6)
        } else {
          expect(period.sharedGas).toBeUndefined()
          const { standaloneGas: gas, standaloneGasHotWater: heater } = period
          expect(gas.totalImported).toBe(gas.consumed.ecs)
          expect(heater.supplied).toBeCloseTo(period.services.ecs.suppliedEnergy, 6)
          expect(heater.auxiliary).toBeCloseTo(ecs, 6)
          expect(ecs).toBeCloseTo(1.5 * period.hours + (28 - 1.5) * heater.supplied / 21000, 6)
          expect(distributionAuxiliary).toBe(0)
        }
      }
    }
    expect(combi.bbio.value).toBe(dedicated.bbio.value)
    expect(combi.finalEnergy.detail.annual.sharedGas.consumed.heating).toBeGreaterThan(0)
    expect(combi.finalEnergy.detail.annual.sharedGas.consumed.ecs).toBeGreaterThan(0)
    expect(dedicated.finalEnergy.detail.annual.electricity.consumed.heating).toBeGreaterThan(0)

    // Annexe III §8.20. The isolated type 104 still incurs standby over the unused share of a draw hour.
    const standby = 0.015 * 21000 / 0.84 * ((55 - 23) / 30) ** 1.25
    const sample = dedicated.hours.energy
    expect(sample).toHaveLength(hours.length)
    let active = 0
    let justStopped = 0
    for (let index = 1; index < sample.length; index++) {
      const supplied = sample[index].services.ecs.suppliedWh
      const previous = sample[index - 1].services.ecs.suppliedWh
      if (supplied > 0) active++
      else if (previous > 0) justStopped++
      const gas = supplied > 0 ? supplied / 0.84 + (1 - supplied / 21000) * standby : previous / 21000 * standby
      expect(sample[index].gasWh.ecs).toBeCloseTo(gas, 7)
    }
    // The energy and comfort runs have their own heater and their own delayed heat.
    for (const trace of [dedicated.hours.energy, dedicated.hours.comfort]) {
      expect(trace).toHaveLength(hours.length)
      for (let i = 1; i < trace.length; i++) {
        const heater = trace[i].gasWaterHeater
        const prior = trace[i - 1].gasWaterHeater
        const output = heater.suppliedWh
        const runtime = output / 21000
        const standbyFuel = output > 0 ? (1 - runtime) * standby : prior.suppliedWh / 21000 * standby
        const auxiliary = 28 * runtime + 1.5 * (1 - runtime)
        const loss = output * (1.11 / 0.84 - 1) + standbyFuel
        const released = (output > 0 ? 0.3 : 0.75) * loss + auxiliary
        expect(heater.ambientC).toBe(23)
        expect(heater.waterC).toBe(55)
        expect(heater.remainingWh).toBe(0)
        expect(heater.runtimeFraction).toBeCloseTo(runtime, 12)
        expect(heater.fullHourStandbyWh).toBeCloseTo(standby, 8)
        expect(heater.firingGasWh).toBeCloseTo(output / 0.84, 8)
        expect(heater.standbyGasWh).toBeCloseTo(standbyFuel, 8)
        expect(heater.gasWh).toBeCloseTo(output / 0.84 + standbyFuel, 8)
        expect(heater.auxiliaryWh).toBeCloseTo(auxiliary, 8)
        expect(heater.thermalLossWh).toBeCloseTo(loss, 8)
        expect(heater.componentAmbientWh).toBeCloseTo(released, 8)
        expect(heater.nextConvectiveWh).toBeCloseTo(0.3 * released, 8)
        expect(heater.nextRadiativeWh).toBeCloseTo(0.3 * released, 8)
        expect(heater.injectedConvectiveWh).toBe(prior.nextConvectiveWh)
        expect(heater.injectedRadiativeWh).toBe(prior.nextRadiativeWh)
        if (trace === dedicated.hours.energy) {
          expect(heater.suppliedWh).toBe(trace[i].services.ecs.suppliedWh)
          expect(heater.gasWh).toBe(trace[i].gasWh.ecs)
          expect(heater.auxiliaryWh).toBe(trace[i].electricityWh.ecs)
        }
      }
    }
    expect(active).toBeGreaterThan(0)
    expect(justStopped).toBeGreaterThan(0)
  }, 90000)

  it('keeps the initial generation heat of the two years separate from pipe heat and honours permanent standby', async () => {
    const house = exampleGasWater()
    house.installation.standaloneGasHotWaterInstallation.generator.connection = 'PERMANENT'
    const { thC, thD } = house.initial.standaloneGasHotWater
    thC.checkpoint.recoveredGenerationHeat = { convective: 3, radiative: 5 }
    thD.checkpoint.recoveredGenerationHeat = { convective: 11, radiative: 13 }
    const report = await simulate(compile(house, climate), { indicators: ['finalEnergy', 'dh'], hours: [0, 1, 2, 3] })
    expect(report.finalEnergy.status).toBe('computed')
    expect(report.dh.status).toBe('computed')
    const energy = report.hours.energy[0].gasWaterHeater
    const comfort = report.hours.comfort[0].gasWaterHeater
    expect(energy.injectedConvectiveWh).toBe(3)
    expect(energy.injectedRadiativeWh).toBe(5)
    expect(comfort.injectedConvectiveWh).toBe(11)
    expect(comfort.injectedRadiativeWh).toBe(13)
    expect(report.hours.comfort[0].hotWaterRecovery.convectiveW).toBe(0)
    for (const trace of [report.hours.energy, report.hours.comfort]) {
      const idle = trace.filter(h => h.gasWaterHeater.suppliedWh === 0)
      expect(idle.length).toBeGreaterThan(1)
      for (const { gasWaterHeater: heater } of idle) {
        expect(heater.standbyGasWh).toBeCloseTo(315 / 0.84 * (32 / 30) ** 1.25, 8)
        expect(heater.firingGasWh).toBe(0)
      }
    }
  }, 90000)
})
