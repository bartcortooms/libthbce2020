import { describe, expect, it } from 'vitest'
import { calculateGroupDhAnnual, createGroupDhAccumulator } from '../dist/method/indicators/dh/group-dh.js'
import { comfortMonth } from '../dist/monthly-comfort.js'
import { comfortHour } from '../dist/method/simulation/comfort-hour.js'

const group = { groupId: 'living', mode: 'TH_D' }

function operands(endHour, excess, zoneOccupied, adaptiveComfortPeriod) {
  return {
    endHour, operativeTemperature: 300.15 + excess, correctedComfortTemperature: 300.15,
    zoneOccupied, adaptiveComfortPeriod
  }
}

describe('Th-D group discomfort, Annexe III §13.5.3.7–8', () => {
  it('keeps exact ties out of positive episodes and chooses the earliest equal peaks and durations', () => {
    const year = createGroupDhAccumulator(group)
    const month = comfortMonth()
    // UTC indices 0–1 and 3–4 each contribute two consecutive hot hours.
    for (const [hour, excess] of [1, 2, 0, 2, 2, 9, 0.05].entries()) {
      const occupied = hour !== 5
      const contribution = year.add(operands(hour + 1, excess, occupied, true))
      month.add({ ...contribution, hour, legalHour: hour + 1, occupied, adaptiveComfortPeriod: true,
        correctedComfortC: 27, operativeC: 27 + excess })
    }
    const { dh, comfort } = month.finish()
    expect(dh).toBeCloseTo(7.05, 10)
    expect(comfort.occupiedAdaptiveHours).toBe(6)
    expect(comfort.hoursAtOrAboveComfort).toBe(6)
    expect(comfort.hoursAtOrAboveComfortPlusOneDegree).toBe(4)
    expect(comfort.hoursAtOrAboveComfortPlusTwoDegrees).toBe(3)
    expect(comfort.peak).toEqual({ hour: 1, legalHour: 2, operativeC: 29, correctedComfortC: 27, excessK: 2 })
    expect(comfort.longestEpisode).toEqual({ firstHour: 0, lastHour: 1, degreeHours: 3 })
  })

  it('counts exact thresholds inclusively and both occupancy and adaptive period as gates', () => {
    const year = createGroupDhAccumulator(group)
    // Excess, occupation, adaptive period, DH, N0, N1, N2.
    const cases = [
      [-1, true, true, 0, 0, 0, 0],
      [0, true, true, 0, 1, 0, 0],
      [0.5, true, true, 0.5, 1, 0, 0],
      [1, true, true, 1, 1, 1, 0],
      [2, true, true, 2, 1, 1, 1],
      [8, false, true, 0, 0, 0, 0],
      [9, true, false, 0, 0, 0, 0]
    ]
    const hourlyInputs = []
    for (const [index, [excess, occupied, adaptive, dh, n0, n1, n2]] of cases.entries()) {
      const hour = operands(index + 1, excess, occupied, adaptive)
      hourlyInputs.push(hour)
      const row = year.add(hour)
      expect(row).toEqual({
        degreeHours: dh,
        hoursAtOrAboveComfort: n0,
        hoursAtOrAboveComfortPlusOneDegree: n1,
        hoursAtOrAboveComfortPlusTwoDegrees: n2
      })
      // A caller can keep or mutate the returned row without affecting the running sum.
      row.degreeHours = 123
    }
    for (let h = cases.length + 1; h < 8760; h++) {
      const hour = operands(h, 0, false, false)
      hourlyInputs.push(hour)
      year.add(hour)
    }
    const last = operands(8760, 3, true, true)
    hourlyInputs.push(last)
    year.add(last)
    const expected = {
      ...group, degreeHours: 6.5,
      hoursAtOrAboveComfort: 5, hoursAtOrAboveComfortPlusOneDegree: 3,
      hoursAtOrAboveComfortPlusTwoDegrees: 2
    }
    expect(year.finish()).toEqual(expected)
    expect(calculateGroupDhAnnual({ ...group, hourlyInputs })).toEqual(expected)
    expect(() => year.add(operands(8761, 0, false, false))).toThrow(/8760/)
  })

  it('requires an ordered complete Th-D year, validating even inactive hours before counting', () => {
    expect(() => createGroupDhAccumulator({ ...group, mode: 'TH_B' })).toThrow(/Th-D/)
    expect(() => createGroupDhAccumulator({ ...group, groupId: ' ' })).toThrow(/groupId/)
    expect(() => calculateGroupDhAnnual({ ...group, hourlyInputs: [] })).toThrow(/8760/)
    expect(() => calculateGroupDhAnnual({ ...group, hourlyInputs: new Array(8760) })).toThrow(/end-hour 1/)
    const year = createGroupDhAccumulator(group)
    expect(() => year.add(operands(1, NaN, false, false))).toThrow(/finite Kelvin/)
    expect(() => year.add(operands(1, 1, 0.5, false))).toThrow(/Boolean/)
    expect(() => year.add(operands(2, 1, false, false))).toThrow(/expected 1/)
    year.add(operands(1, 0, false, false))
    expect(() => year.add(operands(1, 0, false, false))).toThrow(/expected 2/)
    expect(() => year.finish()).toThrow(/8760/)
  })

  it('explains a hot hour with separate physical means, endpoint, fan credit and prior motor heat', () => {
    const forcing = {
      climate: { month: 8, temperature: 29, humidityRatio: 0.009, windSpeed: 3 },
      control: {
        iteration: 5100, rollingOutdoorTemperatureKelvin: 292.15, heatingSetpointC: 19,
        occupiedCoolingSetpointKelvin: 299.15, rawComfortTemperatureKelvin: 299.15
      },
      legalHour: 14, heatingAuthorized: false,
      shutterControl: { saisonGpm: 'mid', previousDayMaxOperativeC: 29 },
      internal: { convective: 115, radiative: 85 },
      solar: { bays: [{
        bayIndex: 0, bayId: 'south', orientation: 'S', areaM2: 10, irradianceWm2: 125, illuminanceLux: 15000,
        fs1W: 250, fs2W: 40, fs3W: 10, ftvcW: -10, transmissionWK: 15,
        shade: { type: 'volet', control: 'manual', rprot: 0.5, uApShare: 0.5 }
      }], total: 250, fs2: 40, fs3: 10, direct: 60, diffuseShortwave: 120, diffuseLongwave: 80,
        ftvc: -10, opaqueSolar: 14, bridgeSolar: 3, opaqueColdSky: -2, bridgeColdSky: 0, envelopeRadiation: 15 },
      Hges: 15,
      openingExchange: {
        totalOpeningArea: 0.8, volumeFlow: 180, massFlowKgPerS: 0.06,
        bays: [{ state: { bayId: 'south', interval: { lower: 0.8, upper: 1 } },
          cpr: 1, modExt: 1, requestedAreaInterval: { lower: 0.8, upper: 1 },
          openingArea: 0.8, effectiveMaximumOpeningArea: 0.8, adaptiveOffset: 0 }]
      }
    }
    const result = {
      heating: {
        thermal: {
          groupId: group.groupId, behaviorLine: { thetaSd0: 27.5, thetaOp0: 28 },
          finalState: { air: 303.15, resolution: 302.15, mass: 301.15, meanRadiant: 301.15, operative: 302.15 },
          meanTemperatures: { air: 302.15, resolution: 301.15, mass: 300.15, meanRadiant: 300.15, operative: 301.15 }
        },
        emitter: { spatialVariation: 0.5, temporalVariation: 0.5 }, heatingPower: 0,
        correctedHeatingSetpoint: 293.15, operativeDrift: 0, meanOperativeTemperature: 301.15,
        heatingEngaged: false, emitterEnergyRequest: 0, ungatedEmitterEnergyRequest: 0
      },
      moisture: { endpoint: { humidity: 0.0105 }, meanHumidity: 0.0103 },
      injectedRecoveredHeat: { convective: 3, radiative: 2 },
      airflow: { supplyMassFlow: 0, extractMassFlow: -0.024 },
      heatCapacityFlow: 86, enteringAirCorrectionW: 0, pressureResidualKgPerS: 1e-10,
      injectedCeilingFanHeat: 12
    }
    const dh = operands(5101, 2, true, true)
    const contribution = {
      degreeHours: 2, hoursAtOrAboveComfort: 1, hoursAtOrAboveComfortPlusOneDegree: 1,
      hoursAtOrAboveComfortPlusTwoDegrees: 1
    }
    const fan = { electricity: 18, comfortCorrection: 1, recoveredForNextHour: 18 }
    const row = comfortHour(forcing, result, dh, contribution, 0, fan)
    expect(row).toMatchObject({
      zeroPowerOperativeC: 28,
      hotWaterRecovery: { convectiveW: 3, radiativeW: 2 },
      solar: { opaqueSolarW: 14, opaqueColdSkyW: -2, bridgeSolarW: 3, bridgeColdSkyW: 0, envelopeRadiationW: 15 },
      ...contribution, hour: 5100, endHour: 5101, month: 8, legalHour: 14,
      rawComfortC: 26, correctedComfortC: 27, operativeC: 29,
      usefulHeatingW: 0, spatialVariationK: 0.5, temporalVariationK: 0.5, operativeDriftK: 0,
      mean: { operativeC: 28, humidityKgPerKg: 0.0103 },
      end: { airC: 30, correctedOperativeC: 29, humidityKgPerKg: 0.0105 },
      openingAreaM2: 0.8, openingFlowM3PerHour: 180,
      previousDayMaxOperativeC: 29,
      bays: [{ bayIndex: 0, bayId: 'south', shade: { rprot: 0.5 }, opening: {
        temperatureRatioLower: 0.8, temperatureRatioUpper: 1, requestedLowerM2: 0.8, requestedUpperM2: 1,
        actualM2: 0.8, effectiveMaximumM2: 0.8, cpr: 1, modExt: 1
      } }],
      fan: { electricityWh: 18, injectedHeatW: 12, recoveredForNextHourW: 18, comfortCorrectionK: 1 }
    })
    row.end.airC = 0
    row.solar.airW = 0
    row.bays[0].opening.temperatureRatioUpper = 0
    row.bays[0].shade.rprot = 0
    expect(forcing.solar.bays[0].shade.rprot).toBe(0.5)
    expect(result.heating.thermal.finalState.air).toBe(303.15)
    expect(forcing.solar.direct).toBe(60)
    expect(forcing.openingExchange.bays[0].state.interval.upper).toBe(1)
  })
})
