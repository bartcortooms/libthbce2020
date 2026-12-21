import { describe, expect, it } from 'vitest'
import { recordEnergyHour } from '../dist/method/simulation/energy-hour.js'
import { calculateBuildingSelfConsumptionHour } from '../dist/method/simulation/photovoltaic-self-consumption.js'

// A single ledger entry at a month boundary, independent of any weather file.
function januaryEnd() {
  return {
    endHour: 744, month: 1,
    thermal: { air: 293.15, resolution: 292.15, mass: 291.15 },
    operativeTemperature: 292.65, humidity: 0.006, effectiveHeatingAuthorized: true,
    heatingNeed: { usefulRoomWh: 275, floorBackLossWh: 15, emitterRequestWh: 290 },
    services: {
      heating: { freshDemand: 300, requestedEnergy: 350, suppliedEnergy: 320, remainingEnergy: 30 },
      ecs: { freshDemand: 90, requestedEnergy: 90, suppliedEnergy: 90, remainingEnergy: 0 }
    },
    ecsWaterDemand: 78, ecsPipeLoss: 12,
    electricity: {
      heating: 210, cooling: 0, ecs: 90, lighting: 45,
      ventilationAuxiliary: 15, distributionAuxiliary: 40, occupantMobility: 0
    }
  }
}

const heating = { correctedHeatingSetpoint: 294.15 }

describe('physical Th-C hour ledger', () => {
  it('separates room need, fresh request, backlog, delivery and closing shortfall', () => {
    const row = januaryEnd()
    const rich = []
    const compact = []
    recordEnergyHour({ retainHourly: false, onHour: hour => compact.push(hour) }, rich, row, -2, heating)
    expect(rich).toHaveLength(0)
    expect(compact).toHaveLength(1)
    const hour = compact[0]
    expect(hour).toMatchObject({
      hour: 743, month: 1, outdoorC: -2,
      end: { airC: 20, surfaceC: 19, massC: 18, operativeC: 19.5 },
      humidityKgPerKg: 0.006, heatingAuthorized: true, heatingTargetC: 21,
      usefulHeatingWh: 275, coolingAuthorized: null,
      ecsWaterWh: 78, ecsPipeLossWh: 12
    })
    expect(hour.services).toEqual({
      heating: { freshWh: 300, requestedWh: 350, suppliedWh: 320, remainingWh: 30 },
      ecs: { freshWh: 90, requestedWh: 90, suppliedWh: 90, remainingWh: 0 }
    })
    expect(hour.importedWh).toEqual(row.electricity)
    expect(hour.photovoltaic).toBeUndefined()
    hour.electricityWh.heating = 0
    expect(hour.importedWh.heating).toBe(210)
    expect(row.electricity.heating).toBe(210)
  })

  it('keeps the original executed ledger isolated even if the observer mutates its copy', () => {
    const row = januaryEnd()
    row.sharedGas = { consumed: { heating: 360, ecs: 110 } }
    const rich = []
    let seen
    recordEnergyHour({ retainHourly: true, onHour(hour) {
      seen = hour
      hour.end.massC = 0
      hour.heatingNeed.emitterRequestWh = 0
      hour.services.heating.suppliedWh = 0
      hour.electricityWh.lighting = 0
      hour.importedWh.ecs = 0
      hour.gasWh.heating = 0
    } }, rich, row, 0, heating)
    expect(seen).toMatchObject({ gasWh: { heating: 0, ecs: 110 } })
    expect(rich).toEqual([{ ...januaryEnd(), sharedGas: { consumed: { heating: 360, ecs: 110 } } }])
    recordEnergyHour(undefined, rich, row, 0, heating)
    expect(rich).toHaveLength(2)
    recordEnergyHour({ retainHourly: false }, rich, row, 0, heating)
    expect(rich).toHaveLength(2)
  })

  it.each([
    ['gas', 'gasWh', { heating: 411 }],
    ['standaloneGas', 'gasWh', { ecs: 57 }],
    ['wood', 'woodWh', { heating: 212 }]
  ])('preserves %s fuel ownership without inventing unused posts', (key, post, consumed) => {
    const row = { ...januaryEnd(), [key]: { consumed } }
    const compact = []
    recordEnergyHour({ retainHourly: false, onHour: hour => compact.push(hour) }, [], row, 5, heating)
    expect(compact[0][post]).toStrictEqual(consumed)
    expect(compact[0][post]).not.toBe(consumed)
  })

  it.each([
    [250, 250, 0, 50, 105],
    [700, 500, 200, 0, 0]
  ])('projects %i Wh of PV after the shared allocation to 400 Wh regulated and 100 Wh household load',
    (production, selfConsumedWh, exportedWh, importedHouseholdWh, coolingImport) => {
      const row = januaryEnd()
      row.endHour = 8760
      row.month = 12
      row.effectiveHeatingAuthorized = false
      row.heatingNeed = { usefulRoomWh: 0, floorBackLossWh: 0, emitterRequestWh: 0 }
      row.services.heating = { freshDemand: 0, requestedEnergy: 0, suppliedEnergy: 0, remainingEnergy: 0 }
      row.electricity = { ...row.electricity, heating: 0, cooling: 210 }
      row.cooling = {
        effectiveCoolingAuthorized: true, correctedCoolingSetpointC: 26.5,
        freshDemand: 800, requested: 820, supplied: 810, remaining: 10
      }
      row.photovoltaic = calculateBuildingSelfConsumptionHour({
        endHour: row.endHour, consumed: row.electricity, householdAppliances: 100, production
      })
      const compact = []
      recordEnergyHour({ retainHourly: false, onHour: hour => compact.push(hour) }, [], row, 31, heating)
      expect(compact[0]).toMatchObject({
        hour: 8759, month: 12, coolingAuthorized: true, coolingTargetC: 26.5,
        services: { cooling: { freshWh: 800, requestedWh: 820, suppliedWh: 810, remainingWh: 10 } },
        electricityWh: { cooling: 210 }, importedWh: { cooling: coolingImport },
        photovoltaic: { productionWh: production, selfConsumedWh, exportedWh, householdWh: 100, importedHouseholdWh }
      })
      compact[0].importedWh.cooling = 9999
      expect(row.photovoltaic.imported.cooling).toBe(coolingImport)
    })
})
