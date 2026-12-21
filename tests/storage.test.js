import { describe, expect, it } from 'vitest'
import { compile, exampleFloorPv, exampleGasWater, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { recordEnergyHour } from '../dist/method/simulation/energy-hour.js'

const periodFields = {
  controllerRequestWh: 'controllerRequest',
  suppliedChargeWh: 'suppliedCharge',
  unservedChargeWh: 'unservedChargeDiagnostic',
  deliveredDrawWh: 'deliveredDraw',
  signedStandingLossWh: 'signedStandingLoss',
  capSinkWh: 'capSink',
  storedEnergyChangeWh: 'storedEnergyChange'
}

const sum = (rows, key) => rows.reduce((total, row) => total + row.storage[key], 0)

async function evaluate(house, hours) {
  const model = compile(house, teachingClimate(siteOf(house)))
  const report = await simulate(model, { indicators: ['finalEnergy'], hours })
  expect(report.finalEnergy.status).toBe('computed')
  return { rows: report.hours.energy, ...report.finalEnergy.detail }
}

describe('hourly domestic hot-water storage', () => {
  it.each([
    ['DIRECT_JOULE', () => exampleHouse('electric'), false],
    ['THERMODYNAMIC_WATER_HEATER', exampleFloorPv, true],
    ['SHARED_HEAT_PUMP', () => exampleHouse('air-water'), false]
  ])('reconciles all four zone temperatures and each monthly and annual balance for %s',
    async (kind, example, hasElement) => {
      const { annual, monthly, rows } = await evaluate(example(), 'all')
      expect(rows.length).toBe(8760)
      expect(monthly).toHaveLength(12)
      expect(rows.every(row => row.storage?.kind === kind)).toBe(true)
      expect(rows.every(({ storage }) => Object.hasOwn(storage, 'backupChargeWh') === hasElement &&
        Object.hasOwn(storage, 'backupControlActive') === hasElement)).toBe(true)
      expect(rows.some(({ storage }) => storage.baseChargeWh > 0)).toBe(true)
      expect(rows.some(({ storage }) => storage.deliveredDrawWh === 0 && storage.suppliedChargeWh > 0)).toBe(true)
      expect(rows.every(({ storage }) => storage.baseChargeWh === 0 || storage.baseControlActive)).toBe(true)
      if (hasElement) {
        expect(rows.some(({ storage }) => storage.backupChargeWh > 0)).toBe(true)
        expect(rows.every(({ storage }) => storage.backupChargeWh === 0 || storage.backupControlActive)).toBe(true)
      }

      // Annexe III §9.9.3.1, Table 282 and §9.9.3.2.1. All three examples have four 50 L zones
      // (the cylinder element heats half of its 200 L tank). All zones initially contain water at 50 °C.
      let previousC = [50, 50, 50, 50]
      let maxErrorWh = 0
      for (const row of rows) {
        const s = row.storage
        const changeWh = s.zoneTemperaturesC.reduce((total, c, zone) =>
          total + (c - previousC[zone]) * 50 * 1.163, 0)
        const sumInputsWh = s.baseChargeWh + (hasElement ? s.backupChargeWh : 0)
        const balanceWh = changeWh - sumInputsWh + s.deliveredDrawWh + s.signedStandingLossWh + s.capSinkWh
        maxErrorWh = Math.max(maxErrorWh, Math.abs(s.conservationResidualWh), Math.abs(balanceWh),
          Math.abs(s.storedEnergyChangeWh - changeWh), Math.abs(s.suppliedChargeWh - sumInputsWh),
          Math.abs(s.controllerRequestWh - sumInputsWh - s.unservedChargeWh),
          Math.abs(row.services.ecs.suppliedWh - s.deliveredDrawWh))
        previousC = s.zoneTemperaturesC
      }
      expect(maxErrorWh).toBeLessThan(1e-7)
      for (const period of [...monthly, annual]) {
        const hours = rows.slice(period.startHour - 1, period.endHour)
        expect(hours.length).toBe(period.hours)
        for (const [field, key] of Object.entries(periodFields)) {
          expect(sum(hours, field)).toBeCloseTo(period.tankCharge[key], 6)
        }
        if (hasElement) expect(sum(hours, 'backupChargeWh')).toBeCloseTo(period.integratedTankBackup.supplied, 6)
        else expect(period.integratedTankBackup).toBeUndefined()
        if (kind === 'THERMODYNAMIC_WATER_HEATER') {
          expect(sum(hours, 'baseChargeWh')).toBeCloseTo(period.thermodynamicWaterHeater.suppliedCharge, 6)
        }
        if (kind === 'DIRECT_JOULE') expect(sum(hours, 'baseChargeWh')).toBeCloseTo(period.electricity.consumed.ecs, 6)
      }
    }, 90000)

  it('omits storage entirely for instantaneous hot water at the selected hours', async () => {
    const { rows, annual } = await evaluate(exampleGasWater(), [0, 743, 744, 8759])
    expect(rows.map(row => row.hour)).toEqual([0, 743, 744, 8759])
    expect(rows.every(row => !Object.hasOwn(row, 'storage'))).toBe(true)
    expect(annual.tankCharge).toBeUndefined()
  }, 90000)

  it('detaches the checkpoint and preserves measured signs, cap and native residual without recomputing them', () => {
    const charge = { controllerRequest: 520, suppliedCharge: 500, unservedChargeDiagnostic: 20,
      deliveredDraw: 70, signedStandingLoss: -4, capSink: 9, storedEnergyChange: 425 }
    const service = { freshDemand: 70, requestedEnergy: 70, suppliedEnergy: 70, remainingEnergy: 0 }
    const row = {
      endHour: 1, month: 1, thermal: { air: 293.15, resolution: 292.15, mass: 291.15 },
      operativeTemperature: 292.65, humidity: 0.006, effectiveHeatingAuthorized: true,
      heatingNeed: { usefulRoomWh: 70, floorBackLossWh: 0, emitterRequestWh: 70 },
      services: { heating: service, ecs: service }, ecsWaterDemand: 60, ecsPipeLoss: 10,
      electricity: { heating: 70, ecs: 150 }, shared: {}, tankCharge: charge,
      integratedTankBackup: { supplied: 40 }
    }
    const temperatures = [303.15, 313.15, 323.15, 328.15]
    const tank = { suppliedBaseHeat: 460, conservationResidual: 1e-12,
      checkpoint: { temperatures }, integratedBackup: { controller: { active: true } } }
    const executed = { ambient: 293.15, plan: { controller: { active: true } }, tank }
    const retained = []
    let seen
    recordEnergyHour({ retainHourly: true, onHour(hour) { seen = hour.storage } },
      retained, row, 0, { correctedHeatingSetpoint: 294.15 }, executed)
    expect(seen).toMatchObject({
      kind: 'SHARED_HEAT_PUMP', baseChargeWh: 460, backupChargeWh: 40, suppliedChargeWh: 500,
      signedStandingLossWh: -4, capSinkWh: 9, storedEnergyChangeWh: 425, conservationResidualWh: 1e-12,
      baseControlActive: true, backupControlActive: true, ambientC: 20, zoneTemperaturesC: [30, 40, 50, 55]
    })
    seen.zoneTemperaturesC[0] = 100
    seen.suppliedChargeWh = 0
    expect(temperatures[0]).toBe(303.15)
    expect(retained[0].tankCharge.suppliedCharge).toBe(500)
    temperatures[3] = 300
    expect(seen.zoneTemperaturesC[3]).toBe(55)
  })
})
