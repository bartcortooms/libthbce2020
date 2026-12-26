import { describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, declaration, exampleFloorCet, exampleFloorPv, exampleHouse, simulate, siteOf, teachingClimate, tryCompile
} from 'libthbce2020'

const climate = teachingClimate(siteOf(exampleFloorCet()))
const backupPath = 'installation.domesticHotWater.backup'
const owner = ({ installation }, service) =>
  installation.components.find(component => component.id === installation.services[service])

function withElement() {
  const house = exampleFloorPv()
  delete house.photovoltaic
  return house
}

describe('heating-only hydraulic floor and independent thermodynamic cylinder', () => {
  it('declares a single charging generator under Table 291 type 0, distinct from the heating unit', () => {
    const model = compile(exampleFloorCet(), climate)
    const saved = declaration(model)
    const heating = owner(saved, 'HEATING')
    const water = owner(saved, 'DOMESTIC_HOT_WATER')
    expect(heating.distribution).toBe('REAL_UNDERFLOOR_HYDRAULIC_TYPE_1')
    expect(water.system.generator.generatorId).not.toBe(heating.installation.generator.generatorId)
    expect(water.system.generator.generationId).not.toBe(heating.installation.generator.generationId)
    expect(water.system.backup).toBe('NONE')
    expect(water.system.tank).toMatchObject({
      kind: 'BASE_ONLY_THERMODYNAMIC_WATER_HEATER_TANK', productionType: 0, backup: 'NONE', volume: 200
    })
    expect(water.start.thc.thermodynamicWaterHeater.olderBackupSensorTemperature).toBeUndefined()
    expect(saved.assumptions.some(item => item.inputPath.endsWith('.backup'))).toBe(false)
    expect(model.provenance.referenceEquipment).not.toContain(backupPath)
    expect(model.provenance.referenceEquipment).toContain('installation.domesticHotWater.tank')
    for (const study of [model, compileDeclaration(saved, climate)]) {
      expect(study.preflight.thc.status).toBe('ready')
      expect(study.preflight.dh.status).toBe('ready')
    }
  })

  it.each([
    [backupPath, water => { delete water.backup }],
    [backupPath, water => { water.backup = null }],
    [backupPath + '.nominalPowerW', water => { water.backup = {} }],
    ['installation.domesticHotWater.tank.backup', water => { water.tank.backup = 'NONE' }],
    ['installation.domesticHotWater.tank.productionType', water => { water.tank.productionType = 1 }]
  ])('refuses an ambiguous compact declaration at %s', (path, change) => {
    const house = exampleFloorCet()
    change(house.installation.domesticHotWater)
    const result = tryCompile(house, climate)
    expect(result.status).toBe('invalid')
    expect(result.issues.map(issue => issue.path)).toContain(path)
  })

  it.each([
    ['missing assembly choice', exampleFloorCet, system => { delete system.backup }, 'MISSING_INPUT'],
    ['missing tank choice', exampleFloorCet, system => { delete system.tank.backup }, 'MISSING_INPUT'],
    ['element on a type 0 tank', exampleFloorCet, system => { system.tank.backup = {} }, 'INVALID_DECLARATION'],
    ['type 1 without its element', withElement, system => { system.backup = 'NONE' }, 'INVALID_DECLARATION'],
    ['conflicting element powers', withElement, system => {
      system.tank.backup = { ...system.tank.backup, nominalPowerW: 1500 }
    }, 'INVALID_DECLARATION']
  ])('refuses an expanded declaration with %s in both equipment modes', (_, example, change, code) => {
    const saved = declaration(compile(example(), climate))
    change(owner(saved, 'DOMESTIC_HOT_WATER').system)
    const { preflight } = compileDeclaration(saved, climate)
    for (const mode of ['thc', 'dh']) {
      expect(preflight[mode].status).toBe('unsupported')
      expect(preflight[mode].issues.some(issue => issue.code === code && issue.path.endsWith('.backup'))).toBe(true)
    }
    expect(preflight.bbio.status).toBe('ready')
  })

  it.each([
    ['.system.productionType', system => { system.productionType = 1 }],
    ['.tank.assemblyId', system => { system.tank.assemblyId = 'another-assembly' }],
    ['.tank.generatorId', system => { system.tank.generatorId = 'another-generator' }],
    ['.tank.generationId', system => { system.tank.generationId = 'another-generation' }],
    ['.tank.groupId', system => { system.tank.groupId = 'another-group' }],
    ['.tank.setpointC', system => { system.tank.setpointC = 70 }],
    ['.tank.controller', system => { system.tank.controller = null }],
    ['.tank.controller.setpointC', system => { system.tank.controller.setpointC = 70 }],
    ['.tank.controller.hysteresis.programming', system => { system.tank.controller.hysteresis.programming = 'DAY_ONLY' }],
    ['.tank.condenser.transferCoefficient', system => { system.tank.condenser.transferCoefficient = 600 }],
    ['.tank.position.temperatureC', system => { system.tank.position.temperatureC = 5 }]
  ])('refuses a contradictory expanded type 0 field at %s before either simulation', (path, change) => {
    const saved = declaration(compile(exampleFloorCet(), climate))
    change(owner(saved, 'DOMESTIC_HOT_WATER').system)
    const { preflight } = compileDeclaration(saved, climate)
    for (const mode of ['thc', 'dh']) {
      expect(preflight[mode].status).toBe('unsupported')
      expect(preflight[mode].issues.some(issue => issue.code === 'INVALID_DECLARATION' && issue.path.endsWith(path))).toBe(true)
    }
  })

  it('retains the independent type 0 cylinder beside an air/air heat pump', () => {
    const saved = declaration(compile(exampleHouse('air-air'), climate))
    expect(owner(saved, 'DOMESTIC_HOT_WATER').system.tank.productionType).toBe(0)
    const { preflight } = compileDeclaration(saved, climate)
    expect(preflight.dh.status).toBe('ready')
    expect(preflight.thc.status).toBe('ready')
  })

  it('balances the cylinder and electricity for each month and year with and without the element', async () => {
    const indicators = ['dh', 'finalEnergy', 'cep', 'cepNr']
    for (const input of [exampleFloorCet(), withElement()]) {
      const baseOnly = input.installation.domesticHotWater.backup === 'NONE'
      const report = await simulate(compile(input, climate), { indicators })
      for (const name of indicators) expect(report[name].status).toBe('computed')
      const { annual, monthly } = report.finalEnergy.detail
      expect(monthly).toHaveLength(12)
      expect(annual.heatingOnlyAirWater.consumed).toBeGreaterThan(0)
      expect(annual.thermodynamicWaterHeater.chargingHours).toBeGreaterThan(0)
      expect(annual.thermodynamicWaterHeater.consumed).toBeGreaterThan(0)
      for (const period of [...monthly, annual]) {
        const { electricity, thermodynamicWaterHeater: cet, integratedTankBackup: element, tankCharge: tank } = period
        if (baseOnly) expect(element).toBeUndefined()
        else expect(element).toBeDefined()
        expect(cet.consumed).toBeCloseTo(cet.compressor + cet.cycling + cet.auxiliary, 6)
        expect(electricity.consumed.ecs).toBeCloseTo(cet.consumed + (baseOnly ? 0 : element.consumed), 6)
        expect(electricity.totalImported).toBeCloseTo(electricity.totalConsumed, 6)
        expect(tank.suppliedCharge).toBeCloseTo(cet.suppliedCharge + (baseOnly ? 0 : element.supplied), 6)
        // §9.9.3. Storage change, delivered draw, signed standing loss and the temperature cap close the charge.
        expect(tank.suppliedCharge).toBeCloseTo(
          tank.storedEnergyChange + tank.deliveredDraw + tank.signedStandingLoss + tank.capSink, 5)
      }
      expect(report.finalEnergy.value).toBeCloseTo(annual.electricity.totalImported / 1000, 8)
      // Annexe II §5.2.2, Table 11. The synthetic house has 76 m² of reference floor area.
      const expected = 2.3 * (report.finalEnergy.value / 76 + report.cep.detail.coolingForfait.finalKwhPerM2)
      expect(report.cep.value).toBeCloseTo(expected, 8)
      expect(report.cepNr.value).toBeCloseTo(expected, 8)
    }
  }, 90000)

  it('runs the element at night only when its programme says so (Eq. 1811)', async () => {
    const input = withElement()
    input.installation.domesticHotWater.backup.programming = 'NIGHT_ONLY'
    const report = await simulate(compile(input, climate), { indicators: ['finalEnergy'], hours: 'all' })
    const clock = new Set(report.hours.energy.filter(({ storage }) => storage.backupChargeWh > 0).map(({ hour }) => hour % 24))
    expect(clock.size).toBeGreaterThan(0)
    // Legal hours 24 and 1 to 4 start at 23 to 3 in winter and at 22 to 2 in summer, on the clock without summer time.
    for (const start of clock) expect([22, 23, 0, 1, 2, 3]).toContain(start)
  }, 60000)
})
