import { describe, expect, it } from 'vitest'
import { compile, declaration, exampleFloorPv, simulate, siteOf, teachingClimate, tryCompile } from 'libthbce2020'

const climate = teachingClimate(siteOf(exampleFloorPv()))
const posts = ['heating', 'cooling', 'ecs', 'lighting', 'ventilationAuxiliary', 'distributionAuxiliary', 'occupantMobility']
const sum = (rows, select) => rows.reduce((total, row) => total + select(row), 0)

describe('heating-only floor, separate heat pump water heater and roof PV', () => {
  it('places three independent components with one field at the building', () => {
    const model = compile(exampleFloorPv(), climate)
    expect(model.preflight.thc.status).toBe('ready')
    expect(model.preflight.dh.status).toBe('ready')
    const { components, services } = declaration(model).installation
    const owner = service => components.find(component => component.id === services[service])
    const heat = owner('HEATING')
    const water = owner('DOMESTIC_HOT_WATER')
    const pv = owner('LOCAL_PRODUCTION')
    expect(heat.kind).toBe('HEATING_ONLY_AIR_WATER_HEAT_PUMP')
    expect(heat.distribution).toBe('REAL_UNDERFLOOR_HYDRAULIC_TYPE_1')
    expect(water.kind).toBe('THERMODYNAMIC_WATER_HEATER')
    expect(water.system.generator.generationId).not.toBe(heat.installation.generator.generationId)
    expect(water.system.tank.productionType).toBe(1)
    expect(water.system.backup.nominalPowerW).toBe(1800)
    expect(pv.kind).toBe('BUILDING_PHOTOVOLTAIC')
    // Tableau 331 declares Pc per module. The compact input gives N × Pc in kWp.
    expect(pv.installation.fields).toHaveLength(1)
    expect(pv.installation.fields[0]).toMatchObject({ moduleCount: 8, peakPower: { valueW: 400, status: 'DECLARED' } })
    expect(services.COOLING).toBeUndefined()
    expect(services.CEILING_FANS).toBeUndefined()
  })

  it.each([
    ['photovoltaic.moduleCount', house => { house.photovoltaic.moduleCount = 0 }],
    ['photovoltaic.inverter.efficiency', house => { delete house.photovoltaic.inverter.efficiency }],
    ['photovoltaic.basis', house => { house.photovoltaic.basis = 'REFERENCE_EQUIPMENT' }],
    ['installation.domesticHotWater.backup', house => { delete house.installation.domesticHotWater.backup }],
    ['installation.cooling', house => { house.installation.cooling = {} }],
    ['installation.heatingBackup', house => { house.installation.heatingBackup = {} }]
  ])('refuses incomplete or conflicting data at %s', (path, change) => {
    const house = exampleFloorPv()
    change(house)
    const result = tryCompile(house, climate)
    expect(result.status).toBe('invalid')
    expect(result.issues.map(issue => issue.path)).toContain(path)
  })

  it('allocates each hour across all uses and reduces Cep only by the regulated share', async () => {
    const bare = exampleFloorPv()
    delete bare.photovoltaic
    const indicators = ['bbio', 'dh', 'finalEnergy', 'cep', 'cepNr']
    const baseline = await simulate(compile(bare, climate), { indicators })
    const report = await simulate(compile(exampleFloorPv(), climate), { indicators, hours: 'all' })
    for (const result of [baseline, report]) for (const name of indicators) {
      if (result[name].status !== 'computed') throw new Error(name + ' · ' + JSON.stringify(result[name]).slice(0, 500))
    }

    // Adding the field leaves every physical load and both independent heat pumps unchanged.
    const without = baseline.finalEnergy.detail.annual
    const { annual, monthly } = report.finalEnergy.detail
    expect(without.photovoltaic).toBeUndefined()
    expect(without.electricity.imported).toStrictEqual(without.electricity.consumed)
    expect(annual.electricity.consumed).toStrictEqual(without.electricity.consumed)
    for (const name of ['services', 'heatingOnlyAirWater', 'thermodynamicWaterHeater', 'tankCharge', 'integratedTankBackup']) {
      expect(annual[name]).toStrictEqual(without[name])
    }
    expect(annual.heatingOnlyAirWater.consumed).toBeGreaterThan(0)
    expect(annual.heatingOnlyAirWater.pump).toBeGreaterThan(0)
    expect(annual.thermodynamicWaterHeater.consumed).toBeGreaterThan(0)
    expect(annual.electricity.consumed.heating).toBeCloseTo(annual.heatingOnlyAirWater.consumed, 6)
    expect(annual.electricity.consumed.distributionAuxiliary).toBeCloseTo(annual.heatingOnlyAirWater.pump, 6)
    expect(annual.electricity.consumed.ecs).toBeCloseTo(
      annual.thermodynamicWaterHeater.consumed + annual.integratedTankBackup.consumed, 6)
    expect(report.bbio.value).toBe(baseline.bbio.value)
    expect(report.dh.value).toBe(baseline.dh.value)

    // Annexe III Eqs. 2519, 2527, 2529 and 2535. Independently compute the grid fraction from the deficit.
    const rows = report.hours.energy
    expect(rows.length).toBe(8760)
    let maximumErrorWh = 0
    let partialHours = 0
    for (const row of rows) {
      const { productionWh, selfConsumedWh, exportedWh, householdWh, importedHouseholdWh } = row.photovoltaic
      const demand = sum(posts, post => row.electricityWh[post]) + householdWh
      const deficit = Math.max(0, demand - productionWh)
      const gridFraction = demand > 0 ? deficit / demand : 1
      if (productionWh > 0 && deficit > 0 && householdWh > 0) partialHours++
      maximumErrorWh = Math.max(maximumErrorWh, Math.abs(selfConsumedWh - (demand - deficit)),
        Math.abs(productionWh - exportedWh - selfConsumedWh), Math.abs(importedHouseholdWh - gridFraction * householdWh),
        ...posts.map(post => Math.abs(row.importedWh[post] - gridFraction * row.electricityWh[post])))
    }
    expect(partialHours).toBeGreaterThan(0)
    expect(maximumErrorWh).toBeLessThan(1e-8)
    expect(monthly.length).toBe(12)
    for (const period of [...monthly, annual]) {
      const hours = rows.slice(period.startHour - 1, period.endHour)
      expect(hours.length).toBe(period.hours)
      const pv = period.photovoltaic
      for (const post of posts) expect(sum(hours, row => row.importedWh[post])).toBeCloseTo(period.electricity.imported[post], 6)
      expect(sum(hours, row => row.photovoltaic.productionWh)).toBeCloseTo(pv.production, 6)
      expect(sum(hours, row => row.photovoltaic.exportedWh)).toBeCloseTo(pv.exported, 6)
      expect(pv.selfConsumed).toBeCloseTo(pv.selfConsumedByRegulatoryPosts + pv.selfConsumedByHouseholdAppliances, 6)
      expect(pv.production).toBeCloseTo(pv.exported + pv.selfConsumed, 6)
      expect(pv.householdAppliancesConsumed - pv.householdAppliancesImported).toBeCloseTo(pv.selfConsumedByHouseholdAppliances, 6)
      expect(period.electricity.totalConsumed - period.electricity.totalImported).toBeCloseTo(pv.selfConsumedByRegulatoryPosts, 6)
    }

    const pv = annual.photovoltaic
    expect(pv.exported).toBeGreaterThan(0)
    expect(pv.selfConsumedByHouseholdAppliances).toBeGreaterThan(0)
    expect(pv.selfConsumedByRegulatoryPosts).toBeGreaterThan(0)
    expect(report.finalEnergy.value).toBeCloseTo(annual.electricity.totalImported / 1000, 8)
    const savedKWh = pv.selfConsumedByRegulatoryPosts / 1000
    expect(baseline.finalEnergy.value - report.finalEnergy.value).toBeCloseTo(savedKWh, 8)
    // Annexe II §5.2.2, Table 11. The uncooled annual allowance follows the physical hourly balance.
    const allowance = report.cep.detail.coolingForfait.finalKwhPerM2
    expect(allowance).toBe(baseline.cep.detail.coolingForfait.finalKwhPerM2)
    for (const metric of ['cep', 'cepNr']) {
      expect(report[metric].value).toBeCloseTo(2.3 * (report.finalEnergy.value / 76 + allowance), 8)
      expect(baseline[metric].value - report[metric].value).toBeCloseTo(2.3 * savedKWh / 76, 8)
    }
  }, 90000)
})
