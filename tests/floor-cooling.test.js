import { describe, expect, it } from 'vitest'
import { compile, declaration, exampleFloorCooling, simulate, siteOf, teachingClimate, tryCompile } from 'libthbce2020'

const climate = teachingClimate(siteOf(exampleFloorCooling()))

describe('shared floor heating and hot water with an independent split', () => {
  it('binds heating and hot water to one machine and cooling to a distinct generation', () => {
    const model = compile(exampleFloorCooling(), climate)
    expect(model.preflight.thc.status).toBe('ready')
    expect(model.preflight.dh.status).toBe('ready')
    const { installation, building, cep } = declaration(model)
    const { components, services } = installation
    const hp = components.find(component => component.id === services.HEATING)
    const split = components.find(component => component.id === services.COOLING)
    expect(services.DOMESTIC_HOT_WATER).toBe(hp.id)
    expect(hp.kind).toBe('SHARED_AIR_WATER_HEAT_PUMP')
    expect(hp.emitter.kind).toBe('SINGLE_HYDRONIC_UNDERFLOOR')
    expect(hp.hydraulic.function).toBe('HEATING')
    expect(hp.distribution).toBe('DECLARED_TYPE1_UNDERFLOOR_HYDRAULIC')
    // Th-Bat Table 62 applies the upward film to the integrated heating slab.
    const floor = cep.thermalInputRoute.groundFloorUe[0]
    expect(floor.slab.surfaceConditions.heatFlow).toBe('UPWARD')
    expect(hp.emitter.integratedFloorId).toBe(floor.floorId)
    expect(split.kind).toBe('INDEPENDENT_AIR_TO_AIR_COOLER')
    expect(split.cooling.distribution).toBe('FICTITIOUS_LOSSLESS_ID_TYPE_0')
    expect(split.generator.groupId).toBe(hp.system.heatPump.groupId)
    expect(split.generator.generatorId).not.toBe(hp.system.heatPump.generatorId)
    expect(split.generator.generationId).not.toBe(hp.system.heatPump.generationId)
    expect(building.zones[0].isCooled).toBe(true)
  })

  it.each([
    ['scenario.deviations', house => { delete house.installation.cooling }],
    ['scenario.actualEquipment.cooling', house => { house.scenario.actualEquipment.cooling = 'NONE' }],
    ['installation.cooling.programming', house => { delete house.installation.cooling.programming }],
    ['installation.cooling.generator.kind', house => { house.installation.cooling.generator.kind = 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE' }],
    ['installation.cooling.generator.generatorId', house => { house.installation.cooling.generator.generatorId = 'hp' }],
    ['installation.cooling.emitter.servedAreasM2', house => { house.installation.cooling.emitter.servedAreasM2 = [50] }],
    ['installation.cooling.emitter.localFans', house => { house.installation.cooling.emitter.localFans = 'INSTALLED' }],
    ['envelope.slab.physicalElection', house => {
      house.envelope.slab.physicalElection = { kind: 'ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB', source: 'Test conflict' }
    }]
  ])('refuses a missing or conflicting declaration at %s', (path, edit) => {
    const input = exampleFloorCooling()
    edit(input)
    const result = tryCompile(input, climate)
    expect(result.status).toBe('invalid')
    expect(result.issues.map(issue => issue.path)).toContain(path)
  })

  it('disables the split for DH and accounts for its actual electricity without a Cep cooling allowance', async () => {
    const twin = exampleFloorCooling()
    delete twin.installation.cooling
    twin.scenario.actualEquipment.cooling = 'NONE'
    const uncooled = await simulate(compile(twin, climate), { indicators: ['dh'] })
    const model = compile(exampleFloorCooling(), climate)
    const report = await simulate(model, {
      indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'], hours: 'all'
    })
    for (const result of [uncooled.dh, report.dh, report.finalEnergy, report.cep, report.cepNr]) {
      if (result.status !== 'computed') throw new Error(JSON.stringify(result).slice(0, 500))
    }

    // Annexe III §13.5.3.1 disables only the installed cooling service.
    const { actual, effective } = report.dh.detail.coolingContext
    expect(actual.installation.kind).toBe('INDEPENDENT_COOLING_ONLY')
    expect(effective.airConditioning).toBe('DISABLED')
    expect(effective.coolingAuthorized).toBe(false)
    expect(report.dh.value).toBe(uncooled.dh.value)
    // AMB-088: both have the cooling season of eqs. 87 to 90, from day 183 at the latest to day 245, and nothing is cooled in it.
    expect(report.hours.comfort.slice(183 * 24, 245 * 24).every(hour => hour.season === 'summer')).toBe(true)
    // Eqs. 796 and 811. The same heating slab remains active after the Th-D cooling reset.
    const winter = report.hours.comfort.find(hour => hour.usefulHeatingW > 0)
    expect(winter).toBeDefined()
    expect(winter.emitterRequestWh).toBeCloseTo(winter.usefulHeatingW / (1 - 0.25 * model.derived.slabUe), 7)

    const { annual, monthly } = report.finalEnergy.detail
    const rows = report.hours.energy
    expect(rows.length).toBe(8760)
    // Eqs. 87 and 840–842. The effective authorisation is frozen over a UTC day.
    expect(rows.slice(0, 168).every(hour => hour.coolingAuthorized === false)).toBe(true)
    expect(rows.every(hour => hour.coolingAuthorized === rows[hour.hour - hour.hour % 24].coolingAuthorized)).toBe(true)
    expect(rows.every(hour => hour.coolingAuthorized || hour.services.cooling.suppliedWh === 0)).toBe(true)
    // §8.1.3.3.2 selects at most one equivalent room emitter each hour.
    expect(rows.every(hour => hour.usefulHeatingWh === 0 || hour.services.cooling.freshWh === 0)).toBe(true)
    expect(annual.electricity.consumed.heating).toBeGreaterThan(0)
    expect(annual.electricity.consumed.distributionAuxiliary).toBeGreaterThan(0)
    expect(annual.electricity.consumed.ecs).toBeGreaterThan(0)
    expect(annual.cooling.supplied).toBeGreaterThan(0)
    expect(annual.cooling.consumed).toBeGreaterThan(0)
    expect(rows.reduce((total, row) => total + row.importedWh.cooling, 0)).toBeCloseTo(annual.cooling.consumed, 6)
    // Eqs. 1015 and 1028 carry the closing stock, counted once at each boundary.
    for (const period of [...monthly, annual]) {
      const { freshDemand, supplied, openingRemainder, closingRemainder } = period.cooling
      expect(openingRemainder + freshDemand - supplied).toBeCloseTo(closingRemainder, 6)
    }
    // §13.3.3 and Annexe II Table 11 for this all-electric 76 m² dwelling.
    for (const result of [report.cep, report.cepNr]) {
      expect(result.detail.coolingForfait.status).toBe('NOT_APPLICABLE_CLIMATISE')
      expect(result.value).toBeCloseTo(2.3 * report.finalEnergy.value / 76, 8)
    }
  }, 90000)
})
