import { describe, expect, it } from 'vitest'
import { compile, exampleFloorCet, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const sum = (hours, key) => hours.reduce((total, row) => total + row.airWater[key], 0)

async function observe(input, hours) {
  const model = compile(input, teachingClimate(siteOf(input)))
  const report = await simulate(model, { indicators: ['finalEnergy'], hours })
  expect(report.finalEnergy.status).toBe('computed')
  return { rows: report.hours.energy, ...report.finalEnergy.detail }
}

function checkHeatPumpYear(rows, mode, count) {
  expect(rows.length).toBe(8760)
  expect(rows.every(row => row.airWater?.mode === mode && row.airWater.identicalMachines === count)).toBe(true)
  let maxError = 0
  for (const row of rows) {
    const hp = row.airWater
    // Annexe III §8.23.3.7.2–4. The capacity applies per machine. Rdim scales group Wh once.
    const available = row.heatingAuthorized && !hp.outsideLimits ? hp.assignedFraction : 0
    const powerW = hp.fullLoadCop * hp.fullLoadAbsorbedW
    const heatWh = Math.min(row.services.heating.requestedWh, count * powerW * available)
    maxError = Math.max(maxError,
      Math.abs(hp.fullLoadSuppliedW - powerW),
      Math.abs(hp.availableFraction - available),
      Math.abs(hp.availableW - powerW * available),
      Math.abs(hp.requestedWh - row.services.heating.requestedWh),
      Math.abs(hp.suppliedWh - heatWh),
      Math.abs(hp.remainingWh - (hp.requestedWh - heatWh)),
      Math.abs(hp.loadingRatio * count * hp.availableW - heatWh),
      Math.abs(hp.compressorWh + hp.cyclingWh + hp.auxiliaryWh - hp.consumedWh),
      Math.abs(hp.sourceExchangeWh - Math.min(0, hp.compressorWh + hp.cyclingWh - heatWh)),
      // Table 99, p. 592: water that does not flow is at 20 °C for the heat pump.
      Math.abs(hp.networkMeanC - (hp.effectiveFlowM3PerHour > 0 ? (hp.departureC + hp.returnC) / 2 : 20)))
    if (heatWh > 0) maxError = Math.max(maxError, Math.abs(hp.effectiveCop * hp.consumedWh - heatWh))
  }
  expect(maxError).toBeLessThan(1e-8)
  expect(rows.every(({ airWater: hp, heatingAuthorized }) => hp.authorized === heatingAuthorized &&
    (hp.suppliedWh === 0) === (hp.effectiveCop === null))).toBe(true)
}

describe('outdoor-air/water space heating before backup', () => {
  it('distinguishes ECS-first dispatch, operating limits, auxiliary power and the last cascade remainder', async () => {
    const input = exampleHouse('air-water')
    input.installation.hp.heating.limits = { selector: 'EITHER', minimumOutdoorAirC: 1, maximumDepartureWaterC: 40 }
    input.installation.heatingBackup = {
      nominalPowerW: 6500, heatingPriority: { heatPump: 1, backup: 2 },
      source: 'Synthetic 6.5 kW Joule backup behind the shared machine', basis: 'REFERENCE_EQUIPMENT'
    }
    const { rows, annual, monthly } = await observe(input, 'all')
    checkHeatPumpYear(rows, 'SHARED', 1)
    expect(rows.every(({ airWater: hp, outdoorC }) => hp.outsideLimits === (outdoorC < 1 || hp.operatingWaterC > 40)
      && hp.assignedFraction === (hp.authorized ? 1 - hp.ecsRuntimeFraction : 0))).toBe(true)
    // The limit check uses generation θaval. At 42.5/37.5 °C the mean equals the threshold and passes.
    const running = rows.find(({ airWater: hp }) => hp.suppliedWh > 0 && hp.departureC === 42.5)
    expect(running.airWater).toMatchObject({
      flowControl: 'CONSTANT_INTERMITTENT', compressor: 'ON_OFF', emitterTypology: 2,
      requiredFlowM3PerHour: 0.8, effectiveFlowM3PerHour: 0.8, returnC: 37.5, operatingWaterC: 40,
      limits: input.installation.hp.heating.limits, outsideLimits: false
    })
    const blocked = rows.find(({ airWater: hp, services }) =>
      hp.authorized && hp.outsideLimits && hp.assignedFraction > 0 && services.heating.suppliedWh > 0)
    expect(blocked.airWater.availableW).toBe(0)
    expect(blocked.airWater.remainingWh).toBeGreaterThan(blocked.services.heating.remainingWh)
    // §8.23.3.6.1 and Eqs. 1324–25. Available thermal power can vanish while idle power is still booked.
    expect(blocked.airWater.auxiliaryWh).toBeCloseTo(0.02 * 1750 * blocked.airWater.assignedFraction, 9)

    const partial = rows.find(({ airWater: hp }) => hp.ecsRuntimeFraction > 0 && hp.suppliedWh > 0).airWater
    // Eqs. 1300–03 and the shared part-hour interpretation. Scale compressor and cycling once.
    const expectedCompressor = (partial.fullLoadAbsorbedW - 35) * partial.loadingRatio * partial.assignedFraction
    expect(partial.compressorWh).toBeCloseTo(expectedCompressor, 8)
    expect(partial.cyclingWh).toBeCloseTo(expectedCompressor * 0.5 * (1 - partial.loadingRatio) / 19, 8)
    expect(partial.auxiliaryWh).toBeCloseTo(35, 9)
    expect(partial.compressorRuntimeFraction).toBeCloseTo(partial.assignedFraction * partial.loadingRatio, 10)
    for (const period of [...monthly, annual]) {
      const hours = rows.slice(period.startHour - 1, period.endHour)
      expect(sum(hours, 'suppliedWh') + period.heatingBackup.supplied).toBeCloseTo(period.services.heating.suppliedEnergy, 6)
      expect(sum(hours, 'consumedWh') + period.heatingBackup.consumed).toBeCloseTo(period.electricity.consumed.heating, 6)
    }
    const other = rows.find(row => row !== running).airWater
    running.airWater.limits.minimumOutdoorAirC = -20
    expect(other.limits.minimumOutdoorAirC).toBe(1)
    expect(input.installation.hp.heating.limits.minimumOutdoorAirC).toBe(1)
  }, 90000)

  it('traces actual variable flow and modulation for two heating-only machines alongside an independent CET', async () => {
    const input = exampleFloorCet()
    Object.assign(input.installation.heatingGenerator, {
      identicalMachines: 2, source: 'Synthetic pair of 5 kW variable-speed units',
      compressor: { kind: 'VARIABLE', emitterTypology: { kind: 'SOURCE_HEATING_EMITTER_TYPOLOGY' },
        continuous: { status: 'SOURCE_DEFAULT' } },
      limits: { selector: 'NONE', minimumOutdoorAirC: 15, maximumDepartureWaterC: 25 }
    })
    Object.assign(input.installation.hydraulic, { flowControl: 'VARIABLE', residualFlowM3PerHour: 0.1 })
    const { rows, annual, monthly } = await observe(input, 'all')
    checkHeatPumpYear(rows, 'HEATING_ONLY', 2)
    expect(rows.every(({ airWater: hp }) => hp.assignedFraction === 1 && !('ecsRuntimeFraction' in hp) &&
      hp.flowControl === 'VARIABLE' && hp.emitterTypology === 1 && !hp.outsideLimits)).toBe(true)
    expect(rows[0].airWater.limits).toStrictEqual({ selector: 'NONE' })
    expect(rows.some(({ airWater: hp, storage }) => storage.suppliedChargeWh > 0 && hp.availableFraction === 1)).toBe(true)
    expect(rows.some(({ airWater: hp }) => hp.requiredFlowM3PerHour > 0 && hp.effectiveFlowM3PerHour === 0.1)).toBe(true)
    expect(rows.some(({ airWater: hp }) => hp.waterTemperatureSource === 'NETWORK_MEAN' && hp.suppliedWh > 0)).toBe(true)
    let maxError = 0
    for (const { airWater: hp, heatingNeed } of rows) {
      // §8.7 Table 95 and Eq. 855. Each declared emitter drop is 5 K, water density is 998 kg/m³.
      const required = heatingNeed.emitterRequestWh / (998 * 1.163 * 5)
      const effective = required > 0 ? Math.max(required, 0.1) : 0
      maxError = Math.max(maxError,
        Math.abs(hp.requiredFlowM3PerHour - required),
        Math.abs(hp.effectiveFlowM3PerHour - effective),
        Math.abs((hp.departureC - hp.returnC) * 998 * 1.163 * effective - heatingNeed.emitterRequestWh),
        Math.abs(hp.compressorRuntimeFraction - Math.min(1, hp.loadingRatio / 0.4) * hp.availableFraction))
      if (hp.waterTemperatureSource === 'NETWORK_MEAN') maxError = Math.max(maxError, Math.abs(hp.operatingWaterC - hp.networkMeanC))
    }
    expect(maxError).toBeLessThan(1e-8)
    for (const period of [...monthly, annual]) {
      const hours = rows.slice(period.startHour - 1, period.endHour)
      for (const field of ['supplied', 'compressor', 'cycling', 'auxiliary', 'consumed']) {
        expect(sum(hours, field + 'Wh')).toBeCloseTo(period.heatingOnlyAirWater[field], 6)
      }
    }
  }, 90000)

  it('omits the heating pump observation for an air/air unit even with an outdoor-air heat pump cylinder', async () => {
    const { rows } = await observe(exampleHouse('air-air'), [0, 743, 744, 8759])
    expect(rows.map(row => row.hour)).toEqual([0, 743, 744, 8759])
    expect(rows.every(row => !Object.hasOwn(row, 'airWater') && row.storage.kind === 'THERMODYNAMIC_WATER_HEATER')).toBe(true)
  }, 90000)
})
