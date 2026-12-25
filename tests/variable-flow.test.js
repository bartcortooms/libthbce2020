import { describe, expect, it } from 'vitest'
import {
  compile, exampleFloorCet, exampleHouse, exampleVariableFlow, indicators, simulate, siteOf, teachingClimate, tryCompile
} from 'libthbce2020'
import { calculateHydronicRadiatorHydraulicHour as radiatorHour } from '../dist/method/core/thermal-model/underfloor-hydraulic-hour.js'

const climate = teachingClimate(siteOf(exampleHouse('electric')))
function radiators(minimum) {
  return {
    ...exampleVariableFlow().installation.hydraulic,
    groupId: 'room', groupCircuitId: 'circuit', generationId: 'generation', intergroupId: 'node',
    nominalFlowM3PerHour: 1, nominalEmitterDropK: 4, residualFlowM3PerHour: minimum,
    temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 40 }
  }
}
const hour = {
  groupId: 'room', meanIndoorAirC: 19, outdoorAirC: 2,
  unheatedBufferFactor: 0.5, relaunch: false, emitterWaterRequest: 580.337
}

describe('minimum flow on a running heating circuit · Table 96 and Eqs 855–863', () => {
  it('lets demand determine the actual flow when the declared minimum is zero', () => {
    // 580.337 Wh / (998 kg/m³ × 1.163 Wh/(kg K) × 4 K × 1 h) = 0.125 m³/h
    const row = radiatorHour(radiators(0), hour)
    expect(row.requiredFlowM3PerHour).toBeCloseTo(0.125, 12)
    expect(row.effectiveFlowM3PerHour).toBe(row.requiredFlowM3PerHour)
    expect(row.emitterDropK).toBeCloseTo(4, 12)
    expect(row.returnC).toBeCloseTo(36, 12)
    expect(row.meanWaterC).toBeCloseTo(38, 12)
    expect(row.groupPumpElectricity).toBeCloseTo(6, 12) // 24 W × (1/8)^(2/3) × 1 h
  })

  it('uses a larger minimum at light load and keeps the requested quantity distinct', () => {
    const row = radiatorHour(radiators(0.5), hour)
    expect(row.requiredFlowM3PerHour).toBeCloseTo(0.125, 12)
    expect(row.effectiveFlowM3PerHour).toBe(0.5)
    expect(row.returnC).toBeCloseTo(39, 12)
    expect(row.groupPumpElectricity).toBeCloseTo(24 * 0.5 ** (2 / 3), 12)
  })

  it.each([0, 0.5])('turns off even with a declared minimum of %s', minimum => {
    const row = radiatorHour(radiators(minimum), { ...hour, emitterWaterRequest: 0 })
    expect(row.operating).toBe(false)
    expect(row.effectiveFlowM3PerHour).toBe(0)
    expect(row.groupPumpElectricity).toBe(0)
    expect(row.departureC).toBe(19)
    expect(row.returnC).toBe(19)
    expect(row.generationFreshRequest).toBe(0)
  })

  it('takes the mean room temperature of the hour in mild weather and around pipes outside the heated rooms (AMB-161)', () => {
    const circuit = radiators(0)
    circuit.temperatureControl = { kind: 'OUTDOOR_MODULATED', designDepartureC: 40, minimumDepartureC: 20, baseOutdoorC: -10, limitOutdoorC: 18 }
    const mild = radiatorHour(circuit, { ...hour, outdoorAirC: 18 })
    // Eq. 861: 19 °C in the rooms + 4 K across the radiators = 23 °C, above the minimum of 20 °C.
    expect(mild.departureC).toBeCloseTo(23, 12)
    expect(mild.meanWaterC).toBeCloseTo(21, 12)
    // Eq. 876 with b = 0.5: 0.5 × 18 °C outdoors + 0.5 × 19 °C in the rooms.
    expect(mild.bufferAirC).toBeCloseTo(18.5, 12)
    // The branch for colder weather gives the same temperature at the limit.
    expect(radiatorHour(circuit, { ...hour, outdoorAirC: 18 - 1e-9 }).departureC).toBeCloseTo(23, 8)
  })

  it('fails before a positive request can divide by an underflowed flow', () => {
    expect(() => radiatorHour(radiators(0), { ...hour, emitterWaterRequest: Number.MIN_VALUE }))
      .toThrow(/Eq856 required flow.*underflow/)
  })

  it.each([undefined, null, -0.01, 1.01, NaN, Infinity])('rejects invalid residual flow %s at the hourly boundary', value => {
    expect(() => radiatorHour(radiators(value), hour)).toThrow(/residual flow/i)
  })

  it.each([exampleVariableFlow, exampleFloorCet])('treats a variable circuit on %s consistently at compile time', example => {
    const house = example()
    const circuit = house.installation.hydraulic
    circuit.flowControl = 'VARIABLE'
    circuit.residualFlowM3PerHour = 0
    expect(compile(house, climate).preflight.thc.status).toBe('ready')
    for (const minimum of [-1, circuit.nominalFlowM3PerHour + 0.1, null, undefined]) {
      if (minimum === undefined) delete circuit.residualFlowM3PerHour
      else circuit.residualFlowM3PerHour = minimum
      const result = tryCompile(house, climate)
      expect(result.status).toBe('invalid')
      expect(result.issues.some(entry => entry.path === 'installation.hydraulic.residualFlowM3PerHour')).toBe(true)
    }
    circuit.flowControl = 'CONSTANT_INTERMITTENT'
    circuit.residualFlowM3PerHour = 0
    expect(tryCompile(house, climate).status).toBe('invalid')
  })

  it('executes both seasonal models and accounts for the observed flow over the year', async () => {
    const house = exampleVariableFlow()
    const report = await simulate(compile(house, climate), { hours: 'all' })
    for (const key of indicators) expect(report[key].status).toBe('computed')
    const rows = report.hours.energy
    expect(rows.length).toBe(8760)
    expect(rows.some(hour => hour.heatingNeed.emitterRequestWh > 0)).toBe(true)
    expect(rows.some(hour => hour.heatingNeed.emitterRequestWh === 0)).toBe(true)
    expect(rows.every(({ heatingNeed: need, airWater: pump }) => {
      const flow = need.emitterRequestWh / (1160.674 * 5)
      return pump.flowControl === 'VARIABLE' && pump.requiredFlowM3PerHour === pump.effectiveFlowM3PerHour &&
        Math.abs(pump.effectiveFlowM3PerHour - flow) < 1e-10 &&
        Math.abs(pump.departureC - pump.returnC - (flow > 0 ? 5 : 0)) < 1e-8
    })).toBe(true)
  }, 30000)
})
