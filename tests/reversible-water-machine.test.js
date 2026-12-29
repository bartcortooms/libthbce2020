// AMB-351: a heat pump on outdoor air that heats water, and cools the same water in summer. Every value is derived by hand from Annexe III §8.23.3.
import { describe, expect, it } from 'vitest'
import { prepareAirWaterHeatPump } from '../dist/method/core/generation/air-water-heat-pump.js'
import { prepareReversibleWaterMachine, reversibleWaterHour } from '../dist/method/core/generation/reversible-water-machine.js'

const none = { selector: 'NONE' }, onOff = { kind: 'ON_OFF', emitterTypology: 1 }
const pump = (identicalMachines = 1) => prepareAirWaterHeatPump({
  kind: 'AIR_OUTDOOR_WATER_HEATING', generatorId: 'pump', generationId: 'plant', groupId: 'home', service: 'HEATING', identicalMachines, idleRatio: { status: 'CERTIFIED', ratio: 0.02 },
  compressor: onOff, limits: none, performance: { kind: 'DECLARED_COP', declaredCopPivot: 4, absorbedPowerPivotW: 1000, nominalHeatingPowerAt7W: 4000 }
})
const cooling = { nominalCoolingPowerW: 3000, performance: { kind: 'DECLARED_EER', declaredEerPivot: 3, absorbedPowerPivotW: 1000 }, compressor: onOff, limits: none }
const hour = (seasonType, coolingWh, change = {}, machine = prepareReversibleWaterMachine(pump(), cooling)) =>
  reversibleWaterHour(machine, { endHour: 5000, seasonType, coolingWh, outdoorAirC: 35, heatingWh: 500, heatingWaterC: 32.5, coolingWaterC: 20.5, ...change })

describe('a machine that heats and cools water', () => {
  it('gives at full load what its table says at the air and the water of the hour', () => {
    // At 35 °C outside and water of 20.5 °C: EER 0.8 × 3 × 1.15 = 2.76 (Tableau 196) and 1,000 × 1.11 = 1,110 W (Tableau 197), so 3,063.6 W of cold.
    const { cooling: cold } = hour('COOLING', 9000)
    expect(cold.suppliedEnergy).toBeCloseTo(3063.6, 9)
    expect(cold.remainingEnergy).toBeCloseTo(5936.4, 9)
    expect(cold.consumedEnergy).toBeCloseTo(1110, 9)
    // Between two temperatures of the table: water of 12.25 °C lies halfway between 9.5 and 15 °C.
    expect(hour('COOLING', 9000, { coolingWaterC: 12.25 }).cooling.fullLoadPerformance).toBeCloseTo(2.4 * (1 + 1.075) / 2, 9)
  })

  it('loses electricity by starting and stopping at part load, and has its power at rest in it once', () => {
    // Load 1,000 / 3,063.6. The electricity has the 20 W of the power at rest: 2 % of the 1,000 W at the pivot of heating (p. 807).
    const { cooling: cold, heating } = hour('COOLING', 1000)
    expect(cold.suppliedEnergy).toBe(1000)
    expect(cold.auxiliaryEnergy).toBeCloseTo(20, 9)
    expect(cold.consumedEnergy).toBeGreaterThan(20 + (1000 / 3063.6) * 1090)
    expect(heating.consumedEnergy).toBe(0)
  })

  it('cools first in a mixed season, and then gives no heat in that hour (p. 667)', () => {
    const both = hour('MIXED', 1000)
    expect([both.cooling.suppliedEnergy, both.heating.suppliedEnergy, both.heating.remainingEnergy, both.heating.consumedEnergy]).toEqual([1000, 0, 500, 0])
    const warm = hour('MIXED', 0)
    expect([warm.cooling.consumedEnergy, warm.heating.suppliedEnergy, warm.heating.remainingEnergy]).toEqual([0, 500, 0])
  })

  it('books its power at rest in the season of its use only', () => {
    const rest = season => { const { cooling: cold, heating } = hour(season, 0, { heatingWh: 0 }); return [cold.consumedEnergy, heating.consumedEnergy] }
    expect(rest('COOLING')).toEqual([expect.closeTo(20, 9), 0])
    expect(rest('HEATING')).toEqual([0, expect.closeTo(20, 9)])
    expect(rest('MIXED')).toEqual([0, expect.closeTo(20, 9)])
    expect(rest('MID')).toEqual([0, 0])
  })

  it('keeps what is asked outside the cooling season for later', () => {
    expect(hour('HEATING', 800).cooling).toMatchObject({ suppliedEnergy: 0, remainingEnergy: 800, consumedEnergy: 0 })
  })

  it('stops at its limits', () => {
    const limited = prepareReversibleWaterMachine(pump(), { ...cooling, limits: { selector: 'EITHER', maximumOutdoorAirC: 40, minimumWaterC: 18 } })
    expect(hour('COOLING', 1000, {}, limited).cooling.suppliedEnergy).toBe(1000)
    expect(hour('COOLING', 1000, { outdoorAirC: 41 }, limited).cooling.suppliedEnergy).toBe(0)
    expect(hour('COOLING', 1000, { coolingWaterC: 17 }, limited).cooling.suppliedEnergy).toBe(0)
  })

  it('does the work of three with three equal machines', () => {
    const three = hour('COOLING', 3000, {}, prepareReversibleWaterMachine(pump(3), cooling)).cooling, one = hour('COOLING', 1000).cooling
    expect(three.consumedEnergy).toBeCloseTo(3 * one.consumedEnergy, 9)
  })
})
