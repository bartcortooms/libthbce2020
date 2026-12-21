import { describe, expect, it } from 'vitest'
import { compile, exampleFloorCooling, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const counters = ['usefulRoomWh', 'floorBackLossWh', 'emitterRequestWh']
const sum = (rows, key) => rows.reduce((total, row) => total + row.heatingNeed[key], 0)

async function evaluate(house, hours) {
  const model = compile(house, teachingClimate(siteOf(house)))
  const report = await simulate(model, { indicators: ['finalEnergy'], ...(hours === undefined ? {} : { hours }) })
  if (report.finalEnergy.status !== 'computed') throw new Error(JSON.stringify(report.finalEnergy).slice(0, 500))
  const { annual, monthly, heatingNeed } = report.finalEnergy.detail
  expect(heatingNeed).toStrictEqual(annual.heatingNeed)
  expect(heatingNeed.usefulRoomWh).toBeGreaterThan(0)
  expect(monthly).toHaveLength(12)
  for (const [index, period] of monthly.entries()) {
    expect(report.months[index].finalEnergy.heatingNeed).toStrictEqual(period.heatingNeed)
    const { usefulRoomWh, floorBackLossWh, emitterRequestWh } = period.heatingNeed
    expect(usefulRoomWh + floorBackLossWh).toBeCloseTo(emitterRequestWh, 6)
  }
  // Annexe III §13.2.3.3 Eqs. 2419 and 2428. One residential group with a declared 76 m² SHAB.
  const monthlyBch = monthly.reduce((total, row) => total + row.heatingNeed.emitterRequestWh / 1000 / 76, 0)
  expect(monthlyBch).toBeCloseTo(heatingNeed.emitterRequestWh / 1000 / 76, 9)
  for (const key of counters) expect(sum(monthly, key)).toBeCloseTo(heatingNeed[key], 6)
  return { model, annual, monthly, rows: report.hours.energy }
}

describe('physical Th-C group heating need at the emitters', () => {
  it('includes floor back loss exactly once before the shared heat pump and its pipe losses', async () => {
    const house = exampleFloorCooling()
    const { model, annual, monthly, rows } = await evaluate(house, 'all')
    // Eqs. 796 and 811. One full-share floor. Cooling and any unauthorised heating hours add zero.
    const lostFraction = house.installation.floorEmitter.internalResistanceM2KPerW * model.derived.slabUe
    expect(lostFraction).toBeGreaterThan(0)
    expect(lostFraction).toBeLessThan(1)
    expect(rows.length).toBe(8760)
    let maxErrorWh = 0
    let inactive = 0
    for (const row of rows) {
      const { usefulRoomWh, floorBackLossWh, emitterRequestWh } = row.heatingNeed
      maxErrorWh = Math.max(maxErrorWh, Math.abs(row.usefulHeatingWh - usefulRoomWh),
        Math.abs(usefulRoomWh - emitterRequestWh * (1 - lostFraction)),
        Math.abs(floorBackLossWh - emitterRequestWh * lostFraction))
      if (!row.heatingAuthorized || row.services.cooling.freshWh > 0) {
        inactive++
        maxErrorWh = Math.max(maxErrorWh, Math.abs(emitterRequestWh))
      }
    }
    expect(inactive).toBeGreaterThan(0)
    expect(maxErrorWh).toBeLessThan(1e-8)
    for (const period of monthly) {
      const hours = rows.slice(period.startHour - 1, period.endHour)
      for (const key of counters) expect(sum(hours, key)).toBeCloseTo(period.heatingNeed[key], 6)
    }
    expect(annual.heatingNeed.floorBackLossWh).toBeGreaterThan(0)
    // §8.8.3.2.3 Eq. 881 and §13.4.3.1.2 Eqs. 2499–2500 separate the floor from its heated and unheated pipes.
    expect(annual.services.heating.freshDemand).toBeGreaterThan(annual.heatingNeed.emitterRequestWh)
  }, 90000)

  it('keeps radiator back loss at zero with a real pipe network and only four hours requested', async () => {
    const hours = [0, 743, 744, 8759]
    const { annual, rows } = await evaluate(exampleHouse('air-water'), hours)
    expect(rows.map(row => row.hour)).toEqual(hours)
    for (const { heatingNeed } of [...rows, annual]) {
      expect(heatingNeed.floorBackLossWh).toBe(0)
      expect(heatingNeed.emitterRequestWh).toBe(heatingNeed.usefulRoomWh)
    }
    expect(annual.services.heating.freshDemand).toBeGreaterThan(annual.heatingNeed.emitterRequestWh)
  }, 90000)

  it('counts one group split between three generators and excludes their repeated unmet load', async () => {
    const house = exampleHouse('pellet')
    const system = house.installation.pelletHeatingInstallation
    system.generators.electricBath.nominalPower = 100
    system.emitter.electricBath.source = 'Synthetic 100 W panel to exercise carry in the 6 m² bathroom'
    const { annual, monthly, rows } = await evaluate(house)
    expect(rows.length).toBe(0)
    // Eq. 825. A lossless stove and two panel circuits share one equivalent emission request.
    for (const period of [...monthly, annual]) {
      const { stove, electricB, electricBath } = period.pelletHeating
      const { usefulRoomWh, floorBackLossWh, emitterRequestWh } = period.heatingNeed
      expect(floorBackLossWh).toBe(0)
      expect(emitterRequestWh).toBe(usefulRoomWh)
      expect(stove.freshDemand + electricB.freshDemand + electricBath.freshDemand).toBeCloseTo(emitterRequestWh, 6)
      expect(electricBath.freshDemand).toBeCloseTo(emitterRequestWh * 6 / 76, 6)
      expect(period.services.heating.freshDemand).toBeCloseTo(emitterRequestWh, 6)
    }
    const bath = annual.pelletHeating.electricBath
    expect(bath.requestedEnergy).toBeGreaterThan(bath.freshDemand)
  }, 90000)
})
